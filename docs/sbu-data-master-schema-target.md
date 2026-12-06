# Target Skema SBU Berbasis Data Master

## Status

Rancangan teknis saja. Dokumen ini tidak membuat, mengubah, atau menjalankan
DDL. Migrasi baru dapat dibahas setelah database development dipisahkan dari
production dan sumber data yang diperlukan disetujui.

## Keputusan sumber data

- Status SBU pribadi berasal dari catatan Data Master milik akun, bukan
  pemeriksaan live ke Portal SBU, SIJK, OSS, atau LPJK.
- Data profil perusahaan berasal dari `bujk_data` dan dibatasi dengan identitas
  yang diambil backend dari sesi login.
- Berkas pengguna tetap berada di Ruang Simpan. File hanya boleh diakses lewat
  ID file dan pemeriksaan pemilik; jangan mengirim `storage_key` atau URL
  penyimpanan ke model maupun browser.
- Referensi peraturan dan klasifikasi merupakan sumber terpisah dari data
  perusahaan. Setiap hasil harus menyebut apakah ia berasal dari catatan,
  berkas pengguna, atau referensi yang telah ditinjau.
- Data contoh pada lampiran bukan data operasional dan tidak boleh di-seed
  sebagai fakta.

## Kondisi Gustafta saat ini

- Tabel akun `users` sudah ada dengan ID varchar sepanjang 36 karakter.
- `bujk_data` sudah menyimpan `user_id`, nama perusahaan, NIB, kualifikasi,
  subklasifikasi, nomor/status SBU, masa berlaku, catatan, serta waktu
  pembaruan. ID pemiliknya berupa teks; bukan foreign key UUID seperti asumsi
  pada draf.
- `ruang_simpan_files` sudah memiliki ID file, `user_id`, nama asli, metadata
  pemrosesan, dan `storage_key` privat. Tabel itu bukan daftar dokumen SBU
  resmi dan tidak membuktikan isi file memenuhi syarat.
- Jalur status SBU yang ada sengaja menyatakan bahwa nilainya adalah catatan
  Data Master, bukan status resmi. Kolom `status_sbu` yang terisi atau memiliki
  nilai default tidak boleh dianggap sebagai verifikasi pemerintah.

## Penilaian draf yang dikirim

1. **Jangan membuat tabel `users` baru.** Itu akan bertabrakan dengan akun dan
   autentikasi Gustafta, serta menciptakan kredensial/password kedua.
2. **Jangan membuat `pengajuan_sbu`, `sbu`, atau `pengalaman_kerja` sebagai
   cermin Portal.** Belum ada sumber Portal yang mengisi atau memverifikasi
   tabel-tabel itu. Tabel kosong tidak membuat data status nyata tersedia.
3. **Jangan menganggap tanggal habis = tanggal terbit + tiga tahun** atau
   status awal = “Aktif” tanpa aturan dan sumber resmi yang berlaku untuk
   sertifikat tersebut.
4. **Jangan menyimpan `file_url` pada `dokumen_pengajuan`.** Gunakan ID berkas
   Ruang Simpan dan pemeriksaan kepemilikan di backend; jangan menyalin URL
   bearer atau jalur penyimpanan.
5. **Tambahkan asal-usul dan versi pada setiap katalog aturan.** Kolom
   `created_at` saja tidak cukup untuk mengetahui penerbit, dokumen, masa
   berlaku, tanggal verifikasi, dan cakupan aturan.
6. **Pisahkan nama subklasifikasi dari judul KBLI.** Sumber regulasi yang
   ditinjau proyek membedakan keduanya; keduanya tidak boleh digabung atau
   saling menggantikan. Lihat batas bukti di
   `docs/blueprint-sbu-review/SUMBER_DAN_BATAS_BUKTI.md`.
7. Contoh angka dan status pada lampiran harus tetap berlabel ilustrasi. Contoh
   465 hari tidak sesuai dengan 6 Desember 2026 hingga 15 Maret 2027; selisih
   kalendernya sekitar 99 hari.

## Target logis

```text
users
  └── bujk_data                         data perusahaan milik akun
        └── sbu_readiness_cases         opsional; kasus persiapan pengguna
              └── sbu_case_files        opsional; tautan ke ID file Ruang Simpan

sbu_reference_sources                   sumber regulasi dan versi
  ├── sbu_subclassification_refs        nama normatif, cakupan, status tinjauan
  ├── sbu_subclass_kbli_refs            relasi kode subklasifikasi ↔ KBLI
  └── sbu_document_requirement_refs     persyaratan menurut jenis dan cakupan
```

Semua nama tabel baru di diagram adalah nama konseptual. Ini bukan perintah
untuk membuat tabel. `users`, `bujk_data`, dan `ruang_simpan_files` tetap
menjadi sumber identitas, profil, dan berkas yang sudah ada.

### Kolom konseptual untuk referensi

Setiap versi sumber regulasi perlu menyimpan setidaknya penerbit, judul,
identifikasi dokumen, URL resmi bila tersedia, checksum salinan yang ditinjau,
tanggal berlaku, tanggal pemeriksaan, cakupan, dan status tinjauan.

