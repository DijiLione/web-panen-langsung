import { useEffect, useMemo, useState } from 'react';
import { PERAN, dataAwal } from './data.js';
import { useSimpanan } from './store.js';
import { useSesi } from './auth.jsx';
import Landing from './Landing.jsx';
import Intro from './Intro.jsx';
import Login from './Login.jsx';
import Dokumen from './Dokumen.jsx';
import Tur from './Tur.jsx';
import { Beta, Ikon, Merek } from './ui.jsx';
import Panen from './views/Panen.jsx';
import Katalog from './views/Katalog.jsx';
import PreOrder from './views/PreOrder.jsx';
import Pesanan from './views/Pesanan.jsx';
import Verifikasi from './views/Verifikasi.jsx';
import Rute from './views/Rute.jsx';
import Kurir from './views/Kurir.jsx';
import Dashboard from './views/Dashboard.jsx';
import Pengaturan from './views/Pengaturan.jsx';
import Panduan from './views/Panduan.jsx';
import Pendapatan from './views/Pendapatan.jsx';

const TAB = {
  panen: { label: 'Panen saya', ikon: 'daun' },
  katalog: { label: 'Katalog', ikon: 'bakul' },
  preorder: { label: 'Pre-order', ikon: 'papan' },
  pesanan: { label: 'Pesanan', ikon: 'jam' },
  verifikasi: { label: 'Verifikasi', ikon: 'tanda' },
  rute: { label: 'Rute', ikon: 'rute' },
  tugas: { label: 'Tugas', ikon: 'truk' },
  dashboard: { label: 'Dashboard', ikon: 'grafik' },
  pengaturan: { label: 'Pengaturan', ikon: 'setel' },
  panduan: { label: 'Cara pakai', ikon: 'buku' },
  pendapatan: { label: 'Pendapatan', ikon: 'grafik' },
};

const TAB_PERAN = {
  petani: ['panen', 'katalog', 'pendapatan', 'panduan'],
  fnb: ['katalog', 'preorder', 'pesanan', 'panduan'],
  admin: ['dashboard', 'verifikasi', 'rute', 'panduan'],
  kurir: ['tugas', 'rute', 'panduan'],
};

