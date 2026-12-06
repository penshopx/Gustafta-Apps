# Rancangan Muse untuk Klinik Konstruksi dan Workroom SBU

## Ringkasan keputusan

**Belum menghubungkan Muse ke Klinik Konstruksi atau Workroom.** Untuk tahap ini, Muse hanya layak dipertimbangkan sebagai eksperimen internal terisolasi. Tidak ada panggilan API, perubahan provider aktif, perubahan database, atau pengiriman data pengguna.

Alur produk perlu dibaca sebagai tiga hal yang berhubungan tetapi tidak sama:

1. **Klinik Konstruksi** (`/klinik-konsultasi`) adalah pintu masuk publik yang menampilkan loket AI dan jalur operator.
2. **Loket SBU** (`/sbu-claw`) adalah percakapan dengan Claw spesialis; jalur ini tidak sama dengan analisis Workroom.
3. **Workroom domain SBU** (`/workroom?domain=sbu`) adalah ruang kerja bertahap yang dimulai setelah pengguna memilih untuk menggarap kasus. Isinya milik akun dan melalui kendali backend.

Tautan dari Klinik menuju Workroom adalah navigasi, bukan bukti bahwa riwayat percakapan loket, data akun, atau dokumen otomatis berpindah ke Workroom.

## Kondisi saat ini yang terverifikasi

- Halaman Klinik menampilkan loket SBU menuju `/sbu-claw`, jalur operator melalui WhatsApp, dan pilihan Workroom SBU menuju `/workroom?domain=sbu`.
- Klinik menjelaskan layanan konsultasi umum dan fallback operator. Pemeriksaan kode saat rancangan ini dibuat tidak menemukan antrean tiket konsultasi atau dashboard penanganan tiket; rancangan tidak boleh mengasumsikan data tiket siap dikirim ke Muse.
- Workroom memiliki domain SBU dengan tahapan identifikasi, persyaratan, dokumen, pengajuan, review manusia, serta terbit/arsip.
- Route Workroom mengharuskan login dan memeriksa kepemilikan ruang untuk membaca atau mengubah detail, sumber, catatan, keputusan gerbang, dan analisis.
- Analisis Workroom saat ini menggunakan OpenAI `gpt-4o`. Input prompt analisis disusun dari judul dan nilai teks di konteks Workroom; sumber harus tersedia dan tinjauan harus lolos, tetapi jangan menganggap isi file sumber otomatis dimasukkan ke prompt.
- Sebelum panggilan, sistem mengunci identitas eksekusi dan anggaran, memastikan status/versi tinjauan, menolak sumber yang tidak tersedia, membatasi ukuran input/keluaran, dan memvalidasi keluaran terhadap skema ketat.
- Jika panggilan mungkin sudah dimulai tetapi hasilnya tidak pasti, status dicatat sebagai `uncertain`; sistem meminta pengguna memeriksa riwayat dan tidak mengulang otomatis. Hasil terlambat setelah perubahan review juga tidak boleh ditulis.
- Adapter Muse dan harness evaluasi yang sudah ada hanya untuk evaluasi non-streaming yang terpisah, bukan provider pada route Workroom pelanggan. Harness memiliki jalur live berbayar yang dijaga flag/konfirmasi; **jalur live itu tidak dijalankan untuk rancangan ini**.
- Dokumen integrasi yang ada mencatat database development berisiko berbagi dengan production. Karena pemisahan belum dipastikan, jangan menjalankan evaluasi API nyata melalui chat atau data aplikasi.

## Peta alur saat ini

```text
Pengunjung
   |
   +--> Klinik Konstruksi (/klinik-konsultasi)
          |
          +--> Loket SBU (/sbu-claw)
          |      Percakapan Claw; tetap pada provider/rute saat ini
          |
          +--> Operator manusia (WhatsApp)
          |
          +--> Workroom SBU (/workroom?domain=sbu)
                  Pengguna login dan memulai ruang kerja
                  |
                  +--> Gustafta memeriksa pemilik, konteks, sumber,
                  |    versi review, gerbang manusia, eksekusi, anggaran
                  |
                  +--> Provider analisis saat ini: OpenAI gpt-4o
                       Hasil tervalidasi disimpan sebagai deliverable
                       Keputusan tetap pada manusia (◆)
```

Jangan menghubungkan percakapan loket ke konteks Workroom secara diam-diam. Jika suatu hari handoff percakapan diinginkan, itu membutuhkan keputusan produk terpisah, persetujuan pengguna yang jelas, minimisasi konteks, dan pemeriksaan kepemilikan data.

## Batas data untuk rancangan ini

