/**
 * ============================================================
 *  KM-E Revenue Tracker — Google Sheets backend (Apps Script)
 * ============================================================
 *  This script lives inside your Google Sheet and is published as a
 *  web app. The React frontend (hosted on Vercel) calls it with
 *  POST requests. Every request must carry a valid Google sign-in
 *  token for an email listed in CONFIG.ALLOWED_EMAILS.
 *
 *  Tabs it manages (created automatically by setup()):
 *    Settings   key | value | updated_at
 *    Entries    id | entry_date | km_start | km_end | km_rate | total_earning | created_at | updated_at
 *    EReadings  id | entry_id | seq | e_start | e_end | e_rate
 *
 *  See SETUP-GUIDE.md in the project for step-by-step instructions.
 * ============================================================
 */

// ----------------------------------------------------------------
//  1. CONFIG — edit these two values
// ----------------------------------------------------------------
const CONFIG = {
  // From Google Cloud Console -> Google Auth Platform -> Clients (Web application)
  GOOGLE_CLIENT_ID: 'PASTE_YOUR_CLIENT_ID.apps.googleusercontent.com',

  // Google accounts allowed to use the app (lower-case)
  ALLOWED_EMAILS: ['your.name@gmail.com'],
};

// ----------------------------------------------------------------
//  Sheet layout — do not reorder columns
// ----------------------------------------------------------------
const TABLES = {
  settings: {
    name: 'Settings',
    headers: ['key', 'value', 'updated_at'],
    textCols: ['key', 'updated_at'],
  },
  entries: {
    name: 'Entries',
    headers: ['id', 'entry_date', 'km_start', 'km_end', 'km_rate', 'total_earning', 'created_at', 'updated_at'],
    textCols: ['id', 'entry_date', 'created_at', 'updated_at'],
  },
  readings: {
    name: 'EReadings',
    headers: ['id', 'entry_id', 'seq', 'e_start', 'e_end', 'e_rate'],
    textCols: ['id', 'entry_id'],
  },
};

const MAX_READINGS_PER_DAY = 50;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ----------------------------------------------------------------
//  2. Web app entry points
// ----------------------------------------------------------------

/** GET: health check — open the /exec URL in a browser to test the deployment. */
function doGet() {
  return json_({ ok: true, data: { service: 'km-e-revenue-tracker', time: new Date().toISOString() } });
}

/** POST: { action, params, idToken } -> { ok, data } | { ok:false, code, error } */
function doPost(e) {
  try {
    let body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (parseErr) {
      throw apiError_('BAD_REQUEST', 'Request body is not valid JSON.');
    }
    const user = verifyUser_(body.idToken);
    const handler = ACTIONS[body.action];
    if (!handler) throw apiError_('BAD_REQUEST', 'Unknown action: ' + body.action);
    const data = handler(body.params || {}, user);
    return json_({ ok: true, data: data });
  } catch (err) {
    const code = err && err.code ? err.code : 'SERVER';
    if (code === 'SERVER') console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, code: code, error: (err && err.message) || String(err) });
  }
}

const ACTIONS = {
  me: function (p, user) { return user; },
  getSettings: function () { return getSettings_(); },
  saveSettings: function (p) { return withLock_(function () { return saveSettings_(p); }); },
  getDay: function (p) { return getDay_(p.date); },
  saveDay: function (p) { return withLock_(function () { return saveDay_(p); }); },
  deleteDay: function (p) { return withLock_(function () { return deleteDay_(p.date); }); },
  getReport: function (p) { return getReport_(p.from, p.to); },
};

