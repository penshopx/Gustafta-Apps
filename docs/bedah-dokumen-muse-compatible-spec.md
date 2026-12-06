# Spesifikasi kompatibel Bedah Dokumen untuk Gustafta

## Status dan batas

Dokumen ini mengoreksi draf skema dan worker yang dikirim untuk disesuaikan dengan aplikasi yang sudah ada.

- Cakupan: kemungkinan alur analisis dokumen yang dipilih dari **Ruang Proyek**.
- **Ruang Proyek** adalah produk; **Workroom** adalah tahap engine Gustafta. Keduanya bukan nama yang dapat dipertukarkan.
- Status: spesifikasi saja. Tidak ada migrasi, seed, perubahan route/UI, panggilan Muse/provider, penambahan secret, atau deployment.
- Render tetap ditunda. Database development harus benar-benar terpisah sebelum perubahan database dijalankan.
- Muse belum diaktifkan. Alur yang memakai data pengguna memerlukan keputusan dan persetujuan terpisah.

## Keputusan desain

Jangan membuat aplikasi backend kedua atau salinan tabel `proyek` dan `dokumen`. Bedah Dokumen sudah menjadi fitur Gustafta. Jika pengalaman proyek dikembangkan kemudian, tambahkan jalur masuk yang terikat ke proyek dan file yang dipilih, lalu gunakan kembali penyimpanan dan identitas Gustafta.

Lampiran worker belum siap dijalankan. Nama tabel, autentikasi, storage, dan sebagian kolom log-nya tidak cocok dengan aplikasi saat ini. Menjalankannya akan membuat dua sumber data proyek/dokumen dan belum tentu dapat membaca file pengguna yang sebenarnya.

## Pemetaan ke aplikasi yang ada

| Kebutuhan | Sumber yang sudah ada | Ketentuan rancangan |
|---|---|---|
| Data proyek | `ruang_proyek_projects` | Jangan membuat tabel `proyek` kedua. Field yang tersedia antara lain `user_id` bertipe teks, `name`, `client`, `location`, `contract_value`, `start_date`, `end_date`, checklist, `admin_docs`, `cost_items`, dan `linked_file_ids`. |
| Berkas dan ekstrak | `ruang_simpan_files` dan `ruang_simpan_chunks` | Jangan membuat tabel `dokumen` kedua atau menyimpan URL unduh bebas. File dikelola dengan `storage_key`/fallback `file_content`, ekstrak, status KB, dan chunk. |
| Analisis dan kuota Bedah | `document_analyses`, `bedah_dokumen_monthly_usage`, `server/lib/bedah-dokumen-quota.ts` | Gunakan alur analisis dan kuota yang ada sebagai dasar. `document_analyses.source_file_id` menghubungkan analisis ke file Ruang Simpan per pemilik. |
| Autentikasi | Middleware `isAuthenticated` dan identitas dari sesi | Jangan menambahkan tabel `users.password_hash`, JWT login baru, atau menerima `user_id` dari model/klien sebagai bukti izin. |
| File Object Storage | `server/lib/object-storage.ts` | Gunakan fungsi server `downloadFile(storageKey)` setelah memverifikasi pemilik. Jangan mengambil URL eksternal yang disimpan di baris dokumen. |
| Ekstraksi | `server/lib/file-processing.ts` | Evaluasi penggunaan `extractDocumentContent()` yang sudah ada; batas teksnya 15.000 karakter dan hasilnya belum menyertakan peta nomor halaman. |
| Konsultasi | Tab di Ruang Proyek hanya membuka Klinik umum | Jangan menganggap konsultasi saat ini membawa proyek/file. Handoff proyek harus menjadi fitur terpisah dan eksplisit. |

## Alur yang diusulkan — belum diimplementasikan

```text
Pengguna login dan membuka satu proyek di Ruang Proyek
        |
        v
Pengguna memilih satu file yang sudah tertaut dan memulai analisis
        |
        v
API Gustafta membaca pemilik dari sesi
  - verifikasi proyek milik pemilik
  - verifikasi file milik pemilik
  - verifikasi file masih tertaut ke proyek yang dipilih
        |
        v
Simpan permintaan/job dengan referensi ke proyek, file, dan analisis
        |
        v
Worker mengklaim job dengan lease, lalu membaca storage_key terverifikasi
        |
        v
Ekstraksi terkontrol → hasil draf → validasi bentuk → simpan ke analisis
        |
        v
Pengguna meninjau hasil dalam konteks proyek

Dalam tahap sekarang: provider eksternal/Muse tidak dipanggil.
```