| Jenis data | Contoh | Boleh dikirim ke Muse sekarang? |
|---|---|---|
| Materi publik sintetis | Pertanyaan uji rekaan dan potongan regulasi yang sudah dipublikasikan | Tidak ada panggilan nyata pada tahap ini; boleh dipakai untuk fixture offline/mock |
| Percakapan loket | Isi chat, identitas/nomor akun, riwayat konsultasi | Tidak |
| Konteks Workroom | Nama perusahaan, kualifikasi, keadaan berkas, catatan kasus | Tidak |
| Sumber dan berkas | Dokumen Ruang Simpan yang ditautkan, salinan versi sumber, metadata file | Tidak |
| Turunan data privat | Ringkasan dokumen, ekstrak, klasifikasi, skor, atau catatan yang dapat mengidentifikasi kasus | Tidak |
| Log aplikasi | Isi prompt, jawaban, token bearer, identifier sensitif | Tidak boleh dicatat/dikirim sebagai telemetri Muse |

Ringkasan tetap merupakan data privat jika berasal dari dokumen atau kasus pengguna. Menghapus nama perusahaan saja belum cukup untuk menjadikannya data sintetis. Sampai ada keputusan baru, seluruh data kasus dan turunannya tetap berada pada jalur Gustafta yang sekarang.

## Rancangan arsitektur yang disarankan

### Tahap 0 — rancangan dan mock offline (cakupan pekerjaan ini)

- Dokumentasikan peta alur, batas privasi, dan kriteria keberhasilan.
- Jika membutuhkan evaluasi format, gunakan mock lokal dengan input sintetis/public yang tidak berasal dari akun, percakapan, dokumen, atau Workroom nyata.
- Jangan menambahkan key, mengaktifkan flag live, menjalankan script evaluator live, memanggil endpoint chat, atau melakukan perubahan pada database.
- Hasil evaluasi mock hanya membuktikan perilaku kode/mock; tidak membuktikan mutu, latensi, biaya, atau ketersediaan Meta API.

### Tahap 1 — evaluasi Muse terisolasi (keputusan dan izin terpisah)

Hanya boleh dipertimbangkan setelah pemilik menyetujui tahap baru dan semua prasyarat di bawah dipenuhi. Evaluasi harus memakai sumber publik yang sudah diverifikasi serta pertanyaan sintetis yang ditinjau manusia; tidak boleh menyentuh akun pelanggan, database aplikasi, atau route chat biasa. Laporkan hasil Muse terpisah dari loket maupun Workroom.

```text
Fixture publik/sintetis yang ditinjau
              |
              +--> Provider Gustafta pembanding
              |
              +--> Adapter Muse evaluasi (server-side, terbatas)
                           |
                           +--> ukur hasil/latensi/usage yang benar-benar diterima
                                tanpa menyimpan prompt atau jawaban sensitif
```

Adapter Muse yang ada dapat menjadi bahan evaluasi terisolasi; jangan mengubahnya menjadi provider Workroom atau menggunakannya melalui chat pelanggan. Karena database dev/prod belum dinyatakan terpisah, jangan memakai route aplikasi yang membaca atau menulis database untuk uji ini.

### Tahap 2 — kemungkinan uji Workroom, bukan persetujuan integrasi

Jika tahap evaluasi terisolasi lulus dan pemilik mengizinkan studi lanjutan, desain integrasi Workroom perlu kembali ditinjau sebelum implementasi. Setidaknya:

- Pemilihan Muse harus server-side, allowlist untuk Workroom SBU internal yang ditentukan, nonaktif secara default, dan tidak dapat dipilih dari body permintaan.
- API key hanya boleh berada di secret server pada lingkungan development yang benar-benar terisolasi. Browser, prompt, database, dan log tidak boleh menerima key.
- Otorisasi pemilik, pemeriksaan sumber/review, batas input/output, batas anggaran, validasi schema, gerbang manusia, dan execution ledger saat ini tetap wajib.
- Jangan menganggap Muse boleh membaca sumber berkas hanya karena sumber telah ditautkan. Tetapkan secara eksplisit data yang masuk ke prompt; jangan mengirim bytes, ringkasan, nama file, atau metadata berkas sebelum ada dasar dan persetujuan terpisah.
- Untuk kegagalan sebelum keluaran tersedia, jalur percobaan harus terlihat dan dapat kembali ke provider aktif tanpa mengubah perilaku Workroom normal. Setelah keluaran parsial atau status panggilan tak pasti, jangan mulai jawaban kedua atau mengulang otomatis; pertahankan status eksekusi yang dapat diaudit.
- Hasil Muse harus melewati validasi struktur dan pemeriksaan sumber yang sama. Muse tidak dapat membuat keputusan, menyetujui gerbang, mengajukan SBU, mengirim dokumen, atau melakukan tindakan eksternal.
- Pertahankan pencatatan minimal: provider/model, status, durasi, penggunaan token jika tersedia, dan kategori error. Jangan log prompt, isi jawaban, dokumen, identitas, atau token.

