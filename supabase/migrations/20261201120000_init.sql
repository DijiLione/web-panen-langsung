-- PanenLangsung: skema awal untuk sinkronisasi semua user.
-- Jalankan lewat `supabase db push`.

create extension if not exists pgcrypto;

-- ============================================================
-- Tabel
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  nama text not null,
  peran text not null check (peran in ('petani', 'fnb', 'admin', 'kurir')),
  kurir_id text,
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);

create table if not exists public.kurir (
  id text primary key,
  nama text not null,
  kendaraan text not null default '',
  kapasitas integer not null default 0 check (kapasitas >= 0),
  area text not null default '',
  aktif boolean not null default true
);

create table if not exists public.tanaman (
  id text primary key,
  petani_id uuid not null references public.profiles (id) on delete cascade,
  petani text not null,
  komoditas text not null,
  grade text not null check (grade in ('A', 'B')),
  volume numeric not null check (volume > 0),
  harga_platform numeric not null check (harga_platform >= 0),
  harga_tengkulak numeric not null default 0 check (harga_tengkulak >= 0),
  tanggal_panen date not null,
  jendela text not null default '',
  asal_kebun text not null default '',
  catatan text not null default '',
  status text not null default 'tersedia' check (status in ('tersedia', 'habis')),
  dibuat timestamptz not null default now()
);

create table if not exists public.pesanan (
  id text primary key,
  tanaman_id text not null references public.tanaman (id),
  komoditas text not null,
  grade text not null check (grade in ('A', 'B')),
  fnb_id uuid not null references public.profiles (id),
  fnb text not null,
  volume numeric not null check (volume > 0),
  nilai numeric not null default 0 check (nilai >= 0),
  komisi numeric not null default 0 check (komisi >= 0),
  bagian_petani numeric not null default 0 check (bagian_petani >= 0),
  perkiraan_tiba date,
  status text not null default 'menunggu_verifikasi'
    check (status in ('menunggu_verifikasi', 'diverifikasi', 'berangkat', 'tiba', 'dibatalkan')),
  kurir_id text references public.kurir (id),
  kurir text not null default '',
  jadwal_berangkat date,
  urutan_rute integer not null default 0,
  tahap_kurir text not null default 'belum'
    check (tahap_kurir in ('belum', 'ditugaskan', 'diambil', 'dalam_perjalanan', 'terkirim', 'gagal')),
  bukti jsonb,
  bukti_fnb jsonb,
  alasan_gagal text not null default '',
  alasan_batal text not null default '',
  catatan_fnb text not null default '',
  klaim jsonb,
  jejak jsonb not null default '[]'::jsonb,
  jejak_kurir jsonb not null default '[]'::jsonb,
  dibuat timestamptz not null default now()
);

create index if not exists pesanan_fnb_idx on public.pesanan (fnb_id);
create index if not exists pesanan_kurir_idx on public.pesanan (kurir_id);
create index if not exists pesanan_tanaman_idx on public.pesanan (tanaman_id);
create index if not exists pesanan_status_idx on public.pesanan (status);
create index if not exists tanaman_petani_idx on public.tanaman (petani_id);

create sequence if not exists public.tanaman_seq start 9;
create sequence if not exists public.pesanan_seq start 13;

-- Kurir awal; profiles menunjuk ke id ini.
insert into public.kurir (id, nama, kendaraan, kapasitas, area, aktif)
values
  ('K-01', 'Asep Saepudin', 'Motor roda tiga', 120, 'Bogor dan Ciawi', true),
  ('K-02', 'Rina Marlina', 'Mobil boks', 400, 'Bandung dan Lembang', true),
  ('K-03', 'Dadang Hermawan', 'Pikap terbuka', 800, 'Jabodetabek', true)
on conflict (id) do nothing;

-- ============================================================
-- Helper
-- ============================================================

create or replace function public.peran_saya()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select peran from public.profiles where id = auth.uid() and aktif = true;
$$;

create or replace function public.saya_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and peran = 'admin' and aktif = true
  );
$$;

create or replace function public.saya_kurir()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select kurir_id from public.profiles
  where id = auth.uid() and peran = 'kurir' and aktif = true;
$$;

create or replace function public.punya_tanaman(p_tanaman_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tanaman
    where id = p_tanaman_id and petani_id = auth.uid()
  );
$$;

