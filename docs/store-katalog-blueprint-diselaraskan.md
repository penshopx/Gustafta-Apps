# Spesifikasi Katalog Store Gustafta — Diselaraskan dengan Aplikasi

Status: rancangan konten dan batas implementasi; belum mengubah halaman atau harga
aktif.

## 1. Pemisahan katalog

- `/store/katalog` tetap menjadi etalase AI Specialist yang dapat dibeli atau
  ditambahkan ke keranjang. Produk dan harga diambil dari katalog aktif
  (`store_products` dan agen yang terdaftar), bukan contoh statis.
- `/produk` tetap menjadi katalog kelompok produk dan layanan Gustafta.
- Katalog layanan lintas Klinik, Bedah Dokumen, dan Pelatihan dapat dirancang
  sebagai pengembangan terpisah. Jangan mengganti marketplace AI di
  `/store/katalog` atau mengubah jalur checkout yang ada sebagai bagian dari
  spesifikasi ini.

## 2. Copy hero yang aman untuk rancangan awal

**Judul:** Katalog Produk dan Layanan Gustafta  
**Subjudul:** Pilih produk atau layanan yang tersedia. Cakupan, harga, dan cara
pemesanan mengikuti penawaran aktif pada tiap produk.

Pencarian boleh dipertahankan. Kategori baru hanya ditampilkan saat mempunyai
penawaran aktif. `Enterprise` saat ini adalah nama tingkat langganan, bukan jenis
produk layanan yang terdaftar; jangan tampilkan sebagai kategori produk tanpa
penawaran khusus yang disetujui.

## 3. Penawaran dan harga yang dapat disebut saat ini

### Produk AI

- Store menampilkan AI Specialist/AI Claw dari katalog aktif.
- Harga tampil mengikuti data server. Pada halaman Store, biaya aktivasi dan
  langganan adalah dua hal berbeda; jangan menyatakan bahwa harga aktivasi sudah
  mencakup hosting bulanan.
- Tombol beli/keranjang mengikuti varian Scalev atau jalur WhatsApp yang sudah
  tersedia. Harga katalog dan harga varian Scalev perlu disamakan sebelum
  publikasi.

### Bedah Dokumen

- `/produk` menyebut Bedah Dokumen termasuk paket berlangganan.
- Landing Bedah Dokumen juga menampilkan paket Starter Rp199.000/bulan dan
  konsultasi per kasus Rp149.000 melalui WhatsApp. Nilai Rp149.000 bukan harga
  SKU “per dokumen”; jangan menggantinya menjadi Rp50.000/dokumen atau
  menampilkan keduanya sebagai satu jenis transaksi.
- Landing menyebut satu dokumen pertama gratis dan waktu analisis 10–30 detik
  atau 30 detik pada bagian lain. Angka, kuota, dan waktu ini adalah klaim
  customer-facing yang harus diverifikasi terhadap batas, antrean, dan hasil
  produksi sebelum dipakai ulang di katalog.
- Harga, kuota, dan jalur untuk “per dokumen” belum ditetapkan sebagai produk
  tersendiri dalam rancangan ini.

### Klinik

Harga sumber aplikasi berada di `client/src/data/pricing.ts`:

| Penawaran yang tercatat | Harga | Cakupan/durasi yang ditampilkan |
| --- | ---: | --- |
| Sesi Standar | Rp349.000 | 60 menit |
| Sesi Lanjutan | Rp749.000 | 90 menit |
| Sesi Expert + Dokumen | Rp1.249.000 | 90 menit, termasuk 1 dokumen output |
| Dokumen Dasar | Rp249.000 | Surat/checklist/laporan ringkas/RAB sederhana |
| Dokumen Teknis | Rp599.000 | Metode, spesifikasi, RKK/RMPK/RMK |
| Dokumen Kompleks | Rp1.199.000 | Contoh: UKL-UPL ringkas, kontrak, HSE Plan |

Paket Klinik lintas domain juga tersedia dalam sumber harga tersebut. Jangan
mengganti angka, durasi, atau cakupan dengan contoh Rp250.000/30 menit tanpa
keputusan harga baru. Kode menetapkan Scalev sebagai jalur utama untuk item
yang memiliki `scalevSlug`; item tanpa slug memakai WhatsApp. Harga di data
aplikasi belum membuktikan bahwa setiap varian Scalev di akun penyedia sudah
sinkron.

### Pelatihan dan Bimtek

- Penawaran yang tercatat di `/produk` adalah mentoring persiapan Uji Kompetensi
  SKK dan penyusunan portofolio.