Tidak ada persetujuan untuk melaksanakan tahap ini dalam pekerjaan sekarang.

## Evaluasi tanpa klaim yang belum terbukti

Fixture mock/offline sebaiknya menguji:

1. Kasus publik/sintetis dengan sumber resmi yang sudah diperiksa; catat judul, versi, dan tanggal sumber.
2. Jawaban benar-benar terbatas pada fakta fixture; tidak mengarang pasal, prosedur, kelayakan, atau status resmi.
3. Respons jelas ketika bukti tidak cukup, sumber gagal tersedia, atau pertanyaan berada di luar cakupan.
4. Keluaran mengikuti struktur yang diminta dan ditolak bila tidak valid.
5. Tidak ada akses data akun, penggunaan alat, perubahan data, atau keputusan gerbang.
6. Tidak ada konten prompt/jawaban di log mock.

Untuk evaluasi API nyata di masa depan, metrik minimal ialah kesesuaian sumber, ketidakpastian/halusinasi, mutu bahasa Indonesia, latensi, timeout, rate limit, hasil validasi, biaya berdasarkan usage provider yang nyata, serta kemampuan kembali ke provider aktif. Hasil benchmark Muse dari pihak lain bukan bukti kinerja pada Gustafta. Belum ada kesimpulan mutu/biaya/latensi Workroom Muse yang boleh diklaim.

## Prasyarat sebelum API nyata atau data pengguna dipertimbangkan

- Pisahkan dan verifikasi database development dari production; dokumentasi proyek saat ini menyebut pemisahan belum dapat diasumsikan.
- Baca ulang dokumentasi resmi Meta tepat sebelum uji untuk model, endpoint, mode data, retensi, lokasi pemrosesan, ketentuan penggunaan, rate limit, dan harga.
- Dapatkan persetujuan eksplisit pemilik untuk panggilan berbayar dan kategori data yang boleh diproses. Uji pertama tetap tanpa data pengguna.
- Pastikan pemakaian Standard mode dan tinjau seluruh persyaratan privasi, kontrak, dan hukum yang berlaku; pilihan mode tidak dengan sendirinya menyelesaikan retensi atau lokasi data.
- Tetapkan allowlist akun/Workroom internal, kuota biaya maksimum, pembatasan volume, audit tanpa konten sensitif, pemantauan, tombol penghentian, dan uji pemulihan.
- Persetujuan akses pelanggan, pengiriman dokumen privat, ringkasan, percakapan Klinik, atau konteks Workroom harus menjadi keputusan tersendiri, bukan konsekuensi otomatis dari keberhasilan pilot.
- Siapkan rollback yang menonaktifkan jalur Muse dan mempertahankan provider aktif, tanpa migrasi database atau perubahan data.

## Keputusan yang ditahan

- Tidak menambahkan domain Klinik baru: Workroom SBU sudah tersedia dan menjadi tujuan tindakan bertahap. Kebutuhan domain lain harus dibuktikan terpisah.
- Tidak membangun antrean tiket atau triase konsultasi dalam rancangan ini; keberadaan alur tiket Klinik belum ditemukan.
- Tidak menyatakan Muse “diadopsi” untuk pengguna. Hasil saat ini hanya: layak dipertimbangkan sebagai eksperimen internal yang terisolasi, setelah persetujuan dan prasyarat terpisah.
- Tidak memindahkan hosting ke Render. Render tetap tertunda.
- Tidak mengubah database, provider Workroom OpenAI `gpt-4o`, prompt, endpoint, UI, secret, ataupun jalur pelanggan.

## Bukti sumber kode

- `client/src/pages/klinik-konsultasi.tsx` — loket SBU, jalur operator, dan tautan Workroom domain SBU.
- `client/src/lib/workroom-domains.ts` — definisi domain Workroom SBU dan bidang konteksnya.
- `client/src/pages/workroom-detail.tsx` — permintaan analisis, sumber/versi, gerbang manusia, riwayat, dan anggaran di UI.
- `shared/workroom-analysis-policy.ts` — provider/model dan batas analisis saat ini.
- `server/lib/workroom-analysis.ts` — pemeriksaan sumber/review, payload model, validasi, execution ledger, dan status uncertain.
- `server/routes.ts:27439-27557` — registry domain, termasuk SBU.
- `server/routes.ts:27585-27982` — route Workroom terautentikasi, pemeriksaan kepemilikan, analisis, serta anggaran.
- `server/lib/meta-muse-pilot.ts` — adapter Muse non-streaming yang terisolasi dari route pelanggan.
- `scripts/evaluate-meta-muse.ts` — harness evaluasi yang memiliki jalur live berbayar terjaga; tidak dijalankan untuk rancangan ini.
- `docs/meta-muse-integration-architecture.md` — arsitektur integrasi Muse dan batas isolasi yang telah dirumuskan.
