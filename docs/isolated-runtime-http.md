# Isolated HTTP Runtime Verification

## Database boundary

The application chooses `DATABASE_URL_POOLED` when set and otherwise uses
`DATABASE_URL`. Replit currently classifies the workspace `DATABASE_URL` as an
external target. That classification does not reveal whether the target is
development or production, and does not prove that it contains no customer
data. The isolated runner must never inherit or connect to that URL.

`npm run test:isolated-runtime-http` creates a new local PostgreSQL cluster in
a fresh `/tmp` directory. Every PostgreSQL and Node child process starts under
`env -i`; the only database URLs provided to the test server point to that
cluster. Setup requires an empty database whose name ends in
`_integration_test`, generates the Drizzle schema, and writes the disposable
marker `dedicated-disposable-integration-database`. The server independently
checks the loopback host, database name, current database identity, and marker
before importing the production route registrar.

The runner binds HTTP only to `127.0.0.1`. It does not pass provider credentials
or application secrets. A network guard allows only loopback fetch, HTTP, HTTPS,
and socket connections; calls to Scalev, WhatsApp, email, AI providers, and
other external hosts fail closed. The fixture contains only fixed synthetic
users, agents, subscriptions, and analytics. It never copies application
records. On exit, the runner stops the server, drops the marked test schema,
stops PostgreSQL, and removes the temporary cluster directory.

## Boot mutation inventory

The ordinary application entrypoint (`server/index.ts`) has additional work
that is intentionally not invoked by the isolated HTTP process:

| Boot area | Current behavior |
| --- | --- |
| `server/index.ts` before `registerRoutes` | Creates/alters supporting tables and indexes; performs compatibility data cleanup/normalization, including duplicate cleanup and updates to stored rows. |
| `server/routes.ts` route registration | Previously ran `expireSubscriptions()` on every environment, warmed the Store catalog cache, then seeded/reconciled the contractor ladder and ebook records. Expiry updates `subscriptions_new.status`; expired `free_trial` rows can also set related `agents.is_enabled=false`. Development no longer runs expiry automatically. The isolated test mode skips expiry, cache warming, and ladder/ebook seed calls. |
| `server/index.ts` after listening | Runs orphan-agent/toolbox deletion, public/registration flag repairs, super-admin role backfill, slug generation, the TRC agent prompt patch, and model/config reconciliations. |
| `server/index.ts` seed startup | Calls the platform knowledge/agent/Claw, product, ebook, funnel, tender, event-access, and related seed functions. These are not invoked by the isolated HTTP server. |
| `server/index.ts` scheduler startup | Starts scheduler leadership and recurring workers, some of which update rows or can send notifications when provider configuration exists. The isolated HTTP server does not import this entrypoint or start these workers. |

### Direct SQL and startup seed targets

The pre-route compatibility block in `server/index.ts` (approximately lines
470–1205) creates/alters `taxonomy_audit_log`, `lms_lesson_progress`,
`lms_certificates`, `document_analyses`, `bedah_dokumen_monthly_usage`,
`blueprint_submissions`, `store_products`, `product_registry`,
`gaia_export_history`, `solution_registry`, `sector_registry`,
`tier_registry`, `package_registry`, `package_products`,
`package_version_snapshots`, `store_orders`, `digital_product_files`,
`lead_assets`, `lead_submissions`, `product_entitlements`,
`sbu_skk_tutor_sources`, `sbu_skk_orders`, and `user_memories`. It also:

- deletes duplicate `lms_lesson_progress`, `lead_submissions`, and
  `sbu_skk_tutor_sources` rows;
- backfills course certificates and a `system_config` cursor;
- normalizes `store_orders` delivery/payment fields and inserts default
  product-registry, package-registry, and tier/solution/sector rows;
- adds knowledge-base visibility/ownership columns and marks qualifying
  Ruang Simpan documents private.

The post-listen repair and seed block in `server/index.ts` includes:

