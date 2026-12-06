# Rancangan Muse untuk Ruang Proyek

## Keputusan

**Jangan aktifkan Muse di Ruang Proyek sekarang.** Berdasarkan alur aplikasi yang ada, manfaat tambahannya belum terbukti:

- Tab **Konsultasi AI** hanya membuka Klinik Konsultasi umum. Tab itu tidak mengirim ID proyek, data proyek, daftar dokumen, atau riwayat konsultasi.
- **Generator Dokumen** mengisi templat lokal di browser dari beberapa field proyek; tidak memanggil model AI.
- Route Ruang Proyek yang ditemukan menangani CRUD proyek dan etalase, bukan analisis Muse.

Karena itu, integrasi langsung saat ini berisiko menambah pemrosesan data privat tanpa memperkuat alur yang benar-benar sudah ada. Muse hanya patut dipertimbangkan lagi jika ada kasus penggunaan dalam proyek yang terbukti memberi nilai tambah dan batas data mendapat persetujuan. Rancangan ini tidak melakukan panggilan API atau mengirim data.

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
| Etalase publik | Proyek tampil bila pemilik mengaktifkan etalase; nilai kontrak dan nama klien memerlukan pilihan tambahan | Pilihan menampilkan data di etalase bukan persetujuan untuk mengirimnya ke Muse |

Backend mengambil identitas dari sesi login untuk daftar dan operasi proyek, lalu membatasi proyek ke `user_id` tersebut. Saat file ditautkan di `linkedFileIds` atau `adminDocs.fileId`, backend mengecek file berada di Ruang Simpan milik akun yang sama. Daftar file bukan kewenangan luas untuk membaca isi; setiap alur AI mendatang tetap harus memeriksa pemilik, proyek, dan pilihan file pada server saat permintaan dilakukan.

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
| File Ruang Simpan dan semua turunannya | Tidak dikirim |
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
