import { ambil, ambilSemua, tulis } from './db.js';
import { buatSalt, hashPassword, verifikasiPassword } from './kripto.js';
import {
  AKUN_AWAL,
  KUNCI,
  PASSWORD_AWAL,
  PERAN,
  SANDI_MIN,
  dataAwal,
  sinkronPesanan,
  sinkronTanaman,
} from '../data.js';

const VERSI_DATA = 1;
const TOKO_STATE = 'meta';
const KUNCI_STATE = 'state';
const TOKO_AKUN = 'akun';
const KUNCI_DARURAT = 'panenlangsung:darurat';

let siap = null;

function aman(akun) {
  return {
    id: akun.id,
    email: akun.email,
    nama: akun.nama,
    peran: akun.peran,
    kurirId: akun.kurirId || '',
    aktif: akun.aktif !== false,
    dibuat: akun.dibuat || '',
  };
}

export function normalisasi(isi) {
  if (!isi || !Array.isArray(isi.tanaman) || !Array.isArray(isi.pesanan)) {
    throw new Error('Data tidak dikenali sebagai state PanenLangsung.');
  }
  const kurir =
    Array.isArray(isi.kurir) && isi.kurir.length ? isi.kurir : dataAwal().kurir;
  return sinkronPesanan(
    sinkronTanaman({
      tanaman: isi.tanaman,
      pesanan: isi.pesanan,
      kurir,
      peranAktif: isi.peranAktif || 'admin',
      kurirAktif: isi.kurirAktif || 'K-01',
    })
  );
}

async function seedAkun() {
  const daftar = await Promise.all(
    AKUN_AWAL.map(async (a, i) => {
      const salt = buatSalt();
      return {
        id: `A-${String(i + 1).padStart(2, '0')}`,
        email: a.email.toLowerCase(),
        nama: a.nama,
        peran: a.peran,
        kurirId: a.kurirId || '',
        salt,
        hash: await hashPassword(PASSWORD_AWAL, salt),
        aktif: true,
        dibuat: new Date().toISOString(),
      };
    })
  );
  for (const akun of daftar) await tulis(TOKO_AKUN, akun);
}

async function migrasi() {
  let mentah = null;
  try {
    mentah = window.localStorage.getItem(KUNCI);
  } catch (e) {
    return;
  }
  if (!mentah) return;

  const sudahAda = await ambil(TOKO_STATE, KUNCI_STATE);
  if (sudahAda) {
    try {
      window.localStorage.removeItem(KUNCI);
    } catch (e) {
      /* abaikan */
    }
    return;
  }

  try {
    const isi = JSON.parse(mentah);
    const bersih = normalisasi(isi);
    await tulis(TOKO_STATE, {
      kunci: KUNCI_STATE,
      nilai: bersih,
      versi: VERSI_DATA,
      waktu: new Date().toISOString(),
    });
    window.localStorage.removeItem(KUNCI);
  } catch (e) {
    /* data lama rusak: biarkan, aplikasi mulai dari data contoh */
  }
}

async function sekaliSiapkan() {
  await migrasi();
  const akun = await ambilSemua(TOKO_AKUN);
  if (!akun.length) await seedAkun();
}

export function siapkan() {
  if (!siap) {
    siap = sekaliSiapkan().catch((e) => {
      siap = null;
      throw e;
    });
  }
  return siap;
}

function bacaDarurat() {
  try {
    const isi = JSON.parse(window.localStorage.getItem(KUNCI_DARURAT) || 'null');
    if (!isi || !isi.state || !isi.waktu) return null;
    return isi;
  } catch (e) {
    return null;
  }
}

function hapusDarurat() {
  try {
    window.localStorage.removeItem(KUNCI_DARURAT);
  } catch (e) {
    /* abaikan */
  }
}

export async function bacaState() {
  await siapkan();
  const rek = await ambil(TOKO_STATE, KUNCI_STATE);

  const darurat = bacaDarurat();
  if (darurat) {
    const waktuDarurat = Date.parse(darurat.waktu);
    const waktuDB = rek && rek.waktu ? Date.parse(rek.waktu) : 0;
    const batas = Number.isNaN(waktuDB) ? 0 : waktuDB;
    if (!Number.isNaN(waktuDarurat) && waktuDarurat > batas) {
      let bersih = null;
      try {
        bersih = normalisasi(darurat.state);
      } catch (e) {
        hapusDarurat();
      }
      if (bersih) {
        try {
          await tulisState(bersih);
          hapusDarurat();
          return bersih;
        } catch (e) {
          /* gagal menulis: pakai data IndexedDB */
        }
      }
    } else {
      hapusDarurat();
    }
  }

  if (rek && rek.nilai) {
    try {
      return normalisasi(rek.nilai);
    } catch (e) {
      /* jatuh ke data contoh di bawah */
    }
  }
  const awal = dataAwal();
  await tulisState(awal);
  return awal;
}

