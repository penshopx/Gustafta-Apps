# Rancangan Muse untuk Ruang Proyek

## Keputusan

**Jangan aktifkan Muse di Ruang Proyek sekarang.** Berdasarkan alur aplikasi yang ada, manfaat tambahannya belum terbukti:

- Tab **Konsultasi AI** hanya membuka Klinik Konsultasi umum. Tab itu tidak mengirim ID proyek, data proyek, daftar dokumen, atau riwayat konsultasi.
- **Generator Dokumen** mengisi templat lokal di browser dari beberapa field proyek; tidak memanggil model AI.
- **Bedah Dokumen sudah tersedia sebagai produk terpisah** dan memakai provider AI Gustafta yang ada, bukan Muse. Fitur itu belum terikat otomatis ke proyek atau file proyek.
- Route Ruang Proyek yang ditemukan menangani CRUD proyek dan etalase, bukan analisis Muse.

Karena itu, integrasi langsung saat ini berisiko menambah pemrosesan data privat tanpa memperkuat alur yang benar-benar sudah ada. Muse hanya patut dipertimbangkan lagi jika ada kasus penggunaan dalam proyek yang terbukti memberi nilai tambah dibanding Bedah Dokumen saat ini dan batas data mendapat persetujuan. Rancangan ini tidak melakukan panggilan API atau mengirim data.

Koreksi kompatibilitas skema dan worker Bedah Dokumen tercatat terpisah di `docs/bedah-dokumen-muse-compatible-spec.md`; dokumen itu juga hanya spesifikasi dan tidak menjalankan migrasi atau panggilan provider.

Rancangan ticket center Klinik yang berbeda dari alur chat publik tercatat di `docs/muse-klinik-ticket-workflow-compatible-spec.md`; dokumen itu juga tidak membuat tabel, route, UI, atau panggilan provider.

## Batas produk

Ruang Proyek adalah produk per proyek, berbeda dari Workroom engine:

```text
Ruang Proyek (/ruang-proyek)
  data proyek, checklist, costing, dokumen Ruang Simpan tertaut
       |
       +--> Generator Dokumen: templat lokal di browser
       |
       +--> Konsultasi AI: navigasi ke Klinik Konsultasi
                            tanpa ID/konteks proyek otomatis

Workroom engine (/workroom)
  alur bertahap, sumber dan versi tinjauan, gerbang manusia,
  jurnal, anggaran analisis, dan provider analisis tersendiri
```

Jangan menyamakan izin atau konteks dari satu permukaan dengan permukaan lain. Izin pemilik proyek tidak otomatis mengizinkan pemakaian dokumennya oleh provider eksternal atau Workroom engine. Rancangan Muse pada Workroom SBU dibahas secara terpisah.

## Temuan aplikasi saat ini

| Area | Yang sudah ada | Yang belum ada pada alur yang diperiksa |
|---|---|---|
| Proyek | Nama, klien, lokasi, deskripsi, status, nilai kontrak, tanggal, dan revisi data | Tidak ada pemanggilan Muse |
| Administrasi | Checklist dan dokumen administrasi per tahap; beberapa dokumen dapat ditautkan ke file | Tidak ada analisis AI terhadap dokumen |
| Costing | Baris pendapatan/biaya dan perhitungan laba-rugi di UI | Tidak ada pengiriman angka ke model |
| Arsip | File Ruang Simpan ditautkan melalui ID file | Tidak ada endpoint analisis proyek yang membaca isi file untuk Muse |
| Generator | Templat lokal menggunakan data proyek dan isian pengguna; hasil dibuat di browser | Bukan generator berbasis model |
| Konsultasi | Tombol membawa pengguna ke `/klinik-konsultasi` | ID proyek, data proyek, file, dan percakapan tidak diteruskan otomatis |
| Bedah Dokumen terpisah | Upload/import, ekstraksi, ringkasan, chat dokumen, dan catatan regulasi sudah tersedia | Bukan Muse; tidak otomatis berjalan saat file ditautkan ke proyek |
| Etalase publik | Proyek tampil bila pemilik mengaktifkan etalase; nilai kontrak dan nama klien memerlukan pilihan tambahan | Pilihan menampilkan data di etalase bukan persetujuan untuk mengirimnya ke Muse |

