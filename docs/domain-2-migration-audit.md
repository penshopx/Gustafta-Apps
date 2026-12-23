# Audit Domain-2: Gustafta `.my.id` ke `.com`

**Tanggal audit:** 24 Desember 2026
**Jenis:** inventaris repository dan metadata deployment, baca-saja
**Batas:** tidak ada akses database, secret, DNS, transaksi, restart, atau publish.

## 1. Status Domain-1

Tidak ditemukan dokumen hasil Domain-1 di `docs/` atau `.local/`. Nama file lampiran lokal yang relevan adalah instruksi Domain-2, bukan laporan hasil Domain-1. Pencarian ini hanya mencakup workspace saat ini; audit yang mungkin berada di percakapan atau proyek lain tidak dapat dipastikan.

Karena itu, inventaris Domain-2 ini mengulang pemeriksaan deployment yang tersedia dan mencatat bagian yang tetap memerlukan konfirmasi panel owner.

## 2. Inventaris deployment, domain, dan izin

Metadata deployment Replit untuk Repl ini menunjukkan:

| Domain/tujuan | Temuan | Bukti dan batas |
|---|---|---|
| `home.gustafta.my.id` | Deployment aktif, publik, Autoscale, build saat ini berstatus berhasil. Ini URL utama deployment. | Metadata deployment Replit yang dibaca pada audit ini. Metadata tidak menyebut waktu build atau commit, jadi tidak membuktikan bahwa build berisi perubahan terbaru di workspace. |
| `gustafta-apps-vaneb39403.replit.app` | URL tambahan pada deployment yang sama. | Metadata deployment Replit. |
| `gustafta.my.id` | Tidak tercantum sebagai domain deployment pada Repl ini. Namun, kode masih menggunakannya sebagai canonical, metadata SEO, dan fallback tautan. | Metadata deployment dan pencarian repository. Layanan yang saat ini menyajikan domain akar ini belum teridentifikasi. |
| `gustafta.com`, `app.gustafta.com`, `bayar.gustafta.com` | Belum tercantum pada daftar domain deployment Repl ini; repository belum menunjukkan pemetaan untuk domain-domain baru tersebut. | Arah pembelian dan arsitektur berasal dari owner; kepemilikan registrar serta DNS belum diperiksa di panel. |
| Subdomain `.my.id` lain | Kode menautkan ke `iso-hub.gustafta.my.id`, `smap-pancek.gustafta.my.id`, `rancang-bangun.gustafta.my.id`, `sistem-proyek.gustafta.my.id`, dan `tukang-connect.gustafta.my.id`. Status, Repl, dan pemilik masing-masing belum diverifikasi. | `client/src/data/ecosystem-apps.ts`; tautan bukan bukti bahwa deployment tujuan masih aktif. |
| `bayar.dokumenproyek.com` | Masih menjadi nilai fallback URL storefront di repository. Nilai konfigurasi efektif dan status domain checkout Scalev saat ini tidak diperiksa. | `shared/payment-base-url.ts`; nilai environment, panel Scalev, dan URL tersimpan di database sengaja tidak dibaca. |
| `myscalev.com` | Tidak ditemukan sebagai literal pada pencarian kode/dokumen yang relevan. | URL nyata di panel Scalev atau data aplikasi tidak diperiksa. |

Deployment utama terpetakan sebagai Autoscale, publik, build berhasil, region `us-west4` (geografi North America). Metadata tersebut tidak menampilkan pemilik workspace/proyek, role Maintainer, atau izin Republish. Berdasarkan keterangan dan tangkapan layar owner sebelumnya, akun yang digunakan belum memiliki izin Republish dan memerlukan Maintainer; status itu belum dapat diverifikasi ulang lewat panel pada audit ini.

Preview `.replit.dev` adalah alamat development, bukan bukti pemetaan domain produksi.

## 3. String domain dan URL berdasarkan fungsi