export async function tulisState(state) {
  await tulis(TOKO_STATE, {
    kunci: KUNCI_STATE,
    nilai: state,
    versi: VERSI_DATA,
    waktu: new Date().toISOString(),
  });
  return state;
}

export async function resetState() {
  return tulisState(dataAwal());
}

export function ekspor(state) {
  return {
    aplikasi: 'PanenLangsung',
    versi: VERSI_DATA,
    dibuat: new Date().toISOString(),
    state,
  };
}

export async function impor(teks) {
  let isi;
  try {
    isi = JSON.parse(teks);
  } catch (e) {
    throw new Error('Berkas bukan JSON yang valid.');
  }
  const mentah = isi && isi.state ? isi.state : isi;
  let bersih;
  try {
    bersih = normalisasi(mentah);
  } catch (e) {
    throw new Error('Isi berkas tidak berisi data PanenLangsung.');
  }
  await tulisState(bersih);
  return bersih;
}

export async function bacaAkun() {
  await siapkan();
  const daftar = await ambilSemua(TOKO_AKUN);
  return daftar.map(aman);
}

export async function autentikasi(email, sandi) {
  await siapkan();
  const cari = String(email || '').trim().toLowerCase();
  if (!cari || !sandi) {
    return { ok: false, alasan: 'Email dan password wajib diisi.' };
  }
  const daftar = await ambilSemua(TOKO_AKUN);
  const akun = daftar.find((a) => a.email.toLowerCase() === cari);
  if (!akun) return { ok: false, alasan: 'Email atau password salah.' };
  if (akun.aktif === false) {
    return { ok: false, alasan: 'Akun ini dinonaktifkan admin.' };
  }
  let cocok = false;
  try {
    cocok = await verifikasiPassword(sandi, akun.salt, akun.hash);
  } catch (e) {
    return { ok: false, alasan: e.message };
  }
  if (!cocok) return { ok: false, alasan: 'Email atau password salah.' };
  return { ok: true, akun: aman(akun) };
}

function periksaSandi(sandi) {
  if (typeof sandi !== 'string' || sandi.length < SANDI_MIN) {
    throw new Error(`Password minimal ${SANDI_MIN} karakter.`);
  }
}

export async function tambahAkun(data) {
  await siapkan();
  const email = String(data.email || '').trim().toLowerCase();
  const nama = String(data.nama || '').trim();
  const peran = data.peran;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email belum benar.');
  }
  if (!nama) throw new Error('Nama akun wajib diisi.');
  if (!PERAN.some((p) => p.id === peran)) throw new Error('Peran tidak dikenali.');
  periksaSandi(data.sandi);

  const daftar = await ambilSemua(TOKO_AKUN);
  if (daftar.some((a) => a.email.toLowerCase() === email)) {
    throw new Error('Email itu sudah dipakai akun lain.');
  }

  let nomor = daftar.length + 1;
  let id = `A-${String(nomor).padStart(2, '0')}`;
  while (daftar.some((a) => a.id === id)) {
    nomor += 1;
    id = `A-${String(nomor).padStart(2, '0')}`;
  }

  const salt = buatSalt();
  const akun = {
    id,
    email,
    nama,
    peran,
    kurirId: peran === 'kurir' ? String(data.kurirId || '').trim() : '',
    salt,
    hash: await hashPassword(data.sandi, salt),
    aktif: true,
    dibuat: new Date().toISOString(),
  };
  await tulis(TOKO_AKUN, akun);
  return aman(akun);
}

export async function gantiPassword(id, sandiBaru) {
  await siapkan();
  periksaSandi(sandiBaru);
  const daftar = await ambilSemua(TOKO_AKUN);
  const akun = daftar.find((a) => a.id === id);
  if (!akun) throw new Error('Akun tidak ditemukan.');
  const salt = buatSalt();
  await tulis(TOKO_AKUN, {
    ...akun,
    salt,
    hash: await hashPassword(sandiBaru, salt),
  });
  return true;
}

export async function setAkunAktif(id, aktif) {
  await siapkan();
  const daftar = await ambilSemua(TOKO_AKUN);
  const akun = daftar.find((a) => a.id === id);
  if (!akun) throw new Error('Akun tidak ditemukan.');
  if (!aktif) {
    const adminAktif = daftar.filter((a) => a.peran === 'admin' && a.aktif !== false);
    if (akun.peran === 'admin' && adminAktif.length <= 1) {
      throw new Error('Minimal satu akun admin harus tetap aktif.');
    }
  }
  await tulis(TOKO_AKUN, { ...akun, aktif: !!aktif });
  return true;
}

export { VERSI_DATA };
