const NAMA_DB = 'panenlangsung';
const VERSI_DB = 1;
const CADANGAN = 'panenlangsung:cadangan';

const punyaIDB =
  typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
const punyaStorage = () => {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch (e) {
    return false;
  }
};

let janjiDB = null;
let cadangan = null;

function peta() {
  if (cadangan) return cadangan;
  let isi = {};
  try {
    isi = JSON.parse(window.localStorage.getItem(CADANGAN) || '{}');
  } catch (e) {
    isi = {};
  }
  cadangan = { meta: isi.meta || {}, akun: isi.akun || {} };
  return cadangan;
}

function simpanCadangan() {
  if (!punyaStorage() || !cadangan) return;
  try {
    window.localStorage.setItem(CADANGAN, JSON.stringify(cadangan));
  } catch (e) {
    /* kuota penuh: biarkan data hidup di memori sesi ini */
  }
}

function kunciToko(toko) {
  return toko === 'meta' ? 'kunci' : 'id';
}

function permintaan(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function bukaDB() {
  if (!punyaIDB) {
    return Promise.reject(new Error('IndexedDB tidak tersedia di peramban ini.'));
  }
  if (janjiDB) return janjiDB;
  janjiDB = new Promise((resolve, reject) => {
    const buka = window.indexedDB.open(NAMA_DB, VERSI_DB);
    buka.onupgradeneeded = () => {
      const db = buka.result;
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'kunci' });
      }
      if (!db.objectStoreNames.contains('akun')) {
        const toko = db.createObjectStore('akun', { keyPath: 'id' });
        toko.createIndex('email', 'email', { unique: true });
      }
    };
    buka.onsuccess = () => resolve(buka.result);
    buka.onerror = () => {
      janjiDB = null;
      reject(buka.error);
    };
    buka.onblocked = () => {
      janjiDB = null;
      reject(new Error('Database sedang dipakai tab lain.'));
    };
  });
  return janjiDB;
}

export async function ambil(toko, kunci) {
  if (!punyaIDB) return peta()[toko]?.[kunci];
  const db = await bukaDB();
  return permintaan(db.transaction(toko, 'readonly').objectStore(toko).get(kunci));
}

export async function ambilSemua(toko) {
  if (!punyaIDB) return Object.values(peta()[toko] || {});
  const db = await bukaDB();
  return permintaan(db.transaction(toko, 'readonly').objectStore(toko).getAll());
}

export async function tulis(toko, nilai) {
  if (!punyaIDB) {
    peta()[toko][nilai[kunciToko(toko)]] = nilai;
    simpanCadangan();
    return nilai;
  }
  const db = await bukaDB();
  return new Promise((resolve, reject) => {
    const transaksi = db.transaction(toko, 'readwrite');
    transaksi.objectStore(toko).put(nilai);
    transaksi.oncomplete = () => resolve(nilai);
    transaksi.onerror = () => reject(transaksi.error);
    transaksi.onabort = () => reject(transaksi.error);
  });
}

export async function hapus(toko, kunci) {
  if (!punyaIDB) {
    delete peta()[toko][kunci];
    simpanCadangan();
    return;
  }
  const db = await bukaDB();
  return new Promise((resolve, reject) => {
    const transaksi = db.transaction(toko, 'readwrite');
    transaksi.objectStore(toko).delete(kunci);
    transaksi.oncomplete = () => resolve();
    transaksi.onerror = () => reject(transaksi.error);
    transaksi.onabort = () => reject(transaksi.error);
  });
}

export const ADA_INDEXEDDB = punyaIDB;
export const NAMA_DATABASE = NAMA_DB;
