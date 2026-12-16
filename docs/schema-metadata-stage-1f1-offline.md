# Tahap 1F.1 — Validasi Metadata Skema secara Offline

**Tanggal:** 17 Desember 2026  
**Status:** Validasi lokal selesai. Tidak ada inspeksi Supabase live.

## Batas dan target

Tahap ini menindaklanjuti kegagalan query indeks pada Tahap 1F, bukan percobaan koneksi baru. Tidak ada koneksi ke Supabase atau database aplikasi, tidak ada pembacaan `DATABASE_URL`, dan tidak ada nilai secret/provider yang ditampilkan. Proses PostgreSQL lokal dan runner query memakai environment bersih `env -i`; ekstraksi schema kode lokal hanya menghasilkan metadata nama tabel.

Runner sementara hanya menerima mode `offline`, menolak `DATABASE_URL`/`DATABASE_URL_POOLED` dan variabel credential, memverifikasi penanda cluster disposable, dan memakai satu `pg.Client` per proses. Koneksi PostgreSQL memakai Unix socket di direktori sementara; server tidak membuka listener TCP. Guard jaringan menolak koneksi nonlokal sebelum socket dibuat, dan `fetch` eksternal diblokir.

Cluster lokal dibuat dengan `initdb`, berisi dua tabel sintetis, enum, sequence, primary/foreign/unique/check constraint, default dan kolom nullable, indeks biasa/multikolom/unique/parsial, view, fungsi, trigger, RLS/policy, serta satu identitas migrasi sintetis. Tidak ada baris aplikasi sintetis yang dibuat atau dibaca. Satu-satunya baris yang dibaca adalah identitas migrasi sintetis yang memang diizinkan.

## Perbaikan query yang divalidasi

- Deteksi indeks parsial sekarang memakai boolean `pg_index.indpred IS NOT NULL`; teks predikat tidak diambil.
- Query kolom hanya mengembalikan tipe, urutan, nullability, identitas/generated, serta boolean `has_default`; teks ekspresi default tidak diambil.
- Query kendala hanya mengambil nama, jenis, status validasi, kolom, dan relasi; definisi check tidak diambil.
- Query view/fungsi/trigger hanya mengambil nama, jenis, tanda tangan, dan flag; badan fungsi serta definisi view/trigger tidak diambil.
- Query RLS/policy hanya mengambil status, nama policy, perintah, sifat permissive, dan peran; ekspresi policy tidak diambil.
- Identitas migrasi hanya mengambil kolom yang diizinkan, yaitu versi/nama/hash/waktu bila tersedia. Runner menolak target selain mode offline yang eksplisit.

## Hasil query sintetis

PostgreSQL lokal yang digunakan adalah **16.10**. Query disusun per bagian bernama dan seluruh 10 bagian pada run valid lulus:

| Bagian | Hasil sintetis |
|---|---|
| Schema | 2 schema terlihat pada database sintetis |
| Ekstensi | 1 |
| Tabel dan kolom | 2 tabel, 13 kolom termasuk kolom hasil view |
| Constraint | 7; mencakup primary key, foreign key, unique, dan check |
| Indeks | 7; indeks biasa, multikolom, unique, dan parsial terdeteksi |
| Enum | 2 label |
| Sequence | 2 |
| View, fungsi, trigger | 1 view, 1 fungsi, 5 trigger metadata (termasuk trigger internal) |
| RLS dan policy | 2 status tabel, 1 policy; RLS aktif pada tabel uji yang ditentukan |
| Identitas migrasi | 1 catatan sintetis, hanya kolom identitas yang dibaca |

Pemeriksaan keluaran memastikan indeks parsial ditandai boolean tanpa predikat dan literal sintetis pada default/check tidak muncul di hasil. Tidak ada query ke baris tabel aplikasi sintetis.

## Uji kegagalan terpisah

Run kedua memakai transaksi baca-saja terpisah pada cluster yang sama dan menjalankan satu query yang sengaja merujuk kolom katalog yang tidak ada. Hasilnya:

- SQLSTATE aman: `42703`.
- Bagian `schemas` dan `extensions` yang sudah selesai tetap ada di ringkasan.
- Query gagal dicoba tepat sekali; tidak ada retry.
- `ROLLBACK` selesai dan koneksi ditutup pada run uji kegagalan.

## Bukti transaksi dan pembersihan

Untuk run valid dan uji kegagalan:

- `transaction_read_only` terkonfirmasi `on` sebelum query metadata.
- `statement_timeout` lokal 5 detik dan `lock_timeout` lokal 500 milidetik diterapkan.
- Setiap run memakai satu `pg.Client`, tanpa pool dan tanpa retry.
- Penyelesaian `ROLLBACK` dan penutupan koneksi masing-masing ditunggu dan dikonfirmasi.
- Probe alamat jaringan nonlokal ditolak oleh guard sebelum melakukan koneksi; server PostgreSQL hanya mendengarkan Unix socket lokal.

