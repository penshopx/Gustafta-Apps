# Rancangan Integrasi Meta Muse yang Aman

## Tujuan

Menguji Meta Model API sebagai opsi model untuk Gustafta tanpa mengganti model aktif, mengubah perilaku pengguna, atau menyentuh database aplikasi. Rancangan ini belum mengaktifkan provider, menambahkan secret, atau mengirim data ke Meta.

## Pembagian peran dan keputusan hosting

Rancangan mengikuti pemisahan **4 peran, 1 alur**, tanpa menjadikan setiap peran sebagai aplikasi atau layanan baru:

1. **Replit — membangun dan menguji Gustafta.** Pilot memakai workspace dan pola deployment Gustafta yang sudah ada.
2. **Meta Muse — opsi model eksperimental.** Yang dimaksud ialah model melalui Meta Model API, bukan kemampuan atau sesi chat pada situs konsumen Meta AI.
3. **Backend Gustafta — pengendali dan pelaksana alat.** Autentikasi, otorisasi, kuota, prompt, RAG, allowlist alat, dan eksekusi alat tetap di server Gustafta.
4. **Hosting — pertahankan deployment Gustafta saat ini.** Metadata deployment yang diperiksa menunjukkan Replit Autoscale. Render bukan prasyarat pilot dan tidak disetujui sebagai tujuan migrasi.

Pilot tidak membuat Gustafta baru dan tidak memindahkan hosting. Jika Render ingin dipertimbangkan kemudian, evaluasi migrasi hosting secara terpisah—termasuk data, deployment, domain, biaya, pemantauan, dan rencana pemulihan—serta minta persetujuan sebelum perubahan.

## Temuan pada aplikasi saat ini

- Chat non-stream dan streaming mempertahankan satu jalur utama di `POST /api/messages` dan `POST /api/messages/stream`. Keduanya menjalankan pemeriksaan akses dan kuota, membangun prompt, serta mengambil konteks RAG sebelum memanggil model.
- `server/lib/model-router.ts` memiliki fallback untuk OpenAI, DeepSeek, Qwen, dan Gemini pada sebagian fungsi. Router menyediakan mode non-stream dan streaming.
- Tidak semua fitur AI memakai router tersebut. Sebagian endpoint dan chat memakai percabangan provider langsung berdasarkan `agent.aiModel`.
- Daftar model agen di `shared/schema.ts` belum mencantumkan model Muse. Pilot tidak boleh mengubah daftar model atau menyimpan pilihan provider baru ke database.
- Lingkungan development saat ini berisiko berbagi database dengan production. Memakai endpoint chat biasa untuk uji dapat menyimpan pesan, memakai kuota, atau memuat konteks pengguna. Karena itu, jangan menjalankan uji percakapan nyata melalui database tersebut.
- Pemeriksaan database Replit menemukan database development berisi tabel aplikasi, tetapi database production Replit belum tersedia. Target database yang dipakai deployment produksi belum terverifikasi; jangan menyimpulkan kedua lingkungan sudah terpisah.

## Arsitektur sasaran

```text
Pengunjung / admin penguji
          |
          v
Endpoint chat Gustafta yang sudah ada
  autentikasi, otorisasi, kuota, prompt, RAG
          |
          v
Pemilih model khusus pilot (server-side, allowlist)
          |                              |
          | pilot aktif untuk Claw uji   | selain pilot / flag mati
          v                              v
Meta Model API                    Jalur provider Gustafta sekarang
          |
          +---- gagal sebelum jawaban mulai ----> fallback ke jalur sekarang
```

Provider Muse berada di belakang backend Gustafta. Browser tidak pernah menerima API key atau memanggil Meta secara langsung. Identitas Claw uji ditentukan oleh konfigurasi server yang eksplisit; jangan menerima nama provider atau base URL arbitrer dari body permintaan.

Jika model meminta penggunaan alat, permintaan itu hanya menjadi masukan bagi backend. Server harus memeriksa alat terhadap allowlist dan otorisasi akun sebelum mengeksekusinya; model tidak memperoleh akses langsung ke database, kredensial, atau endpoint arbitrer. Pilot awal tetap tanpa tool-calling.

