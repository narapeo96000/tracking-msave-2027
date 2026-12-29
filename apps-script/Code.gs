/**
 * ระบบติดตามการติดตั้งคอมพิวเตอร์ พรินเตอร์ และสแกนเนอร์ - 6 จังหวัดภาคใต้
 * ผูกกับ Google Sheets (Extensions > Apps Script) แล้วรัน setup() หนึ่งครั้ง
 */
const SH = { sites: 'สำนักงาน', dev: 'อุปกรณ์', log: 'บันทึก' };
const HEAD = {
  sites: ['รหัส', 'จังหวัด', 'สำนักงาน', 'ที่อยู่', 'เบอร์โทร', 'จุดติดตั้ง', 'วันที่แผน', 'ทีม', 'ผู้รับมอบ', 'ตำแหน่ง', 'วันที่ส่งมอบ', 'ผู้ติดต่อ', 'เบอร์ผู้ติดต่อ', 'ผู้รับผิดชอบ'],
  dev: ['เลขครุภัณฑ์', 'ประเภท', 'รหัสสำนักงาน', 'สถานะ', 'S/N', 'เช็กลิสต์', 'หมายเหตุ', 'แก้ไขล่าสุด', 'ผู้แก้ไข'],
  log: ['เวลา', 'ผู้ทำรายการ', 'รายการ', 'รหัส', 'รายละเอียด']
};
const ST = { wait: 'รอส่ง', here: 'ถึงหน้างาน', done: 'ติดตั้งเสร็จ', issue: 'มีปัญหา' };
const TZ = 'Asia/Bangkok';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ระบบติดตั้ง')
    .addItem('ติดตั้งระบบครั้งแรก', 'setup')
    .addItem('ตั้งรหัสผ่านทีมช่าง', 'setTeams')
    .addItem('ดูรหัสเข้าใช้งาน', 'showPasscode')
    .addToUi();
}

/** สร้างชีตและข้อมูลตั้งต้น รันซ้ำได้ ไม่ทับชีตที่มีอยู่แล้ว */
function setup() {
  const ss = SpreadsheetApp.getActive();
  makeSheet_(ss, 'sites', SEED_SITES.map(function (r) { return r.concat(['', '', '', '', '', '']); }));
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
  const t = teams_();
  notify_(t.length ? 'รหัสผ่านทีมช่าง\n' + t.map(function (x) { return x.name + ' / ' + x.pass + ' / ' + (x.prov ? x.prov.join(', ') : 'ทุกจังหวัด'); }).join('\n')
    : 'รหัสเข้าใช้งาน: ' + (PropertiesService.getScriptProperties().getProperty('PASSCODE') || 'ยังไม่ได้ติดตั้งระบบ'));
}

/**
 * รหัสผ่านแยกตามทีม เก็บใน Script Properties เท่านั้น ห้ามใส่ในโค้ดหรือในชีต
 * เมื่อตั้งแล้ว รหัสที่สุ่มตอน setup() จะใช้ไม่ได้อีก
 */
