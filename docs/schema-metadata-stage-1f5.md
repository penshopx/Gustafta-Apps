# Tahap 1F.5 — Validasi Offline dan Metadata Supabase Live

**Tanggal:** 17 Desember 2026  
**Status:** Selesai. Satu koneksi live baca-saja berhasil setelah gerbang offline lulus.

## Runner dan gerbang hash

- Runner permanen di luar runtime aplikasi: `scripts/schema-metadata-stage-1f3.mjs`.
- SHA-256 sesudah validasi offline dan sebelum live: `f511345476f0a1e56038a9d2f11c75b31a01ab5f131919ab3df181a847bbebbc`.
- Hash dihitung ulang tepat sebelum koneksi dan kembali sesudah run; kedua hasil sama.
- Runner tidak diubah setelah validasi offline terakhir. Aplikasi tidak mengimpor runner.

## Validasi offline terakhir

Cluster PostgreSQL 16.10 yang baru memakai environment bersih dan hanya Unix socket; `listen_addresses` kosong dan guard menolak koneksi nonlokal.

| Bagian | Hasil |
|---|---|
| Schema | Lulus |
| Ekstensi | Lulus |
| Tabel/kolom | Lulus |
| Constraint | Lulus |
| Indeks | Lulus; indeks parsial dikenali melalui boolean tanpa predikat |
| Enum | Lulus |
| Sequence | Lulus |
| View/fungsi/trigger | Lulus tanpa definisi atau badan |
| RLS/policy | Lulus tanpa ekspresi policy |
| Identitas migrasi | Lulus pada kandidat sintetis yang ada dan kasus kandidat tidak ada |

Kasus kandidat migrasi ada mengembalikan satu identitas sintetis; kasus tidak ada berakhir dengan status `absent`, bukan kegagalan bagian. Uji kolom yang hilang pada relasi sintetis yang ada menghasilkan SQLSTATE `42703`; dua bagian sebelumnya tetap tersimpan, tidak ada retry, `ROLLBACK` dan penutupan klien terkonfirmasi. Literal sentinel pada default/check/policy tidak muncul dalam hasil. Cluster, runner proses, dan data sintetis sementara dibersihkan.

## Hasil satu koneksi live

Satu `pg.Client` membuka satu transaksi `READ ONLY`. `transaction_read_only=on` terkonfirmasi. Semua sepuluh bagian selesai; tidak ada retry atau koneksi pengganti. `ROLLBACK` dan penutupan klien terkonfirmasi. Run berakhir tanpa kegagalan.

Query hanya membaca katalog metadata pada schema non-sistem/non-terkelola. Tidak ada baris atau jumlah data aplikasi/pelanggan, isi dokumen, definisi SQL, literal default/check, badan fungsi, definisi view/trigger/policy, atau teks migrasi live yang dibaca.

| Jenis metadata yang diperiksa | Jumlah |
|---|---:|
| Schema non-sistem/non-terkelola | 1 |
| Ekstensi | 5 |
| Tabel | 136 |
| Kolom tabel | 1.635 |
| Constraint | 212 |
| Indeks | 261 |
| Indeks parsial | 19 |
| Tipe enum | 0 |
| Sequence | 115 |
| View/fungsi/trigger | 0 |
| Tabel dengan RLS aktif/forced atau policy | 0 |

Versi PostgreSQL live yang dilaporkan server adalah **17.6**.

## Identitas migrasi

`drizzle.config.ts` tidak menetapkan override migrasi. Kontrak lokal Drizzle Kit menetapkan kandidat PostgreSQL default `drizzle.__drizzle_migrations`; katalog live menunjukkan kandidat tersebut **absent**. Karena itu runner tidak membaca baris identitas dari kandidat default.

Metadata tabel juga menunjukkan `public.__drizzle_migrations` ada dengan kolom identitas yang bentuknya cocok. `scripts/data-copy/core.ts` mengenali nama tabel ini sebagai metadata, tetapi konfigurasi migrasi aktif tidak menetapkan schema `public`. Status otoritas tabel tersebut **ambiguous**; runner tidak membaca baris/hash/timestamp darinya. Jadi ledger migrasi live yang berwenang belum dapat dipastikan.

## Rekonsiliasi schema, migrasi, dan DDL startup

