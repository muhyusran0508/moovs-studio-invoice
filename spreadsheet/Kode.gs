/**
 * Penghubung aplikasi invoice dengan spreadsheet "Data Invoice MOOVS Studio".
 * Dipasang di spreadsheet lewat Ekstensi > Apps Script. Cara pasang: lihat README.
 * Kode akses disimpan di properti skrip, bukan di berkas ini, karena repo ini publik.
 *
 * @OnlyCurrentDoc
 */
const TAB = {
  invoice: ['Invoice', ['ID', 'Nomor', 'Tanggal', 'Pelanggan', 'WhatsApp', 'Store', 'Subtotal', 'Diskon', 'Total', 'Catatan', 'Dibuat', 'Diubah']],
  rincian: ['Rincian', ['ID', 'Nomor', 'Tanggal', 'Store', 'Barang', 'Jumlah', 'Harga', 'Subtotal']],
  harga: ['Daftar Harga', ['Barang', 'Harga']],
};
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/* ---------- Menu di spreadsheet ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Invoice MOOVS')
    .addItem('Lihat kode akses', 'lihatKode')
    .addItem('Ganti kode akses', 'gantiKode')
    .addToUi();
}

function lihatKode() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KODE')) p.setProperty('KODE', kodeBaru());
  SpreadsheetApp.getUi().alert('Kode akses', p.getProperty('KODE'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function gantiKode() {
  const ui = SpreadsheetApp.getUi();
  const jawab = ui.alert('Ganti kode akses?', 'Semua perangkat staf harus disambungkan ulang dengan kode baru.', ui.ButtonSet.OK_CANCEL);
  if (jawab !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty('KODE', kodeBaru());
  lihatKode();
}

const kodeBaru = () => Utilities.getUuid().replace(/-/g, '').slice(0, 24);

/* ---------- Pintu masuk dari aplikasi ---------- */

function doPost(e) {
  let hasil;
  try {
    const p = JSON.parse(e.postData.contents);
    const kode = PropertiesService.getScriptProperties().getProperty('KODE');
    if (!kode || p.kode !== kode) hasil = { ok: false, galat: 'kode' };
    else if (p.aksi === 'muat') hasil = { ok: true, nomor: daftarNomor(), harga: daftarHarga() };
    else if (p.aksi === 'simpan') hasil = terkunci(() => simpan(p));
    else if (p.aksi === 'impor') hasil = terkunci(() => impor(p.daftar));
    else hasil = { ok: false, galat: 'aksi' };
  } catch (err) {
    console.error(err);
    hasil = { ok: false, galat: 'server' };
  }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

/* Satu penyimpanan pada satu waktu, supaya dua perangkat tidak mendapat nomor yang sama. */
function terkunci(f) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  try {
    const hasil = f();
    SpreadsheetApp.flush();
    return hasil;
  } finally {
    kunci.releaseLock();
  }
}

/* ---------- Simpan ---------- */

function simpan(p) {
  const v = periksa(p.invoice);
  if (!v) return { ok: false, galat: 'data' };
  const ada = barisInvoice().find(b => b.id === v.id);
  if (ada) v.no = ada.no; // nomor yang sudah tercatat tidak pernah berubah
  else if (p.otomatis) v.no = nomorBerikut(v.tgl);
  else if (!v.no) return { ok: false, galat: 'data' };
  else if (daftarNomor().some(n => kunciNo(n) === kunciNo(v.no))) return { ok: false, galat: 'dipakai' };
  tulis(v, ada);
  return { ok: true, no: v.no };
}

/* Memindahkan invoice lama dari browser. Nomornya dipertahankan karena sudah dikirim ke pelanggan. */
function impor(daftar) {
  const sudah = new Set(barisInvoice().map(b => b.id));
  let masuk = 0, gagal = 0;
  (Array.isArray(daftar) ? daftar : []).slice(0, 500).forEach(x => {
    const v = periksa(x);
    if (!v || !v.no) { gagal++; return; }
    if (sudah.has(v.id)) return;
    tulis(v, null);
    sudah.add(v.id);
    masuk++;
  });
  return { ok: true, masuk, gagal };
}

