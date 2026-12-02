/**
 * OPPO Award 2026 – máy chủ nhận phiếu bình chọn (Google Apps Script).
 * Gắn vào Google Sheet có 4 tab: "Cử tri", "Đề cử", "Phiếu", "Cài đặt".
 * Triển khai: Deploy > New deployment > Web app; Execute as: Me; Who has access: Anyone.
 *
 * Tab "Cử tri": A MSNV | B Họ tên | C Team | D Mật khẩu (mã hóa, để trống = mật khẩu mặc định) | E Đã bầu lúc
 * Tab "Đề cử":  A Hạng mục | B Đề cử | C Team
 * Tab "Phiếu":  A Thời gian | B MSNV | C Họ tên | D Team | E..H phiếu 4 hạng mục
 */
var SHEET_VOTERS = 'Cử tri';
var SHEET_NOMS = 'Đề cử';
var SHEET_VOTES = 'Phiếu';
var SHEET_CFG = 'Cài đặt';
var CATS = ['Best Seller', 'Chiến binh Reno', 'Ngôi sao tăng trưởng', 'Tân binh xuất sắc'];
var MAX_FAIL = 5;            // sai mật khẩu 5 lần
var LOCK_SECONDS = 15 * 60;  // thì khóa 15 phút
var SESSION_SECONDS = 2 * 60 * 60;

/* ---------------- HTTP ---------------- */
function doGet() {
  return json_({ ok: true, service: 'OPPO Award voting' });
}

function doPost(e) {
  var p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  try {
    if (p.action === 'login') return json_(login_(p.msnv, p.password));
    if (p.action === 'changePassword') return json_(changePassword_(p.token, p.newPassword));
    if (p.action === 'vote') return json_(vote_(p.token, p.picks));
    return json_({ ok: false, error: 'Yêu cầu không hợp lệ.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Lỗi hệ thống, vui lòng thử lại sau.' });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- Tiện ích ---------------- */
function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Thiếu tab ' + name);
  return sh;
}
function str_(s) { return String(s == null ? '' : s).trim(); }
function normId_(s) { return str_(s).toUpperCase().replace(/\s+/g, ''); }
/** So khớp team không phân biệt hoa/thường, khoảng trắng, chữ "Team" ở đầu. */
function teamKey_(s) { return str_(s).toLowerCase().replace(/^team\s+/, '').replace(/\s+/g, ' '); }

function cfg_() {
  var rows = sheet_(SHEET_CFG).getDataRange().getValues();
  var c = {};
  rows.forEach(function (r) { c[key_(r[0])] = r[1]; });
  return {
    open: key_(c['trạng thái']) === 'mở',
    start: toDate_(c['mở lúc']),
    end: toDate_(c['đóng lúc']),
    defaultPw: str_(c['mật khẩu mặc định']) || '123456',
    forceChange: key_(c['bắt đổi mật khẩu lần đầu']) !== 'không'
  };
}

/** Chuẩn hóa chữ tiếng Việt (gõ Unicode dựng sẵn hay tổ hợp đều khớp), bỏ hoa/thường, khoảng trắng thừa. */
function key_(s) { return str_(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' '); }

/** Nhận ô ngày giờ, hoặc chữ dạng "03/12/2026 00:00" (hiểu theo giờ Việt Nam). */
function toDate_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? null : v;
  var m = str_(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], (+m[4] || 0) - 7, +m[5] || 0));
}

function closedReason_(c) {
  if (!c.open) return 'Cổng bình chọn đang đóng.';
  if (c.start && new Date() < c.start) return 'Cổng bình chọn sẽ mở lúc ' + fmtTime_(c.start) + '.';
  if (c.end && new Date() > c.end) return 'Cổng bình chọn đã hết hạn.';
  return null;
}