- deletion of orphaned `agents` and `toolboxes`;
- repairs to `agents.is_public` and `agents.require_registration`;
- `users.role` super-admin backfill;
- slug generation for `big_ideas` and `agents`;
- a conditional prompt/configuration repair for the Tender Readiness Checker;
- seed calls for FAQ, BUJK/personnel, tender, SBU/SKK/SKTK, legal cases, LexCom,
  LexSkripsi, AHSP/HSPK, tender sources, event access codes, city sources,
  education and tutor agents, and industry Claws (including Konstra, Sipil,
  MEP, K3, environment, project-management, architecture, survey, geotechnical,
  road/bridge, electrical, QS, supervision, contract, energy, mining, ESG,
  cybersecurity, HACCP, public procurement, SBU/SKK, and MultiClaw catalog
  seeds);
- default Store products, SBU–SKK ebook and funnel seeds, contractor ladder
  seed/reconciliation, model upgrades in `agents.ai_model`, and saved
  MultiClaw admin-configuration reapplication.

For reviewability, the direct seed-call inventory found in `server/index.ts`
is:

- `seedCashflowPackages`
- `seedPusatFaqPeserta`, `seedKompetensiManajerialBujk`,
  `seedImsSmk3Terintegrasi`, `seedPersonelManajerialBujk`,
  `seedTenderKonstruksiPbjp`, `seedPascaTenderManajemenKontrak`,
  `seedPelaksanaanProyekLapangan`, `seedLegalitasJasaKonstruksi`,
  `seedRegulasiJasaKonstruksi`, `seedSbuCoach`, `seedSbuMaster`,
  `seedSbuTerintegrasi`, `seedSkkManajemenPelaksanaan`,
  `seedSkkMekanikal`, `seedSkkSipil`, `seedSkkElektrikal`,
  `seedSkkArsitektur`, `seedSkkTataLingkungan`, `seedSkkK3Konstruksi`,
  `seedSkkManajemenProyek`, `seedSkkGeoteknik`, `seedSkkPengujianQc`,
  `seedSkkBangunanGedung`, `seedSkkKonstruksiKhusus`,
  `seedSkkPeralatanLogistik`, `seedSbuPenunjangListrik`,
  `seedSktkTenagaListrik`, `seedSbuKompetensiMigasEbtTambang`,
  `seedDeveloperRealEstate`, `seedLayananRealEstate`, `seedLegalCases`,
  `seedLexCom`, and `seedLexSkripsi`
- `M_konstraClaw.seedKonstraClaw`, `seedAhspHspk`, `seedTenderSources`,
  `seedEventAccessCodes`, `seedKabKotaSources`, `seedTenderAiAgents`,
  `seedTenderaAgents`, `seedBrainProjectAgents`, `seedEducounselAgents`,
  `seedEducounselConcierge`, `seedIbTu`, `seedKonsultanPermenPU`,
  `seedKonsultanPermenPU2026`, `seedScopeSKK`, `seedSipilClaw`,
  `seedMepClaw`, `seedK3Claw`, `seedLingkunganClaw`,
  `seedManprojakClaw`, `seedArsitekturClaw`, `seedSurveiPemetaanClaw`,
  `seedGeoteknikClaw`, `seedJalanJembatanClaw`, `seedTataLingkunganClaw`,
  `seedElektrikalClaw`, `seedQSClaw`, `seedPengawasClaw`, `seedKontrakClaw`,
  `seedK3ManClaw`, `seedIBTUClaw`, `seedEtloAcademyClaw`,
  `seedEtloBizDevClaw`, `seedBimClaw`, `seedDesainClaw`, `seedSiteOpsClaw`,
  `seedKetenagalistrikanClaw`, `seedEnergiClaw`, `seedPertambanganClaw`,
  `seedEbtSolarClaw`, `seedSafiraClaw`, `seedGeologiClaw`,
  `seedOffshoreSafetyClaw`, `seedTransisiEnergiClaw`, `seedTutorTeknikClaw`,
  `seedRisetSkripsiClaw`, `seedNspkNavigatorClaw`, `seedKorporasiClaw`,
  `seedDigitalMarketingClaw`, `seedMarketIntelligenceClaw`,
  `seedAutopilotJualan`, `seedRisetAudiens`, `seedFunnelOtomatis`,
  `seedAgenKeputusan`, `seedCrmSalesClaw`, `seedBrandContentClaw`,
  `seedEcommerceClaw`, `seedRekrutmenClaw`, `seedLdKompetensiClaw`,
  `seedPenilaianKinerjaClaw`