## Isolasi pilot

1. **Tahap tanpa API nyata:** uji adapter memakai mock HTTP dan prompt sintetis. Tidak ada secret dan tidak ada database yang disentuh.
2. **Tahap staging terisolasi:** setelah tersedia database development yang benar-benar terpisah, pasang secret khusus development dan gunakan satu Claw uji internal dengan sumber publik/sintetis saja.
3. **Tahap canary internal:** hanya akun admin yang dapat memakai Claw uji. Semua Claw lain tetap pada provider sekarang.
4. **Perluasan:** hanya setelah hasil uji disetujui, melalui perubahan dan persetujuan terpisah. Tidak ada perpindahan otomatis ke pelanggan.

Karena database development/production belum boleh diasumsikan terpisah, tahap kedua dan seterusnya belum aman dijalankan pada lingkungan sekarang.

## Konfigurasi dan rahasia

- Gunakan secret server-only `META_MUSE_API_KEY` untuk konfigurasi pilot; nama internal ini tidak menyatakan format key Meta.
- Gunakan nilai base URL resmi yang diverifikasi dari dokumentasi Meta: `https://api.meta.ai/v1`. Jangan izinkan pengguna mengubah URL ini.
- Gunakan model ID yang diizinkan eksplisit, misalnya `muse-spark-1.3` untuk pilot; jangan mengambil nama model dari permintaan publik.
- Sakelar pilot harus nonaktif secara default. Jika sakelar mati, kode menjalankan persis provider dan urutan fallback yang berlaku sekarang.
- Jangan memakai field `customApiKey` milik agen untuk key bersama. Key penyedia platform tidak boleh disimpan dalam database atau ditampilkan di panel agen.
- Jangan memasang secret di environment `shared` atau `production` untuk pilot. Jangan meminta atau mengirim key melalui percakapan.

## Data dan privasi

- Gunakan **Standard mode**. Jangan gunakan Contributor mode karena dokumentasi Meta menyatakan konten dapat dipakai untuk melatih model.
- Standard mode bukan pengganti pemeriksaan kebijakan retensi, pemrosesan, dan lokasi data Meta. Selesaikan peninjauan ketentuan tersebut sebelum data pelanggan dikirim.
- Pilot hanya memakai prompt dan sumber publik/sintetis. Jangan memasukkan data Ruang Simpan, Project Brain, informasi pribadi, dokumen pelanggan, atau tender yang tidak publik.
- Untuk pertanyaan status SBU pribadi, sumber awal yang disetujui adalah catatan Data Master milik akun. Catatan itu harus disebut sebagai data internal tersimpan, bukan status resmi atau langsung dari Portal SBU; integrasi Portal SBU bukan bagian dari pilot Muse.
- Otorisasi, kuota, batas akses, perakitan prompt, dan RAG tetap dikuasai server Gustafta. RAG serta embedding yang sudah berjalan tidak otomatis diganti oleh provider teks.
- Log hanya mencatat provider, model, status, waktu respons, jumlah token, dan kategori error. Jangan log API key, prompt, dokumen, percakapan, atau isi jawaban.

### Kontrak status SBU pribadi

Untuk status SBU akun, gunakan konteks server-side dari Data Master yang sudah ada; jangan membuat alat `cek_status_sbu` yang menyiratkan sambungan ke Portal. Jalur ini adalah pembacaan catatan, bukan tool-calling ke sumber resmi.

- **Identitas:** backend mengambil `userId` dari sesi login yang sudah diverifikasi dan membatasi query ke baris milik akun itu. Jangan menerima `user_id` dari prompt, payload model, atau nomor pengajuan sebagai pengganti autentikasi.
- **Masukan:** pertanyaan pengguna dan identitas sesi di server. Model tidak memilih akun, tabel, URL, atau sumber data.
- **Keluaran yang diizinkan:** nama perusahaan, nomor SBU yang tersimpan, status yang dicatat pengguna, masa berlaku yang tersimpan, dan tanggal catatan terakhir diperbarui.
- **Keluaran yang dilarang tanpa sumber terpisah:** tahap verifikasi/pengajuan resmi, status pembayaran, dokumen yang kurang, persetujuan/penolakan, atau tindakan lanjutan dengan tenggat.
- **Tidak ada catatan:** sampaikan bahwa catatan Data Master SBU belum tersedia untuk akun tersebut; jangan menyatakan tidak ada pengajuan resmi.
- **Sumber gagal dibaca:** sampaikan bahwa catatan tidak tersedia saat ini; jangan menebak atau menggantinya dengan lookup publik yang tidak terkait.
- Jangan memakai data dummy untuk menyatakan bahwa pemeriksaan SBU resmi sudah berfungsi.

