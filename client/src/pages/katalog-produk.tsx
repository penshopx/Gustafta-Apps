/**
 * PRODUK — katalog pusat semua produk BERBAYAR Gustafta.
 * Aturan (keputusan Bos, Agu 2026):
 * - Hanya produk yang DIJUAL yang tampil di sini; yang gratis tidak.
 * - Kelompok mengikuti NAMA FITUR yang sudah dikenal konsumen,
 *   supaya dari katalog mereka tidak kehilangan jejak.
 * - Harga JANGAN hardcode — selalu dari client/src/data/pricing.ts.
 */
import { Link } from "wouter";
import { SharedHeader } from "@/components/shared-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePartnerBranding } from "@/hooks/use-partner-branding";
import {
  ArrowRight, Bot, BookOpen, Stethoscope, HardDrive, Check, Zap,
  Wrench, Users, ExternalLink, FolderKanban, GraduationCap, Brain,
  FileSearch, Presentation,
} from "lucide-react";
import {
  CASHFLOW_EBOOK, CASHFLOW_TIERS, KLINIK_DOKUMEN, RUANG_SIMPAN_PLANS,
  SERVICE_TIERS, formatIDR,
} from "@/data/pricing";

type Kelompok = {
  slug: string;
  nama: string;          // nama fitur yang dikenal konsumen
  icon: typeof Bot;
  warna: string;         // tailwind text-*
  bg: string;            // ikon bg
  ringkas: string;       // apa yang dijual di kelompok ini
  hargaMulai: string;
  href: string;
  cta: string;
  eksternal?: boolean;
  badge?: string;
  /** contoh jenis produk dalam kelompok ini */
  jenis?: string[];
};

const ruangSimpanBerbayar = RUANG_SIMPAN_PLANS.find((p) => p.amount > 0);

