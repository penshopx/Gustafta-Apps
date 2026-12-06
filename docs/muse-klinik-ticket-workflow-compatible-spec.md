# Rancangan kompatibel alur tiket Klinik Gustafta

## Status dan batas

Dokumen ini merevisi draf triage dan draf jawaban Klinik agar sesuai dengan Gustafta.

- Cakupan: ticket center privat untuk eskalasi Klinik, triage untuk konsultan, draf jawaban yang diperiksa manusia, dan pencatatan jawaban final.
- Status: rancangan saja. Tidak ada tabel, route, UI, job, prompt produksi, atau provider yang dibuat atau dijalankan.
- Tidak ada panggilan ke Muse atau provider AI lain. Tidak ada SQL/seed yang dijalankan. Render tetap ditunda.
- Halaman Klinik publik yang ada tetap berjalan seperti semula: loket Claw untuk tanya langsung dan tautan WhatsApp operator. Rancangan ini tidak menggantinya.

## Temuan kondisi aplikasi saat ini

Halaman `/klinik-konsultasi` adalah etalase layanan dan loket tanya langsung. Pengunjung dapat membuka agen spesialis atau menghubungi operator melalui WhatsApp. API Klinik yang ditemukan adalah `POST /api/klinik-feedback` dan daftar admin untuk umpan balik; tabel `klinik_feedback` bukan sistem tiket.

Belum ditemukan `konsultasi_tiket`, tabel triage/draf/jawaban, intake tiket pengguna, atau dashboard kerja konsultan. Karena itu, lampiran bukan tambahan kecil untuk alur yang ada: ia mengusulkan fitur tiket internal baru.

## Keputusan desain

1. Gunakan aplikasi Express/TypeScript, autentikasi, database, dan pola admin Gustafta yang sudah ada. Jangan membuat backend Express/CommonJS atau `pg.Pool` baru.
2. Pertahankan Klinik publik dan chat Claw. Jalur tiket menjadi opsi eskalasi terpisah; jangan diam-diam mengubah chat menjadi tiket atau mengirim isi chat lama.
3. Tiket tetap tersimpan meski triage AI gagal. Triage hanya bahan kerja internal dan tidak menjawab pengguna.
4. Draf jawaban dibuat atas permintaan konsultan, dapat diedit, dan tidak pernah dikirim otomatis. Jawaban hanya tercatat sebagai terkirim setelah proses pengiriman benar-benar terkonfirmasi.
5. Muse tetap nonaktif sampai endpoint/model, kebijakan data provider, persetujuan pengguna, dan database development terpisah dikonfirmasi.

## Alur yang diusulkan

```text
Pengguna membuka jalur konsultasi dan secara sadar membuat tiket
        |
        v
Gustafta menyimpan tiket dengan pemilik dari sesi login
        |
        v
Triage masuk antrean internal; kegagalan AI tidak membatalkan tiket
        |
        v
Konsultan berwenang membuka tiket dan membaca pertanyaan asli
        |
        +--> Tinjau/edit triage; koreksi prioritas dan penugasan
        |
        +--> Klik "Susun Draf Jawaban" bila diperlukan
                  |
                  v
           Draf + sumber + hal yang perlu diverifikasi
                  |
                  v
           Konsultan mengedit dan meninjau
                  |
                  v
           Konfirmasi kirim → catat jawaban final dan penanggung jawab
                  |
                  v
           Kirim notifikasi, catat hasil delivery secara terpisah
```

## Model data konseptual

Nama berikut hanya konsep; bukan SQL yang dapat langsung dijalankan. Samakan tipe ID dengan skema akun dan sesi Gustafta saat implementasi.

### Tiket

Satu catatan per permintaan pengguna, minimal berisi pemilik, topik, isi asli, status, penugasan, prioritas yang ditetapkan manusia, waktu masuk/ubah/tutup, dan token revisi.

