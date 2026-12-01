import { useState } from 'react';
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
import { ekspor } from '../backend/supabase.js';
import { Kepala, Kosong, Panel } from '../ui.jsx';
import { Medan } from './bersama.jsx';

const labelPeran = (id) => (PERAN.find((p) => p.id === id) || {}).nama || id;

export default function Pengaturan({ state }) {
  const { saya, daftarAkun, tambahAkun, gantiPassword, ubahAktif } = useSesi();
  const admin = saya?.peran === 'admin';

  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const [akunBaru, setAkunBaru] = useState({
    nama: '',
    email: '',
    peran: 'petani',
    kurirId: state.kurir[0]?.id || 'K-01',
    sandi: PASSWORD_AWAL,
  });
  const [aturSandi, setAturSandi] = useState({ id: '', sandi: '' });

  const ubahAkunBaru = (kunci, nilai) => setAkunBaru((lama) => ({ ...lama, [kunci]: nilai }));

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

  const simpanAkunBaru = async (e) => {
    e.preventDefault();
    if (sibuk) return;
    setSibuk(true);
    setGalat('');
    setPesan('');
    try {
      const baru = await tambahAkun(akunBaru);
      setPesan(`Akun ${baru?.akun?.email || akunBaru.email} dibuat sebagai ${labelPeran(akunBaru.peran)}.`);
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
        keterangan="Akun, data, dan ekspor. Semua data sekarang tersimpan di server dan dipakai bersama."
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
            : 'Hanya admin yang bisa mengelola akun. Profil kamu tersimpan di server.'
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
              <dd>—</dd>
            </div>
          </dl>
        )}
      </Panel>

      <div className="dua-kolom dua-kolom-dash">
        <Panel judul="Data yang tersimpan" keterangan="Supabase · Postgres · realtime aktif">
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
          judul="Ekspor data"
          keterangan="Unduh salinan data dari server. Impor JSON tidak dipakai lagi karena data dibagi semua user."
        >
          <ul className="daftar-titik daftar-titik-padat">
            <li>Ekspor menyimpan panen, pesanan, kurir, dan riwayat dalam satu berkas JSON.</li>
            <li>Perubahan di server langsung terlihat di perangkat lain lewat realtime.</li>
            <li>Data akun dan password tidak ikut diekspor.</li>
          </ul>
          <div className="aksi-baris" style={{ marginTop: '14px' }}>
            <button type="button" className="tombol tombol-kecil" onClick={unduh}>
              Ekspor data JSON
            </button>
          </div>
        </Panel>
      </div>

      <Panel
        judul="Tentang versi beta"
        keterangan="Beta tertutup, data contoh di server."
      >
        <div className="dua-kolom dua-kolom-teks">
          <div>
            <h3>Yang sudah berjalan</h3>
            <p>
              Empat peran dengan login Supabase: petani, FnB, admin, dan kurir. Katalog,
              pre-order dengan validasi stok di server, verifikasi, penugasan kurir dengan
              cek kapasitas, serah terima dengan bukti, rute harian, dan dashboard.
            </p>
            <p>
              Semua perubahan masuk ke Postgres, dicek RLS dan RPC, lalu disinkronkan ke
              perangkat lain lewat Supabase Realtime.
            </p>
          </div>
          <div>
            <h3>Yang belum ada</h3>
            <p>
              Pembayaran, notifikasi, peta, integrasi logistik nyata, dan isolasi data per
              akun yang lebih ketat. Foto bukti disimpan di bucket publik agar mudah dipakai
              pada versi demo.
            </p>
            <p>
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
        judul="Data dipakai bersama"
        lanjut="Semua akun membaca data yang sama dari server. Perubahan yang Diji Sayang lakukan akan muncul di perangkat lain tanpa reload."
      />
    </>
  );
}
