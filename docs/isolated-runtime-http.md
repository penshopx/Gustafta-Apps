# Isolated Application Boot and HTTP Verification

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

The application entrypoint (`server/index.ts`) contains schema, data, seed, and
worker effects. Ordinary development/test startup now skips database-changing
work. Production keeps its existing startup behavior pending a separate owner
decision. Only the test-only preparation command described below can enable the
isolated mutation phase:

| Boot area | Current behavior |
| --- | --- |
| `server/index.ts` before `registerRoutes` | In production and the explicit isolated preparation phase, creates/alters supporting tables and indexes and performs compatibility cleanup/normalization, including duplicate cleanup and stored-row updates. Ordinary development/test startup skips these writes. |
| `server/routes.ts` route registration | Production retains startup expiry; development/test does not expire subscriptions automatically. The explicit admin endpoint supports a read-only `dryRun` and a separate write call. Contractor ladder/ebook reconciliation runs only in production or isolated preparation. Isolated test mode also skips Store cache warming. |
| `server/index.ts` after route registration | In production and isolated preparation, runs orphan-agent/toolbox cleanup, user/agent flags and role repairs, slug generation, prompt/model/config reconciliations, and the listed seeds. Ordinary development/test startup skips this phase. |
| Worker and scheduler startup | Production retains workers/schedulers. Development workers require `GUSTAFTA_START_BACKGROUND_WORKERS=1`; test always disables them. The isolated preparation phase does not start them. These jobs can update queues/state, scrape external sources, or send notifications. |
| Cache and local files | Normal development Vite may write its optimizer cache under `node_modules/.vite-app`; isolated full boot directs Vite to the temporary cluster directory. Route registration may warm an in-memory Store cache outside isolated tests. Seed routines read configured PDF paths and write seed records to PostgreSQL; they do not download or fabricate source files. |
| Provider and network calls | Normal auth setup may contact Replit OIDC; workers and request handlers may contact Scalev, WhatsApp, email, AI, tender, or news providers. Isolated full boot skips OIDC setup, passes no provider secrets, disables workers, and installs a network guard that rejects non-loopback fetch/HTTP/HTTPS/socket calls. |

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

The route-only Stage 1B test and the full Stage 1C test use the same production
`registerRoutes()` function. The full-boot test also runs `server/index.ts` in a
separate preparation mode that applies DDL, repairs, and reference seeds before
any HTTP listener starts. The later first and second serving boots run with all
startup mutations disabled. Test-only authentication accepts only the four
fixed synthetic fixture IDs. The inventory above records the boot call sites;
the snapshot comparison measures database state, while missing-file and
catalog warnings are reported separately.

The production startup expiry behavior is unchanged by this work and remains
an owner decision. Do not deploy or restart Preview/production based on this
report. A passing isolated full-boot test proves repeatability only on the
fresh local PostgreSQL cluster created by that test.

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

## Stage 1C full-boot result

Run with `npm run test:isolated-full-boot`. The script creates a new PostgreSQL
cluster under `/tmp`, uses `env -i` for PostgreSQL, setup, preparation, server,
and HTTP-test processes, and supplies only the loopback database URL. It proves
the marker guard rejects an unmarked database, explicitly creates the schema
and synthetic fixtures, then runs `server/index.ts` in a no-listener preparation
mode. That separate step applies app DDL, repairs, and reference seeds before
either serving boot. Both actual serving boots run with all startup mutations
disabled and bind to `127.0.0.1`.

Snapshot hashes include row counts for all public base tables (excluding the
isolation marker), plus the fixed synthetic subscription and agent states:

| Phase | Tables | Relevant row counts | Hash |
| --- | ---: | --- | --- |
| Before app DDL/seeds | 121 | users 4; agents 3; subscriptions 3; analytics 1; store products 0; knowledge bases/chunks 0 | `9f9bf165bfc0f19d64f9a5b871641ef2b604e67a1cd3d2bbd4c6811185bdc0ae` |
| After explicit preparation | 135 | users 4; agents 2,064; subscriptions 3; analytics 1; store products 10; product registry 22; entitlements 0; private files 0; knowledge bases 122; chunks 24; tutor sources 0; orders 0 | `0f3f0cad4d0dff226d21555561695dbabe0c407131e768374882e11f3a92525b` |
| After first serving boot | 135 | same relevant counts as preparation | same post-preparation hash |
| After second serving boot | 135 | same relevant counts as preparation | same post-preparation hash |

All three synthetic subscriptions remained `active`; all three synthetic agents
remained enabled through preparation and both serving boots. The snapshot after
preparation exactly matched the first serving boot, and the first and second
serving boot snapshots also matched. This is evidence that the two actual
`server/index.ts` starts did not add seeds, run repairs, expire subscriptions,
or change agent state.

Each serving boot passed health and public page checks, anonymous
`/api/auth/user` and admin requests returned 401, and the subscription/analytics
matrix passed for anonymous (401), owner (200), another user (403), and
super-admin (200). The isolated server process also rejected a test-only
non-loopback fetch probe. The expiry test ran separately: dry-run was
read-only, and the explicit apply changed only the synthetic expired-trial
subscription and its agent.

The preparation phase completed without provider credentials. Seed paths
reference four missing PDF sources: the 265-page SBU–SKK ebook, its 30-page
toolkit supplement, the 20-page mini ebook, and the 186-page Kepdirjen 281/2026
source. The book and funnel seeds reported missing assets; no replacement PDFs
were created, and the snapshot has zero private digital-product files. The
Kepdirjen knowledge seed was not complete in the fresh fixture. Provider-backed
embedding seeds also reported missing OpenAI credentials; no credentials were
passed and no external calls were allowed. The chatbot-module seed reported
one unresolved agent and 71 unresolved modules in the fresh catalog. These
content/catalog gaps did not prevent HTTP startup, but they do mean the
knowledge and ebook catalogs are not fully seeded or verified by this run.

The harness stopped both servers, dropped the marked schema, stopped the
temporary PostgreSQL cluster, and deleted its `/tmp` directory. A post-run
check found zero matching temporary directories, isolated server processes,
or isolated PostgreSQL processes. The workspace database and Preview workflow
were not accessed or restarted. Production startup behavior was not changed;
the production database target and production expiry policy remain owner
decisions.

Verification completed: `npm run check` passed; `npm run build` passed with a
nonfatal large-chunk warning and explicit warnings for the four missing PDFs;
the boot-policy tests passed 3/3; the route-only HTTP suite passed 6/6; and the
full-boot suite passed 8 HTTP tests on each serving boot plus the separate
expiry test. The full project test glob, production OIDC, live providers,
Preview restart, and deployment were not run.

Both runners clean up their database cluster even when setup, startup, or tests
fail. The full-boot runner does not validate production OIDC discovery, live
external provider contracts, or the workspace application's database target.
