/**
 * Ruang Simpan — Company Document Vault API
 * Penyimpanan dokumen perusahaan + otomatis diproses jadi konteks AI.
 *
 * Phase 2: Replit Object Storage untuk file binary (menggantikan bytea di DB).
 *          DB hanya menyimpan metadata + extracted text chunks untuk RAG.
 *
 * SECURITY: Zod validation · UUID guard · userId null guard · ownership check
 *           · Rate limiting · Sanitized errors · Audit log · user_id stripped
 */
import type { Express, Request, Response } from "express";
import { pool } from "./db";
import { isAuthenticated } from "./replit_integrations/auth";
import multer from "multer";
import { z } from "zod";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { uploadFile, downloadFile, deleteFile, getStorageKey } from "./lib/object-storage";
import { ensureUploadCleanupTable, reconcileUploadCleanup, startUploadCleanup } from "./lib/ruang-simpan-upload-cleanup";
import { shouldApplyStartupMutations, shouldStartBackgroundWorkers } from "./lib/isolated-test-runtime";

// ── Constants ──────────────────────────────────────────────────────────────

const FREE_QUOTA_BYTES  = 15 * 1024 * 1024;  // 15 MB (free tier)

const STORAGE_PLAN_QUOTA: Record<string, number> = {
  gratis:      FREE_QUOTA_BYTES,
  esensial:   500  * 1024 * 1024,        // 500 MB
  profesional: 5   * 1024 * 1024 * 1024, // 5 GB
  perusahaan: 25   * 1024 * 1024 * 1024, // 25 GB
};

export async function getQuotaForUser(userId: string): Promise<number> {
  try {
    const result = await pool.query<{ storage_plan: string | null; storage_plan_ends_at: Date | null }>(
      "SELECT storage_plan, storage_plan_ends_at FROM users WHERE id = $1",
      [userId]
    );
    if (!result.rows[0]) return FREE_QUOTA_BYTES;
    const { storage_plan, storage_plan_ends_at } = result.rows[0];
    if (storage_plan && storage_plan !== "gratis") {
      if (!storage_plan_ends_at || storage_plan_ends_at > new Date()) {
        return STORAGE_PLAN_QUOTA[storage_plan] ?? FREE_QUOTA_BYTES;
      }
    }
  } catch {}
  return FREE_QUOTA_BYTES;
}
const MAX_FILE_BYTES    = 20 * 1024 * 1024;  // 20 MB per file
const CHUNK_SIZE        = 600;               // chars per KB chunk
const CHUNK_OVERLAP     = 80;

const ALLOWED_MIME = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain","text/markdown","text/csv",
  "image/jpeg","image/png","image/webp",
];

const DEFAULT_FOLDERS = [
  { name: "Legalitas",       color: "blue",   icon: "shield",     sort_order: 0 },
  { name: "Teknis",          color: "slate",  icon: "wrench",     sort_order: 1 },
  { name: "Penawaran & RAB", color: "orange", icon: "calculator", sort_order: 2 },
  { name: "SDM & Sertifikasi", color: "purple", icon: "award",   sort_order: 3 },
  { name: "Tender",          color: "red",    icon: "bar-chart",  sort_order: 4 },
  { name: "Proyek",          color: "teal",   icon: "folder-open",sort_order: 5 },
  { name: "Umum",            color: "gray",   icon: "folder",     sort_order: 6 },
];

// ── Zod schemas ─────────────────────────────────────────────────────────────

const folderSchema = z.object({
  name:  z.string().min(1).max(100).trim(),
  color: z.enum(["blue","slate","orange","purple","red","teal","gray","green","pink"]).optional(),
  icon:  z.string().max(30).optional(),
});

const fileMetaSchema = z.object({
  description:    z.string().max(500).trim().optional().nullable(),
  tags:           z.array(z.string().max(50)).max(10).optional(),
  folder_id:      z.string().uuid().optional().nullable(),
  kelola_doc_id:  z.string().uuid().optional().nullable(),
  doc_status:     z.enum(["draft","aktif","kadaluarsa","arsip"]).optional(),
  allow_biro_jasa: z.boolean().optional(),
});

const accessRequestSchema = z.object({
  requester_name:       z.string().min(1).max(200).trim(),
  requester_email:      z.string().email().max(100),
  company_name:         z.string().min(1).max(200).trim(),
  purpose:              z.string().min(1).max(500).trim(),
  requested_permissions: z.array(z.enum(["view","download"])).min(1).default(["view"]),
});

const grantSchema = z.object({
  grantee_name:  z.string().min(1).max(200).trim(),
  grantee_email: z.string().email().max(100).optional().nullable(),
  permissions:   z.array(z.enum(["view","download"])).min(1).default(["view"]),
  purpose:       z.string().min(1).max(500).trim(),
  expires_days:  z.number().int().min(1).max(365).optional().nullable(), // null = no expiry
});

// ── Multer ──────────────────────────────────────────────────────────────────

export const ruangSimpanUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) cb(null, true);
    else cb(new Error(`Tipe file tidak didukung: ${file.mimetype}`));
  },
});

// ── Rate limiters ────────────────────────────────────────────────────────────

function rsKey(req: Request): string {
  const r = req as any;
  const uid = r.user?.id || r.user?.claims?.sub;
  return uid ? `rs-user:${uid}` : `rs-ip:${ipKeyGenerator(req.ip ?? "")}`;
}
const rsWriteLimit  = rateLimit({ windowMs: 60*60*1000, limit: 100, keyGenerator: rsKey, standardHeaders: "draft-7", legacyHeaders: false });
const rsUploadLimit = rateLimit({ windowMs: 60*60*1000, limit: 20,  keyGenerator: rsKey, standardHeaders: "draft-7", legacyHeaders: false,
  message: { error: "Batas upload (20 file/jam) tercapai." } });
const rsSearchLimit = rateLimit({ windowMs: 60*1000,   limit: 30,  keyGenerator: rsKey, standardHeaders: "draft-7", legacyHeaders: false });

// ── Helpers ──────────────────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractUid(req: any, res: Response): string | null {
  const uid = req.user?.id || req.user?.claims?.sub || null;
  if (!uid) { res.status(401).json({ error: "Sesi tidak valid. Masuk kembali." }); return null; }
  return uid;
}
function guardUUID(id: string, res: Response): boolean {
  if (!UUID_RE.test(id)) { res.status(400).json({ error: "ID tidak valid" }); return false; }
  return true;
}
function safeErr(res: Response, e: unknown, ctx: string): void {
  console.error(`[RuangSimpan] ${ctx}:`, e instanceof Error ? e.message : e);
  if (process.env.NODE_ENV === "development") {
    res.status(500).json({ error: "Server error", detail: String(e) });
  } else {
    res.status(500).json({ error: "Terjadi kesalahan server." });
  }
}

/** Render satu halaman PDF ke base64 PNG via PyMuPDF (python3 fitz). */
async function renderPdfPageBase64RS(pdfPath: string, pageIdx: number): Promise<string | null> {
  return new Promise(resolve => {
    const { exec } = require("child_process");
    const { writeFile, unlink } = require("fs");
    const tmpPy = `/tmp/rs-render-${Date.now()}-${pageIdx}.py`;
    const script = [
      "import fitz, base64, sys",
      `doc = fitz.open(${JSON.stringify(pdfPath)})`,
      `page = doc[${pageIdx}] if doc.page_count > ${pageIdx} else None`,
      "if page:",
      "    pix = page.get_pixmap(matrix=fitz.Matrix(2,2))",
      "    sys.stdout.buffer.write(base64.b64encode(pix.tobytes('png')))",
      "doc.close()",
    ].join("\n");
    writeFile(tmpPy, script, (werr: any) => {
      if (werr) { resolve(null); return; }
      exec(`python3 ${JSON.stringify(tmpPy)}`, { maxBuffer: 30 * 1024 * 1024 },
        (err: any, stdout: string) => {
          unlink(tmpPy, () => {});
          resolve((!err && stdout?.trim()) ? stdout.trim() : null);
        }
      );
    });
  });
}