Referensi subklasifikasi memisahkan kode/nama normatif, ruang lingkup, judul
KBLI, dan kualifikasi yang tersedia menurut jenis badan usaha. Kualifikasi yang
tersedia secara normatif bukan bukti bahwa perusahaan tertentu telah
memenuhinya.

Referensi dokumen menyimpan jenis permohonan, kualifikasi atau jenis badan
usaha yang berlaku, nama/kategori dokumen, sumber aturan, masa berlaku aturan,
dan catatan tinjauan. Jangan mengisi tenggat atau persyaratan dari contoh
buatan.

### Kasus checklist pribadi, bila nanti disetujui

Jika pengguna perlu menyimpan checklist, kasus harus dimiliki satu `user_id`
dan terkait ke satu `bujk_data.id`. Tautan berkas menyimpan `file_id` Ruang
Simpan, bukan `file_url`. Backend wajib memastikan pemilik kasus, pemilik
perusahaan, dan pemilik file sama sebelum membaca atau mengubah tautan.

Status checklist yang diperbolehkan untuk versi awal:

- `belum_diperiksa`
- `berkas_ditemukan`
- `belum_ditemukan`
- `perlu_tinjauan_pengguna`

Status tersebut tidak menyatakan dokumen sah, diterima LSBU, atau memenuhi
persyaratan hukum.

## Perilaku alat yang sesuai target

### Pemetaan subklasifikasi

- Membaca referensi berversi yang telah ditinjau; tidak mencari ke Portal.
- Mengembalikan beberapa kandidat, alasan kecocokan, dan kutipan sumber.
- Bila sumber belum diverifikasi atau input tidak cukup, menyatakan
  ketidakpastian tanpa menetapkan kode final.

### Checklist dokumen

- Menggunakan daftar persyaratan dari versi sumber yang sesuai.
- Berkas diambil hanya dari Ruang Simpan milik pengguna yang sedang login.
- Menampilkan “berkas ditemukan” atau “perlu ditinjau”, bukan verdict
  kepatuhan otomatis.
- Tidak memberi persentase kelengkapan atau tenggat kecuali rumus dan dasar
  hukumnya telah ditinjau serta dijelaskan.

### Pengingat masa berlaku

- Versi awal dapat menghitung selisih hari dari tanggal `masaBerlakuSbu` di
  `bujk_data`, setelah format tanggal yang tersimpan berhasil divalidasi.
- Tampilkan tanggal sumber dan waktu catatan terakhir diperbarui.
- Jika tanggal kosong atau tidak valid, tampilkan bahwa catatan belum cukup.
- Pengingat tidak menyatakan bahwa pengguna sudah memenuhi syarat perpanjangan,
  terlambat secara hukum, atau telah memeriksa status resmi.
- Jangan membuat syarat pengalaman kerja sampai sumber, bentuk data, dan
  mekanisme verifikasinya disetujui.

## Batas akses dan integrasi

- `user_id` tidak boleh menjadi argumen dari pesan atau tool call model.
- Backend memperoleh identitas dari sesi yang terautentikasi dan menerapkan
  filter pemilik pada setiap query.
- Model tidak menerima akses SQL atau kredensial database. Backend hanya
  mengirim hasil minimum yang diperlukan.
- Fitur awal bersifat baca-saja; tidak mengajukan, mengubah status, mengunggah,
  atau menghapus data.
- Integrasi Portal resmi adalah ruang lingkup terpisah yang memerlukan sumber
  dan izin resmi, pemetaan identitas yang jelas, kebijakan retensi, serta
  persetujuan sebelum implementasi.

## Tahap yang disarankan

1. **Tanpa migrasi:** gunakan Data Master untuk pengingat tanggal masa berlaku,
   dengan label catatan pribadi.
2. **Setelah sumber diperiksa dan database development terpisah:** rancang
   katalog referensi berversi untuk pemetaan subklasifikasi dan checklist.
3. **Setelah disetujui tersendiri:** pertimbangkan penyimpanan checklist pribadi
   yang hanya menautkan ID file Ruang Simpan.
4. **Tidak termasuk tahap ini:** tabel status/pengajuan Portal, sistem login
   baru, penyimpanan pengalaman terverifikasi, perubahan database production,
   atau koneksi ke Render.

## Kriteria sebelum implementasi

- Sampel klasifikasi dan persyaratan memiliki rujukan resmi serta tanggal
  tinjauan; data yang belum lengkap ditandai, bukan ditebak.
- Uji lintas akun membuktikan pengguna A tidak dapat membaca profil atau file
  pengguna B.
- Tidak ada query status SBU yang mengklaim data live atau resmi ketika sumbernya
  hanya Data Master.
- Tidak ada status “aktif”, aturan tiga tahun, tenggat lima hari, atau syarat
  pengalaman yang dipasang sebagai fakta tanpa dasar yang ditinjau.
- Migrasi development diuji terpisah dan dapat dipulihkan sebelum keputusan
  apa pun tentang production.

## Berkas acuan yang diperiksa

- `server/db/schema.ts:7-14`
- `shared/schema.ts:2670-2696`
- `server/lib/data-master-sbu.ts:50-80`
- `server/ruang-simpan-routes.ts:477-515`
- `docs/blueprint-sbu-review/SUMBER_DAN_BATAS_BUKTI.md`
