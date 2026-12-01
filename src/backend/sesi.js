const KUNCI_SESI = 'panenlangsung:sesi';
const UMUR_SESI = 7 * 24 * 60 * 60 * 1000;

function gudang() {
  try {
    return window.sessionStorage;
  } catch (e) {
    return null;
  }
}

export function simpanSesi(userId) {
  const g = gudang();
  if (!g) return;
  try {
    g.setItem(
      KUNCI_SESI,
      JSON.stringify({ userId, sampai: Date.now() + UMUR_SESI })
    );
  } catch (e) {
    /* penyimpanan sesi penuh atau diblokir: login tetap jalan untuk tab ini */
  }
}

export function bacaSesi() {
  const g = gudang();
  if (!g) return null;
  try {
    const isi = JSON.parse(g.getItem(KUNCI_SESI) || 'null');
    if (!isi || !isi.userId) return null;
    if (!isi.sampai || isi.sampai < Date.now()) {
      g.removeItem(KUNCI_SESI);
      return null;
    }
    return isi.userId;
  } catch (e) {
    return null;
  }
}

export function hapusSesi() {
  const g = gudang();
  if (!g) return;
  try {
    g.removeItem(KUNCI_SESI);
  } catch (e) {
    /* abaikan */
  }
}

export const UMUR_SESI_MS = UMUR_SESI;