function setTeams() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('ตั้งรหัสผ่านทีมช่าง', 'วางรายชื่อทั้งหมดในช่องเดียว รูปแบบ: ชื่อทีม / รหัสผ่าน  ชื่อทีม / รหัสผ่าน\nรายการใหม่จะแทนรายการเดิมทั้งหมด', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  try {
    const list = parseTeams_(r.getResponseText());
    const q = ui.prompt('ทีมที่เข้าได้ทุกจังหวัด', 'พิมพ์ชื่อทีมที่เข้าได้ทุกจังหวัด เช่น ทีม ก, ทีม ข\nทีมที่ไม่ได้พิมพ์จะเข้าได้เฉพาะจังหวัดที่อยู่ในชื่อทีม\n\nทีมที่อ่านได้: ' + list.map(function (x) { return x.name; }).join(', '), ui.ButtonSet.OK_CANCEL);
    if (q.getSelectedButton() !== ui.Button.OK) return;
    scopeTeams_(list, q.getResponseText(), provinces_());
    PropertiesService.getScriptProperties().setProperty('TEAMS', JSON.stringify(list));
    ui.alert('บันทึกแล้ว ' + list.length + ' ทีม\n' + list.map(function (x) { return x.name + ': ' + (x.prov ? x.prov.join(', ') : 'ทุกจังหวัด'); }).join('\n'));
  } catch (e) { ui.alert('ยังไม่ได้บันทึก: ' + e.message); }
}
/** ช่องกรอกมีบรรทัดเดียว การวางหลายบรรทัดจึงอาจต่อกัน เช่น 0812345678ทีมถัดไป */
function parseTeams_(text) {
  const t = String(text || '').replace(/(\d)(?=ทีม)/g, '$1 '), list = [], re = /([^\/=,\n]+?)\s*[\/=]\s*([^\s\/=,]+)/g;
  let m;
  while ((m = re.exec(t))) list.push({ name: clean_(m[1], 40), pass: norm_(m[2]) });
  if (!list.length) throw new Error('อ่านรายชื่อไม่ได้ ตรวจรูปแบบ ชื่อทีม / รหัสผ่าน');
  list.forEach(function (x, i) {
    if (!x.name) throw new Error('มีรายการที่ไม่มีชื่อทีม');
    if (x.pass.length < 8) throw new Error(x.name + ' รหัสผ่านต้องยาวอย่างน้อย 8 ตัว');
    list.slice(0, i).forEach(function (y) {
      if (y.name === x.name) throw new Error('ชื่อทีมซ้ำ: ' + x.name);
      if (y.pass === x.pass) throw new Error(y.name + ' กับ ' + x.name + ' ใช้รหัสซ้ำกัน ระบบจะแยกทีมไม่ได้');
    });
  });
  return list;
}
function provinces_() {
  return rows_('sites').map(function (r) { return r[1]; }).filter(function (p, i, a) { return p && a.indexOf(p) === i; });
}
/** prov = null คือทุกจังหวัด มิฉะนั้นเป็นรายชื่อจังหวัดที่เข้าได้ */
function scopeTeams_(list, allText, provs) {
  const words = String(allText || '').split(/[,\n]|\s+และ\s*/).map(function (s) { return clean_(s, 40); }).filter(String);
  words.forEach(function (w) {
    if (!list.some(function (x) { return x.name === w; })) throw new Error('ไม่พบทีมชื่อ "' + w + '" ในรายการ');
  });
  list.forEach(function (x) {
    if (words.indexOf(x.name) >= 0) { x.prov = null; return; }
    x.prov = provs.filter(function (p) { return x.name.indexOf(p) >= 0; });
    if (!x.prov.length) throw new Error(x.name + ' ไม่มีชื่อจังหวัดในชื่อทีม ให้ใส่ในรายชื่อทีมที่เข้าได้ทุกจังหวัด');
  });
  return list;
}
function teams_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('TEAMS') || '[]'); }
/** เบอร์โทรพิมพ์มีขีดหรือเว้นวรรคได้ */
function norm_(s) {
  s = String(s || '').trim().toUpperCase();
  return /^[\d\s-]+$/.test(s) ? s.replace(/\D/g, '') : s;
}
/** คืน { name, prov } ของรหัสผ่าน (name ว่าง = รหัสกลางก่อนตั้งทีม) หรือ null ถ้าไม่ถูกต้อง */
function login_(pass) {
  const p = norm_(pass), t = teams_();
  if (!p) return null;
  if (t.length) {
    const hit = t.filter(function (x) { return x.pass === p; })[0];
    return hit ? { name: hit.name, prov: hit.prov || null } : null;
  }
  const code = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!code) throw new Error('ยังไม่ได้รัน setup()');
  return p === norm_(code) ? { name: '', prov: null } : null;
}
/** กันทีมที่จำกัดจังหวัดแก้ข้อมูลนอกพื้นที่ ตรวจที่หลังบ้านทุกคำสั่ง */
function assertScope_(team, action, d) {
  if (!team.prov) return;
  const siteId = action === 'saveDevice' ? find_('dev', d.id).v[2] : d.id;
  if (team.prov.indexOf(find_('sites', siteId).v[1]) < 0) throw new Error(team.name + ' ไม่มีสิทธิ์แก้ข้อมูลจังหวัดนี้');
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

/** จุดเรียกเดียวจากหน้าเว็บ ทุกคำสั่งต้องใช้รหัส ยกเว้น 'public' */
function api(pass, who, action, data) {
  try {
    if (action === 'public') return { ok: true, data: public_() };
    const team = login_(pass);
    if (team === null) {
      if (norm_(pass)) Utilities.sleep(1000); // หน่วงการเดารหัส
      return { ok: false, auth: true, error: 'รหัสผ่านไม่ถูกต้อง' };
    }
    if (action === 'load') { const d = load_(team.prov); d.team = team.name; d.scope = team.prov; return { ok: true, data: d }; }
    who = clean_(who, 60);
    if (!who) throw new Error('กรุณาระบุชื่อผู้ใช้');
    if (team.name) who += ' (' + team.name + ')';
    const fn = { saveDevice: saveDevice_, arrive: arrive_, savePlan: savePlan_, saveContact: saveContact_, deliver: deliver_, undeliver: undeliver_ }[action];
    if (!fn) throw new Error('ไม่รู้จักคำสั่ง');
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      assertScope_(team, action, data || {});
      const res = fn(data || {}, who);
      SpreadsheetApp.flush();
      CacheService.getScriptCache().remove('public');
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
  return { id: r[0], prov: r[1], name: r[2], addr: r[3], tel: r[4], place: r[5], date: r[6], team: r[7], rcv: r[8], pos: r[9], dlv: r[10], cname: r[11] || '', ctel: r[12] || '', owner: r[13] || '' };
}
function dev_(r) {
  return { id: r[0], type: r[1], site: r[2], status: r[3] || ST.wait, sn: r[4], checks: r[5], note: r[6], at: r[7], by: r[8] };
}
function load_(prov) {
  const sites = rows_('sites').filter(function (r) { return r[0] && (!prov || prov.indexOf(r[1]) >= 0); }).map(site_), ok = {};
  sites.forEach(function (s) { ok[s.id] = true; });
  return {
    sites: sites,
    devices: rows_('dev').filter(function (r) { return r[0] && ok[r[2]]; }).map(dev_),
    checklists: CHECKLISTS,
    today: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')
  };
}
/**
 * ข้อมูลหน้าแรกที่ไม่ต้องเข้าระบบ เลือกส่งเฉพาะช่องที่ระบุด้านล่าง
 * ห้ามเพิ่มชื่อบุคคล ผู้รับผิดชอบ เลขครุภัณฑ์ S/N หมายเหตุ ทีม หรือวันที่ตามแผน
 */
function public_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('public');
  if (hit) return JSON.parse(hit);
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), sum = {};
  rows_('dev').forEach(function (r) {
    if (!r[0]) return;
    const s = sum[r[2]] = sum[r[2]] || {}, n = s[r[1]] = s[r[1]] || [0, 0, 0, 0];
    n[0]++;
    if (r[3] === ST.done) n[1]++; else if (r[3] === ST.here) n[2]++; else if (r[3] === ST.issue) n[3]++;
  });
  const out = { sites: rows_('sites').filter(function (r) { return r[0]; }).map(function (r) {
    return { id: r[0], prov: r[1], name: r[2], addr: r[3], tel: phones_(r[4]), place: r[5],
      dlv: !!r[10], late: !r[10] && !!r[6] && r[6] < today, n: sum[r[0]] || {} };
  }) };
  cache.put('public', JSON.stringify(out), 60);
  return out;
}
/** ส่งออกเฉพาะตัวเลขเบอร์ เผื่อมีคนพิมพ์ชื่อต่อท้ายเบอร์ในชีต */
function phones_(t) {
  return (String(t).match(/[\d๐-๙][\d๐-๙\s\-–]*[\d๐-๙](?:\s*ต่อ\s*[\d๐-๙]+)?/g) || []).join(', ');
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
  ensureCols_();
  const f = find_('sites', d.id), v = f.v, show = function () { return [v[6], v[7], v[13]].filter(String).join(' '); };
  const old = show();
  v[6] = d.date; v[7] = clean_(d.team, 40);
  if (d.owner !== undefined) v[13] = clean_(d.owner, 60);
  write_('sites', f.row, v);
  log_(who, 'แก้แผน', d.id, old + ' -> ' + show());
  return { sites: [site_(v)] };
}

function saveContact_(d, who) {
  ensureCols_();
  const at = HEAD.sites.indexOf('ผู้ติดต่อ') + 1;
  const f = find_('sites', d.id), v = f.v;
  v[at - 1] = clean_(d.name, 100);
  v[at] = clean_(d.tel, 60);
  write_('sites', f.row, v);
  log_(who, 'แก้ผู้ติดต่อ', d.id, '');
  return { sites: [site_(v)] };
}
/** ชีตที่สร้างก่อนเพิ่มคอลัมน์ใหม่จะยังไม่มีหัวคอลัมน์ท้าย ๆ จึงเติมให้ครบตาม HEAD.sites */
function ensureCols_() {
  const sh = sheet_('sites'), h = HEAD.sites, have = sh.getDataRange().getValues()[0].map(text_);
  if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());
  for (let i = 0; i < h.length; i++) {
    if (have[i] === h[i]) continue;
    if (have[i]) throw new Error('คอลัมน์ที่ ' + (i + 1) + ' ของชีตสำนักงานควรเป็น "' + h[i] + '"');
    sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    sh.getRange(1, i + 1, 1, 1).setValues([[h[i]]]).setFontWeight('bold').setBackground('#DCE4F2');
  }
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
