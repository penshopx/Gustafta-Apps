import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleHelp, FileText, Loader2, LockKeyhole, Plus, Sparkles, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  type AiBuilderWizardDraft,
  type BuilderToolCategory,
  type BuilderWizardTool,
  useAiBuilderWizard,
} from "@/hooks/use-ai-builder-wizard";

const STEPS = [
  { title: "Jangkar Manusia", subtitle: "Tetapkan suara dan batas domain." },
  { title: "Ruang Kerja & Peralatan", subtitle: "Buat modul dan pilih Tool Pool." },
  { title: "Otak Agen", subtitle: "Rancang persona dan cara kerja agen." },
  { title: "Koneksi Tangan", subtitle: "Atur alat yang boleh dipakai agen." },
] as const;

type ToolDefinition = Omit<BuilderWizardTool, "key"> & { key: string };

const TOOL_CATALOG: ToolDefinition[] = [
  { key: "document-generator", name: "Generator Dokumen", description: "Menyusun dokumen dari data dan instruksi.", type: "document_generator", category: "generator", icon: "file-text", config: {} },
  { key: "brief-intake", name: "Formulir Brief", description: "Mengumpulkan kebutuhan pengguna secara terstruktur.", type: "brief_intake", category: "generator", icon: "clipboard", config: {} },
  { key: "penulis-cerdas", name: "Penulis Cerdas", description: "Membantu menyusun konten dan dokumen profesional.", type: "penulis_cerdas", category: "generator", icon: "pen-line", config: {} },
  { key: "kalkulator", name: "Kalkulator", description: "Menjalankan perhitungan berdasarkan konfigurasi.", type: "calculator", category: "calculator", icon: "calculator", config: {} },
  { key: "rab-estimator", name: "Kalkulator RAB", description: "Menyusun estimasi biaya berdasarkan masukan.", type: "rab_estimator", category: "calculator", icon: "calculator", config: {} },
  { key: "scoring-assessment", name: "Penilaian & Skor", description: "Menilai kesiapan atau kondisi memakai kriteria.", type: "scoring_assessment", category: "calculator", icon: "chart", config: {} },
  { key: "progress-tracker", name: "Pelacak Progres", description: "Memantau tindak lanjut dan kemajuan.", type: "progress_tracker", category: "tracker", icon: "tracker", config: {} },
  { key: "issue-log", name: "Daftar Isu", description: "Mencatat isu, status, dan prioritas.", type: "issue_log", category: "tracker", icon: "tracker", config: {} },
  { key: "action-tracker", name: "Pelacak Tindakan", description: "Melacak PIC, tenggat, dan tindak lanjut.", type: "action_tracker", category: "tracker", icon: "tracker", config: {} },
];

const CATEGORY_LABELS: Record<BuilderToolCategory, string> = {
  generator: "Generator",
  calculator: "Kalkulator",
  tracker: "Pelacak",
  connector: "Konektor",
};

type SaveResult = {
  domain: { id: string; name: string };
  module: { id: string; name: string };
  agent: { id: string; name: string };
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-slate-900">{label}</span>
      {children}
      {hint && <span className="block text-xs leading-5 text-slate-500">{hint}</span>}
    </label>
  );
}

function TextInput(props: ComponentProps<typeof Input>) {
  return <Input {...props} className={`h-11 rounded-xl border-slate-300 bg-white ${props.className || ""}`} />;
}

function TextArea(props: ComponentProps<typeof Textarea>) {
  return <Textarea {...props} className={`min-h-28 rounded-xl border-slate-300 bg-white ${props.className || ""}`} />;
}

function cardButtonClass(active: boolean) {
  return `rounded-2xl border p-4 text-left transition-colors ${
    active ? "border-sky-600 bg-sky-50 ring-2 ring-sky-200" : "border-slate-200 bg-white hover:border-sky-300"
  }`;
}