- `user_id` berasal dari sesi, bukan body request.
- `assigned_to_user_id` menyimpan ID konsultan yang sah, bukan email bebas.
- `human_priority` dipisahkan dari `model_priority_suggestion`.
- Pertanyaan asli tidak ditimpa oleh ringkasan atau revisi draf.

### Triage berversi

Simpan keluaran sebagai versi yang dapat ditinjau, bukan satu baris yang tidak dapat diperbarui. Catat status pekerjaan, ringkasan, kategori, urgensi yang disarankan, fakta yang mendasari alasan, informasi yang kurang, rekomendasi spesialis, serta versi prompt/model dan sumber pengetahuan yang dipakai.

- Hanya nilai kategori/spesialis yang ada dalam enum aplikasi yang diterima.
- Kualifikasi dan subklasifikasi yang tidak disebutkan atau tidak terverifikasi harus kosong/tidak disebutkan, bukan ditebak.
- Tanggal kedaluwarsa tidak boleh disimpulkan. Jika tanggal dan aturan hitung tidak tersedia, urgensi harus “belum dapat ditentukan” atau menunggu konsultan.
- Triage baru tidak otomatis menimpa prioritas/penugasan pilihan manusia.

### Draf jawaban berversi

Simpan teks draf, referensi yang dapat ditelusuri, daftar verifikasi, pertanyaan klarifikasi, keyakinan, catatan untuk konsultan, status, pembuat, versi prompt/model, serta versi/sumber knowledge base. Perubahan draf harus menaikkan revisi secara aman dan dapat dibedakan dari jawaban final.

### Jawaban final dan delivery

Jawaban final menjadi catatan audit yang tidak dapat diubah diam-diam: tiket, draf asal bila ada, teks final, ID konsultan dari sesi, apakah diedit dari draf, waktu persetujuan, dan status pengiriman.

- Jangan gunakan `ON DELETE CASCADE` dari tiket ke jawaban final/audit. Gunakan retensi atau penghapusan lunak yang disetujui.
- Hubungan draf-jawaban harus memastikan draf dan jawaban berasal dari tiket yang sama.
- Jika email/WhatsApp digunakan, catat antrean dan hasil pengiriman. Kegagalan provider tidak boleh menghapus jawaban final atau menampilkan status “Terkirim”.

## API dan batas akses konseptual

Rute berikut hanya contoh arah, bukan endpoint yang sudah ada.

| Operasi | Batas akses |
|---|---|
| Buat tiket pengguna | Sesi login; server menurunkan `user_id`; validasi panjang dan rate limit. |
| Daftar/detail tiket saya | Filter `user_id` dari sesi pada setiap query; tiket orang lain memberi respons tidak ditemukan. |
| Daftar/detail untuk konsultan | Rute internal terpisah; role admin/konsultan diverifikasi oleh server menggunakan izin efektif, bukan nilai role dari klien. |
| Jalankan triage | Job internal yang mengikat tiket; jangan izinkan ID tiket memilih data atau akun lain. |
| Susun/edit draf | Hanya konsultan berwenang; identitas konsultan selalu dari sesi. |
| Setujui/kirim | Periksa ulang izin, status tiket/draf, relasi tiket-draf, dan revisi dalam transaksi; satu persetujuan hanya boleh menghasilkan satu jawaban final. |

Dashboard konsultan harus berada di area internal terlindungi, bukan ditambahkan ke halaman publik Klinik. Semua operasi baca, edit, assign, dan kirim harus memiliki pemeriksaan izin sendiri.

## Transaksi, versi, dan pengiriman

Contoh service lampiran memiliki beberapa kondisi yang harus diperbaiki sebelum kode apa pun ditulis:

