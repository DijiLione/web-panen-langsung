import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (isi: unknown, status = 200) =>
  new Response(JSON.stringify(isi), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

const PERAN = ['petani', 'fnb', 'admin', 'kurir'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const otorisasi = req.headers.get('Authorization') ?? '';

    if (!otorisasi.startsWith('Bearer ')) {
      return json({ error: 'Tidak terautentikasi.' }, 401);
    }

    const klienUser = createClient(url, anon, {
      global: { headers: { Authorization: otorisasi } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: galatUser,
    } = await klienUser.auth.getUser();
    if (galatUser || !user) return json({ error: 'Sesi tidak valid.' }, 401);

    const admin = createClient(url, service, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profil, error: galatProfil } = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();
    if (galatProfil || !profil) return json({ error: 'Profil tidak ditemukan.' }, 403);
    if (profil.peran !== 'admin' || profil.aktif === false) {
      return json({ error: 'Hanya admin aktif yang boleh mengelola akun.' }, 403);
    }

    const body = await req.json();
    const aksi = String(body?.aksi || '');

    if (aksi === 'tambah') {
      const email = String(body.email || '').trim().toLowerCase();
      const nama = String(body.nama || '').trim();
      const peran = String(body.peran || '');
      const sandi = String(body.sandi || '');
      const kurirId = peran === 'kurir' ? String(body.kurirId || '').trim() : '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Format email belum benar.');
      if (!nama) throw new Error('Nama akun wajib diisi.');
      if (!PERAN.includes(peran)) throw new Error('Peran tidak dikenal.');
      if (sandi.length < 6) throw new Error('Password minimal 6 karakter.');

      const { data: baru, error } = await admin.auth.admin.createUser({
        email,
        password: sandi,
        email_confirm: true,
        user_metadata: { nama, peran, kurir_id: kurirId },
      });
      if (error) throw new Error(error.message);

      const { error: galatSimpan } = await admin.from('profiles').insert({
        id: baru.user.id,
        email,
        nama,
        peran,
        kurir_id: kurirId || null,
        aktif: true,
      });
      if (galatSimpan) {
        await admin.auth.admin.deleteUser(baru.user.id);
        throw new Error(galatSimpan.message);
      }

      return json({ ok: true, akun: { id: baru.user.id, email, nama, peran, kurirId, aktif: true } });
    }

    if (aksi === 'sandi') {
      const id = String(body.id || '');
      const sandi = String(body.sandi || '');
      if (!id) throw new Error('Akun wajib dipilih.');
      if (sandi.length < 6) throw new Error('Password minimal 6 karakter.');
      const { error } = await admin.auth.admin.updateUserById(id, { password: sandi });
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (aksi === 'aktif') {
      const id = String(body.id || '');
      const aktif = Boolean(body.aktif);
      if (!id) throw new Error('Akun wajib dipilih.');
      if (id === user.id && !aktif) throw new Error('Tidak bisa menonaktifkan akun sendiri.');

      const { data: semua, error: galatSemua } = await admin.from('profiles').select('*');
      if (galatSemua) throw new Error(galatSemua.message);
      const target = (semua || []).find((a) => a.id === id);
      if (!target) throw new Error('Akun tidak ditemukan.');

      if (!aktif && target.peran === 'admin') {
        const adminAktif = (semua || []).filter((a) => a.peran === 'admin' && a.aktif !== false);
        if (adminAktif.length <= 1) throw new Error('Minimal satu akun admin harus tetap aktif.');
      }

      const { error } = await admin.auth.admin.updateUserById(id, {
        ban_duration: aktif ? 'none' : '876000h',
      });
      if (error) throw new Error(error.message);

      const { error: galatAktif } = await admin.from('profiles').update({ aktif }).eq('id', id);
      if (galatAktif) throw new Error(galatAktif.message);

      return json({ ok: true });
    }

    throw new Error('Aksi tidak dikenal.');
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Gagal memproses permintaan.' }, 400);
  }
});