- `M_pajakClaw.seedPajakClaw`, `M_hubunganIndustrialClaw.seedHubunganIndustrialClaw`,
  `M_esgClaw.seedEsgClaw`, `M_leanOpExClaw.seedLeanOpExClaw`,
  `M_supplyChainClaw.seedSupplyChainClaw`, `M_industri40Claw.seedIndustri40Claw`,
  `M_transmisiClaw.seedTransmisiClaw`,
  `M_cybersecurityClaw.seedCybersecurityClaw`, `M_haccpClaw.seedHaccpClaw`,
  `M_lkpmClaw.seedLkpmClaw`, `M_pubLkutClaw.seedPubLkutClaw`,
  `M_bgClaw.seedBgClaw`, `M_bsClaw.seedBsClaw`, `M_imClaw.seedImClaw`,
  `M_koClaw.seedKoClaw`, `M_kkClaw.seedKkClaw`, `M_pjbuClaw.seedPjbuClaw`,
  `M_keuanganClaw.seedKeuanganClaw`, `M_sbuClaw.seedSbuClaw`,
  `M_aiTutor.seedAiTutor`, `M_skemaClaw.seedSkemaClaw`,
  `M_simpkClaw.seedSimpkClaw`, `M_esimpanClaw.seedEsimpanClaw`,
  `M_ossClaw.seedOssClaw`, `seedKepdirjen281ClawKnowledge`,
  `M_terasLpjk1.seedTerasLpjk1`, `M_penulisCerdasPkb.seedPenulisCerdasPKB`,
  `M_desainProyekClaw.seedDesainProyekClaw`,
  `M_rencanaProyekClaw.seedRencanaProyekClaw`,
  `M_studiKelayakanClaw.seedStudiKelayakanClaw`,
  `M_persiapanProyekMulticlaw.seedPersiapanProyekMulticlaw`,
  `seedClawCatalog`, `seedStoreProducts`, `seedSbuSkkEbook`, and
  `seedSbuSkkFunnel`

The scheduler starts database cleanup/recovery and operational tasks: WA
broadcast checks, tender scraping/alerts, Ruang Kelola expiry reminders,
research-feed ingestion, owner-usage cleanup, daily WA briefings, weekly
database-backup email, and paid-order fulfillment recovery. Some write tables;
some may send externally configured messages. None are invoked in the isolated
test process.

The isolated HTTP server calls the same `registerRoutes()` function used by the
application, with an explicit test-mode guard around its registration-time
expiry, cache warm, and ladder/ebook reconciliation. It does not run
`server/index.ts`, so the entrypoint DDL, repairs, seed catalog, and scheduler
are excluded from this test process. The small test-only authentication
middleware accepts only the four fixed synthetic fixture IDs and is mounted
only in the isolated runner. The inventory above records the boot call sites;
individual seed modules' row-by-row effects were not run or measured in this
stage.

The production startup expiry behavior is unchanged by this work and remains
an owner decision. Do not deploy or restart production based on this report.
The full application bootstrap is not claimed to be safe to restart; only the
isolated route-registration process is covered by the HTTP tests.

## Explicit expiry operation

In development, the automatic expiry write no longer runs during route
registration. Administrators can use `POST /api/subscriptions/expire-check?dryRun=true`
to receive only expired subscription IDs and IDs of enabled agents that a
trial-expiry run would disable. This branch uses SELECT queries only. An
administrator must explicitly call the existing endpoint without `dryRun`
to apply the unchanged expiry rule.

Production startup behavior remains as it was. Whether production expiry
should also move to an explicit job requires a separate owner decision.

## HTTP coverage

The isolated process verifies anonymous, owner, other-user, and super-admin
requests against the production subscription and analytics routes. It also
checks that the admin account reports `admin_access`, not a purchased
Enterprise subscription, and that admin-only routes still recognize the
synthetic super-admin. A deliberately expired synthetic trial remains active
after server startup; dry-run returns its internal synthetic IDs without
changing subscription or agent rows; an explicit admin run changes only those
synthetic rows.

The runner cleans up its database cluster even when setup, startup, or tests
fail. It does not validate production OIDC discovery, live external provider
contracts, or the full `server/index.ts` bootstrap.