Backend mengambil identitas dari sesi login untuk daftar dan operasi proyek, lalu membatasi proyek ke `user_id` tersebut. Saat file ditautkan di `linkedFileIds` atau `adminDocs.fileId`, backend mengecek file berada di Ruang Simpan milik akun yang sama. Daftar file bukan kewenangan luas untuk membaca isi; setiap alur AI mendatang tetap harus memeriksa pemilik, proyek, dan pilihan file pada server saat permintaan dilakukan.

## Audit proposal Brain Proyek

Proposal yang menyebut empat fungsi Muse (bedah kontrak/RAB, lacak progres, pencarian tender personal, dan pengingat) adalah arah produk, bukan kemampuan yang sudah tersedia. Klaim “alat siap” dan langkah deploy pada proposal tidak cocok dengan kode saat ini.

| Klaim proposal | Kondisi yang diperiksa | Implikasi |
|---|---|---|
| Analisis kontrak/RAB hingga 1 juta token | Bedah Dokumen Gustafta sudah ada secara terpisah; helper ekstraksi saat ini membatasi teks dan tidak menyediakan konteks satu juta token. Ia belum otomatis terhubung ke file proyek atau Muse. | Jangan menjanjikan kapasitas itu. Bila pengguna memilih file, server harus memverifikasi pemilik dan tautan proyek, lalu memakai hasil yang benar-benar tersedia. |
| Alat `lacak_proyek` mengembalikan progres fisik | Tidak ditemukan implementasi alat bernama itu. Tabel proyek saat ini menyimpan tanggal, status, checklist, dokumen admin, dan costing; tidak ada kolom `progress_fisik` pada model tersebut. | Jangan tampilkan persentase/progres real-time yang tidak bersumber. Metrik baru perlu definisi dan penyimpanan tersendiri. |
| `ambil_dokumen` dan `cari_tender` sebagai tool Muse | Tidak ditemukan implementasi tool-call dengan nama tersebut. File hanya dapat ditautkan ke proyek melalui mekanisme Ruang Simpan; hasil analisis Bedah Dokumen berada pada fitur terpisah. | Tidak ada rangkaian panggilan berurutan yang bisa digunakan oleh Muse sekarang. `proyek_id` harus ID proyek yang tervalidasi server, bukan nama seperti “Bandung”. |
| Pengingat proaktif SKK/proyek | Model proyek memiliki `end_date`, tetapi proposal tidak membuktikan sumber data kedaluwarsa SKK, aturan tenggat, atau jalur notifikasi yang siap dipakai. | Pengingat harus dihitung dari field sumber yang benar dan aturan deterministik; jangan meminta Muse menebak tanggal atau status. |
| Isi dokumen mentah tidak dikirim; hanya ekstrak/ringkasan | Teks ekstrak, ringkasan, OCR, metadata, dan embedding tetap berasal dari dokumen privat. Sebagian alur Bedah Dokumen yang ada mengirim teks atau gambar ke provider eksternal. | Mengirim ekstrak tetap merupakan pemrosesan data dokumen. Pemberitahuan, persetujuan, provider, dan batas data tetap diperlukan. |
| Chat memanggil beberapa alat dan menyusun jawaban | Belum ada endpoint Brain Proyek yang mengikat tool-call ke proyek terpilih. Halaman Klinik hanya membuka chat umum tanpa konteks proyek otomatis. | Jangan menyuntikkan data proyek ke chat Klinik atau membangun UX yang seolah dapat menjawab dengan data yang belum tersedia. |
| Skema/worker sudah siap dan dapat dideploy ke Render | Draf memakai tabel dan worker paralel yang tidak cocok dengan tabel Gustafta. Render tetap ditunda dan DB development terpisah belum menjadi target perubahan yang disetujui. | Jangan jalankan seed/DDL atau deploy worker dari proposal. |