- `/klinik-uji-kompetensi` adalah alur persiapan, blueprint kesiapan, belajar,
  dan simulasi ujian; bukan halaman pemesanan batch pelatihan.
- Harga peserta, tanggal batch, instruktur, dan e-sertifikat untuk contoh Bimtek
  belum dibuktikan oleh alur tersebut. Jangan tampilkan tanggal 20 Desember 2026,
  harga Rp150.000, atau tombol “Daftar Bimtek” sampai penawaran batch benar-benar
  tersedia dan disetujui.

## 4. Klaim yang tidak boleh dipasang tanpa bukti atau kebijakan

- Jangan menyebut “diverifikasi ahli”, “akurasi maksimal”, atau “garansi
  manusia” untuk Bedah Dokumen tanpa langkah review manusia yang nyata dan
  tercatat. Badge Bersertifikat di Store merujuk pada status kreator AI, bukan
  sertifikasi konsultan manusia.
- Jangan menjanjikan dokumen tidak digunakan untuk pelatihan AI atau “privasi
  terjamin” sebelum seluruh jalur provider, penyimpanan, retensi, dan kebijakan
  privasi diperiksa. Analisis dokumen saat ini dapat memakai provider AI
  eksternal.
- Jangan mencantumkan rekaman sesi, kiriman ringkasan via email, revisi gratis,
  pengembalian dana, atau pembatalan H-1 sebagai kebijakan sampai fitur dan
  syarat resminya ditetapkan.
- Klaim waktu proses harus sesuai hasil ukur yang representatif, termasuk
  kondisi antrean dan dokumen yang gagal diekstrak.
- Pertahankan pernyataan bahwa layanan tidak menjamin SBU diterbitkan; keputusan
  sertifikasi bukan keputusan Gustafta.

Trust signal awal yang aman adalah tautan ke kebijakan privasi dan penjelasan
perbedaan bantuan AI dengan konsultasi manusia. Hindari klaim universal
“anti-halusinasi”.

## 5. Tombol, pembayaran, dan pengukuran

- Tombol beli memakai jalur Store/Scalev atau fallback WhatsApp yang sudah
  tersedia. Jangan membuat endpoint `/store/checkout` atau mengganti gateway
  menjadi Midtrans/Xendit berdasarkan contoh blueprint saja.
- CTA “Tanya MultiClaw” belum memiliki handoff konteks produk yang terhubung.
  Tampilkan setelah jalur tersebut dibuat. Konteks harus di-resolve dari produk
  aktif di server, bukan menerima harga atau fakta produk bebas dari browser.
- Halaman Store mencatat pencarian dan event pemasaran yang sudah ada; parameter
  UTM pada CTA katalog belum terlihat. Jangan menjanjikan UTM tersimpan sampai
  sumber akuisisi benar-benar diteruskan dan dicatat.
- Skema yang ada memakai `store_products.category` dan `agents.category`.
  Keduanya bukan tabel `products` dengan kategori layanan
  `ai_service|consultation|training|enterprise`. Bila katalog layanan baru
  dibangun, tentukan model produk dan fulfillment terlebih dahulu, lalu
  siapkan migrasi dan uji checkout.

## 6. FAQ

Tampilkan hanya jawaban yang sudah disetujui dan sesuai sistem:

- Cara kerja Bedah Dokumen: jelaskan alur unggah, analisis AI, hasil yang tersedia,
  batas penggunaan, dan proses antrean yang sebenarnya.
- Pengembalian dana, revisi, dan pembatalan: sembunyikan sampai syarat resmi
  tersedia.
- Penerbitan SBU: tegaskan Gustafta tidak menjamin keputusan LSBU.

## 7. Syarat sebelum implementasi katalog layanan

1. Pemilik menyetujui penawaran, harga, durasi, kuota, dan cakupan setiap SKU.
2. Harga yang ditampilkan cocok dengan konfigurasi checkout Scalev/WhatsApp.
3. Ada kategori layanan dan aturan produk aktif yang tidak mengubah inventaris
   AI Specialist yang sudah berjalan.
4. Klaim privasi/provider, review manusia, refund, revisi, dan pembatalan telah
   memiliki dasar yang dapat ditunjukkan.
5. CTA MultiClaw, UTM, dan Empty State diuji terhadap rute dan data aktif; kategori
   kosong tidak tampil sebagai produk yang tersedia.
6. Uji browser memastikan produk, harga, detail, dan checkout tetap cocok setelah
   perubahan.