| Fungsi | Lokasi utama | Temuan dan dampak |
|---|---|---|
| Canonical, Open Graph, metadata SEO | `client/index.html` | Canonical, URL sosial, gambar berbagi, serta URL structured data masih menunjuk ke `gustafta.my.id`. Metadata sosial juga memuat teks harga terpisah dari katalog harga. Ada tag verifikasi domain Meta untuk domain lama; nilainya tidak disalin ke laporan. Domain baru perlu diverifikasi secara terpisah di panel Meta. |
| Sitemap dan robots | `client/public/sitemap.xml`, `client/public/robots.txt` | URL sitemap dan seluruh URL yang dicantumkan masih memakai `gustafta.my.id`. Pemindahan ke `.com` memerlukan daftar URL publik final dan sitemap baru; jangan mengindeks rute dashboard privat. |
| Login callback | `server/replit_integrations/auth/replitAuth.ts` | Callback dibentuk dari hostname permintaan sebagai `https://<host>/api/callback`, bukan dari satu domain tetap. Setiap hostname login perlu diuji dengan alur OIDC/Replit yang berlaku. Daftar redirect/callback yang diizinkan di panel tidak diperiksa. |
| Cookie dan sesi | `server/replit_integrations/auth/replitAuth.ts` | Cookie memakai `secure`, `httpOnly`, dan `SameSite=Lax`; tidak ada atribut cookie `Domain`. Cookie sekarang bersifat host-only sehingga tidak otomatis dibagi antara `app.gustafta.com`, `bayar.gustafta.com`, dan subdomain lain. SSO lintas subdomain perlu keputusan desain dan uji keamanan, bukan sekadar mengganti hostname. |
| URL aplikasi untuk tautan keluar | `server/lib/prod-url.ts`, `server/routes.ts`, `server/sbu-skk-funnel.ts`, `server/lib/digital-delivery-outbox.ts` | URL dibentuk dari host permintaan, `REPLIT_DOMAINS`, `PROD_URL`, `PUBLIC_BASE_URL`, nilai tersimpan, atau fallback. Nilai environment dan database tidak diperiksa. Pilihan host harus dibuat eksplisit saat pemisahan etalase, dashboard, dan checkout agar email atau tautan pembayaran tidak memakai host yang salah. |
| Email | `server/lib/email.ts`, `server/replit_integrations/auth/emailAuth.ts`, `server/routes-lms.ts`, `server/index.ts` | Pengirim/balas email masih memiliki alamat domain lama secara default; tautan sertifikat menggunakan `APP_URL` dengan fallback domain lama. Domain pengirim baru memerlukan verifikasi provider email dan pengaturan DNS email tersendiri. Secret dan status provider tidak diperiksa. |
| Webhook | `server/routes.ts` | Endpoint Scalev ada di `/api/webhooks/scalev`; webhook Brevo ada di `/api/webhooks/brevo`. URL tujuan aktual di panel provider tidak diketahui. Setelah pemetaan domain dipilih, URL webhook harus diperbarui dan diuji pada lingkungan yang disetujui. |
| URL checkout | `shared/payment-base-url.ts`, `client/src/lib/payment-base.ts`, `server/lib/scalev.ts`, `client/src/pages/checkout.tsx`, `client/src/components/panels/product-settings-panel.tsx` | Kode memiliki fallback `bayar.dokumenproyek.com` dan mendukung konfigurasi environment untuk client/server. Keputusan masa depan menyebut `bayar.gustafta.com`, tetapi domain khusus resmi Scalev dan URL checkout efektif belum diverifikasi. |
| Tautan checkout yang sudah tersimpan | `server/lib/payment-url-migration.ts`, `client/src/pages/admin.tsx`, `docs/payment-domain-migration.md` | Mengganti nilai default/environment tidak mengubah `payment_url` yang tersimpan pada katalog. Alur preview/apply yang ada mencakup `store_products` dan `agents`; hasil atau jumlah tautan tidak diperiksa karena audit ini dilarang mengakses database. |
| Tautan publik dan materi | `client/src/components/shared-header.tsx`, `client/src/data/ecosystem-apps.ts`, halaman `client/src/pages/`, `server/routes.ts`, `server/routes-lms.ts`, `server/sbu-skk-static-landing.ts`, `server/seed-knowledge-base.ts`, `scripts/`, dan `scripts/ebook/` | Pencarian literal menemukan referensi `.my.id` tersebar di navigasi, halaman pemasaran/produk, email, pesan, materi ebook, dan data seed. Seluruh tautan eksternal perlu diklasifikasi menjadi rute etalase, aplikasi, checkout, situs satelit, atau tautan historis sebelum redirect dibuat. |

### File dengan literal domain lama yang ditemukan

Daftar berikut memisahkan kode aktif dari materi uji/operasional. Ini inventaris string, bukan bukti bahwa semua tautan masih digunakan:

- **UI/data client:** `client/index.html`, `client/src/components/dialog-gustafta-widget.tsx`, `client/src/components/panels/product-settings-panel.tsx`, `client/src/components/shared-header.tsx`, `client/src/data/ecosystem-apps.ts`, `client/src/pages/admin.tsx`, `affiliate.tsx`, `bedah-dokumen.tsx`, `bergabung.tsx`, `dialog-gustafta.tsx`, `executive-summary.tsx`, `flier-klinik-konsultasi.tsx`, `gustafta-framework.tsx`, `lms-verify.tsx`, `my-subscription.tsx`, `panduan-delivery.tsx`, `pending-approval.tsx`, `platform-sales.tsx`, `product-tour.tsx`, dan `verify-sertifikat.tsx`.
- **Server:** `server/index.ts`, `server/lib/digital-delivery-outbox.ts`, `server/lib/email.ts`, `server/lib/prod-url.ts`, `server/lib/research-feed.ts`, `server/replit_integrations/auth/emailAuth.ts`, `server/routes.ts`, `server/routes-lms.ts`, `server/sbu-skk-funnel.ts`, `server/sbu-skk-static-landing.ts`, dan `server/seed-knowledge-base.ts`.
- **Materi dan skrip:** `scripts/ebook/mini-ebook.html`, `scripts/ebook/premium-ebook.html`, `scripts/ebook/premium-template.html`, `scripts/notify-ecosystem-links.ts`, `scripts/notify-monitor-config-audit.ts`, dan `scripts/seed-kb-batch3.ts`.
- **Fallback checkout `bayar.dokumenproyek.com`:** `shared/payment-base-url.ts`, `client/src/components/panels/product-settings-panel.tsx`, `client/src/pages/admin.tsx`, dan `scripts/smoke-test-payments.ts`.
- **Uji:** referensi lama atau fallback muncul pada `tests/admin-modul-wa-dialog.vitest.tsx`, `tests/admin-prod-url-error-clears.vitest.tsx`, `tests/admin-store-wa-dialog.vitest.tsx`, `tests/admin-store-wa-phone-guard.vitest.tsx`, `tests/check-ecosystem-links.test.ts`, `tests/ecosystem-app-cards.test.ts`, `tests/ecosystem-app-cards.vitest.tsx`, `tests/lms-certificate-linkedin-share.test.ts`, `tests/lms-verify-student-name.vitest.tsx`, `tests/order-api-scalev.test.ts`, `tests/payment-base-build.test.ts`, `tests/payment-url-migration.test.ts`, `tests/prod-url-validation.test.ts`, `tests/run.ts`, `tests/sbu-skk-ebook-delivery.test.ts`, `tests/store-beli-checkout.vitest.tsx`, `tests/store-catalog-scalev-variant.test.ts`, `tests/store-featured-beli-checkout.vitest.tsx`, dan `tests/wa-cta-integrity.test.ts`.

### Lokasi harga, kuota, dan kontak yang perlu direkonsiliasi

Audit ini mencatat lokasi saja; tidak menetapkan nilai final atau membaca nilai konfigurasi/database.

- **Harga:** `client/src/data/pricing.ts` (sumber utama UI), `shared/hosting-pricing.ts`, `shared/cashflow-tiers.ts`, `shared/premium-classes.ts`, katalog Store yang nilainya dapat tersimpan, dan `client/index.html` (metadata SEO yang berisi salinan pemasaran terpisah).
- **Kuota dan hak paket:** `shared/hosting-pricing.ts`, `shared/feature-plans.ts`, `server/lib/agent-quota.ts`, serta UI pricing/checkout/subscription seperti `client/src/pages/pricing.tsx`, `client/src/pages/checkout.tsx`, `client/src/pages/my-subscription.tsx`, dan `client/src/pages/admin.tsx`.
- **Nomor kontak/WhatsApp:** `client/src/lib/contact.ts`, `client/src/lib/wa-phone.ts`, `server/lib/wa-contact.ts`, `server/routes.ts`, serta komponen dan halaman CTA. Nomor yang efektif juga dapat berasal dari konfigurasi runtime `system_config`; nilainya tidak dibaca atau ditampilkan.

## 4. Rencana migrasi bertahap — belum dijalankan

### Gerbang 0 — kesiapan sebelum uji runtime

1. Buktikan database uji benar-benar terpisah dari produksi, siapkan data sintetis, dan buktikan backup/restore dapat dipulihkan.
2. Selesaikan kebijakan boot agar restart tidak menjalankan perubahan data/seed/worker yang belum disetujui.
3. Pastikan akun memiliki role Maintainer dan izin Republish yang diperlukan.
4. Pastikan pemilik dapat mengakses registrar serta zona DNS yang relevan.

**Status:** terhalang. Riwayat proyek menyatakan Preview dan Production memakai database eksternal yang sama; jangan gunakan Preview saat ini untuk uji migrasi atau restart. Backup/restore dan izin Maintainer belum terbukti melalui panel.

