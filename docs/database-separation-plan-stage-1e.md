# Tahap 1E — Rencana Pemisahan Database Development

**Tanggal:** 16 Desember 2026  
**Status:** Rencana baca-saja; tidak ada tindakan database atau runtime yang dilakukan.

## Fakta yang dikonfirmasi owner

- Preview dan deployment produksi memakai target database eksternal yang sama.
- Keduanya hanya memakai `DATABASE_URL`; `DATABASE_URL_POOLED` tidak ada.
- Owner membandingkan endpoint dan nama database sendiri. Nilainya tidak disalin ke chat.
- Provider yang dilaporkan: **Supabase**. Nama proyek, cluster, environment, paket, dan isi data belum diketahui.
- Owner meminta agar `DATABASE_URL` Preview tidak diubah sekarang karena scope atau sinkronisasi secret deployment belum dipastikan.
- Akun yang digunakan tidak memiliki izin republish dan memerlukan akses Maintainer untuk deployment `home.gustafta.my.id`.

Nama variabel yang sama tidak membuktikan scope secret terpisah. Sebaliknya, endpoint dan nama database yang sama telah dikonfirmasi owner sebagai target yang sama.

## Rekomendasi

Jangan gunakan database produksi sebagai target uji Preview. Untuk pemisahan pertama, **pilihan yang paling aman adalah proyek Supabase development baru yang kosong, memakai skema yang telah direkonsiliasi dan data sintetis**. Pilihan ini menghindari salinan data pelanggan, tetapi tidak membuktikan kompatibilitas dengan skema lama.

Sebelum proyek kosong dapat menjadi target uji, tim harus menyelesaikan inventaris migrasi dan DDL. Riwayat migrasi di repository belum utuh: journal berhenti pada `0020_promotion_engine`, sementara file SQL berlanjut hingga `0035`; `document_analyses` dan `blueprint_submissions` juga hanya ditemukan pada DDL startup, bukan di `shared/schema.ts` atau file migrasi. Karena itu, belum aman menganggap proyek kosong dapat dibentuk hanya dengan menjalankan perintah yang ada.

Jika kelak wajib menguji kompatibilitas database lama, pertimbangkan pemulihan backup ke proyek Supabase baru **hanya setelah** pemulihan tersedia, pengamanan akses disiapkan, dan data pelanggan dianonimkan atau dihapus sebelum aplikasi terhubung. Jangan memakai salinan produksi sebagai uji pertama.

Konfigurasi aplikasi saat ini memakai `ssl: false` untuk `NODE_ENV=development` dan TLS untuk production (`server/db.ts`). Jika target Supabase development mewajibkan SSL, koneksi Preview mungkin gagal; verifikasi kebijakan target sebelum menyusun tahap perubahan kode. Jangan mengubah konfigurasi koneksi dalam Tahap 1E.

## Perbandingan pilihan

| Pilihan | Kesetiaan skema/data | Risiko data pelanggan | Biaya dan waktu | Rollback | Uji kompatibilitas skema lama |
|---|---|---|---|---|---|
| **Supabase preview branch tanpa data** | Dokumentasi Supabase menyatakan branch kosong dari data secara default; skema dibentuk dari migrasi repository atau riwayat migrasi proyek. Kesesuaian belum dapat dijamin karena journal repository tidak lengkap. | Rendah jika opsi penyertaan data dibiarkan nonaktif. Jangan mengaktifkan “Include data” untuk branch uji ini. | Penggunaan branch ditagihkan sebagai penggunaan resource dan dihitung terhadap kuota paket. Nominal dan ketersediaan fitur untuk proyek ini belum diverifikasi. | Jangan merge ke base. Cara menghapus/memulihkan branch harus diperiksa owner di dashboard sebelum membuatnya. | Rendah sebelum journal dan DDL direkonsiliasi; branch dapat gagal mencerminkan kondisi database lama. |
| **Pulihkan backup ke proyek Supabase baru** | Tinggi: fitur “Restore to a New Project” menyalin skema, seluruh data, indeks, role/permission, dan data Auth. | Tinggi: salinan dapat membawa akun Auth, hash kata sandi, role, serta kunci enkripsi root. Data harus dianonimkan atau dihapus sebelum aplikasi terhubung. | Memerlukan paket berbayar dan physical backups aktif menurut dokumentasi Supabase. Biaya proyek, komputasi, storage, dan waktu restore belum diketahui. | Restore ke proyek baru mempertahankan sumber asli; jangan restore menimpa produksi. Penghapusan proyek/clone hanya setelah owner memastikan kebutuhan audit dan retensi. | Tinggi setelah sanitasi, tetapi tidak boleh dilakukan sebelum keputusan privasi dan persetujuan terpisah. |
| **Proyek Supabase kosong dengan data sintetis** | Rendah terhadap kondisi lama; skema harus dibangun dari inventaris migrasi yang benar dan data uji sintetis. | Paling rendah: tidak menyalin data pelanggan. | Ketersediaan proyek dan biaya bergantung pada paket/kuota owner; belum diketahui. | Produksi tetap tidak disentuh. Proyek uji dapat ditinggalkan atau dihapus setelah prosedur retensi dipastikan owner. | Tidak cukup untuk menyimpulkan kompatibilitas database lama. Baik untuk uji aman setelah skema bootstrap direkonsiliasi. |
| **PostgreSQL terpisah lain melalui konfigurasi aplikasi** | Bergantung pada skema yang disiapkan; bukan opsi yang sudah dikonfigurasi. | Rendah bila kosong dan hanya berisi data sintetis. | Provider, kuota, biaya, dan waktu belum diketahui. | Memerlukan target dan secret development terpisah; tidak boleh mengubah scope produksi. | Sama seperti proyek kosong: tidak mewakili skema lama tanpa fixture skema lama yang tervalidasi. |