## Fallback dan streaming

- Jalur default pelanggan tidak memasukkan Muse ke rantai fallback selama pilot.
- Untuk Claw uji non-stream, kegagalan jaringan, timeout, atau gangguan provider sebelum jawaban tersedia boleh jatuh kembali ke provider Gustafta yang sudah digunakan Claw tersebut. Catat fallback tanpa menyimpan isi pesan.
- Kesalahan konfigurasi, model tidak dikenal, atau permintaan tidak valid harus terlihat sebagai kegagalan pilot yang jelas; jangan diam-diam mengubah model dan menyatakan uji berhasil.
- Mulai dengan non-stream pada lingkungan staging. Sebelum streaming diaktifkan, buktikan kompatibilitas format SSE dan pembatalan saat klien terputus.
- Router streaming saat ini dapat meneruskan potongan yang sudah dikirim lalu menambahkan respons provider fallback jika stream putus. Untuk pilot Muse, jangan menggabungkan dua jawaban seperti itu. Pilih salah satu: buffer jawaban pilot sampai selesai sebelum dikirim, atau kirim kejadian error yang dapat dicoba ulang setelah potongan pertama; jangan memulai jawaban kedua di tengah respons pertama.

## Evaluasi dan kriteria lulus

Bandingkan model aktif dengan Muse memakai sekurangnya 20 pertanyaan SBUClaw yang telah ditinjau manusia. Gunakan sumber publik yang sama, prompt/RAG yang sama, dan nilai secara berdampingan:

- ketepatan aturan dan kesesuaian dengan sumber;
- pengakuan saat bukti tidak tersedia, bukan mengarang;
- bahasa Indonesia, istilah teknis, dan konsistensi;
- waktu respons, timeout, rate limit, serta keberhasilan fallback;
- format streaming dan penghentian saat klien membatalkan;
- input/output/cache token dan perkiraan biaya dari pemakaian yang benar-benar terukur.

Pilot lulus hanya jika tidak ada kebocoran data atau perubahan perilaku di luar Claw uji, semua hasil bisa dilacak tanpa isi prompt, dan pemilik proyek menyetujui mutu, biaya, serta latensinya.

Angka akurasi atau perbandingan model yang dicantumkan dalam materi pihak lain tidak dianggap bukti hasil Gustafta. Gunakan hanya hasil benchmark lokal yang ditinjau manusia dan pemakaian API yang benar-benar terukur.

## Rollback

Matikan sakelar pilot atau hapus allowlist Claw; provider default, prompt, database, dan data pengguna tidak perlu diubah. Jika key pernah terpasang, cabut melalui portal Meta dan hapus dari secret development. Jangan publish atau mengaktifkan untuk pelanggan sebagai bagian dari rollback/pilot ini.

## Keputusan dan prasyarat tersisa

- Claw internal mana yang akan dijadikan pilot.
- Akun/lingkungan development dengan database terpisah yang akan dipakai.
- Secret Meta sudah dibuat atau belum dan apakah pemakaian API diizinkan.
- Ambang mutu, latensi, dan biaya yang dianggap layak untuk melanjutkan.
- Tool-calling hanya dipertimbangkan setelah pilot satu putaran lulus; cakupan alat dan otorisasi perlu keputusan terpisah.

## Rujukan resmi Meta

