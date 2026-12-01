import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  autentikasi,
  bacaAkun,
  gantiPassword as gantiPasswordLokal,
  setAkunAktif,
  tambahAkun as tambahAkunLokal,
} from './backend/lokal.js';
import { bacaSesi, hapusSesi, simpanSesi } from './backend/sesi.js';

const Konteks = createContext(null);

export function AuthProvider({ children }) {
  const [daftarAkun, setDaftarAkun] = useState([]);
  const [saya, setSaya] = useState(null);
  const [siap, setSiap] = useState(false);

  const muat = useCallback(async () => {
    const akun = await bacaAkun();
    setDaftarAkun(akun);
    const id = bacaSesi();
    const ketemu = id ? akun.find((a) => a.id === id) : null;
    const boleh = ketemu && ketemu.aktif !== false;
    setSaya(boleh ? ketemu : null);
    if (id && !boleh) hapusSesi();
    setSiap(true);
  }, []);

  useEffect(() => {
    let batal = false;
    muat().catch(() => {
      if (!batal) setSiap(true);
    });
    return () => {
      batal = true;
    };
  }, [muat]);

  const masuk = useCallback(async (email, sandi) => {
    const hasil = await autentikasi(email, sandi);
    if (!hasil.ok) return hasil;
    simpanSesi(hasil.akun.id);
    setSaya(hasil.akun);
    return hasil;
  }, []);

  const keluar = useCallback(() => {
    hapusSesi();
    setSaya(null);
  }, []);

  const tambahAkun = useCallback(async (data) => {
    const baru = await tambahAkunLokal(data);
    setDaftarAkun(await bacaAkun());
    return baru;
  }, []);

  const gantiPassword = useCallback(async (id, sandiBaru) => {
    const hasil = await gantiPasswordLokal(id, sandiBaru);
    setDaftarAkun(await bacaAkun());
    return hasil;
  }, []);

  const ubahAktif = useCallback(async (id, aktif) => {
    const hasil = await setAkunAktif(id, aktif);
    setDaftarAkun(await bacaAkun());
    if (saya && saya.id === id && !aktif) {
      hapusSesi();
      setSaya(null);
    }
    return hasil;
  }, [saya]);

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
