# PanenLangsung

Aplikasi beta tertutup untuk **PanenLangsung**, platform B2B yang mencocokkan panen petani dengan kebutuhan katering dan restoran lewat pre-order. Empat peran berjalan di satu aplikasi: petani, FnB, admin, dan kurir.

**Beta 0.9. Seluruh nama, harga, dan pesanan adalah data contoh fiktif.** Login memakai Supabase Auth; data disimpan di Postgres dan disinkronkan ke semua perangkat lewat Realtime.

## Stack

- React 18 + Vite, CSS biasa. Tanpa framework UI dan tanpa pustaka grafik.
- **Supabase**: Auth, Postgres, Row Level Security, Realtime, Storage.
- **Vercel**: hosting frontend.
- Semua penulisan data lewat RPC Postgres yang memvalidasi peran, stok, kapasitas kurir, dan status pesanan.

## Setup lokal

```bash
npm install
cp .env.example .env.local
# isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY
npm run dev
```

Buka `http://localhost:5173`.

Untuk pertama kali, siapkan project Supabase:

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
SUPABASE_DB_PASSWORD=<password-db> npx supabase db push --remote
node --env-file=.env.local scripts/seed-supabase.mjs
npx supabase functions deploy admin-akun --use-api
```

`seed-supabase.mjs` membuat empat akun awal dan mengisi data contoh. Script itu membutuhkan `SUPABASE_SERVICE_ROLE_KEY` di `.env.local`; jangan pernah memakai prefix `VITE_` untuk service role key.

## Halaman

- `#/` landing page.
- `#/masuk` login email + password.
- `#/intro` halaman alur panjang untuk FnB dan petani.
- `#/app` aplikasi beta. Wajib login; peran dan kurir datang dari akun. Sesi dikelola Supabase Auth dan tersimpan di perangkat.

## Peran dan fitur

| Peran | Tab | Isi |
| --- | --- | --- |
| Petani | Panen saya, Katalog | Pasang panen dengan grade dan jendela panen, potensi pendapatan, sisa volume, harga pembanding |
| FnB | Katalog, Pre-order, Pesanan | Cari dan filter panen, pesan dalam batas sisa, lacak status, kurir, dan bukti terima |
| Admin | Dashboard, Verifikasi, Rute | Antrean, penolakan beralasan, penugasan dengan cek kapasitas, rute per hari, angka operasi |
| Kurir | Tugas, Rute | Empat langkah antar, bukti terima, laporan gagal, muatan dan urutan titik |

Akun awal (password semuanya `panen123`, bisa diganti admin dari Pengaturan):

| Email | Peran | Nama |
| --- | --- | --- |
| `petani@panenlangsung.id` | Petani | Kelompok Tani Sumber Rejeki |
| `fnb@panenlangsung.id` | FnB | Dapur Bu Sartika |
| `admin@panenlangsung.id` | Admin | Admin Operasi |
| `kurir@panenlangsung.id` | Kurir | Asep Saepudin (K-01) |

Admin menambah akun, mengatur ulang password, dan menonaktifkan akun dari **Pengaturan**. Operasi itu lewat Edge Function `admin-akun` yang memakai service role di server; service key tidak pernah dikirim ke browser.

## Data dan sinkronisasi

- Sumber kebenaran: Postgres di Supabase. Tidak ada lagi IndexedDB atau blob `state` di browser.
- Tabel utama: `profiles`, `kurir`, `tanaman`, `pesanan`. Riwayat, bukti, dan klaim disimpan sebagai JSONB pada pesanan.
- RLS membatasi baca: petani melihat panen dan pesanan miliknya, FnB melihat pesanannya, kurir melihat tugasnya, admin melihat semua.
- RPC: `tambah_tanaman`, `buat_pesanan`, `verifikasi_pesanan`, `tolak_pesanan`, `tugaskan_kurir`, `ubah_tahap_kurir`, `selesaikan_antar`, `gagal_antar`, `catat_bukti_fnb`, `ajukan_klaim`, `putuskan_klaim`, `tandai_tiba`, `batalkan_setelah_jalan`.
- Realtime: perubahan `tanaman` dan `pesanan` langsung diterima semua klien yang terbuka.
- Foto bukti diunggah ke bucket Storage `bukti` dan disimpan sebagai URL.
- Ekspor JSON tersedia di Pengaturan. Impor JSON dan reset data tidak dipakai lagi karena data dibagi semua user.

Enam status pesanan: `menunggu_verifikasi`, `diverifikasi`, `berangkat`, `tiba`, `dibatalkan`, ditambah status panen `tersedia` dan `habis`. Tahap kurir: `ditugaskan`, `diambil`, `dalam_perjalanan`, `terkirim`, `gagal`.

## Struktur

```
src/
  data.js              data contoh, akun awal, enum, format
  store.js             adapter Supabase, seluruh aksi, realtime
  auth.jsx             AuthProvider + useSesi()
  Login.jsx            form masuk
  backend/
    supabase.js        client Supabase, ekspor, upload foto
  App.jsx              routing hash, shell aplikasi, tab per peran
  Landing.jsx          landing page
  Intro.jsx            halaman alur
  ui.jsx               komponen bersama, ikon, status, garis waktu
  styles.css           seluruh gaya
  views/               sembilan tampilan aplikasi
supabase/
  config.jsonc
  migrations/          skema, RLS, RPC, storage, realtime
  functions/
    admin-akun/        Edge Function kelola akun
scripts/
  seed-supabase.mjs    buat akun awal + data contoh
```

## Deploy

Frontend di Vercel, backend di Supabase.

1. Di Vercel, tambahkan environment variable **Production** dan **Preview**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
2. Jangan tambahkan `SUPABASE_SERVICE_ROLE_KEY` ke Vercel frontend.
3. Deploy seperti biasa. Repo GitHub sudah terhubung ke Vercel; push ke `main` akan deploy production.
4. Setelah mengubah migration atau Edge Function, jalankan lagi `db push` / `functions deploy`.

## Batasan

- Data dipakai bersama semua user; isolasi baris memakai RLS, tetapi beberapa halaman (misalnya Katalog) sengaja membaca semua panen.
- Bucket foto `bukti` bersifat publik agar mudah dipakai pada versi demo.
- Belum ada pembayaran, notifikasi, peta, integrasi logistik nyata, atau reset data dari UI.
- Free tier Supabase dapat mem-pause project setelah tidak dipakai sekitar seminggu; restore dari dashboard.
- Dirancang untuk puluhan pesanan, bukan ribuan.
