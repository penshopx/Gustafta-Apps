import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useFeatureAccess } from "@/hooks/use-feature-access";
import { usePartnerBranding, toDirectImageUrl, type PartnerBranding } from "@/hooks/use-partner-branding";
import { trackLead } from "@/lib/meta-pixel";
import { useContactNumbers } from "@/lib/contact";
import { ISO_ECOSYSTEM_APPS, PROJECT_ECOSYSTEM_APPS } from "@/data/ecosystem-apps";
import { Bot, Sparkles, LayoutGrid, LogIn, LogOut, Menu, CreditCard, LayoutDashboard, Smartphone, Shield, Crown, User, MessageCircle, Zap, FileDown, Stethoscope, Route, Users2, FileSearch, ArrowRight, Brain, Award, GraduationCap, FileText, ClipboardList, HardDrive, FileCheck2, Briefcase, Building2, FolderKanban, ExternalLink, ChevronDown, Scale } from "lucide-react";


const PLAN_BADGE_CONFIG: Record<string, { label: string; className: string }> = {
  free:        { label: "Free",        className: "bg-muted text-muted-foreground border-border" },
  free_trial:  { label: "Trial",       className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30" },
  starter:     { label: "Starter",     className: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" },
  profesional: { label: "Profesional", className: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30" },
  bisnis:      { label: "Bisnis",      className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  enterprise:  { label: "Enterprise",  className: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30" },
  admin_access: { label: "Admin", className: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" },
};

function PlanBadge() {
  const { planInfo, isLoading, isError } = useFeatureAccess();
  if (isLoading || isError || planInfo.status === "unauthenticated" || planInfo.status === "loading") return null;

  const planKey = planInfo.adminAccess ? "admin_access" : planInfo.plan ?? "free";
  const cfg = PLAN_BADGE_CONFIG[planKey] ?? PLAN_BADGE_CONFIG.free;
  const isActive = planInfo.status === "active";
  const isPaid = Boolean(planInfo.adminAccess) || planInfo.tier > 0;
  const urgent = isActive && isPaid && planInfo.daysRemaining !== null && planInfo.daysRemaining <= 7;

  return (
    <Link href="/my-subscription">
      <Badge
        variant="outline"
        className={`gap-1 text-[10px] h-6 px-2 cursor-pointer transition-opacity hover:opacity-80 font-semibold ${cfg.className} ${urgent ? "animate-pulse" : ""}`}
        data-testid="badge-plan-header"
        title={
          planInfo.adminAccess
            ? "Akses admin — terpisah dari langganan"
            : isActive && planInfo.daysRemaining !== null
            ? `${cfg.label} — ${planInfo.daysRemaining} hari tersisa`
            : cfg.label
        }
      >
        {isPaid ? <Crown className="h-2.5 w-2.5" /> : <Zap className="h-2.5 w-2.5" />}
        {cfg.label}
        {isActive && planInfo.daysRemaining !== null && planInfo.daysRemaining <= 14 && (
          <span className={urgent ? "text-red-500" : "opacity-70"}>
            · {planInfo.daysRemaining}h
          </span>
        )}
      </Badge>
    </Link>
  );
}

function BlueprintHeaderDot() {
  const [hasPending, setHasPending] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("gustafta_blueprint_pending");
      if (raw) {
        const bp = JSON.parse(raw);
        setHasPending(bp.status !== "unlocked" && bp.status !== "imported");
      }
    } catch { /* ignore */ }
  }, []);

  if (!hasPending) return null;

  return (
    <Link href="/blueprint-saya" title="Blueprint Saya — klik untuk lihat">
      <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8 border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/20 relative">
        <FileDown className="h-3.5 w-3.5" />
        Blueprint
        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
      </Button>
    </Link>
  );
}

interface SharedHeaderProps {
  transparent?: boolean;
}

function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(() => window.__pwaInstallPrompt || null);
  const [installed, setInstalled] = useState(() => window.__pwaInstalled || false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches;

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const installedHandler = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installedHandler);
    if (window.__pwaInstallPrompt && !deferredPrompt) {
      setDeferredPrompt(window.__pwaInstallPrompt);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  if (installed || isStandalone) return null;
  if (!deferredPrompt && !isIOS) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        window.__pwaInstalled = true;
      }
      setDeferredPrompt(null);
      window.__pwaInstallPrompt = undefined;
    } else if (isIOS) {
      setShowIOSGuide(prev => !prev);
    }
  };

  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        onClick={handleInstall}
        className="gap-1.5 text-xs"
        data-testid="button-pwa-install"
      >
        <Smartphone className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Install App</span>
      </Button>
      {showIOSGuide && (
        <div className="absolute top-full right-0 mt-2 w-64 p-3 bg-popover border rounded-lg shadow-lg z-50 text-xs text-muted-foreground space-y-1">
          <p className="font-medium text-foreground">Install di iPhone/iPad:</p>
          <p>1. Tap tombol Share <span className="font-mono">⬆</span> di Safari</p>
          <p>2. Pilih "Add to Home Screen"</p>
          <p>3. Tap "Add" di pojok kanan atas</p>
        </div>
      )}
    </div>
  );
}