revoke all on function public.peran_saya() from public;
revoke all on function public.saya_admin() from public;
revoke all on function public.saya_kurir() from public;
revoke all on function public.punya_tanaman(text) from public;
grant execute on function public.peran_saya() to authenticated;
grant execute on function public.saya_admin() to authenticated;
grant execute on function public.saya_kurir() to authenticated;
grant execute on function public.punya_tanaman(text) to authenticated;

-- ============================================================
-- RLS
-- ============================================================

alter table public.profiles enable row level security;
alter table public.kurir enable row level security;
alter table public.tanaman enable row level security;
alter table public.pesanan enable row level security;

create policy "profil sendiri atau admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.saya_admin());

create policy "admin ubah profil"
  on public.profiles for update to authenticated
  using (public.saya_admin())
  with check (public.saya_admin());

create policy "semua user login baca kurir"
  on public.kurir for select to authenticated
  using (true);

create policy "admin tambah kurir"
  on public.kurir for insert to authenticated
  with check (public.saya_admin());

create policy "admin ubah kurir"
  on public.kurir for update to authenticated
  using (public.saya_admin())
  with check (public.saya_admin());

create policy "admin hapus kurir"
  on public.kurir for delete to authenticated
  using (public.saya_admin());

create policy "baca tanaman"
  on public.tanaman for select to authenticated
  using (true);

create policy "baca pesanan terkait"
  on public.pesanan for select to authenticated
  using (
    public.saya_admin()
    or fnb_id = auth.uid()
    or kurir_id = public.saya_kurir()
    or exists (
      select 1 from public.tanaman t
      where t.id = pesanan.tanaman_id and t.petani_id = auth.uid()
    )
  );

-- Semua penulisan tanaman/pesanan lewat RPC security definer.
revoke insert, update, delete on public.tanaman from authenticated;
revoke insert, update, delete on public.pesanan from authenticated;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles, public.kurir, public.tanaman, public.pesanan to authenticated;

-- ============================================================
-- RPC: tanaman
-- ============================================================

create or replace function public.tambah_tanaman(
  p_komoditas text,
  p_grade text,
  p_volume numeric,
  p_harga_platform numeric,
  p_harga_tengkulak numeric,
  p_tanggal_panen date,
  p_jendela text,
  p_asal_kebun text,
  p_catatan text
)
returns public.tanaman
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profil public.profiles;
  v_id text;
  v_baris public.tanaman;
begin
  select * into v_profil from public.profiles where id = auth.uid() and aktif = true;
  if v_profil.id is null or v_profil.peran <> 'petani' then
    raise exception 'Hanya akun petani yang bisa memasang panen.';
  end if;
  if coalesce(trim(p_komoditas), '') = '' then
    raise exception 'Komoditas wajib diisi.';
  end if;
  if p_grade not in ('A', 'B') then
    raise exception 'Grade harus A atau B.';
  end if;
  if p_volume is null or p_volume <= 0 then
    raise exception 'Volume harus lebih dari 0 kg.';
  end if;
  if p_harga_platform is null or p_harga_platform < 0 then
    raise exception 'Harga platform tidak valid.';
  end if;
  if p_tanggal_panen is null then
    raise exception 'Tanggal panen wajib diisi.';
  end if;

  v_id := 'T-' || lpad(nextval('public.tanaman_seq')::text, 2, '0');

  insert into public.tanaman (
    id, petani_id, petani, komoditas, grade, volume,
    harga_platform, harga_tengkulak, tanggal_panen, jendela,
    asal_kebun, catatan, status
  ) values (
    v_id, v_profil.id, v_profil.nama, trim(p_komoditas), p_grade, p_volume,
    p_harga_platform, coalesce(p_harga_tengkulak, 0), p_tanggal_panen,
    coalesce(p_jendela, ''), coalesce(p_asal_kebun, ''), coalesce(p_catatan, ''),
    'tersedia'
  )
  returning * into v_baris;

  return v_baris;
end;
$$;

revoke all on function public.tambah_tanaman(text, text, numeric, numeric, numeric, date, text, text, text) from public;
grant execute on function public.tambah_tanaman(text, text, numeric, numeric, numeric, date, text, text, text) to authenticated;

-- ============================================================
-- RPC: pesanan
-- ============================================================

