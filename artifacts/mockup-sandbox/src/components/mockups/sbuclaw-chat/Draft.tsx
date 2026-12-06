import "./_group.css";
import { ArrowLeft, BookOpen, Paperclip, Send, ShieldCheck, Sparkles } from "lucide-react";

const prompts = [
  "Saya mau membuat SBU untuk pertama kali. Mulai dari mana?",
  "Pekerjaan kami mencakup jalan dan jembatan. Apa yang perlu dipetakan?",
  "Apa saja yang perlu saya siapkan sebelum mengurus SBU?",
];

export function Draft() {
  return (
    <div className="dark flex h-screen min-h-[100dvh] flex-col bg-[#07111f] text-slate-50">
      <header className="border-b border-blue-300/15 bg-gradient-to-r from-[#081426] via-[#0c2445] to-[#123e79] px-5 py-4">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <button aria-label="Kembali" className="rounded-lg p-2 text-blue-100/75 transition hover:bg-white/10 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-300/30 bg-blue-500/15">
            <BookOpen className="h-5 w-5 text-blue-200" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold tracking-tight text-white">SBUClaw</h1>
            <p className="mt-0.5 text-xs text-blue-100/75">Asisten SBU Gustafta · 10 agen spesialis</p>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-blue-200/20 bg-slate-950/25 px-3 py-1.5 text-xs text-blue-100 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
            Akses Gustafta
          </div>
        </div>
      </header>

      <main className="mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto px-4 pb-4 pt-7 sm:px-6">
        <section className="mx-auto w-full max-w-3xl">
          <div className="mb-7 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-500 shadow-lg shadow-blue-950/50">
              <Sparkles className="h-6 w-6 text-white" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Apa Yang Bisa Saya Bantu?</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Tanyakan pemetaan, persiapan, atau masa berlaku SBU. Jawaban mengikuti sumber yang tersedia dan menyebutkan batasnya.
            </p>
          </div>

          <div className="space-y-4" aria-label="Contoh tampilan percakapan">
            <div className="flex justify-end">
              <div className="max-w-[88%] rounded-2xl rounded-br-md border border-blue-300/20 bg-gradient-to-br from-blue-600 to-blue-700 px-4 py-3 text-sm leading-6 text-white shadow-lg shadow-blue-950/20">
                Saya ingin memahami langkah awal untuk menyiapkan SBU perusahaan.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-blue-300/20 bg-blue-500/15">
                <BookOpen className="h-4 w-4 text-blue-200" />
              </div>
              <div className="max-w-[90%] rounded-2xl rounded-tl-md border border-slate-600/60 bg-[#101d30] px-4 py-3 text-sm leading-6 text-slate-100 shadow-lg shadow-black/10">
                Kita bisa mulai dengan mengenali jenis pekerjaan utama, KBLI, dan data perusahaan yang sudah Anda catat. Saya akan membedakan panduan umum dari catatan Data Master, dan tidak mengklaim telah memeriksa status Portal SBU.
                <div className="mt-3 border-t border-white/10 pt-2 text-xs text-sky-200/80">Sumber: panduan SBU · Catatan Data Master bila tersedia</div>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-blue-300" />
              Mulai Dengan Pertanyaan
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {prompts.map((prompt) => (
                <button key={prompt} className="rounded-xl border border-blue-200/15 bg-[#0c1a2d] px-3.5 py-3 text-left text-xs leading-5 text-slate-200 transition hover:border-blue-300/45 hover:bg-[#102442]">
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </section>

      </main>

      <footer className="shrink-0 border-t border-blue-200/10 bg-[#081426]/90 px-4 py-3">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex items-end gap-2 rounded-2xl border border-blue-200/20 bg-[#0d1b2d] p-2 shadow-xl shadow-black/20 transition focus-within:border-blue-300/50 focus-within:ring-2 focus-within:ring-blue-500/20">
            <button aria-label="Lampirkan file" className="mb-1 rounded-xl p-2 text-slate-400 transition hover:bg-white/5 hover:text-blue-200">
              <Paperclip className="h-4 w-4" />
            </button>
            <div className="flex-1 px-1 pb-2 pt-2 text-sm text-slate-400">Tulis pertanyaan tentang SBU…</div>
            <button aria-label="Kirim" className="mb-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-950/40 transition hover:bg-blue-500">
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] leading-4 text-slate-400">
            AI dapat keliru. Pastikan keputusan sertifikasi mengacu pada dokumen dan sumber resmi.
          </p>
        </div>
      </footer>
    </div>
  );
}