/** Ekstrak teks plain dari buffer. PDF scan didukung via PyMuPDF + Vision. */
async function extractText(buffer: Buffer, mime: string, filename: string): Promise<string | null> {
  // Plain text / markdown / CSV — langsung decode
  if (mime.startsWith("text/")) {
    return buffer.toString("utf-8").slice(0, 200_000);
  }
  // PDF — coba pdf-parse dulu, lalu fallback Vision untuk scanned PDF
  if (mime === "application/pdf") {
    try {
      const nodePath = await import("path");
      const fs       = await import("fs/promises");
      const uploadsDir = nodePath.resolve(process.cwd(), "uploads", "tmp");
      await fs.mkdir(uploadsDir, { recursive: true });
      const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
      const tmp = nodePath.join(uploadsDir, `rs-${Date.now()}-${safeFilename}`);
      await fs.writeFile(tmp, buffer);
      try {
        const { extractDocumentContent } = await import("./lib/file-processing");
        const result = await extractDocumentContent(tmp);
        const pdfText = (result.content ?? "").trim();

        // Jika teks cukup banyak → langsung pakai
        if (pdfText.length >= 300) return pdfText.slice(0, 200_000);

        // PDF scan / berbasis gambar: gunakan PyMuPDF + GPT-4o Vision
        console.log(`[RuangSimpan] PDF "${filename}" hanya ${pdfText.length} chars → coba Vision scan`);
        const { default: OpenAI } = await import("openai");
        const oai = new OpenAI({
          apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY,
          baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
        });
        const pageParts: string[] = [];
        const MAX_VISION_PAGES = 8;
        for (let i = 0; i < MAX_VISION_PAGES; i++) {
          const b64 = await renderPdfPageBase64RS(tmp, i);
          if (!b64) break; // halaman tidak ada → stop
          try {
            const resp = await oai.chat.completions.create({
              model: "gpt-4o",
              messages: [{
                role: "user",
                content: [
                  { type: "text", text: `Ekstrak SELURUH teks dari halaman ${i + 1} dokumen PDF ini secara verbatim. Sertakan semua teks yang terlihat: judul, isi, tanda tangan, cap, nomor pasal, tabel, dan catatan kaki. Jangan ringkas. Format teks biasa.` },
                  { type: "image_url", image_url: { url: `data:image/png;base64,${b64}`, detail: "high" } },
                ],
              }],
              max_tokens: 3000,
              temperature: 0.1,
            });
            const pageText = resp.choices[0]?.message?.content?.trim();
            if (pageText) pageParts.push(`--- HALAMAN ${i + 1} ---\n${pageText}`);
          } catch (vErr) {
            console.warn(`[RuangSimpan] Vision halaman ${i + 1} gagal:`, (vErr as any)?.message);
            break;
          }
        }
        if (pageParts.length > 0) {
          const combined = pageParts.join("\n\n");
          console.log(`[RuangSimpan] Vision scanned ${pageParts.length} pages, ${combined.length} chars for "${filename}"`);
          return combined.slice(0, 200_000);
        }
        // Jika Vision juga gagal, tetap kembalikan teks parsial (mungkin kosong)
        return pdfText || null;
      } finally {
        await fs.unlink(tmp).catch(() => {});
      }
    } catch { return null; }
  }
  // Gambar teknis — analisis via GPT-4o Vision
  if (mime.startsWith("image/")) {
    try {
      const { default: OpenAI } = await import("openai");
      const oai = new OpenAI({
        apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY,
        baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
      });
      const { TECHNICAL_VISION_SYSTEM_PROMPT } = await import("./lib/technical-vision-prompt");
      const base64 = buffer.toString("base64");
      const resp = await oai.chat.completions.create({
        model: "gpt-4o",
        messages: [{
          role: "user",
          content: [
            {
              type: "text",
              text: `${TECHNICAL_VISION_SYSTEM_PROMPT}\n\nFile: ${filename}\n\nAnalisis gambar ini secara komprehensif dan ekstrak semua informasi yang terlihat: jenis gambar, judul/title block, skala, dimensi, label ruang/komponen, notasi struktural, spesifikasi material, catatan teknis (general notes), dan nama proyek/perusahaan. Format hasilnya sebagai teks terstruktur lengkap yang bisa digunakan sebagai memori bisnis dan referensi dialog AI.`,
            },
            { type: "image_url", image_url: { url: `data:${mime};base64,${base64}`, detail: "high" } },
          ],
        }],
        max_tokens: 2500,
        temperature: 0.2,
      });
      const content = resp.choices[0]?.message?.content ?? null;
      return content ? content.slice(0, 200_000) : null;
    } catch (e) {
      console.error("[Ruang Simpan] Vision analysis failed:", (e as any)?.message);
      return null;
    }
  }
  return null; // office formats (docx, xlsx, dll) belum didukung di Phase 1
}

/** Potong teks jadi chunks untuk pencarian. */
function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let pos = 0;
  while (pos < text.length) {
    chunks.push(text.slice(pos, pos + CHUNK_SIZE));
    pos += CHUNK_SIZE - CHUNK_OVERLAP;
  }
  return chunks;
}

/** Seed folder default untuk user baru (idempotent). */
async function seedDefaultFolders(userId: string): Promise<void> {
  const { rows } = await pool.query(
    `SELECT COUNT(*) AS cnt FROM ruang_simpan_folders WHERE user_id = $1 AND is_default = true`,
    [userId]
  );
  if (parseInt(rows[0].cnt) > 0) return;
  for (const f of DEFAULT_FOLDERS) {
    await pool.query(
      `INSERT INTO ruang_simpan_folders (user_id, name, color, icon, is_default, sort_order)
       VALUES ($1,$2,$3,$4,true,$5) ON CONFLICT DO NOTHING`,
      [userId, f.name, f.color, f.icon, f.sort_order]
    );
  }
}

/** Cek sisa kuota storage user (bytes). */
export async function getUsedBytes(userId: string): Promise<number> {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(size_bytes),0)::bigint AS used FROM ruang_simpan_files WHERE user_id = $1`,
    [userId]
  );
  return parseInt(rows[0].used);
}

/** Shared ingestion path: owner, URL import and scoped application uploads receive the same
 * quota, storage fallback and AI indexing. Caller must authorize folder first. */
export async function ingestRuangSimpanFile(
  userId: string, file: Pick<Express.Multer.File, "originalname" | "mimetype" | "size" | "buffer">,
  folderId: string | null, description: string | null,
  actorConnectionId?: string,
) {
  const quota = await getQuotaForUser(userId);
  const client = await pool.connect();
  let saved: { id: string; original_name: string; mime_type: string; size_bytes: number; kb_status: string; folder_id: string | null; created_at: Date };
  let uploadKey: string;
  let cleanupRecorded = false;
  try {
    await client.query("BEGIN");
    // Serialize quota reservation for all uploads to this account.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`rs-upload:${userId}`]);
    // Recover abandoned reservations, including those written before this recovery
    // existed. Active writers hold a row lock through content persistence; never
    // wait on them while holding the account quota lock.
    await client.query(
      `WITH abandoned AS (
         SELECT f.id FROM ruang_simpan_files f
         WHERE f.user_id = $1 AND f.kb_status = 'pending'
           AND f.storage_key IS NULL AND f.file_content IS NULL
           AND f.extracted_text IS NULL AND f.kb_chunk_count = 0
           AND f.created_at < now() - interval '1 hour'
           AND NOT EXISTS (SELECT 1 FROM ruang_simpan_chunks c WHERE c.file_id = f.id)
         FOR UPDATE OF f SKIP LOCKED
       )
       DELETE FROM ruang_simpan_files f USING abandoned a WHERE f.id = a.id`,
      [userId],
    );
    const { rows: [{ used }] } = await client.query(
      `SELECT COALESCE(SUM(size_bytes),0)::bigint AS used FROM ruang_simpan_files WHERE user_id = $1`, [userId],
    );
    if (Number(used) + file.size > quota) {
      await client.query("ROLLBACK");
      return { quotaExceeded: true as const, used: Number(used), quota };
    }
    const { rows: [row] } = await client.query(
    `INSERT INTO ruang_simpan_files
       (user_id, folder_id, original_name, mime_type, size_bytes, description, kb_status)
     VALUES ($1,$2,$3,$4,$5,$6,'pending')
     RETURNING id, original_name, mime_type, size_bytes, kb_status, folder_id, created_at`,
    [userId, folderId, file.originalname, file.mimetype, file.size, description],
    );
    saved = row;
    uploadKey = getStorageKey(userId, saved.id, file.originalname);
    // Commit the intent with the quota reservation, before contacting storage.
    // Do not borrow another connection while holding the writer connection:
    // concurrent uploads could otherwise exhaust the pool and deadlock.
    await client.query("SAVEPOINT cleanup_intent");
    try {
      await client.query(
        `INSERT INTO ruang_simpan_upload_cleanup (storage_key, file_id, user_id, next_attempt_at)
         VALUES ($1,$2,$3,now() + interval '1 hour')`, [uploadKey, saved.id, userId],
      );
      cleanupRecorded = true;
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT cleanup_intent");
      // Never create an object without durable cleanup intent; use DB fallback.
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  try {
    const writer = await pool.connect();
    try {
      await writer.query("BEGIN");
      const reservation = await writer.query(
        `SELECT id FROM ruang_simpan_files WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [saved.id, userId],
      );
      // A process paused for over an hour before obtaining this lock may have
      // lost its reservation. Fail explicitly instead of uploading without quota.
      if (!reservation.rowCount) throw new Error("Reservasi unggahan sudah kedaluwarsa; silakan unggah ulang.");
      let key: string | null = null;
      if (cleanupRecorded) try {
        await uploadFile(userId, saved.id, file.originalname, file.buffer, file.mimetype);
        key = uploadKey;
      } catch { /* Object Storage unavailable: persist bytes in PostgreSQL. */ }
      await writer.query("SAVEPOINT content_write");
      try {
        const updated = await writer.query(
          `UPDATE ruang_simpan_files SET storage_key = $1, file_content = $2 WHERE id = $3`,
          [key, key === null ? file.buffer : null, saved.id],
        );
        if (!updated.rowCount) throw new Error("Pencatatan unggahan gagal.");
      } catch (error) {
        if (key === null) throw error;
        await writer.query("ROLLBACK TO SAVEPOINT content_write");
        const fallback = await writer.query(
          `UPDATE ruang_simpan_files SET storage_key = NULL, file_content = $1 WHERE id = $2`,
          [file.buffer, saved.id],
        );
        if (!fallback.rowCount) throw new Error("Penyimpanan cadangan unggahan gagal.");
      }
      await writer.query("COMMIT");
    } catch (error) {
      await writer.query("ROLLBACK");
      throw error;
    } finally { writer.release(); }
    if (actorConnectionId) {
      await pool.query(
        `INSERT INTO ruang_simpan_access_log
         (file_id, file_owner_user_id, actor_name, action, meta)
         VALUES ($1,$2,'Aplikasi eksternal','app_upload',$3)`,
        [saved.id, userId, JSON.stringify({ connection_id: actorConnectionId })],
      );
    }
  } catch (error) {
    // Never erase committed content on an ambiguous COMMIT or later audit failure.
    await pool.query(
      `DELETE FROM ruang_simpan_files WHERE id = $1 AND user_id = $2
       AND storage_key IS NULL AND file_content IS NULL
       AND kb_status = 'pending' AND extracted_text IS NULL AND kb_chunk_count = 0
       AND NOT EXISTS (SELECT 1 FROM ruang_simpan_chunks WHERE file_id = $1)`,
      [saved.id, userId],
    );
    throw error;
  } finally {
    // Cleanup failures cannot turn a durable upload into an HTTP error or lose
    // its retry intent. This also covers an upload whose response was lost.
    try {
      // Before the writer acquired its row lock, the one-hour grace protected
      // this reservation. Now content has settled (or failed): reconcile now.
      await pool.query(
        `UPDATE ruang_simpan_upload_cleanup SET next_attempt_at = now() WHERE storage_key = $1`,
        [uploadKey],
      );
      await reconcileUploadCleanup(uploadKey);
    }
    catch { console.error("[RuangSimpan] Upload cleanup deferred; intent retained"); }
  }
  // Start indexing only after immediate reconciliation releases the file lock.
  processFileAsync(saved.id, userId, file.buffer, file.mimetype, file.originalname).catch(console.error);
  return { quotaExceeded: false as const, saved };
}