### Catatan khusus Supabase

- Supabase menyebut preview branch tidak menyertakan data secara default. Dashboard dapat menyediakan opsi “Include data”; opsi itu harus tetap nonaktif untuk tahap pemisahan ini.
- Skema branch dibentuk dari migrasi/riwayat migrasi, bukan salinan skema live secara otomatis. Hal ini berisiko bagi repository ini karena journal migrasinya tidak lengkap.
- Dokumentasi Supabase menyebut Database Webhooks aktif secara default pada branch. Owner harus memeriksa dan menonaktifkan webhook/egress yang dapat mengirim event keluar sebelum branch dipakai.
- “Restore to a New Project” dapat membawa data Auth dan kunci enkripsi root. Storage object tidak disalin sebagai isi file (hanya metadata); fungsi, integrasi, dan beberapa konfigurasi perlu disiapkan ulang.
- Supabase menyatakan backup otomatis harian tersedia pada paket Pro, Team, dan Enterprise dengan retensi dokumentasi masing-masing 7, 14, dan hingga 30 hari; paket Free tidak mendapat backup otomatis. PITR adalah add-on berbayar. Paket, status backup/PITR, retensi aktual, serta backup terakhir proyek ini **belum diverifikasi**.
- Supabase menyatakan penggunaan branch ditagihkan berdasarkan resource dan dihitung pada kuota paket. Dokumentasi PITR menyebut biaya per jam. Harga aktual proyek ini belum diketahui dan tidak diasumsikan.

## Memastikan secret deployment tidak ikut berubah

Sebelum owner mengubah URL untuk development di masa depan:

1. Buka **Project Editor → Secrets** dan catat secara lokal apakah `DATABASE_URL` berada di scope shared atau development. Jangan menyalin nilainya.
2. Buka **Publishing → Adjust settings → Production app secrets** secara terpisah dan pastikan production memiliki nilai/scope yang berdiri sendiri.
3. Jika panel menandai secret shared, tersinkron, diwariskan, atau tidak jelas, **berhenti**. Jangan mengedit atau menghapus secret tersebut.
4. Hanya setelah pemisahan scope jelas, owner dapat mengganti secret development/Preview ke target development yang baru. Jangan mengubah Production app secret.
5. Owner membandingkan endpoint dan nama database dari panel secara privat dan memastikan keduanya berbeda dari produksi. Laporkan statusnya saja.
6. Jangan republish untuk perubahan development. Perubahan secret production atau deployment tetap memerlukan hak Maintainer dan persetujuan deploy tersendiri.

Dokumentasi Replit menyatakan secret development workspace dan production app dikelola terpisah, serta production diperiksa di Publishing → Adjust settings → Production app secrets. Namun, konfigurasi aktual proyek tetap harus diverifikasi owner; dokumen ini tidak menyimpulkan bahwa secret saat ini tidak tersinkron.

## Perlindungan data dan provider

Untuk database uji:

- Gunakan akses owner/maintainer terbatas; jangan menyalin service-role key atau kredensial produksi ke Preview.
- Nonaktifkan worker, scheduler, webhook, dan egress provider sebelum aplikasi terhubung. Kode produksi saat ini memulai worker/scheduler dan menjalankan DDL, perbaikan, seed, serta expiry pada startup; keputusan mengubah perilaku produksi belum diberikan.
- Jangan kirim email, WhatsApp, pembayaran, Scalev, AI, atau panggilan provider nyata dari lingkungan uji. Gunakan stub atau kredensial sandbox hanya setelah persetujuan khusus.
- Untuk restore/clone yang berisi data pelanggan, owner harus memutuskan anonimisasi atau penghapusan data pribadi, kredensial, data Auth, order/pembayaran, dan data sensitif lain **sebelum** aplikasi mendapat koneksi.
- Supabase preview branch dapat memiliki konfigurasi tersendiri dan webhooks aktif secara default; periksa target event dan matikan integrasi keluar sebelum digunakan.

## Urutan kerja aman — owner dan Replit

### Owner di panel/provider