Kesimpulan dampak: ide chat yang menjelaskan data proyek yang benar-benar tersimpan dapat diuji di masa depan, tetapi nilai tambah Muse belum terbukti dibanding UI, generator lokal, dan Bedah Dokumen yang sudah ada. Proposal ini belum menjadi dasar untuk mengaktifkan Muse atau menambah fitur “proaktif”.

Jika UI chat proyek dirancang kelak, konteks harus mengikuti proyek yang dibuka pengguna; server mengambil `projectId` dari route lalu memverifikasi kepemilikan. Pengguna memilih file tertentu secara eksplisit. Chat hanya boleh menyatakan fakta yang tersedia, menandai data yang belum dicatat, dan tidak memulai analisis dokumen atau mengirim apa pun ke provider secara diam-diam.

## Audit draf chat dan riwayat per proyek

Draf service `proyekChatService.js`, endpoint `/api/proyek/:id/chat`, dan tabel `proyek_chat_riwayat` belum kompatibel dengan Gustafta. Ini bahan rancangan, bukan kode siap dipasang.

| Bagian draf | Ketidakcocokan/risiko | Koreksi untuk rancangan Gustafta |
|---|---|---|
| Tabel `proyek` dengan `nama_proyek`, `progres_fisik`, dan `nilai_kontrak` | Tabel yang dipakai aplikasi adalah `ruang_proyek_projects`, dengan nama field `name`, `contract_value`, `start_date`, `end_date`, `checklist`, `admin_docs`, `cost_items`, dan `linked_file_ids`. Tidak ada `progres_fisik` atau `subklasifikasi_kode` di model proyek saat ini. | Konteks hanya boleh berisi field yang benar-benar tersedia. Jangan mengganti data kosong menjadi progres `0` atau status `"Berjalan"`; nyatakan belum tercatat. |
| `user_id UUID REFERENCES users(id)` | `ruang_proyek_projects.user_id` bertipe `text`; identitas proyek berasal dari sesi login. Tabel `proyek` yang dirujuk contoh tidak cocok dengan sumber kanonik. | Samakan tipe identitas dengan skema Gustafta dan derive dari sesi, bukan JWT/body buatan layanan baru. |
| `Pool` terpisah, CommonJS, `authenticateToken`, dan `/api/proyek/:id/...` | Aplikasi memakai Express/TypeScript, pool bersama, `isAuthenticated`, `extractUid`, dan route `/api/ruang-proyek/projects/:id`. | Jika suatu saat disetujui, perluas aplikasi yang ada; jangan membuat backend kedua atau menjalankan service ini terhadap `DATABASE_URL` yang sama. |
| `ambilRiwayatChat(proyek_id)` dan `resetRiwayatChat` | Query riwayat dan `DELETE` hanya memfilter `proyek_id`. Pemeriksaan kepemilikan sebelumnya bukan alasan untuk menghilangkan filter `user_id` dari query data. | Setiap baca/tulis/hapus riwayat dibatasi bersama oleh pemilik dari sesi dan ID proyek, serta proyek harus dimiliki akun itu. |
| `ambilRiwayatChatFull` memakai `ORDER BY created_at ASC LIMIT 50` | Ini mengambil 50 pesan tertua, bukan 50 pesan terbaru. Timestamp sama juga tidak memiliki urutan pemecah seri. | Ambil jendela terbaru dengan batas server, lalu tampilkan kronologis memakai urutan stabil (`created_at` dan ID). Validasi nilai limit. |
| `peran` menerima `system`/`tool`; metadata menampung `tool_calls` | Riwayat yang disimpan bisa menjadi sumber instruksi tak tepercaya atau membawa payload/provider metadata. | Simpan pesan aplikasi yang diizinkan; jangan menerima role `system` dari klien atau memutar ulang tool-call seolah tepercaya. Metadata harus allowlist dan tanpa token, prompt penuh, atau respons provider mentah. |
| Prompt meminta `bedah_dokumen`, `ambil_dokumen`, dan `lacak_proyek` | Draf endpoint hanya melakukan satu chat completion sederhana; tidak ada tool-calling handler di kode yang diberikan, dan nama-nama alat itu belum ditemukan sebagai implementasi. | Jangan menjanjikan tool yang belum ada. Jika nanti ada, backend memilih tool lewat allowlist dan setiap tool menegakkan izin sendiri; model tidak menentukan pemilik atau cakupan data. |
| Jawaban contoh menyebut progres 65% | Nilai itu tidak ada pada tabel proyek Gustafta dan tidak didukung alat yang berjalan. | Hapus angka contoh atau tandai sebagai fixture fiktif. Respons nyata hanya boleh menyatakan progres jika ada sumber terverifikasi. |
| `workroom_log` dan potongan pesan 200 karakter | Tabel log itu tidak cocok dengan skema yang diperiksa; potongan pesan tetap dapat berisi rahasia atau data proyek. | Jangan menambah tabel paralel atau menaruh isi pesan di log. Catat metadata minimum melalui audit yang disetujui. |
| Seed dengan ID tetap dan curl Bearer JWT | Seed mengasumsikan tabel/user/proyek contoh yang tidak tersedia, tidak aman dijalankan berulang, dan endpoint memakai pola auth berbeda dari aplikasi. | Jangan jalankan. Tes nantinya harus menggunakan fixture sintetis dalam database uji terisolasi dan sesi Gustafta. |

