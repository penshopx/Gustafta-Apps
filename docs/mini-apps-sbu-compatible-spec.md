# Rancangan Mini Apps SBU yang Kompatibel dengan Gustafta

## Status dan batas pekerjaan

Rancangan saja. Dokumen ini tidak mengubah kode, skema, data, provider AI,
workflow, atau deployment. Tidak ada SQL atau panggilan ke Muse yang dijalankan.

Dokumen ini mengoreksi spesifikasi Mini Apps SBU dan bahan integrasi lanjutannya
berdasarkan arsitektur Gustafta yang ada dan keputusan bahwa status SBU pribadi
bersumber dari Data Master.

## Keputusan rancangan

- Tiga alat SBU tidak memerlukan Muse untuk menghitung kriteria, membuat
  checklist, atau menghitung selisih tanggal. Perhitungan harus deterministik
  dan bersumber dari aturan atau catatan yang dapat diperiksa.
- Jangan memakai model untuk menetapkan kualifikasi, kelengkapan hukum,
  kelayakan perpanjangan, atau tenggat resmi.
- Untuk alat yang menghadap langsung ke pengguna, gunakan pola halaman alat
  Gustafta yang sudah ada. Jangan menganggap `mini_apps` sebagai katalog alat
  mandiri: tabel tersebut mewajibkan `agentId` dan runner AI yang ada berpusat
  pada Project Brain.
- Jika kelak mini apps ini harus menjadi Mini Apps yang melekat pada agen,
  dukungan runner untuk jenis alat dan batas aksesnya harus dirancang serta
  disetujui terpisah. Tipe `checklist` dan `calculator` belum dapat dijalankan
  melalui `/api/mini-app/:id/run`.
- Jangan membuat tabel baru atau memakai nama tabel contoh dari lampiran.
  `docs/sbu-data-master-schema-target.md` tetap menjadi acuan rancangan Data
  Master; istilah tabel referensi di dalamnya bersifat konseptual sampai ada
  keputusan migrasi tersendiri.
- Tidak ada data pribadi atau dokumen pengguna yang dikirim ke provider AI
  dalam rancangan ini. Integrasi provider memerlukan persetujuan dan tinjauan
  pemrosesan data tersendiri.

## Batas terhadap rancangan awal

1. Lampiran pertama menyebut Muse sebagai “otak” semua Mini Apps, tetapi
   elaborasi berikutnya menyarankan kalkulator dan checklist tanpa Muse.
   Rancangan ini memilih proses deterministik untuk ketiga alat SBU.
2. Contoh kualifikasi tidak konsisten: satu contoh menyebut Menengah dengan
   modal Rp500 juta, sementara tabel kriteria di lampiran menyatakan modal
   Menengah mulai Rp10 miliar. Batas nilai dan jumlah tenaga pada contoh juga
   perlu ditinjau terhadap sumber resmi yang berlaku. Tidak ada angka tersebut
   yang boleh dijadikan aturan aplikasi sebelum tinjauan sumber.
3. `daftar_dokumen_wajib`, `cari_subklasifikasi`, dan
   `cek_masa_berlaku_sbu_backend` dari lampiran tidak ditemukan sebagai sumber
   atau helper yang dapat digunakan di kode saat ini. Jangan membuat klaim bahwa
   fungsi itu sudah tersedia.
4. Contoh `sbu`, `pengajuan_sbu`, `pengalaman_kerja`, dan endpoint JWT terpisah
   bukan representasi struktur akun Gustafta. Jangan membuat salinan Portal,
   login kedua, atau menerima `user_id` dari browser/model.
5. Persentase kelengkapan, syarat pengalaman, tenggat H-30/H-20/H-15, status
   “Bisa diajukan”, klaim resmi, dan target konversi dalam lampiran belum
   didukung sumber terverifikasi. Hapus dari versi awal atau tandai belum
   tersedia.
6. Unduhan PDF atau tautan berbagi tidak wajib untuk versi awal. Tautan berbagi
   publik berisiko membuka informasi perusahaan; fitur tersebut memerlukan
   kontrol akses, masa berlaku, dan persetujuan tersendiri.
7. Nilai contoh pada layar dan funnel—misalnya “Menengah”, 11 dokumen, 2
   pengalaman terverifikasi, kesiapan 50%, atau waktu proses di bawah 500 ms—
   hanya ilustrasi. Jangan seed atau tampilkan sebagai hasil pengguna nyata.
   Klaim auto-prefill dari alat publik ke formulir pengajuan juga belum terbukti
   tersedia dan tidak boleh diasumsikan.

## Audit spesifikasi API Mini Apps

Dokumen endpoint yang dilampirkan adalah usulan kontrak, bukan bukti bahwa host,
route, autentikasi, cache, atau layanan eksternalnya sudah tersedia.

- `https://api.gustafta.my.id/v1/mini-apps` belum diverifikasi sebagai host API
  aktif. Jangan menautkan frontend atau menjanjikan URL ini; gunakan pola route
  same-origin Gustafta yang telah diverifikasi ketika implementasi disetujui.
- Contoh JWT Bearer terpisah tidak cocok dengan sesi autentikasi Gustafta.
  Endpoint personal harus memakai middleware sesi dan mengambil identitas dari
  sesi server, bukan menerima token atau `user_id` yang dikirim klien.
- Kontrak export bertentangan dengan keputusan tidak menyimpan input kalkulator:
  `result_id` berumur 24 jam membutuhkan penyimpanan, dan endpoint tanpa login
  dapat membocorkan data melalui ID yang ditebak, dicatat, atau dibagikan.
  Export tidak termasuk versi awal. Jika kelak disetujui, tetapkan kepemilikan
  sesi/akun atau token unduhan bertanda tangan dan berumur pendek, serta jangan
  memasukkan hasil personal ke cache publik.
- Batas 30 request per IP dan 100 per pengguna adalah target yang belum
  diimplementasikan. Jika kelak diterapkan pada lebih dari satu proses,
  penghitung harus memakai penyimpanan bersama; jangan mengandalkan `Map`
  lokal atau menganggap Redis tersedia.