1. Konfirmasi label proyek/cluster Supabase, environment, kategori data, paket, dan siapa yang memiliki akses.
2. Periksa backup otomatis, apakah PITR aktif, retensi aktual, waktu backup terakhir, serta apakah restore ke proyek baru tersedia. Jangan membuat backup, restore, clone, atau mengubah pengaturan pada tahap ini.
3. Konfirmasi secara lokal bahwa scope `DATABASE_URL` development tidak mengubah Production app secret. Jangan berbagi URL, hostname, nama database, secret, atau screenshot bernilai sensitif.
4. Tentukan apakah target pertama proyek kosong sintetis atau branch tanpa data. Jangan memilih restore/clone data pelanggan tanpa keputusan privasi tersendiri.
5. Siapkan bukti checkpoint kode dan rollback yang dapat dipulihkan. Versi/checkpoint spesifik sebelum 1A dan sesudah 1C belum dikonfirmasi oleh owner.

### Replit setelah persetujuan khusus

1. Tetap tidak mengakses database atau secret. Setelah target baru dibuat oleh owner, minta persetujuan khusus untuk **inspeksi metadata skema baca-saja** saja.
2. Bandingkan skema target development dengan kebutuhan aplikasi dan jurnal migrasi tanpa menjalankan DDL.
3. Laporkan perbedaan dan titik gagal. Hentikan pekerjaan sebelum migrasi, seed, expiry, scheduler, provider, atau koneksi aplikasi.
4. Perubahan kode/config, pengisian secret development, uji restart, dan deploy masing-masing memerlukan persetujuan terpisah.
5. Jika kelak restart Preview disetujui, lakukan hanya setelah owner membuktikan target berbeda dan pemulihan tersedia. Jalankan smoke test non-mutating dengan batas waktu dan kriteria berhenti yang disetujui.

## Titik berhenti dan rollback

**Berhenti tanpa perubahan** jika target development belum tersedia, secret scope masih ambigu, endpoint/nama database tidak terbukti berbeda, data clone belum dianonimkan, backup/restore tidak jelas, checkpoint tidak dapat dipulihkan, journal/DDL belum direkonsiliasi, atau ada provider/webhook yang dapat mengirim tindakan nyata.

Jika kelak aplikasi gagal pada target terpisah, jangan otomatis mengembalikan Preview ke URL lama: URL lama telah dikonfirmasi sama dengan produksi. Hentikan Preview dan pertahankan produksi tanpa perubahan. Pemulihan ke target lama memerlukan persetujuan risiko baru. Jangan mengulang restart otomatis.

Deployment produksi tetap terpisah dari restart Preview. Owner melaporkan akun saat ini tidak memiliki izin republish dan memerlukan akses Maintainer; hal itu menjadi prasyarat deployment di tahap lain, bukan alasan untuk mengubah production sekarang.

## Keputusan owner yang masih diperlukan

- Nama/label proyek dan cluster Supabase serta environment sebenarnya.
- Kategori isi database: data pelanggan nyata, data uji, campuran, atau belum diketahui.
- Paket Supabase dan ketersediaan branch/restore; biaya aktual belum diketahui.
- Kebijakan SSL/TLS pada target development dan kompatibilitasnya dengan konfigurasi aplikasi saat ini.
- Status backup/PITR, retensi, backup terakhir, dan hak restore ke proyek baru.
- Konfirmasi scope secret development versus Production app secret.
- Pilihan target development pertama dan keputusan penanganan data pelanggan jika kelak diperlukan clone.
- Checkpoint dan rollback yang tersedia sebelum perubahan 1A dan setelah 1C.
- Akses Maintainer untuk republish pada tahap deployment berikutnya.

## Konfirmasi batas Tahap 1E

Tahap 1E hanya menghasilkan dokumen rencana ini. Tidak ada database yang diakses atau dihubungi; tidak ada nilai secret yang dibaca, ditampilkan, atau diubah; tidak ada clone, backup, migrasi, DDL, seed, expiry, scheduler, provider, tes, atau build yang dijalankan; tidak ada kode/konfigurasi aplikasi yang diubah; Preview dan produksi tidak di-restart; tidak ada deploy/republish.

## Sumber dokumentasi

- Supabase, [Branching](https://supabase.com/docs/guides/deployment/branching)
- Supabase, [Branching usage](https://supabase.com/docs/guides/platform/manage-your-usage/branching)
- Supabase, [Restore to a new project](https://supabase.com/docs/guides/platform/clone-project)
- Supabase, [Database backups](https://supabase.com/docs/guides/platform/backups)
- Supabase, [Point-in-Time Recovery usage](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery)
- Replit, [Secrets](https://docs.replit.com/core-concepts/project-editor/app-setup/secrets)
- Replit, [Development and production databases](https://docs.replit.com/features/data-and-storage/development-and-production)
- Replit, [External databases](https://docs.replit.com/features/data-and-storage/external-databases)