- [Meta Model API](https://dev.meta.ai/products/meta-model-api/)
- [Meta Model API docs](https://dev.meta.ai/docs/)
- [Muse Spark](https://dev.meta.ai/docs/muse-spark)
- [Muse Wonder](https://dev.meta.ai/docs/muse-wonder)
- [Harga dan batas penggunaan](https://dev.meta.ai/docs/pricing-rate-limits)

## Hasil verifikasi dokumentasi resmi (6 Desember 2026)

- Base URL resmi adalah `https://api.meta.ai/v1`; dokumentasi menunjukkan autentikasi Bearer dengan `MODEL_API_KEY`.
- `muse-spark-1.3` tersedia dalam Standard mode. Muse Spark mendukung Chat Completions dan Responses API; Meta merekomendasikan Responses API untuk alur tool-calling/multi-step. Pilot evaluasi satu putaran memakai Chat Completions, tanpa tool, dan memakai `max_completion_tokens` (field `max_tokens` ditandai deprecated di schema resmi).
- Batas yang tercantum untuk `muse-spark-1.3`: 3.000 request/menit dan 4.000.000 token/menit per tim. API menghitung pemakaian seluruh key dalam tim bersama-sama; batas aktual perlu diperiksa kembali pada akun sebelum uji.
- Harga Standard Muse Spark yang tercantum saat pemeriksaan: input USD 1,25/1 juta token, cached input USD 0,15/1 juta token, dan output USD 4,25/1 juta token. Harga dapat berubah dan harus diperiksa kembali sebelum pemakaian berbayar.
- Dokumentasi menyatakan Standard mode tidak memakai konten untuk melatih model Meta; Contributor mode memberi izin penggunaan konten untuk pelatihan. Pilot hanya memakai Standard mode.
- Pemeriksaan ini tidak memastikan masa retensi, lokasi pemrosesan, atau seluruh ketentuan pengolahan data. Karena itu, tidak ada data pelanggan atau sumber privat yang boleh dikirim dalam pilot.
- Catatan API, model, batas, dan harga di atas adalah hasil pemeriksaan pada tanggal tersebut, bukan jaminan kondisi saat ini. Verifikasi ulang dokumentasi resmi dan batas/biaya akun sebelum setiap uji berbayar.
- Persentase akurasi Muse versus model lain yang tercantum dalam lampiran terbaru tidak dimasukkan sebagai fakta; evaluasi Gustafta memakai benchmark lokal yang ditinjau manusia.
- Gustafta memakai nama secret khusus `META_MUSE_API_KEY` sebagai konfigurasi lokal pilot; nilainya dipetakan ke header Bearer. Secret ini belum tersedia, dan belum ada pemanggilan API nyata.

## Harness evaluasi lokal

- `scripts/fixtures/meta-muse-sbu-benchmark.json` berisi 20 kasus berbasis sumber publik dari register bukti SBU. Kasus masih menunggu tinjauan manusia; pemanggilan API berbayar ditolak sampai setiap kasus memiliki `reviewedBy`.
- Jalankan `npx tsx scripts/evaluate-meta-muse.ts` untuk preflight tanpa API. Pemanggilan nyata memerlukan `--live --confirm-billable`, `META_MUSE_PILOT_ENABLED=true`, secret `META_MUSE_API_KEY`, dan semua kasus telah ditinjau. Script menolak `NODE_ENV=production`.
- Uji langsung memakai router Gustafta saat ini sebagai baseline dan meminta Muse secara berurutan; tidak menggunakan endpoint chat, database, kuota, atau sumber privat. Hasil disimpan di `generated-artifacts/meta-muse/`, yang tidak masuk Git/deployment.
- Biaya Muse dihitung dari usage response dan harga Standard di atas. Biaya baseline hanya dihitung bila harga provider saat ini diisi melalui environment `BASELINE_INPUT_USD_PER_MILLION` dan `BASELINE_OUTPUT_USD_PER_MILLION` (opsional `BASELINE_CACHED_INPUT_USD_PER_MILLION`); harga tidak ditebak atau di-hardcode.
- Sampai API key tersedia dan tinjauan manusia selesai, hasil yang sah hanya preflight dan tes mock; belum ada kesimpulan mutu, latensi, biaya aktual, atau rekomendasi untuk penggunaan pelanggan.
