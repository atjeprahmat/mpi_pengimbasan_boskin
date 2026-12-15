/**
 * Backend Galeri MPI Workshop (Google Apps Script + Google Sheets).
 *
 * Cara pakai singkat (lengkapnya di PANDUAN.md):
 * 1. Buka Spreadsheet → Ekstensi → Apps Script → tempel seluruh file ini → Simpan.
 * 2. Muat ulang Spreadsheet → menu "MPI Workshop" → "1. Siapkan sheet" lalu
 *    "2. Atur kata sandi admin" dan "3. Atur kode akses guru".
 * 3. Terapkan → Deployment baru → Aplikasi web (Jalankan sebagai: Saya,
 *    Akses: Siapa saja) → salin URL /exec ke site/config.js.
 *
 * Endpoint:
 *   GET  ?action=list                         → karya yang sudah disetujui (publik)
 *   POST {action:'submit', code, data}        → kirim karya (status: menunggu)
 *   POST {action:'login', password}           → token admin (berlaku 12 jam)
 *   POST {action:'admin_list', token}         → semua karya
 *   POST {action:'set_status', token, id, status}
 *   POST {action:'delete', token, id}
 * POST dikirim sebagai text/plain agar browser tidak melakukan preflight CORS.
 */

const SPREADSHEET_ID = '1CVYfgTVvDQIIp6XTAWTOnCCILDc9sRh7aaa2QFM1fWg';
const SHEET = 'Karya';
// Kolom baru selalu ditambahkan di kanan agar data lama tidak bergeser.
const HEADERS = ['id', 'waktu', 'nama', 'sekolah', 'mapel', 'kelas', 'jenis', 'judul', 'deskripsi', 'url', 'status', 'storyboard'];
const STATUS = ['menunggu', 'disetujui', 'ditolak'];
const KELAS = ['X', 'XI', 'XII', 'Semua'];
const JENIS = ['Interaktif', 'Lab Maya', 'Gim Edukasi'];
const TOKEN_HOURS = 12;
const CACHE_KEY = 'list_v1';

/* ---------- Menu di Spreadsheet ---------- */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('MPI Workshop')
    .addItem('1. Siapkan sheet', 'setupSheet')
    .addItem('2. Atur kata sandi admin', 'setAdminPassword')
    .addItem('3. Atur kode akses guru', 'setAccessCode')
    .addToUi();
}

function setupSheet() {
  const ss = book_();
  const sheet = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#efefff');
  sheet.setFrozenRows(1);
  sheet.getRange('A:L').setNumberFormat('@'); // simpan sebagai teks apa adanya
  props_().getProperty('SECRET') || props_().setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  SpreadsheetApp.getUi().alert('Sheet "' + SHEET + '" siap. Lanjutkan ke menu 2 dan 3.');
}

function setAdminPassword() {
  const value = ask_('Kata sandi admin baru (minimal 8 karakter):');
  if (value === null) return;
  if (value.length < 8) return SpreadsheetApp.getUi().alert('Terlalu pendek. Minimal 8 karakter.');
  props_().setProperty('ADMIN_PASSWORD', value);
  // Ganti kunci token: semua sesi admin lama otomatis keluar.
  props_().setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  SpreadsheetApp.getUi().alert('Kata sandi admin tersimpan.');
}

function setAccessCode() {
  const value = ask_('Kode akses untuk guru (minimal 4 karakter). Kosongkan untuk MENUTUP pengiriman:');
  if (value === null) return;
  if (value && value.length < 4) return SpreadsheetApp.getUi().alert('Terlalu pendek. Minimal 4 karakter.');
  props_().setProperty('ACCESS_CODE', value.toUpperCase());
  SpreadsheetApp.getUi().alert(value ? 'Kode akses: ' + value.toUpperCase() : 'Pengiriman karya ditutup.');
}

/* ---------- Web app ---------- */

function doGet(e) {
  try {
    if ((e.parameter.action || 'list') !== 'list') return json_({ ok: false, error: 'Aksi tidak dikenal.' });
    return json_({ ok: true, items: publicList_() });
  } catch (err) {
    return json_({ ok: false, error: 'Server sedang bermasalah. Coba lagi.' });
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Permintaan tidak valid.' });
  }
  try {
    switch (body.action) {
      case 'submit': return json_(submit_(body));
      case 'login': return json_(login_(body));
      case 'admin_list': auth_(body); return json_({ ok: true, items: rows_() });
      case 'set_status': auth_(body); return json_(setStatus_(body));
      case 'delete': auth_(body); return json_(remove_(body));
      default: return json_({ ok: false, error: 'Aksi tidak dikenal.' });
    }
  } catch (err) {
    return json_({ ok: false, error: err.userMessage || 'Server sedang bermasalah. Coba lagi.', auth: err.auth || false });
  }
}

/* ---------- Aksi ---------- */

function publicList_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CACHE_KEY);
  if (hit) return JSON.parse(hit);
  const items = rows_()
    .filter(function (r) { return r.status === 'disetujui'; })
    .map(function (r) {
      return { id: r.id, waktu: r.waktu, nama: r.nama, sekolah: r.sekolah, mapel: r.mapel, kelas: r.kelas, jenis: r.jenis, judul: r.judul, deskripsi: r.deskripsi, url: r.url };
    })
    .reverse(); // terbaru dulu
  const text = JSON.stringify(items);
  if (text.length < 90000) cache.put(CACHE_KEY, text, 60);
  return items;
}

