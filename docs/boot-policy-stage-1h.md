# Laporan kebijakan boot Tahap 1H

## Ringkasan

Tahap 1H menutup jalur DDL dan worker yang sebelumnya berjalan saat route
didaftarkan, walaupun development biasa seharusnya tidak memutasi database.
Boot test sekarang mencatat panggilan SQL/timer selama fase boot dan menolak
DDL, DML, query sweep upload, serta interval worker aplikasi sebelum server
siap melayani permintaan.

Kebijakan produksi tidak diubah. Helper yang sudah ada tetap mengizinkan
mutasi startup dan worker di `NODE_ENV=production`; keputusan owner tentang
perilaku produksi tetap terbuka. Preview tidak di-restart dan tidak ada deploy.

## Inventaris efek boot

| Area dan sumber | Sebelum Tahap 1H | Sesudah Tahap 1H dan kondisi |
| --- | --- | --- |
| `server/index.ts` — DDL, perbaikan kompatibilitas, normalisasi, seed sebelum dan sesudah route | Sudah dibatasi `shouldApplyStartupMutations()`. Perilaku produksi tetap aktif; development/test biasa mati; full-boot preparation test harus mengatur `ISOLATED_FULL_BOOT_PREPARE=1` dan `ISOLATED_FULL_BOOT_APPLY=1`. | Tetap sama. Tidak ada perubahan aturan produksi. Semua perbaikan dan seed startup di file ini tetap berada di gerbang yang sama. |
| `server/ruang-simpan-routes.ts` — tabel, indeks, kolom governance, dan tabel cleanup | DDL berjalan langsung setiap `registerRuangSimpanRoutes()`, termasuk pada development biasa. Fungsi itu juga memulai cleanup sweep. | Semua DDL route registration kini hanya berjalan bila `shouldApplyStartupMutations()` aktif. Cleanup terpisah dan hanya dimulai bila `shouldStartBackgroundWorkers()` aktif. |
| `server/ruang-simpan-app-api.ts` — profil perusahaan, koneksi aplikasi, pilihan file, audit, dan indeks | DDL dan perubahan constraint berjalan langsung saat route didaftarkan. | DDL hanya berjalan melalui `shouldApplyStartupMutations()`. Endpoint tetap didaftarkan tanpa menjalankan DDL. |
| `server/ruang-proyek-routes.ts` — tabel dan indeks proyek, termasuk kolom revisi | `ensureRuangProyekTable()` dimulai tanpa menunggu dan tanpa memeriksa environment. | Pemanggilan DDL hanya dilakukan bila `shouldApplyStartupMutations()` aktif. Penanganan error lama tetap dipertahankan; DDL masih fire-and-forget dan mencatat error ke log. |
| `server/lib/ruang-simpan-upload-cleanup.ts` — cleanup upload | `startUploadCleanup()` selalu membuat interval 60 detik dan langsung menjalankan sweep. | Fungsi kini menolak start jika `shouldStartBackgroundWorkers()` false. Route registration memanggilnya hanya dalam kondisi worker aktif. Pengujian membuktikan opt-in development mendaftarkan interval dan menjalankan sweep. |
| `server/lib/rate-limiter.ts` — pembersihan rate-limit bersama | Import modul membuat interval dua menit yang dapat menghapus baris kedaluwarsa dari PostgreSQL. | Pembersih dipindah ke `startRateLimitCleanupWorker()`, dipanggil bersama worker lain di `server/index.ts`. Tidak ada DML timer saat import. |
| `server/index.ts` — scheduler, outbox, riset, dan pemulihan pesanan | Sudah berada di balik `shouldStartBackgroundWorkers()`. | Tetap sama. Production tetap aktif; development hanya dengan `GUSTAFTA_START_BACKGROUND_WORKERS=1`; isolated full-boot test selalu menonaktifkannya. Pekerjaan ini dapat menulis database atau menghubungi penyedia. |
| `server/routes.ts` — expiry langganan saat startup | Hanya berjalan di production, bukan development/test. Endpoint admin expiry tetap merupakan tindakan eksplisit. | Tidak berubah. Tes lokal memverifikasi boot tidak mengubah langganan; dry-run tidak menulis dan pemanggilan admin eksplisit hanya mengubah data sintetis. |
| `server/routes.ts` — seed kontraktor dan rekonsiliasi ebook | Sudah dibatasi `shouldApplyStartupMutations()`. | Tidak berubah; development/test biasa tidak menjalankannya. |
| `server/routes.ts` — pemanasan cache katalog Store | Route registration menjalankan pemanasan di luar isolated HTTP test. Ini membaca katalog dan menulis cache dalam memori; bukan DDL/DML PostgreSQL. | Tidak berubah. Isolated test tetap melewatinya. Development biasa dapat melakukan pembacaan database dan mengisi cache dalam memori. |
| `server/routes.ts` dan `server/routes-legal.ts` — pembersihan penghitung tamu | Membuat interval per jam saat modul dimuat untuk menghapus penghitung lama dari memori. | Interval dihapus; entri lama dibersihkan saat penghitung dipakai, paling banyak sekali per jam. Tidak ada timer boot untuk pembersihan tersebut. |
| `server/replit_integrations/auth/emailAuth.ts`, `server/ruang-kelola-routes.ts`, `server/ruang-simpan-routes.ts`, `server/ruang-simpan-app-api.ts`, `server/cashflow-checkout.ts` — `express-rate-limit` | Membuat timer internal `MemoryStore` saat limiter dibuat. | Tetap menjadi pembersihan penghitung lokal dalam memori, bukan worker aplikasi atau operasi database. Instrumentasi memisahkan timer internal ini dari interval worker. |
| `server/routes.ts` — timer SSE dan deduplikasi webhook | Dibuat oleh permintaan atau stream, bukan saat boot. | Tetap merupakan efek per-permintaan; tidak dimulai oleh pendaftaran route. |
| `server/db.ts` — koneksi database | Membuat objek pool dari environment saat modul diimpor; query terjadi saat fungsi database dipanggil. | Tidak berubah. Runner Tahap 1H hanya menyuntikkan URL cluster disposable lokal lewat environment child process yang bersih. |
| `setupAuth()` di `server/index.ts` — OIDC | Boot development normal dapat melakukan setup autentikasi Replit dan berpotensi mengakses layanan OIDC. | Tidak diubah. Isolated full-boot test melewati setup autentikasi dan memasang guard yang menolak egress nonlokal. |