- Respons `MODEL_UNAVAILABLE` dan tes Muse timeout bertentangan dengan rancangan
  deterministik tanpa Muse. Kegagalan membaca katalog atau Data Master harus
  dilaporkan sebagai kegagalan sumber yang jelas, bukan respons model atau
  fallback mentah yang tampak seperti hasil sukses.
- Cache checklist satu jam harus mengikuti versi dan tanggal berlaku katalog
  agar perubahan persyaratan tidak menyajikan data lama. Redis bukan dependensi
  yang telah dikonfirmasi; caching bukan syarat versi awal.
- `result_id`, request ID, header rate limit, dan format amplop `status/data`
  adalah bagian usulan. Selaraskan dengan pola API Gustafta saat implementasi;
  jangan menambahkan kontrak publik kedua tanpa kebutuhan dan persetujuan.
- Uji keamanan yang menyebut sanitasi XSS sebaiknya memastikan validasi input
  dan encoding saat output, bukan mengubah data masukan secara membabi buta.
  Pengujian akses harus membuktikan isolasi akun memakai sesi Gustafta yang
  sebenarnya. Jangan mencatat token, data perusahaan, atau isi input sensitif.
- Estimasi sepuluh hari kerja adalah perkiraan penulis lampiran, bukan komitmen
  jadwal atau bukti kesiapan implementasi.

## Audit wireframe visual Mini Apps

- Palet revisi menukar fungsi oranye: tombol utama `#EA580C` dengan teks putih
  berkontras 3,56:1 dan hover `#F97316` berkontras 2,80:1; keduanya masih di
  bawah target 4,5:1 untuk teks biasa. Hint baru `#6B7280` di atas putih
  berkontras 4,83:1 dan memenuhi target tersebut. Verifikasi seluruh pasangan
  teks, badge, tombol, dan status sebelum implementasi.
- Oranye sebagai warna dominan juga berbeda dari arah visual yang diinginkan
  untuk halaman pengguna: dasar gelap/hitam dengan biru muda berkontras tinggi.
  Jangan mengunci palet ini sebagai design system seluruh Gustafta; review
  terhadap token dan identitas produk yang berlaku terlebih dahulu.
- Wireframe kalkulator mengulang angka, skor 100%, rekomendasi K3/Menengah,
  klaim “memenuhi/tidak memenuhi”, dan tautan unduhan PDF. Itu data ilustrasi,
  bukan keluaran yang boleh ditampilkan sebelum aturan resmi diverifikasi;
  PDF juga belum termasuk versi awal.
- Revisi form menambah nilai proyek, tenaga terampil, serta pengalaman sebagai
  input wajib, tetapi aturan di lampiran tidak menggunakan semuanya secara
  konsisten. Jangan menyatakan semua input sebagai syarat atau menghitung
  rekomendasi/“bisa naik ke” sampai setiap field dan batasnya punya sumber resmi
  yang telah ditinjau. Pesan bahwa informasi berdasarkan Permen PU 6/2025 juga
  tidak boleh dipakai sebelum rujukan pasal dan keberlakuannya diverifikasi.
- Wireframe checklist menampilkan kesiapan 45%, 5 dari 11 berkas “sudah siap”,
  serta daftar berkas seolah ditemukan. Checkbox lokal tidak memeriksa Ruang
  Simpan. Jangan menampilkan persentase, status berkas, atau jumlah dokumen
  seolah bersumber dari akun/katalog nyata. Revisi menyebut checklist “sudah
  diimplementasikan”, tetapi lampiran bukan bukti implementasi; status, format
  PDF, batas 20 MB, dan kelengkapan tetap perlu ditentukan dari sumber dan
  perilaku aplikasi yang benar-benar tersedia.
- Wireframe simulator menampilkan status “bisa diajukan/mendesak/habis”, angka
  ambang 60/30/0 hari, rencana H-30/H-20/H-10, dan reminder H-30/H-14/H-7.
  Klaim bahwa pengguna tidak bisa ikut tender, harus mengajukan baru, atau
  kontrak berjalan akan bermasalah juga belum didukung sumber yang disetujui.
  Gunakan hanya tanggal Data Master sebagai catatan, tanpa status hukum,
  persentase kesiapan, tenggat, atau rekomendasi pengajuan.
- Revisi menambah tanggal terbit, “sisa hari”, progress waktu/kelengkapan,
  dokumen yang dianggap ada atau kurang, pengalaman terverifikasi, dan tombol
  “Tandai Selesai”. Semua memerlukan sumber per akun dan aturan penyimpanan
  yang belum ditetapkan. “SBU habis berarti wajib ajukan baru” dan klaim proses
  15 hari kerja adalah klaim hukum/proses yang perlu sumber resmi; jangan
  tampilkan sebagai petunjuk pasti. Kartu tindakan tidak boleh mengubah data
  tanpa desain izin, persistensi, dan audit yang disetujui.
- Reminder email/WhatsApp memerlukan persetujuan penerima, aturan berhenti,
  sumber tanggal yang sah, serta integrasi pengiriman yang disetujui. Ini bukan
  bagian dari wireframe versi awal dan tidak boleh dijadwalkan atau dikirim.
- Bagian Brain Proyek memperluas ruang lingkup ke data proyek, dokumen kontrak,
  hasil Bedah Dokumen, pengingat SKK/asuransi, dan aksi hapus. Itu bukan bagian
  dari tiga Mini Apps SBU; setiap tampilan perlu akses per pemilik, sumber data,
  dan alur penghapusan yang dirancang terpisah. Contoh nama, progres, isi
  ringkasan, poin kritis, tanggal, dan tenggat tidak boleh dianggap data nyata.
- Wireframe responsif/mobile tidak menjadi pekerjaan implementasi sekarang:
  prioritas proyek tetap desktop/web dan pekerjaan mobile masih ditunda.