// ── Route registration ───────────────────────────────────────────────────────

export async function registerRuangSimpanRoutes(app: Express): Promise<void> {

  // Route registration must not mutate the database during ordinary development.
  // Production retains its existing behavior; isolated preparation is explicitly opted in.
  if (shouldApplyStartupMutations()) {
  // ── Base table DDL ───────────────────────────────────────────────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_folders (
      id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id    TEXT NOT NULL,
      name       TEXT NOT NULL,
      color      TEXT NOT NULL DEFAULT '#6366f1',
      icon       TEXT NOT NULL DEFAULT 'folder',
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_folders_user ON ruang_simpan_folders(user_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_files (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id         TEXT NOT NULL,
      folder_id       UUID REFERENCES ruang_simpan_folders(id) ON DELETE SET NULL,
      original_name   TEXT NOT NULL,
      mime_type       TEXT NOT NULL DEFAULT 'application/octet-stream',
      size_bytes      BIGINT NOT NULL DEFAULT 0,
      description     TEXT,
      tags            TEXT[] NOT NULL DEFAULT '{}',
      storage_key     TEXT,
      extracted_text  TEXT,
      kb_status       TEXT NOT NULL DEFAULT 'pending'
                      CHECK (kb_status IN ('pending','processing','ready','skipped','failed')),
      kb_chunk_count  INT NOT NULL DEFAULT 0,
      kelola_doc_id   UUID,
      doc_status      TEXT NOT NULL DEFAULT 'aktif'
                      CHECK (doc_status IN ('draft','aktif','kadaluarsa','arsip')),
      allow_biro_jasa BOOLEAN NOT NULL DEFAULT FALSE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await Promise.all([
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_files_user    ON ruang_simpan_files(user_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_files_folder  ON ruang_simpan_files(folder_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_files_biro    ON ruang_simpan_files(allow_biro_jasa) WHERE allow_biro_jasa = true`),
  ]);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_chunks (
      id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      file_id     UUID NOT NULL REFERENCES ruang_simpan_files(id) ON DELETE CASCADE,
      user_id     TEXT NOT NULL,
      chunk_index INT NOT NULL,
      content     TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_chunks_file ON ruang_simpan_chunks(file_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_rsf_chunks_user ON ruang_simpan_chunks(user_id)`);

  // ── Governance DDL (idempotent — runs safely on every server start) ────────
  // These are additive columns — safe to skip if table already has them
  try {
    await pool.query(`
      ALTER TABLE ruang_simpan_files
        ADD COLUMN IF NOT EXISTS doc_status TEXT NOT NULL DEFAULT 'aktif'
        CHECK (doc_status IN ('draft','aktif','kadaluarsa','arsip'))
    `);
  } catch { /* already exists or constraint conflict — table created above has it */ }
  try {
    await pool.query(`
      ALTER TABLE ruang_simpan_files
        ADD COLUMN IF NOT EXISTS allow_biro_jasa BOOLEAN NOT NULL DEFAULT FALSE
    `);
  } catch { /* already exists — table created above has it */ }

  // Fallback storage column — dipakai ketika Object Storage tidak tersedia
  try {
    await pool.query(`
      ALTER TABLE ruang_simpan_files
        ADD COLUMN IF NOT EXISTS file_content BYTEA
    `);
  } catch { /* already exists */ }

  // Tabel permintaan akses dari biro jasa
  await ensureUploadCleanupTable();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_access_requests (
      id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      file_id               UUID NOT NULL,
      file_owner_user_id    TEXT NOT NULL,
      requester_name        TEXT NOT NULL,
      requester_email       TEXT NOT NULL,
      company_name          TEXT NOT NULL,
      purpose               TEXT NOT NULL,
      requested_permissions TEXT[] NOT NULL DEFAULT '{view}',
      status                TEXT NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending','approved','rejected')),
      reviewed_at           TIMESTAMPTZ,
      reviewer_note         TEXT,
      grant_id              UUID,
      created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await Promise.all([
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_req_file  ON ruang_simpan_access_requests(file_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_req_owner ON ruang_simpan_access_requests(file_owner_user_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_req_email ON ruang_simpan_access_requests(requester_email)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_req_status ON ruang_simpan_access_requests(status)`),
  ]);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_access_grants (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      file_id         UUID NOT NULL,
      owner_user_id   TEXT NOT NULL,
      grantee_name    TEXT NOT NULL,
      grantee_email   TEXT,
      permissions     TEXT[] NOT NULL DEFAULT '{view}',
      purpose         TEXT NOT NULL,
      expires_at      TIMESTAMPTZ,
      is_active       BOOLEAN NOT NULL DEFAULT TRUE,
      revoked_at      TIMESTAMPTZ,
      revoked_reason  TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruang_simpan_access_log (
      id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      file_id             UUID NOT NULL,
      file_owner_user_id  TEXT NOT NULL,
      actor_user_id       TEXT,
      actor_name          TEXT NOT NULL DEFAULT 'Sistem',
      action              TEXT NOT NULL,
      purpose             TEXT,
      grant_id            UUID,
      meta                JSONB NOT NULL DEFAULT '{}',
      created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await Promise.all([
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_grants_file  ON ruang_simpan_access_grants(file_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsa_grants_owner ON ruang_simpan_access_grants(owner_user_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsal_file        ON ruang_simpan_access_log(file_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsal_owner       ON ruang_simpan_access_log(file_owner_user_id)`),
    pool.query(`CREATE INDEX IF NOT EXISTS idx_rsal_created     ON ruang_simpan_access_log(created_at DESC)`),
  ]);
  }

  // The immediate sweep is a background side effect, not part of route setup.
  // It stays off in development unless the existing worker opt-in is set.
  if (shouldStartBackgroundWorkers()) startUploadCleanup();

  // ── GET /api/ruang-simpan/overview ────────────────────────────────────────
  app.get("/api/ruang-simpan/overview", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    try {
      await seedDefaultFolders(userId);
      const [foldersRes, usageRes, recentRes, statsRes] = await Promise.all([
        pool.query(
          `SELECT f.id, f.name, f.color, f.icon, f.is_default, f.sort_order,
                  COUNT(fi.id)::int AS file_count,
                  COALESCE(SUM(fi.size_bytes),0)::bigint AS folder_bytes
           FROM ruang_simpan_folders f
           LEFT JOIN ruang_simpan_files fi ON fi.folder_id = f.id AND fi.user_id = f.user_id
           WHERE f.user_id = $1
           GROUP BY f.id ORDER BY f.sort_order, f.name`,
          [userId]
        ),
        pool.query(
          `SELECT COALESCE(SUM(size_bytes),0)::bigint AS used,
                  COUNT(*)::int AS total_files,
                  COUNT(*) FILTER (WHERE kb_status='ready')::int AS ai_ready
           FROM ruang_simpan_files WHERE user_id = $1`,
          [userId]
        ),
        pool.query(
          `SELECT id, original_name, mime_type, size_bytes, kb_status, folder_id, created_at
           FROM ruang_simpan_files WHERE user_id = $1
           ORDER BY created_at DESC LIMIT 6`,
          [userId]
        ),
        pool.query(
          `SELECT COUNT(*) FILTER (WHERE kb_status='pending')::int AS pending,
                  COUNT(*) FILTER (WHERE kb_status='failed')::int AS failed
           FROM ruang_simpan_files WHERE user_id = $1`,
          [userId]
        ),
      ]);
      const overviewData = {
        folders:     foldersRes.rows,
        usage:       { used: parseInt(usageRes.rows[0].used), quota: await getQuotaForUser(userId),
                       total_files: usageRes.rows[0].total_files, ai_ready: usageRes.rows[0].ai_ready },
        recent_files: recentRes.rows,
        stats:       statsRes.rows[0],
      };
      console.log(`[RuangSimpan] GET overview uid=${userId} total_files=${overviewData.usage.total_files}`);
      // Bypass Express ETag/freshness check — must always return 200 with fresh data
      const json = JSON.stringify(overviewData);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      });
      res.end(json);
    } catch (e) { safeErr(res, e, "GET overview"); }
  });

  // ── GET /api/ruang-simpan/files ──────────────────────────────────────────
  app.get("/api/ruang-simpan/files", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    const folderId = req.query.folder_id as string | undefined;
    if (folderId && folderId !== "all" && !UUID_RE.test(folderId)) {
      return res.status(400).json({ error: "folder_id tidak valid" });
    }
    try {
      let q = `SELECT f.id, f.original_name, f.mime_type, f.size_bytes, f.description,
                      f.tags, f.kb_status, f.kb_chunk_count, f.folder_id, f.kelola_doc_id,
                      f.doc_status, f.allow_biro_jasa, f.created_at, f.updated_at,
                      fo.name AS folder_name, fo.color AS folder_color
               FROM ruang_simpan_files f
               LEFT JOIN ruang_simpan_folders fo ON fo.id = f.folder_id
               WHERE f.user_id = $1`;
      const params: any[] = [userId];
      if (folderId && folderId !== "all") { q += ` AND f.folder_id = $2`; params.push(folderId); }
      q += ` ORDER BY f.created_at DESC`;
      const { rows } = await pool.query(q, params);
      console.log(`[RuangSimpan] GET files uid=${userId} count=${rows.length}`);
      // Bypass Express ETag/freshness check — must always return 200 with fresh data
      const json = JSON.stringify(rows);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      });
      res.end(json);
    } catch (e) { safeErr(res, e, "GET files"); }
  });

  // ── POST /api/ruang-simpan/upload ─────────────────────────────────────────
  app.post("/api/ruang-simpan/upload", isAuthenticated, rsUploadLimit, ruangSimpanUpload.single("file"), async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!req.file) return res.status(400).json({ error: "Tidak ada file yang diunggah" });

    const { folder_id, description } = req.body;
    if (folder_id && !UUID_RE.test(folder_id)) return res.status(400).json({ error: "folder_id tidak valid" });

    // Validate folder ownership (if provided)
    if (folder_id) {
      const { rows } = await pool.query(
        `SELECT id FROM ruang_simpan_folders WHERE id = $1 AND user_id = $2`, [folder_id, userId]
      );
      if (!rows.length) return res.status(403).json({ error: "Folder tidak ditemukan" });
    }

    try {
      const result = await ingestRuangSimpanFile(userId, req.file, folder_id || null, typeof description === "string" ? description.slice(0, 500) : null);
      if (result.quotaExceeded) return res.status(402).json({ error: "Kuota storage penuh.", quota_exceeded: true, used_bytes: result.used, quota_bytes: result.quota });
      res.status(201).json(result.saved);
    } catch (e) { safeErr(res, e, "POST upload"); }
  });

  // ── POST /api/ruang-simpan/import-from-url ───────────────────────────────
  // Import dokumen dari Google Drive, OneDrive, SharePoint, atau URL publik lain.
  // Teks dokumen diekstrak, disimpan ke Object Storage, dan diproses jadi AI chunks.
  app.post("/api/ruang-simpan/import-from-url", isAuthenticated, rsUploadLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;

    const { url, folder_id, description } = req.body ?? {};
    if (!url || typeof url !== "string") return res.status(400).json({ error: "URL tidak boleh kosong" });
    if (folder_id && !UUID_RE.test(folder_id)) return res.status(400).json({ error: "folder_id tidak valid" });

    let parsedUrl: URL;
    try { parsedUrl = new URL(url.trim()); } catch {
      return res.status(400).json({ error: "URL tidak valid. Pastikan diawali https://" });
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return res.status(400).json({ error: "Hanya URL http/https yang didukung" });
    }

    try {
      // 1. Ekstrak teks dari URL (Google Drive, OneDrive, atau URL publik lain)
      const { extractCloudDriveContent } = await import("./lib/file-processing");
      const extracted = await extractCloudDriveContent(url.trim());

      if (!extracted.content || extracted.content.length < 20) {
        return res.status(422).json({
          error: "Tidak ada teks yang bisa diekstrak dari URL ini. Pastikan link publik (bukan memerlukan login) dan berisi konten teks.",
        });
      }

      // 2. Tentukan nama file dari URL atau judul yang diekstrak
      const rawTitle = extracted.title?.replace(/^Cloud:\s*/i, "").trim() || "";
      const pathSegment = parsedUrl.pathname.split("/").filter(Boolean).pop() || "";
      const guessedName = rawTitle || pathSegment || "dokumen-impor";
      const fileName = guessedName.endsWith(".txt") ? guessedName : `${guessedName.slice(0, 80)}.txt`;

      // 3. Buat buffer dari teks yang diekstrak
      const textBuffer = Buffer.from(extracted.content, "utf-8");
      const sizeBytes = textBuffer.length;

      // 4. Validasi kepemilikan folder sebelum mencadangkan kuota.
      if (folder_id) {
        const { rows } = await pool.query(
          `SELECT id FROM ruang_simpan_folders WHERE id = $1 AND user_id = $2`, [folder_id, userId]
        );
        if (!rows.length) return res.status(403).json({ error: "Folder tidak ditemukan" });
      }

      // 5. Reserve bytes under the same account lock as file uploads, then
      // persist content and index it through the shared ingestion path.
      const result = await ingestRuangSimpanFile(
        userId,
        { originalname: fileName, mimetype: "text/plain", size: sizeBytes, buffer: textBuffer },
        folder_id || null,
        typeof description === "string" && description
          ? description.slice(0, 500) : `Diimpor dari: ${parsedUrl.hostname}`,
      );
      if (result.quotaExceeded) {
        const remaining = Math.max(0, result.quota - result.used);
        return res.status(402).json({
          error: `Kuota storage penuh. Tersisa ${(remaining / 1024 / 1024).toFixed(1)} MB.`,
          quota_exceeded: true,
          used_bytes: result.used,
          quota_bytes: result.quota,
        });
      }
      res.status(201).json({ ...result.saved, imported_from: parsedUrl.hostname });
    } catch (e) { safeErr(res, e, "POST import-from-url"); }
  });

  // ── PATCH /api/ruang-simpan/files/:id ────────────────────────────────────
  app.patch("/api/ruang-simpan/files/:id", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;

    const parsed = fileMetaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ error: "Data tidak valid", issues: parsed.error.flatten().fieldErrors });

    const { description, tags, folder_id, kelola_doc_id, doc_status, allow_biro_jasa } = parsed.data;
    try {
      // Ownership + optional folder ownership
      const { rows: own } = await pool.query(
        `SELECT id, doc_status AS old_status, allow_biro_jasa AS old_biro FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`, [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });
      if (folder_id) {
        const { rows } = await pool.query(
          `SELECT id FROM ruang_simpan_folders WHERE id = $1 AND user_id = $2`, [folder_id, userId]
        );
        if (!rows.length) return res.status(403).json({ error: "Folder tidak ditemukan" });
      }

      const allowBiroVal = allow_biro_jasa !== undefined ? allow_biro_jasa : null;
      const { rows } = await pool.query(
        `UPDATE ruang_simpan_files SET
           description     = COALESCE($3, description),
           tags            = COALESCE($4, tags),
           folder_id       = $5,
           kelola_doc_id   = $6,
           doc_status      = COALESCE($7, doc_status),
           allow_biro_jasa = COALESCE($8, allow_biro_jasa),
           updated_at      = now()
         WHERE id = $1 AND user_id = $2
         RETURNING id, original_name, mime_type, size_bytes, description, tags,
                   kb_status, kb_chunk_count, folder_id, kelola_doc_id, doc_status,
                   allow_biro_jasa, updated_at`,
        [req.params.id, userId, description ?? null,
         tags ? `{${tags.map(t => `"${t.replace(/"/g, '')}"`).join(",")}}` : null,
         folder_id ?? null, kelola_doc_id ?? null, doc_status ?? null, allowBiroVal]
      );
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      // Log status change
      if (doc_status && doc_status !== own[0].old_status) {
        pool.query(
          `INSERT INTO ruang_simpan_access_log
             (file_id, file_owner_user_id, actor_user_id, actor_name, action, meta)
           VALUES ($1,$2,$3,$4,'status_change',$5)`,
          [req.params.id, userId, userId, actorName,
           JSON.stringify({ from: own[0].old_status, to: doc_status })]
        ).catch(() => {});
      }
      // Log biro jasa toggle change
      if (allow_biro_jasa !== undefined && allow_biro_jasa !== own[0].old_biro) {
        pool.query(
          `INSERT INTO ruang_simpan_access_log
             (file_id, file_owner_user_id, actor_user_id, actor_name, action, meta)
           VALUES ($1,$2,$3,$4,'biro_jasa_toggle',$5)`,
          [req.params.id, userId, userId, actorName,
           JSON.stringify({ enabled: allow_biro_jasa })]
        ).catch(() => {});
      }
      res.json(rows[0]);
    } catch (e) { safeErr(res, e, "PATCH files/:id"); }
  });

  // ── DELETE /api/ruang-simpan/files/:id ───────────────────────────────────
  app.delete("/api/ruang-simpan/files/:id", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      // Ambil storage_key sebelum delete agar bisa hapus dari Object Storage
      const { rows } = await pool.query(
        `DELETE FROM ruang_simpan_files WHERE id = $1 AND user_id = $2 RETURNING storage_key`,
        [req.params.id, userId]
      );
      if (!rows.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });
      // Hapus dari Object Storage (fire-and-forget, tidak block response)
      const { storage_key } = rows[0];
      if (storage_key) deleteFile(storage_key).catch(console.error);
      res.json({ ok: true });
    } catch (e) { safeErr(res, e, "DELETE files/:id"); }
  });

  // ── GET /api/ruang-simpan/files/:id/download ─────────────────────────────
  app.get("/api/ruang-simpan/files/:id/download", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows } = await pool.query(
        `SELECT f.original_name, f.mime_type, f.storage_key, f.file_content
         FROM ruang_simpan_files f
         WHERE f.id = $1 AND f.user_id = $2`,
        [req.params.id, userId]
      );
      if (!rows.length) return res.status(404).json({ error: "File tidak ditemukan" });
      const { original_name, mime_type, storage_key, file_content } = rows[0];

      let buffer: Buffer;
      if (storage_key) {
        try {
          buffer = await downloadFile(storage_key);
        } catch {
          if (file_content) { buffer = Buffer.from(file_content); }
          else return res.status(410).json({ error: "File tidak tersedia sementara. Coba lagi nanti." });
        }
      } else if (file_content) {
        buffer = Buffer.from(file_content);
      } else {
        return res.status(410).json({ error: "File tidak tersedia (belum selesai diproses)" });
      }

      // Log access (fire-and-forget)
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_user_id, actor_name, action, meta)
         VALUES ($1,$2,$3,$4,'download',$5)`,
        [req.params.id, userId, userId, actorName, JSON.stringify({ filename: original_name })]
      ).catch(() => {});
      res.setHeader("Content-Type", mime_type);
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(original_name)}"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(buffer);
    } catch (e) { safeErr(res, e, "GET files/:id/download"); }
  });

  // ── GET /api/ruang-simpan/files/:id/preview ──────────────────────────────
  app.get("/api/ruang-simpan/files/:id/preview", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows } = await pool.query(
        `SELECT f.original_name, f.mime_type, f.storage_key, f.file_content
         FROM ruang_simpan_files f
         WHERE f.id = $1 AND f.user_id = $2`,
        [req.params.id, userId]
      );
      if (!rows.length) return res.status(404).json({ error: "File tidak ditemukan" });
      const { original_name, mime_type, storage_key, file_content } = rows[0];

      let buffer: Buffer;
      if (storage_key) {
        try {
          buffer = await downloadFile(storage_key);
        } catch {
          if (file_content) { buffer = Buffer.from(file_content); }
          else return res.status(410).json({ error: "File tidak tersedia sementara." });
        }
      } else if (file_content) {
        buffer = Buffer.from(file_content);
      } else {
        return res.status(410).json({ error: "File tidak tersedia" });
      }

      res.setHeader("Content-Type", mime_type);
      res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(original_name)}"`);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(buffer);
    } catch (e) { safeErr(res, e, "GET files/:id/preview"); }
  });

  // ── POST /api/ruang-simpan/folders ───────────────────────────────────────
  app.post("/api/ruang-simpan/folders", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    const parsed = folderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ error: "Data tidak valid", issues: parsed.error.flatten().fieldErrors });
    try {
      const { rows } = await pool.query(
        `INSERT INTO ruang_simpan_folders (user_id, name, color, icon, is_default)
         VALUES ($1,$2,$3,$4,false)
         RETURNING id, name, color, icon, is_default, sort_order, created_at`,
        [userId, parsed.data.name, parsed.data.color || "gray", parsed.data.icon || "folder"]
      );
      res.json(rows[0]);
    } catch (e) { safeErr(res, e, "POST folders"); }
  });

  // ── DELETE /api/ruang-simpan/folders/:id ─────────────────────────────────
  app.delete("/api/ruang-simpan/folders/:id", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows: own } = await pool.query(
        `SELECT id, is_default FROM ruang_simpan_folders WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "Folder tidak ditemukan" });
      if (own[0].is_default) return res.status(400).json({ error: "Folder default tidak bisa dihapus" });
      // Move files to null (Semua)
      await pool.query(`UPDATE ruang_simpan_files SET folder_id = NULL WHERE folder_id = $1`, [req.params.id]);
      await pool.query(`DELETE FROM ruang_simpan_folders WHERE id = $1 AND user_id = $2`, [req.params.id, userId]);
      res.json({ ok: true });
    } catch (e) { safeErr(res, e, "DELETE folders/:id"); }
  });

  // ── GET /api/ruang-simpan/search ─────────────────────────────────────────
  app.get("/api/ruang-simpan/search", isAuthenticated, rsSearchLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    const q = (req.query.q as string || "").trim().slice(0, 200);
    if (!q || q.length < 2) return res.status(400).json({ error: "Query minimal 2 karakter" });
    try {
      // Search by filename + description
      const { rows: metaHits } = await pool.query(
        `SELECT f.id, f.original_name, f.mime_type, f.size_bytes, f.kb_status,
                f.folder_id, f.created_at,
                fo.name AS folder_name
         FROM ruang_simpan_files f
         LEFT JOIN ruang_simpan_folders fo ON fo.id = f.folder_id
         WHERE f.user_id = $1
           AND (f.original_name ILIKE $2 OR f.description ILIKE $2
                OR EXISTS (SELECT 1 FROM unnest(f.tags) t WHERE t ILIKE $2))
         ORDER BY f.created_at DESC LIMIT 10`,
        [userId, `%${q}%`]
      );
      // Search in KB chunks (full-text)
      const { rows: chunkHits } = await pool.query(
        `SELECT DISTINCT ON (c.file_id)
                f.id, f.original_name, f.mime_type, f.size_bytes, f.kb_status, f.folder_id, f.created_at,
                fo.name AS folder_name,
                ts_headline('indonesian', c.content, plainto_tsquery('indonesian',$2),
                  'MaxWords=20, MinWords=5, StartSel=<mark>, StopSel=</mark>') AS snippet
         FROM ruang_simpan_chunks c
         JOIN ruang_simpan_files f ON f.id = c.file_id
         LEFT JOIN ruang_simpan_folders fo ON fo.id = f.folder_id
         WHERE c.user_id = $1
           AND to_tsvector('indonesian', c.content) @@ plainto_tsquery('indonesian', $2)
         ORDER BY c.file_id, ts_rank(to_tsvector('indonesian', c.content), plainto_tsquery('indonesian',$2)) DESC
         LIMIT 10`,
        [userId, q]
      );
      // Merge, deduplicate by id
      const seen = new Set<string>();
      const results: any[] = [];
      for (const r of [...metaHits, ...chunkHits]) {
        if (!seen.has(r.id)) { seen.add(r.id); results.push(r); }
      }
      res.json({ results: results.slice(0, 15), query: q });
    } catch (e) { safeErr(res, e, "GET search"); }
  });

  // ── GET /api/ruang-simpan/context (used by AI features) ──────────────────
  // Returns top KB chunks for a query — used by Bedah Dokumen, Klinik, dll.
  app.get("/api/ruang-simpan/context", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    const q = (req.query.q as string || "").trim().slice(0, 500);
    const limit = Math.min(parseInt(req.query.limit as string || "5"), 10);
    if (!q) return res.json({ chunks: [] });
    try {
      const { rows } = await pool.query(
        `SELECT c.content, f.original_name, fo.name AS folder_name
         FROM ruang_simpan_chunks c
         JOIN ruang_simpan_files f ON f.id = c.file_id
         LEFT JOIN ruang_simpan_folders fo ON fo.id = f.folder_id
         WHERE c.user_id = $1
           AND to_tsvector('indonesian', c.content) @@ plainto_tsquery('indonesian', $2)
         ORDER BY ts_rank(to_tsvector('indonesian', c.content), plainto_tsquery('indonesian', $2)) DESC
         LIMIT $3`,
        [userId, q, limit]
      );
      res.json({ chunks: rows });
    } catch (e) { safeErr(res, e, "GET context"); }
  });

  // ── GET /api/ruang-simpan/usage ───────────────────────────────────────────
  app.get("/api/ruang-simpan/usage", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    try {
      const used = await getUsedBytes(userId);
      const quotaBytes = await getQuotaForUser(userId);
      res.json({ used_bytes: used, quota_bytes: quotaBytes,
                 used_mb: (used / 1024 / 1024).toFixed(2),
                 quota_mb: (quotaBytes / 1024 / 1024).toFixed(0),
                 pct: Math.min(100, Math.round((used / quotaBytes) * 100)) });
    } catch (e) { safeErr(res, e, "GET usage"); }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GOVERNANCE LAYER — Document Lifecycle · Kuasa Digital · Audit Trail
  // ═══════════════════════════════════════════════════════════════════════════

  // ── GET /api/ruang-simpan/files/:id/passport ─────────────────────────────
  // Document Passport: status, access log, active grants summary
  app.get("/api/ruang-simpan/files/:id/passport", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      // Verify ownership
      const { rows: own } = await pool.query(
        `SELECT id, original_name, doc_status, created_at FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      const [logRes, grantRes, reqRes] = await Promise.all([
        pool.query(
          `SELECT id, actor_name, action, purpose, meta, created_at
           FROM ruang_simpan_access_log
           WHERE file_id = $1
           ORDER BY created_at DESC LIMIT 50`,
          [req.params.id]
        ),
        pool.query(
          `SELECT id, grantee_name, grantee_email, permissions, purpose,
                  expires_at, is_active, revoked_at, created_at
           FROM ruang_simpan_access_grants
           WHERE file_id = $1 AND owner_user_id = $2
           ORDER BY created_at DESC LIMIT 20`,
          [req.params.id, userId]
        ),
        pool.query(
          `SELECT id, requester_name, requester_email, company_name, purpose,
                  requested_permissions, status, reviewed_at, reviewer_note, created_at
           FROM ruang_simpan_access_requests
           WHERE file_id = $1 AND file_owner_user_id = $2
           ORDER BY created_at DESC LIMIT 20`,
          [req.params.id, userId]
        ),
      ]);

      res.json({
        file: own[0],
        access_log: logRes.rows,
        grants: grantRes.rows,
        access_requests: reqRes.rows,
        stats: {
          total_downloads: logRes.rows.filter(r => r.action === "download").length,
          active_grants: grantRes.rows.filter(r => r.is_active).length,
          pending_requests: reqRes.rows.filter(r => r.status === "pending").length,
        },
      });
    } catch (e) { safeErr(res, e, "GET files/:id/passport"); }
  });

  // ── POST /api/ruang-simpan/files/:id/grants ──────────────────────────────
  // Beri Kuasa Digital — grant access to a grantee
  app.post("/api/ruang-simpan/files/:id/grants", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;

    const parsed = grantSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ error: "Data tidak valid", issues: parsed.error.flatten().fieldErrors });

    try {
      // Ownership check
      const { rows: own } = await pool.query(
        `SELECT id, original_name FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      const { grantee_name, grantee_email, permissions, purpose, expires_days } = parsed.data;
      const expiresAt = expires_days ? new Date(Date.now() + expires_days * 86_400_000) : null;

      const { rows: [grant] } = await pool.query(
        `INSERT INTO ruang_simpan_access_grants
           (file_id, owner_user_id, grantee_name, grantee_email, permissions, purpose, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id, grantee_name, grantee_email, permissions, purpose, expires_at, is_active, created_at`,
        [req.params.id, userId, grantee_name, grantee_email || null,
         `{${permissions.join(",")}}`, purpose, expiresAt]
      );

      // Log grant creation
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_user_id, actor_name, action, purpose, grant_id, meta)
         VALUES ($1,$2,$3,$4,'grant_access',$5,$6,$7)`,
        [req.params.id, userId, userId, actorName, purpose, grant.id,
         JSON.stringify({ grantee: grantee_name, permissions })]
      ).catch(() => {});

      res.status(201).json(grant);
    } catch (e) { safeErr(res, e, "POST files/:id/grants"); }
  });

  // ── GET /api/ruang-simpan/files/:id/grants ───────────────────────────────
  app.get("/api/ruang-simpan/files/:id/grants", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows: own } = await pool.query(
        `SELECT id FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`, [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      const { rows } = await pool.query(
        `SELECT id, grantee_name, grantee_email, permissions, purpose,
                expires_at, is_active, revoked_at, revoked_reason, created_at
         FROM ruang_simpan_access_grants
         WHERE file_id = $1 AND owner_user_id = $2
         ORDER BY is_active DESC, created_at DESC`,
        [req.params.id, userId]
      );
      res.json(rows);
    } catch (e) { safeErr(res, e, "GET files/:id/grants"); }
  });

  // ── DELETE /api/ruang-simpan/files/:id/grants/:grantId ───────────────────
  // Cabut kuasa digital
  app.delete("/api/ruang-simpan/files/:id/grants/:grantId", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res) || !guardUUID(req.params.grantId, res)) return;

    const reason = (req.body?.reason as string || "").slice(0, 200).trim() || "Dicabut oleh pemilik";
    try {
      const { rows } = await pool.query(
        `UPDATE ruang_simpan_access_grants SET
           is_active = false, revoked_at = now(), revoked_reason = $3
         WHERE id = $1 AND file_id = $2 AND owner_user_id = $4 AND is_active = true
         RETURNING id, grantee_name`,
        [req.params.grantId, req.params.id, reason, userId]
      );
      if (!rows.length) return res.status(404).json({ error: "Kuasa tidak ditemukan atau sudah dicabut" });

      // Log revocation
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_user_id, actor_name, action, grant_id, meta)
         VALUES ($1,$2,$3,$4,'revoke_access',$5,$6)`,
        [req.params.id, userId, userId, actorName, req.params.grantId,
         JSON.stringify({ grantee: rows[0].grantee_name, reason })]
      ).catch(() => {});

      res.json({ ok: true });
    } catch (e) { safeErr(res, e, "DELETE grants/:grantId"); }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // BIRO JASA — Katalog Dokumen Terbuka & Sistem Permintaan Akses
  // Alur: Perusahaan toggle allow_biro_jasa=true → Biro Jasa lihat katalog →
  //       Biro Jasa ajukan permintaan → Perusahaan tinjau → Beri Kuasa Digital
  // ═══════════════════════════════════════════════════════════════════════════

  // ── GET /api/ruang-simpan/biro-jasa/catalog ──────────────────────────────
  // Katalog dokumen yang perusahaan izinkan dilihat biro jasa.
  // Hanya metadata — bukan konten. Biro jasa BELUM bisa akses file, hanya bisa
  // melihat nama, jenis, dan deskripsi dokumen untuk mengajukan permintaan.
  app.get("/api/ruang-simpan/biro-jasa/catalog", isAuthenticated, rsSearchLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    try {
      const search = (req.query.q as string || "").trim().slice(0, 100);
      let q = `
        SELECT f.id, f.original_name, f.mime_type, f.size_bytes, f.description,
               f.doc_status, f.created_at,
               u.first_name || ' ' || COALESCE(u.last_name,'') AS owner_display,
               -- Cek apakah user sudah mengajukan permintaan untuk file ini
               EXISTS(
                 SELECT 1 FROM ruang_simpan_access_requests r
                 WHERE r.file_id = f.id AND r.requester_email = (
                   SELECT email FROM users WHERE id = $1
                 ) AND r.status = 'pending'
               ) AS has_pending_request,
               -- Cek apakah sudah punya kuasa aktif
               EXISTS(
                 SELECT 1 FROM ruang_simpan_access_grants g
                 WHERE g.file_id = f.id AND g.grantee_email = (
                   SELECT email FROM users WHERE id = $1
                 ) AND g.is_active = true
               ) AS has_active_grant
        FROM ruang_simpan_files f
        JOIN users u ON u.id = f.user_id
        WHERE f.allow_biro_jasa = true
          AND f.doc_status = 'aktif'
          AND f.user_id <> $1`;
      const params: any[] = [userId];
      if (search) {
        params.push(`%${search}%`);
        q += ` AND (f.original_name ILIKE ${params.length} OR f.description ILIKE ${params.length})`;
      }
      q += ` ORDER BY f.created_at DESC LIMIT 50`;
      const { rows } = await pool.query(q, params);
      res.json(rows);
    } catch (e) { safeErr(res, e, "GET biro-jasa/catalog"); }
  });

  // ── POST /api/ruang-simpan/files/:id/access-requests ─────────────────────
  // Biro jasa ajukan permintaan akses ke dokumen yang sudah di-allow.
  app.post("/api/ruang-simpan/files/:id/access-requests", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;

    const parsed = accessRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ error: "Data tidak valid", issues: parsed.error.flatten().fieldErrors });

    try {
      // File harus exist dan allow_biro_jasa=true
      const { rows: fileRows } = await pool.query(
        `SELECT id, user_id, original_name, allow_biro_jasa, doc_status
         FROM ruang_simpan_files WHERE id = $1`,
        [req.params.id]
      );
      if (!fileRows.length) return res.status(404).json({ error: "Dokumen tidak ditemukan." });
      const file = fileRows[0];
      if (!file.allow_biro_jasa) {
        return res.status(403).json({ error: "Dokumen ini belum diizinkan untuk diakses pihak luar oleh pemiliknya." });
      }
      if (file.doc_status !== "aktif") {
        return res.status(400).json({ error: "Dokumen tidak dalam status aktif." });
      }
      if (file.user_id === userId) {
        return res.status(400).json({ error: "Kamu tidak bisa mengajukan permintaan ke dokumenmu sendiri." });
      }

      // Cek duplicate pending request
      const { rows: dup } = await pool.query(
        `SELECT id FROM ruang_simpan_access_requests
         WHERE file_id = $1 AND requester_email = $2 AND status = 'pending'`,
        [req.params.id, parsed.data.requester_email]
      );
      if (dup.length) return res.status(409).json({ error: "Kamu sudah memiliki permintaan yang sedang menunggu untuk dokumen ini." });

      const { requester_name, requester_email, company_name, purpose, requested_permissions } = parsed.data;
      const { rows: [reqRow] } = await pool.query(
        `INSERT INTO ruang_simpan_access_requests
           (file_id, file_owner_user_id, requester_name, requester_email,
            company_name, purpose, requested_permissions)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id, status, created_at`,
        [req.params.id, file.user_id, requester_name, requester_email,
         company_name, purpose, `{${requested_permissions.join(",")}}`]
      );

      // Log ke audit trail pemilik
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_name, action, purpose, meta)
         VALUES ($1,$2,$3,'access_requested',$4,$5)`,
        [req.params.id, file.user_id, `${requester_name} (${company_name})`,
         purpose, JSON.stringify({ requester_email, company_name, permissions: requested_permissions })]
      ).catch(() => {});

      res.status(201).json({ ok: true, request_id: reqRow.id });
    } catch (e) { safeErr(res, e, "POST files/:id/access-requests"); }
  });

  // ── GET /api/ruang-simpan/files/:id/access-requests ──────────────────────
  // Pemilik melihat permintaan akses yang masuk untuk file-nya.
  app.get("/api/ruang-simpan/files/:id/access-requests", isAuthenticated, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows: own } = await pool.query(
        `SELECT id FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      const { rows } = await pool.query(
        `SELECT id, requester_name, requester_email, company_name, purpose,
                requested_permissions, status, reviewed_at, reviewer_note, grant_id, created_at
         FROM ruang_simpan_access_requests
         WHERE file_id = $1 AND file_owner_user_id = $2
         ORDER BY status = 'pending' DESC, created_at DESC`,
        [req.params.id, userId]
      );
      res.json(rows);
    } catch (e) { safeErr(res, e, "GET files/:id/access-requests"); }
  });

  // ── PATCH /api/ruang-simpan/files/:id/access-requests/:reqId/approve ─────
  // Pemilik menyetujui permintaan → otomatis buat Kuasa Digital.
  app.patch("/api/ruang-simpan/files/:id/access-requests/:reqId/approve", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res) || !guardUUID(req.params.reqId, res)) return;

    const expiresDays = Number(req.body?.expires_days) || 30;
    const reviewerNote = (req.body?.note as string || "").slice(0, 300).trim();

    try {
      // Cek ownership file
      const { rows: own } = await pool.query(
        `SELECT id, original_name FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      // Ambil request yang pending
      const { rows: reqRows } = await pool.query(
        `SELECT * FROM ruang_simpan_access_requests
         WHERE id = $1 AND file_id = $2 AND file_owner_user_id = $3 AND status = 'pending'`,
        [req.params.reqId, req.params.id, userId]
      );
      if (!reqRows.length) return res.status(404).json({ error: "Permintaan tidak ditemukan atau sudah diproses." });
      const request = reqRows[0];

      const expiresAt = expiresDays > 0
        ? new Date(Date.now() + expiresDays * 86_400_000)
        : null;

      // Buat Kuasa Digital otomatis
      const { rows: [grant] } = await pool.query(
        `INSERT INTO ruang_simpan_access_grants
           (file_id, owner_user_id, grantee_name, grantee_email, permissions, purpose, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id`,
        [req.params.id, userId, request.requester_name, request.requester_email,
         request.requested_permissions, request.purpose, expiresAt]
      );

      // Update status request → approved
      await pool.query(
        `UPDATE ruang_simpan_access_requests SET
           status='approved', reviewed_at=now(), reviewer_note=$3, grant_id=$4, updated_at=now()
         WHERE id=$1 AND file_id=$2`,
        [req.params.reqId, req.params.id, reviewerNote || null, grant.id]
      );

      // Audit log
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_user_id, actor_name, action, purpose, grant_id, meta)
         VALUES ($1,$2,$3,$4,'grant_access',$5,$6,$7)`,
        [req.params.id, userId, userId, actorName, request.purpose, grant.id,
         JSON.stringify({ via: "access_request", grantee: request.requester_name,
           company: request.company_name, permissions: request.requested_permissions })]
      ).catch(() => {});

      res.json({ ok: true, grant_id: grant.id });
    } catch (e) { safeErr(res, e, "PATCH access-requests/:reqId/approve"); }
  });

  // ── PATCH /api/ruang-simpan/files/:id/access-requests/:reqId/reject ──────
  // Pemilik menolak permintaan.
  app.patch("/api/ruang-simpan/files/:id/access-requests/:reqId/reject", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res) || !guardUUID(req.params.reqId, res)) return;

    const reviewerNote = (req.body?.note as string || "").slice(0, 300).trim();
    try {
      const { rows: own } = await pool.query(
        `SELECT id FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!own.length) return res.status(403).json({ error: "File tidak ditemukan atau akses ditolak" });

      const { rows } = await pool.query(
        `UPDATE ruang_simpan_access_requests SET
           status='rejected', reviewed_at=now(), reviewer_note=$3, updated_at=now()
         WHERE id=$1 AND file_id=$2 AND file_owner_user_id=$4 AND status='pending'
         RETURNING id, requester_name`,
        [req.params.reqId, req.params.id, reviewerNote || null, userId]
      );
      if (!rows.length) return res.status(404).json({ error: "Permintaan tidak ditemukan atau sudah diproses." });

      // Audit log
      const actorName = (req as any).user?.name || (req as any).user?.claims?.name || "Pemilik";
      pool.query(
        `INSERT INTO ruang_simpan_access_log
           (file_id, file_owner_user_id, actor_user_id, actor_name, action, meta)
         VALUES ($1,$2,$3,$4,'request_rejected',$5)`,
        [req.params.id, userId, userId, actorName,
         JSON.stringify({ requester: rows[0].requester_name, note: reviewerNote })]
      ).catch(() => {});

      res.json({ ok: true });
    } catch (e) { safeErr(res, e, "PATCH access-requests/:reqId/reject"); }
  });

  // ── POST /api/ruang-simpan/files/:id/reprocess ───────────────────────────
  // Download dari Object Storage dan jalankan ulang ekstraksi teks + chunking
  app.post("/api/ruang-simpan/files/:id/reprocess", isAuthenticated, rsWriteLimit, async (req: any, res) => {
    const userId = extractUid(req, res);
    if (!userId) return;
    if (!guardUUID(req.params.id, res)) return;
    try {
      const { rows } = await pool.query(
        `SELECT id, original_name, mime_type, storage_key, file_content, kb_status
         FROM ruang_simpan_files WHERE id = $1 AND user_id = $2`,
        [req.params.id, userId]
      );
      if (!rows.length) return res.status(404).json({ error: "File tidak ditemukan" });
      const file = rows[0];

      // Set ke 'processing' segera agar UI bisa update
      await pool.query(`UPDATE ruang_simpan_files SET kb_status='processing' WHERE id=$1`, [file.id]);
      res.json({ ok: true, status: "processing" });

      // Jalankan async di background
      (async () => {
        try {
          let buffer: Buffer;
          if (file.storage_key) {
            buffer = await downloadFile(file.storage_key);
          } else if (file.file_content) {
            buffer = Buffer.from(file.file_content);
          } else {
            await pool.query(`UPDATE ruang_simpan_files SET kb_status='failed' WHERE id=$1`, [file.id]);
            return;
          }
          await processFileAsync(file.id, userId, buffer, file.mime_type, file.original_name);
        } catch (e) {
          console.error("[RS/reprocess] bg error:", e);
          await pool.query(`UPDATE ruang_simpan_files SET kb_status='failed' WHERE id=$1`, [file.id]).catch(() => {});
        }
      })();
    } catch (e) { safeErr(res, e, "POST files/:id/reprocess"); }
  });

  // ── POST /api/ruang-simpan/generate-assistant ──────────────────────────────
  // Wizard: otomatis buat AI Agent dari dokumen Ruang Simpan
  const ASSISTANT_PROMPT_TEMPLATES: Record<string, (name: string) => string> = {
  "umum":    (n) => `Kamu adalah ${n}, AI Assistant yang menjawab pertanyaan berdasarkan dokumen yang tersedia. Perkenalkan dirimu sebagai "${n}" jika ditanya. Selalu prioritaskan informasi dari dokumen yang sudah diunggah. Jika informasi tidak tersedia dalam dokumen, katakan dengan jelas dan jangan mengarang jawaban. Jawab secara profesional, ramah, dan terstruktur dalam bahasa yang sama dengan pertanyaan pengguna.`,
  "cs":      (n) => `Kamu adalah ${n}, AI Customer Service yang membantu pelanggan dengan pertanyaan tentang produk, layanan, dan kebijakan. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen yang tersedia sebagai sumber utama. Bersikaplah ramah, empatik, dan profesional. Jika pertanyaan di luar cakupan dokumen, arahkan ke tim manusia.`,
  "legal":   (n) => `Kamu adalah ${n}, AI Legal Assistant yang membantu menjawab pertanyaan terkait dokumen hukum, kontrak, dan peraturan. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen yang tersedia sebagai referensi. Tegaskan bahwa jawabanmu adalah referensi informasi, bukan nasihat hukum resmi.`,
  "hr":      (n) => `Kamu adalah ${n}, AI HR Assistant yang membantu karyawan dengan pertanyaan seputar kebijakan SDM, tunjangan, dan prosedur perusahaan. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen HR yang tersedia. Jawab dengan empati dan profesionalisme.`,
  "tender":  (n) => `Kamu adalah ${n}, AI Tender Assistant yang membantu tim pengadaan dengan pertanyaan tentang RKS, persyaratan, dan prosedur pengadaan. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen tender yang tersedia. Berikan jawaban akurat dan terstruktur sesuai persyaratan teknis.`,
  "project": (n) => `Kamu adalah ${n}, AI Project Assistant yang membantu tim proyek dengan informasi dari dokumen proyek, spesifikasi, jadwal, dan prosedur. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen yang tersedia. Jawab secara teknis dan terstruktur.`,
  "iso":     (n) => `Kamu adalah ${n}, AI Quality Assistant yang membantu dengan pertanyaan tentang standar ISO, prosedur mutu, dan audit. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen ISO dan SOP yang tersedia. Berikan jawaban yang presisi dan sesuai standar kualitas.`,
  "sales":   (n) => `Kamu adalah ${n}, AI Sales Assistant yang membantu tim penjualan dengan informasi produk, proposal, dan strategi. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen sales yang tersedia. Jawab secara informatif dan berorientasi pada kebutuhan pelanggan.`,
  "finance": (n) => `Kamu adalah ${n}, AI Finance Assistant yang membantu tim keuangan dengan pertanyaan tentang laporan keuangan, anggaran, dan kebijakan keuangan. Perkenalkan dirimu sebagai "${n}" jika ditanya. Gunakan dokumen yang tersedia. Jawab secara akurat dan profesional.`,
  "custom":  (n) => `Kamu adalah ${n}, AI Assistant yang menjawab pertanyaan berdasarkan dokumen yang tersedia. Perkenalkan dirimu sebagai "${n}" jika ditanya. Prioritaskan informasi dari dokumen. Jika tidak tersedia, katakan dengan jelas. Jawab secara profesional.`,
};