### Tahap 1 — pasang `gustafta.com` paralel untuk uji internal

- Tambahkan domain melalui halaman Domains deployment Replit yang benar setelah akses Maintainer dikonfirmasi. Jangan mengubah DNS sebelum owner memeriksa domain dan deployment tujuan.
- Untuk konfigurasi DNS manual Replit, dokumentasi resmi menyebut record **A** dan **TXT verifikasi `replit-verify`** yang nilainya diberikan panel. Pertahankan TXT agar pembaruan sertifikat SSL dapat berlanjut. Setiap domain/subdomain ditambahkan terpisah; `www` tidak otomatis tercakup.
- Uji DNS dan SSL setelah panel menunjukkan domain terverifikasi. Jangan mengarang CNAME atau target record. Nilai target persis belum tersedia pada audit ini.
- Jangan arahkan `.com` ke Repl aktif sebelum database, boot, dan akses uji aman. Uji internal memerlukan deployment/lingkungan terisolasi, data sintetis, dan tanpa kirim pesan atau transaksi provider.

**Gerbang owner:** konfirmasi kontrol registrar/DNS, target deployment, record dari panel Replit, dan hak Maintainer.

### Tahap 2 — etalase `gustafta.com`

- Pindahkan halaman publik/etalase secara terpisah dari dashboard.
- Tetapkan canonical, Open Graph, structured data, sitemap, robots, Meta domain verification, tautan header, dan URL email untuk domain baru.
- Kunci peta rute publik sebelum menyiapkan redirect; jangan mengarahkan semua rute aplikasi ke satu halaman.

**Gerbang owner:** setujui halaman yang termasuk etalase dan URL canonical final.

### Tahap 3 — dashboard `app.gustafta.com`

- Tetapkan deployment pemilik aplikasi dan peta rute internal sesuai daftar final owner. Daftar `/sbu`, `/tutor`, `/proyek`, `/simpan`, `/klinik`, `/akademi`, `/skripsi`, dan `/kompetensi` masih berstatus draf.
- Uji login OIDC, callback hostname, sesi, dashboard, akses pengguna, dan tautan dari situs publik.
- Putuskan dengan aman bagaimana identitas lintas subdomain bekerja. Cookie sekarang host-only; jangan memperluas cookie ke seluruh `.gustafta.com` tanpa desain threat/security review dan uji.

**Gerbang owner:** setujui peta rute dan alur login lintas domain; gerbang database/boot/Maintainer tetap wajib.

### Tahap 4 — checkout `bayar.gustafta.com`

- Minta dan verifikasi dokumentasi resmi Scalev tentang custom checkout domain, verifikasi DNS/SSL, serta perilaku hosted checkout. Jangan menganggap custom domain Scalev sama dengan domain Replit.
- Setelah metode disetujui, siapkan URL dasar server/client secara konsisten dan inventaris tautan katalog yang tersimpan. Tinjau seluruh perubahan URL sebelum menerapkannya melalui alur migrasi yang ada.
- Perbarui URL webhook provider hanya setelah endpoint deployment final dipilih.
- Checkout saat ini dilaporkan gagal; jangan menyatakan sehat sebelum uji pada sandbox/test mode resmi mencapai status paid, webhook tervalidasi, entitlement aktif, dan file benar-benar dapat diakses. Jangan gunakan transaksi nyata dalam tahap uji.

**Gerbang owner:** setujui domain checkout resmi Scalev, URL webhook, aturan harga/kuota/produk final, dan hasil uji sandbox.

### Tahap 5 — `home.gustafta.my.id`, `gustafta.my.id`, dan subdomain lama

- Pertahankan `home.gustafta.my.id` sampai rute pengganti lolos uji. Setelah itu, gunakan redirect HTTP 301 halaman-ke-halaman menuju lokasi final di etalase atau dashboard, bukan redirect umum yang menghilangkan konteks.
- Sediakan `gustafta.my.id` sebagai deployment statis manifesto sesuai keputusan owner. Domain akar ini tidak tercantum pada deployment Replit yang diaudit, jadi cari tahu dahulu layanan yang menyajikannya dan siapa pemiliknya.
- Inventaris semua subdomain `.my.id` yang masih digunakan dan putuskan satu per satu apakah tetap, pindah, atau redirect. Referensi link di kode tidak membuktikan status layanan.

**Gerbang owner:** setujui peta URL lama-ke-baru, deployment manifesto, dan urutan cutover setiap subdomain.

### Tahap 6 — verifikasi, cutover, dan rollback

