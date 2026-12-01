const ITERASI = 150000;
const PANJANG_KUNCI = 256;

const encoder = new TextEncoder();

function keBase64(bufer) {
  const byte = new Uint8Array(bufer);
  let teks = '';
  for (let i = 0; i < byte.length; i += 1) teks += String.fromCharCode(byte[i]);
  return btoa(teks);
}

function dariBase64(teks) {
  const mentah = atob(teks);
  const byte = new Uint8Array(mentah.length);
  for (let i = 0; i < mentah.length; i += 1) byte[i] = mentah.charCodeAt(i);
  return byte;
}

function subtil() {
  const c = typeof crypto !== 'undefined' ? crypto : null;
  if (!c || !c.subtle) {
    throw new Error('Peramban ini tidak menyediakan WebCrypto. Buka lewat HTTPS atau localhost.');
  }
  return c.subtle;
}

export function buatSalt(panjang = 16) {
  const byte = new Uint8Array(panjang);
  if (typeof crypto === 'undefined' || !crypto.getRandomValues) {
    throw new Error('Peramban ini tidak bisa membuat angka acak.');
  }
  crypto.getRandomValues(byte);
  return keBase64(byte);
}

export async function hashPassword(sandi, saltBase64) {
  const bahan = await subtil().importKey(
    'raw',
    encoder.encode(String(sandi)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hasil = await subtil().deriveBits(
    {
      name: 'PBKDF2',
      salt: dariBase64(saltBase64),
      iterations: ITERASI,
      hash: 'SHA-256',
    },
    bahan,
    PANJANG_KUNCI
  );
  return keBase64(hasil);
}

function samaPersis(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i += 1) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

export async function verifikasiPassword(sandi, saltBase64, hashBase64) {
  const hitung = await hashPassword(sandi, saltBase64);
  return samaPersis(hitung, hashBase64);
}

export const ITERASI_PBKDF2 = ITERASI;