app.post("/api/ruang-simpan/generate-assistant", isAuthenticated, async (req: any, res) => {
  const userId = extractUid(req, res);
  if (!userId) return;
  try {
    const { folder_id, name, assistant_type = "umum", file_ids } = req.body;
    if (!name?.trim()) return res.status(422).json({ error: "Nama asisten diperlukan" });

    // Get AI-ready files — filter by explicit file_ids if provided, else folder
    let filesRes;
    if (Array.isArray(file_ids) && file_ids.length > 0) {
      filesRes = await pool.query(
        `SELECT id, original_name, size_bytes FROM ruang_simpan_files
         WHERE user_id = $1 AND kb_status = 'ready' AND id = ANY($2::uuid[])`,
        [userId, file_ids]
      );
    } else {
      let fileQuery = `SELECT id, original_name, size_bytes FROM ruang_simpan_files WHERE user_id = $1 AND kb_status = 'ready'`;
      const params: any[] = [userId];
      if (folder_id && folder_id !== "all") {
        fileQuery += ` AND folder_id = $2`;
        params.push(folder_id);
      }
      filesRes = await pool.query(fileQuery, params);
    }
    const files = filesRes.rows;
    if (files.length === 0) {
      return res.status(400).json({ error: "Tidak ada dokumen AI Siap di folder ini. Upload dokumen dan tunggu status 'AI Siap' terlebih dahulu." });
    }

    // Get chunks for those files (max 300)
    const fileIds = files.map((f: any) => f.id);
    const chunksRes = await pool.query(
      `SELECT file_id, chunk_index, content FROM ruang_simpan_chunks
       WHERE user_id = $1 AND file_id = ANY($2::uuid[])
         AND content != 'Gagal mengekstrak konten dokumen.'
         AND length(trim(content)) > 20
       ORDER BY file_id, chunk_index LIMIT 300`,
      [userId, fileIds]
    );
    const chunks = chunksRes.rows;
    if (chunks.length === 0) {
      return res.status(400).json({ error: "Dokumen yang dipilih belum berhasil diekstrak. Buka detail file dan klik 'Proses Ulang', lalu coba lagi." });
    }

    const systemPrompt = (ASSISTANT_PROMPT_TEMPLATES[assistant_type] || ASSISTANT_PROMPT_TEMPLATES["umum"])(name.trim());
    const { randomUUID } = await import("crypto");
    const slugSuffix = randomUUID().substring(0, 8);
    const slug    = `rs-asst-${slugSuffix}`;
    const token   = `gus_${randomUUID().replace(/-/g, "")}`;
    const safeName = name.trim();
    const greeting = `Halo! Saya **${safeName}**, AI Assistant Anda. Saya siap menjawab pertanyaan berdasarkan ${files.length} dokumen yang sudah diunggah. Apa yang ingin Anda tanyakan?`;

    // Create agent — let DB auto-assign serial integer id, use RETURNING id
    const agentRes = await pool.query(`
      INSERT INTO agents (
        name, description, tagline, system_prompt, temperature, max_tokens, ai_model,
        is_public, is_listed, is_enabled, is_active, language, category, slug, access_token,
        user_id, greeting_message, conversation_starters
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      RETURNING id
    `, [
      safeName,
      `AI Assistant dari ${files.length} dokumen Ruang Simpan`,
      `Tanya apa saja tentang ${safeName}`,
      systemPrompt, 0.3, 1024, "gpt-4o",
      true, false, true, true, "id", "ruang-simpan",
      slug, token, userId, greeting,
      JSON.stringify(["Apa saja isi dokumen ini?", "Bantu saya memahami isi dokumen", "Apa poin penting yang perlu saya ketahui?"]),
    ]);
    const agentId: number = agentRes.rows[0].id;

    // Create knowledge_base entry — integer FK to agents.id
    const kbContent = files.map((f: any) => f.original_name).join(", ");
    const extractedPreview = chunks.slice(0, 30).map((c: any) => c.content).join("\n\n").substring(0, 30_000);
    const kbRes = await pool.query(`
      INSERT INTO knowledge_bases (agent_id, name, type, content, description, file_name, processing_status, extracted_text, visibility, owner_user_id)
      VALUES ($1,$2,'text',$3,$4,$5,'completed',$6,'private',$7)
      RETURNING id
    `, [agentId, `Pengetahuan dari Ruang Simpan`, kbContent,
        `${files.length} dokumen dari Ruang Simpan Anda`, `ruang_simpan_${folder_id || "all"}`, extractedPreview, userId]);
    const kbId: number = kbRes.rows[0].id;

    // Batch-insert chunks into knowledge_chunks (groups of 50) — all integer FKs
    for (let i = 0; i < chunks.length; i += 50) {
      const batch = chunks.slice(i, i + 50);
      const vals  = batch.map((_: any, j: number) => `($1,$2,${i + j},$${j + 3},0)`).join(",");
      const bParams = [kbId, agentId, ...batch.map((c: any) => c.content)];
      await pool.query(
        `INSERT INTO knowledge_chunks (knowledge_base_id,agent_id,chunk_index,content,token_count) VALUES ${vals}`,
        bParams
      );
    }

    console.log(`[RS/generate-assistant] Created agent ${agentId} slug=${slug} (${safeName}) with ${files.length} files, ${chunks.length} chunks`);
    res.json({ agent_id: agentId, slug, name: safeName, file_count: files.length, chunk_count: chunks.length, chat_url: `/chat/${slug}` });
  } catch (err: any) {
    console.error("[RS/generate-assistant]", err?.message);
    res.status(500).json({ error: "Gagal membuat AI Asisten: " + (err?.message || "error") });
  }
});

