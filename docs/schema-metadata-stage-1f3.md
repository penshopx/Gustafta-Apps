# Tahap 1F.3 — Runner Permanen dan Gerbang Koneksi Live

**Tanggal:** 17 Desember 2026  
**Status:** Berhenti sebelum koneksi Supabase. Validasi offline tidak menghasilkan bukti lulus penuh.

## Ruang lingkup dan urutan

Instruksi Tahap 1F.3 yang benar telah diterima. Runner dibuat di `scripts/schema-metadata-stage-1f3.mjs`, di luar jalur runtime aplikasi dan tidak diimpor oleh aplikasi.

Runner meminta mode eksplisit. Mode offline hanya menerima cluster lokal disposable bertanda, nama database berakhiran `_integration_test`, Unix socket dalam direktori cluster sementara, dan environment bersih. Mode live menolak berjalan tanpa SHA-256 yang diharapkan dan memeriksa hash file sebelum membaca `DATABASE_URL`. Kode inspeksi memakai satu `pg.Client`, transaksi `READ ONLY`, batas waktu, sepuluh bagian metadata, tanpa pool atau mekanisme retry, serta tidak mengeluarkan pesan error mentah.

## Hasil validasi offline

- `node --check` lulus dan pemanggilan tanpa mode ditolak.
- Harness memakai PostgreSQL 16.10 disposable. Pemeriksaan konfigurasi memastikan `listen_addresses` kosong dan Unix socket berada di direktori sementara.
- Fixture sintetis berhasil dibuat untuk tabel, constraint, indeks parsial, enum, sequence, view, fungsi/trigger, RLS/policy, dan satu identitas migrasi sintetis.
- Probe jaringan nonlokal dijalankan melalui guard offline sebelum percobaan query metadata; harness berlanjut ke tahap runner.
- Runner kemudian menghasilkan `ERR_SOCKET_CLOSED` yang tidak tertangani saat penutupan klien. Harness berhenti dan menghapus cluster disposable.

Karena kegagalan itu, laporan gabungan tidak membuktikan sepuluh bagian selesai. Status per bagian, `ROLLBACK`, dan penutupan klien tidak dapat disertifikasi dari keluaran yang tersedia. Tidak ada hash tervalidasi yang diterbitkan. Uji kegagalan terisolasi juga tidak dapat dinyatakan lulus. Dengan demikian gerbang offline **gagal**.

## Status koneksi live

Koneksi Supabase tidak dibuka. Runner tidak dijalankan dalam mode live, dan `DATABASE_URL` tidak dibaca. Tidak ada hasil metadata live atau jumlah objek live.

## Rekonsiliasi repository yang sudah diketahui

Temuan berikut berasal dari validasi lokal Tahap 1F.1, bukan dari Supabase:

- `shared/schema.ts` mendeklarasikan 121 tabel.
- Repository memiliki 37 file SQL migrasi dan 17 entri journal; 20 file migrasi tidak tercatat di journal.
- Lima tabel dibuat oleh file migrasi tetapi tidak dideklarasikan di `shared/schema.ts`.
- Sebanyak 77 deklarasi tabel schema tidak mempunyai `CREATE TABLE` bernama sama dalam file migrasi tersebut.
- `document_analyses` dan `blueprint_submissions` tercatat pada inventaris DDL startup, bukan pada schema kode atau file migrasi.

Tanpa metadata live, semua perbandingan live terhadap kode, journal sampai `0020_promotion_engine`, migrasi lokal, dan DDL startup tetap **belum dapat diputuskan**. Baseline development kosong belum dapat disusun dari repository saja; SQL baseline tidak dibuat.

## Pengamanan dan batas

- Validasi offline tidak memakai `DATABASE_URL` aplikasi atau credential provider.
- Tidak ada koneksi Supabase/database aplikasi, pembacaan baris atau jumlah data pelanggan, secret yang ditampilkan, perubahan database atau aplikasi selain runner inspeksi yang diminta, tes/build aplikasi, restart, atau deploy.
- Cluster dan data sintetis sementara dibersihkan.
- Runner belum tervalidasi untuk penggunaan live. Jangan jalankan mode live atau menghitung hash untuk membuka gerbang dari hasil ini. Upaya live berikutnya memerlukan perbaikan dan validasi offline terpisah sebelum gerbang live dapat dipertimbangkan.