export default function AiBuilderWizardPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { draft, setDraft, step, setStep, restored, reset } = useAiBuilderWizard();
  const [validationMessage, setValidationMessage] = useState("");

  const saveMutation = useMutation({
    mutationFn: (payload: AiBuilderWizardDraft) => apiRequest("POST", "/api/ai-builder/wizard", payload),
    onSuccess: async (result: SaveResult) => {
      reset();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/ai-builder/mine"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/agents"] }),
      ]);
      toast({
        title: "Sistem AI berhasil dibuat",
        description: `${result.agent.name} sudah tersimpan sebagai milik Anda.`,
      });
      setLocation(`/dashboard?agent=${encodeURIComponent(result.agent.id)}`);
    },
    onError: (error: Error) => {
      const message = error.message.replace(/^\d{3}:\s*/, "");
      let description = "Rancangan tetap tersimpan di browser. Periksa koneksi lalu coba lagi.";
      try {
        const parsed = JSON.parse(message);
        description = parsed.message || parsed.error || description;
      } catch {
        if (message.length < 240) description = message;
      }
      toast({ title: "Rancangan belum tersimpan", description, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation(`/login?redirect=${encodeURIComponent("/ai-builder/wizard")}`);
    }
  }, [authLoading, isAuthenticated, setLocation]);

  const toolsByCategory = useMemo(() => {
    return (Object.keys(CATEGORY_LABELS) as BuilderToolCategory[]).map((category) => ({
      category,
      tools: TOOL_CATALOG.filter((tool) => tool.category === category),
    }));
  }, []);

  function updateSection<K extends keyof AiBuilderWizardDraft>(section: K, patch: Partial<AiBuilderWizardDraft[K]>) {
    setDraft((current) => ({
      ...current,
      [section]: { ...current[section], ...patch },
    }));
    setValidationMessage("");
  }

  function validateStep(currentStep: number): string | null {
    if (currentStep === 1) {
      const { domain } = draft;
      if (domain.name.trim().length < 2) return "Isi nama domain minimal 2 karakter.";
      if (domain.voicePrompt.trim().length < 10) return "Jelaskan suara domain minimal 10 karakter.";
      if ([domain.finalRule1, domain.finalRule2, domain.finalRule3].some((rule) => rule.trim().length < 3)) {
        return "Isi ketiga Aturan Pamungkas sebelum melanjutkan.";
      }
    }
    if (currentStep === 2) {
      if (draft.module.name.trim().length < 2) return "Isi nama modul minimal 2 karakter.";
      if (draft.module.description.trim().length < 5) return "Isi deskripsi modul minimal 5 karakter.";
    }
    if (currentStep === 3) {
      if (draft.agent.name.trim().length < 2) return "Isi nama agen minimal 2 karakter.";
      if (draft.agent.persona.trim().length < 5) return "Jelaskan persona agen minimal 5 karakter.";
      if (draft.agent.systemPrompt.trim().length < 20) return "System Prompt minimal 20 karakter.";
      if (draft.agent.isOrchestrator && draft.agent.mode !== "suite") return "Orkestrator hanya tersedia pada mode MultiClaw Suite.";
    }
    return null;
  }

  function nextStep() {
    const error = validateStep(step);
    if (error) {
      setValidationMessage(error);
      return;
    }
    setValidationMessage("");
    setStep((current) => Math.min(4, current + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleTool(tool: ToolDefinition) {
    setDraft((current) => {
      const exists = current.tools.some((item) => item.key === tool.key);
      const tools = exists
        ? current.tools.filter((item) => item.key !== tool.key)
        : [...current.tools, tool];
      const allowedToolKeys = exists
        ? current.allowedToolKeys.filter((key) => key !== tool.key)
        : current.allowedToolKeys;
      return { ...current, tools, allowedToolKeys };
    });
  }

  function togglePermission(key: string) {
    setDraft((current) => ({
      ...current,
      allowedToolKeys: current.allowedToolKeys.includes(key)
        ? current.allowedToolKeys.filter((item) => item !== key)
        : [...current.allowedToolKeys, key],
    }));
  }

  function submit() {
    const error = validateStep(3);
    if (error) {
      setStep(3);
      setValidationMessage(error);
      return;
    }
    saveMutation.mutate(draft);
  }

  if (!isAuthenticated) return null;

  if (authLoading || !restored) {
    return <div className="grid min-h-screen place-items-center bg-slate-50"><Loader2 className="h-7 w-7 animate-spin text-sky-700" /></div>;
  }

  return (
    <main className="min-h-screen bg-[#eef5fb] text-slate-950">
      <header className="bg-[#0c1727] text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <div>
            <button onClick={() => setLocation("/ai-builder")} className="mb-3 inline-flex items-center gap-2 text-sm text-sky-200 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Kembali ke AI Builder
            </button>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
              <Sparkles className="h-4 w-4" /> Gustafta Builder
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Rakit Sistem AI Anda</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Susun domain, modul, agen, dan alat bantu dalam empat langkah. Draf tersimpan otomatis di browser.
            </p>
          </div>
          <div className="hidden rounded-2xl border border-white/10 bg-white/5 p-4 sm:block">
            <LockKeyhole className="h-5 w-5 text-sky-300" />
            <p className="mt-2 text-xs font-semibold">Ruang kerja privat</p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:py-10">
        <aside className="space-y-3">
          {STEPS.map((item, index) => {
            const number = index + 1;
            const active = step === number;
            const complete = step > number;
            return (
              <button
                key={item.title}
                onClick={() => {
                  if (number < step) setStep(number);
                  else if (number === step + 1 && !validateStep(step)) setStep(number);
                }}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left ${
                  active ? "border-sky-700 bg-white shadow-sm" : complete ? "border-sky-200 bg-sky-50/70" : "border-slate-200 bg-white/60"
                }`}
                aria-current={active ? "step" : undefined}
              >
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  active ? "bg-[#0c1727] text-white" : complete ? "bg-sky-700 text-white" : "bg-slate-200 text-slate-600"
                }`}>{complete ? <Check className="h-4 w-4" /> : number}</span>
                <span>
                  <span className="block text-sm font-bold">{item.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">{item.subtitle}</span>
                </span>
              </button>
            );
          })}
          <div className="rounded-2xl border border-sky-100 bg-white p-4 text-xs leading-5 text-slate-600">
            <p className="flex items-center gap-2 font-semibold text-slate-800"><CircleHelp className="h-4 w-4 text-sky-700" /> Tentang penyimpanan</p>
            <p className="mt-2">Domain, Modul, Agen, dan Mini Apps baru dibuat bersama saat Anda menekan tombol simpan terakhir.</p>
          </div>
        </aside>

        <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-7 border-b border-slate-100 pb-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-700">Langkah {step} dari 4</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{STEPS[step - 1].title}</h2>
            <p className="mt-1 text-sm text-slate-600">{STEPS[step - 1].subtitle}</p>
          </div>

          {step === 1 && (
            <div className="space-y-5">
              <Field label="Nama Domain" hint="Contoh: SBU & Sertifikasi, Tender, atau Manajemen Proyek.">
                <TextInput value={draft.domain.name} maxLength={120} onChange={(event) => updateSection("domain", { name: event.target.value })} placeholder="Nama domain atau Series" />
              </Field>
              <Field label="Voice Prompt" hint="Jelaskan suara, sikap, dan cara berkomunikasi yang menjadi acuan semua agen di domain ini.">
                <TextArea value={draft.domain.voicePrompt} maxLength={4000} onChange={(event) => updateSection("domain", { voicePrompt: event.target.value })} placeholder="Contoh: Gunakan bahasa Indonesia yang jelas, profesional, dan membumi..." />
              </Field>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <h3 className="font-bold text-amber-950">Tiga Aturan Pamungkas</h3>
                <p className="mt-1 text-sm leading-5 text-amber-900/80">Batas yang tidak boleh dilanggar agen di domain ini.</p>
              </div>
              {[1, 2, 3].map((number) => {
                const key = `finalRule${number}` as "finalRule1" | "finalRule2" | "finalRule3";
                return (
                  <Field key={key} label={`Aturan Pamungkas ${number}`}>
                    <TextInput value={draft.domain[key]} maxLength={500} onChange={(event) => updateSection("domain", { [key]: event.target.value })} placeholder={`Tulis batas utama nomor ${number}`} />
                  </Field>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Nama Modul">
                  <TextInput value={draft.module.name} maxLength={120} onChange={(event) => updateSection("module", { name: event.target.value })} placeholder="Nama ruang kerja khusus" />
                </Field>
                <Field label="Tujuan Modul" hint="Opsional, tetapi membantu agen memahami hasil yang diharapkan.">
                  <TextInput value={draft.module.goal} maxLength={1000} onChange={(event) => updateSection("module", { goal: event.target.value })} placeholder="Hasil yang ingin dicapai" />
                </Field>
              </div>
              <Field label="Deskripsi Modul">
                <TextArea value={draft.module.description} maxLength={1000} onChange={(event) => updateSection("module", { description: event.target.value })} placeholder="Masalah atau pekerjaan yang ditangani Modul ini" />
              </Field>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
                  <div>
                    <h3 className="font-bold">Knowledge Base Terhubung</h3>
                    <p className="mt-1 text-sm leading-5 text-slate-600">Modul baru belum memiliki Knowledge Base. Setelah sistem dibuat, Anda dapat menambahkan sumber dari panel Pengetahuan pada Dashboard.</p>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <h3 className="font-bold">Pilih Mini Apps untuk Tool Pool</h3>
                    <p className="mt-1 text-sm text-slate-600">Pilih alat yang menjadi bagian dari Modul. Izin setiap agen diatur di langkah 4.</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900">{draft.tools.length} dipilih</span>
                </div>
                <div className="space-y-5">
                  {toolsByCategory.map(({ category, tools }) => (
                    <div key={category}>
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{CATEGORY_LABELS[category]}</h4>
                      {tools.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                          Belum ada Mini App Konektor yang tersedia di katalog. Konektor eksternal dikelola melalui Integrasi.
                        </div>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {tools.map((tool) => {
                            const active = draft.tools.some((item) => item.key === tool.key);
                            return (
                              <button key={tool.key} type="button" className={cardButtonClass(active)} onClick={() => toggleTool(tool)} aria-pressed={active}>
                                <span className="flex items-start gap-3">
                                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${active ? "bg-sky-700 text-white" : "bg-slate-100 text-slate-600"}`}>
                                    {active ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                                  </span>
                                  <span>
                                    <span className="block text-sm font-bold">{tool.name}</span>
                                    <span className="mt-1 block text-xs leading-5 text-slate-600">{tool.description}</span>
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Nama Agen">
                  <TextInput value={draft.agent.name} maxLength={120} onChange={(event) => updateSection("agent", { name: event.target.value })} placeholder="Nama chatbot atau AI Specialist" />
                </Field>
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-900">Mode Agen</p>
                  <div className="grid gap-3">
                    <button type="button" className={cardButtonClass(draft.agent.mode === "standalone")} onClick={() => updateSection("agent", { mode: "standalone", isOrchestrator: false })}>
                      <span className="block text-sm font-bold">Agen Mandiri (Standalone)</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">Dapat digunakan langsung oleh pengguna.</span>
                    </button>
                    <button type="button" className={cardButtonClass(draft.agent.mode === "suite")} onClick={() => updateSection("agent", { mode: "suite" })}>
                      <span className="block text-sm font-bold">Bagian dari Tim (MultiClaw Suite)</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">Disiapkan untuk bekerja sebagai bagian dari susunan beberapa agen.</span>
                    </button>
                  </div>
                </div>
              </div>
              <Field label="Persona" hint="Sifat, sudut pandang, dan keahlian yang perlu ditampilkan agen.">
                <TextArea value={draft.agent.persona} maxLength={2000} onChange={(event) => updateSection("agent", { persona: event.target.value })} placeholder="Jelaskan peran dan karakter agen..." />
              </Field>
              <Field label="System Prompt" hint="Instruksi kerja utama agen. Voice Prompt dan aturan domain menjadi jangkar tambahan.">
                <TextArea className="min-h-48 font-mono text-sm" value={draft.agent.systemPrompt} maxLength={12000} onChange={(event) => updateSection("agent", { systemPrompt: event.target.value })} placeholder="Anda adalah... Tugas utama Anda adalah..." />
              </Field>
              {draft.agent.mode === "suite" && (
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-violet-700" checked={draft.agent.isOrchestrator} onChange={(event) => updateSection("agent", { isOrchestrator: event.target.checked })} />
                  <span>
                    <span className="block text-sm font-bold text-violet-950">Jadikan agen ini Orchestrator</span>
                    <span className="mt-1 block text-xs leading-5 text-violet-900/80">Menandai peran orkestrator. Hubungan dengan spesialis lain dapat dirakit melalui fitur Susun Hierarki Tim.</span>
                  </span>
                </label>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                <p className="text-sm font-bold text-sky-950">Koneksi tangan agen</p>
                <p className="mt-1 text-sm leading-5 text-sky-900/80">Pilih alat dalam Tool Pool yang boleh digunakan agen ini. Mini Apps lain dalam Modul tidak otomatis mendapat izin.</p>
              </div>
              {draft.tools.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                  <Wrench className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-3 font-semibold">Belum ada Mini Apps di Tool Pool</p>
                  <p className="mt-1 text-sm text-slate-500">Anda bisa lanjut tanpa alat bantu atau kembali untuk memilih Mini Apps.</p>
                  <Button variant="outline" className="mt-4" onClick={() => setStep(2)}>Pilih Mini Apps</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {draft.tools.map((tool) => {
                    const allowed = draft.allowedToolKeys.includes(tool.key);
                    return (
                      <label key={tool.key} className={`flex cursor-pointer items-center justify-between gap-4 rounded-2xl border p-4 ${allowed ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-white"}`}>
                        <span>
                          <span className="block font-semibold">{tool.name}</span>
                          <span className="mt-1 block text-xs text-slate-500">{CATEGORY_LABELS[tool.category]} · {tool.description}</span>
                        </span>
                        <input type="checkbox" className="h-5 w-5 accent-sky-700" checked={allowed} onChange={() => togglePermission(tool.key)} aria-label={`Izinkan ${tool.name}`} />
                      </label>
                    );
                  })}
                </div>
              )}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                Sistem akan membuat Domain, Modul, Agen, dan Mini Apps secara atomik saat Anda menyimpan. Pembuatan agen tetap mengikuti langganan aktif dan kuota chatbot akun.
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                Mini Apps yang dipilih tersimpan pada Modul dan agen awal. Penggunaan Mini Apps bersama oleh agen lain dalam MultiClaw belum diaktifkan oleh wizard ini.
              </div>
            </div>
          )}

          {validationMessage && (
            <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{validationMessage}</p>
          )}

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              {step > 1 && <Button variant="outline" onClick={() => { setStep(step - 1); setValidationMessage(""); }} disabled={saveMutation.isPending}>Kembali</Button>}
              <Button variant="ghost" onClick={() => {
                if (window.confirm("Hapus draf Builder yang tersimpan di browser ini?")) reset();
              }} disabled={saveMutation.isPending}>Hapus Draf</Button>
            </div>
            {step < 4 ? (
              <Button className="bg-[#0c1727] text-white hover:bg-slate-800" onClick={nextStep}>
                Lanjutkan <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button className="bg-sky-700 text-white hover:bg-sky-800" onClick={submit} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Menyimpan...</> : <><CheckCircle2 className="mr-2 h-4 w-4" /> Simpan & Buat Agen</>}
              </Button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
