import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './backend/supabase.js';

const Konteks = createContext(null);

const rapikanAkun = (akun) => ({
  id: akun.id,
  email: akun.email,
  nama: akun.nama,
  peran: akun.peran,
  kurirId: akun.kurir_id || '',
  aktif: akun.aktif !== false,
  dibuat: akun.dibuat || '',
});

export function AuthProvider({ children }) {
  const [saya, setSaya] = useState(null);
  const [daftarAkun, setDaftarAkun] = useState([]);
  const [siap, setSiap] = useState(false);

  const ambilProfil = useCallback(async (id) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return rapikanAkun(data);
  }, []);

  const muatAkun = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('dibuat', { ascending: true });
    if (!error) setDaftarAkun((data || []).map(rapikanAkun));
  }, []);

  const muat = useCallback(async () => {
    if (!supabase) {
      setSiap(true);
      return;
    }
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        setSaya(null);
        setDaftarAkun([]);
        setSiap(true);
        return;
      }
      const profil = await ambilProfil(session.user.id);
      if (profil.aktif === false) {
        await supabase.auth.signOut();
        setSaya(null);
        setDaftarAkun([]);
        setSiap(true);
        return;
      }
      setSaya(profil);
      if (profil.peran === 'admin') await muatAkun();
    } catch (e) {
      setSaya(null);
      setDaftarAkun([]);
    }
    setSiap(true);
  }, [ambilProfil, muatAkun]);

  useEffect(() => {
    muat();
    const { data: langganan } = supabase.auth.onAuthStateChange((peristiwa, session) => {
      if (peristiwa === 'SIGNED_OUT' || !session?.user) {
        setSaya(null);
        setDaftarAkun([]);
        setSiap(true);
        return;
      }
      setTimeout(() => {
        muat();
      }, 0);
    });
    return () => langganan.subscription.unsubscribe();
  }, [muat]);

  const masuk = useCallback(
    async (email, sandi) => {
      const surel = String(email || '').trim().toLowerCase();
      if (!surel || !sandi) {
        return { ok: false, alasan: 'Email dan password wajib diisi.' };
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: surel,
        password: sandi,
      });
      if (error) {
        return {
          ok: false,
          alasan:
            error.message === 'Invalid login credentials'
              ? 'Email atau password salah.'
              : error.message,
        };
      }
      try {
        const profil = await ambilProfil(data.user.id);
        if (profil.aktif === false) {
          await supabase.auth.signOut();
          return { ok: false, alasan: 'Akun ini dinonaktifkan admin.' };
        }
        setSaya(profil);
        if (profil.peran === 'admin') await muatAkun();
        return { ok: true, akun: profil };
      } catch (e) {
        await supabase.auth.signOut();
        return { ok: false, alasan: 'Profil akun tidak ditemukan.' };
      }
    },
    [ambilProfil, muatAkun]
  );

  const keluar = useCallback(async () => {
    await supabase.auth.signOut();
    setSaya(null);
    setDaftarAkun([]);
  }, []);

  const panggilAdmin = useCallback(
    async (body) => {
      const { data, error } = await supabase.functions.invoke('admin-akun', { body });
      if (error) throw new Error(error.message || 'Fungsi admin gagal dihubungi.');
      if (data?.error) throw new Error(data.error);
      await muatAkun();
      return data;
    },
    [muatAkun]
  );

  const tambahAkun = useCallback(
    async (data) =>
      panggilAdmin({
        aksi: 'tambah',
        nama: data.nama,
        email: data.email,
        peran: data.peran,
        kurirId: data.kurirId || '',
        sandi: data.sandi,
      }),
    [panggilAdmin]
  );

  const gantiPassword = useCallback(
    async (id, sandi) => panggilAdmin({ aksi: 'sandi', id, sandi }),
    [panggilAdmin]
  );

  const ubahAktif = useCallback(
    async (id, aktif) => panggilAdmin({ aksi: 'aktif', id, aktif }),
    [panggilAdmin]
  );

  const nilai = useMemo(
    () => ({
      saya,
      siap,
      daftarAkun,
      masuk,
      keluar,
      tambahAkun,
      gantiPassword,
      ubahAktif,
      muat,
    }),
    [saya, siap, daftarAkun, masuk, keluar, tambahAkun, gantiPassword, ubahAktif, muat]
  );

  return <Konteks.Provider value={nilai}>{children}</Konteks.Provider>;
}

export function useSesi() {
  const nilai = useContext(Konteks);
  if (!nilai) throw new Error('useSesi dipakai di luar AuthProvider.');
  return nilai;
}
