# Tahap 1F.4 — Diagnosis dan Gerbang Validasi Offline

**Tanggal:** 17 Desember 2026  
**Status:** Satu perbaikan lokal dilakukan. Validasi offline belum lulus penuh; koneksi live tidak dibuka.

## Penyebab kegagalan 1F.3 dan perbaikan

Stack trace 1F.3 menunjukkan kegagalan saat runner menutup klien setelah akses PostgreSQL lokal. Pemeriksaan jalur koneksi di `pg` membuktikan bahwa klien membentuk path Unix socket, lalu meneruskan pemanggilan sebagai `Socket.connect(path, undefined)`. Guard offline hanya menerima argumen path tunggal, sehingga menolak koneksi lokal yang sah. Klien tetap berstatus menghubungkan; penutupan kemudian memicu `ERR_SOCKET_CLOSED` yang tidak tertangani.

Satu perubahan terarah dilakukan pada runner: guard menerima `path` dengan argumen kedua `undefined` yang digunakan `pg`, dan error socket/klien ditangani tanpa meneruskan pesan mentah. Reproduksi lokal setelah perubahan berhasil membuka koneksi Unix socket, menjalankan query, melakukan `ROLLBACK`, dan menutup klien. Ini mengonfirmasi penyebab kegagalan koneksi lokal sebelumnya.

## Siklus validasi offline 1F.4

Runner permanen: `scripts/schema-metadata-stage-1f3.mjs`. Uji dilakukan pada PostgreSQL 16.10 disposable, environment bersih, tanpa URL database aplikasi atau secret provider. `listen_addresses` kosong; koneksi lokal hanya melalui Unix socket. Guard menolak probe jaringan nonlokal. Cluster dan data sintetis berhasil dibersihkan.

| Bagian | Hasil offline |
|---|---|
| Schema | Lulus; 3 schema sintetis |
| Ekstensi | Lulus; 1 ekstensi |
| Tabel/kolom | Lulus; 14 kolom sintetis |
| Constraint | Lulus; 8 |
| Indeks | Lulus; 9, termasuk indeks parsial |
| Enum | Lulus; 2 label |
| Sequence | Lulus; 2 |
| View/fungsi/trigger | Lulus; 3 objek |
| RLS/policy | Lulus; 1 objek |
| Identitas migrasi | **Tidak dijalankan**; bagian ini tidak tercantum dalam daftar bagian yang dieksekusi runner |

Sembilan bagian yang berjalan memakai transaksi baca-saja; run valid mengonfirmasi `transaction_read_only=on`, `ROLLBACK`, penutupan klien, dan nol retry. Literal sintetis default, check, serta policy tidak muncul dalam hasil.

Uji kegagalan lokal mempertahankan bagian `schemas` dan `extensions`, berhenti pada `tables_columns`, tidak melakukan retry, serta mengonfirmasi rollback dan penutupan klien. Query uji menghasilkan SQLSTATE `42P01`; pemeriksaan harness mengharapkan `42703`, sehingga verifikasi gabungan tidak lulus.

## Keputusan gerbang

Validasi **gagal** karena bagian identitas migrasi tidak dieksekusi dan uji kegagalan tidak cocok dengan pemeriksaan harness. Hash SHA-256 tidak dihitung atau dikunci. Sesuai persetujuan 1F.4, tidak ada perbaikan tambahan dan tidak ada koneksi live.

`DATABASE_URL` tidak dibaca. Tidak ada koneksi Supabase/database aplikasi, pembacaan data aplikasi/pelanggan, perubahan database, tes/build aplikasi, restart, atau deploy. Tidak ada SQL baseline yang dibuat.

## Rekonsiliasi repository dan status live

Data lokal yang sudah diverifikasi pada Tahap 1F.1 tetap menjadi acuan repository:

- 121 deklarasi tabel pada `shared/schema.ts`; 37 file migrasi dan 17 entri journal sampai `0020_promotion_engine`.
- 20 file migrasi tidak tercatat di journal.
- Lima tabel yang dibuat migrasi tetapi tidak dideklarasikan di `shared/schema.ts`: `ruang_simpan_app_connections`, `ruang_simpan_company_profiles`, `ruang_simpan_connection_changes`, `ruang_simpan_profile_changes`, dan `ruang_simpan_upload_cleanup`.
- `document_analyses` dan `blueprint_submissions` tercatat sebagai DDL startup, bukan deklarasi schema atau `CREATE TABLE` pada file migrasi.
- Baseline Supabase development kosong belum dapat disusun dari repository saja.

| Klasifikasi terhadap Supabase live | Status |
|---|---|
| Sama dengan schema kode | Belum dapat diputuskan |
| Hanya live | Belum dapat diputuskan |
| Hanya kode | Belum dapat diputuskan |
| Hanya migrasi lokal | Metadata live belum tersedia |
| Hanya DDL startup | Metadata live belum tersedia |
| Berbeda | Belum dapat diputuskan |

Semua perbandingan terhadap Supabase tetap belum diketahui karena Tahap 1F.4 berhenti sebelum koneksi. Runner belum lulus gerbang dan tidak boleh digunakan untuk live.
