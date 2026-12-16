# Tahap 1G — Rekonsiliasi Skema Offline

**Tanggal:** 17 Desember 2026  
**Status:** Rekonsiliasi repository selesai. Tidak ada koneksi database. SQL baseline tidak dibuat karena definisi live yang diperlukan belum tersimpan.

## Batas pemeriksaan

Pemeriksaan ini hanya membaca laporan 1F.5 dan file repository: `shared/schema.ts`, seluruh migrasi serta journal, konfigurasi Drizzle, DDL startup, dan pemakaian tabel di kode. Tidak membaca `DATABASE_URL`, membuka database, menjalankan aplikasi atau tes/build aplikasi, mengubah konfigurasi/migrasi, me-restart, atau deploy.

## Hipotesis jumlah tabel

Hipotesis **sesuai dengan hitungan dan sumber DDL lokal**:

1. Snapshot 1C mencatat 121 tabel sebelum persiapan dan 135 sesudah persiapan. Snapshot menyimpan jumlah, row-count sintetis, dan hash—bukan daftar nama tabel.
2. Repository saat ini mendeklarasikan 121 tabel pada `shared/schema.ts` dan model yang diimpornya.
3. Kode DDL startup memiliki tepat 14 tabel tambahan yang tidak ada di deklarasi tersebut:
   - Dua pada `server/index.ts`: `document_analyses`, `blueprint_submissions`.
   - Tujuh pada registrasi route Ruang Simpan: `ruang_simpan_access_grants`, `ruang_simpan_access_log`, `ruang_simpan_access_requests`, `ruang_simpan_app_selections`, `ruang_simpan_chunks`, `ruang_simpan_files`, `ruang_simpan_folders`.
   - Lima pada registrasi API aplikasi Ruang Simpan: `ruang_simpan_app_connections`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_profile_changes`, `ruang_simpan_upload_cleanup`.
4. `server/index.ts` memanggil `registerRoutes`; registrasi tersebut menunggu DDL `registerRuangSimpanRoutes` dan `registerRuangSimpanAppApi`. Dengan demikian 14 tabel itu masuk akal sebagai tambahan pada persiapan 1C: **121 + 14 = 135**.
5. Laporan 1F.5 menemukan 15 nama tabel live di luar `shared/schema.ts`. Empat belas di antaranya persis daftar DDL aplikasi di atas; nama ke-15 adalah `public.__drizzle_migrations`. Jadi **135 + satu tabel ledger = 136**.

Kecocokan sumber dan aritmetika ini sangat kuat. Namun, snapshot historis 1C tidak menyimpan nama objek, sehingga kesamaan himpunan 135 tabel tidak dapat diverifikasi langsung dari snapshot 1C; identitas tabel disusun ulang dari DDL repository dan dibandingkan dengan nama yang tersimpan di laporan 1F.5.

Ini juga memperjelas batas inventaris pada laporan 1F.5: daftar 23 targetnya berasal dari blok SQL langsung sebelum route. DDL yang berjalan saat route Ruang Simpan didaftarkan belum dihitung di sana. Tahap 1G memasukkan 12 target route tersebut ke rekonsiliasi.

### Catatan penting untuk kebijakan boot

Jangan menyimpulkan bahwa seluruh DDL ini hanya berjalan pada persiapan disposable. Dua tabel `document_analyses` dan `blueprint_submissions` berada di blok `server/index.ts` yang digate oleh `shouldApplyStartupMutations()`. Sebaliknya, `registerRoutes()` selalu menunggu `registerRuangSimpanRoutes()` dan `registerRuangSimpanAppApi()`, yang menjalankan 12 DDL Ruang Simpan saat registrasi route; tidak terlihat guard environment pada pemanggilan itu. `registerRuangProyekRoutes()` juga meluncurkan `ensureRuangProyekTable()` tanpa menunggunya, yang membuat/mengubah tabel dan indeks. `registerRuangSimpanRoutes()` memanggil `startUploadCleanup()`, yang menjalankan sweep langsung dan menjadwalkan sweep berikutnya.

Ini bertentangan dengan catatan `replit.md` bahwa development biasa melewati seluruh DDL startup/worker. Kode saat ini menunjukkan sebagian DDL dan sweep tetap dapat berjalan saat server mendaftarkan route. Karena Preview diketahui berbagi database produksi, **jangan restart Preview** sebelum owner menyetujui kebijakan boot dan efek DDL/worker ini. Tahap 1G tidak menjalankan kode tersebut dan tidak mengubahnya.

## Tabel live di luar `shared/schema.ts`

Semua nama di bawah berasal dari metadata 1F.5 dan berada pada schema `public`. Keberadaan/kolom telah dilaporkan; definisi live lengkap tidak tersimpan dalam laporan.

| Tabel | Bukti sumber lokal dan pemakaian saat ini | Kelengkapan sumber repository | Rekomendasi |
|---|---|---|---|
| `blueprint_submissions` | DDL startup `server/index.ts`; dibaca/ditulis route blueprint di `server/routes.ts`. | `CREATE TABLE` dan kolom tersedia; metadata live rinci tidak tersimpan. | Masukkan ke baseline setelah definisi live dicocokkan. |
| `document_analyses` | DDL startup `server/index.ts`; dipakai route analisis dokumen di `server/routes.ts`. | DDL, `source_file_id`, dan indeks unik parsial tersedia di kode. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_access_grants` | DDL registrasi dan query akses di `server/ruang-simpan-routes.ts`. | DDL tabel dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_access_log` | DDL registrasi dan pencatatan akses di `server/ruang-simpan-routes.ts` serta API aplikasi. | DDL tabel dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_access_requests` | DDL registrasi dan alur permintaan akses di `server/ruang-simpan-routes.ts`. | DDL tabel, check, dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_app_connections` | DDL boot di `server/ruang-simpan-app-api.ts`; migrasi `0028` dan `0034`; dipakai API koneksi. | DDL, revisi, check, serta indeks ada di startup/migrasi. | Masukkan setelah definisi live dan urutan migrasi dicocokkan. |
| `ruang_simpan_app_selections` | DDL boot dan pemakaian seleksi file/folder di `server/ruang-simpan-app-api.ts`. | DDL, check, dan dua indeks unik parsial tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_chunks` | DDL boot dan query dokumen di `server/ruang-simpan-routes.ts`. | DDL tabel dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_company_profiles` | DDL boot di `server/ruang-simpan-app-api.ts`; migrasi `0028`; dipakai API profil. | DDL tabel serta constraint tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_connection_changes` | DDL boot pada `server/lib/rs-connection-audit.ts`; migrasi `0035`; dipakai riwayat koneksi. | DDL, FK, check, dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_files` | DDL boot, unggah, dan pengelolaan berkas di `server/ruang-simpan-routes.ts`; dipakai API aplikasi. | DDL berisi constraint dan beberapa indeks; migrasi/DDL tambahannya perlu disatukan. | Masukkan setelah seluruh ALTER dan indeks live dicocokkan. |
| `ruang_simpan_folders` | DDL boot dan pengelolaan folder di `server/ruang-simpan-routes.ts`. | DDL tabel dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_profile_changes` | DDL boot di `server/ruang-simpan-app-api.ts`; migrasi `0028`; dipakai riwayat perubahan profil. | DDL, FK, dan indeks tersedia. | Masukkan setelah definisi live dicocokkan. |
| `ruang_simpan_upload_cleanup` | DDL boot di `server/lib/ruang-simpan-upload-cleanup.ts`; migrasi `0033`; worker cleanup menggunakannya. | DDL tabel dan indeks tersedia; tabel ini juga memulai worker saat route didaftarkan. | Masukkan setelah definisi live dicocokkan; baseline jangan menjalankan worker. |
| `__drizzle_migrations` | Metadata 1F.5 menemukan tabel `public` dengan kolom `id`, `hash`, `created_at`; `scripts/data-copy/core.ts` mengenali nama tersebut sebagai metadata. | Bentuk kolom yang dilaporkan cocok dengan bentuk ledger Drizzle yang dikenal, tetapi schema aktif tidak cocok dengan default konfigurasi. | **Kecualikan dari baseline aplikasi.** Jangan salin baris/riwayat ledger. Gunakan ledger baru untuk development setelah baseline disetujui. |