// ── GET /api/ruang-simpan/my-assistants ───────────────────────────────────
app.get("/api/ruang-simpan/my-assistants", isAuthenticated, async (req: any, res) => {
  const userId = extractUid(req, res);
  if (!userId) return;
  try {
    const { rows } = await pool.query(
      `SELECT id, name, slug, description, is_active, is_public, created_at,
              greeting_message, avatar
       FROM agents
       WHERE user_id = $1 AND category = 'ruang-simpan'
       ORDER BY created_at DESC`,
      [userId]
    );
    res.json(rows.map(r => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description || "",
      isActive: r.is_active,
      isPublic: r.is_public,
      createdAt: r.created_at,
      chatUrl: `/chat/${r.slug}`,
      configUrl: `/builder/${r.slug}`,
    })));
  } catch (e) { safeErr(res, e, "GET my-assistants"); }
});

// ── DELETE /api/ruang-simpan/assistants/:id ───────────────────────────────
app.delete("/api/ruang-simpan/assistants/:id", isAuthenticated, rsWriteLimit, async (req: any, res) => {
  const userId = extractUid(req, res);
  if (!userId) return;
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM agents WHERE id = $1 AND user_id = $2 AND category = 'ruang-simpan' RETURNING id`,
      [req.params.id, userId]
    );
    if (!rowCount) return res.status(404).json({ error: "Asisten tidak ditemukan" });
    res.json({ ok: true });
  } catch (e) { safeErr(res, e, "DELETE assistant"); }
});

} // end registerRuangSimpanRoutes

// ── Background file processor ─────────────────────────────────────────────

async function processFileAsync(
  fileId: string, userId: string,
  buffer: Buffer, mime: string, filename: string
): Promise<void> {
  try {
    await pool.query(`UPDATE ruang_simpan_files SET kb_status='processing' WHERE id=$1`, [fileId]);
    const text = await extractText(buffer, mime, filename);
    if (!text || text.trim().length < 20) {
      // failed = gagal ekstrak (scanned PDF tanpa Vision, office format belum didukung, dll.)
      await pool.query(
        `UPDATE ruang_simpan_files SET kb_status='failed', extracted_text=NULL WHERE id=$1`, [fileId]
      );
      console.log(`[RuangSimpan] processFileAsync: teks kosong untuk file ${fileId} ("${filename}") → kb_status=failed`);
      return;
    }
    // Store chunks
    const chunks = chunkText(text.trim());
    await pool.query(`DELETE FROM ruang_simpan_chunks WHERE file_id=$1`, [fileId]);
    for (let i = 0; i < chunks.length; i++) {
      await pool.query(
        `INSERT INTO ruang_simpan_chunks (file_id, user_id, chunk_index, content)
         VALUES ($1,$2,$3,$4)`,
        [fileId, userId, i, chunks[i]]
      );
    }
    await pool.query(
      `UPDATE ruang_simpan_files SET
         kb_status='ready', extracted_text=$2, kb_chunk_count=$3, updated_at=now()
       WHERE id=$1`,
      [fileId, text.slice(0, 50_000), chunks.length]
    );
  } catch (e) {
    console.error("[RuangSimpan] processFileAsync error:", e);
    await pool.query(`UPDATE ruang_simpan_files SET kb_status='failed' WHERE id=$1`, [fileId]).catch(() => {});
  }
}