- Revisi memperluas rancangan menjadi sistem design lintas semua Mini Apps,
  header/footer portal, notifikasi sukses, animasi, aset, dan template Canva
  untuk pipeline marketing. Itu cakupan produk/desain yang lebih luas dari tiga
  Mini Apps SBU; klaim lintas-platform dan materi marketing harus dipisahkan
  serta disetujui, bukan ikut dianggap siap dari wireframe ini. Contoh notifikasi
  “Pendaftaran berhasil” dengan nomor BIMTEK tidak cocok dengan alat SBU.
- Gerakan shake, lift, dan shimmer perlu menghormati preferensi
  `prefers-reduced-motion`; fokus keyboard dan label/status form juga belum
  dispesifikasikan lengkap. Daftar Definition of Done dan tabel “✅ Lengkap”
  adalah klaim penulis, bukan bukti aset, implementasi, atau verifikasi selesai.

## Audit Bagian 3 — Integrasi WhatsApp

Rancangan ini merupakan proposal kanal baru, bukan bukti bot Mini Apps sudah
tersedia. Aplikasi saat ini memiliki integrasi WhatsApp per agen melalui Fonnte
dan webhook yang juga mengenali format Meta; helper pengiriman umum memakai
Fonnte. Pencarian skema/kode tidak menemukan tabel mapping akun WhatsApp,
token login dari WhatsApp, atau worker notifikasi Mini Apps yang diusulkan.
Jangan anggap integrasi chat per agen sebagai identitas akun Gustafta.

- **Jangan buat login kedua atau JWT dari URL.** Contoh `ref=user_id` bersama
  `session` di query string mengekspos identitas dan bearer token melalui
  riwayat browser, log, analitik, atau perujuk. Jangan membuat JWT baru dari
  `ref`; pertahankan sesi cookie Gustafta. Jika kelak ada handoff, gunakan
  tantangan sekali pakai yang singkat masa berlakunya, terikat pada akun dan
  permintaan yang sudah diautentikasi, lalu konsumsi secara atomik. QR scan
  tidak otomatis membuktikan kepemilikan akun.
- **Pautkan nomor dengan sesi akun yang sudah ada.** OTP email yang diminta
  lewat WhatsApp dan tabel mapping baru belum mendefinisikan verifikasi,
  pengambilalihan nomor, perubahan nomor, percobaan ulang, batas percobaan,
  atau pemulihan akun. OTP WhatsApp untuk login/registrasi yang sudah ada bukan
  persetujuan terpisah untuk notifikasi pemasaran atau pesan proaktif.
- **Validasi webhook masuk sebelum diproses.** Contoh memverifikasi GET
  challenge, tetapi tidak menunjukkan autentikasi/signature untuk POST.
  Verifikasi harus mengikuti mekanisme provider yang dipilih. Balasan HTTP 200
  sebelum pekerjaan dipersistenkan dapat menghilangkan pesan jika proses mati;
  deduplikasi dalam `Set` lokal juga tidak menjamin idempotensi lintas restart
  atau replika. Jangan mengandalkan cooldown memori untuk pesan penting.
- **Jangan catat payload atau nomor mentah.** Contoh menyimpan semua percakapan
  beserta nomor telepon dan mencetak seluruh payload/provider response. Jalur
  webhook per agen yang ada saat ini juga mencatat payload masuk lengkap.
  Rancangan baru harus menentukan minimisasi data, redaksi log, retensi,
  pembatasan akses, penghapusan, dan tujuan pemrosesan sebelum menyimpan chat.
  Pernyataan “dienkripsi at-rest” belum didukung rancangan kunci atau kontrol.
- **Pisahkan izin baca dari izin kirim.** Endpoint kirim dan klasifikasi intent
  tidak boleh memberi kemampuan mengirim pesan hanya dari nomor atau teks
  bebas. Permintaan konsultasi, perubahan, dan pengajuan harus menggunakan
  alur konfirmasi yang sesuai; intent hasil pencocokan kata atau Muse tidak
  pernah menjadi otorisasi. Jangan kirim ringkasan SBU, dokumen, atau data
  perusahaan ke WhatsApp tanpa opt-in untuk tujuan tersebut dan isi yang
  dibatasi.
- **Tautan publik hasil harus ditunda.** Share card menyimpan `user_id`,
  kualifikasi, skor, dan URL publik tanpa masa berlaku, pencabutan, cakupan
  penerima, atau persetujuan yang dirancang. Jangan membuat hasil pribadi dapat
  dibuka atau diteruskan dengan tautan permanen; fitur berbagi tidak termasuk
  tahap awal.
- **Perbaiki rancangan opt-out sebelum dipakai.** Contoh
  `pesan.toLowerCase() in ['stop', ...]` tidak menguji keanggotaan array,
  sehingga perintah berhenti tidak akan dikenali seperti yang dimaksud.
  Pencocokan harus eksplisit dan ternormalisasi; status berhenti harus memblokir
  semua job proaktif, dan aktivasi kembali memerlukan persetujuan yang jelas.
- **Jadwal notifikasi belum aman/idempoten.** Query harian memilih seluruh
  rentang 0–30 hari, bukan hanya H-30/H-7/H-1; tidak ada deduplikasi per
  pengguna, dokumen, dan tanggal kirim, serta query tidak memfilter opt-out.
  Zona waktu database dan hitung tanggal juga belum ditetapkan. Jika kelak
  disetujui, worker perlu klaim/idempotensi lintas replika, retry yang aman,
  dan pencatatan hasil kirim yang benar; jangan menjalankan cron contoh.
- **Pilih satu jalur provider dan verifikasi kontraknya.** Proposal memakai
  WhatsApp Cloud API langsung, sedangkan jalur kirim yang tersedia memakai
  Fonnte dan integrasi per agen. Keputusan provider, nomor bisnis, webhook,
  izin, template, callback status, serta penanganan kegagalan belum dibuat.
  Endpoint, format tombol/list, batas pesan, jendela percakapan, versi Graph
  API, kategori template, dan harga adalah klaim yang perlu diverifikasi
  terhadap dokumentasi dan akun provider saat persetujuan dilakukan; tabel
  biaya 2026 bukan dasar anggaran.
