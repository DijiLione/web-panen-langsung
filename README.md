# PanenLangsung

Aplikasi beta tertutup untuk **PanenLangsung**, platform B2B yang mencocokkan panen petani dengan kebutuhan katering dan restoran lewat pre-order. Empat peran berjalan di satu aplikasi: petani, katering, admin, dan kurir.

**Beta 0.9. Seluruh nama, harga, dan pesanan adalah data contoh fiktif.** Login email + password mengatur peran per akun; tidak ada pembayaran dan tidak ada panggilan jaringan keluar.

## Menjalankan

```bash
npm install
npm run dev
```

Buka alamat yang dicetak Vite (biasanya `http://localhost:5173`).

Versi produksi:

```bash
npm run build
npm run preview
```

React + Vite dengan CSS biasa. Tanpa framework UI, tanpa pustaka grafik; grafik dashboard dibuat dari elemen HTML dan CSS.

## Halaman

- `#/` landing page: masalah, alur lima langkah, detail peran termasuk kurir, dampak, statistik kegagalan startup, tiga pilar.
- `#/masuk` halaman login dengan kartu empat akun simulasi.
- `#/intro` halaman alur panjang untuk FnB dan petani, dengan tautan masuk.
- `#/app` aplikasi beta. Wajib login; peran dan kurir datang dari akun, bukan dari pemilih di sidebar. Sesi berlaku tujuh hari di tab itu dan tersimpan di `sessionStorage`.

## Peran dan fitur

| Peran | Tab | Isi |
| --- | --- | --- |
| Petani | Panen saya, Katalog | Pasang panen dengan grade dan jendela panen, potensi pendapatan, sisa volume, harga pembanding |
| Katering | Katalog, Pre-order, Pesanan | Cari dan filter panen, pesan dalam batas sisa, lacak status, kurir, dan bukti terima |
| Admin | Dashboard, Verifikasi, Rute | Antrean berusia waktu, penolakan beralasan, penugasan dengan cek kapasitas, rute per hari, angka operasi |
| Kurir | Tugas, Rute | Empat langkah antar, bukti terima, laporan gagal, muatan dan urutan titik |

Akun awal (password semuanya `panen123`, bisa diganti admin dari Pengaturan):

| Email | Peran | Nama |
| --- | --- | --- |
| `petani@panenlangsung.id` | Petani | Kelompok Tani Sumber Rejeki |
| `fnb@panenlangsung.id` | FnB | Dapur Bu Sartika |
| `admin@panenlangsung.id` | Admin | Admin Operasi |
| `kurir@panenlangsung.id` | Kurir | Asep Saepudin (K-01) |

Admin menambah akun, mengatur ulang password, dan menonaktifkan akun dari **Pengaturan**. Login adalah gerbang peran di sisi UI, bukan keamanan server.

## Peta fitur ke PRD

| PRD | Fitur | Berkas |
| --- | --- | --- |
| F-1 | Katalog: pencarian, filter grade, urutan, harga dan selisih terhitung | `src/views/Katalog.jsx` |
| F-2 | Pasang panen: validasi kolom, grade, jendela panen, potensi | `src/views/Panen.jsx` |
| F-3 | Pre-order: batas sisa, nilai, komisi, bagian petani, catatan | `src/views/PreOrder.jsx` |
| F-4 | Verifikasi dan penolakan beralasan | `src/views/Verifikasi.jsx` |
| F-5 | Penugasan kurir dengan pemeriksaan kapasitas | `src/views/Verifikasi.jsx` |
| F-6 | Empat langkah kurir, bukti terima, laporan gagal | `src/views/Kurir.jsx` |
| F-7 | Rute per tanggal dan kurir, muatan, urutan titik | `src/views/Rute.jsx` |
| F-8 | Dashboard: GMV, komisi, margin, isi panen, ketepatan waktu, limbah | `src/views/Dashboard.jsx` |
| F-9 | Landing page dengan angka berlabel sumber dan pratinjau interaktif | `src/Landing.jsx` |

## Data

- Penyimpanan: IndexedDB `panenlangsung`, store `meta` untuk satu blob `state` dan store `akun` untuk akun login (PBKDF2-SHA256 150k iterasi via WebCrypto).
- Data awal: 8 baris panen, 12 pesanan, 3 kurir. Dua pengiriman aktif dan satu bukti terima sudah terisi agar dashboard langsung punya isi.
- Reset: **Pengaturan**, tekan **Reset data**, konfirmasi. Kembali ke data contoh awal; akun tidak dihapus.
- Ekspor/impor: **Pengaturan**, unduh satu berkas JSON atau impor kembali. Impor menerima berkas ekspor baru maupun state mentah unduhan lama.
- Perubahan ditulis dengan jeda 300 ms, indikator "Menyimpan…" lalu "Tersimpan di peramban ini". Tab lain membaca ulang lewat `BroadcastChannel`.
- Data lama di `localStorage['panenlangsung:v4']` dimigrasikan sekali ke IndexedDB lalu dihapus.

Enam status pesanan: `menunggu_verifikasi`, `diverifikasi`, `berangkat`, `tiba`, `dibatalkan`, ditambah status panen `tersedia` dan `habis`. Lima tahap kurir disimpan terpisah: `ditugaskan`, `diambil`, `dalam_perjalanan`, `terkirim`, `gagal`.

## Struktur

```
src/
  data.js          data contoh, akun awal, enum status, hitungan, format
  store.js         adapter IndexedDB, seluruh aksi, sinkron antar tab
  auth.jsx         AuthProvider dan useSesi()
  Login.jsx        form masuk dan akun simulasi
  backend/
    db.js          buka IndexedDB dan helper baca/tulis
    kripto.js      PBKDF2-SHA256, salt, verifikasi password
    lokal.js       baca/tulis state, akun, ekspor/impor, migrasi
    sesi.js        sesi login di sessionStorage
  App.jsx          routing hash, shell aplikasi, tab per peran
  Landing.jsx      landing page
  Intro.jsx        halaman alur FnB dan petani
  ui.jsx           komponen bersama, ikon, status, garis waktu
  styles.css       seluruh gaya
  views/           sembilan tampilan aplikasi
```

Dokumen produk ada di `PRD-PanenLangsung.md` (versi 1.1, beta tertutup).

## Batasan

- Tanpa backend server, pembayaran, notifikasi, peta, atau sinkronisasi antar perangkat.
- Login adalah gerbang UI: akun dan hash password tersimpan di peramban, bukan di server.
- Angka di aplikasi berasal dari data contoh, bukan transaksi lapangan.
- Ada keadaan memuat singkat saat IndexedDB dibuka pertama kali; keadaan kosong dan galat validasi tetap tersedia.
- Dirancang untuk puluhan pesanan, bukan ribuan.
