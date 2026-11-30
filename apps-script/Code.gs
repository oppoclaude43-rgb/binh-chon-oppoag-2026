/**
 * OPPO Award 2026 – máy chủ nhận phiếu bình chọn (Google Apps Script).
 * Gắn vào Google Sheet có 4 tab: "Cử tri", "Đề cử", "Phiếu", "Cài đặt".
 * Triển khai: Deploy > New deployment > Web app; Execute as: Me; Who has access: Anyone.
 */
var SHEET_VOTERS = 'Cử tri';
var SHEET_NOMS = 'Đề cử';
var SHEET_VOTES = 'Phiếu';
var SHEET_CFG = 'Cài đặt';
var CATS = ['Best Seller', 'Chiến binh Reno', 'Ngôi sao tăng trưởng', 'Tân binh xuất sắc'];
var PICKS = 1; // mỗi hạng mục bầu đúng 1 người

function doGet() {
  return json_({ ok: true, service: 'OPPO Award voting' });
}

function doPost(e) {
  var p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  try {
    if (p.action === 'login') return json_(login_(p.code));
    if (p.action === 'vote') return json_(vote_(p.code, p.picks));
    return json_({ ok: false, error: 'Yêu cầu không hợp lệ.' });
  } catch (err) {
    return json_({ ok: false, error: 'Lỗi hệ thống, vui lòng thử lại sau.' });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Thiếu tab ' + name);
  return sh;
}

function norm_(s) { return String(s == null ? '' : s).trim().toUpperCase(); }

/** Trả về null nếu đang mở, ngược lại là thông báo lý do đóng. */
function closedReason_() {
  var rows = sheet_(SHEET_CFG).getDataRange().getValues();
  var cfg = {};
  rows.forEach(function (r) { cfg[String(r[0]).trim()] = r[1]; });
  if (norm_(cfg['Trạng thái']) !== 'MỞ') return 'Cổng bình chọn đang đóng.';
  var end = cfg['Đóng lúc'];
  if (Object.prototype.toString.call(end) === '[object Date]' && new Date() > end) return 'Cổng bình chọn đã hết hạn.';
  return null;
}

function findVoter_(code) {
  var c = norm_(code);
  if (!/^[A-Z0-9]{4,12}$/.test(c)) return null;
  var sh = sheet_(SHEET_VOTERS);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (norm_(rows[i][0]) === c) {
      return { row: i + 1, code: c, name: String(rows[i][1]), team: String(rows[i][2]), votedAt: rows[i][3] };
    }
  }
  return null;
}

/** Danh sách đề cử mà người thuộc team `team` được bầu (loại đề cử của team mình). */
function ballotFor_(team) {
  var rows = sheet_(SHEET_NOMS).getDataRange().getValues().slice(1);
  return CATS.map(function (cat) {
    return {
      name: cat,
      nominees: rows
        .filter(function (r) { return String(r[0]).trim() === cat && String(r[2]).trim() !== team; })
        .map(function (r) { return { name: String(r[1]).trim(), team: String(r[2]).trim() }; })
    };
  });
}

function login_(code) {
  var closed = closedReason_();
  if (closed) return { ok: false, error: closed };
  var v = findVoter_(code);
  if (!v) return { ok: false, error: 'Mã bầu không đúng. Kiểm tra lại mã đã được phát.' };
  if (v.votedAt) return { ok: false, error: 'Mã này đã bình chọn rồi. Mỗi người chỉ bầu 1 lần.' };
  return { ok: true, name: v.name, team: v.team, categories: ballotFor_(v.team), picks: PICKS };
}

/** Kiểm tra lá phiếu. Trả về mảng 12 tên theo thứ tự hạng mục, hoặc ném lỗi. */
function validate_(team, picks) {
  var ballot = ballotFor_(team);
  var flat = [];
  ballot.forEach(function (cat) {
    var arr = picks && picks[cat.name];
    if (typeof arr === 'string') arr = [arr];
    if (!Array.isArray(arr) || arr.length !== PICKS) throw new Error('Hạng mục "' + cat.name + '" phải chọn đúng ' + PICKS + ' người.');
    var allowed = cat.nominees.map(function (n) { return n.name; });
    var seen = {};
    arr.forEach(function (n) {
      n = String(n).trim();
      if (allowed.indexOf(n) < 0) throw new Error('Lựa chọn không hợp lệ ở hạng mục "' + cat.name + '".');
      if (seen[n]) throw new Error('Hạng mục "' + cat.name + '" không được chọn trùng người.');
      seen[n] = true;
      flat.push(n);
    });
  });
  return flat;
}

function vote_(code, picks) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'Hệ thống đang bận, vui lòng bấm gửi lại.' };
  try {
    var closed = closedReason_();
    if (closed) return { ok: false, error: closed };
    var v = findVoter_(code);
    if (!v) return { ok: false, error: 'Mã bầu không đúng.' };
    if (v.votedAt) return { ok: false, error: 'Mã này đã bình chọn rồi. Mỗi người chỉ bầu 1 lần.' };
    var flat;
    try { flat = validate_(v.team, picks); } catch (err) { return { ok: false, error: err.message }; }
    var now = new Date();
    sheet_(SHEET_VOTES).appendRow([now, v.code, v.name, v.team].concat(flat));
    sheet_(SHEET_VOTERS).getRange(v.row, 4).setValue(now);
    SpreadsheetApp.flush();
    return { ok: true, name: v.name };
  } finally {
    lock.releaseLock();
  }
}
