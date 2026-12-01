-- Kunci transisi status di server: kurir tidak bisa melompati tahap,
-- bukti hanya boleh dicatat setelah tiba, dan klaim tidak bisa ditimpa.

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
  if v.status <> 'menunggu_verifikasi' then
    raise exception 'Pesanan ini sudah diproses.';
  end if;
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
begin
  select * into v from public.pesanan where id = p_id for update;
  if v.id is null then raise exception 'Pesanan tidak ditemukan.'; end if;

  if not (public.saya_admin() or v.kurir_id = public.saya_kurir()) then
    raise exception 'Tidak berhak mengubah pesanan ini.';
  end if;

  if p_tahap not in ('diambil', 'dalam_perjalanan') then
    raise exception 'Tahap tidak dikenal.';
  end if;

  if v.tahap_kurir = 'ditugaskan' and p_tahap = 'diambil' then
    null;
  elsif v.tahap_kurir = 'diambil' and p_tahap = 'dalam_perjalanan' then
    null;
  else
    raise exception 'Tahap tidak sesuai urutan.';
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
  if v.status <> 'berangkat' or v.tahap_kurir <> 'dalam_perjalanan' then
    raise exception 'Pesanan harus berstatus di jalan sebelum bisa diselesaikan.';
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
  if v.status <> 'berangkat' then
    raise exception 'Pesanan tidak sedang berjalan.';
  end if;
  if v.tahap_kurir not in ('ditugaskan', 'diambil', 'dalam_perjalanan') then
    raise exception 'Pesanan sudah selesai atau gagal.';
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
  if v.status <> 'tiba' then
    raise exception 'Bukti terima hanya bisa dicatat setelah barang tiba.';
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
  if v.klaim is not null then
    raise exception 'Pesanan ini sudah punya klaim.';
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
  if v.klaim ->> 'status' <> 'menunggu' then
    raise exception 'Klaim ini sudah diputuskan.';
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

revoke all on function public.tolak_pesanan(text, text) from public;
revoke all on function public.ubah_tahap_kurir(text, text, text) from public;
revoke all on function public.selesaikan_antar(text, text, text, text) from public;
revoke all on function public.gagal_antar(text, text) from public;
revoke all on function public.catat_bukti_fnb(text, text, text, text) from public;
revoke all on function public.ajukan_klaim(text, text, numeric, text) from public;
revoke all on function public.putuskan_klaim(text, text, text) from public;

grant execute on function public.tolak_pesanan(text, text) to authenticated;
grant execute on function public.ubah_tahap_kurir(text, text, text) to authenticated;
grant execute on function public.selesaikan_antar(text, text, text, text) to authenticated;
grant execute on function public.gagal_antar(text, text) to authenticated;
grant execute on function public.catat_bukti_fnb(text, text, text, text) to authenticated;
grant execute on function public.ajukan_klaim(text, text, numeric, text) to authenticated;
grant execute on function public.putuskan_klaim(text, text, text) to authenticated;