- **Klaim kemampuan dan uji masih ilustratif.** Alat cek SBU/SKK, kelengkapan,
  subklasifikasi, konsultasi, template Meta, deep link Mini Apps, dan worker
  belum dibuktikan tersedia sebagai satu alur. Uji yang menyatakan 10 pesan
  masuk selalu dibalas bertentangan dengan rate limit, sedangkan “7 skenario
  lulus”, 100 chat serentak, roadmap delapan minggu, serta status ✅ pada
  ringkasan bukan hasil pengujian atau komitmen yang telah disetujui.

## Audit Bagian 4 — Strategi Peluncuran

Bagian ini adalah usulan bisnis dan operasional, bukan persetujuan untuk merilis,
mengeluarkan biaya, menghubungi pengguna, merekrut, atau menjalankan layanan di
Render.

- **Deployment tetap ditunda.** Fase 0 mensyaratkan Render Web Service,
  PostgreSQL, worker, domain, dan HTTPS aktif; tetapi pemilik meminta deployment
  Render dipending. Tidak ada staging, database Render, atau worker baru yang
  boleh dinyalakan berdasarkan checklist ini. Status setiap item harus
  diverifikasi ulang sebelum fase apa pun disetujui.
- **Status fitur belum terbukti.** Tabel fase menulis MultiClaw dan tiga Mini
  Apps “✅ Aktif”, serta menganggap Brain Proyek, portal, dan SBUClaw siap
  dipakai. Itu tidak membuktikan versi Mini Apps SBU pada rancangan ini sudah
  dibuat atau diuji. Kontrak sesi/JWT dan klaim “kode siap deploy” juga tidak
  cocok dengan arsitektur aplikasi yang ada; gunakan sesi Gustafta dan jangan
  menyatakan siap rilis dari lampiran.
- **Gerbang peluncuran harus tetap keputusan manusia.** “Public launch otomatis”
  setelah ambang metrik terpenuhi tidak dapat menggantikan persetujuan pemilik,
  kesiapan sumber hukum, keamanan, privasi, dukungan, dan target deployment.
  Tidak boleh ada publikasi atau perpindahan fase otomatis berdasarkan metrik.
- **Model monetisasi bertentangan dengan aturan produk.** Usulan freemium
  permanen, dua Mini Apps gratis, Brain Proyek/Bedah Dokumen Rp50.000 per bulan,
  serta Enterprise Rp500.000 per perusahaan tidak selaras dengan model
  Gustafta yang berlaku: tidak ada tier gratis permanen, harga lisensi/setup
  terpisah dari tier bulanan Starter–Enterprise, dan hak Mini Apps mengikuti
  tier. White-label juga telah dihapus dari penawaran karena belum siap.
  Jangan memilih Model A/B/C atau memakai harga/margin pada proyeksi tanpa
  keputusan pemilik dan pencocokan ke sumber harga resmi aplikasi.
- **Target dan proyeksi belum punya dasar ukur.** Target pengguna berubah antara
  2.000, 5.000, dan 10.000; jadwal fase, “6 bulan setelah launch”, dan proyeksi
  pendapatan/biaya tidak dijelaskan asumsi akuisisi, konversi, harga, retensi,
  atau kapasitas layanan. Target 100 waitlist dan 50 beta juga tujuan, bukan
  hasil. Metrik perlu definisi denominator, event, periode, privasi, sumber,
  ambang keputusan, dan sampel yang layak sebelum dipakai sebagai syarat naik
  fase.
- **Angka biaya dan komitmen bukan anggaran.** Belanja iklan Rp3–8 juta,
  biaya operasi Rp11–15 juta, bug bounty Rp100.000, harga vendor, rekrutmen
  konsultan/tim, fundraising Rp1–10 miliar, dan target ROI/break-even belum
  disetujui atau dihitung dari data aktual. Jangan membeli layanan, menjanjikan
  pembayaran/hadiah, merekrut, menggalang dana, atau mengaktifkan iklan dari
  proyeksi ini.
- **Perekrutan beta dan pemasaran perlu izin terpisah.** Daftar kontak jaringan,
  peserta Bimtek, grup WhatsApp, Zoom, email, Google Form, dan testimoni publik
  memproses atau membuka data orang lain. Tentukan opt-in, tujuan, retensi,
  pihak penerima, penghapusan, serta izin publikasi testimoni; jangan menambah
  peserta ke grup atau memakai ulang data kontak tanpa persetujuan.
- **Analitik dan dukungan perlu batas data.** Log chat, pertanyaan SBU, field
  drop-off, dokumen, tiket, error tracking, dan rekaman sesi onboarding dapat
  memuat data bisnis/pribadi. PostHog, Sentry, LogRocket, Google Form, Loom,
  Canny, Metabase, dan vendor lain bukan otomatis aman atau disetujui. Tetapkan
  data yang dilarang dikirim, masking, masa simpan, akses, dan konfigurasi
  privasi sebelum mengaktifkan alat atau menampilkan dashboard sampel.
- **Konten, testimoni, dan mitra butuh gerbang manusia.** Klaim regulasi harus
  memakai sumber resmi yang sudah ditinjau; setiap materi pemasaran tetap
  memerlukan persetujuan pemilik sebelum terbit. Testimoni tidak boleh
  dipublikasikan hanya karena terkumpul. LSBU, asosiasi, kampus, media, dan
  komunitas yang disebut adalah calon pihak, bukan mitra yang telah menyetujui.
- **Rencana tim dan fitur memperluas scope.** Marketplace tenaga ahli/material,
  API publik, Claw tambahan, layanan white-label, kalkulator denda, perekrutan
  sembilan orang, dan fundraising memerlukan roadmap, biaya, keamanan, serta
  keputusan produk masing-masing; bukan prasyarat atau komitmen dari rancangan
  Mini Apps SBU.
- **Dashboard berisi angka contoh, bukan data aktual.** Nilai 2.847 pengguna,
  MAU, chat, tiket, error, NPS, biaya, MRR, burn rate, dan runway harus diberi
  label mockup. Jangan menyalin atau menampilkannya sebagai metrik Gustafta.