Ada juga ketidaksesuaian pada contoh implementasi: route mengambil `pool` dari service meski tidak diekspor; `ambilRiwayatChatFull` baru muncul pada potongan tambahan dan belum konsisten dengan export awal. Fungsi reset menghapus semua riwayat berdasarkan proyek setelah pemeriksaan terpisah, sehingga harus dibatasi ulang oleh pemilik pada operasi hapus. Reset adalah penghapusan riwayat dan UI nantinya harus menjelaskan cakupan serta meminta konfirmasi.

Seluruh pesan chat proyek dan metadata proyek tetap merupakan data privat bila dikirim ke Muse. System prompt yang meminta model mengabaikan proyek lain bukan kontrol akses; isolasi harus ditegakkan oleh query server, riwayat yang dibatasi pemilik/proyek, dan daftar alat yang diizinkan. Draf ini juga belum memiliki persetujuan pengiriman data atau penanganan kegagalan provider.

Kesimpulan: ide riwayat terpisah per proyek dapat dipakai sebagai kebutuhan produk, tetapi skema, endpoint, prompt, seed, respons contoh, dan tes pada lampiran tidak siap dijalankan. Render, migrasi, serta panggilan Muse/provider tetap ditahan. Spesifikasi Bedah Dokumen yang dipakai sebagai acuan: `docs/bedah-dokumen-muse-compatible-spec.md`.

## Bedah Dokumen yang sudah berjalan

Ini adalah alur tersendiri, bukan integrasi Muse atau pemrosesan otomatis dari Ruang Proyek:

