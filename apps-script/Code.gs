/**
 * ระบบติดตามการติดตั้งคอมพิวเตอร์ พรินเตอร์ และสแกนเนอร์ - 6 จังหวัดภาคใต้
 * ผูกกับ Google Sheets (Extensions > Apps Script) แล้วรัน setup() หนึ่งครั้ง
 */
const SH = { sites: 'สำนักงาน', dev: 'อุปกรณ์', log: 'บันทึก' };
const HEAD = {
  sites: ['รหัส', 'จังหวัด', 'สำนักงาน', 'ที่อยู่', 'เบอร์โทร', 'จุดติดตั้ง', 'วันที่แผน', 'ทีม', 'ผู้รับมอบ', 'ตำแหน่ง', 'วันที่ส่งมอบ'],
  dev: ['เลขครุภัณฑ์', 'ประเภท', 'รหัสสำนักงาน', 'สถานะ', 'S/N', 'เช็กลิสต์', 'หมายเหตุ', 'แก้ไขล่าสุด', 'ผู้แก้ไข'],
  log: ['เวลา', 'ผู้ทำรายการ', 'รายการ', 'รหัส', 'รายละเอียด']
};
const ST = { wait: 'รอส่ง', here: 'ถึงหน้างาน', done: 'ติดตั้งเสร็จ', issue: 'มีปัญหา' };
const TZ = 'Asia/Bangkok';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ระบบติดตั้ง')
    .addItem('ติดตั้งระบบครั้งแรก', 'setup')
    .addItem('ดูรหัสเข้าใช้งาน', 'showPasscode')
    .addItem('เปลี่ยนรหัสเข้าใช้งาน', 'changePasscode')
    .addToUi();
}

/** สร้างชีตและข้อมูลตั้งต้น รันซ้ำได้ ไม่ทับชีตที่มีอยู่แล้ว */
function setup() {
  const ss = SpreadsheetApp.getActive();
  makeSheet_(ss, 'sites', SEED_SITES.map(function (r) { return r.concat(['', '', '']); }));
  makeSheet_(ss, 'dev', SEED_DEVICES.map(function (r) { return r.concat([ST.wait, '', '', '', '', '']); }));
  makeSheet_(ss, 'log', []);
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PASSCODE')) p.setProperty('PASSCODE', newPasscode_());
  notify_('พร้อมใช้งานแล้ว รหัสเข้าใช้งานของทีม: ' + p.getProperty('PASSCODE'));
}

function makeSheet_(ss, key, rows) {
  if (ss.getSheetByName(SH[key])) return;
  const h = HEAD[key], sh = ss.insertSheet(SH[key]);
  // เก็บเป็นข้อความทั้งหมด เพื่อไม่ให้เลข 0 นำหน้าและวันที่ถูกแปลง
  sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#DCE4F2');
  if (rows.length) sh.getRange(2, 1, rows.length, h.length).setValues(rows);
  sh.setFrozenRows(1);
}

function newPasscode_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
}
function showPasscode() {
  notify_('รหัสเข้าใช้งาน: ' + (PropertiesService.getScriptProperties().getProperty('PASSCODE') || 'ยังไม่ได้ติดตั้งระบบ'));
}
function changePasscode() {
  const c = newPasscode_();
  PropertiesService.getScriptProperties().setProperty('PASSCODE', c);
  notify_('รหัสใหม่: ' + c + ' (รหัสเดิมใช้ไม่ได้แล้ว)');
}
function notify_(m) {
  Logger.log(m);
  try { SpreadsheetApp.getUi().alert(m); } catch (e) { /* รันจากหน้า Apps Script จะดูได้ใน Execution log */ }
}

/** หน้าเว็บอยู่บน GitHub Pages ส่วนนี้เป็น API อย่างเดียว */
function doGet() { return json_({ ok: true, service: 'install-tracker' }); }
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'รูปแบบคำขอไม่ถูกต้อง' }); }
  return json_(api(b.pass, b.who, b.action, b.data));
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** จุดเรียกเดียวจากหน้าเว็บ ตรวจรหัสทุกครั้ง */
function api(pass, who, action, data) {
  try {
    const code = PropertiesService.getScriptProperties().getProperty('PASSCODE');
    if (!code) throw new Error('ยังไม่ได้รัน setup()');
    if (String(pass || '').trim().toUpperCase() !== code) return { ok: false, auth: true, error: 'รหัสเข้าใช้งานไม่ถูกต้อง' };
    if (action === 'load') return { ok: true, data: load_() };
    who = clean_(who, 60);
    if (!who) throw new Error('กรุณาระบุชื่อผู้ปฏิบัติงาน');
    const fn = { saveDevice: saveDevice_, arrive: arrive_, savePlan: savePlan_, deliver: deliver_, undeliver: undeliver_ }[action];
    if (!fn) throw new Error('ไม่รู้จักคำสั่ง');
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const res = fn(data || {}, who);
      SpreadsheetApp.flush();
      return { ok: true, data: res };
    } finally { lock.releaseLock(); }
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

function sheet_(key) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SH[key]);
  if (!sh) throw new Error('ไม่พบชีต ' + SH[key]);
  return sh;
}
function rows_(key) {
  const v = sheet_(key).getDataRange().getValues();
  v.shift();
  return v.map(function (r) { return r.map(text_); });
}
function text_(v) {
  return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v === null || v === undefined ? '' : v);
}
/** ตัดช่องว่างและอักขระนำหน้าที่ชีตจะตีความเป็นสูตร */
function clean_(v, max) {
  return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().replace(/^[=+@]+/, '').slice(0, max || 200);
}
function site_(r) {
  return { id: r[0], prov: r[1], name: r[2], addr: r[3], tel: r[4], place: r[5], date: r[6], team: r[7], rcv: r[8], pos: r[9], dlv: r[10] };
}
function dev_(r) {
  return { id: r[0], type: r[1], site: r[2], status: r[3] || ST.wait, sn: r[4], checks: r[5], note: r[6], at: r[7], by: r[8] };
}
function load_() {
  return {
    sites: rows_('sites').filter(function (r) { return r[0]; }).map(site_),
    devices: rows_('dev').filter(function (r) { return r[0]; }).map(dev_),
    checklists: CHECKLISTS,
    today: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')
  };
}
function find_(key, id) {
  const all = rows_(key);
  for (let i = 0; i < all.length; i++) if (all[i][0] === String(id)) return { row: i + 2, v: all[i], all: all };
  throw new Error('ไม่พบรหัส ' + id);
}
function write_(key, row, v) { sheet_(key).getRange(row, 1, 1, v.length).setValues([v]); }
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function log_(who, what, id, detail) {
  const sh = sheet_('log'), row = sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
  sh.getRange(row, 1, 1, 5).setNumberFormat('@').setValues([[now_(), who, what, String(id), detail || '']]);
}
function assertOpen_(siteId) {
  if (find_('sites', siteId).v[10]) throw new Error('สำนักงานนี้ส่งมอบแล้ว ต้องยกเลิกการส่งมอบก่อนแก้ไข');
}

