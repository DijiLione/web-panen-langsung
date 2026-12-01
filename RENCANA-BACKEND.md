> Catatan 1 Desember 2026: backend IndexedDB di dokumen ini sudah digantikan oleh Supabase.
> Dokumen disimpan sebagai catatan historis. Lihat README untuk arsitektur yang dipakai.

# Rencana: Login + Penyimpanan Lokal (tanpa VPS)

Status: **selesai dieksekusi**
Tanggal rencana: 19 November 2026
Tanggal eksekusi: 1 Desember 2026

## Keputusan yang sudah dikunci

| Hal | Keputusan |
| --- | --- |
| Metode login | Email + password |
| Jumlah akun | 1 akun default per peran (petani, fnb, admin, kurir) |
| Pendaftaran | Tidak publik. Admin menambah akun dari Pengaturan |
| Database | Tidak pakai VPS. IndexedDB di browser |
| Data | Satu blob `state` per browser, **dipakai bersama semua akun** |
| Mode demo | Pemilih peran di sidebar dihapus, login wajib |

Konsekuensi yang diterima: data hanya ada di browser itu, tidak tersinkron antar
perangkat, dan login bersifat gerbang UI (bukan keamanan). Data bisa hilang bila
pengguna membersihkan site data — karena itu ada Ekspor/Impor JSON.

## Prinsip arsitektur

- Bentuk `state` **tidak berubah**: `{ tanaman, pesanan, kurir, peranAktif, kurirAktif }`
  (peranAktif/kurirAktif nanti tidak dipakai lagi karena peran datang dari sesi).
- `useSimpanan()` di `src/store.js` tetap mengembalikan `{ state, aksi, tersimpan }`
  dan semua `aksi` tetap bernama sama → 12 file view tidak disentuh.
- Lapisan penyimpanan dibuat sebagai adapter, supaya nanti bisa ditukar ke
  backend server tanpa mengubah view.

## 1. Penyimpanan: IndexedDB

localStorage hanya 5 MB dan foto bukti terima (base64 ~150 KB/foto setelah kompres
di `src/gambar.js`) akan menembus kuota setelah ±25 antar. IndexedDB ratusan MB.

```
src/backend/
  db.js        buka DB `panenlangsung` v1
               store `meta` -> { kunci: 'state', nilai: <blob>, versi }
               store `akun` -> { id, email, nama, peran, kurirId, salt, hash, aktif, dibuat }
  kripto.js    PBKDF2-SHA256 150k iterasi via WebCrypto (tanpa library baru)
  lokal.js     bacaState / tulisState / bacaAkun / simpanAkun / ekspor / impor / reset
  sesi.js      sessionStorage `panenlangsung:sesi` (userId + kedaluwarsa 7 hari)
```

- Boot pertama: seed `dataAwal()` + 4 akun default.
- Migrasi sekali: bila `localStorage['panenlangsung:v4']` ada, salin ke IDB lalu hapus.
- Sinkron antar tab: `BroadcastChannel('panenlangsung')`, tab lain membaca ulang.
- Penulisan di-debounce 300 ms; indikator "Menyimpan…" → "Tersimpan di browser ini".

## 2. Akun default

Password semua akun: `panen123` (ditampilkan di halaman masuk sebagai petunjuk simulasi).

| Email | Peran | Nama |
| --- | --- | --- |
| `petani@panenlangsung.id` | petani | Kelompok Tani Sumber Rejeki |
| `fnb@panenlangsung.id` | fnb | Dapur Bu Sartika |
| `admin@panenlangsung.id` | admin | Admin Operasi |
| `kurir@panenlangsung.id` | kurir | Asep Saepudin (K-01) |

Admin dapat menambah akun, mengganti password, dan menonaktifkan akun dari Pengaturan.
Tidak ada alur lupa password lewat email.

## 3. Perubahan file

