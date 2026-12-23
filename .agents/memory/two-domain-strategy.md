---
name: Strategi dua domain Gustafta × dokumenproyek
description: Pembagian peran gustafta.my.id vs dokumenproyek.com yang sudah disepakati Bos (Agustus 2026)
---

# Strategi dua domain (KEPUTUSAN BOS — final)

## Arah domain terbaru — 24 Desember 2026

Keputusan migrasi terbaru menggantikan pembagian kepemilikan domain tingkat
tinggi di bagian Agustus 2026 di bawah:

- `gustafta.com` menjadi domain induk platform dan etalase Gustafta.
- `gustafta.my.id` direncanakan menjadi profil/manifesto Trilogi statis yang
  terpisah. Setelah cutover diuji, `home.gustafta.my.id` direncanakan redirect
  301 per halaman ke domain `.com`.
- `app.gustafta.com` menjadi satu dashboard aplikasi; `bayar.gustafta.com`
  menjadi checkout inti. Migrasi etalase `.com` mendahului konsolidasi dashboard
  dan checkout; Gustafta Tutor menyusul.
- `dokumenproyek.com` tetap jalur komersialisasi bisnis proyek/konstruksi,
  dengan KabarKonstruksi dan komunitas sebagai layanan satelitnya, bukan domain
  induk Gustafta.
- `aspekindo.id` dan `asdamkindo.id` menaungi situs organisasi dan layanan
  terkait. LSBU, LSP, PKB, dan PUB mempertahankan identitas, data pemohon,
  penilaian, dan keputusan masing-masing; persiapan sertifikasi komersial tidak
  berada di bawah domain LSBU/LSP.
- Rute dashboard yang masih berupa draf: `/sbu`, `/tutor`, `/proyek`, `/simpan`,
  `/klinik`, `/akademi`, `/skripsi`, `/kompetensi`. Compliance Hub belum
  ditempatkan dan daftar aplikasi belum final.
- Tidak ada pembelian domain baru atau perubahan DNS/kode dari keputusan ini.
  Nilai DNS, metode domain kustom Scalev, harga/kuota, nomor WhatsApp, serta
  beberapa prioritas produk masih memerlukan konfirmasi owner.

**Why:** Pemilik menyampaikan arsitektur migrasi baru pada 24 Desember 2026,
mengubah peran `gustafta.com` dan `gustafta.my.id` serta urutan konsolidasi.

**How to apply:** Untuk rencana migrasi, gunakan arah terbaru ini; anggap detail
Agustus di bawah sebagai historis bila bertentangan. Jangan lakukan cutover,
ubah deployment, database, domain, atau DNS tanpa persetujuan tahap khusus.

- **gustafta.my.id = platform/rumah besar.** Semua produk AI, ebook, toolkit, ruang-ruang, akun pelanggan, database. Terus dilengkapi di sini.
- Integrasi SBU–Ruang Simpan tetap harus memakai `https://gustafta.my.id`, bukan mengganti alamat integrasi ke domain `.replit.app`.

**Why:** Pengguna menegaskan bahwa domain publik yang akan dipakai adalah gustafta.my.id.

**How to apply:** Jika API hanya bekerja di domain utama Replit, selesaikan keterhubungan domain publik dan verifikasi endpoint di gustafta.my.id; jangan menganggap domain alternatif menyelesaikan integrasi.

- **dokumenproyek.com = etalase Gustafta + produk unik sendiri**: jasa pengurusan dokumen yang dikerjakan MANUSIA (SBU, NIB, SKK, ISO). Jasa manusia TIDAK dijual di Gustafta; produk digital/AI TIDAK di-host di dokumenproyek.

**Why:** transfer produk antar app berisiko konflik data (2 database, nama fitur beda); satu database = satu login = satu kebenaran.

**How to apply:**
- dokumenproyek TIDAK boleh punya database pelanggan/login sendiri — hanya halaman marketing + tombol WA; semua link produk menunjuk langsung ke gustafta.my.id.
- Pembayaran jasa tetap via bayar.dokumenproyek.com (Scalev) — lihat payment-domain-migration.md.
- Halaman jasa manusia di Gustafta (/jasa-dokumen, /jasa-keuangan) menaut ke dokumenproyek.com (ada task antrean untuk ini).
- Ganti nama domain = keputusan merek, ditunda; JANGAN pasang 2 domain untuk 1 app yang sama (SEO kembar + cookie).

# Katalog pusat "Produk" (/produk)

- KEPUTUSAN BOS: satu katalog untuk SEMUA produk BERBAYAR; produk gratis TIDAK tampil di katalog (tetap di halaman fiturnya).
- Kelompok katalog memakai NAMA FITUR yang dikenal konsumen (Produk AI, Ebook & Toolkit, Klinik, CASHFLOW-PBJ, Ruang Simpan, Jasa AI Custom, Jasa Manusia→dokumenproyek.com) agar "tidak kehilangan jejak".
- Halaman lama /produk (builder Paket Bisnis/Modul/Chatbot) dipindah ke /produk-builder; hub baru = client/src/pages/katalog-produk.tsx di /produk. Menu header "Produk AI"→"Produk".
- Nama dipilih "Produk", bukan "Katalog" (bahasa pembeli).
- Kelompok katalog per Agu 2026: Produk AI (2 bentuk: AI Spesialis = 1 agen tanpa orchestrator; AI Claw = tim di bawah 1 orchestrator — pakai istilah ini konsisten), Ebook & Toolkit, Klinik, Ruang Proyek (payung produk; CASHFLOW-PBJ salah satu isinya), Brain Project (jasa pendampingan), Bedah Dokumen, Bimtek SKK (mentoring uji kompetensi), PKB-PUB (e-Learning & exec summary; kepanjangan belum dijelaskan Bos), Ruang Simpan, Jasa AI Custom, Jasa Manusia.
- Harga Klinik DIREVISI naik (arahan Bos, basis: klinik = dialog+upload+perakitan Claw+workroom); Bos yang menyamakan harga produk di dashboard Scalev — sampai itu selesai, harga web vs checkout Scalev bisa beda.

# Rak digital "Ebook & Toolkit"

- Halaman /ebook-toolkit; sumber data tunggal client/src/data/digital-products.ts (harga tetap dari pricing.ts).
- Arah lama dua jenjang (lead gratis + premium) tidak dipakai untuk keluarga SBU/SKK: semua aset bernilai menjadi bagian dari tier berbayar; preview pemasaran boleh publik, tetapi bukan produk/fungsi gratis tanpa batas. Lihat `sbu-skk-product-families.md`.

## Hub "Dokumen Proyek" (Agu 2026)
- Fitur payung layanan jasa manusia di gustafta.my.id: /dokumen-proyek — berisi Jasa Dokumen (/jasa-dokumen), Jasa Keuangan (/jasa-keuangan), dan Sewa Peralatan Konstruksi (perantara, CTA WA rotasi live, TANPA janji stok), plus link keluar ke https://dokumenproyek.com.
- Nav header: item "Jasa Dokumen"+"Jasa Keuangan" digantikan satu item "Dokumen Proyek"; halaman lamanya tetap hidup sebagai sub-halaman.
- "Mitra" dipindah dari nav header ke footer landing (kolom Ekosistem, bersama Peta Jalan).