function salt_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('PW_SALT');
  if (!s) { s = Utilities.getUuid(); props.setProperty('PW_SALT', s); }
  return s;
}
function hash_(msnv, pw) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt_() + '|' + msnv + '|' + pw, Utilities.Charset.UTF_8);
  return 'h$' + bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function findVoter_(msnv) {
  var id = normId_(msnv);
  if (!id) return null;
  var rows = sheet_(SHEET_VOTERS).getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (normId_(rows[i][0]) === id) {
      return { row: i + 1, msnv: id, name: str_(rows[i][1]), team: str_(rows[i][2]), pw: str_(rows[i][3]), votedAt: rows[i][4] };
    }
  }
  return null;
}

/** Đề cử mà người thuộc `team` được bầu: loại toàn bộ đề cử của team mình. */
function ballotFor_(team) {
  var key = teamKey_(team);
  var rows = sheet_(SHEET_NOMS).getDataRange().getValues().slice(1);
  return CATS.map(function (cat) {
    return {
      name: cat,
      nominees: rows
        .filter(function (r) { return str_(r[0]) === cat && str_(r[1]) && teamKey_(r[2]) !== key; })
        .map(function (r) { return { name: str_(r[1]), team: str_(r[2]) }; })
    };
  });
}

function fmtTime_(d) {
  return Object.prototype.toString.call(d) === '[object Date]'
    ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'HH:mm dd/MM/yyyy') : str_(d);
}

/* ---------------- Phiên đăng nhập ---------------- */
function newSession_(msnv, mustChange) {
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('s_' + token, JSON.stringify({ msnv: msnv, mustChange: !!mustChange }), SESSION_SECONDS);
  return token;
}
function getSession_(token) {
  var raw = token && CacheService.getScriptCache().get('s_' + token);
  return raw ? JSON.parse(raw) : null;
}
function setSession_(token, data) {
  CacheService.getScriptCache().put('s_' + token, JSON.stringify(data), SESSION_SECONDS);
}

function ballotResponse_(v, token) {
  return { ok: true, token: token, name: v.name, team: v.team, categories: ballotFor_(v.team) };
}

/* ---------------- Hành động ---------------- */
function login_(msnv, password) {
  var c = cfg_();
  var closed = closedReason_(c);
  if (closed) return { ok: false, error: closed };

  var id = normId_(msnv);
  var cache = CacheService.getScriptCache();
  var failKey = 'f_' + id;
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= MAX_FAIL) return { ok: false, error: 'Bạn nhập sai quá ' + MAX_FAIL + ' lần. Vui lòng thử lại sau 15 phút.' };

  var v = findVoter_(id);
  var pw = str_(password);
  var usingDefault = v && !v.pw;
  var good = v && (usingDefault ? pw === c.defaultPw : hash_(v.msnv, pw) === v.pw);
  if (!good) {
    if (id) cache.put(failKey, String(fails + 1), LOCK_SECONDS);
    return { ok: false, error: 'MSNV hoặc mật khẩu không đúng.' };
  }
  cache.remove(failKey);
  if (!v.team) return { ok: false, error: 'MSNV chưa được gán team. Vui lòng liên hệ BTC.' };
  if (v.votedAt) return { ok: false, error: 'Bạn đã bình chọn lúc ' + fmtTime_(v.votedAt) + '. Mỗi người chỉ bầu 1 lần.' };

  var mustChange = usingDefault && c.forceChange;
  var token = newSession_(v.msnv, mustChange);
  if (mustChange) return { ok: true, token: token, mustChange: true, name: v.name, team: v.team };
  return ballotResponse_(v, token);
}