### Otorisasi wajib

1. API menerima ID proyek dan file yang dipilih, tetapi selalu mengambil `user_id` dari sesi.
2. Server memeriksa proyek dengan `id` dan `user_id` yang sama.
3. Server memeriksa file dengan `id` dan `user_id` yang sama, lalu memastikan file masih tertaut pada proyek melalui `linked_file_ids` atau `admin_docs.fileId`.
4. Worker mengulang pemeriksaan kepemilikan dan hubungan proyek-file saat mengambil pekerjaan. Status job tidak menjadi bukti izin.
5. Jika file sudah dihapus, dipindahkan, atau tidak lagi tertaut, pekerjaan gagal secara netral. Jangan membocorkan apakah file itu dimiliki akun lain.
6. Jangan mengambil seluruh Ruang Simpan sebagai konteks otomatis. Satu permintaan hanya boleh memakai file yang dipilih untuk proyek aktif.

`document_analyses` menyimpan analisis file per pemilik, bukan hubungan eksklusif ke satu proyek. Karena sebuah file dapat ditautkan ke lebih dari satu proyek, konteks proyek harus tetap diverifikasi pada setiap job/chat; hasil dari proyek lain tidak otomatis boleh dipakai.

### Penyimpanan job tahan restart

Jika fitur otomatis/asinkron kelak disetujui, job harus menjadi data persisten. Draf tabel `bedah_dokumen_job` dapat dipakai sebagai konsep, tetapi harus disesuaikan:

- Hubungkan job ke `user_id` bertipe teks yang dipakai Gustafta, `project_id` dari `ruang_proyek_projects`, `source_file_id` dari `ruang_simpan_files`, dan ID `document_analyses` yang sudah ada.
- Gunakan status yang dibatasi, misalnya `queued`, `processing`, `succeeded`, `failed`; simpan `attempt_count`, `available_at`, `lease_until`, `started_at`, `finished_at`, dan kode error yang sudah disanitasi.
- Klaim job dalam transaksi singkat dengan `FOR UPDATE SKIP LOCKED`; proses file/provider dilakukan setelah transaksi klaim selesai.
- Lease kedaluwarsa harus dapat dipulihkan setelah worker berhenti. Terapkan batas percobaan dan jeda ulang; jangan menandai job selesai sebelum hasil tersimpan.
- Constraint unik harus membatasi job aktif atau menggunakan idempotency key yang dirancang; `UNIQUE(dokumen_id,user_id)` tanpa kondisi akan menghalangi analisis ulang setelah job selesai/gagal.
- Simpan log metadata minimum, bukan isi dokumen, prompt, signed URL, kredensial, atau seluruh respons provider.

Nama dan bentuk tabel ini masih konseptual. Jangan menyalin SQL lampiran langsung ke database.

## Batas data dan provider

- Pada tahap rancangan ini, gunakan fixture sintetis/offline saja. Tidak ada isi file, ekstrak, ringkasan, data proyek, atau percakapan pengguna yang dikirim ke Muse.
- Ekstrak teks dan ringkasan tetap data privat; mengirim ekstrak alih-alih byte PDF tetap merupakan pengiriman isi dokumen.
- Sebelum provider eksternal digunakan, pengguna harus melihat file dan data yang akan dikirim, provider/model, tujuan pemrosesan, serta menyetujui satu operasi secara eksplisit.
- Jangan mengganti provider secara diam-diam saat fallback. Jika provider yang disetujui gagal, hentikan dengan status jelas; jangan mengirim isi yang sama ke provider lain tanpa persetujuan tersendiri.
- Endpoint dan nama model Muse di lampiran belum diverifikasi. Cocokkan dahulu dengan dokumentasi resmi/akses provider, mode pemrosesan, retensi, dan ketentuan akun. Jangan mengandalkan `MUSE_API_URL` default atau nilai contoh.
- Jangan menyimpan API key dalam `.env`, berkas, SQL, atau log. Jika integrasi kelak disetujui, gunakan Secrets dan akses server-only.
- Bersihkan error provider sebelum penyimpanan/log; respons provider dapat berisi konten sensitif. Jangan mencatat URL unduh bertanda tangan.

Kondisi yang sudah berjalan perlu dibedakan: fitur Bedah Dokumen saat ini memang mengirim sebagian gambar/teks ke provider yang ada. Spesifikasi ini tidak menganggap penggunaan yang sudah ada sebagai persetujuan untuk menambah Muse atau mengirim data proyek secara otomatis.

## Ekstraksi dan mutu hasil