// ----------------------------------------------------------------
//  3. Authentication — verify the Google ID token
// ----------------------------------------------------------------
function verifyUser_(idToken) {
  if (CONFIG.GOOGLE_CLIENT_ID.indexOf('PASTE_') === 0) {
    throw apiError_('CONFIG', 'Backend not configured: set GOOGLE_CLIENT_ID in Code.gs and redeploy.');
  }
  if (!idToken) throw apiError_('AUTH', 'Please sign in with Google.');

  const cache = CacheService.getScriptCache();
  const cacheKey = 'tok_' + sha256_(idToken);
  const hit = cache.get(cacheKey);
  if (hit) return JSON.parse(hit);

  const res = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (res.getResponseCode() !== 200) {
    throw apiError_('AUTH', 'Your Google sign-in has expired. Please sign in again.');
  }
  const info = JSON.parse(res.getContentText());
  const now = Math.floor(Date.now() / 1000);

  if (info.aud !== CONFIG.GOOGLE_CLIENT_ID) throw apiError_('AUTH', 'This sign-in belongs to a different app.');
  if (info.iss !== 'accounts.google.com' && info.iss !== 'https://accounts.google.com') {
    throw apiError_('AUTH', 'Invalid sign-in issuer.');
  }
  if (String(info.email_verified) !== 'true') throw apiError_('AUTH', 'Google email is not verified.');
  if (Number(info.exp) <= now) throw apiError_('AUTH', 'Your Google sign-in has expired. Please sign in again.');

  const email = String(info.email || '').toLowerCase();
  const allowed = CONFIG.ALLOWED_EMAILS.map(function (s) { return String(s).toLowerCase().trim(); });
  if (allowed.indexOf(email) === -1) {
    throw apiError_('FORBIDDEN', 'The Google account ' + email + ' is not allowed to use this app.');
  }

  const user = { email: email, name: info.name || '' };
  const ttl = Math.min(Number(info.exp) - now, 21600);
  if (ttl > 30) cache.put(cacheKey, JSON.stringify(user), ttl);
  return user;
}

// ----------------------------------------------------------------
//  4. Actions
// ----------------------------------------------------------------
function getSettings_() {
  const rows = readTable_(TABLES.settings);
  const row = find_(rows, function (r) { return r.key === 'km_rate'; });
  return { km_rate: row ? num_(row.value) : 0, updated_at: row ? String(row.updated_at || '') : '' };
}

function saveSettings_(p) {
  const kmRate = reqNum_(p.km_rate, 'KM rate');
  if (kmRate < 0) throw apiError_('VALIDATION', 'KM rate cannot be negative.');
  const def = TABLES.settings;
  const rows = readTable_(def);
  const row = find_(rows, function (r) { return r.key === 'km_rate'; });
  const record = { key: 'km_rate', value: kmRate, updated_at: new Date().toISOString() };
  if (row) writeRow_(def, row._row, record);
  else appendRows_(def, [record]);
  return { km_rate: kmRate, updated_at: record.updated_at };
}

/** One day + the latest earlier day (used to prefill start readings). */
function getDay_(date) {
  checkDate_(date, 'date');
  const entries = readEntries_();
  const readings = readingsByEntry_();

  const entry = find_(entries, function (e) { return e.entry_date === date; });
  let prev = null;
  entries.forEach(function (e) {
    if (e.entry_date < date && (!prev || e.entry_date > prev.entry_date)) prev = e;
  });

  let previous = null;
  if (prev) {
    const prs = readings[prev.id] || [];
    previous = {
      entry_date: prev.entry_date,
      km_end: prev.km_end,
      e_end: prs.length ? prs[prs.length - 1].e_end : null,
    };
  }
  return { entry: entry ? withReadings_(entry, readings) : null, previous: previous };
}

function saveDay_(p) {
  // ---- validate
  const date = checkDate_(p.entry_date, 'entry_date');
  const kmStart = reqNum_(p.km_start, 'KM start');
  const kmEnd = reqNum_(p.km_end, 'KM end');
  const earning = reqNum_(p.total_earning, 'Total earning');
  if (kmEnd < kmStart) throw apiError_('VALIDATION', 'KM end must be greater than or equal to KM start.');
  if (earning < 0) throw apiError_('VALIDATION', 'Total earning cannot be negative.');

  const list = Array.isArray(p.readings) ? p.readings : [];
  if (list.length > MAX_READINGS_PER_DAY) throw apiError_('VALIDATION', 'Too many E-meter readings for one day.');
  const clean = list.map(function (r, i) {
    const n = i + 1;
    const s = reqNum_(r.e_start, 'E reading ' + n + ' start');
    const en = reqNum_(r.e_end, 'E reading ' + n + ' end');
    const rate = reqNum_(r.e_rate, 'E reading ' + n + ' rate');
    if (en < s) throw apiError_('VALIDATION', 'E reading ' + n + ': end must be greater than or equal to start.');
    if (rate < 0) throw apiError_('VALIDATION', 'E reading ' + n + ': rate cannot be negative.');
    return { e_start: s, e_end: en, e_rate: rate };
  });

  // ---- upsert the entry row
  const def = TABLES.entries;
  const entries = readEntries_();
  const existing = find_(entries, function (e) { return e.entry_date === date; });
  const now = new Date().toISOString();
  let record;

  if (existing) {
    // Keep the KM rate the day was first saved with, so history never changes.
    const kmRate = existing.km_rate === null ? getSettings_().km_rate : existing.km_rate;
    record = {
      id: existing.id, entry_date: date, km_start: kmStart, km_end: kmEnd, km_rate: kmRate,
      total_earning: earning, created_at: existing.created_at || now, updated_at: now,
    };
    writeRow_(def, existing._row, record);
  } else {
    record = {
      id: Utilities.getUuid(), entry_date: date, km_start: kmStart, km_end: kmEnd,
      km_rate: getSettings_().km_rate, total_earning: earning, created_at: now, updated_at: now,
    };
    appendRows_(def, [record]);
  }

  // ---- replace this day's E readings
  const rdef = TABLES.readings;
  const others = readTable_(rdef).filter(function (r) { return String(r.entry_id) !== record.id; });
  const mine = clean.map(function (r, i) {
    return { id: Utilities.getUuid(), entry_id: record.id, seq: i + 1, e_start: r.e_start, e_end: r.e_end, e_rate: r.e_rate };
  });
  rewriteTable_(rdef, others.concat(mine));

  return withReadings_(toEntry_(record), groupReadings_(mine));
}