Perbandingan nama tabel `public` live dengan `shared/schema.ts`:

- **121 tabel** ada pada keduanya.
- **Tidak ada** nama tabel schema kode yang hilang dari live.
- **15 tabel live** tidak dideklarasikan di `shared/schema.ts`: `__drizzle_migrations`, `blueprint_submissions`, `document_analyses`, `ruang_simpan_access_grants`, `ruang_simpan_access_log`, `ruang_simpan_access_requests`, `ruang_simpan_app_connections`, `ruang_simpan_app_selections`, `ruang_simpan_chunks`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_files`, `ruang_simpan_folders`, `ruang_simpan_profile_changes`, dan `ruang_simpan_upload_cleanup`.
- Perbandingan nama kolom pada 121 tabel bersama menemukan perbedaan di dua tabel: `legacy_memory_reviews` memiliki kolom live tambahan `evidence_format_version` dan `reason_code`; `ruang_proyek_projects` memiliki kolom live tambahan `revision`. Tidak ditemukan kolom kode yang tidak ada di live.

Inventaris lokal yang sudah diverifikasi:

- 37 file SQL migrasi; 17 entri journal sampai `0020_promotion_engine`; setiap tag journal memiliki file yang cocok.
- **20 file tanpa entri journal:** `0002_legal_chat_tables`, `0003_legal_chat_session_type`, `0014_toolbox_slug`, `0015_slug_identity`, `0016_sales_ladder`, `0017_sbu_skk_funnel`, `0021_sbu_skk_level1_diagnostics`, `0022_api_order_fulfillment`, `0023_bedah_dokumen_monthly_usage`, `0024_cashflow_agent_subscription_idempotency`, `0025_preserve_lms_certificates`, `0027_user_memory_ownership`, `0028_ruang_simpan_app_connections`, `0029_private_knowledge_context`, `0030_taxonomy_audit_log`, `0031_taxonomy_slug_unique`, `0032_kb_publication_history`, `0033_ruang_simpan_upload_cleanup`, `0034_ruang_simpan_connection_revision`, dan `0035_ruang_simpan_connection_audit`.
- Lima tabel migrasi yang tidak dideklarasikan di `shared/schema.ts` adalah `ruang_simpan_app_connections`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_profile_changes`, dan `ruang_simpan_upload_cleanup`. Kelimanya tampak pada metadata live.
- Inventaris boot lokal mencatat 23 target tabel pada blok SQL sebelum route. `document_analyses` dan `blueprint_submissions` tercatat sebagai DDL startup, tidak ada di schema kode atau file migrasi, dan keduanya tampak live. Beberapa tabel Ruang Simpan memiliki DDL pada modul fitur; asal tepatnya bukan berarti DDL startup.

| Klasifikasi | Hasil |
|---|---|
| Sama pada nama tabel | 121 nama schema kode cocok dengan live |
| Hanya kode | Tidak ada nama tabel schema kode yang absen dari live |
| Hanya live dibanding `shared/schema.ts` | 15 nama di atas; beberapa memiliki sumber DDL/migrasi lokal |
| Hanya migrasi lokal, tidak live | Tidak ada di antara 49 nama `CREATE TABLE` migrasi yang terinventarisasi |
| Hanya DDL startup dibanding schema/migrasi | `document_analyses`, `blueprint_submissions` |
| Berbeda pada kolom | 2 tabel, 3 kolom tambahan di live |
| Ledger migrasi berwenang | Ambiguous: kandidat default Drizzle absent, kandidat bernama sama di `public` belum terbukti sebagai ledger aktif |

Temuan ini menunjukkan baseline Supabase development kosong belum aman disusun dari repository saja: journal tidak mencakup 20 file migrasi, sebagian DDL berada di luar schema deklaratif, terdapat tabel/kolom live tambahan, dan ledger migrasi aktif belum teridentifikasi. **Tidak ada SQL baseline yang dibuat.**

## Batas tindakan

Tidak ada secret atau identitas koneksi yang ditampilkan. Tidak ada perubahan database, aplikasi, konfigurasi, secret, atau migrasi; tidak ada proyek/branch/clone/backup, tes/build aplikasi, panggilan provider, restart, atau deploy. Satu-satunya koneksi live adalah inspeksi metadata baca-saja yang dilaporkan di atas.