function ContactTopBar({ partner }: { partner: PartnerBranding | null }) {
  const contact = useContactNumbers();
  // Host mitra whitelabel: tampilkan kontak MITRA (bukan kontak Gustafta/Scalev).
  if (partner) {
    if (!partner.contactPhone && !partner.contactEmail) return null;
    return (
      <div className="hidden md:flex bg-muted/60 border-b text-xs text-muted-foreground px-4 py-1.5 items-center gap-4">
        <span className="flex items-center gap-1 font-medium text-foreground/70">
          <Smartphone className="h-3 w-3" /> Hubungi Kami:
        </span>
        {partner.contactPhone && (
          <a
            href={`https://wa.me/${partner.contactPhone.replace(/[^0-9]/g, "")}`}
            onClick={() => trackLead({ content_name: "WhatsApp CTA" })}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-green-600 dark:hover:text-green-400 transition-colors font-medium"
            data-testid="link-topbar-partner-wa"
          >
            <MessageCircle className="h-3 w-3 text-green-500" />
            {partner.contactPhone}
          </a>
        )}
        {partner.contactEmail && (
          <a
            href={`mailto:${partner.contactEmail}`}
            className="flex items-center gap-1 hover:text-foreground transition-colors font-medium"
            data-testid="link-topbar-partner-email"
          >
            {partner.contactEmail}
          </a>
        )}
      </div>
    );
  }
  return (
    <div className="hidden md:flex bg-muted/60 border-b text-xs text-muted-foreground px-4 py-1.5 items-center justify-between">
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1 font-medium text-foreground/70">
          <Smartphone className="h-3 w-3" /> Hubungi Kami:
        </span>
        {contact.isConfigured && [
          { key: "primary", display: contact.display, link: contact.primary },
          { key: "secondary", display: contact.display2, link: contact.secondary },
        ].map((n) => (
          <a
            key={n.key}
            href={`https://wa.me/${n.link}`}
            onClick={() => trackLead({ content_name: "WhatsApp CTA" })}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-green-600 dark:hover:text-green-400 transition-colors font-medium"
            data-testid={`link-topbar-wa-${n.link}`}
          >
            <MessageCircle className="h-3 w-3 text-green-500" />
            {n.display}
          </a>
        ))}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CreditCard className="h-3 w-3" />
        <span>Pembayaran aman via <strong className="text-foreground/70">Scalev.id</strong> — Pembayaran Terverifikasi</span>
      </div>
    </div>
  );
}