function deleteDay_(date) {
  checkDate_(date, 'date');
  const entries = readEntries_();
  const existing = find_(entries, function (e) { return e.entry_date === date; });
  if (!existing) return { deleted: false };

  sheet_(TABLES.entries).deleteRow(existing._row);
  const rdef = TABLES.readings;
  rewriteTable_(rdef, readTable_(rdef).filter(function (r) { return String(r.entry_id) !== existing.id; }));
  return { deleted: true };
}

function getReport_(from, to) {
  checkDate_(from, 'from');
  checkDate_(to, 'to');
  if (from > to) throw apiError_('VALIDATION', '"From" date is after "To" date.');
  const readings = readingsByEntry_();
  const list = readEntries_()
    .filter(function (e) { return e.entry_date >= from && e.entry_date <= to; })
    .sort(function (a, b) { return a.entry_date < b.entry_date ? -1 : a.entry_date > b.entry_date ? 1 : 0; })
    .map(function (e) { return withReadings_(e, readings); });
  return { entries: list };
}

// ----------------------------------------------------------------
//  5. Data helpers
// ----------------------------------------------------------------
function readEntries_() {
  return readTable_(TABLES.entries).map(function (r) {
    const e = toEntry_(r);
    e._row = r._row;
    return e;
  });
}

function toEntry_(r) {
  return {
    id: String(r.id),
    entry_date: dateStr_(r.entry_date),
    km_start: num_(r.km_start),
    km_end: num_(r.km_end),
    km_rate: r.km_rate === '' || r.km_rate === null || r.km_rate === undefined ? null : num_(r.km_rate),
    total_earning: num_(r.total_earning),
    created_at: String(r.created_at || ''),
    updated_at: String(r.updated_at || ''),
  };
}

function readingsByEntry_() {
  return groupReadings_(readTable_(TABLES.readings));
}

function groupReadings_(rows) {
  const map = {};
  rows.forEach(function (r) {
    const id = String(r.entry_id);
    (map[id] = map[id] || []).push({ seq: num_(r.seq), e_start: num_(r.e_start), e_end: num_(r.e_end), e_rate: num_(r.e_rate) });
  });
  Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a.seq - b.seq; }); });
  return map;
}

function withReadings_(entry, readingsMap) {
  const out = {};
  Object.keys(entry).forEach(function (k) { if (k !== '_row') out[k] = entry[k]; });
  out.e_readings = readingsMap[entry.id] || [];
  return out;
}

// ----------------------------------------------------------------
//  6. Sheet helpers
// ----------------------------------------------------------------
function sheet_(def) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(def.name);
  if (!sh) sh = ss.insertSheet(def.name);
  ensureHeaders_(sh, def);
  return sh;
}