1. Upload langsung menyimpan file di direktori `uploads`, mengekstrak PDF/TXT secara lokal, lalu menjalankan analisis latar belakang. Untuk gambar dan PDF scan, gambar asli atau halaman hasil render dikirim ke GPT-4o Vision. Teks yang diekstrak (hingga 12.000 karakter untuk ringkasan) dikirim ke model analisis.
2. Provider utama memakai klien OpenAI-compatible Gustafta (Replit AI Integration proxy bila tersedia, jika tidak memakai `OPENAI_API_KEY`). Jika analisis gagal, prompt yang sama dicoba ke DeepSeek, NVIDIA, lalu OpenRouter. Chat dokumen memakai provider utama dan OpenRouter sebagai fallback; catatan regulasi memakai provider utama, OpenRouter, lalu DeepSeek.
3. **Ambil dari Ruang Simpan** memeriksa kepemilikan file dan mengambil teks/chunks atau mengekstrak lokal. Route ini tidak membuat ringkasan AI: ia menandai baris selesai dengan teks placeholder. Chat berikutnya mengirim hingga 28.000 karakter ekstrak ke model. Pesan UI saat ini menyebut “sedang dianalisis AI”, sehingga status yang terlihat tidak cocok dengan pekerjaan route tersebut.
4. Database menyimpan ekstrak dokumen, ringkasan, checklist, percakapan, dan catatan regulasi. API detail mengembalikan seluruh baris (`SELECT *`), termasuk teks ekstrak; UI yang diperiksa memakai riwayat chat tetapi tidak memakai teks ekstrak dari respons detail.
5. Analisis latar belakang dijalankan sebagai pekerjaan fire-and-forget di proses server, bukan antrean kerja yang dapat dipulihkan. Baris analisis dan kuota memang tersimpan, tetapi proses restart dapat meninggalkan status `analyzing`.
6. Tombol hapus hanya menghapus baris `document_analyses`. Untuk upload langsung, file fisik di `uploads` tidak dihapus oleh route tersebut. File asal Ruang Simpan memang harus tetap dipertahankan ketika hanya analisisnya dihapus.
7. Jalur re-ekstraksi mencari file di `uploads/bedah-dokumen`, sedangkan upload umum menyimpannya di `uploads`. Berdasarkan konfigurasi yang diperiksa, file upload langsung tidak berada di lokasi yang dicari jalur re-ekstraksi.

Pada layar upload yang diperiksa, pengguna diberi tahu bahwa AI akan menganalisis dokumen, tetapi tidak diberi tahu provider mana yang dapat menerima gambar/teks atau bahwa fallback dapat mengirim prompt yang sama ke provider lain. Ini adalah temuan kode/UI, bukan penilaian kepatuhan hukum. Catatan regulasi juga meminta model selalu mutakhir, tetapi route tersebut tidak menambahkan sumber regulasi terverifikasi ke prompt.

## Alur yang direkomendasikan saat ini

```text
Pengguna login
     |
     v
Ruang Proyek membaca proyek milik akun
     |
     +--> generator lokal: render templat tanpa provider eksternal
     |
     +--> tab konsultasi: buka Klinik tanpa membawa data proyek
     |
     +--> file: hanya tautkan file milik akun melalui Ruang Simpan

Muse: tidak dipanggil
```

Jangan menambahkan transfer percakapan Klinik ke Ruang Proyek secara diam-diam. Jangan menafsirkan tautan ke Klinik sebagai persetujuan memakai konteks proyek.

## Batas data

Data berikut harus dianggap privat, termasuk saat sudah diringkas atau diubah bentuk:

- nama proyek, pemberi kerja/klien, lokasi, deskripsi, status, jadwal, dan revisi;
- nilai kontrak, pendapatan, biaya, catatan costing, dan hasil laba-rugi;
- checklist, status dokumen, catatan administrasi, serta ID/metadata file;
- isi, ringkasan, ekstrak, OCR, embedding, atau klasifikasi dari dokumen tertaut;
- percakapan dan jawaban yang berasal dari kasus atau file proyek.

Menghilangkan nama klien tidak otomatis membuat isi proyek anonim. Ringkasan file dan angka agregat tetap dapat mengungkap informasi proyek; keduanya tidak boleh dikirim ke Muse pada tahap ini.