- **Ringkasan kesiapan menutup keputusan yang masih terbuka.** Pernyataan
  “seluruh rangkaian perencanaan selesai”, “dokumentasi siap diserahkan”, dan
  “tim tidak perlu bertanya ulang” bertentangan dengan spesifikasi yang masih
  menunggu validasi legal/sumber, keputusan monetisasi, batas data, kesiapan
  fitur, dan persetujuan deployment. Status “✅” di tabel bukan bukti
  persetujuan atau penyelesaian.

## Audit Halaman Produk dan Store

Tiga lampiran ini adalah draf copy dan rancangan katalog; bukan bukti bahwa fitur,
klaim, harga, atau kebijakan yang disebut sudah tersedia atau disetujui.

- **Identitas “Muse AI” perlu diselaraskan.** Arsitektur Gustafta saat ini
  membedakan model yang merancang prompt dari provider untuk chat harian melalui
  router. Lampiran belum mengidentifikasi layanan bernama Muse yang benar-benar
  menjadi runtime produk. Jangan menulis “Ditenagai Muse AI” atau mengaitkan
  semua tindakan dengan Muse sebelum nama, peran, dan kemampuan implementasinya
  dipastikan.
- **Copy fitur menyatakan kemampuan yang belum dibuktikan.** Pembacaan data akun
  real-time, seluruh tool-use MultiClaw, rekomendasi checklist, denda, lacak
  progres, pengingat proaktif, konsultasi video, dan alur beli-ke-fulfillment
  harus dipetakan ke endpoint dan pengalaman yang benar-benar tersedia. Klaim
  “1 juta token”, “100+ halaman”, “instan/3 menit”, dan “akurasi maksimal” tidak
  boleh dipakai tanpa batas produk serta hasil uji yang mewakili penggunaan
  nyata. Bedah Dokumen yang ada memakai provider Gustafta dan memiliki batas
  ekstraksi; ia bukan pembacaan tanpa batas oleh Muse.
- **Jangan menjanjikan fakta regulasi tanpa cakupan sumber.** Permen PU 6/2025
  tidak otomatis menjadi dasar bagi semua produk, layanan, SKK, proyek, kontrak,
  dan isi katalog. Tampilkan rujukan yang tepat hanya setelah sumber primer,
  pasal, versi, dan ruang lingkup tiap klaim ditinjau. Hindari klaim “anti-
  halusinasi” sebagai jaminan mutlak; jelaskan batas sumber dan kapan hasil
  belum cukup.
- **Klaim keamanan dan AI perlu bukti serta batas yang jelas.** “Data
  terenkripsi”, “tidak digunakan untuk training”, “Contributor dimatikan”,
  “data aman”, “tidak mengakses data pengguna lain”, dan “Anti-IDOR” adalah
  klaim teknis/kebijakan yang perlu dibuktikan untuk jalur, penyimpanan, dan
  provider terkait. Jangan menyimpulkan pengaturan provider tertentu berlaku ke
  seluruh aplikasi. Hindari menampilkan isi, pertanyaan, atau dokumen privat
  dalam demo publik; rate limit berdasarkan IP saja bukan pengganti kontrol
  biaya, penyalahgunaan, dan pembatasan sumber.
- **Copy pelanggan mengikuti istilah produk Gustafta.** Jangan menyebut fitur
  customer-facing sebagai “chatbot”; gunakan “Asisten AI” atau “AI Specialist”
  sesuai konteks. Landing “produk AI”, Store, dan katalog perlu membedakan
  produk/layanan dengan tier langganan platform, bukan membuat skema harga baru.
- **Harga dan penawaran belum disetujui.** Rp50.000 per dokumen, Rp250.000 per
  sesi, Rp150.000 per Bimtek, paket Enterprise contoh, serta “Mini Apps dasar
  gratis” tidak boleh diterbitkan sebagai harga atau ketersediaan resmi.
  Pencocokannya harus ke sumber harga/produk yang berlaku, hak akses tier, dan
  alur pembayaran/fulfillment yang sudah ada. “Gratis” juga tidak boleh dibaca
  sebagai tier gratis permanen.
- **Ada benturan dengan katalog dan pembayaran yang berjalan.** Aplikasi sudah
  memiliki `/store` dan `/store/katalog`, `storeProducts`, `storeOrders`, jalur
  pembayaran Scalev, serta pemetaan produk. Jangan membuat tabel `products`,
  `orders`, atau `service_credits` paralel atau memilih Midtrans/Xendit dari
  contoh ini tanpa desain migrasi dan keputusan pembayaran tersendiri.
  Deployment Render tetap pending; webhook baru atau layanan tambahan tidak
  boleh diaktifkan dari blueprint ini.
- **Jangan mempercayai konteks produk kiriman browser.** Deep link boleh membawa
  slug/ID produk untuk navigasi, tetapi harga, hak akses, dan konteks terpercaya
  harus diambil ulang dari katalog server. `initial_message` atau `product_context`
  dari klien tidak boleh menjadi instruksi tepercaya atau membuka akses data
  pengguna.
- **Kebijakan layanan belum menjadi copy final.** Garansi revisi, refund,
  pembatalan H-1, rekaman sesi, rekaman dan ringkasan email, konsultasi oleh
  “ahli bersertifikat”, serta hasil yang “diverifikasi” perlu dasar operasional,
  kompetensi, persetujuan, dan kebijakan tertulis. Rekaman sesi khususnya
  memerlukan pemberitahuan, persetujuan, akses, dan masa simpan yang jelas.
- **CTA dan data terstruktur bisa menyesatkan.** `SoftwareApplication` dengan
  harga `0`, “Daftar Akun Gratis”, atau CTA yang langsung memulai trial tidak
  cocok bila tidak ada penawaran tersebut dan funnel resmi mewajibkan Blueprint
  serta Starter Kit. Jangan memasang harga nol/schema Offer atau UTM sebelum
  status penawaran dan analitik disetujui; hindari menaruh data sensitif di URL.