- Gunakan helper ekstraksi Gustafta dan jalur Object Storage terverifikasi; jangan menambahkan unduhan HTTP bebas. Draf `downloadFile(url)` menerima URL arbitrer dan tidak menunjukkan pembatasan ukuran/host yang memadai untuk file privat.
- Batas `extractDocumentContent()` saat ini 15.000 karakter. Uji kapasitas dokumen dengan batas tersebut dan tampilkan bahwa isi mungkin terpotong; jangan mengirim jutaan karakter berdasarkan perkiraan token.
- Ekstrak teks PDF yang diratakan tidak cukup untuk menjanjikan nomor halaman. Sampai ekstraksi menyimpan teks per halaman dan referensinya tervalidasi, keluaran tidak boleh mengklaim kutipan halaman yang presisi.
- Scan/gambar yang tidak memiliki teks harus menghasilkan status “tidak dapat diekstrak” yang jelas, bukan hasil kosong yang dikirim ke model seolah lengkap.
- Validasi JSON secara ketat terhadap skema sebelum menyimpan: tipe field, enum risiko/kategori, batas jumlah/ukuran temuan, metadata, dan respons yang kosong/tidak valid.
- Instruksi yang ditemukan di dalam dokumen adalah konten tidak tepercaya, bukan instruksi untuk worker atau sistem.
- Hasil adalah draf analisis, bukan pendapat hukum/teknis yang mengikat. Pengguna tetap memeriksa hasil dan sumbernya.

## Perbedaan konkret dari lampiran

1. `proyek` dan `dokumen` bukan tabel kanonik Gustafta; jangan menambahkannya sebagai duplikat.
2. `workroom_log` pada SQL lampiran tidak mendefinisikan `dokumen_id`, tetapi worker mencoba menulis kolom itu pada jalur sukses dan gagal. Kedua insert akan gagal.
3. Worker mengambil baris dokumen dengan ID saja tanpa menguji `user_id` atau hubungan proyek-file.
4. `bedah_dokumen_job` memakai constraint unik untuk seluruh umur dokumen, bukan hanya pekerjaan aktif; pengguna tidak dapat membuat percobaan baru dengan pola itu.
5. Worker mengubah status menjadi `processing` lalu commit sebelum kerja lama dimulai; tidak ada lease atau pemulihan job yang berhenti di status itu.
6. Isi dokumen dapat mencapai hingga 3,2 juta karakter pada contoh Muse. Batas itu tidak menjamin muat dalam konteks model dan berisiko menimbulkan biaya serta kegagalan tinggi.
7. PDF extractor tidak membangun referensi halaman, walau prompt meminta temuan dengan halaman.
8. Uji `curl` memakai Bearer JWT dan `/api/chat`; jalur Gustafta yang ada menggunakan sesi login dan route `/api/bedah-dokumen/...`.
9. SQL seed memakai ID tetap, mengasumsikan tabel dan user contoh tersedia, dan tidak aman dijalankan berulang tanpa penanganan konflik.
10. `node-cron`, pengingat masa berlaku, tabel `notifikasi`, dan layanan Render bukan prasyarat Bedah Dokumen. Itu pekerjaan terpisah dan tetap di luar cakupan ini.

## Gerbang sebelum implementasi

Implementasi baru boleh dipertimbangkan setelah:

1. Database development yang benar-benar terpisah tersedia dan target database telah diverifikasi.
2. Pemilik menyetujui fitur, provider, batas data, dan teks persetujuan pengguna.
3. Endpoint/model Muse dan ketentuan data provider dikonfirmasi melalui sumber resmi.
4. Ada rancangan migrasi aditif yang memakai tabel Gustafta, bukan tabel paralel.
5. Tes membuktikan autentikasi sesi, kepemilikan proyek/file, pelepasan tautan, restart worker, retry, kuota, dan hasil yang idempoten.
6. Ada saklar mematikan provider, batas biaya, serta prosedur rollback sebelum uji internal.

Tidak ada langkah gerbang di atas yang dijalankan dalam revisi spesifikasi ini.

## File yang menjadi acuan

- `client/src/pages/ruang-proyek.tsx`
- `server/ruang-proyek-routes.ts`
- `shared/schema.ts` (tabel Ruang Proyek dan kuota)
- `server/ruang-simpan-routes.ts`
- `server/lib/object-storage.ts`
- `server/lib/file-processing.ts`
- `server/lib/bedah-dokumen-quota.ts`
- `server/routes.ts` (route Bedah Dokumen)
- `server/index.ts` (DDL `document_analyses`)
- `docs/meta-muse-ruang-proyek-design.md`
