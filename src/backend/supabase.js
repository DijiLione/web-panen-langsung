import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(url, anon, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export function ekspor(state) {
  return {
    aplikasi: 'PanenLangsung',
    versi: 3,
    dibuat: new Date().toISOString(),
    state,
  };
}

export async function unggahBukti(pesananId, jenis, dataUrl) {
  if (!dataUrl) return '';
  if (!dataUrl.startsWith('data:')) return dataUrl;

  const respons = await fetch(dataUrl);
  const blob = await respons.blob();
  const ekstensi = blob.type === 'image/png' ? 'png' : 'jpg';
  const jalur = `${pesananId}/${jenis}-${Date.now()}.${ekstensi}`;

  const { error } = await supabase.storage.from('bukti').upload(jalur, blob, {
    contentType: blob.type || 'image/jpeg',
    upsert: true,
  });
  if (error) throw new Error(`Upload foto gagal: ${error.message}`);

  const { data } = supabase.storage.from('bukti').getPublicUrl(jalur);
  return data.publicUrl;
}