### Efek startup lainnya

- `server/index.ts` membaca keberadaan konfigurasi provider untuk status/log,
  tanpa mencetak nilai secret. Pemeriksaan itu tidak memanggil provider.
- Worker di `server/index.ts`, `server/lib/digital-delivery-outbox.ts`,
  `server/lib/market-research-requests.ts`, dan `server/lib/scheduler-leader.ts`
  hanya dimulai melalui gerbang worker. Saat aktif, beberapa tugas dapat
  menghubungi Fonnte, Brevo, Scalev, AI, berita, atau layanan backup.
- Panggilan provider yang berasal dari handler route terjadi setelah permintaan,
  bukan karena route didaftarkan. Penjagaan autentikasi dan perilaku fitur itu
  tidak diubah pada Tahap 1H.

## Asal tiga kolom live-only

- `legacy_memory_reviews.evidence_format_version` dan
  `legacy_memory_reviews.reason_code` dibuat oleh
  `ensureLegacyMemoryRecoverySchema()` di `server/lib/legacy-memory-recovery.ts`,
  yang dipanggil oleh jalur startup `server/index.ts` di bawah
  `shouldApplyStartupMutations()`.
- `ruang_proyek_projects.revision` dibuat oleh
  `ensureRuangProyekTable()` di `server/ruang-proyek-routes.ts`. Pemanggilan
  route-registration-nya kini mengikuti `shouldApplyStartupMutations()`.

## Kebijakan per environment

| Environment | DDL/perbaikan/seed startup | Worker dan scheduler | Keterangan |
| --- | --- | --- | --- |
| Development biasa | Nonaktif secara default melalui `shouldApplyStartupMutations()`. | Nonaktif secara default. Opt-in yang ada adalah `GUSTAFTA_START_BACKGROUND_WORKERS=1`. | Route tetap tersedia; bila tabel belum disiapkan, fitur yang memerlukan tabel itu dapat gagal sampai schema disiapkan secara terpisah. |
| Test biasa | Nonaktif. | Nonaktif. | Tidak ada database yang dipilih dari secret aplikasi. |
| Isolated full-boot preparation | Aktif hanya dengan `ISOLATED_FULL_BOOT_TEST=1`, `ISOLATED_FULL_BOOT_PREPARE=1`, dan `ISOLATED_FULL_BOOT_APPLY=1`. | Tetap nonaktif, termasuk saat persiapan schema. | Hanya cluster PostgreSQL disposable lokal dengan marker yang diterima. |
| Isolated full-boot serving test | Nonaktif setelah persiapan eksplisit. | Nonaktif. | Proses bind ke loopback; instrumentation memantau fase boot. |
| Production | Tetap aktif menurut kebijakan lama. | Tetap aktif menurut kebijakan lama. | Ini bukan keputusan baru Tahap 1H; owner masih perlu menentukan kebijakan produksi. |