create or replace function public.buat_pesanan(
  p_tanaman_id text,
  p_volume numeric,
  p_catatan text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profil public.profiles;
  v_t public.tanaman;
  v_id text;
  v_terpakai numeric;
  v_sisa numeric;
  v_nilai numeric;
  v_komisi numeric;
  v_baris public.pesanan;
begin
  select * into v_profil from public.profiles where id = auth.uid() and aktif = true;
  if v_profil.id is null or v_profil.peran <> 'fnb' then
    raise exception 'Hanya akun FnB yang bisa membuat pre-order.';
  end if;
  if p_volume is null or p_volume <= 0 then
    raise exception 'Volume harus lebih dari 0 kg.';
  end if;

  select * into v_t from public.tanaman where id = p_tanaman_id for update;
  if v_t.id is null then
    raise exception 'Panen tidak ditemukan.';
  end if;

  select coalesce(sum(volume), 0) into v_terpakai
  from public.pesanan
  where tanaman_id = p_tanaman_id and status <> 'dibatalkan';

  v_sisa := v_t.volume - v_terpakai;
  if p_volume > v_sisa then
    raise exception 'Melebihi sisa volume (% kg tersedia).', v_sisa;
  end if;

  v_nilai := p_volume * v_t.harga_platform;
  v_komisi := v_nilai * 0.15;
  v_id := 'P-' || lpad(nextval('public.pesanan_seq')::text, 2, '0');

  insert into public.pesanan (
    id, tanaman_id, komoditas, grade, fnb_id, fnb, volume, nilai,
    komisi, bagian_petani, perkiraan_tiba, status, catatan_fnb, jejak
  ) values (
    v_id, v_t.id, v_t.komoditas, v_t.grade, v_profil.id, v_profil.nama,
    p_volume, v_nilai, v_komisi, v_nilai - v_komisi,
    v_t.tanggal_panen + 1, 'menunggu_verifikasi', coalesce(p_catatan, ''),
    jsonb_build_array(jsonb_build_object(
      'status', 'menunggu_verifikasi',
      'waktu', now()
    ))
  )
  returning * into v_baris;

  update public.tanaman
  set status = case when v_sisa - p_volume > 0 then 'tersedia' else 'habis' end
  where id = v_t.id;

  return v_baris;
end;
$$;

revoke all on function public.buat_pesanan(text, numeric, text) from public;
grant execute on function public.buat_pesanan(text, numeric, text) to authenticated;

create or replace function public.verifikasi_pesanan(p_id text)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa memverifikasi.';
  end if;
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v.status <> 'menunggu_verifikasi' then
    raise exception 'Pesanan tidak sedang menunggu verifikasi.';
  end if;

  update public.pesanan
  set status = 'diverifikasi',
      jejak = v.jejak || jsonb_build_array(jsonb_build_object('status', 'diverifikasi', 'waktu', now()))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.verifikasi_pesanan(text) from public;
grant execute on function public.verifikasi_pesanan(text) to authenticated;

create or replace function public.tolak_pesanan(p_id text, p_alasan text)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa menolak pesanan.';
  end if;
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if coalesce(trim(p_alasan), '') = '' then
    raise exception 'Alasan penolakan wajib diisi.';
  end if;

  update public.pesanan
  set status = 'dibatalkan',
      alasan_batal = trim(p_alasan),
      jejak = v.jejak || jsonb_build_array(jsonb_build_object(
        'status', 'dibatalkan', 'waktu', now(), 'catatan', trim(p_alasan)
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.tolak_pesanan(text, text) from public;
grant execute on function public.tolak_pesanan(text, text) to authenticated;

create or replace function public.tugaskan_kurir(
  p_id text,
  p_kurir_id text,
  p_jadwal date,
  p_catatan text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
  v_kurir public.kurir;
  v_muatan numeric;
  v_urutan integer;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa menugaskan kurir.';
  end if;
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v.status <> 'diverifikasi' then
    raise exception 'Pesanan belum siap ditugaskan.';
  end if;
  if p_jadwal is null then
    raise exception 'Tanggal berangkat wajib diisi.';
  end if;

  select * into v_kurir from public.kurir where id = p_kurir_id and aktif = true;
  if v_kurir.id is null then
    raise exception 'Kurir tidak ditemukan atau tidak aktif.';
  end if;

  select coalesce(sum(volume), 0) into v_muatan
  from public.pesanan
  where kurir_id = p_kurir_id and status = 'berangkat' and jadwal_berangkat = p_jadwal;

  if v_muatan + v.volume > v_kurir.kapasitas then
    raise exception 'Kapasitas % habis: muatan % kg + % kg melebihi % kg.',
      v_kurir.nama, v_muatan, v.volume, v_kurir.kapasitas;
  end if;

  select coalesce(max(urutan_rute), 0) + 1 into v_urutan
  from public.pesanan
  where kurir_id = p_kurir_id and status = 'berangkat' and jadwal_berangkat = p_jadwal;

  update public.pesanan
  set status = 'berangkat',
      kurir_id = v_kurir.id,
      kurir = v_kurir.nama,
      jadwal_berangkat = p_jadwal,
      urutan_rute = v_urutan,
      tahap_kurir = 'ditugaskan',
      jejak = v.jejak || jsonb_build_array(jsonb_build_object('status', 'berangkat', 'waktu', now())),
      jejak_kurir = v.jejak_kurir || jsonb_build_array(jsonb_build_object(
        'tahap', 'ditugaskan',
        'waktu', now(),
        'catatan', coalesce(nullif(trim(p_catatan), ''), v_kurir.nama)
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.tugaskan_kurir(text, text, date, text) from public;
grant execute on function public.tugaskan_kurir(text, text, date, text) to authenticated;

create or replace function public.ubah_tahap_kurir(
  p_id text,
  p_tahap text,
  p_catatan text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
  v_boleh boolean;
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;

  v_boleh := public.saya_admin() or (v.kurir_id = public.saya_kurir());
  if not v_boleh then
    raise exception 'Tidak berhak mengubah pesanan ini.';
  end if;

  if p_tahap not in ('diambil', 'dalam_perjalanan', 'terkirim', 'gagal') then
    raise exception 'Tahap tidak dikenal.';
  end if;

  update public.pesanan
  set tahap_kurir = p_tahap,
      jejak_kurir = v.jejak_kurir || jsonb_build_array(jsonb_build_object(
        'tahap', p_tahap, 'waktu', now(), 'catatan', coalesce(p_catatan, '')
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.ubah_tahap_kurir(text, text, text) from public;
grant execute on function public.ubah_tahap_kurir(text, text, text) to authenticated;

create or replace function public.selesaikan_antar(
  p_id text,
  p_penerima text,
  p_catatan text,
  p_foto text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
  v_bukti jsonb;
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if not (public.saya_admin() or v.kurir_id = public.saya_kurir()) then
    raise exception 'Tidak berhak menyelesaikan pesanan ini.';
  end if;
  if coalesce(trim(p_penerima), '') = '' then
    raise exception 'Nama penerima wajib diisi.';
  end if;
  if coalesce(trim(p_foto), '') = '' then
    raise exception 'Foto bukti tiba wajib dilampirkan.';
  end if;

  v_bukti := jsonb_build_object(
    'penerima', trim(p_penerima),
    'catatan', coalesce(p_catatan, ''),
    'foto', p_foto,
    'waktu', now()
  );

  update public.pesanan
  set status = 'tiba',
      tahap_kurir = 'terkirim',
      bukti = v_bukti,
      jejak = v.jejak || jsonb_build_array(jsonb_build_object('status', 'tiba', 'waktu', now())),
      jejak_kurir = v.jejak_kurir || jsonb_build_array(jsonb_build_object(
        'tahap', 'terkirim', 'waktu', now(), 'catatan', 'Diterima ' || trim(p_penerima)
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.selesaikan_antar(text, text, text, text) from public;
grant execute on function public.selesaikan_antar(text, text, text, text) to authenticated;

create or replace function public.gagal_antar(p_id text, p_alasan text)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if not (public.saya_admin() or v.kurir_id = public.saya_kurir()) then
    raise exception 'Tidak berhak melaporkan pesanan ini.';
  end if;
  if coalesce(trim(p_alasan), '') = '' then
    raise exception 'Alasan gagal antar wajib diisi.';
  end if;

  update public.pesanan
  set tahap_kurir = 'gagal',
      alasan_gagal = trim(p_alasan),
      jejak_kurir = v.jejak_kurir || jsonb_build_array(jsonb_build_object(
        'tahap', 'gagal', 'waktu', now(), 'catatan', trim(p_alasan)
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.gagal_antar(text, text) from public;
grant execute on function public.gagal_antar(text, text) to authenticated;

create or replace function public.catat_bukti_fnb(
  p_id text,
  p_penerima text,
  p_catatan text,
  p_foto text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
  v_bukti jsonb;
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v.fnb_id <> auth.uid() then
    raise exception 'Tidak berhak mencatat bukti pesanan ini.';
  end if;

  v_bukti := jsonb_build_object(
    'penerima', coalesce(nullif(trim(p_penerima), ''), v.fnb),
    'catatan', coalesce(p_catatan, ''),
    'foto', coalesce(p_foto, ''),
    'waktu', now()
  );

  update public.pesanan
  set bukti_fnb = v_bukti,
      jejak = v.jejak || jsonb_build_array(jsonb_build_object(
        'status', v.status,
        'waktu', now(),
        'catatan', 'FnB mencatat bukti terima'
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.catat_bukti_fnb(text, text, text, text) from public;
grant execute on function public.catat_bukti_fnb(text, text, text, text) to authenticated;

create or replace function public.ajukan_klaim(
  p_id text,
  p_jenis text,
  p_berat numeric,
  p_catatan text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v.fnb_id <> auth.uid() then
    raise exception 'Tidak berhak mengajukan klaim pesanan ini.';
  end if;
  if v.status <> 'tiba' then
    raise exception 'Klaim hanya bisa diajukan setelah barang tiba.';
  end if;
  if coalesce(trim(p_catatan), '') = '' then
    raise exception 'Catatan klaim wajib diisi.';
  end if;

  update public.pesanan
  set klaim = jsonb_build_object(
    'jenis', coalesce(p_jenis, 'Lainnya'),
    'berat', greatest(coalesce(p_berat, 0), 0),
    'catatan', trim(p_catatan),
    'status', 'menunggu',
    'waktu', now()
  )
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.ajukan_klaim(text, text, numeric, text) from public;
grant execute on function public.ajukan_klaim(text, text, numeric, text) to authenticated;

create or replace function public.putuskan_klaim(
  p_id text,
  p_keputusan text,
  p_catatan text
)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa memutuskan klaim.';
  end if;
  if p_keputusan not in ('diterima', 'ditolak') then
    raise exception 'Keputusan klaim tidak dikenal.';
  end if;

  select * into v from public.pesanan where id = p_id for update;
  if v.id is null or v.klaim is null then
    raise exception 'Klaim tidak ditemukan.';
  end if;

  update public.pesanan
  set klaim = v.klaim || jsonb_build_object(
    'status', p_keputusan,
    'keputusan', coalesce(p_catatan, ''),
    'waktuKeputusan', now()
  )
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.putuskan_klaim(text, text, text) from public;
grant execute on function public.putuskan_klaim(text, text, text) to authenticated;

create or replace function public.tandai_tiba(p_id text)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
  v_bukti jsonb;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa menutup pesanan.';
  end if;
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;

  v_bukti := coalesce(v.bukti, jsonb_build_object(
    'penerima', 'Ditutup admin',
    'catatan', 'Bukti serah terima tidak tercatat',
    'waktu', now()
  ));

  update public.pesanan
  set status = 'tiba',
      tahap_kurir = 'terkirim',
      bukti = v_bukti,
      jejak = v.jejak || jsonb_build_array(jsonb_build_object('status', 'tiba', 'waktu', now())),
      jejak_kurir = case
        when v.tahap_kurir = 'terkirim' then v.jejak_kurir
        else v.jejak_kurir || jsonb_build_array(jsonb_build_object(
          'tahap', 'terkirim', 'waktu', now(), 'catatan', 'Ditutup admin'
        ))
      end
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.tandai_tiba(text) from public;
grant execute on function public.tandai_tiba(text) to authenticated;

create or replace function public.batalkan_setelah_jalan(p_id text, p_alasan text)
returns public.pesanan
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.pesanan;
begin
  if not public.saya_admin() then
    raise exception 'Hanya admin yang bisa membatalkan pesanan.';
  end if;
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;

  update public.pesanan
  set status = 'dibatalkan',
      alasan_batal = coalesce(p_alasan, ''),
      jejak = v.jejak || jsonb_build_array(jsonb_build_object(
        'status', 'dibatalkan',
        'waktu', now(),
        'catatan', coalesce(p_alasan, '')
      ))
  where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.batalkan_setelah_jalan(text, text) from public;
grant execute on function public.batalkan_setelah_jalan(text, text) to authenticated;

-- ============================================================
-- Storage foto bukti
-- ============================================================

insert into storage.buckets (id, name, public)
values ('bukti', 'bukti', true)
on conflict (id) do update set public = true;

create policy "bukti baca publik"
  on storage.objects for select
  using (bucket_id = 'bukti');

create policy "bukti unggah user login"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti');

create policy "bukti perbarui milik sendiri"
  on storage.objects for update to authenticated
  using (bucket_id = 'bukti' and owner = auth.uid())
  with check (bucket_id = 'bukti' and owner = auth.uid());

-- ============================================================
-- Realtime
-- ============================================================

alter publication supabase_realtime add table public.tanaman;
alter publication supabase_realtime add table public.pesanan;