function periksa(x) {
  if (!x || typeof x !== 'object') return null;
  const s = (k, maks) => String(x[k] == null ? '' : x[k]).trim().slice(0, maks);
  const bulat = n => Number.isSafeInteger(n) && n >= 0;
  const v = { id: s('id', 60), no: s('no', 60), tgl: s('tgl', 10), nama: s('nama', 200), wa: s('wa', 40), store: s('store', 100), info: s('info', 1000), disk: Number(x.disk || 0) };
  v.items = (Array.isArray(x.items) ? x.items : []).map(b => ({ n: String(b.n || '').trim().slice(0, 200), q: Number(b.q), h: Number(b.h) }));
  const cocok = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v.tgl);
  const barangSah = v.items.length > 0 && v.items.length <= 200 && v.items.every(b => b.n && bulat(b.q) && bulat(b.h));
  if (!/^[\w-]+$/.test(v.id) || !v.nama || !cocok || !barangSah || !bulat(v.disk)) return null;
  v.sub = v.items.reduce((a, b) => a + b.q * b.h, 0);
  if (v.disk > v.sub) return null;
  return v;
}

function tulis(v, ada) {
  const rincian = tab('rincian'), invoice = tab('invoice'), tgl = serial(v.tgl), kini = serialKini();
  const lama = kolom(rincian, 1).map((id, i) => id === v.id ? i + 2 : 0).filter(Boolean);
  v.items.forEach(b => rincian.appendRow([v.id, teks(v.no), tgl, teks(v.store), teks(b.n), b.q, b.h, b.q * b.h]));
  lama.reverse().forEach(r => rincian.deleteRow(r));
  const baris = [v.id, teks(v.no), tgl, teks(v.nama), teks(v.wa), teks(v.store), v.sub, v.disk, v.sub - v.disk, teks(v.info), ada ? ada.dibuat : kini, kini];
  if (ada) invoice.getRange(ada.baris, 1, 1, baris.length).setValues([baris]);
  else invoice.appendRow(baris);
}

/* ---------- Nomor invoice, aturannya sama dengan aplikasi ---------- */

const kunciNo = s => String(s).toUpperCase().replace(/\s+/g, '').replace(/(^|\/)0+(?=\d)/g, '$1');

function nomorBerikut(tgl) {
  const [th, bl] = tgl.split('-'), akhir = '/' + ROMAWI[bl - 1] + '/' + th.slice(-2);
  const urut = daftarNomor().map(n => {
    const m = /^SK-INV\/(\d+)(\/.+)$/.exec(kunciNo(n));
    return m && m[2] === akhir ? Number(m[1]) : 0;
  });
  return 'SK-INV/' + String(Math.max(0, ...urut) + 1).padStart(3, '0') + akhir;
}

/* ---------- Baca dan tulis tab ---------- */

function tab(k) {
  const [nama, judul] = TAB[k], ss = SpreadsheetApp.getActiveSpreadsheet();
  let t = ss.getSheetByName(nama);
  if (!t) {
    t = ss.insertSheet(nama);
    t.appendRow(judul);
    t.setFrozenRows(1);
  }
  return t;
}

const isi = (t, lebar) => t.getLastRow() < 2 ? [] : t.getRange(2, 1, t.getLastRow() - 1, lebar).getValues();
const kolom = (t, k) => t.getLastRow() < 2 ? [] : t.getRange(2, k, t.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
const daftarNomor = () => kolom(tab('invoice'), 2).filter(Boolean);
const daftarHarga = () => isi(tab('harga'), 2).map(r => ({ n: String(r[0]).trim(), h: Number(r[1]) || 0 })).filter(x => x.n);

function barisInvoice() {
  return isi(tab('invoice'), 11).map((r, i) => ({ baris: i + 2, id: String(r[0]), no: String(r[1]), dibuat: r[10] }));
}

/* Tanda petik membuat Sheets menyimpannya sebagai teks, jadi "=..." tidak dijalankan sebagai rumus
   dan nol di depan nomor WhatsApp tidak hilang. */
const teks = s => s ? "'" + s : '';

/* Tanggal ditulis sebagai angka seri Sheets, supaya tidak bergeser karena zona waktu. */
const serial = tgl => Date.parse(tgl + 'T00:00:00Z') / 864e5 + 25569;
const serialKini = () => (Date.now() + 8 * 36e5) / 864e5 + 25569; // WITA
