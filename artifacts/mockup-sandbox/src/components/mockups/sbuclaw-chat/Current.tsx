import "./_group.css";
import { ArrowLeft, BookOpen, Send, Zap } from "lucide-react";

const prompts = [
  "Saya mau buat SBU untuk pertama kali. Mulai dari mana?",
  "Perusahaan kami mengerjakan jalan dan jembatan. Subklasifikasi apa yang cocok?",
  "Dokumen apa yang perlu disiapkan untuk perpanjangan SBU?",
];

export function Current() {
  return (
    <div className="dark min-h-screen bg-[#0c0800] text-white">
      <header className="flex items-center gap-3 border-b border-white/10 bg-[#130e00]/90 px-5 py-4">
        <button aria-label="Kembali" className="rounded-lg p-2 text-white/60">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-600/40 bg-amber-900/60">
          <BookOpen className="h-5 w-5 text-amber-300" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">SBUClaw — Agentic AI SBU Konstruksi</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-white/45">
            <Zap className="h-3 w-3 text-amber-400" />
            10 Agen Spesialis · Permen PU 6/2025
          </div>
        </div>
        <span className="rounded-full border border-amber-500/40 px-2.5 py-1 text-xs text-amber-300">
          SBUClaw v1
        </span>
      </header>

      <div className="flex items-center gap-2 overflow-hidden border-b border-white/5 bg-[#0f0a00]/60 px-5 py-3">
        {["Mapping", "Kualifikasi", "Dokumen", "SKK Match", "Regulasi"].map((name) => (
          <span key={name} className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
            {name}
          </span>
        ))}
      </div>

      <main className="mx-auto flex min-h-[590px] max-w-5xl flex-col justify-center px-6 py-10">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 text-4xl text-amber-300">SBUClaw</div>
          <h1 className="text-2xl font-semibold text-amber-200">
            Agentic AI Pembuatan SBU Konstruksi
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/55">
            10 agen spesialis membantu pemetaan, analisis kualifikasi, persiapan dokumen,
            pencocokan SKK, dan panduan OSS-RBA.
          </p>
          <div className="mt-3 text-xs text-white/35">Regulasi: Permen PU No. 6 Tahun 2025 · ABD v1.1</div>
          <div className="mt-7 grid gap-2 text-left md:grid-cols-2">
            {prompts.map((prompt) => (
              <button key={prompt} className="rounded-xl border border-white/10 bg-white/5 p-3 text-left text-xs leading-5 text-white/70">
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer className="border-t border-white/10 bg-black/30 px-5 py-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-white/15 bg-white/5 px-4 py-3">
          <button aria-label="Lampirkan file" className="text-white/45">＋</button>
          <div className="flex-1 text-sm text-white/35">Ketik pesan…</div>
          <button aria-label="Kirim" className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-600 text-white">
            <Send className="h-4 w-4" />
          </button>
        </div>
        <div className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-white/30">
          Output ABD-7 · Referensi regulasi · Risiko · Alternatif · Eskalasi
        </div>
      </footer>
    </div>
  );
}