## Pembuktian lokal

Semua perintah dijalankan dengan environment child process yang dibersihkan.
`scripts/test-isolated-full-boot.sh` membuat cluster PostgreSQL lokal baru,
menolak database tanpa marker disposable, mengisi hanya fixture sintetis, lalu
menghapus cluster dan direktori sementaranya saat selesai.

1. Persiapan eksplisit menghasilkan 135 tabel dari baseline lokal 121 tabel.
   DDL dan seed dapat berjalan hanya pada tahap persiapan disposable.
2. Sebelum server siap, instrumentasi memantau `pg.Client.query` dan interval
   yang berasal dari kode aplikasi. Kedua serving boot mencatat **nol DDL,
   DML, query sweep upload, atau interval worker aplikasi**. Jika salah satunya
   dicoba, harness menggagalkan query atau boot.
3. Snapshot setelah persiapan, boot pertama, dan boot kedua identik. Tes HTTP
   berjalan pada kedua boot; tes anonim/pemilik/pengguna lain/admin lulus.
4. Uji expiry eksplisit memakai fixture sintetis: startup tidak meng-expire
   langganan, dry-run tidak menulis, dan tindakan admin eksplisit berhasil.
5. Uji cleanup memakai satu file dan satu intent sintetis. Sweep menghapus
   intent yang diuji, mempertahankan file yang masih direferensikan, dan tidak
   memanggil penghapusan Object Storage. Tes worker membuktikan start default
   ditolak dan opt-in development menjalankan sweep uji.
6. Guard jaringan pada proses server menolak fetch, HTTP, HTTPS, dan socket ke
   host nonlokal. Probe HTTP membuktikan penolakan tersebut.
7. `npm run check` lulus. Tes `isolated-boot-policy` dan `agent-authz-guard`
   lulus: 56/56.
8. `npm run test:isolated-full-boot` lulus; cluster PostgreSQL dan berkas
   sementara dibersihkan. Tahap persiapan mengeluarkan peringatan sumber PDF
   privat yang memang tidak tersedia; seed terkait tetap tidak aktif.

## Perubahan file

- `server/ruang-simpan-routes.ts`
- `server/ruang-simpan-app-api.ts`
- `server/ruang-proyek-routes.ts`
- `server/routes.ts`
- `server/routes-legal.ts`
- `server/lib/ruang-simpan-upload-cleanup.ts`
- `server/lib/rate-limiter.ts`
- `server/index.ts`
- `tests/fixtures/isolated-runtime-network.mjs`
- `scripts/test-isolated-full-boot.sh`
- `tests/isolated-boot-policy.test.ts`
- `tests/isolated-runtime-http.test.ts` (pesan diagnostik untuk kegagalan uji)
- `tests/isolated-upload-cleanup.test.ts`

## Efek dan risiko yang masih tersisa

- Kebijakan production belum diubah: DDL, perbaikan, seed, expiry langganan,
  dan worker tetap dapat berjalan saat boot production. Keputusan owner terpisah
  masih diperlukan sebelum restart atau perubahan perilaku production.
- Preview diketahui berbagi database produksi. Preview tetap tidak aman untuk
  uji restart pertama; Tahap 1H tidak mengakses database aplikasi dan tidak
  mengubah secret atau target database.
- Development normal masih dapat melakukan pembacaan katalog untuk pemanasan
  cache dan setup autentikasi OIDC. Keduanya bukan DDL/DML startup yang diuji
  sebagai worker; jangan restart Preview sebelum pemisahan database dan kebijakan
  production diputuskan.
- Timer internal `express-rate-limit` tetap mengelola penghitung lokal dalam
  memori. Timer ini tidak melakukan query database atau panggilan provider.
- DDL Ruang Proyek pada jalur yang diizinkan tetap fire-and-forget dan menangani
  kegagalan dengan log, sama seperti sebelumnya. Jika pengelola memerlukan
  kegagalan startup yang tegas, itu perlu keputusan dan perubahan terpisah.
- Handler route yang dipanggil pengguna tetap dapat menulis database atau
  menghubungi provider sesuai fungsinya. Tahap 1H hanya mengubah efek import,
  route registration, dan boot.
- Tidak ada query metadata Supabase atau SQL baseline pada tahap ini.

**Batas yang dipatuhi:** tidak membaca nilai `DATABASE_URL` aplikasi, tidak
membuka koneksi ke database aplikasi/produksi, tidak memanggil provider,
tidak me-restart Preview/produksi, dan tidak deploy.