function submit_(body) {
  const code = props_().getProperty('ACCESS_CODE');
  if (!code) fail_('Pengiriman karya sedang ditutup.');
  if (String(body.code || '').trim().toUpperCase() !== code) fail_('Kode akses salah. Tanyakan ke pemateri.');

  const d = body.data || {};
  const row = {
    id: Utilities.getUuid().slice(0, 8),
    waktu: new Date().toISOString(),
    nama: text_(d.nama, 'Nama guru', 100),
    sekolah: text_(d.sekolah, 'Sekolah', 100),
    mapel: text_(d.mapel, 'Mata pelajaran', 100),
    kelas: oneOf_(d.kelas, KELAS, 'Kelas'),
    jenis: oneOf_(d.jenis, JENIS, 'Jenis MPI'),
    judul: text_(d.judul, 'Judul MPI', 150),
    deskripsi: text_(d.deskripsi, 'Deskripsi', 500, true),
    url: url_(d.url),
    status: 'menunggu',
    storyboard: storyboard_(d.storyboard),
  };

  withLock_(function () {
    const sheet = sheet_();
    ensureHeaders_(sheet);
    const urls = sheet.getLastRow() > 1 ? sheet.getRange(2, 10, sheet.getLastRow() - 1, 1).getValues() : [];
    if (urls.some(function (u) { return u[0] === row.url; })) fail_('Link MPI ini sudah pernah dikirim.');
    sheet.appendRow(HEADERS.map(function (h) { return row[h]; }));
  });
  return { ok: true };
}

function login_(body) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('login_fails') || 0);
  if (fails >= 10) fail_('Terlalu banyak percobaan. Tunggu 10 menit.');

  const password = props_().getProperty('ADMIN_PASSWORD');
  if (!password) fail_('Kata sandi admin belum diatur di Spreadsheet.');
  if (String(body.password || '') !== password) {
    cache.put('login_fails', String(fails + 1), 600);
    Utilities.sleep(800);
    fail_('Kata sandi salah.');
  }
  const exp = Date.now() + TOKEN_HOURS * 3600 * 1000;
  return { ok: true, token: exp + '.' + sign_(String(exp)), exp: exp };
}

function setStatus_(body) {
  const status = oneOf_(body.status, STATUS, 'Status');
  withLock_(function () {
    sheet_().getRange(findRow_(body.id), HEADERS.indexOf('status') + 1).setValue(status);
  });
  return { ok: true };
}

function remove_(body) {
  withLock_(function () {
    sheet_().deleteRow(findRow_(body.id));
  });
  return { ok: true };
}

/* ---------- Pembantu ---------- */

function auth_(body) {
  const parts = String(body.token || '').split('.');
  const valid = parts.length === 2 && Number(parts[0]) > Date.now() && parts[1] === sign_(parts[0]);
  if (!valid) {
    const err = new Error('auth');
    err.userMessage = 'Sesi berakhir. Silakan login lagi.';
    err.auth = true;
    throw err;
  }
}

function sign_(value) {
  const bytes = Utilities.computeHmacSha256Signature(value, props_().getProperty('SECRET'));
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function rows_() {
  const sheet = sheet_();
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getDisplayValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      const o = {};
      HEADERS.forEach(function (h, i) { o[h] = r[i]; });
      return o;
    });
}

function findRow_(id) {
  const sheet = sheet_();
  const ids = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues() : [];
  const i = ids.findIndex(function (r) { return r[0] === String(id); });
  if (i < 0) fail_('Karya tidak ditemukan. Muat ulang halaman.');
  return i + 2;
}

function text_(value, label, max, optional) {
  const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  if (!s && !optional) fail_(label + ' wajib diisi.');
  if (s.length > max) fail_(label + ' maksimal ' + max + ' karakter.');
  // Cegah isian dibaca sebagai rumus oleh Spreadsheet.
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function oneOf_(value, list, label) {
  if (list.indexOf(value) < 0) fail_(label + ' tidak valid.');
  return value;
}

function url_(value, label) {
  const s = String(value || '').trim();
  if (!/^https:\/\/[^\s/$.?#][^\s]*$/i.test(s) || s.length > 500) fail_((label || 'Link MPI') + ' harus diawali https:// dan bisa dibuka publik.');
  return s;
}

/** Form lama (halaman dibuka sebelum diperbarui) tidak punya kolom ini: minta muat ulang. */
function storyboard_(value) {
  if (!String(value || '').trim()) fail_('Link storyboard wajib diisi. Muat ulang (refresh) halaman Kirim Karya, lalu isi kolom Link storyboard.');
  return url_(value, 'Link storyboard');
}

/** Sheet lama belum punya judul kolom baru: tambahkan tanpa mengubah data. */
function ensureHeaders_(sheet) {
  const head = sheet.getRange(1, 1, 1, HEADERS.length);
  const now = head.getValues()[0];
  if (now.join('|') === HEADERS.join('|')) return;
  head.setValues([HEADERS]).setFontWeight('bold').setBackground('#efefff');
  sheet.getRange(1, HEADERS.length, sheet.getMaxRows(), 1).setNumberFormat('@');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) fail_('Server sedang sibuk. Coba lagi sebentar.');
  try {
    fn();
    CacheService.getScriptCache().remove(CACHE_KEY);
  } finally {
    lock.releaseLock();
  }
}

function fail_(message) {
  const err = new Error(message);
  err.userMessage = message;
  throw err;
}

function ask_(message) {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('MPI Workshop', message, ui.ButtonSet.OK_CANCEL);
  return res.getSelectedButton() === ui.Button.OK ? res.getResponseText().trim() : null;
}

function book_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function sheet_() {
  const sheet = book_().getSheetByName(SHEET);
  if (!sheet) fail_('Sheet "' + SHEET + '" belum disiapkan.');
  return sheet;
}

function props_() {
  return PropertiesService.getScriptProperties();
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