export function SharedHeader({ transparent }: SharedHeaderProps) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [location] = useLocation();
  const { partner } = usePartnerBranding();

  const { data: adminData } = useQuery<{ isAdmin: boolean; isSuperAdmin: boolean; role: string }>({
    queryKey: ["/api/admin/me"],
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  });

  // Host mitra whitelabel: menu Gustafta disembunyikan, diganti menu netral mitra.
  const partnerItems = partner
    ? [
        { href: "/", label: "Beranda", icon: Bot },
        ...(partner.defaultAgentId
          ? [{ href: `/chat/${partner.defaultAgentId}`, label: "Asisten AI", icon: MessageCircle }]
          : []),
      ]
    : null;

  // Baris 1 — pintu masuk utama (kategori besar)
  const navRow1 = [
    { href: "/ruang-proyek",      label: "Ruang Proyek",        icon: FolderKanban,  badge: "Portfolio" },
    { href: "/#jalur-sbu-skk",    label: "SBU–SKK",             icon: ClipboardList, badge: "Jalur" },
    { href: "/klinik-konsultasi", label: "Klinik Konsultasi",   icon: Stethoscope },
    { href: "/bedah-dokumen",     label: "Bedah Dokumen",       icon: FileSearch },
    { href: "/brain-project",     label: "Brain Project",       icon: Brain },
    { href: "https://konstruksi-ai.gustafta.my.id", label: "KonstruksiAI", icon: Sparkles, external: true },
    { href: "/ebook",             label: "Ebook",               icon: FileText },
    { href: "/kompetensi-hub",    label: "Ekosistem Kompetensi",icon: Award },
  ];

  // Baris 1.5 — solusi per segmen
  const navSolusi = [
    { href: "/kontraktor",    label: "Kontraktor",    icon: Building2 },
    { href: "/biro-jasa",     label: "Biro Jasa",     icon: Briefcase },
    { href: "/konsultan-iso", label: "Konsultan ISO", icon: ClipboardList, group: "iso" },
    { href: "/cek-kesiapan-sbu", label: "Portal SBU", icon: Building2, badge: "Mulai" },
    { href: "/skk",           label: "Portal SKK",    icon: GraduationCap, badge: "Ekosistem" },
    { href: "/tender",        label: "Portal Tender", icon: FileText },
    { href: "/ruang-proyek",  label: "Portal Proyek", icon: FolderKanban, group: "proyek" },
  ];

  // Baris 2 — tools & layanan spesifik
  const navRow2 = [
    { href: "https://lkpm-bkpm.gustafta.my.id", label: "LKPM", icon: ClipboardList, external: true },
    { href: "https://lkut-pub.gustafta.my.id", label: "LKUT–PUB", icon: Building2, external: true },
    { href: "https://lexcom.gustafta.my.id", label: "LexCom", icon: Scale, external: true },
    { href: "/ruang-simpan",           label: "Ruang Simpan",           icon: HardDrive },
    { href: "/dokumen-proyek",         label: "Dokumen Proyek",         icon: FileCheck2 },
    { href: "https://bimtek-skk.gustafta.my.id", label: "Bimtek SKK", icon: GraduationCap, external: true },
    { href: "/executive-summary",      label: "EXUM-PKB",   icon: FileText },
    { href: "/mini-apps",              label: "Mini Apps",        icon: LayoutGrid },
    { href: "/produk",                 label: "Produk",           icon: Zap },
  ];

  const isoApps = [
    { href: "/konsultan-iso", label: "Konsultan ISO", description: "Pendampingan implementasi sistem manajemen", icon: ClipboardList },
    ...ISO_ECOSYSTEM_APPS.map((app) => ({
      href: app.href,
      label: app.name,
      description: app.description,
      icon: app.icon,
      external: true as const,
    })),
  ];

  const projectApps = [
    { href: "/ruang-proyek", label: "Ruang Proyek", description: "Portofolio dan ruang kerja proyek", icon: FolderKanban },
    ...PROJECT_ECOSYSTEM_APPS.map((app) => ({
      href: app.href,
      label: app.name,
      description: app.description,
      icon: app.icon,
      external: true as const,
    })),
  ];

  // Untuk mobile: semua item gabungan
  const groupedMobileItems = [
    ...navSolusi.filter((item) => !("group" in item)),
    ...isoApps,
    ...projectApps,
    ...navRow1,
    ...navRow2,
  ];
  const allNavItems = partnerItems ?? groupedMobileItems;

  const isActive = (href: string) => location === href;
  const scrollToLandingSection = (sectionId: string) => {
    let attempts = 0;
    const tryScroll = () => {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      attempts += 1;
      if (attempts < 12) requestAnimationFrame(tryScroll);
    };
    requestAnimationFrame(tryScroll);
  };

  return (
    <div className="sticky top-0 z-50">
      <ContactTopBar partner={partner} />
      <header className={`border-b ${transparent ? "bg-background/80" : "bg-background/95"} backdrop-blur`}>

        {/* ── Baris 1: Logo + Aksi Kanan ── */}
        <div className="container mx-auto px-4 h-28 flex items-center justify-between gap-2">
          <Link href="/">
            <div className="flex items-center gap-3 cursor-pointer shrink-0">
              {partner ? (
                <>
                  {partner.logoUrl && (
                    <img src={toDirectImageUrl(partner.logoUrl)} alt={partner.brandName} className="h-[67px] w-[67px] object-contain" />
                  )}
                  <span
                    className="text-[40px] font-black tracking-tight leading-none"
                    style={{ color: partner.primaryColor || undefined }}
                    data-testid="text-partner-brand"
                  >
                    {partner.brandName}
                  </span>
                </>
              ) : (
                <>
                  <img
                    src="/logo-gustafta-nobg.png"
                    alt="Gustafta"
                    className="h-[72px] w-[64px] object-contain"
                    data-testid="header-gustafta-logo"
                  />
                  <div className="flex flex-col leading-none">
                    <span
                      className="gustafta-brand-wordmark text-[44px] sm:text-[52px] font-black tracking-tight leading-none"
                      data-testid="header-gustafta-wordmark"
                    >
                      GUSTAFTA
                    </span>
                    <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase mt-0.5">Solusi Cerdas Kontraktor Indonesia</span>
                  </div>
                </>
              )}
            </div>
          </Link>

          {/* Aksi kanan — desktop */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            <ThemeToggle />
            {isLoading ? (
              <Button disabled size="sm">Loading...</Button>
            ) : isAuthenticated ? (
              <div className="flex items-center gap-1.5">
                {adminData?.isAdmin && (
                  <Link href="/admin">
                    <Button
                      variant="outline" size="sm"
                      className={`gap-1 text-xs h-8 ${adminData.isSuperAdmin ? "border-purple-400 text-purple-600 dark:text-purple-400" : "border-primary/40 text-primary"}`}
                      data-testid="button-admin-link"
                    >
                      {adminData.isSuperAdmin ? <Crown className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                      {adminData.isSuperAdmin ? "Super Admin" : "Admin"}
                    </Button>
                  </Link>
                )}
                {!partner && <PlanBadge />}
                <Link href="/dashboard">
                  <Button size="sm" className="gap-1.5 text-xs h-8">
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    Dashboard
                  </Button>
                </Link>
                {!partner && <BlueprintHeaderDot />}
                <Link href="/account" title="Akun Saya">
                  <Avatar className="h-7 w-7 cursor-pointer ring-2 ring-transparent hover:ring-primary/40 transition-all" data-testid="avatar-account-link">
                    <AvatarImage src={user?.profileImageUrl || ""} alt={user?.firstName || "User"} />
                    <AvatarFallback className="text-xs">{user?.firstName?.[0] || user?.email?.[0] || "U"}</AvatarFallback>
                  </Avatar>
                </Link>
                <a href="/api/logout">
                  <Button variant="ghost" size="icon" className="h-8 w-8" title="Keluar">
                    <LogOut className="h-3.5 w-3.5" />
                  </Button>
                </a>
              </div>
            ) : (
              <a href="/login">
                <Button size="sm" className="gap-1.5 text-xs h-8">
                  <LogIn className="h-3.5 w-3.5" />
                  Masuk
                </Button>
              </a>
            )}
          </div>

          {/* Aksi kanan — mobile */}
          <div className="flex md:hidden items-center gap-2">
            <PWAInstallButton />
            <ThemeToggle />
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <div className="flex items-center gap-2 mb-6">
                  {partner ? (
                    <>
                      {partner.logoUrl ? (
                        <img src={toDirectImageUrl(partner.logoUrl)} alt={partner.brandName} className="h-6 w-6 object-contain" />
                      ) : (
                        <Bot className="h-6 w-6" style={{ color: partner.primaryColor || undefined }} />
                      )}
                      <span className="font-bold">{partner.brandName}</span>
                    </>
                  ) : (
                    <>
                      <Bot className="h-6 w-6 text-primary" />
                      <span className="font-bold">Gustafta</span>
                    </>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  {/* CTA utama mobile */}
                  {!partner && (
                    <Link href="/bedah-dokumen" onClick={() => { setMobileMenuOpen(false); trackLead({ content_name: "CTA Bedah Dokumen Mobile" }); }}>
                      <Button className="w-full gap-2 font-semibold" data-testid="cta-bedah-dokumen-mobile">
                        <FileSearch className="h-4 w-4" />
                        Coba Bedah Dokumen
                        <ArrowRight className="h-4 w-4 ml-auto" />
                      </Button>
                    </Link>
                  )}
                  <div className="border-t pt-2 mt-1 flex flex-col gap-1">
                    {allNavItems.map((item) => {
                      const button = (
                        <Button
                          variant={isActive(item.href) ? "secondary" : "ghost"}
                          className="w-full justify-start"
                        >
                          <item.icon className="h-4 w-4 mr-2" />
                          {item.label}
                          {"external" in item && Boolean(item.external) && <ExternalLink className="h-3.5 w-3.5 ml-auto" />}
                        </Button>
                      );
                      return "external" in item && item.external ? (
                        <a
                          key={item.href}
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          {button}
                        </a>
                      ) : (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => {
                            setMobileMenuOpen(false);
                            if (item.href === "/#jalur-sbu-skk") {
                              window.setTimeout(() => scrollToLandingSection("jalur-sbu-skk"), 400);
                            }
                          }}
                          data-testid={item.href === "/#jalur-sbu-skk" ? "mobile-nav-sbu-skk" : undefined}
                        >
                          {button}
                        </Link>
                      );
                    })}
                  </div>
                  {isAuthenticated && !partner && (
                    <Link href="/my-subscription" onClick={() => setMobileMenuOpen(false)}>
                      <Button
                        variant={isActive("/my-subscription") || isActive("/subscription") ? "secondary" : "ghost"}
                        className="w-full justify-start text-muted-foreground"
                      >
                        <Crown className="h-4 w-4 mr-2" />
                        Paket Saya
                      </Button>
                    </Link>
                  )}
                  <div className="border-t pt-4 mt-2">
                    {isAuthenticated ? (
                      <div className="space-y-2">
                        {adminData?.isAdmin && (
                          <Link href="/admin" onClick={() => setMobileMenuOpen(false)}>
                            <Button
                              variant="outline"
                              className={`w-full gap-2 ${adminData.isSuperAdmin ? "border-purple-400 text-purple-600 dark:text-purple-400" : "border-primary/40 text-primary"}`}
                              data-testid="button-admin-mobile"
                            >
                              {adminData.isSuperAdmin ? <Crown className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                              {adminData.isSuperAdmin ? "Super Admin Panel" : "Admin Panel"}
                            </Button>
                          </Link>
                        )}
                        <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                          <Button className="w-full">
                            <LayoutDashboard className="h-4 w-4 mr-2" />
                            Dashboard
                          </Button>
                        </Link>
                        {!partner && (
                          <Link href="/my-subscription" onClick={() => setMobileMenuOpen(false)}>
                            <div className="w-full flex items-center justify-between px-4 py-2.5 rounded-md border bg-card hover:bg-muted/50 transition-colors cursor-pointer">
                              <div className="flex items-center gap-2 text-sm font-medium">
                                <Crown className="h-4 w-4 text-amber-500" />
                                Status Membership
                              </div>
                              <PlanBadge />
                            </div>
                          </Link>
                        )}
                        <Link href="/account" onClick={() => setMobileMenuOpen(false)}>
                          <Button variant="outline" className="w-full gap-2" data-testid="button-account-mobile">
                            <User className="h-4 w-4" />
                            Akun Saya
                          </Button>
                        </Link>
                        <a href="/api/logout">
                          <Button variant="outline" className="w-full gap-2">
                            <LogOut className="h-4 w-4" />
                            Keluar
                          </Button>
                        </a>
                      </div>
                    ) : (
                      <a href="/login">
                        <Button className="w-full gap-2">
                          <LogIn className="h-4 w-4" />
                          Masuk
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {/* ── Baris 2 & 3: Nav 2-baris — desktop only ── */}
        {partner ? (
          // Partner: satu baris sederhana
          <nav className="hidden md:flex items-center justify-center gap-0.5 border-t border-border/50 h-10">
            {(partnerItems ?? []).map((item) => (
              <Link key={item.href} href={item.href}>
                <Button variant={isActive(item.href) ? "secondary" : "ghost"} size="sm" className="text-sm px-3 h-8 font-medium">
                  {item.label}
                </Button>
              </Link>
            ))}
          </nav>
        ) : (
          <nav className="hidden md:flex flex-col border-t border-border/50">
            {/* Baris 1 — kategori utama */}
            <div className="flex items-center justify-center gap-0.5 h-10">
              {navRow1.map((item) => {
                const button = (
                  <Button
                    variant={isActive(item.href) ? "secondary" : "ghost"}
                    size="sm"
                    className="text-sm px-3 h-9 font-semibold relative"
                  >
                    {item.label}
                    {"badge" in item && item.badge && (
                      <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none bg-emerald-500 text-white">
                        {item.badge}
                      </span>
                    )}
                  </Button>
                );
                return "external" in item && item.external ? (
                  <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer">{button}</a>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-testid={item.href === "/#jalur-sbu-skk" ? "nav-sbu-skk" : undefined}
                    onClick={item.href === "/#jalur-sbu-skk" ? () => scrollToLandingSection("jalur-sbu-skk") : undefined}
                  >
                    {button}
                  </Link>
                );
              })}
            </div>
            {/* Baris 1.5 — solusi per segmen */}
            <div className="flex items-center justify-center gap-0.5 h-8 border-t border-border/30 bg-emerald-50/50 dark:bg-emerald-950/10">
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mr-1">Solusi untuk:</span>
              {navSolusi.map((item) => {
                const button = (
                  <Button
                    variant={isActive(item.href) ? "secondary" : "ghost"}
                    size="sm"
                    className="text-xs px-2.5 h-7 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/30"
                  >
                    {item.label}
                    {"badge" in item && item.badge && (
                      <span className="ml-1 text-[8px] font-bold px-1 py-0.5 rounded-full leading-none bg-emerald-500 text-white">
                        {item.badge}
                      </span>
                    )}
                    {"group" in item && item.group && <ChevronDown className="h-3 w-3 ml-1" />}
                  </Button>
                );
                if ("group" in item && item.group) {
                  const apps = item.group === "iso" ? isoApps : projectApps;
                  return (
                    <DropdownMenu key={item.href}>
                      <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
                      <DropdownMenuContent align="center" className="w-72">
                        <DropdownMenuLabel>{item.group === "iso" ? "Konsultan ISO" : "Ekosistem Proyek"}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {apps.map((app) => (
                          <DropdownMenuItem key={app.href} asChild>
                            {"external" in app && app.external ? (
                              <a href={app.href} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 cursor-pointer">
                                <div className="flex-1">
                                  <div className="font-medium">{app.label}</div>
                                  <div className="text-xs text-muted-foreground">{app.description}</div>
                                </div>
                                <ExternalLink className="h-3.5 w-3.5 mt-1" />
                              </a>
                            ) : (
                              <Link href={app.href} className="flex flex-col items-start cursor-pointer">
                                <span className="font-medium">{app.label}</span>
                                <span className="text-xs text-muted-foreground">{app.description}</span>
                              </Link>
                            )}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                }
                return <Link key={item.href} href={item.href}>{button}</Link>;
              })}
            </div>
            {/* Baris 2 — tools & layanan spesifik */}
            <div className="flex items-center justify-center gap-0.5 h-9 border-t border-border/30 bg-muted/20">
              {navRow2.map((item) => {
                const button = (
                  <Button
                    variant={isActive(item.href) ? "secondary" : "ghost"}
                    size="sm"
                    className={`text-sm px-3 h-8 font-medium ${
                      "subtle" in item && item.subtle
                        ? "text-muted-foreground hover:text-foreground"
                        : ""
                    }`}
                  >
                    {item.label}
                    {"external" in item && item.external && <ExternalLink className="h-3 w-3 ml-1" />}
                  </Button>
                );
                return "external" in item && item.external ? (
                  <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer">{button}</a>
                ) : (
                  <Link key={item.href} href={item.href}>{button}</Link>
                );
              })}
              {isAuthenticated && (
                <Link href="/my-subscription">
                  <Button
                    variant={isActive("/my-subscription") || isActive("/subscription") ? "secondary" : "ghost"}
                    size="sm"
                    className="text-sm px-3 h-8 font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Crown className="h-3 w-3 mr-1" />
                    Paket Saya
                  </Button>
                </Link>
              )}
            </div>
          </nav>
        )}

      </header>
    </div>
  );
}
