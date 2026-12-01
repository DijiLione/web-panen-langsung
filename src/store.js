import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STATUS } from './data.js';
import { supabase, unggahBukti } from './backend/supabase.js';
import { useSesi } from './auth.jsx';

const KOSONG = {
  tanaman: [],
  pesanan: [],
  kurir: [],
  peranAktif: 'admin',
  kurirAktif: 'K-01',
};

function petaTanaman(t) {
  return {
    id: t.id,
    petaniId: t.petani_id,
    petani: t.petani,
    komoditas: t.komoditas,
    grade: t.grade,
    volume: Number(t.volume),
    hargaPlatform: Number(t.harga_platform),
    hargaTengkulak: Number(t.harga_tengkulak),
    tanggalPanen: t.tanggal_panen,
    jendela: t.jendela,
    asalKebun: t.asal_kebun,
    catatan: t.catatan,
    status: t.status,
  };
}

function petaPesanan(p) {
  return {
    id: p.id,
    tanamanId: p.tanaman_id,
    komoditas: p.komoditas,
    grade: p.grade,
    fnbId: p.fnb_id,
    fnb: p.fnb,
    volume: Number(p.volume),
    nilai: Number(p.nilai),
    komisi: Number(p.komisi),
    bagianPetani: Number(p.bagian_petani),
    perkiraanTiba: p.perkiraan_tiba,
    status: p.status,
    kurirId: p.kurir_id || '',
    kurir: p.kurir || '',
    jadwalBerangkat: p.jadwal_berangkat || '',
    urutanRute: p.urutan_rute || 0,
    tahapKurir: p.tahap_kurir,
    bukti: p.bukti,
    buktiFnb: p.bukti_fnb,
    alasanGagal: p.alasan_gagal || '',
    alasanBatal: p.alasan_batal || '',
    catatanFnb: p.catatan_fnb || '',
    klaim: p.klaim,
    jejak: Array.isArray(p.jejak) ? p.jejak : [],
    jejakKurir: Array.isArray(p.jejak_kurir) ? p.jejak_kurir : [],
  };
}

function urutkanRute(pesanan) {
  const grup = {};
  for (const p of pesanan) {
    if (p.status !== STATUS.BERANGKAT && p.status !== STATUS.TIBA) continue;
    if (!p.jadwalBerangkat || !p.kurirId) continue;
    const kunci = `${p.jadwalBerangkat}|${p.kurirId}`;
    (grup[kunci] = grup[kunci] || []).push(p);
  }
  const urutan = {};
  for (const kunci of Object.keys(grup)) {
    grup[kunci]
      .sort((a, b) => a.id.localeCompare(b.id))
      .forEach((p, i) => {
        urutan[p.id] = i + 1;
      });
  }
  return pesanan.map((p) => (urutan[p.id] ? { ...p, urutanRute: urutan[p.id] } : p));
}

async function muatData() {
  const [kurir, tanaman, pesanan] = await Promise.all([
    supabase.from('kurir').select('*').order('id'),
    supabase.from('tanaman').select('*').order('id'),
    supabase.from('pesanan').select('*').order('id'),
  ]);

  for (const hasil of [kurir, tanaman, pesanan]) {
    if (hasil.error) throw new Error(hasil.error.message);
  }

  return {
    tanaman: (tanaman.data || []).map(petaTanaman),
    pesanan: urutkanRute((pesanan.data || []).map(petaPesanan)),
    kurir: (kurir.data || []).map((k) => ({ ...k, aktif: k.aktif !== false })),
  };
}