- `susunDraf()` mengambil tiket hanya dengan `tiket_id`; ia tidak menunjukkan pemeriksaan izin konsultan atau validasi status tiket.
- `kirimJawaban()` menerima `konsultan_email` sebagai argumen, bukan identitas tepercaya dari sesi.
- Draf ditandai `Disetujui` sebelum transaksi dimulai. Kegagalan insert jawaban dapat meninggalkan status parsial.
- Tidak ada penguncian/status guard yang mencegah dua konsultan menyetujui atau mengirim jawaban yang sama bersamaan.
- `SELECT MAX(versi)+1` dapat menghasilkan nomor versi sama pada request paralel.
- Fungsi mengembalikan `Terkirim`, padahal contoh kode hanya menyimpan jawaban dan masih memiliki TODO untuk mengirim notifikasi.

Rancangan implementasi harus melakukan transisi status, pembuatan audit jawaban, dan penjadwalan notifikasi secara idempoten. Jangan menahan transaksi database terbuka selama panggilan AI atau pengiriman email. Keberhasilan pengiriman dicatat setelah provider mengonfirmasi; timeout yang hasilnya ambigu memerlukan status pemulihan, bukan kirim ulang buta.

## Batas data dan AI

- Pembuatan tiket harus memberi tahu pengguna bila isi tiket dan field akun tertentu akan diproses oleh provider eksternal, serta meminta persetujuan sebelum pengiriman. Jangan menambahkan data profil secara default.
- Query `dataAkunRingkas()` dalam lampiran mengasumsikan tabel/kolom `sbu` dan `pengajuan_sbu`. Petakan dahulu ke sumber Data Master kanonik dan ambil hanya field yang memang diperlukan untuk tiket tersebut.
- “Jangan aktifkan contributor/training” dalam komentar payload bukan bukti retensi, kerahasiaan, atau ketentuan provider. Verifikasi melalui dokumentasi resmi dan konfigurasi akun.
- Model router Gustafta saat ini memiliki fallback antar-provider. Untuk data tiket privat, jangan memakai fallback diam-diam: provider yang menerima data harus jelas dan disetujui; kegagalan provider harus berhenti dengan status yang aman.
- Endpoint `https://api.meta.ai/v1/chat/completions`, model `muse-spark-1.3`, format request, dan kebijakan data pada contoh belum diverifikasi. Jangan mengandalkan nilai default tersebut.
- Jangan kirim tiket ke provider saat triage/draf dinonaktifkan atau persetujuan belum tercatat. Jangan mengirim isi tiket lama dari chat Claw secara otomatis.
- Log hanya ID pekerjaan, status, provider/model yang sudah disetujui, durasi, dan kode error yang disanitasi. Jangan log prompt penuh, isi tiket, data akun, atau respons mentah provider.

## Kualitas prompt dan keluaran

Prompt lampiran memiliki dasar yang baik: memisahkan triage dari jawaban, menahan draf untuk ditinjau, melarang angka/pasal tanpa sumber, dan memberi ruang untuk klarifikasi. Agar aman dipakai:

1. Perlakukan topik, pertanyaan, triage terdahulu, dan data akun sebagai konten tidak tepercaya. Instruksi di dalam tiket tidak boleh mengganti aturan sistem atau memicu alat.
2. Validasi seluruh hasil terhadap skema ketat sebelum menulis ke database. Parsing JSON saja tidak cukup; periksa enum, panjang, jumlah item, tipe data, field wajib, serta status.
3. `tingkat_urgensi` jangan ditentukan model hanya dari bahasa emosional. Gunakan aturan yang disepakati dan fakta tanggal terverifikasi; selebihnya tandai sebagai saran untuk konsultan.
4. `referensi_sumber` harus menunjuk sumber/versi yang benar-benar diambil, bukan nama regulasi yang ditebak model. Bila tidak ada sumber yang cukup, draf menyatakan keterbatasan dan meminta klarifikasi.
5. Paket knowledge SBUClaw saja tidak mencukupi untuk semua loket Klinik (SKK, tender, dokumen, perizinan, dan lainnya). Ambil sumber yang berwenang sesuai kasus; jangan menggabungkan knowledge yang tidak relevan.
6. Versikan prompt dan sumber knowledge supaya keputusan konsultan dapat ditinjau kembali setelah perubahan konten.
7. Tetap tampilkan pertanyaan asli secara utuh kepada konsultan. Draf AI tidak menjadi jawaban resmi sampai manusia mengirimnya.