| Sumber | Penggunaan di tahap rancangan |
|---|---|
| Contoh publik/sintetis yang tidak berasal dari akun atau dokumen nyata | Boleh menjadi fixture offline/mock; tidak ada API nyata |
| Data proyek pengguna, costing, checklist, atau percakapan | Tidak dikirim |
| File Ruang Simpan dan semua turunannya | Tidak dikirim ke Muse pada rancangan ini; Bedah Dokumen saat ini memiliki jalur provider terpisah yang perlu ditinjau sendiri |
| Field etalase yang memang dipublikasikan pemilik | Tetap hanya untuk etalase; bukan izin pemrosesan oleh model |
| Secret, token sesi, URL file, atau kredensial penyimpanan | Tidak pernah masuk ke prompt, browser output, atau log provider |

## Tahapan yang aman

### Tahap 0 — rancangan ini

- Tidak ada panggilan ke Meta, tidak ada secret, tidak ada benchmark API.
- Tidak ada perubahan provider, endpoint, UI, database, data pengguna, atau deployment.
- Analisis nilai Muse dilakukan berdasarkan kebutuhan produk dan fixture publik/sintetis, bukan proyek nyata.

### Tahap 1 — pembuktian nilai tanpa API

Hanya jika pemilik ingin menilai manfaat lebih lanjut, tentukan satu tugas yang spesifik, misalnya menyusun draf laporan kemajuan dari contoh fiktif. Bandingkan hasil yang diharapkan dengan generator lokal dan alur AI yang sudah tersedia tanpa mengirim data ke provider. Bila manfaat tidak jelas, hentikan: tidak perlu menambahkan Muse ke Ruang Proyek.

Mock hanya menguji kontrak input/output dan pengalaman alur; mock tidak membuktikan kualitas, latensi, biaya, ataupun kepatuhan Meta.

### Tahap 2 — evaluasi API terisolasi (persetujuan terpisah)

Panggilan API hanya dapat dipertimbangkan lewat tugas dan persetujuan baru. Evaluasi awal harus:

- memakai environment yang terisolasi dan data proyek sintetis/publik;
- memastikan database uji benar-benar terpisah dari database production;
- memakai secret server-only dan konfigurasi model yang di-allowlist;
- tidak memakai endpoint konsultasi pelanggan, file storage, chat pelanggan, atau data akun;
- mengukur kualitas, sumber yang dipakai, jawaban saat bukti kurang, latensi, timeout, token, biaya, dan kegagalan;
- membuktikan provider aplikasi tetap sama saat Muse mati;
- memiliki batas pengeluaran, pencatatan tanpa konten, dan kill switch.

Harness Muse yang sudah ada adalah harness evaluasi terpisah, bukan endpoint Ruang Proyek. Jangan menjalankan mode live sebagai bagian dari rancangan ini.

### Tahap 3 — kemungkinan data proyek pengguna (keputusan terpisah)

Tahap ini belum disetujui. Sebelum data pengguna atau dokumen dikirim:

1. Tinjau ulang dokumentasi resmi Meta, ketentuan penggunaan, mode pemrosesan, retensi, lokasi pemrosesan, dan harga pada saat keputusan dibuat. Standard mode saja tidak menyelesaikan seluruh risiko privasi.
2. Tentukan dasar pemrosesan dan berikan pemberitahuan yang jelas sebelum pengguna memilih memakai provider eksternal.
3. Minta persetujuan spesifik per operasi. Persetujuan untuk satu proyek/file tidak menjadi izin atas seluruh Ruang Simpan, proyek lain, atau riwayat percakapan.
4. Pilih data minimum yang diperlukan. Jangan mengirim URL download, bearer token, credential, atau seluruh objek proyek.
5. Backend harus mengambil pemilik dari sesi, memverifikasi proyek, mengecek ulang bahwa setiap file terpilih milik pemilik dan benar-benar tertaut ke proyek itu, serta menolak file yang tidak tersedia atau tidak lagi diizinkan.
6. Hasil harus berupa draf; pengguna memeriksa sumber dan isi sebelum memakainya. Muse tidak mengubah data proyek, mengirim dokumen, membuat keputusan kontrak, atau menyetujui tindakan.
7. Catat provider/model, status, durasi, penggunaan token bila tersedia, dan kategori error saja. Jangan mencatat prompt, jawaban, file, identitas, atau nilai proyek.
8. Sediakan cara mencabut penggunaan selanjutnya dan prosedur insiden/retensi. Jangan menjanjikan penghapusan data provider sebelum mekanismenya diverifikasi.