export function useSimpanan() {
  const { saya, siap: sesiSiap } = useSesi();
  const [state, setState] = useState(KOSONG);
  const [tersimpan, setTersimpan] = useState('');
  const [galat, setGalat] = useState('');
  const [siap, setSiap] = useState(false);
  const jedaBersih = useRef(null);
  const jedaMuat = useRef(null);
  const versi = useRef(0);

  const muatUlang = useCallback(async () => {
    if (!saya) {
      setState(KOSONG);
      return;
    }
    const ini = versi.current + 1;
    versi.current = ini;
    try {
      const isi = await muatData();
      if (ini !== versi.current) return;
      setState({
        ...isi,
        peranAktif: saya.peran,
        kurirAktif: saya.kurirId || 'K-01',
      });
      setGalat('');
    } catch (e) {
      setGalat(e.message || 'Gagal memuat data dari server.');
    }
  }, [saya]);

  useEffect(() => {
    if (!sesiSiap) return undefined;
    if (!saya) {
      setState(KOSONG);
      setSiap(true);
      return undefined;
    }
    let batal = false;
    setSiap(false);
    muatUlang().finally(() => {
      if (!batal) setSiap(true);
    });
    return () => {
      batal = true;
    };
  }, [saya, sesiSiap, muatUlang]);

  useEffect(() => {
    if (!saya) return undefined;
    const berubah = () => {
      clearTimeout(jedaMuat.current);
      jedaMuat.current = setTimeout(() => {
        muatUlang();
      }, 250);
    };
    const kanal = supabase
      .channel('panenlangsung')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tanaman' }, berubah)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pesanan' }, berubah)
      .subscribe();

    return () => {
      clearTimeout(jedaMuat.current);
      supabase.removeChannel(kanal);
    };
  }, [saya, muatUlang]);

  const jalankan = useCallback(
    async (nama, param) => {
      if (!saya) {
        setGalat('Sesi berakhir. Silakan masuk lagi.');
        return false;
      }
      setTersimpan('Menyimpan…');
      setGalat('');
      try {
        const { error } = await supabase.rpc(nama, param);
        if (error) throw new Error(error.message);
        await muatUlang();
        setTersimpan('Tersimpan di server');
        clearTimeout(jedaBersih.current);
        jedaBersih.current = setTimeout(() => setTersimpan(''), 2600);
        return true;
      } catch (e) {
        setTersimpan('Gagal menyimpan');
        setGalat(e.message || 'Gagal menyimpan perubahan.');
        window.alert(e.message || 'Gagal menyimpan perubahan.');
        return false;
      }
    },
    [saya, muatUlang]
  );

  const aksi = useMemo(
    () => ({
      tambahTanaman: (baru) =>
        jalankan('tambah_tanaman', {
          p_komoditas: baru.komoditas,
          p_grade: baru.grade,
          p_volume: Number(baru.volume),
          p_harga_platform: Number(baru.hargaPlatform),
          p_harga_tengkulak: Number(baru.hargaTengkulak),
          p_tanggal_panen: baru.tanggalPanen,
          p_jendela: baru.jendela || '',
          p_asal_kebun: baru.asalKebun || '',
          p_catatan: baru.catatan || '',
        }),

      buatPesanan: (baru) =>
        jalankan('buat_pesanan', {
          p_tanaman_id: baru.tanamanId,
          p_volume: Number(baru.volume),
          p_catatan: baru.catatanFnb || '',
        }),

      verifikasi: (id) => jalankan('verifikasi_pesanan', { p_id: id }),

      tolak: (id, alasan) =>
        jalankan('tolak_pesanan', { p_id: id, p_alasan: alasan }),

      tugaskanKurir: (id, data) =>
        jalankan('tugaskan_kurir', {
          p_id: id,
          p_kurir_id: data.kurirId,
          p_jadwal: data.jadwal,
          p_catatan: data.catatan || '',
        }),

      ubahTahapKurir: (id, tahap, catatan) =>
        jalankan('ubah_tahap_kurir', {
          p_id: id,
          p_tahap: tahap,
          p_catatan: catatan || '',
        }),

      selesaikanAntar: async (id, bukti) => {
        try {
          const foto = await unggahBukti(id, 'kurir', bukti.foto);
          return await jalankan('selesaikan_antar', {
            p_id: id,
            p_penerima: bukti.penerima,
            p_catatan: bukti.catatan || '',
            p_foto: foto,
          });
        } catch (e) {
          setGalat(e.message);
          window.alert(e.message);
          return false;
        }
      },

      catatBuktiFnb: async (id, bukti) => {
        try {
          const foto = await unggahBukti(id, 'fnb', bukti.foto);
          return await jalankan('catat_bukti_fnb', {
            p_id: id,
            p_penerima: bukti.penerima,
            p_catatan: bukti.catatan || '',
            p_foto: foto,
          });
        } catch (e) {
          setGalat(e.message);
          window.alert(e.message);
          return false;
        }
      },

      gagalAntar: (id, alasan) =>
        jalankan('gagal_antar', { p_id: id, p_alasan: alasan }),

      tandaiTiba: (id) => jalankan('tandai_tiba', { p_id: id }),

      batalkanSetelahJalan: (id, alasan) =>
        jalankan('batalkan_setelah_jalan', { p_id: id, p_alasan: alasan }),

      ajukanKlaim: (id, klaim) =>
        jalankan('ajukan_klaim', {
          p_id: id,
          p_jenis: klaim.jenis,
          p_berat: Number(klaim.berat) || 0,
          p_catatan: klaim.catatan,
        }),

      putuskanKlaim: (id, keputusan, catatan) =>
        jalankan('putuskan_klaim', {
          p_id: id,
          p_keputusan: keputusan,
          p_catatan: catatan || '',
        }),
    }),
    [jalankan]
  );

  return { state, aksi, tersimpan, siap, galat };
}
