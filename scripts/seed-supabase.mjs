import { createClient } from '@supabase/supabase-js';
import { AKUN_AWAL, PASSWORD_AWAL, dataAwal } from '../src/data.js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib ada di environment.');
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function daftarUser() {
  const semua = [];
  let halaman = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page: halaman, perPage: 1000 });
    if (error) throw error;
    semua.push(...data.users);
    if (data.users.length < 1000) break;
    halaman += 1;
  }
  return semua;
}

async function siapkan() {
  const state = dataAwal();
  const users = await daftarUser();
  const peta = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));

  for (const akun of AKUN_AWAL) {
    const email = akun.email.toLowerCase();
    if (!peta.has(email)) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD_AWAL,
        email_confirm: true,
        user_metadata: {
          nama: akun.nama,
          peran: akun.peran,
          kurir_id: akun.kurirId || '',
        },
      });
      if (error) throw error;
      peta.set(email, data.user.id);
      console.log(`akun dibuat: ${email}`);
    } else {
      console.log(`akun sudah ada: ${email}`);
    }
  }

  const profil = AKUN_AWAL.map((akun) => ({
    id: peta.get(akun.email.toLowerCase()),
    email: akun.email.toLowerCase(),
    nama: akun.nama,
    peran: akun.peran,
    kurir_id: akun.kurirId || null,
    aktif: true,
  }));

  const { error: galatProfil } = await admin
    .from('profiles')
    .upsert(profil, { onConflict: 'id' });
  if (galatProfil) throw galatProfil;
  console.log(`profil disiapkan: ${profil.length}`);

  const { error: galatKurir } = await admin.from('kurir').upsert(
    state.kurir.map((k) => ({
      id: k.id,
      nama: k.nama,
      kendaraan: k.kendaraan,
      kapasitas: k.kapasitas,
      area: k.area,
      aktif: k.aktif !== false,
    })),
    { onConflict: 'id' }
  );
  if (galatKurir) throw galatKurir;
  console.log(`kurir disiapkan: ${state.kurir.length}`);

  const { count: jumlahTanaman, error: galatHitungTanaman } = await admin
    .from('tanaman')
    .select('id', { count: 'exact', head: true });
  if (galatHitungTanaman) throw galatHitungTanaman;

  const idPetani = peta.get('petani@panenlangsung.id');
  if (!jumlahTanaman) {
    const { error } = await admin.from('tanaman').insert(
      state.tanaman.map((t) => ({
        id: t.id,
        petani_id: idPetani,
        petani: t.petani,
        komoditas: t.komoditas,
        grade: t.grade,
        volume: t.volume,
        harga_platform: t.hargaPlatform,
        harga_tengkulak: t.hargaTengkulak,
        tanggal_panen: t.tanggalPanen,
        jendela: t.jendela,
        asal_kebun: t.asalKebun,
        catatan: t.catatan,
        status: t.status,
      }))
    );
    if (error) throw error;
    console.log(`tanaman diisi: ${state.tanaman.length}`);
  } else {
    console.log(`tanaman sudah ada: ${jumlahTanaman}`);
  }

  const { count: jumlahPesanan, error: galatHitungPesanan } = await admin
    .from('pesanan')
    .select('id', { count: 'exact', head: true });
  if (galatHitungPesanan) throw galatHitungPesanan;

  const idFnb = peta.get('fnb@panenlangsung.id');
  if (!jumlahPesanan) {
    const { error } = await admin.from('pesanan').insert(
      state.pesanan.map((p) => ({
        id: p.id,
        tanaman_id: p.tanamanId,
        komoditas: p.komoditas,
        grade: p.grade,
        fnb_id: idFnb,
        fnb: p.fnb,
        volume: p.volume,
        nilai: p.nilai,
        komisi: p.komisi,
        bagian_petani: p.bagianPetani,
        perkiraan_tiba: p.perkiraanTiba,
        status: p.status,
        kurir_id: p.kurirId || null,
        kurir: p.kurir || '',
        jadwal_berangkat: p.jadwalBerangkat || null,
        urutan_rute: p.urutanRute || 0,
        tahap_kurir: p.tahapKurir,
        bukti: p.bukti,
        bukti_fnb: p.buktiFnb,
        alasan_gagal: p.alasanGagal || '',
        alasan_batal: p.alasanBatal || '',
        catatan_fnb: p.catatanFnb || '',
        klaim: p.klaim,
        jejak: p.jejak,
        jejak_kurir: p.jejakKurir,
      }))
    );
    if (error) throw error;
    console.log(`pesanan diisi: ${state.pesanan.length}`);
  } else {
    console.log(`pesanan sudah ada: ${jumlahPesanan}`);
  }
}

siapkan()
  .then(() => {
    console.log('seed selesai.');
  })
  .catch((e) => {
    console.error('seed gagal:', e.message || e);
    process.exit(1);
  });