function ensureHeaders_(sh, def) {
  const n = def.headers.length;
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, n).setValues([def.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    return;
  }
  const width = Math.max(sh.getLastColumn(), 1);
  const current = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
  for (let i = 0; i < n; i++) {
    if (current[i] === def.headers[i]) continue;
    if (current[i] === '' || current[i] === undefined) {
      // Missing column at the end (older sheet) — add it.
      sh.getRange(1, i + 1).setValue(def.headers[i]).setFontWeight('bold');
      continue;
    }
    throw apiError_('SHEET', 'Tab "' + def.name + '" columns were changed. Expected: ' + def.headers.join(', '));
  }
}

function readTable_(def) {
  const sh = sheet_(def);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, def.headers.length).getValues();
  const out = [];
  values.forEach(function (row, i) {
    if (row[0] === '' || row[0] === null) return; // skip empty rows
    const o = { _row: i + 2 };
    def.headers.forEach(function (h, j) { o[h] = row[j]; });
    out.push(o);
  });
  return out;
}

function toRow_(def, obj) {
  return def.headers.map(function (h) {
    const v = obj[h];
    return v === undefined || v === null ? '' : v;
  });
}

function formatTextCols_(sh, def, startRow, count) {
  def.textCols.forEach(function (h) {
    const col = def.headers.indexOf(h) + 1;
    sh.getRange(startRow, col, count, 1).setNumberFormat('@');
  });
}

function ensureRows_(sh, needed) {
  const max = sh.getMaxRows();
  if (max < needed) sh.insertRowsAfter(max, needed - max);
}

function writeRow_(def, rowNum, obj) {
  const sh = sheet_(def);
  formatTextCols_(sh, def, rowNum, 1);
  sh.getRange(rowNum, 1, 1, def.headers.length).setValues([toRow_(def, obj)]);
}

function appendRows_(def, objs) {
  if (!objs.length) return;
  const sh = sheet_(def);
  const start = sh.getLastRow() + 1;
  ensureRows_(sh, start + objs.length - 1);
  formatTextCols_(sh, def, start, objs.length);
  sh.getRange(start, 1, objs.length, def.headers.length).setValues(objs.map(function (o) { return toRow_(def, o); }));
}

function rewriteTable_(def, objs) {
  const sh = sheet_(def);
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, def.headers.length).clearContent();
  if (!objs.length) return;
  ensureRows_(sh, objs.length + 1);
  formatTextCols_(sh, def, 2, objs.length);
  sh.getRange(2, 1, objs.length, def.headers.length).setValues(objs.map(function (o) { return toRow_(def, o); }));
}

// ----------------------------------------------------------------
//  7. Small utilities
// ----------------------------------------------------------------
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw apiError_('BUSY', 'The sheet is busy. Please try again.');
  try {
    const result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function apiError_(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

function find_(list, pred) {
  for (let i = 0; i < list.length; i++) if (pred(list[i])) return list[i];
  return null;
}

function num_(v) {
  if (v === '' || v === null || v === undefined) return 0;
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

function reqNum_(v, label) {
  if (v === '' || v === null || v === undefined) throw apiError_('VALIDATION', label + ' is required.');
  const n = Number(v);
  if (!isFinite(n)) throw apiError_('VALIDATION', label + ' must be a number.');
  return n;
}

function checkDate_(v, label) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) throw apiError_('VALIDATION', label + ' must be a date (yyyy-mm-dd).');
  return v;
}

/** Sheets may turn "2026-12-05" into a Date — normalise back to yyyy-mm-dd. */
function dateStr_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return String(v).trim().slice(0, 10);
}

function sha256_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// ----------------------------------------------------------------
//  8. Run once from the editor: creates the tabs and asks for permissions
// ----------------------------------------------------------------
function setup() {
  Object.keys(TABLES).forEach(function (k) {
    const sh = sheet_(TABLES[k]);
    formatTextCols_(sh, TABLES[k], 2, Math.max(sh.getMaxRows() - 1, 1));
  });
  // Touch UrlFetch so its permission is granted now, not on the first request.
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', { muteHttpExceptions: true });

  const problems = [];
  if (CONFIG.GOOGLE_CLIENT_ID.indexOf('PASTE_') === 0) problems.push('GOOGLE_CLIENT_ID is not set');
  if (CONFIG.ALLOWED_EMAILS.indexOf('your.name@gmail.com') !== -1) problems.push('ALLOWED_EMAILS still has the example address');
  console.log(problems.length
    ? 'Tabs ready. Still to do: ' + problems.join('; ')
    : 'Setup complete. Tabs ready and CONFIG looks good. Now: Deploy -> New deployment -> Web app.');
}