- **Jalur Store membutuhkan gerbang manusia dan status pembayaran yang sah.**
  Redirect login, pembayaran sukses, atau halaman konfirmasi bukan bukti order
  telah dibayar. Hak akses/kredit hanya boleh diberikan oleh pemrosesan order
  terverifikasi yang idempoten, bukan oleh klien atau halaman kembali. Alur
  pembelian untuk konsultasi, Bimtek, dan Bedah Dokumen juga berbeda; jangan
  menganggap satu jenis kredit otomatis memenuhi ketiganya.
- **Jangan mengklaim integrasi UI yang belum ada.** Sidebar MultiClaw dengan
  konteks produk, pencarian katalog, filter, empty state, CTA dan tracking perlu
  diuji pada rute serta komponen yang benar-benar berjalan. Checklist selesai
  pada lampiran adalah kriteria usulan, bukan hasil implementasi atau verifikasi.

## Aturan bersama

- **Asal data harus terlihat.** Bedakan catatan Data Master pribadi dengan
  referensi peraturan yang telah ditinjau. Catatan Data Master bukan verifikasi
  langsung dari Portal SBU, SIJK, OSS, atau LPJK.
- **Jangan menyimpulkan data yang kosong.** Tanggal, status, dokumen, atau
  persyaratan yang tidak tersedia harus ditampilkan sebagai “belum tersedia”
  atau “belum cukup data”.
- **Identitas berasal dari sesi.** Alat personal membaca akun dari sesi
  terautentikasi di backend. `user_id` bukan field input dari pengguna, prompt,
  atau tool call model.
- **Baca-saja untuk tahap awal.** Alat tidak mengajukan permohonan, mengubah
  status SBU, menandai dokumen sah, mengunggah berkas, atau menghapus data.
- **Sumber yang belum disahkan gagal tertutup.** Jika versi aturan yang sesuai
  belum tersedia, jangan gunakan tabel contoh, angka dari prompt, atau fallback
  model untuk menghasilkan jawaban seolah-olah resmi.
- **Simpan seminimal mungkin.** Form kalkulator publik tidak disimpan. Checklist
  hanya disimpan jika ada persetujuan produk dan autentikasi yang sesuai.

## Mini App 1 — Perkiraan kecocokan kualifikasi

### Tujuan

Memberi perkiraan awal berdasarkan masukan pengguna dan versi kriteria yang
telah ditinjau. Hasil bukan penetapan kualifikasi, keputusan LSBU, atau nasihat
hukum.

### Input dan proses

- Bidang input ditentukan hanya dari kriteria resmi yang telah diverifikasi;
  jangan mengunci field atau angka yang belum dipastikan.
- Validasi tipe, rentang, nilai kosong, serta batas antarjenjang di backend.
- Mesin aturan deterministik membandingkan input dengan satu versi kriteria.
- Bila sumber atau input tidak cukup, hasilnya “Belum cukup data”; jangan
  meminta Muse memilih jenjang.
- Jangan menyimpan input atau mengirimkannya ke provider AI secara bawaan.

### Hasil

- Perkiraan kecocokan atau “Belum cukup data”.
- Syarat yang belum dapat dicocokkan, tanpa menyebutnya sebagai pelanggaran.
- Asal dan versi kriteria beserta tanggal tinjau.
- Penjelasan bahwa hasil bersifat indikatif dan perlu verifikasi pada proses
  resmi.

### Yang tidak termasuk

- Rekomendasi naik jenjang, strategi perubahan badan usaha, atau putusan
  “memenuhi/tidak memenuhi” yang mengikat.
- Angka modal, tenaga, nilai proyek, dan pasal sebelum sumbernya diperiksa.
- Interpretasi kasus khusus oleh Muse.

### Audit kode kalkulator pada lampiran

- Batas bersebelahan tumpang tindih jika kedua ujung dianggap inklusif:
  Rp200 juta (K1/K2), Rp500 juta (K2/K3), Rp10 miliar (K3/Menengah), dan
  Rp50 miliar (Menengah/Besar). Sumber aturan harus menentukan batas yang tepat
  sebelum interval dapat dipakai.
- Teks menyebut modal Besar `> Rp50 miliar` dan tenaga ahli `>5`, tetapi objek
  kriteria memakai `modal_min: 50_000_000_000` dan
  `tenaga_ahli_min: 5`. Perbedaan `>` dan `>=` belum diselesaikan.
- Form meminta tenaga terampil dan pengalaman proyek, tetapi kriteria yang
  dikirim tidak memakainya. Contoh hasil juga menyatakan modal Rp500 juta cukup
  untuk Menengah, padahal tabel kriteria di lampiran menyebut minimum
  Rp10 miliar.
- `validasiInput`, `cekKriteria`, dan `kumpulkanKekurangan` tidak disertakan,
  sehingga validasi, perlakuan nilai kosong, dan hasil batas belum dapat
  diperiksa.
- Mengambil hasil pertama setelah mengurutkan aturan hanya aman jika semua
  kriteria dan batas sudah benar serta tidak tumpang tindih. “Data tidak cukup”
  juga tidak boleh dipakai untuk menyamarkan “tidak ada kategori yang cocok”.
- Mockup warna hijau dan teks “Memenuhi” tidak boleh dipakai sebelum kalkulasi
  berbasis kriteria yang ditinjau; CTA pengajuan juga harus menunjuk route
  nyata yang telah diverifikasi.

## Mini App 2 — Checklist persiapan dokumen

### Tujuan

Menampilkan daftar persiapan berdasarkan jenis permohonan dan kriteria yang
dipilih, menggunakan katalog referensi yang memiliki sumber dan versi.

### Sumber dan proses

- Belum ada tabel aplikasi `daftar_dokumen_wajib` yang terverifikasi. Sumber
  persyaratan harus ditetapkan dan ditinjau sebelum alat ini dianggap siap.
- Katalog referensi harus membedakan jenis permohonan, cakupan kualifikasi,
  subklasifikasi bila relevan, sumber aturan, tanggal berlaku, serta tanggal
  tinjau.
