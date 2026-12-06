# Audit Implementasi Gustafta terhadap Rancangan yang Dikirim

Tanggal pemeriksaan: 6 Desember 2026

## Cakupan dan batas

Audit membaca implementasi yang terkait dengan materi Mini Apps SBU, Bedah
Dokumen, Klinik, Brain Proyek, Workroom, Muse, dan Store/Produk. Pemeriksaan
meliputi route server, skema, halaman terkait, dokumen rancangan, serta tes
otomatis yang dapat dijalankan tanpa panggilan provider.

Audit ini tidak login sebagai pengguna, mengakses database aplikasi, mencoba
akses lintas akun melalui HTTP, memanggil provider AI, mengubah data, atau
mengaktifkan layanan. Karena itu, temuan akses di bawah didasarkan pada jalur
kode dan belum direproduksi terhadap data hidup. Deployment Render tetap
pending.

## Ringkasan

- **Muse belum aktif di jalur pelanggan.** Adapter Meta Muse dan harness evaluasi
  terisolasi sudah ada. Fixture benchmark masih memiliki 20 kasus yang belum
  ditinjau manusia; tidak ada route chat pelanggan yang memakai adapter itu.
- **Ada celah akses yang perlu diprioritaskan pada Mini Apps.** Route baca,
  ubah, hapus, dan eksekusi Mini App tidak konsisten memeriksa kepemilikan agen.
  Endpoint hasil publik juga dapat mengembalikan keluaran yang dibuat oleh
  pemilik.
- **Endpoint publik Mini App dapat menulis hasil dan memanggil AI.** Ada batas
  ukuran payload, tetapi route yang diperiksa tidak memakai rate limiter khusus.
- **Bedah Dokumen memang mengirim isi file ke provider AI yang sudah ada.**
  Analisis mencoba provider alternatif secara otomatis; UI yang diperiksa tidak
  menyebut provider atau fallback tersebut.
- **Mini Apps SBU khusus, antrean tiket Klinik, dan chat per proyek sesuai
  contoh lampiran belum ditemukan sebagai alur implementasi.** Fitur umum yang
  memiliki nama mirip bukan pengganti alur spesifik tersebut.
- **Workroom bertahap sudah menjadi alur berbeda** dengan autentikasi dan
  gerbang persetujuan; ini bukan bukti Muse terhubung ke Ruang Proyek.

## Temuan prioritas

### Tinggi — Route Mini Apps tidak konsisten memeriksa kepemilikan

`GET /api/mini-apps/:agentId`, `GET /api/mini-app/:id`, `POST
/api/mini-apps/:agentId`, `PATCH /api/mini-app/:id`, dan `DELETE
/api/mini-app/:id` hanya menunjukkan `isAuthenticated` pada route. Route create
memvalidasi `agentId` dari body tetapi tidak terlihat menyamakan nilainya dengan
parameter URL atau memeriksa pemilik agen. Route patch/delete mengambil Mini App
berdasarkan ID tanpa pemeriksaan pemilik.

Risiko meningkat pada `POST /api/mini-app/:id/run`: setelah mengambil Mini App,
route mengambil Project Brain aktif berdasarkan `agentId` dan menjalankan model,
tanpa pemeriksaan kepemilikan Mini App/agen pada handler tersebut. Ini membuka
risiko akses atau penggunaan data/kuota lintas akun oleh pengguna lain yang sudah
login.

**Bukti:** `server/routes.ts:14152-14208`, `server/routes.ts:14494-14514`.
Guard akses agen yang digunakan di route lain belum tercakup untuk keluarga
route Mini Apps pada `tests/agent-authz-guard.test.ts`.

**Prioritas tindak lanjut:** sebelum menambah Mini Apps berisi data personal,
gunakan guard pemilik/admin yang sesuai untuk baca-konfigurasi, mutasi, dan
eksekusi. Ikat Project Brain aktif ke akun dan agen yang sama. Tambahkan tes
HTTP dengan akun pemilik, akun lain, agen sistem, dan admin.

### Tinggi — Hasil Mini Apps dapat tampil pada endpoint publik

`GET /api/public/mini-app/:slug/result` dan `.../results` mengambil semua hasil
berdasarkan `miniAppId`. Sanitasi publik hanya menghapus `input`; `output` dan
field lain tetap dikirim. Query penyimpanan tidak memfilter `source`, sehingga
hasil `source: "owner"` dari eksekusi Project Brain dapat ikut tampil pada
endpoint tanpa autentikasi. Skema `mini_app_results` juga tidak menyimpan
`userId`, sehingga hasil tidak dapat dibatasi langsung per akun.

