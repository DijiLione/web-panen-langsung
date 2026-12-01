import { useState } from 'react';
import { useSesi } from './auth.jsx';
import { Medan } from './views/bersama.jsx';
import { Ikon, Merek } from './ui.jsx';

export default function Login() {
  const { masuk, siap } = useSesi();
  const [email, setEmail] = useState('');
  const [sandi, setSandi] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const jalankan = async (fungsi) => {
    if (sibuk) return;
    setSibuk(true);
    setGalat('');
    try {
      const hasil = await fungsi();
      if (hasil && hasil.ok === false) {
        setGalat(hasil.alasan || 'Gagal masuk.');
      } else {
        window.location.hash = '#/app';
      }
    } catch (e) {
      setGalat(e.message || 'Terjadi kendala saat masuk.');
    } finally {
      setSibuk(false);
    }
  };

  const kirim = (e) => {
    e.preventDefault();
    jalankan(() => masuk(email, sandi));
  };

  return (
    <div className="masuk">
      <section className="masuk-kiri">
        <div className="masuk-kepala">
          <Merek terang />
          <span className="masuk-tanda">
            <span className="pintu-titik" aria-hidden="true" />
            Beta tertutup
          </span>
        </div>

        <div className="masuk-pitch">
          <h1>Masuk ke PanenLangsung.</h1>
          <p>
            Empat akun, satu data contoh yang dipakai bersama: petani memasang panen, FnB memesan,
            admin memverifikasi dan menugaskan kurir, kurir mencatat serah terima.
          </p>
          <ul className="masuk-daftar">
            <li>Data tersimpan di peramban ini, bukan di server.</li>
            <li>Login adalah gerbang peran, bukan keamanan server.</li>
            <li>Ekspor JSON sebelum membersihkan data peramban.</li>
          </ul>
        </div>

        <p className="masuk-kaki">
          PanenLangsung beta · data contoh · tanpa pembayaran
        </p>
      </section>

      <section className="masuk-kanan">
        <div className="masuk-kartu">
          <div className="masuk-kartu-kepala">
            <h2>Masuk</h2>
            <p>Masukkan email dan password akun yang diberikan admin.</p>
          </div>

          <form className="form" onSubmit={kirim} noValidate>
            <Medan id="masuk-email" label="Email" penuh>
              <input
                id="masuk-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="nama@panenlangsung.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Medan>
            <Medan id="masuk-sandi" label="Password" penuh>
              <input
                id="masuk-sandi"
                name="sandi"
                type="password"
                autoComplete="current-password"
                placeholder="Password akun"
                value={sandi}
                onChange={(e) => setSandi(e.target.value)}
                required
              />
            </Medan>
            <div className="form-aksi">
              <button
                type="submit"
                className="tombol tombol-utama"
                disabled={sibuk || !siap}
              >
                {sibuk ? 'Memeriksa…' : 'Masuk'}
                <Ikon nama="panah" ukuran={16} />
              </button>
              <span className="petunjuk">Sesi berlaku tujuh hari di tab ini.</span>
            </div>
          </form>

          {galat ? (
            <p className="masuk-galat" role="alert">
              {galat}
            </p>
          ) : null}

          <div className="masuk-tautan">
            <a href="#/intro">Kenali alurnya</a>
            <a href="#/">Halaman produk</a>
          </div>
        </div>
      </section>
    </div>
  );
}