function ruteDari(hash) {
  if (!hash || hash === '#' || hash === '#/') return 'landing';
  const bersih = hash.replace(/^#\/?/, '').split('/')[0];
  return bersih || 'landing';
}

function Memuat({ teks = 'Memuat data PanenLangsung…' }) {
  return (
    <div className="memuat" role="status" aria-live="polite">
      <Merek />
      <p>{teks}</p>
    </div>
  );
}

export default function App() {
  const { state, aksi, tersimpan, siap, galat } = useSimpanan();
  const { saya, siap: sesiSiap } = useSesi();
  const [alamat, setAlamat] = useState(() => window.location.hash);
  const rute = ruteDari(alamat);

  useEffect(() => {
    const dengar = () => setAlamat(window.location.hash);
    window.addEventListener('hashchange', dengar);
    return () => window.removeEventListener('hashchange', dengar);
  }, []);

  useEffect(() => {
    if (!siap || !sesiSiap) return;
    if (rute === 'app' && !saya) window.location.hash = '#/masuk';
    else if (rute === 'masuk' && saya) window.location.hash = '#/app';
  }, [rute, saya, siap, sesiSiap]);

  useEffect(() => {
    if (rute === 'app' || rute === 'masuk' || rute === 'intro') {
      window.scrollTo(0, 0);
      return;
    }
    if (alamat.length > 2) {
      const target = document.querySelector(alamat);
      if (target) target.scrollIntoView({ block: 'start' });
      return;
    }
    window.scrollTo(0, 0);
  }, [alamat, rute]);

  if (!siap || !sesiSiap) return <Memuat />;

  if (rute === 'masuk') {
    if (saya) return <Memuat teks="Mengalihkan ke aplikasi…" />;
    return <Login />;
  }
  if (rute === 'intro') return <Intro state={state.tanaman.length ? state : dataAwal()} />;
  if (rute === 'app') {
    if (!saya) return <Memuat teks="Mengalihkan ke halaman masuk…" />;
    if (!state.kurir.length) return <Memuat teks="Memuat data dari server…" />;
    return <Ruang state={state} aksi={aksi} tersimpan={tersimpan} galat={galat} />;
  }
  return <Landing />;
}

function Ruang({ state, aksi, tersimpan, galat }) {
  const { saya, keluar } = useSesi();
  const peran = saya.peran;
  const infoPeran = PERAN.find((p) => p.id === peran) || PERAN[2];
  const daftarTab = useMemo(() => TAB_PERAN[peran] || TAB_PERAN.admin, [peran]);
  const kurirAktif = saya.kurirId || state.kurir[0]?.id || 'K-01';
  const infoKurir = state.kurir.find((k) => k.id === kurirAktif) || state.kurir[0];

  const [tab, setTab] = useState(infoPeran.tabAwal);
  const [pilihan, setPilihan] = useState('');
  const [dokumen, setDokumen] = useState(null);
  const [tur, setTur] = useState(() => {
    try {
      return !window.localStorage.getItem(`panenlangsung:tur:${peran}`);
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    try {
      setTur(!window.localStorage.getItem(`panenlangsung:tur:${peran}`));
    } catch (e) {
      setTur(false);
    }
  }, [peran]);

  useEffect(() => {
    const izin = [...daftarTab, 'pengaturan'];
    if (!izin.includes(tab)) setTab(infoPeran.tabAwal);
  }, [daftarTab, tab, infoPeran.tabAwal]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const tabAktif = [...daftarTab, 'pengaturan'].includes(tab) ? tab : daftarTab[0];

  const tutupTur = () => {
    try {
      window.localStorage.setItem(`panenlangsung:tur:${peran}`, '1');
    } catch (e) {
      /* abaikan */
    }
    setTur(false);
  };

  const ke = (id, tujuan) => {
    const info = PERAN.find((p) => p.id === id);
    const target = tujuan || info?.tabAwal;
    if (!target) return;
    if (id === peran || [...daftarTab, 'pengaturan'].includes(target)) {
      setTab(target);
      setPilihan('');
      window.scrollTo(0, 0);
    }
  };

  const keluarSekarang = () => {
    keluar();
    window.location.hash = '#/masuk';
  };

  return (
    <div className="aplikasi">
      <a className="lewat" href="#konten">
        Lewati ke konten utama
      </a>

      <aside className="sisi">
        <div className="sisi-atas">
          <Merek />
          <Beta kecil />
        </div>

        <div className="sisi-peran">
          <p className="label-kecil">Masuk sebagai</p>
          <p className="sisi-akun-nama">{saya.nama}</p>
          <p className="label-kecil">
            {infoPeran.nama} · {saya.email}
          </p>
          {peran === 'kurir' && infoKurir ? (
            <p className="label-kecil">
              {infoKurir.kendaraan}, {infoKurir.kapasitas} kg · {infoKurir.area}
            </p>
          ) : null}
        </div>

        <nav className="sisi-nav" aria-label="Menu aplikasi">
          {daftarTab.map((id) => (
            <button
              key={id}
              type="button"
              className="nav-tombol"
              aria-current={tabAktif === id ? 'page' : undefined}
              onClick={() => setTab(id)}
            >
              <Ikon nama={TAB[id].ikon} />
              <span>{TAB[id].label}</span>
            </button>
          ))}
          <button
            type="button"
            className="nav-tombol nav-setel"
            aria-current={tabAktif === 'pengaturan' ? 'page' : undefined}
            onClick={() => setTab('pengaturan')}
          >
            <Ikon nama="setel" />
            <span>Pengaturan</span>
          </button>
        </nav>

        <div className="sisi-kaki">
          <p className="sisi-catatan">{infoPeran.ringkas}</p>
          <button
            type="button"
            className="tombol tombol-garis tombol-kecil"
            onClick={keluarSekarang}
          >
            <Ikon nama="kembali" ukuran={16} />
            Keluar akun
          </button>
          <a className="tombol tombol-garis tombol-kecil" href="#/">
            <Ikon nama="kembali" ukuran={16} />
            Landing
          </a>
        </div>
      </aside>

      <div className="isi">
        <header className="atas">
          <div className="atas-jalur">
            <span>{infoPeran.nama}</span>
            <span className="atas-pisah">/</span>
            <strong>{TAB[tabAktif].label}</strong>
          </div>
          <div className="atas-kanan">
            <span className="simpan" aria-live="polite">
              {tersimpan}
            </span>
            <span className="atas-akun">{saya.nama}</span>
            <button
              type="button"
              className="atas-tautan atas-tombol"
              onClick={keluarSekarang}
            >
              Keluar
            </button>
            <a className="atas-tautan" href="#/">
              Lihat landing
            </a>
          </div>
        </header>

        <main className="utama" id="konten">
          {galat ? (
            <p className="galat" role="alert">
              {galat}
            </p>
          ) : null}
          {tur && tabAktif !== 'panduan' ? <Tur peran={peran} onTutup={tutupTur} /> : null}
          {tabAktif === 'panen' ? <Panen state={state} aksi={aksi} /> : null}
          {tabAktif === 'katalog' ? (
            <Katalog
              state={state}
              peran={peran}
              onPesan={(id) => {
                setPilihan(id);
                setTab('preorder');
              }}
            />
          ) : null}
          {tabAktif === 'preorder' ? (
            <PreOrder
              state={state}
              aksi={aksi}
              pilihan={pilihan}
              setPilihan={setPilihan}
              onLihatPesanan={() => setTab('pesanan')}
            />
          ) : null}
          {tabAktif === 'pesanan' ? (
            <Pesanan
              state={state}
              peran={peran}
              aksi={aksi}
              onDokumen={(pesanan) => setDokumen({ jenis: 'invoice', pesanan })}
            />
          ) : null}
          {tabAktif === 'verifikasi' ? <Verifikasi state={state} aksi={aksi} /> : null}
          {tabAktif === 'rute' ? (
            <Rute
              state={state}
              peran={peran}
              kurirAktif={kurirAktif}
              onDokumen={(pesanan) => setDokumen({ jenis: 'surat', pesanan })}
            />
          ) : null}
          {tabAktif === 'tugas' ? (
            <Kurir state={state} aksi={aksi} kurirAktif={kurirAktif} />
          ) : null}
          {tabAktif === 'dashboard' ? <Dashboard state={state} /> : null}
          {tabAktif === 'pengaturan' ? <Pengaturan state={state} aksi={aksi} /> : null}
          {tabAktif === 'panduan' ? <Panduan onKe={ke} /> : null}
          {tabAktif === 'pendapatan' ? <Pendapatan state={state} /> : null}
        </main>

        <footer className="kaki">
          <span>PanenLangsung beta tertutup</span>
          <span>
            Data contoh, tersimpan di server dan tersinkron antar perangkat. Hak akses dicek di server.
          </span>
        </footer>
      </div>

      {dokumen ? (
        <Dokumen
          jenis={dokumen.jenis}
          pesanan={dokumen.pesanan}
          state={state}
          onTutup={() => setDokumen(null)}
        />
      ) : null}
    </div>
  );
}
