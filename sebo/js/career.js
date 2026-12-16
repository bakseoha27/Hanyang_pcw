/* =========================================================
   경력증명서 · 재직증명서 · 건강보험자격득실확인서 → 근무기간(년·월) 자동 계산
   (2026-12-08 · 서하 님 요청 “경력증명서 첨부하면 자동으로 년 월 계산해서 반도체경력으로”)

   · PDF.js 로컬 번들(vendor/pdfjs)로 PDF 글자를 줄 단위로 읽는다.
   · 근무경력(경력증명서) · 자격득실확인 내역(자격득실확인서) 표 안의 기간만 본다.
     (교육·훈련, 자격증, 고용보험 일용근로내역은 계산에서 뺀다)
   · 기간이 겹치면 한 번만 세도록(interval merge) 월 단위로 합친다.
   · 글자를 읽지 못한 스캔본이면 ok:false 로 돌려주고, 화면은 직접 입력을 그대로 둔다.

   window.CareerCalc = { ready, analyze(file, opts), parse(lines, opts) }
   analyze 결과:
     { ok, kind, months, years, rest, label, entries, merged, scoped, chars }
   ========================================================= */
(function () {
  'use strict';

  var BASE = '';
  var tag = document.querySelector('script[src*="js/career.js"]');
  if (tag && tag.src) { BASE = tag.src.replace(/js\/career\.js.*$/, ''); }
  var CMAP = BASE + 'vendor/pdfjs/cmaps/';
  var WORKER = BASE + 'vendor/pdfjs/pdf.worker.min.js';

  if (window.pdfjsLib) {
    try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER; } catch (e) { /* 무시 */ }
  }

  var MAX_PAGES = 6;

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/\u00a0/g, ' ')
      .replace(/[\u200b-\u200d\ufeff]/g, '');
  }

  /* ---------------- PDF → 줄 단위 글자 ---------------- */
  function readArrayBuffer(file) {
    if (file.arrayBuffer) { return file.arrayBuffer(); }
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('파일을 읽지 못했어요.')); };
      fr.readAsArrayBuffer(file);
    });
  }

  /* 같은 높이(transform[5])의 글자를 한 줄로 묶고, 왼쪽부터 이어 붙인다 */
  function groupRows(items) {
    var rows = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var s = norm(it && it.str);
      if (!s || !s.replace(/\s+/g, '')) { continue; }
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var x = tr[4], y = tr[5];
      var row = null;
      for (var r = rows.length - 1; r >= 0 && r >= rows.length - 24; r--) {
        if (Math.abs(rows[r].y - y) <= 3.2) { row = rows[r]; break; }
      }
      if (!row) { row = { y: y, cells: [] }; rows.push(row); }
      row.cells.push({ x: x, s: s });
    }
    rows.sort(function (a, b) { return b.y - a.y; });
    return rows.map(function (row) {
      row.cells.sort(function (a, b) { return a.x - b.x; });
      var out = '';
      var prev = null;
      for (var k = 0; k < row.cells.length; k++) {
        var c = row.cells[k];
        if (prev && c.x - prev.x > 1.5) { out += ' '; }
        out += c.s;
        prev = c;
      }
      return out.replace(/\s+/g, ' ').trim();
    }).filter(function (s) { return !!s; });
  }

  async function readLines(file, maxPages) {
    if (!window.pdfjsLib) { throw new Error('PDF 라이브러리를 불러오지 못했어요.'); }
    var buf = await readArrayBuffer(file);
    var doc = await window.pdfjsLib.getDocument({
      data: new Uint8Array(buf),
      cMapUrl: CMAP,
      cMapPacked: true,
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true
    }).promise;
    var pages = Math.min(doc.numPages || 1, maxPages || MAX_PAGES);
    var lines = [];
    for (var p = 1; p <= pages; p++) {
      var page = await doc.getPage(p);
      var tc = await page.getTextContent();
      lines = lines.concat(groupRows(tc.items || []));
      try { page.cleanup(); } catch (e) { /* 무시 */ }
    }
    try { doc.destroy(); } catch (e) { /* 무시 */ }
    return lines;
  }

  /* ---------------- 날짜 ---------------- */
  var D = '(?:19|20)\\d{2}\\s*[.\\-/년]\\s*\\d{1,2}(?:\\s*[.\\-/월]\\s*\\d{1,2}\\s*일?)?';
  var RANGE_RE = new RegExp('(' + D + ')\\s*(?:[~〜∼–—]|\\s-\\s|부터)\\s*(' + D + ')', 'g');
  var OPEN_RE = new RegExp('(' + D + ')\\s*(?:[~〜∼–—])\\s*(?:재\\s*직\\s*중|현\\s*재|현재까지|계\\s*속)', 'g');
  var ANY_DATE_RE = new RegExp(D, 'g');

  var START_LABEL = /(?:입\s*사\s*일?|취\s*득\s*일?|자\s*격\s*취\s*득|채\s*용\s*일|근\s*무\s*시\s*작|시\s*작\s*일|재\s*직\s*시\s*작|근\s*로\s*시\s*작|발\s*령\s*일|계\s*약\s*시\s*작)/;
  var END_LABEL = /(?:퇴\s*사\s*일?|퇴\s*직\s*일?|상\s*실\s*일?|자\s*격\s*상\s*실|종\s*료\s*일|해\s*지\s*일|만\s*료\s*일|근\s*무\s*종\s*료|계\s*약\s*종\s*료)/;
  var ONGOING = /(?:재\s*직\s*중|현\s*재\s*재\s*직|계\s*속\s*근\s*무|현\s*재\s*까지|재\s*직\s*중\s*임)/;

  function parseDate(s) {
    var m = /((?:19|20)\d{2})\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?/.exec(String(s || ''));
    if (!m) { return null; }
    var y = Number(m[1]), mo = Number(m[2]), d = m[3] ? Number(m[3]) : 0;
    if (!(y >= 1950 && y <= 2099) || !(mo >= 1 && mo <= 12) || (m[3] && !(d >= 1 && d <= 31))) { return null; }
    return { y: y, m: mo, d: d, ym: y * 12 + (mo - 1) };
  }

  function cmpYM(a, b) { return a.ym - b.ym; }

  /* ---------------- 표 구역 자르기 ----------------
     근무경력 · 자격득실확인 내역 표만 본다.
     교육·훈련 / 기술·기능 자격증 / 특이사항 / 고용보험 일용근로내역 이 나오면 거기서 멈춘다. */
  var SEC_START = /(?:근\s*무\s*경\s*력|직\s*종\s*별\s*근\s*무|근\s*무\s*이\s*력|자\s*격\s*득\s*실\s*확\s*인\s*내\s*역|자격득실확인내역|재\s*직\s*기\s*간|경\s*력\s*사\s*항|재\s*직\s*사\s*항|근\s*무\s*기\s*간)/;
  var SEC_END = /(?:교\s*육\s*[ㆍ·]?\s*훈\s*련|기\s*술\s*[ㆍ·]?\s*기\s*능|자\s*격\s*증\s*사\s*항|특\s*이\s*사\s*항|일\s*용\s*근\s*로\s*내\s*역|사\s*용\s*용\s*도|사\s*실\s*과\s*다름이\s*없음)/;

  function sectionLines(lines) {
    var start = -1;
    for (var i = 0; i < lines.length; i++) {
      if (SEC_START.test(lines[i])) { start = i; break; }
    }
    if (start < 0) { return { lines: lines, scoped: false }; }
    var out = [];
    for (var j = start + 1; j < lines.length; j++) {
      if (SEC_END.test(lines[j])) { break; }
      out.push(lines[j]);
    }
    if (out.length < 1) { return { lines: lines, scoped: false }; }
    /* 기간이 줄 끝과 다음 줄로 끊긴 경우("2024-11 ~" / "2025-06") 이어 붙인다 */
    var joined = [];
    for (var k = 0; k < out.length; k++) {
      if (/[~〜∼–—]\s*$/.test(out[k]) && k + 1 < out.length) {
        joined.push(out[k] + ' ' + out[k + 1]);
        k++;
      } else { joined.push(out[k]); }
    }
    return { lines: joined, scoped: true };
  }

  /* 한 줄에서 기간(범위) 또는 날짜 뽑기 */
  function scanLine(line, acc) {
    var rest = line;
    var m;
    var found = 0;

    // ① 2024-11 ~ 2025-06  (또는 2024.11.01 ~ 2025.06.30)
    RANGE_RE.lastIndex = 0;
    while ((m = RANGE_RE.exec(line))) {
      var a = parseDate(m[1]), b = parseDate(m[2]);
      if (a && b && b.ym >= a.ym) { acc.entries.push({ s: a, e: b }); found++; }
      rest = rest.replace(m[0], ' ');
    }
    // ② 2025-11 ~ 재직중 / 현재
    OPEN_RE.lastIndex = 0;
    while ((m = OPEN_RE.exec(line))) {
      var o = parseDate(m[1]);
      if (o) { acc.opens.push(o); found++; }
      rest = rest.replace(m[0], ' ');
    }

    // ③ 남은 날짜 — 라벨이 붙었거나, 한 줄에 두 개(표의 취득일·상실일)면 기간으로 본다
    ANY_DATE_RE.lastIndex = 0;
    var dates = [];
    while ((m = ANY_DATE_RE.exec(rest))) {
      var d = parseDate(m[0]);
      if (d) { dates.push({ d: d, at: m.index }); }
    }
    var hasStart = START_LABEL.test(line);
    var hasEnd = END_LABEL.test(line);
    if (dates.length >= 2 && !hasStart && !hasEnd) {
      // 표 한 줄에 취득일 · 상실일이 나란히 있는 경우
      var first = dates[0].d, last = dates[dates.length - 1].d;
      if (last.ym >= first.ym) { acc.entries.push({ s: first, e: last }); }
      return true;
    }
    if (hasEnd && dates.length) { acc.ends.push(dates[0].d); return true; }
    if (hasStart && dates.length) { acc.starts.push(dates[dates.length - 1].d); return true; }
    /* 라벨이 없고 날짜 하나뿐인 표 줄 — 자격득실확인서의 '취득일만 있는 줄(계속 가입)' 로 본다.
       재직 중 표시가 없으면 아래에서 오늘까지로 늘리지 않는다. */
    if (dates.length === 1) { acc.starts.push(dates[0].d); return true; }
    return found > 0 || dates.length > 0;
  }

  /* 겹치거나 이어지는 기간을 하나로 합친다 (중복 합산 방지) */
  function mergeMonths(entries) {
    var list = entries.slice().sort(function (a, b) { return a.s.ym - b.s.ym; });
    var merged = [];
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      var last = merged[merged.length - 1];
      if (last && cur.s.ym <= last.e.ym + 1) {
        if (cur.e.ym > last.e.ym) { last.e = cur.e; last.last = cur; }
        continue;
      }
      merged.push({ s: cur.s, e: cur.e });
    }
    return merged;
  }

  function monthsOf(a, b) { return b.ym - a.ym + 1; }   /* 시작달·끝달 모두 포함 */

  function label(months) {
    if (!(months > 0)) { return ''; }
    var y = Math.floor(months / 12), m = months % 12;
    if (y && m) { return y + '년 ' + m + '개월'; }
    if (y) { return y + '년'; }
    return m + '개월';
  }

  function ym2str(p) {
    return p.y + '.' + (p.m < 10 ? '0' : '') + p.m;
  }

  /* ---------------- 본 계산 ---------------- */
  function parse(lines, opts) {
    opts = opts || {};
    var kind = String(opts.kind || '');
    var today = opts.today || new Date();
    var todayYM = { y: today.getFullYear(), m: today.getMonth() + 1 };
    todayYM.ym = todayYM.y * 12 + todayYM.m - 1;

    var all = (lines || []).map(norm).filter(function (s) { return !!s; });
    var text = all.join(' ');
    var chars = text.replace(/\s+/g, '').length;
    var sec = sectionLines(all);

    var acc = { entries: [], starts: [], ends: [], opens: [] };
    for (var i = 0; i < sec.lines.length; i++) {
      var line = sec.lines[i];
      /* 지역세대주 · 지역가입자 줄은 근로 경력이 아니므로 건너뛴다 */
      if (/지\s*역\s*세\s*대\s*주|지\s*역\s*가\s*입\s*자/.test(line)) { continue; }
      scanLine(line, acc);
    }

    var entries = acc.entries.slice();
    /* 시작·종료 라벨 짝 — 종료일마다 그 앞의 가장 가까운 시작일과 묶는다 */
    var starts = acc.starts.slice().sort(cmpYM);
    var ends = acc.ends.slice().sort(cmpYM);
    var used = [];
    ends.forEach(function (e) {
      var pick = -1;
      for (var k = starts.length - 1; k >= 0; k--) {
        if (!used[k] && starts[k].ym <= e.ym) { pick = k; break; }
      }
      if (pick >= 0) { used[pick] = true; entries.push({ s: starts[pick], e: e }); }
    });
    /* 아직 상실일이 없는 시작(재직 중) — 재직증명서 · 자격득실확인서에서만 오늘까지로 본다 */
    var ongoing = ONGOING.test(text) || /자\s*격\s*상\s*실|자\s*격\s*득\s*실/.test(text) || kind === 'jaetjik' || kind === 'jagyeok';
    for (var s2 = 0; s2 < starts.length; s2++) {
      if (used[s2]) { continue; }
      if (ongoing && starts[s2].ym <= todayYM.ym) { entries.push({ s: starts[s2], e: todayYM }); }
    }
    acc.opens.forEach(function (o) {
      if (o.ym <= todayYM.ym) { entries.push({ s: o, e: todayYM }); }
    });

    entries = entries.filter(function (e) { return monthsOf(e.s, e.e) > 0; });
    var merged = mergeMonths(entries);
    var months = 0;
    merged.forEach(function (m) { months += monthsOf(m.s, m.e); });

    return {
      ok: months > 0,
      kind: kind,
      scoped: sec.scoped,
      chars: chars,
      count: entries.length,
      months: months,
      years: Math.floor(months / 12),
      rest: months % 12,
      label: label(months),
      merged: merged.map(function (m) {
        return { from: ym2str(m.s), to: ym2str(m.e), months: monthsOf(m.s, m.e) };
      })
    };
  }

  async function analyze(file, opts) {
    opts = opts || {};
    var lines = await readLines(file, opts.maxPages);
    var res = parse(lines, opts);
    if (!res.ok) { res.reason = lines.length ? 'no-period' : 'no-text'; }
    return res;
  }

  window.CareerCalc = {
    ready: !!window.pdfjsLib,
    analyze: analyze,
    parse: parse,
    readLines: readLines,
    label: label
  };
})();
