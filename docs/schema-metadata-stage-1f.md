# Tahap 1F — Hasil Inspeksi Metadata Skema

**Tanggal:** 16 Desember 2026  
**Status:** Dihentikan saat query metadata indeks gagal; rekonsiliasi database belum selesai.

## Persetujuan dan batas

Persetujuan khusus owner untuk satu inspeksi metadata baca-saja diterima sebelum koneksi. Owner telah mengonfirmasi bahwa Preview dan Production memakai database Supabase yang sama. Tidak ada URL, hostname, nama database, username, password, atau secret yang dicatat di dokumen ini.

## Hasil koneksi satu kali

- Runner memakai satu `pg.Client` dari `DATABASE_URL` melalui environment proses; tidak memakai pool, endpoint alternatif, atau retry.
- Transaksi `BEGIN TRANSACTION READ ONLY` dimulai. `statement_timeout` lokal disetel 5 detik dan `lock_timeout` lokal 500 milidetik.
- Pemeriksaan `transaction_read_only` mengembalikan `on`; runner mencapai tahap query metadata indeks.
- Query sebelum titik gagal hanya ditujukan ke katalog PostgreSQL dan metadata ekstensi/tabel/kolom/kendala. Tidak ada query ke baris aplikasi, contoh baris, atau jumlah baris.
- Query metadata indeks gagal. Runner menyembunyikan pesan server agar tidak membocorkan detail koneksi, lalu berhenti tanpa retry. SQL inspeksi yang disiapkan merujuk `pg_index.indispartial`, yang kemungkinan merupakan kesalahan pada query katalog; ini tidak diverifikasi ulang karena persetujuan melarang percobaan kedua.
- Runner mengeluarkan satu perintah `ROLLBACK` dan memanggil penutupan koneksi setelah gagal. Status sukses keduanya tidak tercantum dalam keluaran ringkas runner, sehingga tahap ini **tidak mengklaim rollback dan penutupan koneksi terverifikasi**.
- Hasil metadata parsial tidak disimpan ke dokumen atau file proyek. File sementara berisi ringkasan skema kode sudah dihapus; tidak ada skrip inspeksi proyek yang dibuat.

**Kesimpulan operasional:** satu transaksi baca-saja telah aktif dan tidak ada percobaan ulang. Namun, karena query gagal dan status rollback/penutupan tidak tercatat secara eksplisit, bukti penyelesaian transaksi tidak lengkap. Tidak ada koneksi lanjutan untuk memverifikasinya.

## Inventaris lokal yang dapat dipastikan tanpa membaca data aplikasi

Ini adalah temuan dari repository dan bukti test PostgreSQL disposable terdahulu, **bukan hasil dari database bersama**:

- `shared/schema.ts` dan model yang diimpornya mendeklarasikan **121 tabel**.
- Bukti boot terisolasi sebelumnya mencatat **121 tabel sebelum persiapan DDL/seed** dan **135 tabel sesudah persiapan** pada cluster disposable lokal. Angka ini tidak boleh dianggap sebagai jumlah tabel database Supabase.
- Inventaris startup 1C mencatat DDL/perbaikan untuk objek yang tidak seluruhnya didefinisikan pada `shared/schema.ts`. `document_analyses` dan `blueprint_submissions` tercatat sebagai objek startup-only pada inventaris sebelumnya; keberadaan dan bentuknya di Supabase belum diverifikasi.
- `product_entitlements`, `digital_product_files`, dan `sbu_skk_orders` dideklarasikan pada schema kode. Keberadaan dan struktur aktualnya di Supabase belum diverifikasi.
- `migrations/meta/_journal.json` memiliki 17 entri dan berakhir pada `0020_promotion_engine`.
- Pemeriksaan nama file saja menemukan migrasi `0014`–`0017` dan `0021`–`0025`, `0027`–`0035` tanpa entri journal. File `0026` tidak muncul pada inventaris nama file tersebut. Isi file migrasi tidak dibaca.

## Rekonsiliasi wajib — status setelah query terhenti