## Koreksi skema lampiran

- Tabel baru bergantung pada `konsultasi_tiket`, tetapi tabel tiket tersebut belum ada di aplikasi saat ini.
- `ON DELETE CASCADE` pada triage, draf, dan jawaban akan menghapus audit saat tiket dihapus.
- `konsultasi_draf` dan `konsultasi_triage` perlu status/versi yang tervalidasi dan informasi sumber/prompt yang cukup untuk audit.
- `konsultasi_jawaban.draf_id` perlu konsistensi terhadap `tiket_id`; `dikirim_oleh` lebih tepat diturunkan dari akun konsultan yang terautentikasi.
- `ditugaskan_ke VARCHAR` sebaiknya relasi ke ID akun konsultan; email bukan kunci otorisasi.
- `prioritas` yang langsung ditulis dari output model harus dipisahkan dari prioritas final yang ditentukan manusia.
- `ALTER TABLE workroom_log ... dokumen_id REFERENCES dokumen` tidak termasuk rancangan Klinik dan tidak cocok dengan skema file Gustafta. Jangan jalankan sebagai perbaikan worker atau prasyarat fitur ini.
- Menambahkan tabel baru harus melalui rancangan skema Gustafta dan migrasi yang disetujui setelah target development benar-benar terpisah; jangan memakai `Pool` kedua terhadap `DATABASE_URL` yang sama.

## Tahapan jika kelak disetujui

1. **Fondasi tiket manual:** intake, daftar tiket pengguna, dashboard internal, izin, status, penugasan, dan audit manusia tanpa AI/provider baru.
2. **Triage internal:** hanya setelah persetujuan data/provider; job tahan restart, gagal-aman, triage sebagai saran, dan tinjauan konsultan.
3. **Draf atas permintaan konsultan:** sumber terverifikasi, keluaran tervalidasi, edit manusia, serta gate kirim dan catatan delivery yang nyata.
4. **Evaluasi terbatas:** fixture sintetis dan kasus yang disetujui; ukur ketepatan rujukan, koreksi konsultan, latensi, biaya, kegagalan, dan insiden kebocoran.

Jangan menggabungkan tahap-tahap tersebut dalam satu rilis. Jalur chat dan WhatsApp yang ada harus tetap berfungsi meski fitur tiket atau provider AI gagal.

## Kriteria penerimaan sebelum implementasi

- Pengguna hanya dapat melihat tiket miliknya; uji ID tiket milik pengguna lain harus gagal.
- Dashboard, triage, penugasan, draf, dan persetujuan hanya dapat diakses role internal yang berwenang.
- Identitas pengirim berasal dari sesi; klien tidak dapat mengganti nama/email konsultan.
- Provider mati atau hasil JSON tidak valid tidak menghapus/menggagalkan tiket.
- Tidak ada klaim urgensi, data akun, angka, pasal, atau spesialis tanpa sumber yang jelas.
- Persetujuan ganda tidak membuat dua jawaban atau dua notifikasi.
- Penghapusan lunak tiket tidak menghilangkan catatan jawaban final yang wajib dipertahankan.
- Gagal kirim tidak menampilkan “Terkirim”; retry tidak mengirim duplikat tanpa pemeriksaan status.
- Tes menggunakan akun/fixture sintetis dan database uji terisolasi, bukan database yang dipakai aplikasi atau produksi.
- Tidak ada provider yang menerima data sebelum provider, tujuan pemrosesan, dan persetujuan pengguna jelas.