- Tanpa katalog yang cocok dan masih berlaku, tampilkan bahwa checklist belum
  tersedia untuk kombinasi tersebut.
- Tidak menggunakan Muse untuk membuat atau melengkapi daftar dokumen.

### Perilaku checklist

- Versi publik hanya menampilkan daftar persiapan umum; tidak membaca berkas
  akun.
- Untuk pengguna login, pencocokan berkas hanya menggunakan ID berkas Ruang
  Simpan dan pemeriksaan kepemilikan di backend.
- Status yang diperbolehkan: `belum_diperiksa`, `berkas_ditemukan`,
  `belum_ditemukan`, atau `perlu_tinjauan_pengguna`.
- “Berkas ditemukan” tidak berarti dokumen sah, lengkap, diterima, atau memenuhi
  syarat. Hindari persentase kelengkapan dan tenggat yang belum ditinjau.
- Penyimpanan checklist pribadi bukan bagian dari versi awal.

### Audit kode dan mockup checklist pada lampiran

- Query menerima `subklasifikasi`, tetapi tidak memakainya dalam query utama.
  Fungsi `getDokumenSpesifikSubklasifikasi` juga belum disediakan.
- `pool` dan sumber `daftar_dokumen_wajib` belum terbukti tersedia. Semua baris
  dipaksa menjadi `wajib: true`, sedangkan catatan audit diterapkan dengan
  aturan generik; keduanya perlu berasal dari katalog yang ditinjau.
- Penggabungan daftar tidak menghapus duplikasi sebelum menghitung
  `total_dokumen`. Kategori, status wajib, dan jumlah 11 pada mockup tidak
  boleh dianggap sebagai data aturan.
- Dropdown KBLI dan CTA `/portal/sbu/ajukan` belum dibuktikan tersambung ke
  katalog atau route yang aktif. Jangan mengirim parameter atau link seolah
  alurnya sudah tersedia.

### Audit implementasi lengkap yang dilampirkan

- Contoh router memakai CommonJS, Express 4, `pg.Pool`, Joi, dan `server.js`
  terpisah. Gustafta memakai Express 5, TypeScript, Drizzle, dan registrasi
  route aplikasi yang ada. Jangan menyalin setup server atau membuka koneksi DB
  kedua; bila disetujui kelak, sesuaikan dengan pola aplikasi yang berjalan.
- Query memang memakai parameter SQL, tetapi tetap hanya memfilter
  `jenis_permohonan` dan `kualifikasi`; `subklasifikasi` tidak memengaruhi
  hasil. Tabel dan kolom katalog juga belum terverifikasi di aplikasi.
- Hasil kosong diberi arti “kombinasi tidak ada”. Itu tidak membedakan kombinasi
  yang memang tidak berlaku dari katalog kosong, belum tersedia, atau gagal
  disiapkan. Jangan menyatakan kombinasi tidak valid tanpa sumber katalog yang
  diketahui siap dan berlaku.
- `wajib: true`, format `PDF`, ukuran maksimal 10/20 MB, dan catatan audit
  dibentuk dari nilai hardcode, bukan metadata per dokumen yang terverifikasi.
  Jangan menampilkannya sebagai persyaratan resmi atau aturan unggah Gustafta.
- Handler mencatat seluruh `req.body` ke log. Batasi log ke ID permintaan,
  hasil, dan durasi; jangan simpan input pengguna mentah atau rincian yang dapat
  memuat data sensitif.
- Frontend membangun `innerHTML` dari nama kategori, nama dokumen, dan catatan
  respons API. Nilai tersebut harus diperlakukan sebagai teks tak tepercaya;
  gunakan rendering teks aman agar konten katalog tidak menjadi XSS.
- Checkbox hanya berada di browser dan tidak terhubung ke berkas Ruang Simpan,
  status unggah, ataupun penyimpanan checklist. Label aksesibel dan ID checkbox
  juga belum dijamin unik. Jika dipertahankan, jelaskan sebagai catatan lokal
  pengguna—bukan bukti dokumen ditemukan atau sudah memenuhi syarat.
- `result_id` hanya potongan delapan karakter dari UUID permintaan dan tidak
  disimpan. Route export selalu mengembalikan `501`; tombol UI juga dinonaktifkan.
  Hapus klaim export/ID hasil dari versi awal, dan jangan memperlakukan ID
  tersebut sebagai token akses.
- Klaim “wajib”, sumber “Permen PU 6/2025”, 11 dokumen, lima kategori, dan
  proses “30 detik” belum didukung katalog bersumber/berversi atau pengukuran.
  Contoh cURL/browser yang mengharapkan data tersebut adalah skenario ilustratif,
  bukan hasil pengujian aplikasi.
- Klaim “siap deploy ke Render” bertentangan dengan keputusan pemilik bahwa
  deploy Render masih ditunda. Lampiran tidak memberi izin untuk mengubah target
  hosting atau melakukan deployment.

## Mini App 3 — Pengingat masa berlaku SBU

### Tujuan

Menampilkan catatan masa berlaku SBU yang tersimpan di Data Master dan
pengingat kalender sederhana. Alat ini tidak menentukan kesiapan atau hak
pengguna untuk memperpanjang SBU.

### Sumber dan akses

- Baca data perusahaan dari `bujk_data` milik akun yang sedang login, sesuai
  acuan `docs/sbu-data-master-schema-target.md`.
- Backend memperoleh identitas dari sesi dan membatasi query ke pemilik data.
- Gunakan hanya tanggal `masaBerlakuSbu` yang ada dan lolos validasi.
- Jangan mencari data dari Portal atau membuat salinan tabel status/pengajuan.

### Hasil

- Tampilkan tanggal masa berlaku yang tercatat, selisih hari kalender pada
  tanggal pemeriksaan, dan waktu pembaruan catatan Data Master bila tersedia.
- Beri label jelas: “Catatan Data Master — bukan verifikasi status resmi”.
- Jika tanggal kosong atau tidak valid, sampaikan bahwa catatan belum cukup.
- Gunakan satu aturan zona waktu tanggal yang konsisten; jangan menghitung
  tanggal baru dengan menambahkan `sisaHari` ke waktu saat ini.
