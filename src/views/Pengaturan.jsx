import { useRef, useState } from 'react';
import {
  KOMISI,
  PASSWORD_AWAL,
  PERAN,
  SANDI_MIN,
  STATUS,
  rupiah,
  sisaVolume,
} from '../data.js';
import { useSesi } from '../auth.jsx';
import { ekspor } from '../backend/lokal.js';
import { Kepala, Kosong, Panel } from '../ui.jsx';
import { Medan } from './bersama.jsx';

const labelPeran = (id) => (PERAN.find((p) => p.id === id) || {}).nama || id;

export default function Pengaturan({ state, aksi }) {
  const { saya, daftarAkun, tambahAkun, gantiPassword, ubahAktif } = useSesi();
  const admin = saya?.peran === 'admin';

  const [tanya, setTanya] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const berkas = useRef(null);

  const [akunBaru, setAkunBaru] = useState({
    nama: '',
    email: '',
    peran: 'petani',
    kurirId: state.kurir[0]?.id || 'K-01',
    sandi: PASSWORD_AWAL,
  });
  const [aturSandi, setAturSandi] = useState({ id: '', sandi: '' });

  const ubahAkunBaru = (kunci, nilai) => setAkunBaru((lama) => ({ ...lama, [kunci]: nilai }));

  const reset = () => {
    aksi.reset();
    setTanya(false);
    setPesan('Data dikembalikan ke contoh awal. Akun tidak dihapus.');
    setGalat('');
  };

  const unduh = () => {
    const isi = JSON.stringify(ekspor(state), null, 2);
    const blob = new Blob([isi], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panenlangsung-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setPesan('Berkas data JSON diunduh ke folder unduhan peramban.');
    setGalat('');
  };

  const pilihBerkas = () => {
    if (berkas.current) berkas.current.click();
  };

  const imporBerkas = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setSibuk(true);
    setGalat('');
    setPesan('');
    try {
      const teks = await file.text();
      const hasil = await aksi.impor(teks);
      setPesan(
        `Data diimpor: ${hasil.tanaman.length} panen, ${hasil.pesanan.length} pesanan.`
      );
    } catch (err) {
      setGalat(err.message || 'Berkas tidak bisa diimpor.');
    } finally {
      setSibuk(false);
      if (berkas.current) berkas.current.value = '';
    }
  };

  const simpanAkunBaru = async (e) => {
    e.preventDefault();
    if (sibuk) return;
    setSibuk(true);
    setGalat('');
    setPesan('');
    try {
      const baru = await tambahAkun(akunBaru);
      setPesan(`Akun ${baru.email} dibuat sebagai ${labelPeran(baru.peran)}.`);
      setAkunBaru({
        nama: '',
        email: '',
        peran: 'petani',
        kurirId: state.kurir[0]?.id || 'K-01',
        sandi: PASSWORD_AWAL,
      });
    } catch (err) {
      setGalat(err.message || 'Akun gagal dibuat.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanSandi = async (e) => {
    e.preventDefault();
    if (sibuk) return;
    setSibuk(true);
    setGalat('');
    setPesan('');
    try {
      await gantiPassword(aturSandi.id, aturSandi.sandi);
      setPesan('Password akun diperbarui.');
      setAturSandi({ id: '', sandi: '' });
    } catch (err) {
      setGalat(err.message || 'Password gagal diubah.');
    } finally {
      setSibuk(false);
    }
  };

  const balikAktif = async (akun) => {
    setGalat('');
    setPesan('');
    try {
      await ubahAktif(akun.id, !akun.aktif);
      setPesan(`Akun ${akun.email} ${akun.aktif ? 'dinonaktifkan' : 'diaktifkan'}.`);
    } catch (err) {
      setGalat(err.message || 'Status akun gagal diubah.');
    }
  };

  const totalVolume = state.tanaman.reduce((s, t) => s + t.volume, 0);
  const sisa = state.tanaman.reduce((s, t) => s + sisaVolume(t, state.pesanan), 0);
  const tiba = state.pesanan.filter((p) => p.status === STATUS.TIBA);
  const gmv = tiba.reduce((s, p) => s + p.nilai, 0);

  return (
    <>
      <Kepala
        judul="Pengaturan"
        keterangan="Akun, penyimpanan, dan data contoh. Semua berjalan di peramban ini tanpa server."
      />

      {pesan ? (
        <p className="sukses" aria-live="polite">
          {pesan}
        </p>
      ) : null}
      {galat ? (
        <p className="galat" role="alert">
          {galat}
        </p>
      ) : null}

      <Panel
        judul="Akun dan akses"
        keterangan={
          admin
            ? 'Admin menambah akun, mengatur ulang password, dan menonaktifkan akses.'
            : 'Hanya admin yang bisa mengelola akun. Data akun tetap tersimpan di peramban ini.'
        }
      >
        {admin ? (
          <>
            <div className="akun-daftar">
              <div className="akun-baris akun-kepala">
                <span>Nama</span>
                <span>Email</span>
                <span>Peran</span>
                <span>Status</span>
                <span>Aksi</span>
              </div>
              {daftarAkun.map((akun) => (
                <div className="akun-baris" key={akun.id}>
                  <span>
                    <strong>{akun.nama}</strong>
                    <small>{akun.id}</small>
                  </span>
                  <span>{akun.email}</span>
                  <span>
                    {labelPeran(akun.peran)}
                    {akun.peran === 'kurir' && akun.kurirId ? ` · ${akun.kurirId}` : ''}
                  </span>
                  <span className={akun.aktif ? 'akun-aktif' : 'akun-mati'}>
                    {akun.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <span>
                    <button
                      type="button"
                      className="tombol tombol-kecil tombol-garis"
                      onClick={() => balikAktif(akun)}
                      disabled={akun.id === saya?.id}
                    >
                      {akun.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </span>
                </div>
              ))}
            </div>

            <div className="dua-kolom dua-kolom-dash" style={{ marginTop: '22px' }}>
              <form className="form" onSubmit={simpanAkunBaru}>
                <Medan id="akun-nama" label="Nama akun">
                  <input
                    id="akun-nama"
                    value={akunBaru.nama}
                    onChange={(e) => ubahAkunBaru('nama', e.target.value)}
                    placeholder="Contoh: Dapur Bu Sartika"
                    required
                  />
                </Medan>
                <Medan id="akun-email" label="Email">
                  <input
                    id="akun-email"
                    type="email"
                    value={akunBaru.email}
                    onChange={(e) => ubahAkunBaru('email', e.target.value)}
                    placeholder="nama@panenlangsung.id"
                    required
                  />
                </Medan>
                <Medan id="akun-peran" label="Peran">
                  <select
                    id="akun-peran"
                    value={akunBaru.peran}
                    onChange={(e) => ubahAkunBaru('peran', e.target.value)}
                  >
                    {PERAN.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama}
                      </option>
                    ))}
                  </select>
                </Medan>
                {akunBaru.peran === 'kurir' ? (
                  <Medan id="akun-kurir" label="Kurir terkait">
                    <select
                      id="akun-kurir"
                      value={akunBaru.kurirId}
                      onChange={(e) => ubahAkunBaru('kurirId', e.target.value)}
                    >
                      {state.kurir.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama} · {k.id}
                        </option>
                      ))}
                    </select>
                  </Medan>
                ) : null}
                <Medan
                  id="akun-sandi"
                  label="Password awal"
                  petunjuk={`Minimal ${SANDI_MIN} karakter. Default simulasi ${PASSWORD_AWAL}.`}
                >
                  <input
                    id="akun-sandi"
                    value={akunBaru.sandi}
                    onChange={(e) => ubahAkunBaru('sandi', e.target.value)}
                    minLength={SANDI_MIN}
                    required
                  />
                </Medan>
                <div className="form-aksi">
                  <button type="submit" className="tombol tombol-utama" disabled={sibuk}>
                    Tambah akun
                  </button>
                </div>
              </form>

              <form className="form" onSubmit={simpanSandi}>
                <Medan id="sandi-akun" label="Atur ulang password" penuh>
                  <select
                    id="sandi-akun"
                    value={aturSandi.id}
                    onChange={(e) => setAturSandi((l) => ({ ...l, id: e.target.value }))}
                    required
                  >
                    <option value="">Pilih akun…</option>
                    {daftarAkun.map((akun) => (
                      <option key={akun.id} value={akun.id}>
                        {akun.email} · {labelPeran(akun.peran)}
                      </option>
                    ))}
                  </select>
                </Medan>
                <Medan
                  id="sandi-baru"
                  label="Password baru"
                  penuh
                  petunjuk={`Minimal ${SANDI_MIN} karakter.`}
                >
                  <input
                    id="sandi-baru"
                    value={aturSandi.sandi}
                    onChange={(e) => setAturSandi((l) => ({ ...l, sandi: e.target.value }))}
                    minLength={SANDI_MIN}
                    required
                  />
                </Medan>
                <div className="form-aksi">
                  <button type="submit" className="tombol" disabled={sibuk || !aturSandi.id}>
                    Simpan password
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <dl className="rincian">
            <div>
              <dt>Akun aktif</dt>
              <dd>{saya?.email}</dd>
            </div>
            <div>
              <dt>Peran</dt>
              <dd>{labelPeran(saya?.peran)}</dd>
            </div>
            <div>
              <dt>Jumlah akun terdaftar</dt>
              <dd>{daftarAkun.length}</dd>
            </div>
          </dl>
        )}
      </Panel>

      <div className="dua-kolom dua-kolom-dash">
        <Panel judul="Data yang tersimpan" keterangan="IndexedDB panenlangsung · store meta">
          <dl className="rincian">
            <div>
              <dt>Baris panen</dt>
              <dd>{state.tanaman.length}</dd>
            </div>
            <div>
              <dt>Volume terpasang</dt>
              <dd>{totalVolume} kg</dd>
            </div>
            <div>
              <dt>Volume belum terpesan</dt>
              <dd>{sisa} kg</dd>
            </div>
            <div>
              <dt>Pesanan tercatat</dt>
              <dd>{state.pesanan.length}</dd>
            </div>
            <div>
              <dt>Pesanan tiba</dt>
              <dd>{tiba.length}</dd>
            </div>
            <div>
              <dt>GMV selesai</dt>
              <dd>{rupiah(gmv)}</dd>
            </div>
            <div>
              <dt>Komisi 15%</dt>
              <dd>{rupiah(gmv * KOMISI)}</dd>
            </div>
            <div>
              <dt>Kurir terdaftar</dt>
              <dd>{state.kurir.length}</dd>
            </div>
          </dl>
        </Panel>

        <Panel
          judul="Ekspor dan impor"
          keterangan="Data hanya ada di peramban ini. Unduh cadangan sebelum membersihkan site data."
        >
          <ul className="daftar-titik daftar-titik-padat">
            <li>Ekspor menyimpan panen, pesanan, kurir, dan riwayat dalam satu berkas JSON.</li>
            <li>Impor mengganti data yang sedang dipakai, tetapi tidak menyentuh akun.</li>
            <li>Berkas unduhan lama (state mentah) tetap bisa diimpor.</li>
          </ul>
          <div className="aksi-baris" style={{ marginTop: '14px' }}>
            <button type="button" className="tombol tombol-kecil" onClick={unduh}>
              Ekspor data JSON
            </button>
            <button
              type="button"
              className="tombol tombol-kecil tombol-garis"
              onClick={pilihBerkas}
              disabled={sibuk}
            >
              Impor JSON
            </button>
            <input
              ref={berkas}
              type="file"
              accept=".json,application/json"
              className="berkas-sembunyi"
              tabIndex={-1}
              aria-hidden="true"
              onChange={imporBerkas}
            />
          </div>
        </Panel>
      </div>

      <Panel
        judul="Reset data"
        keterangan="Kembali ke data contoh awal, dua belas pesanan dan delapan panen."
      >
        <p className="catatan-bawah" style={{ marginTop: 0 }}>
          Reset berguna sebelum presentasi atau saat mencoba alur dari awal. Akun dan password tidak
          ikut direset. Data yang sudah diekspor tidak terpengaruh.
        </p>
        {!tanya ? (
          <button type="button" className="tombol" onClick={() => setTanya(true)}>
            Reset data
          </button>
        ) : (
          <div className="konfirmasi" role="alertdialog" aria-labelledby="judul-reset">
            <p id="judul-reset">Hapus semua perubahan dan kembalikan data contoh awal?</p>
            <div className="aksi-baris">
              <button type="button" className="tombol tombol-utama tombol-kecil" onClick={reset}>
                Ya, reset sekarang
              </button>
              <button
                type="button"
                className="tombol tombol-kecil"
                onClick={() => setTanya(false)}
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </Panel>

      <Panel judul="Tentang versi beta" keterangan="Beta tertutup, data contoh.">
        <div className="dua-kolom dua-kolom-teks">
          <div>
            <h3>Yang sudah berjalan</h3>
            <p>
              Empat peran dengan login email dan password: petani, FnB, admin, dan kurir. Katalog
              dengan pencarian dan filter, pre-order dengan batas volume, verifikasi beralasan,
              penugasan kurir dengan kapasitas, serah terima dengan bukti, rute harian, serta
              dashboard yang dihitung dari data.
            </p>
            <p>
              Semua perubahan disimpan ke IndexedDB dengan jeda 300 ms, disinkronkan antar tab
              lewat BroadcastChannel, dan pulih saat halaman dimuat ulang.
            </p>
          </div>
          <div>
            <h3>Yang belum ada</h3>
            <p>
              Backend server, sinkronisasi antar perangkat, pembayaran, notifikasi, peta, dan
              integrasi logistik nyata. Login di sini adalah gerbang peran, bukan keamanan
              server-side.
            </p>
            <p>
              Setiap perubahan ditulis ke IndexedDB dengan jeda singkat. Indikator
              &quot;Tersimpan di peramban ini&quot; di header menandakan penulisan terakhir berhasil.
              Versi ini ditujukan untuk uji alur, bukan untuk operasi harian.
            </p>
          </div>
        </div>
      </Panel>

      <Panel judul="Peran dan cakupannya">
        <div className="tabel">
          <div className="tabel-baris tabel-baris-peran">
            <div>
              <h3>Petani</h3>
              <p className="label-kecil">Pasang panen, lihat sisa, bandingkan harga.</p>
            </div>
            <div>
              <h3>FnB</h3>
              <p className="label-kecil">Cari panen, pre-order, lacak kiriman.</p>
            </div>
            <div>
              <h3>Admin</h3>
              <p className="label-kecil">Verifikasi, tugaskan kurir, tutup status.</p>
            </div>
            <div>
              <h3>Kurir</h3>
              <p className="label-kecil">Ambil, antar sesuai urutan, catat bukti.</p>
            </div>
          </div>
        </div>
      </Panel>

      <Kosong
        judul="Butuh data dari nol?"
        lanjut="Gunakan tombol Reset data di atas. Aplikasi akan kembali ke delapan baris panen dan dua belas pesanan contoh, termasuk dua pengiriman yang sedang berjalan."
      />
    </>
  );
}
