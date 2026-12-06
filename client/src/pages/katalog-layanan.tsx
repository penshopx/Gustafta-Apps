import { useMemo, useState } from "react";
import { Link } from "wouter";
import { SharedHeader } from "@/components/shared-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { usePartnerBranding } from "@/hooks/use-partner-branding";
import {
  ArrowDownRight,
  ArrowRight,
  Bot,
  Check,
  Clock3,
  FileSearch,
  FileText,
  GraduationCap,
  Layers3,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { KLINIK_DOKUMEN, KLINIK_PAKET, KLINIK_SESI } from "@/data/pricing";

type Category = "Semua" | "Klinik" | "Analisis dokumen" | "Persiapan SKK" | "AI";
type CatalogItem = {
  id: string;
  title: string;
  category: Exclude<Category, "Semua">;
  description: string;
  price?: string;
  duration?: string;
  scope?: string[];
  href: string;
  action: string;
};

const categories: Category[] = ["Semua", "Klinik", "Analisis dokumen", "Persiapan SKK", "AI"];

const clinicItems: CatalogItem[] = [
  ...KLINIK_SESI.map((session) => ({
    id: `sesi-${session.name}`,
    title: session.name,
    category: "Klinik" as const,
    description: session.desc,
    price: session.price,
    duration: session.duration,
    href: "/klinik",
    action: "Lihat layanan Klinik",
  })),
  ...KLINIK_DOKUMEN.map((document) => ({
    id: `dokumen-${document.name}`,
    title: document.name,
    category: "Klinik" as const,
    description: document.desc,
    price: document.price,
    scope: [...document.examples],
    href: "/klinik",
    action: "Lihat layanan Klinik",
  })),
  ...KLINIK_PAKET.map((packageItem) => ({
    id: `paket-${packageItem.key}`,
    title: packageItem.name,
    category: "Klinik" as const,
    description: packageItem.key === "tender"
      ? "Analisis dokumen tender, strategi penawaran, dan 2 dokumen output."
      : packageItem.desc,
    price: packageItem.price,
    scope: [...packageItem.includes],
    href: "/klinik",
    action: "Lihat layanan Klinik",
  })),
];

const serviceItems: CatalogItem[] = [
  ...clinicItems,
  {
    id: "bedah-dokumen",
    title: "Bedah Dokumen",
    category: "Analisis dokumen",
    description:
      "Landing layanan untuk analisis dokumen konstruksi berbantuan AI. Buka halaman Bedah Dokumen untuk melihat cara kerja dan akses yang tersedia.",
    href: "/bedah-dokumen",
    action: "Lihat detail layanan",
  },
  {
    id: "persiapan-skk",
    title: "Persiapan Uji Kompetensi SKK",
    category: "Persiapan SKK",
    description:
      "Jalur eksplorasi kesiapan, blueprint, pembelajaran, dan simulasi ujian. Halaman ini bukan pendaftaran batch pelatihan.",
    href: "/klinik-uji-kompetensi",
    action: "Jelajahi persiapan",
  },
  {
    id: "ai-specialist",
    title: "AI Specialist & AI Claw",
    category: "AI",
    description:
      "Produk AI yang tersedia ada di marketplace khusus. Lihat katalog aktif untuk pilihan dan harga terkini.",
    href: "/store/katalog",
    action: "Buka marketplace AI",
  },
];

const categoryIcon: Record<Exclude<Category, "Semua">, typeof Stethoscope> = {
  Klinik: Stethoscope,
  "Analisis dokumen": FileSearch,
  "Persiapan SKK": GraduationCap,
  AI: Bot,
};

export default function KatalogLayananPage() {
  const { partner, isLoading: partnerLoading } = usePartnerBranding();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category>("Semua");

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id");
    return serviceItems.filter((item) => {
      const matchesCategory = activeCategory === "Semua" || item.category === activeCategory;
      const searchable = [item.title, item.category, item.description, ...(item.scope ?? [])]
        .join(" ")
        .toLocaleLowerCase("id");
      return matchesCategory && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [activeCategory, query]);

  const featuredClinicPackages = filteredItems.filter((item) => item.id.startsWith("paket-"));
  const remainingItems = filteredItems.filter((item) => !item.id.startsWith("paket-"));

  if (partnerLoading) {
    return (
      <main className="min-h-[100dvh] bg-[#eef4fb] px-5 py-16 text-center text-sm text-[#53647a]" role="status">
        Memuat katalog layanan...
      </main>
    );
  }

  if (partner?.hidePlatformBranding) {
    return (
      <div className="min-h-[100dvh] bg-background text-foreground">
        <SharedHeader />
        <main className="mx-auto max-w-2xl px-5 py-20 text-center">
          <h1 className="text-2xl font-bold">Katalog layanan tidak tersedia di halaman mitra ini</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Kembali ke beranda mitra untuk melihat layanan yang tersedia.
          </p>
          <Link href="/" className="mt-6 inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-semibold text-primary-foreground">
            Kembali ke beranda
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#eef4fb] text-[#101a2a]">
      <SharedHeader />

      <main>
        <section className="relative overflow-hidden bg-[#091321] text-white">
          <div className="pointer-events-none absolute -right-20 -top-28 h-[34rem] w-[34rem] rounded-full border border-blue-300/10" />
          <div className="pointer-events-none absolute -right-4 -top-12 h-[26rem] w-[26rem] rounded-full border border-blue-300/10" />
          <div className="pointer-events-none absolute right-16 top-20 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-16 pt-14 sm:px-8 md:grid-cols-[1.15fr_.85fr] md:items-end md:pb-24 md:pt-20">
            <div className="max-w-3xl">
              <div className="mb-7 inline-flex items-center gap-2 border border-blue-300/25 bg-blue-300/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[.18em] text-blue-100">
                <Layers3 className="h-3.5 w-3.5" />
                Layanan Gustafta
              </div>
              <h1 className="max-w-3xl text-4xl font-black leading-[1.06] tracking-tight sm:text-5xl md:text-6xl">
                Pilih layanan.
                <span className="block text-[#8dbdff]">Pahami cakupannya.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
                Temukan Klinik, analisis dokumen, persiapan SKK, atau AI untuk kebutuhan usaha
                konstruksi Anda. Setiap pilihan mengarah ke halaman layanan yang memang tersedia.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button asChild className="h-12 rounded-none bg-[#2675e8] px-6 font-semibold text-white hover:bg-[#3985f3]">
                  <a href="#pilihan-layanan">
                    Telusuri layanan <ArrowDownRight className="ml-2 h-4 w-4" />
                  </a>
                </Button>
                <Link href="/store/katalog" className="inline-flex h-12 items-center gap-2 border border-white/20 px-5 text-sm font-semibold text-white transition-colors hover:border-blue-300/70 hover:bg-white/5">
                  Marketplace AI <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <p className="mt-5 text-xs leading-5 text-slate-400">
                Harga Klinik mengikuti data harga aplikasi. Nominal pada proses pemesanan dapat perlu
                dikonfirmasi kembali.
              </p>
            </div>

            <div className="relative border border-white/15 bg-white/[0.045] p-5 sm:p-7">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-xs font-semibold uppercase tracking-[.16em] text-blue-200">Mulai dari kebutuhan</span>
                <span className="font-mono text-xs text-slate-500">01 — 04</span>
              </div>
              <div className="divide-y divide-white/10">
                {[
                  { n: "01", title: "Konsultasi atau dokumen", note: "Klinik", Icon: Stethoscope },
                  { n: "02", title: "Membaca dokumen proyek", note: "Bedah Dokumen", Icon: FileSearch },
                  { n: "03", title: "Menyiapkan kompetensi", note: "SKK", Icon: GraduationCap },
                  { n: "04", title: "Asisten AI siap pakai", note: "AI Specialist", Icon: Bot },
                ].map(({ n, title, note, Icon }) => (
                  <div key={n} className="flex items-center gap-4 py-4">
                    <span className="font-mono text-xs text-blue-300">{n}</span>
                    <Icon className="h-4 w-4 text-blue-200" />
                    <span className="flex-1 text-sm font-medium text-slate-100">{title}</span>
                    <span className="text-xs text-slate-400">{note}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-start gap-3 border-l-2 border-blue-400 pl-4 text-xs leading-5 text-slate-400">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />
                Daftar ini bukan keranjang produk baru. Rincian dan langkah berikutnya mengikuti halaman
                layanan masing-masing.
              </div>
            </div>
          </div>
        </section>

        <section id="pilihan-layanan" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 md:py-16">
          <div className="mb-8 flex flex-col gap-5 border-b border-[#cbd8e7] pb-7 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-[#2675e8]">Katalog layanan</p>
              <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Pilihan yang tersedia</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#53647a]">
                Cari berdasarkan nama, jenis kebutuhan, atau cakupan yang tercantum.
              </p>
            </div>
            <div className="relative w-full md:max-w-sm">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#62758c]" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari layanan atau cakupan..."
                aria-label="Cari layanan"
                className="h-12 rounded-none border-[#bdcde0] bg-[#f9fbfe] pl-10 pr-10 text-sm placeholder:text-[#7d8da2] focus-visible:ring-[#2675e8]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#62758c] hover:text-[#101a2a]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mb-8 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Filter kategori">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
                className={`shrink-0 border px-4 py-2.5 text-sm font-semibold transition-colors ${
                  activeCategory === category
                    ? "border-[#0b1a2e] bg-[#0b1a2e] text-white"
                    : "border-[#cbd8e7] bg-[#f7faff] text-[#53647a] hover:border-[#2675e8] hover:text-[#155fcb]"
                }`}
              >
                {category}
              </button>
            ))}
            <span className="ml-auto hidden self-center text-xs text-[#63758a] sm:block">
              {filteredItems.length} pilihan
            </span>
          </div>

          {featuredClinicPackages.length > 0 && (
            <section className="mb-12" aria-labelledby="paket-klinik-title">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-[#2675e8]">
                    <Stethoscope className="h-4 w-4" /> Klinik konsultasi
                  </div>
                  <h3 id="paket-klinik-title" className="mt-2 text-xl font-bold">Paket dengan cakupan tertera</h3>
                </div>
                <Link href="/klinik" className="hidden items-center gap-1 text-sm font-semibold text-[#155fcb] hover:text-[#0b438f] sm:inline-flex">
                  Lihat semua Klinik <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {featuredClinicPackages.map((item, index) => (
                  <article
                    key={item.id}
                    className={`flex flex-col border p-5 sm:p-6 ${
                      index === 0
                        ? "border-[#2675e8] bg-[#e2eeff]"
                        : "border-[#cbd8e7] bg-[#f9fbfe]"
                    }`}
                  >
                    <div className="mb-5 flex items-start justify-between gap-3">
                      <Badge className="rounded-none border border-[#b5cbed] bg-white/70 text-[#1859ad] hover:bg-white/70">
                        Paket Klinik
                      </Badge>
                      <span className="text-[10px] font-bold uppercase tracking-[.14em] text-[#647892]">Tercatat</span>
                    </div>
                    <h4 className="text-lg font-bold tracking-tight">{item.title}</h4>
                    <p className="mt-2 min-h-10 text-sm leading-6 text-[#53647a]">{item.description}</p>
                    <p className="mt-5 text-2xl font-black tracking-tight text-[#135ab8]">{item.price}</p>
                    <ul className="mt-5 flex-1 space-y-2 border-t border-[#b9cce5] pt-4">
                      {(item.scope ?? []).map((scope) => (
                        <li key={scope} className="flex items-start gap-2 text-xs leading-5 text-[#43556c]">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1768d2]" />
                          {scope}
                        </li>
                      ))}
                    </ul>
                    <Link href={item.href} className="mt-6 inline-flex min-h-11 items-center justify-between border border-[#183b69] px-4 text-sm font-bold text-[#183b69] transition-colors hover:bg-[#183b69] hover:text-white">
                      {item.action} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          {remainingItems.length > 0 ? (
            <section aria-label="Layanan lainnya">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.14em] text-[#62758c]">Layanan & jalur lain</p>
                  <h3 className="mt-1 text-xl font-bold">Rincian dan langkah selanjutnya</h3>
                </div>
                <span className="text-xs text-[#63758a] sm:hidden">{filteredItems.length} pilihan</span>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {remainingItems.map((item) => {
                  const Icon = categoryIcon[item.category];
                  const isClinicOffer = item.id.startsWith("sesi-") || item.id.startsWith("dokumen-");
                  return (
                    <article key={item.id} className="group flex flex-col border border-[#cbd8e7] bg-[#f9fbfe] p-5 transition-colors hover:border-[#7ea9df] sm:flex-row sm:items-start sm:gap-5 sm:p-6">
                      <div className="mb-4 flex h-11 w-11 shrink-0 items-center justify-center border border-[#c2d7f2] bg-[#e5f0ff] text-[#1768d2] sm:mb-0">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold tracking-tight">{item.title}</h4>
                          <Badge variant="outline" className="rounded-none border-[#cfdae8] text-[10px] font-semibold text-[#576a81]">
                            {item.category}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[#53647a]">{item.description}</p>
                        {item.scope && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {item.scope.map((scope) => (
                              <span key={scope} className="border border-[#d6e0ec] bg-white px-2 py-1 text-[11px] leading-4 text-[#53647a]">
                                {scope}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                          {item.price && <span className="text-base font-extrabold text-[#155fcb]">{item.price}</span>}
                          {item.duration && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64758a]">
                              <Clock3 className="h-3.5 w-3.5" /> {item.duration}
                            </span>
                          )}
                        </div>
                        {isClinicOffer && (
                          <p className="mt-3 text-[11px] leading-5 text-[#77869a]">
                            Harga tampilan dari data aplikasi; kesesuaian harga checkout belum dikonfirmasi terpisah.
                          </p>
                        )}
                        <Link href={item.href} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#155fcb] hover:text-[#0b438f]">
                          {item.action} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          {filteredItems.length === 0 && (
            <div className="border border-dashed border-[#aebfd3] bg-[#f9fbfe] px-6 py-16 text-center">
              <Search className="mx-auto h-8 w-8 text-[#7890ad]" />
              <h3 className="mt-4 text-lg font-bold">Belum ada yang cocok</h3>
              <p className="mt-2 text-sm text-[#63758a]">Coba kata kunci lain atau tampilkan semua kategori.</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setActiveCategory("Semua");
                }}
                className="mt-5 rounded-none border-[#183b69] text-[#183b69] hover:bg-[#e5f0ff]"
              >
                Reset pencarian
              </Button>
            </div>
          )}
        </section>

        <section className="border-t border-[#cbd8e7] bg-[#e4edf8]">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#2675e8]">Butuh produk AI?</p>
              <h2 className="mt-2 text-2xl font-black tracking-tight">Jelajahi katalog AI Specialist</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#53647a]">
                Katalog AI terpisah menampilkan pilihan yang aktif. Halaman ini tidak membuat daftar produk AI baru.
              </p>
            </div>
            <Link href="/store/katalog" className="inline-flex h-12 shrink-0 items-center justify-center gap-2 bg-[#0b1a2e] px-6 text-sm font-bold text-white transition-colors hover:bg-[#17385f]">
              Buka marketplace AI <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
        <section className="border-t border-[#cbd8e7] bg-[#0b1a2e] px-5 py-7 text-center text-sm text-slate-300">
          Gustafta membantu persiapan dan analisis; keputusan penerbitan SBU tetap berada pada LSBU.
        </section>
      </main>
    </div>
  );
}