- Tidak menampilkan status “Bisa diajukan”, “Mendesak”, atau “Terlambat” dan
  tidak memberi syarat pengalaman/dokumen tanpa sumber yang disetujui.

### Audit endpoint yang dikirim

Endpoint `POST /api/mini-apps/simulator-perpanjangan` pada lampiran belum dapat
dipakai sebagai rancangan siap implementasi:

- `authenticateToken` dan JWT tersendiri tidak mengikuti autentikasi sesi
  Gustafta yang sudah ada. Identitas harus berasal dari middleware sesi
  terverifikasi.
- `cek_masa_berlaku_sbu_backend` tidak ditemukan. Baca `bujk_data` sesuai
  pemilik; jangan menganggap alat itu sudah tersedia.
- Operasi `hasilCekMasa.tanggal_habis - 30 * ...` tidak aman bila
  `tanggal_habis` berupa string tanggal, dan dapat menghasilkan `NaN`.
  Validasi tanggal lebih dulu dan lakukan aritmetika kalender secara konsisten.
- Syarat pengalaman, daftar dokumen, klasifikasi “Memenuhi”, dan status
  perpanjangan berasal dari field/aturan yang belum terbukti ada. Jangan
  mengembalikannya sampai sumber dan mekanisme verifikasinya disetujui.
- Pesan “ajukan paling lambat 30 hari” dan label “SEGERA” menyatakan tenggat
  atau urgensi hukum yang tidak boleh dibuat dari angka contoh.
- Tautan `/portal/sbu/ajukan?jenis=perpanjang` belum diverifikasi sebagai route
  aktif; jangan kirim CTA ke URL yang belum dipastikan tersedia.
- Handler contoh tidak menangani tanggal kosong/tidak valid atau kegagalan
  sumber. Respons harus membedakan data yang belum tercatat dari kegagalan
  membaca sumber tanpa mengarang status.
- `generateRencanaAksi` membentuk tanggal habis dari waktu sekarang ditambah
  `sisaHari`, memakai batas H-60/H-30/H-20/H-15 yang tidak memiliki sumber
  disetujui, dan hanya memeriksa `laporanKeuangan`; parameter `pengalaman` tidak
  dipakai. Gunakan tanggal asli Data Master saja untuk pengingat kalender.
- Mockup menyebut H-10, sementara contoh kode lain menyebut H-15. Nilai itu
  bertentangan dan tidak boleh dipakai sebagai tenggat.
- Nomor SBU, jumlah pengalaman, dokumen yang ditemukan, dan persentase pada
  mockup bukan data akun nyata. Jangan tampilkan atau seed sebagai fakta.

## Peran Muse

Muse tidak dipakai pada versi awal tiga alat ini. Bila kelak ada kebutuhan
penjelasan bahasa alami:

- Logika dan angka tetap dihitung backend sebelum teks penjelasan dibuat.
- Model hanya boleh menerima hasil minimum yang sudah dihitung dan sumber
  publik yang telah ditinjau; jangan mengirim data perusahaan atau dokumen.
- Jawaban model tidak menjadi sumber aturan dan tidak boleh mengubah hasil
  kalkulasi.
- Helper fallback generik pada lampiran menangkap kegagalan Muse lalu
  mengembalikan hasil database tanpa memastikan sumber, bentuk, dan arti
  hasilnya setara. Jangan fallback diam-diam; kegagalan sumber aturan harus
  berhenti dengan pesan data tidak tersedia. Log juga tidak boleh menyimpan
  prompt, data input pribadi, atau isi jawaban.
- Pemilihan provider, mode pemrosesan, privasi, retensi, dan biaya memerlukan
  keputusan terpisah. Jangan menambahkan panggilan API langsung ke Muse atau
  memakai API key di browser.

## Prioritas yang disarankan

1. **Pengingat masa berlaku** — paling sempit; hanya memerlukan tanggal Data
   Master yang tervalidasi dan sesi pengguna. Tidak menyatakan kelayakan
   perpanjangan.
2. **Checklist umum** — lanjut setelah sumber persyaratan resmi dan versinya
   ditinjau. Mulai dari tampilan umum tanpa penyimpanan akun.
3. **Perkiraan kualifikasi** — terakhir, setelah seluruh kriteria, nilai batas,
   definisi input, dan sumber resmi mendapat tinjauan ahli.

Urutan ini tidak mengesahkan implementasi atau migrasi. Setiap tahap memerlukan
permintaan kerja tersendiri.

## Kriteria penerimaan sebelum implementasi

- Setiap klaim aturan mempunyai sumber dan versi yang sudah ditinjau.
- Uji batas angka, tanggal kosong/tidak valid, serta aturan yang belum tersedia
  mengembalikan hasil aman dan tidak ditebak.
- Uji akses lintas akun membuktikan data Data Master dan berkas Ruang Simpan
  tidak dapat dibaca oleh akun lain.
- Hasil membedakan catatan pribadi dari verifikasi resmi.
- Tidak ada panggilan model, penyimpanan input kalkulator, tautan berbagi publik,
  perubahan SBU, atau tindakan pengajuan tanpa persetujuan eksplisit.
- Bila fitur dikaitkan ke `mini_apps`, jenis dan runner-nya sudah disetujui
  terpisah; jangan mengandalkan runner Project Brain untuk alat SBU.

## Acuan yang diperiksa

- `shared/schema.ts` — `miniAppTypeSchema`, tabel `mini_apps`,
  `mini_app_results`, dan `bujk_data`.
- `server/routes.ts` — route Mini Apps, runner AI terlindungi, dan generator
  dokumen publik.
- `client/src/components/panels/mini-apps-panel.tsx` — jenis dan konfigurasi
  Mini Apps yang tersedia.
- `docs/sbu-data-master-schema-target.md` — keputusan sumber Data Master,
  batas data, dan katalog referensi konseptual.
- `docs/meta-muse-integration-architecture.md` — batas provider dan kontrak
  status SBU pribadi.