function changePassword_(token, newPassword) {
  var s = getSession_(token);
  if (!s) return { ok: false, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', relogin: true };
  var c = cfg_();
  var pw = str_(newPassword);
  if (pw.length < 6) return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
  if (pw === c.defaultPw) return { ok: false, error: 'Mật khẩu mới phải khác mật khẩu mặc định.' };
  var v = findVoter_(s.msnv);
  if (!v) return { ok: false, error: 'Không tìm thấy MSNV.', relogin: true };
  sheet_(SHEET_VOTERS).getRange(v.row, 4).setValue(hash_(v.msnv, pw));
  s.mustChange = false;
  setSession_(token, s);
  return ballotResponse_(v, token);
}

/** Kiểm tra lá phiếu: mỗi hạng mục đúng 1 người, thuộc team khác. Trả về mảng 4 tên. */
function validate_(team, picks) {
  return ballotFor_(team).map(function (cat) {
    var p = picks && picks[cat.name];
    if (Array.isArray(p)) { if (p.length !== 1) p = null; else p = p[0]; }
    p = str_(p);
    if (!p) throw new Error('Bạn chưa bầu hạng mục "' + cat.name + '".');
    var ok = cat.nominees.some(function (n) { return n.name === p; });
    if (!ok) throw new Error('Lựa chọn ở hạng mục "' + cat.name + '" không hợp lệ (không được bầu cho team mình).');
    return p;
  });
}

function vote_(token, picks) {
  var s = getSession_(token);
  if (!s) return { ok: false, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', relogin: true };
  if (s.mustChange) return { ok: false, error: 'Bạn cần đổi mật khẩu trước khi bầu.' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'Hệ thống đang bận, vui lòng bấm gửi lại.' };
  try {
    var closed = closedReason_(cfg_());
    if (closed) return { ok: false, error: closed };
    var v = findVoter_(s.msnv);
    if (!v) return { ok: false, error: 'Không tìm thấy MSNV.' };
    if (v.votedAt) return { ok: false, error: 'Bạn đã bình chọn rồi. Mỗi người chỉ bầu 1 lần.' };
    var flat;
    try { flat = validate_(v.team, picks); } catch (err) { return { ok: false, error: err.message }; }
    var now = new Date();
    sheet_(SHEET_VOTES).appendRow([now, v.msnv, v.name, v.team].concat(flat));
    sheet_(SHEET_VOTERS).getRange(v.row, 5).setValue(now);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('s_' + token);
    return { ok: true, name: v.name };
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- Công cụ cho BTC (menu trong Google Sheet) ---------------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('OPPO Award')
    .addItem('Kiểm tra dữ liệu', 'kiemTraDuLieu')
    .addToUi();
}

/** Báo lỗi dữ liệu: MSNV trùng/trống, team không khớp với team của đề cử. */
function kiemTraDuLieu() {
  var nomTeams = {};
  sheet_(SHEET_NOMS).getDataRange().getValues().slice(1).forEach(function (r) { if (str_(r[2])) nomTeams[teamKey_(r[2])] = str_(r[2]); });
  var rows = sheet_(SHEET_VOTERS).getDataRange().getValues();
  var seen = {}, issues = [], perTeam = {};
  for (var i = 1; i < rows.length; i++) {
    var id = normId_(rows[i][0]), team = str_(rows[i][2]), line = 'Dòng ' + (i + 1);
    if (!id && !team && !str_(rows[i][1])) continue;
    if (!id) issues.push(line + ': thiếu MSNV');
    else if (seen[id]) issues.push(line + ': MSNV ' + id + ' trùng với dòng ' + seen[id]);
    else seen[id] = i + 1;
    if (!team) issues.push(line + ': thiếu team');
    else if (!nomTeams[teamKey_(team)]) issues.push(line + ': team "' + team + '" không khớp team nào trong tab Đề cử');
    perTeam[team || '(trống)'] = (perTeam[team || '(trống)'] || 0) + 1;
  }
  var summary = Object.keys(perTeam).map(function (t) { return t + ': ' + perTeam[t] + ' PG'; }).join('\n');
  var msg = (issues.length ? 'CÓ ' + issues.length + ' LỖI:\n' + issues.slice(0, 30).join('\n') : 'Dữ liệu hợp lệ.') + '\n\nSố PG theo team:\n' + summary;
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* chạy ngoài giao diện */ }
  return { issues: issues, perTeam: perTeam };
}