Sebelum setiap cutover, uji SSL, login pelanggan, dashboard, checkout, webhook, hak akses/entitlement, email, unduhan, dan URL publik. Gunakan akun/data sintetis dan provider sandbox/stub. Siapkan rollback yang mempertahankan deployment/domain lama dan peta rute terdokumentasi; jangan mencabut domain lama sebelum jalur pemulihan terbukti.

**Gerbang owner:** persetujuan khusus untuk publish/cutover setelah hasil tes, target deployment, dan cara rollback ditinjau. Audit ini tidak memberi persetujuan untuk publish.

## 5. Risiko dan bagian yang terhalang

1. **Database:** Preview dan Production diketahui berbagi database eksternal. Uji runtime yang memakai Repl ini berisiko menyentuh data produksi; tidak dilakukan.
2. **Boot:** kebijakan produksi dan semua efek startup belum menjadi bukti bahwa restart aman. Tidak ada restart dalam audit ini.
3. **Akses Replit:** metadata deployment tidak menunjukkan pemilik workspace atau role. Keterangan owner sebelumnya menyebut akun saat ini belum memiliki Maintainer/Republish.
4. **Backup:** belum ada bukti panel bahwa backup/PITR aktif dan pemulihan telah diuji.
5. **Domain/SSL:** domain `.com`, DNS, kepemilikan registrar, status verifikasi SSL, serta deployment akar `.my.id` belum diperiksa di panel.
6. **Login lintas subdomain:** callback mengikuti host permintaan dan cookie saat ini host-only. Perpindahan ke beberapa subdomain dapat mengubah alur login.
7. **URL tersimpan:** URL checkout di katalog bisa bertahan setelah default diubah. Data tersebut tidak diperiksa.
8. **Scalev:** custom domain dan webhook URL aktual belum diverifikasi; checkout diketahui gagal menurut instruksi owner.
9. **Konsistensi domain:** hardcoded canonical, sitemap, fallback email, dan materi lama dapat tetap mengarahkan pelanggan ke `.my.id` setelah sebagian halaman pindah.
10. **Build yang aktif:** metadata menyebut build berhasil, tetapi tidak menyediakan waktu/build revision. Perlu bukti revision sebelum menyatakan perubahan keamanan terbaru sudah aktif.
11. **Harga, kuota, kontak, rute aplikasi:** nilainya dan peta final belum diputuskan. Lokasi sumber sudah dicatat, tidak ada nilai yang diubah atau dipilih.

## 6. Pertanyaan yang harus dijawab dari panel owner

1. Siapa yang mengendalikan registrar dan zona DNS `gustafta.com`? Apakah auto-renew aktif dan 2FA terpasang? Jawab status saja, tanpa kredensial/kode.
2. Akun Cloudflare mana yang mengendalikan zona `.my.id` dan `dokumenproyek.com`? Apakah owner memiliki akses yang diperlukan?
3. Siapa pemilik workspace/proyek Replit yang menyajikan `home.gustafta.my.id`, dan dapatkah akun kerja diberi Maintainer/Republish?
4. Repl/deployment mana yang menyajikan `gustafta.my.id` dan setiap subdomain `.my.id` yang masih dipakai?
5. Apa prosedur custom domain Scalev yang didukung resmi untuk hosted checkout, dan webhook URL mana yang sedang terdaftar? Jangan kirim secret atau detail autentikasi.
6. Setelah draf aplikasi dikunci, halaman mana yang menjadi etalase, dashboard, checkout, manifesto, dan satelit? Konfirmasi juga apakah login harus berlanjut lintas subdomain.
7. Harga, kuota, dan nomor kontak final tetap keputusan owner pada tahap terpisah; audit ini tidak memerlukan nilainya sekarang.

## 7. Catatan perubahan dan sumber

- Tidak ada kode, konfigurasi, DNS, custom domain, deployment, database, atau secret yang diubah.
- Tidak ada koneksi atau transaksi database, restart Preview/Production, publish, atau deploy.
- Satu-satunya file yang dibuat adalah laporan audit ini.
- Metadata deployment dibaca melalui informasi deployment Replit. Dokumentasi resmi domain Replit: [Custom Domains](https://docs.replit.com/features/publishing/custom-domains) dan [Troubleshoot domains](https://docs.replit.com/help/troubleshooting/domains).
- URL koneksi/hostname database, nilai secret, nilai target DNS, dan nomor kontak tidak diambil atau dicantumkan.

**Audit berhenti di sini.** Tidak ada pemasangan domain atau perubahan lanjutan tanpa persetujuan owner yang terpisah.