function saveDevice_(d, who) {
  const f = find_('dev', d.id), v = f.v;
  assertOpen_(v[2]);
  const names = Object.keys(ST).map(function (k) { return ST[k]; });
  if (names.indexOf(d.status) < 0) throw new Error('สถานะไม่ถูกต้อง');
  const sn = clean_(d.sn, 60).toUpperCase(), note = clean_(d.note, 300);
  const need = CHECKLISTS[v[1]].length;
  const checks = String(d.checks || '').replace(/[^01]/g, '').slice(0, need);
  if (sn) f.all.forEach(function (r) {
    if (r[0] !== v[0] && r[4] === sn) throw new Error('S/N นี้ใช้กับ ' + r[0] + ' แล้ว');
  });
  if (d.status === ST.done) {
    if (!sn) throw new Error('ต้องกรอก S/N ก่อนบันทึกว่าติดตั้งเสร็จ');
    if (checks.length !== need || checks.indexOf('0') >= 0) throw new Error('เช็กลิสต์ยังไม่ครบทุกข้อ');
  }
  if (d.status === ST.issue && !note) throw new Error('กรุณาระบุปัญหาในหมายเหตุ');
  const nv = [v[0], v[1], v[2], d.status, sn, checks, note, now_(), who];
  write_('dev', f.row, nv);
  log_(who, 'อุปกรณ์: ' + d.status, v[0], [sn && 'S/N ' + sn, note].filter(String).join(' | '));
  return { devices: [dev_(nv)] };
}

/** เปลี่ยนเครื่องที่รอส่งของสำนักงานเป็นถึงหน้างานทั้งหมด */
function arrive_(d, who) {
  assertOpen_(d.id);
  const out = [];
  rows_('dev').forEach(function (v, i) {
    if (v[2] !== String(d.id) || (v[3] || ST.wait) !== ST.wait) return;
    v[3] = ST.here; v[7] = now_(); v[8] = who;
    write_('dev', i + 2, v);
    out.push(dev_(v));
  });
  if (out.length) log_(who, 'ของถึงหน้างาน', d.id, out.length + ' เครื่อง');
  return { devices: out };
}

function savePlan_(d, who) {
  const f = find_('sites', d.id), v = f.v;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
  const old = v[6] + ' ' + v[7];
  v[6] = d.date; v[7] = clean_(d.team, 40);
  write_('sites', f.row, v);
  log_(who, 'เลื่อนแผน', d.id, old + ' -> ' + v[6] + ' ' + v[7]);
  return { sites: [site_(v)] };
}

function deliver_(d, who) {
  const f = find_('sites', d.id), v = f.v;
  if (v[10]) throw new Error('สำนักงานนี้ส่งมอบแล้ว');
  const left = rows_('dev').filter(function (r) { return r[2] === v[0] && r[3] !== ST.done; }).length;
  if (left) throw new Error('ยังมี ' + left + ' เครื่องที่ติดตั้งไม่เสร็จ');
  const name = clean_(d.name, 100);
  if (!name) throw new Error('กรุณาระบุชื่อผู้รับมอบ');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
  v[8] = name; v[9] = clean_(d.pos, 100); v[10] = d.date;
  write_('sites', f.row, v);
  log_(who, 'ส่งมอบ', d.id, name + ' ' + v[9]);
  return { sites: [site_(v)] };
}

function undeliver_(d, who) {
  const f = find_('sites', d.id), v = f.v, old = v[8] + ' ' + v[10];
  v[8] = ''; v[9] = ''; v[10] = '';
  write_('sites', f.row, v);
  log_(who, 'ยกเลิกส่งมอบ', d.id, old);
  return { sites: [site_(v)] };
}