| File | Perubahan |
| --- | --- |
| `src/backend/db.js` | baru — buka/tutup IndexedDB |
| `src/backend/kripto.js` | baru — PBKDF2 hash & verifikasi |
| `src/backend/lokal.js` | baru — adapter penyimpanan |
| `src/backend/sesi.js` | baru — sesi login |
| `src/auth.jsx` | baru — `AuthProvider` + `useSesi()` → `{ saya, masuk, keluar, tambahAkun, gantiPassword }` |
| `src/Login.jsx` | baru — form masuk + kartu akun simulasi |
| `src/store.js` | isi `baca()` dan efek penyimpanan diganti ke IDB; `aksi` tetap |
| `src/App.jsx` | peran dari sesi; hapus `gantiPeran`, pemilih peran, dropdown kurir (baris 129, 163, 190–205); `#/app` tanpa sesi → Login; header: nama akun + Keluar |
| `src/Intro.jsx` | tombol masuk → `#/masuk`; footer diperbarui |
| `src/Landing.jsx` | 4 tautan `#/app` → `#/masuk` (baris 250, 283, 477, 704) |
| `src/views/Pengaturan.jsx` | panel Kelola akun (admin), Reset, Ekspor + Impor JSON, keterangan mode simulasi |
| `src/data.js` | tambah `AKUN_AWAL`; struktur state tidak berubah |

File view lain (Panen, Katalog, PreOrder, Pesanan, Verifikasi, Rute, Kurir, Dashboard,
Pendapatan, Panduan, Dokumen, Foto, Tur, ui) **tidak diubah**.

## 4. Deploy tanpa VPS

1. `npm run build`
2. Unggah folder `dist/` ke Netlify Drop, Vercel, atau Cloudflare Pages (gratis).
3. Hash routing sudah aman tanpa rewrite rule. WebCrypto butuh HTTPS — otomatis ada.
4. Untuk GitHub Pages (subpath): set `base: './'` di `vite.config.js`.

## 5. Rencana uji

1. Login petani → tambah panen → logout → login FnB → panen muncul di katalog → pre-order.
2. Login admin → verifikasi → tugaskan kurir; login kurir → 4 tahap + foto → tiba.
3. Refresh di tengah alur → data utuh. Ganti akun bolak-balik → data tetap.
4. Dua tab terbuka → tambah data di satu tab, tab lain ikut memperbarui.
5. Ekspor JSON → clear site data → impor → data pulih.
6. `npm run build` bersih dan `npm run preview` berjalan.

## 6. Di luar lingkup

Pembayaran, notifikasi/WhatsApp, peta rute, reset password via email, 2FA,
sinkronisasi antar perangkat, dan keamanan server-side.

## 7. Jalan keluar nanti (bila VPS dibeli)

Tambah `src/backend/server.js` dengan antarmuka yang sama (`masuk`, `keluar`, `saya`,
`baca`, `aksi`, `reset`, `ekspor`, `impor`), lalu ganti satu baris pemilihan adapter.
Catatan desain backend server sudah ada di riwayat percakapan: Express + SQLite +
JWT cookie httpOnly, dengan aturan sisa volume dan kapasitas kurir dipindah ke server.

## 8. Catatan pelaksanaan

Semua butir rencana dikerjakan. Bedanya hanya di detail yang tidak mengubah bentuk state:

- `src/backend/db.js` memakai IndexedDB apa adanya (tanpa pustaka). Bila IndexedDB tidak
  tersedia, dipakai cadangan `localStorage['panenlangsung:cadangan']` agar aplikasi tidak mati.
- `src/backend/lokal.js` juga memverifikasi password (`autentikasi`) dan menyediakan
  `tambahAkun`, `gantiPassword`, `setAkunAktif`, `ekspor`, `impor`, `resetState`.
- `useSimpanan()` mengembalikan `{ state, aksi, tersimpan, siap }`. `siap` hanya dipakai App
  untuk menahan render sampai data selesai dibaca; view lain tidak berubah.
- Ekspor dibungkus `{ aplikasi, versi, dibuat, state }`, sedangkan impor tetap menerima state
  mentah dari unduhan versi lama.
- Sesi login memakai `sessionStorage` sesuai rencana; artinya login per tab, bukan per peramban.
- Panduan di dalam aplikasi masih menampilkan tombol per peran. Karena peran kini datang dari
  akun, tombol yang bukan peran pengguna hanya membuka tab yang diizinkan (tidak mengganti peran).