const KELOMPOK: Kelompok[] = [
  {
    slug: "produk-ai",
    nama: "Produk AI",
    icon: Bot,
    warna: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-600",
    ringkas: "Asisten AI siap pakai untuk berbagai bidang — SBU, SKK, tender, hukum, keuangan, dan lainnya. Tersedia dalam dua bentuk sesuai kebutuhan Anda:",
    jenis: [
      "AI Spesialis — satu asisten AI untuk bidang tertentu, cocok untuk kebutuhan yang fokus.",
      "AI Claw — beberapa AI Spesialis yang dikoordinasikan untuk pekerjaan multi-bidang.",
    ],
    hargaMulai: "Lihat harga per produk di etalase",
    href: "/store",
    cta: "Buka Etalase Produk AI",
  },
  {
    slug: "ebook",
    nama: "Ebook",
    icon: BookOpen,
    warna: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-500",
    ringkas: `Ebook premium dari praktisi lapangan. Terbaru: ${CASHFLOW_EBOOK.judul} — ${CASHFLOW_EBOOK.subjudul.toLowerCase()}.`,
    hargaMulai: `Mulai ${CASHFLOW_EBOOK.hargaLabel}`,
    href: "/ebook",
    cta: "Buka Rak Ebook",
    badge: "Baru",
  },
  {
    slug: "klinik",
    nama: "Klinik Konsultasi",
    icon: Stethoscope,
    warna: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-600",
    ringkas: "Sesi konsultasi dan layanan dokumen untuk kebutuhan konstruksi. Pilih jenis layanan atau paket yang tersedia; rincian cakupan dan langkah berikutnya dijelaskan di halaman Klinik.",
    jenis: [
      "Sesi konsultasi sesuai cakupan layanan",
      "Layanan dokumen sesuai paket yang dipilih",
      "Pilihan layanan terkait tender, SBU/SKK, legalitas, proyek, dan perizinan",
    ],
    hargaMulai: `Mulai ${KLINIK_DOKUMEN[0].price}`,
    href: "/klinik-konsultasi",
    cta: "Lihat Layanan Klinik",
  },
  {
    slug: "ruang-proyek",
    nama: "Ruang Proyek",
    icon: FolderKanban,
    warna: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-600",
    ringkas: "Rumah produk-produk pengelolaan proyek. Produk pertamanya: CASHFLOW-PBJ — paket langganan pengelolaan kas proyek pemerintah dengan tim AI spesialis kas. Produk lain menyusul di sini.",
    jenis: [
      `CASHFLOW-PBJ — mulai ${formatIDR(CASHFLOW_TIERS[0].perBulan)}/bulan`,
      "Etalase portfolio proyek untuk tender",
    ],
    hargaMulai: `Mulai ${formatIDR(CASHFLOW_TIERS[0].perBulan)}/bulan`,
    href: "/ruang-proyek",
    cta: "Buka Ruang Proyek",
  },
  {
    slug: "brain-project",
    nama: "Brain Project",
    icon: Brain,
    warna: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-600",
    ringkas: "Jasa konsultansi & pendampingan proyek — otak kedua untuk pengambilan keputusan di proyek Anda, dari persiapan sampai serah terima.",
    jenis: [
      "Pendampingan persiapan & strategi tender",
      "Pendampingan pelaksanaan (jadwal, biaya, risiko)",
      "Review progres & rencana tindak korektif",
      "Pendampingan serah terima & administrasi akhir",
    ],
    hargaMulai: "Lihat paket di halaman Brain Project",
    href: "/brain-project",
    cta: "Lihat Layanan Brain Project",
  },
  {
    slug: "bedah-dokumen",
    nama: "Bedah Dokumen",
    icon: FileSearch,
    warna: "text-cyan-700 dark:text-cyan-400",
    bg: "bg-cyan-600",
    ringkas: "AI membantu mengekstrak dan merangkum dokumen konstruksi serta menandai poin yang perlu ditinjau. Hasilnya perlu diverifikasi dan bukan pengganti nasihat hukum atau teknis yang mengikat.",
    jenis: [
      "Bedah dokumen kontrak & addendum",
      "Bedah RKS / SDP / dokumen tender",
      "Bedah BQ / RAB & spesifikasi teknis",
      "Bedah laporan & berita acara",
    ],
    hargaMulai: "Termasuk paket langganan — lihat ketentuan",
    href: "/bedah-dokumen",
    cta: "Lihat Layanan Bedah Dokumen",
  },
  {
    slug: "bimtek-skk",
    nama: "Persiapan Uji Kompetensi SKK",
    icon: GraduationCap,
    warna: "text-rose-600 dark:text-rose-400",
    bg: "bg-rose-600",
    ringkas: "Jalur untuk menilai kesiapan dan berlatih menghadapi Uji Kompetensi SKK. Halaman ini bukan pendaftaran batch pelatihan.",
    jenis: [
      "Eksplorasi kesiapan dan rencana belajar",
      "Pembelajaran serta simulasi ujian",
    ],
    hargaMulai: "Lihat informasi jalur persiapan",
    href: "/klinik-uji-kompetensi",
    cta: "Jelajahi Persiapan SKK",
  },
  {
    slug: "pkb-pub",
    nama: "PKB-PUB",
    icon: Presentation,
    warna: "text-amber-700 dark:text-amber-400",
    bg: "bg-amber-600",
    ringkas: "Lini e-Learning & Executive Summary — belajar terstruktur, lalu hasil belajarnya dirangkum jadi laporan eksekutif yang siap dilaporkan ke atasan, sponsor, atau institusi.",
    jenis: [
      "e-Learning (pembelajaran mandiri terstruktur)",
      "Executive Summary hasil belajar / kegiatan",
    ],
    hargaMulai: "Lihat paket di halaman PKB-PUB",
    href: "/executive-summary",
    cta: "Lihat Layanan PKB-PUB",
  },
  {
    slug: "ruang-simpan",
    nama: "Ruang Simpan",
    icon: HardDrive,
    warna: "text-indigo-600 dark:text-indigo-400",
    bg: "bg-indigo-600",
    ringkas: "Simpan dan kelola dokumen perusahaan, lalu gunakan pada fitur Gustafta yang mendukung sesuai izin dan akses akun. Fitur AI hanya memakai dokumen yang tersedia untuk fitur tersebut.",
    hargaMulai: ruangSimpanBerbayar ? `Mulai ${ruangSimpanBerbayar.perMonth}` : "Lihat paket",
    href: "/ruang-simpan",
    cta: "Lihat Paket Ruang Simpan",
  },
  {
    slug: "jasa-custom",
    nama: "Jasa Pembuatan AI Custom",
    icon: Wrench,
    warna: "text-slate-700 dark:text-slate-300",
    bg: "bg-slate-700",
    ringkas: "Tim Gustafta membangunkan asisten AI khusus untuk bisnis Anda — dari asisten FAQ sederhana sampai sistem agentic multi-domain, termasuk paket bisnis berlangganan.",
    hargaMulai: `Mulai ${SERVICE_TIERS[0].price}`,
    href: "/produk-builder",
    cta: "Lihat Paket & Jasa Custom",
  },
  {
    slug: "dokumen-proyek",
    nama: "Dokumen Proyek",
    icon: Users,
    warna: "text-blue-700 dark:text-blue-300",
    bg: "bg-blue-700",
    ringkas: "Satu pintu layanan jasa manusia: Jasa Dokumen (perijinan, sertifikasi, tender), Jasa Keuangan (pembukuan & cashflow), dan Sewa Peralatan Konstruksi (perantara via WA).",
    hargaMulai: "Konsultasi dulu — via WhatsApp",
    href: "/dokumen-proyek",
    cta: "Buka Dokumen Proyek",
  },
  {
    slug: "mini-apps",
    nama: "Mini Apps",
    icon: Zap,
    warna: "text-violet-700 dark:text-violet-300",
    bg: "bg-violet-700",
    ringkas: "Alat kerja seperti checklist, kalkulator, generator dokumen, dan pelacak proyek. Jenis serta ketersediaannya bergantung pada paket dan konfigurasi; sebagian memakai AI, sebagian menggunakan aturan atau template.",
    hargaMulai: "Termasuk dalam paket berlangganan",
    href: "/mini-apps",
    cta: "Lihat Mini Apps",
  },
  {
    slug: "radar-legalitas",
    nama: "Radar Legalitas",
    icon: Bot,
    warna: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-700",
    ringkas: "Pantau masa berlaku SBU, SKK, dan NIB perusahaan Anda — dengan pengingat otomatis sebelum kedaluwarsa.",
    hargaMulai: "Lihat detail di halamannya",
    href: "/ruang-kelola",
    cta: "Buka Radar Legalitas",
  },
  {
    slug: "jasa-manusia",
    nama: "Jasa Layanan Manusia",
    icon: Users,
    warna: "text-teal-700 dark:text-teal-300",
    bg: "bg-teal-600",
    ringkas: "Pengurusan dokumen legal & keuangan yang dikerjakan tim manusia: NIB/OSS, SBU, SKK, ISO, dan perapian dokumen keuangan. Dilayani di situs saudara kami.",
    hargaMulai: "Konsultasi dulu — gratis",
    href: "https://dokumenproyek.com",
    cta: "Kunjungi dokumenproyek.com",
    eksternal: true,
  },
];