| Kelompok | Hasil |
|---|---|
| Sama di database, schema kode, dan migrasi terlacak | Belum dapat diputuskan; inventaris live tidak selesai. |
| Ada di database tetapi tidak ada di schema kode atau migrasi terlacak | Belum dapat diputuskan. |
| Ada di schema kode tetapi tidak ditemukan di database | Belum dapat diputuskan. |
| Hanya dijelaskan oleh DDL/perbaikan startup | Diketahui dari inventaris kode 1C, tetapi belum dibandingkan dengan database bersama. |
| Ada di file migrasi tetapi tidak tercatat di journal | Nama file 0014–0017 dan 0021–0025/0027–0035 teridentifikasi; isi SQL tidak dibaca. Identitas yang tercatat di database belum diketahui. |
| Berbeda tipe/nullability/default/kendala/indeks/enum/relasi | Belum dapat diputuskan; query indeks gagal dan hasil parsial tidak dipertahankan. |
| Belum dapat diputuskan dari metadata tahap ini | Semua perbandingan langsung terhadap database bersama, termasuk seluruh objek fokus di bawah. |

### Objek fokus yang masih belum terverifikasi

- `document_analyses` dan `blueprint_submissions`: startup DDL tercatat; keberadaan dan bentuk live belum diketahui.
- `product_entitlements`, `digital_product_files`, dan `sbu_skk_orders`: ada pada schema kode; padanan live belum diketahui.
- `user_memories.user_id`, `knowledge_bases.visibility`, dan `knowledge_bases.owner_user_id`: bentuk live belum diketahui.
- File migrasi setelah entri journal terakhir: nama file diketahui, tetapi tidak diketahui mana yang tercatat pada database.
- Perbedaan jumlah tabel 121→135 pada boot disposable tidak membuktikan jumlah atau kesenjangan skema Supabase.

Karena query berhenti sebelum inventaris selesai, jumlah live schema, tabel, kolom, kendala, indeks, enum, sequence, view, fungsi, trigger, RLS, policy, dan identitas migrasi tidak tersedia untuk laporan. Tidak ada objek yang diklasifikasikan sebagai cocok atau hilang berdasarkan database live.

## Baseline proyek development kosong

Belum aman menyusun baseline SQL yang setia pada database bersama. Sumber lokal menunjukkan 121 definisi tabel, sedangkan boot disposable menambahkan objek melalui persiapan DDL; jurnal migrasi juga tidak mencakup seluruh nama file migrasi. Tanpa metadata live yang lengkap, urutan ekstensi, enum, tabel, relasi, indeks, sequence, view, fungsi, trigger, dan RLS tidak dapat dipastikan.

`user_memories.user_id` serta kolom visibilitas/pemilik knowledge base tetap perlu dicocokkan dengan metadata live. Tidak ada definisi view/fungsi/trigger, ekspresi policy, literal default/check, atau isi SQL migrasi yang diambil dalam tahap ini.

## Hal yang tetap belum diketahui

- Paket/biaya Supabase, isi data, status backup/PITR, checkpoint kode, revisi aktif, dan pemisahan scope secret.
- Keberadaan objek dan migrasi pada database Supabase.
- Apakah hasil metadata transaksi sempat di-rollback dan koneksi ditutup dengan sukses; keluaran runner tidak mengonfirmasi statusnya.
- Apakah konfigurasi koneksi development saat ini kompatibel dengan persyaratan SSL/TLS target baru.

## Langkah berikutnya dan batas persetujuan

1. Jangan ulangi koneksi otomatis. Persetujuan Tahap 1F saat ini hanya mencakup satu percobaan, yang sudah berhenti pada kegagalan query indeks.
2. Jika owner ingin melanjutkan, minta **persetujuan eksplisit baru** untuk satu percobaan baca-saja baru setelah query katalog diperbaiki. Percobaan baru harus kembali memakai satu koneksi, transaksi `READ ONLY`, pemeriksaan guard, timeout lokal, tanpa retry, dan rollback dengan status sukses yang tercatat.
3. Jika percobaan berikutnya gagal, berhenti lagi tanpa mencoba koneksi atau query alternatif.
4. Penyusunan SQL baseline, proyek Supabase development, perubahan secret Preview, pengujian aplikasi, restart Preview/production, dan deploy tetap memerlukan persetujuan terpisah.

## Konfirmasi batas kerja

Tidak ada baris aplikasi/pelanggan atau jumlah baris yang dibaca. Tidak ada secret atau nilai koneksi yang ditampilkan, dicatat, atau diubah. Tidak ada perubahan database, kode, atau konfigurasi; proyek/branch/clone/backup/restore tidak dibuat; tidak ada tes/build, restart Preview/production, atau deploy. Tidak ada koneksi ulang setelah query indeks gagal.