## Risiko dan perlindungan

- **Kebocoran lintas pemilik:** jangan menerima `user_id` atau daftar file sebagai bukti izin dari model/klien. Periksa kepemilikan pada setiap permintaan server.
- **Kebocoran lintas proyek:** pencarian atau konteks dibatasi pada proyek aktif yang dimiliki pemanggil; jangan memakai daftar Ruang Simpan lengkap sebagai konteks otomatis.
- **File tidak lagi tertaut:** periksa ulang hubungan file saat permintaan berlangsung, bukan hanya saat proyek pertama kali disimpan.
- **Publikasi disalahartikan:** `isShowcased`, `showValue`, dan `showClient` hanya mengendalikan etalase; tidak memberikan consent untuk AI eksternal.
- **Prompt injection pada dokumen:** jika di masa depan file diproses, isinya tetap data tidak tepercaya, bukan instruksi atau otorisasi alat.
- **Keluaran mengarang:** setiap klaim harus merujuk sumber yang benar-benar digunakan; bila bukti tidak cukup, minta klarifikasi atau nyatakan keterbatasan.
- **Tindakan tanpa izin:** AI hanya boleh membuat draf. Perubahan proyek, pengiriman, pembayaran, pengajuan, atau keputusan bisnis tetap memerlukan kontrol manusia dan jalur aplikasi yang sah.
- **Kegagalan/hasil tak pasti:** jangan mengulang panggilan atau mengirim jawaban kedua secara diam-diam. Status harus dapat diperiksa, dengan biaya dan dampak yang tidak diduplikasi.

## Ukuran untuk memutuskan apakah Muse layak

Jangan mengukur keberhasilan dari kesan atau klaim vendor. Jika uji terisolasi kelak disetujui, tetapkan terlebih dahulu:

- tugas proyek yang spesifik dan saat ini belum ditangani baik oleh fitur lokal;
- kebenaran terhadap sumber dan kemampuan menyatakan bukti tidak cukup;
- penghematan waktu yang diukur terhadap baseline lokal;
- biaya per hasil yang benar-benar terukur, batas maksimal biaya, dan frekuensi penggunaan;
- waktu respons, kegagalan, kemudahan koreksi, serta kebutuhan tinjauan manusia;
- tidak ada data privat keluar dan tidak ada tindakan yang dilakukan tanpa persetujuan.

Jika Muse tidak memberi peningkatan terukur atas generator lokal atau provider yang sudah dipakai di Klinik, abaikan integrasi di Ruang Proyek.

## Keputusan yang ditahan

- Belum membangun konsultasi AI yang sadar konteks proyek.
- Belum mengirim field proyek, percakapan, dokumen, metadata, ringkasan, atau turunannya ke Muse atau provider lain.
- Belum mengubah tab Konsultasi AI, route, skema, generator, atau provider.
- Belum membuat worker, indeks dokumen, atau alur pembacaan berkas.
- Tidak memindahkan hosting ke Render; Render tetap tertunda.

## Sumber kode yang diperiksa

- `client/src/pages/ruang-proyek.tsx`
- `server/ruang-proyek-routes.ts`
- `shared/schema.ts:3007-3029`
- `client/src/pages/workroom-detail.tsx`
- `client/src/lib/workroom-domains.ts`
- `docs/meta-muse-integration-architecture.md`
- `.local/tasks/pilot-meta-muse-multiclaw.md`
- `.agents/memory/external-document-grants.md`
- `.agents/memory/kb-context-visibility-transition.md`