Tabel-tabel Ruang Simpan bukan sekadar nama live tanpa pemilik: semuanya dipakai kode aktif, dan definisi DDL lokal tersedia. Lima yang tidak ada di schema kode juga memiliki migrasi SQL: `ruang_simpan_app_connections`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_profile_changes`, serta `ruang_simpan_upload_cleanup`. Tujuh tabel Ruang Simpan lainnya dibuat melalui DDL registrasi route, bukan file migrasi. Jangan mengecualikan tabel aplikasi hanya karena tidak ada di `shared/schema.ts`.

## Tabel/kolom lain dan klasifikasi repository

### Tiga kolom tambahan pada laporan 1F.5

Kolom tambahan yang benar menurut laporan 1F.5 adalah:

| Kolom live | Sumber lokal | Pemakaian/status |
|---|---|---|
| `legacy_memory_reviews.evidence_format_version` | `server/lib/legacy-memory-recovery.ts`, ditambahkan oleh `ensureLegacyMemoryRecoverySchema()` saat persiapan startup. | Dipakai alur pemulihan memori; tipe, default, dan check tersedia di DDL lokal. |
| `legacy_memory_reviews.reason_code` | Fungsi yang sama; ditambahkan bersama check. | Dipakai sebagai alasan keputusan pemulihan; tipe dan check tersedia di DDL lokal. |
| `ruang_proyek_projects.revision` | `server/ruang-proyek-routes.ts`, ditambahkan oleh `ensureRuangProyekTable()`. | Dipakai pemetaan baris dan kontrol revisi; DDL menyatakan `bigint NOT NULL DEFAULT 1`. |

Hipotesis `user_memories.user_id`, `knowledge_bases.visibility`, dan `knowledge_bases.owner_user_id` **terbantahkan** sebagai tiga perbedaan tersebut: ketiganya sudah dideklarasikan di `shared/schema.ts`. Startup juga memiliki penambahan `user_memories.user_id`, tetapi kolom itu bukan tambahan yang hanya ada di live.

Nama serta sumber definisi tiga kolom yang berbeda sudah diketahui, tetapi nilai tipe/nullability/default/check live tidak disimpan pada laporan 1F.5. Jadi kecocokan DDL lokal dengan definisi live belum dibuktikan.

### Objek hanya-kode, hanya-migrasi, dan hanya-DDL startup

- **Hanya deklarasi schema, tanpa `CREATE TABLE` bernama sama pada SQL migrasi:** 77 tabel. Semua 121 nama tabel schema kode tetap ditemukan pada metadata live. Daftar 77: `affiliates`, `agent_messages`, `agentic_deliverables`, `agents`, `analytics`, `big_ideas`, `bj_activities`, `bj_certificates`, `bj_clients`, `bj_followups`, `bj_tenders`, `bujk_data`, `certification_audit_log`, `chatbot_templates`, `client_subscriptions`, `company_profiles`, `conversations`, `cores`, `custom_domains`, `digital_certificates`, `digital_product_files`, `email_verifications`, `gaia_export_history`, `integrations`, `knowledge_bases`, `knowledge_chunks`, `knowledge_taxonomy`, `knowledge_taxonomy_slug_repairs`, `leads`, `lms_certificates`, `lms_courses`, `lms_enrollments`, `lms_lesson_progress`, `lms_lessons`, `material_prices`, `mini_app_results`, `mini_apps`, `mlm_commission_rates`, `mlm_commissions`, `notifications`, `organization_drafts`, `package_products`, `package_registry`, `package_version_snapshots`, `pending_premium_deliveries`, `product_registry`, `project_brain_instances`, `project_brain_templates`, `ruang_proyek_projects`, `scalev_mappings`, `scoring_results`, `sector_registry`, `series`, `sessions`, `solution_registry`, `store_orders`, `store_products`, `subscriptions_new`, `system_config`, `tender_alert_profiles`, `tender_document_catalog`, `tender_sessions`, `tender_sources`, `tenders`, `tier_registry`, `toolboxes`, `trial_requests`, `user_memories`, `user_onboarding`, `user_profiles`, `users`, `voice_messages`, `voucher_redemptions`, `vouchers`, `wa_broadcast_runs`, `wa_broadcasts`, `wa_contacts`. Ini bukan bukti tabel tidak memiliki DDL: sebagian dibuat oleh startup atau pernah dibuat melalui jalur schema push.
- **Hanya migrasi relatif terhadap `shared/schema.ts`:** lima tabel Ruang Simpan yang disebut di atas. Semuanya juga memiliki DDL boot dan tampak live; tidak ada dari 49 target `CREATE TABLE` migrasi yang terinventarisasi yang absen dari live.
- **Hanya DDL startup, tanpa deklarasi schema atau `CREATE TABLE` migrasi:** sembilan tabel: `blueprint_submissions`, `document_analyses`, `ruang_simpan_access_grants`, `ruang_simpan_access_log`, `ruang_simpan_access_requests`, `ruang_simpan_app_selections`, `ruang_simpan_chunks`, `ruang_simpan_files`, dan `ruang_simpan_folders`. Lima tabel migrasi pada kategori sebelumnya bukan bagian dari sembilan ini; masing-masing juga memiliki DDL boot.
- **Ledger live di luar jalur DDL aplikasi:** `public.__drizzle_migrations`; statusnya dibahas terpisah di bawah.
- **Tabel hanya-kode yang tidak ada di live:** tidak ada berdasarkan nama tabel pada laporan 1F.5.

## Rekonsiliasi objek selain tabel

Metadata 1F.5 membuktikan jumlah berikut, tetapi laporan akhirnya tidak menyimpan daftar rinci per objek:

| Objek | Bukti live 1F.5 | Yang dapat dilengkapi dari repository | Yang tetap belum diketahui untuk baseline |
|---|---|---|---|
| Ekstensi | 5; query mengambil nama, versi, schema. | Tidak ditemukan deklarasi ekstensi aplikasi eksplisit pada schema/migrasi/server yang diperiksa. | Nama, versi, dan schema ekstensi live tidak disalin ke laporan; jangan menebak ekstensi yang harus dibuat. |
| Enum | 0. | Tidak ditemukan `pgEnum`/`CREATE TYPE` aplikasi pada sumber yang diperiksa. | Tidak ada definisi enum live yang perlu disalin menurut hasil 1F.5. |
| Sequence | 115. | `serial`/`bigserial` dan identity builder tercantum di schema/DDL lokal. | Nama, parameter per sequence, serta relasi kepemilikan ke kolom tidak tersedia di laporan. |
| Constraint | 212. | PK/FK/unique/check ada pada schema, migrasi, dan DDL startup. | Nama/kolom/validasi per constraint tidak dipertahankan; ekspresi CHECK serta aksi FK perlu dicocokkan. |
| Indeks | 261; 19 parsial. | Indeks schema/migrasi/startup tersedia di kode. | Nama/keys/order/include/opclass/expressions dan predicate 19 indeks parsial tidak disimpan. |
| View/fungsi/trigger | 0 pada schema yang diperiksa. | Tidak ada objek aplikasi yang perlu direkonstruksi dari hasil ini. | Tidak ada definisi yang diperlukan jika kondisi live belum berubah. |
| RLS/policy | 0 tabel dengan RLS atau policy pada schema yang diperiksa. | Tidak ada definisi policy aplikasi yang perlu ditambahkan menurut hasil ini. | Tidak ada ekspresi policy yang diperlukan jika kondisi live belum berubah. |
| Kolom | 1.635; laporan menyimpan nama tiga kolom live tambahan dan hitungan. | Schema/DDL lokal menyediakan nama serta banyak tipe/default/constraint sumber. | Nilai per kolom live—tipe lengkap, nullability, default/generated expression, identity—tidak tersimpan dalam laporan. |

Query runner 1F.5 memang hanya mengambil boolean `has_default`, bukan teks default; flag parsial tanpa predicate; constraint tanpa ekspresi CHECK; dan metadata view/fungsi/trigger/policy tanpa definisi atau badan. Hasil rinci per objek yang sempat dikumpulkan tidak dipertahankan di dokumen. Karena itu angka total tidak cukup untuk membuktikan semua definisi baseline.

## Ledger migrasi dan development kosong

`drizzle.config.ts` menetapkan PostgreSQL dan `migrations` sebagai direktori, tetapi tidak mengubah schema/table ledger. Bukti kontrak lokal Drizzle Kit menunjukkan default `drizzle.__drizzle_migrations`. Kandidat default tidak ditemukan pada metadata 1F.5. `public.__drizzle_migrations` memiliki bentuk kolom yang dilaporkan sebagai `id integer`, `hash text`, `created_at bigint`; bentuk ini cocok dengan pola ledger Drizzle, tetapi lokasinya berbeda dari default aktif.

Tidak ada baris/hash/timestamp ledger yang dibaca. Karena itu 1F.5 tidak membuktikan bahwa tabel `public` tersebut ledger aktif, atau migrasi mana yang telah diterapkan. Database development kosong **dapat** memiliki ledger baru yang independen di schema default `drizzle`, tanpa menyalin ledger/riwayat produksi. Namun, baseline belum aman dijalankan: journal hanya berisi 17 dari 37 file migrasi, 20 file tidak tercatat, dan 77 tabel schema tidak mempunyai `CREATE TABLE` dalam file migrasi. Memulai rantai migrasi saat ini tanpa strategi baseline dapat meninggalkan celah atau mengulang DDL.

Risiko produksi: bila konfigurasi default membuat ledger baru pada schema `drizzle` sementara deployment selama ini memakai `public.__drizzle_migrations`, migrator dapat menganggap riwayat kosong dan mencoba menjalankan ulang migrasi. Ketidakpastian 20 file tanpa journal memperbesar risiko. Jangan menjalankan `drizzle-kit migrate`/`push` pada target produksi sebelum owner menyetujui pemeriksaan ledger dan rencana migrasi tersendiri.

## Keputusan baseline

**Tidak ada SQL baseline yang dibuat dan tidak ada validasi PostgreSQL lokal**, karena prasyarat “tidak ada objek relevan yang belum diketahui dan definisi lengkap” belum terpenuhi. Kesenjangan yang menghalangi:

1. Nama/versi/schema lima ekstensi dan identitas 115 sequence tidak ada dalam laporan rinci.
2. 212 definisi constraint, termasuk ekspresi CHECK dan aksi referensial, tidak dapat dibandingkan.
3. 261 definisi indeks—termasuk keys dan predicate 19 indeks parsial—tidak tersedia.
4. Metadata live rinci per kolom tidak dipertahankan, termasuk tipe/nullability/default/identity untuk 1.635 kolom dan tiga kolom tambahan.
5. Otoritas `public.__drizzle_migrations` belum terbukti; baris ledger dilarang dibaca pada tahap ini.
6. Snapshot 1C hanya menyimpan jumlah/hash, bukan nama tabel persiapan, sehingga identitas historis 135 tabel direkonstruksi dari kode, bukan dicocokkan dengan snapshot bernama.
7. Journal memuat 17 dari 37 file SQL; 20 tanpa entri adalah `0002_legal_chat_tables`, `0003_legal_chat_session_type`, `0014_toolbox_slug`, `0015_slug_identity`, `0016_sales_ladder`, `0017_sbu_skk_funnel`, `0021_sbu_skk_level1_diagnostics`, `0022_api_order_fulfillment`, `0023_bedah_dokumen_monthly_usage`, `0024_cashflow_agent_subscription_idempotency`, `0025_preserve_lms_certificates`, `0027_user_memory_ownership`, `0028_ruang_simpan_app_connections`, `0029_private_knowledge_context`, `0030_taxonomy_audit_log`, `0031_taxonomy_slug_unique`, `0032_kb_publication_history`, `0033_ruang_simpan_upload_cleanup`, `0034_ruang_simpan_connection_revision`, dan `0035_ruang_simpan_connection_audit`.

## Usulan persetujuan terpisah untuk definisi live

Jika owner ingin melanjutkan, persetujuan berikutnya dapat dibatasi pada **satu transaksi `READ ONLY`**, satu koneksi, tanpa pool/retry, schema aplikasi `public` saja, lalu `ROLLBACK` dan penutupan koneksi terkonfirmasi. Query katalog saja—tanpa baris aplikasi, jumlah/estimasi data, secret, isi ledger, schema terkelola Supabase, atau koneksi sekarang.

Data minimum untuk membandingkan baseline: tipe/nullability/identity/generated/default per kolom; definisi lengkap constraint dan aksi FK; definisi indeks termasuk predicate; parameter dan ownership sequence; nama/versi/schema extension. Tidak perlu mengambil badan view/fungsi/trigger atau ekspresi policy selama hasil 1F.5 yang bernilai nol masih dapat dipercaya. Untuk migration ledger, cukup cek katalog dan kolom `public.__drizzle_migrations` serta kandidat `drizzle.__drizzle_migrations`; **jangan** membaca baris ledger. Default/check/predicate adalah ekspresi SQL/literal dan harus tercakup eksplisit dalam persetujuan baru bila owner mengizinkan pembacaannya.

Setelah laporan ini, proses berhenti. Tidak ada baseline, koneksi live, perubahan aplikasi/database, tes/build aplikasi, restart, atau deploy.