Endpoint terlindungi `/api/mini-app-results/:miniAppId` juga memberi akses ke
semua hasil Mini App milik agen tanpa filter per pengguna bila agen tidak punya
`userId` (seperti agen sistem). Di sisi klien, hasil kalkulator/checklist dapat
berisi nilai, formula, dan status pengguna.

**Bukti:** `server/routes.ts:14346-14380`, `server/routes.ts:16550-16563`,
`server/db-storage.ts:3564-3578`, `shared/schema.ts:1685-1695`,
`client/src/pages/mini-app-public.tsx:91-110,252-273`.

**Prioritas tindak lanjut:** pisahkan hasil privat dari hasil yang sengaja
dipublikasikan; secara default jangan tampilkan hasil pemilik di endpoint
publik. Tambahkan kepemilikan/visibilitas yang eksplisit, filter server-side,
dan tes bahwa output Project Brain maupun hasil akun lain tidak dapat dibaca
publik.

### Tinggi — Generator publik tanpa batas frekuensi khusus yang terlihat

`POST /api/public/mini-app/:slug/generate-document` tidak meminta login,
mengirim prompt ke OpenAI, dan menyimpan hasil. Handler membatasi ukuran body,
tetapi tidak memasang limiter khusus pada route. `POST
/api/public/mini-app/:slug/submit` juga dapat menambah hasil dari body yang
dikendalikan pemanggil tanpa login. Tidak ditemukan limiter khusus untuk kedua
route ini saat audit.

**Bukti:** `server/routes.ts:14425-14489` dan `server/routes.ts:14382-14423`.
Limiter yang ditemukan di `server/lib/rate-limiter.ts` dipakai pada jalur chat
tertentu, bukan pada handler Mini App tersebut.

**Prioritas tindak lanjut:** sebelum endpoint publik digunakan luas, tetapkan
kuota server-side untuk biaya model, pembatasan per IP dan/atau sesi, proteksi
penyalahgunaan lintas proses, retensi hasil, serta batas penyimpanan. Hasil
publik harus memiliki izin publikasi yang jelas.

## Temuan penting lainnya

### Bedah Dokumen — isi dikirim ke beberapa provider melalui fallback

Route upload meneruskan gambar/PDF scan ke GPT-4o Vision dan memasukkan teks
ekstrak dokumen ke prompt analisis. Jika provider pertama gagal, prompt yang
sama dapat diteruskan berurutan ke DeepSeek, NVIDIA, dan OpenRouter. Chat
dokumen juga memakai OpenRouter sebagai fallback. Halaman upload yang diperiksa
menyatakan analisis sedang diproses, tetapi tidak menyebut provider atau
perpindahan provider.

Ini berbeda dari klaim draf Store bahwa data tidak digunakan untuk pelatihan
atau bahwa satu pengaturan “Contributor” melindungi seluruh alur. Jangan
mempublikasikan klaim tersebut sebelum kebijakan tiap provider, pemberitahuan
pengguna, dan perilaku fallback diverifikasi.

**Bukti:** `server/routes.ts:4724-4742`, `server/routes.ts:4839-4908`,
`server/routes.ts:4942-5002`, `client/src/pages/bedah-dokumen.tsx:831`.

### Bedah Dokumen — pekerjaan latar belakang tidak tahan restart

Analisis dijalankan sebagai fungsi async fire-and-forget setelah route membalas
status `analyzing`. Tidak terlihat antrean persisten/lease yang mengambil ulang
pekerjaan tertinggal. Jika proses berhenti ketika provider sedang dipanggil,
baris bisa tertahan pada status tersebut tanpa mekanisme pemulihan otomatis.

**Bukti:** `server/routes.ts:4837-4841`, penyelesaian analisis
`server/routes.ts:4914-4928`.

### Mini Apps SBU khusus belum menjadi alur produk

Skema memiliki tipe generik `checklist` dan `calculator`, tetapi tidak ditemukan
endpoint khusus kalkulator kualifikasi SBU, checklist regulasi SBU, simulator
perpanjangan, pendaftaran Bimtek dua langkah, pencarian tender personal, atau
pencarian metadata dokumen seperti yang ada di prompt. Runner AI
`/api/mini-app/:id/run` secara eksplisit hanya menerima daftar tipe AI tertentu;
`checklist` dan `calculator` ditolak untuk runner tersebut. Ini bukan berarti
semua Mini Apps Gustafta tidak ada—yang belum ditemukan adalah alur SBU khusus
dengan sumber resmi dan otorisasi yang diminta.