export default function KatalogProdukPage() {
  const { partner, isLoading: partnerBrandingLoading } = usePartnerBranding();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SharedHeader />

      {/* Hero */}
      <section className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white py-16 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-4">
            Katalog Resmi
          </span>
          <h1 className="text-3xl md:text-5xl font-black mb-4 leading-tight" data-testid="text-produk-title">
            Semua Produk Gustafta
          </h1>
          <p className="text-slate-300 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Satu halaman untuk melihat seluruh yang bisa Anda beli — dikelompokkan
            sesuai nama fitur yang sudah Anda kenal, jadi Anda tidak kehilangan jejak.
          </p>
          {!partnerBrandingLoading && !partner?.hidePlatformBranding && (
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild className="gap-2 bg-blue-600 text-white hover:bg-blue-700" data-testid="button-catalog-services">
                <Link href="/store/layanan">
                  Jelajahi Katalog Layanan <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" data-testid="button-catalog-ai-store">
                <Link href="/store/katalog">Etalase AI Specialist</Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      <section
        className="border-b border-indigo-200 bg-indigo-50 px-4 py-6 dark:border-indigo-900 dark:bg-indigo-950/30"
        aria-labelledby="ai-builder-promo-title"
        data-testid="ai-builder-promo"
      >
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <Badge className="mb-1 border-0 bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                AI Builder
              </Badge>
              <h2 id="ai-builder-promo-title" className="text-lg font-bold text-slate-900 dark:text-white">
                Rakit AI Anda Sendiri
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Mulai dari template sistem atau rakit asisten AI sendiri, lalu atur instruksi, basis pengetahuan, persona, model, dan agen pendukung.
              </p>
            </div>
          </div>
          <Button asChild className="shrink-0 gap-2 bg-indigo-600 text-white hover:bg-indigo-700">
            <Link href="/ai-builder" data-testid="btn-open-ai-builder">
              Buka AI Builder <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-4 py-14">
        <div className="grid md:grid-cols-2 gap-6">
          {KELOMPOK.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.slug}
                className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 hover:shadow-lg transition-shadow"
                data-testid={`card-produk-${k.slug}`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className={`w-11 h-11 ${k.bg} rounded-2xl flex items-center justify-center shadow-md`}>
                    <Icon className="h-5 w-5 text-white" />
                  </div>
                  {k.badge && (
                    <Badge className="bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border-0">
                      {k.badge}
                    </Badge>
                  )}
                </div>
                <h2 className={`text-lg font-black leading-snug mb-2 ${k.warna}`}>{k.nama}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">{k.ringkas}</p>
                {k.jenis && (
                  <ul className="space-y-1.5 mb-4">
                    {k.jenis.map((j) => (
                      <li key={j} className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Check className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${k.warna}`} />
                        <span>{j}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex-1" />
                <p className="text-sm font-bold text-slate-900 dark:text-white mb-5">{k.hargaMulai}</p>
                {k.eksternal ? (
                  <Button asChild variant="outline" className="gap-2 w-fit">
                    <a href={k.href} target="_blank" rel="noopener noreferrer" data-testid={`link-produk-${k.slug}`}>
                      {k.cta} <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                ) : (
                  <Button asChild className="gap-2 w-fit">
                    <Link href={k.href} data-testid={`link-produk-${k.slug}`}>
                      {k.cta} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-12 max-w-2xl mx-auto leading-relaxed">
          Produk gratis (mini-ebook, toolkit gratis, uji coba) tidak tampil di katalog ini —
          Anda akan menemukannya langsung di halaman fitur masing-masing.
        </p>
      </main>
    </div>
  );
}