Cluster disposable, data sintetis, dan runner sementara berhasil dihentikan serta dihapus. Snapshot lokal sementara untuk daftar tabel schema kode juga dihapus. Tidak ada skrip inspeksi yang tersisa di project.

## Rekonsiliasi lokal yang bertambah

Ini adalah temuan dari file repository saja, bukan dari Supabase live:

- `shared/schema.ts` dan model yang diimpornya mendeklarasikan **121 tabel**.
- Ada **37 file SQL migrasi** dan **17 entri journal**. Semua tag pada journal mempunyai file yang cocok.
- Ada **20 file migrasi tanpa entri journal**: `0002_legal_chat_tables`, `0003_legal_chat_session_type`, `0014`–`0017`, `0021`–`0025`, dan `0027`–`0035`.
- Ekstraksi nama DDL dari file lokal menemukan 49 nama tabel `CREATE TABLE`, 22 target `ALTER TABLE`, dan 71 nama indeks. Lima nama tabel yang dibuat migrasi tetapi tidak dideklarasikan di `shared/schema.ts` adalah `ruang_simpan_app_connections`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_profile_changes`, dan `ruang_simpan_upload_cleanup`.
- Sebanyak 77 dari 121 deklarasi tabel `shared/schema.ts` tidak memiliki pernyataan `CREATE TABLE` bernama sama pada 37 file migrasi tersebut. Ini menunjukkan cakupan file migrasi saja belum cukup sebagai baseline kosong; ini **bukan** bukti tabel tersebut tidak ada di database live, karena jalur push/startup lain dapat membuat objek.
- Inventaris startup sebelumnya mencatat `document_analyses` dan `blueprint_submissions` dibuat oleh DDL startup, tetapi keduanya tidak ditemukan sebagai deklarasi `shared/schema.ts` atau target `CREATE TABLE` dalam file migrasi lokal.
- `product_entitlements` dan `sbu_skk_orders` muncul pada migrasi `0017_sbu_skk_funnel.sql` yang tidak tercatat di journal. `digital_product_files` dideklarasikan pada schema kode dan menjadi target `ALTER TABLE` pada migrasi yang sama.
- Nama migrasi setelah `0020_promotion_engine` berada di file lokal tetapi tidak tercatat di journal. Identitas yang tercatat pada database, urutan aplikasi, serta apakah migrasi tersebut pernah diterapkan tetap tidak diketahui.

Inventaris ini memperbaiki hitungan lokal di laporan 1F: dua file `0002_legal_chat_tables.sql` dan `0003_legal_chat_session_type.sql` sebelumnya belum masuk daftar. Hitungan lokal yang diperluas adalah **20**, bukan 19, file tanpa entri journal. Pemindaian pola credential umum pada 37 file SQL tidak menemukan kecocokan; ini bukan audit secret menyeluruh.

Pemindaian DDL lokal hanya menginventarisasi nama objek setelah komentar dan literal disamarkan. Ia bukan parser SQL lengkap. Tidak ada literal, isi data, kredensial, URL, atau ekspresi SQL disalin ke laporan.

## Batas kesimpulan dan risiko berikutnya

- Validasi PostgreSQL **16.10** membuktikan query katalog dan pengamanan keluaran pada cluster lokal sintetis. Versi dan isi skema Supabase live tetap belum diketahui.
- Tidak ada hasil query produksi dari Tahap 1F yang dipulihkan atau dipakai ulang. Skema, jumlah objek, indeks, enum, RLS/policy, migrasi terapan, serta perbedaan live belum diketahui.
- Baseline proyek development kosong tetap terhalang oleh 20 file tanpa journal, 77 tabel schema tanpa `CREATE TABLE` pada file migrasi, lima tabel migrasi yang tidak ada di `shared/schema.ts`, dan dua tabel startup-only.
- Paket/biaya Supabase, data pelanggan, backup/PITR, checkpoint, revisi aktif, pemisahan scope secret, dan SSL/TLS target tetap belum diverifikasi.

Koneksi metadata live berikutnya **memerlukan persetujuan eksplisit baru**. Kelulusan offline ini bukan persetujuan untuk membuka koneksi Supabase. Membuat baseline SQL, proyek development, mengubah secret, menjalankan aplikasi, me-restart Preview/produksi, dan deploy juga tetap memerlukan persetujuan terpisah.

## Konfirmasi batas kerja

Validasi hanya memakai PostgreSQL disposable lokal dan data sintetis. Tidak ada koneksi Supabase/database aplikasi, pembacaan `DATABASE_URL`, secret/provider, baris pelanggan, perubahan aplikasi atau konfigurasi, tes/build aplikasi, restart, atau deploy.