**Bukti:** `shared/schema.ts:1644-1683`,
`server/routes.ts:14494-14504`. Pencarian kode juga tidak menemukan nama
endpoint/service SBU yang dicontohkan dalam prompt.

### Klinik dan chat per proyek — alur contoh belum tersedia

Halaman Klinik saat ini mengarahkan pengunjung ke loket Claw dan operator
WhatsApp. Tidak ditemukan tabel/route antrean tiket, triage Muse, dashboard
konsultan, atau persetujuan draf jawaban yang dijelaskan di prompt. Contoh
`proyek_chat_riwayat`, `/api/proyek/:id/chat`, dan reset riwayat juga tidak
ditemukan. Ruang Proyek dan Workroom adalah alur berbeda; navigasi Klinik ke
Workroom tidak memindahkan konteks proyek secara otomatis.

**Bukti:** `client/src/pages/klinik-konsultasi.tsx`; route Workroom
`client/src/App.tsx:1836-1837`; route Ruang Proyek `client/src/App.tsx:2145`;
kontrak dan batas konteks: `docs/meta-muse-clinic-workroom-design.md`,
`docs/meta-muse-ruang-proyek-design.md`.

### Muse — adapter evaluasi ada, integrasi pengguna belum ada

Adapter `server/lib/meta-muse-pilot.ts` hanya dipakai oleh script evaluasi,
bukan model router atau route HTTP pelanggan. Evaluator memblokir pemanggilan
berbayar tanpa flag/konfirmasi dan menolak kasus benchmark yang belum ditinjau.
Tes lokal mengonfirmasi seluruh 20 kasus fixture masih menunggu tinjauan
manusia. Tidak ada dasar untuk menyebut Muse sudah dipakai di Klinik, Workroom,
Mini Apps, atau Bedah Dokumen.

**Bukti:** `server/lib/meta-muse-pilot.ts:1-9`,
`scripts/evaluate-meta-muse.ts:191-235`, `tests/meta-muse-pilot.test.ts`.

### Copy Brain Project perlu sumber dan batas kemampuan

Halaman `/brain-project` menampilkan klaim “6 sub-agen”, analisis EVM real-time,
deteksi risiko proaktif, dan statistik “60–80%” proyek over budget serta “70%+”
terlambat. Angka tersebut tidak memiliki rujukan pada bagian halaman yang
diperiksa. Klaim harus diberi sumber yang dapat diverifikasi atau dilabeli
sebagai ilustrasi; klaim real-time/proaktif harus cocok dengan data dan proses
yang benar-benar tersedia.

**Bukti:** `client/src/pages/brain-project.tsx:21-28,72-74,88-118`.

### Store berbeda dari rancangan checkout layanan baru

Aplikasi memiliki `/produk`, `/store`, dan `/store/katalog`, dengan pesanan Store
serta jalur Scalev yang ada. Tidak ditemukan implementasi `service_credits` atau
jadwal konsultasi/video untuk produk per sesi pada prompt. Jangan menambahkan
tabel pesanan/kredit atau mengiklankan harga contoh tanpa menyelaraskannya
dengan katalog, aturan harga, tier, dan fulfillment Gustafta yang berlaku.

**Bukti:** rute halaman `client/src/App.tsx:539,684-686`; Store dan pembayaran
`server/routes.ts:8825-8960`; aturan harga kanonik
`.agents/memory/gustafta-pricing-model.md`.

## Verifikasi yang dijalankan

- `npm run check` — lulus.
- `npx tsx --test tests/meta-muse-pilot.test.ts tests/agent-authz-guard.test.ts`
  — 59 tes lulus.
- Tes tersebut mencakup adapter Muse mock dan guard beberapa keluarga route,
  tetapi **bukan** tes akses Mini Apps yang ditemukan sebagai celah di atas.
- Tidak ada tes database/HTTP lintas akun, panggilan provider nyata, atau
  pengujian produksi yang dijalankan.

## Urutan tindak lanjut yang disarankan

1. Tutup akses Mini Apps lintas akun dan batasi keluaran privat dari endpoint
   publik; tambahkan tes regresi HTTP.
2. Batasi biaya dan penyimpanan pada endpoint Mini App publik sebelum promosi.
3. Putuskan kebijakan provider dan persetujuan data untuk Bedah Dokumen,
   termasuk apakah fallback lintas provider diizinkan.
4. Rancang antrean analisis yang dapat pulih setelah restart.
5. Pisahkan secara jelas fitur yang sudah berjalan dari rancangan SBU/Klinik/
   Brain Proyek yang belum tersedia.
6. Tinjau klaim pemasaran, sumber angka, harga, dan kebijakan sebelum
   dipublikasikan.

