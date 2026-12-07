/* =========================================================
   한양 pcw팀 · 상태 / Supabase 데이터 연결 / 공통 유틸
   ========================================================= */
var AUTH_KEY = 'pcw_auth_v2';          /* 로그인 세션 (사용자가 로그아웃을 누를 때만 지워짐) */
var CACHE_KEY = 'pcw_cache_v2';        /* 마지막으로 받아 둔 화면 (끊겼을 때 보여 주기) */
var BASE_WEEK = ['일', '월', '화', '수', '목', '금', '토'];
var JOB_LIST = ['배관공', '보통인부', '용접공', '품질관리자'];
var PRIVACY_VERSION = '2026-11-26-v1';   /* 개인정보 수집·이용 동의서 버전 (동의 기록에 같이 저장) */
var KST_MS = 9 * 3600 * 1000;

var state = {
  ready: false,
  auth: null,                 /* { personId } */
  role: 'worker',             /* worker | lifting | manager | admin  (지금 보고 있는 화면 역할) */
  teams: [],
  people: [],
  reports: [],
  polls: [],
  notices: [],
  schedules: [],
  liftSchedules: [],          /* 반입일정 + 지게차일정 (kind: delivery | forklift) */
  materialOrders: [],         /* 자재주문내역 */
  sharedTools: [],            /* 공도구리스트 */
  ppeSigs: [],                /* 보호구 서명지 (sign_date · worker_id · item_key 1건) */
  ppeItems: [],               /* 안전보호구·시설물 품목 (ppe_items · 없으면 기본 8종) */
  eduRoster: [],              /* 🎓 교육 인원 (신규자 서류관리 → onboarding_edu_roster · 이름·업체·교육일·홍채일·상태만) */
  docs: { risk: [], spec: [] },
  resources: [],              /* 자료실 — 도면 · 기타정보 · 안내 (site_resources · v40) */
  resCats: [],                /* 자료실 분류 (resource_categories · v41 · 없으면 기본 3종) */
  draft: null,
  memos: {},                  /* worker_memos · 내가 쓴 개인 메모 { targetId: {memo, at} } */
  ui: {},
  sync: { phase: 'loading', at: null, err: '' }
};

/* ---------- 기본 유틸 ---------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function esc(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function uuid() {
  try {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
  } catch (e) { /* 아래로 */ }
  var b = [];
  for (var i = 0; i < 16; i++) { b.push(Math.floor(Math.random() * 256)); }
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  var h = b.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
function uid(p) { return (p || 'id') + '_' + Math.random().toString(36).slice(2, 8); }
function won(n) { return Number(n || 0).toLocaleString('ko-KR'); }
function num(n) { var v = parseInt(String(n).replace(/[^0-9]/g, ''), 10); return isNaN(v) ? 0 : v; }
function safeJson(v, fallback) {
  if (v === null || v === undefined) { return fallback; }
  if (typeof v !== 'string') { return v; }
  try { return JSON.parse(v); } catch (e) { return fallback; }
}

/* ---------- 날짜 · 시각 (모두 한국시간 기준) ---------- */
function kstParts(ms) {
  var k = new Date((ms === undefined ? Date.now() : ms) + KST_MS);
  return {
    y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate(),
    h: k.getUTCHours(), mi: k.getUTCMinutes(), dow: k.getUTCDay()
  };
}
function keyOf(p) { return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }
function todayKey() { return keyOf(kstParts()); }
function todayKeyAdd(n) {
  var p = kstParts();
  var t = Date.UTC(p.y, p.m - 1, p.d) + n * 86400000;
  var k = new Date(t);
  return k.getUTCFullYear() + '-' + pad2(k.getUTCMonth() + 1) + '-' + pad2(k.getUTCDate());
}
function parseKey(k) {
  var p = String(k).split('-');
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
}
function addDays(k, n) {
  var d = parseKey(k);
  d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function nowHM() { var p = kstParts(); return pad2(p.h) + ':' + pad2(p.mi); }
function wd(k) { return BASE_WEEK[parseKey(k).getDay()]; }
/* 일요일 = 휴일 (v52 · 2026-12-07 서하 님 "일욜은 우리 출근안해 자동 전체 0공수해줭")
   일요일은 출근일이 아니므로 근태 기록이 없으면 전체 0공수(휴일)로 본다.
   관리자가 그 일요일에 특근 출퇴근(또는 지원·외부샵장)을 직접 넣었으면 그 기록을 그대로 계산한다. */
function isHol(k) { return parseKey(k || todayKey()).getDay() === 0; }
function attWorked(a) { return !!(a && a.in); }   /* 그 날 실제 출근 기록이 있는지 (일요일 특근 판단) */
function shortDate(k) { var p = String(k).split('-'); return parseInt(p[1], 10) + '.' + parseInt(p[2], 10); }
function longDate(k) {
  var p = String(k).split('-');
  return p[0] + '.' + pad2(parseInt(p[1], 10)) + '.' + pad2(parseInt(p[2], 10)) + ' (' + wd(k) + ')';
}
function monthLabel(mk) { var p = String(mk).split('-'); return p[0] + '년 ' + parseInt(p[1], 10) + '월'; }
function shiftMonth(mk, n) {
  var p = String(mk).split('-');
  var y = parseInt(p[0], 10), m = parseInt(p[1], 10) + n;
  while (m < 1) { m += 12; y -= 1; }
  while (m > 12) { m -= 12; y += 1; }
  return y + '-' + pad2(m);
}
function minFromHM(s) { var p = String(s).split(':'); return parseInt(p[0], 10) * 60 + parseInt(p[1], 10); }
function toIso(dateKey, hm) {
  if (!dateKey || !hm) { return null; }
  return dateKey + 'T' + String(hm).slice(0, 5) + ':00+09:00';
}
function kstHM(iso) {
  if (!iso) { return ''; }
  var t = Date.parse(iso);
  if (isNaN(t)) { return ''; }
  var p = kstParts(t);
  return pad2(p.h) + ':' + pad2(p.mi);
}
function kstDate(iso) {
  if (!iso) { return ''; }
  var t = Date.parse(iso);
  if (isNaN(t)) { return ''; }
  return keyOf(kstParts(t));
}
function daysUntil(k) {
  if (!k) { return null; }
  var a = parseKey(k).getTime(), b = parseKey(todayKey()).getTime();
  return Math.round((a - b) / 86400000);
}
function nextSaturday() {
  var p = kstParts();
  var add = (6 - p.dow + 7) % 7;
  if (add === 0) { add = 7; }
  return todayKeyAdd(add);
}
function fmtGs(v) {
  var n = Math.round((+v || 0) * 1000) / 1000;
  if (n % 1 === 0) { return String(n); }
  return n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
/* 공수 계산 · 공용 규칙 (2026-11-26 통일)
   - 출근: 분이 있으면 다음 정각으로 올림 (07:01 → 08:00)
   - 퇴근: 분이 있으면 그 시각의 정각으로 내림 (17:40 → 17:00)
   - 점심 11:00~13:00(2시간)은 근무시간에서 제외
   - 실근무 H: H <= 8 → H * 0.125 / H > 8 → 1.0 + (H - 8) * 0.25
     예) 07:00~17:00 = 8h → 1.0 · 07:01~17:00 = 7h → 0.875 · 13:00~19:00 = 6h → 0.75
         07:00~19:00 = 10h → 1.5 · 07:00~21:00 = 12h → 2.0 · 휴무/미출근 0        */
function calcGongsu(inHM, outHM) {
  if (!inHM || !outHM) { return 0; }
  var a = minFromHM(inHM), b = minFromHM(outHM);
  if (isNaN(a) || isNaN(b)) { return 0; }
  var s = (a % 60 === 0) ? a : Math.ceil(a / 60) * 60;      /* 출근 올림 */
  var e = (b % 60 === 0) ? b : Math.floor(b / 60) * 60;     /* 퇴근 정각(내림) */
  if (e <= s) { return 0; }
  var span = (e - s) / 60;
  var lunch = Math.max(0, Math.min(e, 13 * 60) - Math.max(s, 11 * 60)) / 60;   /* 11:00~13:00 겹침 제외 */
  var H = span - lunch;
  if (H <= 0) { return 0; }
  var g = (H <= 8) ? H * 0.125 : 1 + (H - 8) * 0.25;
  return Math.round(g * 1000) / 1000;
}
function gongsuOf(a) {
  if (!a || !a.in) { return 0; }
  if (a.type === 'edu') { return 0; }      /* 교육중은 현장 공수 0 (v33) */
  if (!a.out) { return 1; }        /* 출근만 찍힌 날은 기존과 같이 1공수 */
  return calcGongsu(a.in, a.out);
}
function gongsuOn(p, k) {
  if (leaveOn(p, k)) { return 0; }
  var a = (p.attendance || {})[k];
  if (isHol(k) && !attWorked(a)) { return 0; }   /* 일요일 기본 0공수 (특근 기록만 인정) */
  return gongsuOf(a);
}
function gongsuMonth(p, mk) {
  var t = 0;
  Object.keys(p.attendance || {}).forEach(function (k) {
    if (k.slice(0, 7) === mk) { t += gongsuOn(p, k); }
  });
  return Math.round(t * 1000) / 1000;
}
/* 관리자·팀장 전체 화면용 : 오늘 이후(미래) 날짜는 더하지 않는다
   (기술인이 개인 공수표에서 미리 넣어 둔 미래 공수는 본인 화면에만 보인다) */
function gongsuMonthUpTo(p, mk) {
  var tk = todayKey();
  var t = 0;
  Object.keys(p.attendance || {}).forEach(function (k) {
    if (k.slice(0, 7) === mk && k <= tk) { t += gongsuOn(p, k); }
  });
  return Math.round(t * 1000) / 1000;
}
function monthDayKeys(mk) {
  var sp = String(mk).split('-');
  var y = parseInt(sp[0], 10), m = parseInt(sp[1], 10);
  var last = new Date(y, m, 0).getDate();
  var tk = todayKey();
  var out = [];
  for (var d = 1; d <= last; d++) {
    var k = y + '-' + pad2(m) + '-' + pad2(d);
    if (k > tk) { break; }
    out.push(k);   /* 일요일도 한 줄로 남겨 '휴일 · 0공수'로 보여 준다 (v52) */
  }
  return out.reverse();
}
function edMark(flag) { return flag ? ' <span class="ed-mark">(수정됨)</span>' : ''; }
function birthText(b) {
  if (!b) { return ''; }
  var p = String(b).split('-');
  if (p.length < 3) { return b; }
  return p[0].slice(2) + '.' + p[1] + '.' + p[2];
}
function birthFromDigits(v) {
  var d = String(v === null || v === undefined ? '' : v).replace(/[^0-9]/g, '');
  if (d.length === 6) {
    d = (parseInt(d.slice(0, 2), 10) > 30 ? '19' : '20') + d;
  } else if (d.length !== 8) {
    return '';
  }
  var y = parseInt(d.slice(0, 4), 10), m = parseInt(d.slice(4, 6), 10), day = parseInt(d.slice(6, 8), 10);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || day < 1 || day > 31) { return ''; }
  var dt = new Date(y, m - 1, day);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== day) { return ''; }
  return y + '-' + pad2(m) + '-' + pad2(day);
}
function phoneDigits(v) { return String(v === null || v === undefined ? '' : v).replace(/[^0-9]/g, ''); }
function phonePretty(v) {
  var d = phoneDigits(v);
  if (d.length === 11) { return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7); }
  if (d.length === 10) { return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6); }
  return String(v === null || v === undefined ? '' : v).trim();
}

function toast(msg) {
  var t = $('#toast');
  if (!t) { return; }
  t.innerHTML = msg;
  t.classList.add('show');
  if (toast._t) { clearTimeout(toast._t); }
  toast._t = setTimeout(function () { t.classList.remove('show'); }, 3400);
}

function defaultCerts() {
  return ['T/L', 'TBM 리더', '유도원', '생명줄', '신호수'].map(function (n) {
    return { name: n, on: false, exp: '', custom: false };
  });
}

/* =========================================================
   DB 행 → 화면 상태
   ========================================================= */
function mapWorker(w) {
  return {
    id: w.id,
    name: w.name || '',
    birth: w.birth_date || '',
    hideBirth: !!w.hide_birthdate,   /* 연락처에 생년월일 비공개 */
    phone: w.phone || '',
    job: w.job_type || '배관공',
    price: w.daily_rate === null || w.daily_rate === undefined ? 0 : (+w.daily_rate || 0),
    teamId: w.team_id || null,
    role: w.is_leader ? 'leader' : 'worker',
    admin: !!w.is_admin,
    lifting: !!w.is_lifting,
    excludeHeadcount: !!w.exclude_from_headcount,   /* 총원에서 제외 (2026-12-01) */
    hireDate: w.hire_date || '',
    status: w.status || 'active',
    resign: (w.status === 'resigned')
      ? { date: w.resign_date || '', reason: w.resign_reason || '', text: '' }
      : null,
    attendance: {},
    leaves: [],
    earlyLeaves: [],
    certs: (function () {
      var c = safeJson(w.certs_json, []);
      return Array.isArray(c) ? c : [];
    })(),
    injury: { has: !!w.injury_has, date: w.injury_date || '', note: w.injury_note || '' },
    memo: w.memo || '',
    privacyAgreedAt: w.privacy_agreed_at || '',
    privacyVersion: w.privacy_version || '',
    sensitiveAgreedAt: w.sensitive_agreed_at || ''
  };
}

function buildState(d) {
  var next = {
    ready: true,
    auth: state.auth,
    role: state.role,
    teams: (d.teams || []).map(function (t) {
      return { id: t.id, name: t.name, leaderId: t.leader_id || null, skipReport: !!t.skip_daily_report };
    }),
    people: (d.workers || []).map(mapWorker),
    reports: [],
    polls: [],
    notices: [],
    schedules: [],
    liftSchedules: [],
    materialOrders: [],
    sharedTools: [],
    ppeSigs: [],
    ppeItems: [],
    eduRoster: Array.isArray(d.eduRoster) ? d.eduRoster : (state.eduRoster || []),
    docs: { risk: [], spec: [] },
    resources: [],
    resCats: [],
    draft: state.draft,
    memos: state.memos || {},
    ui: state.ui,
    sync: state.sync
  };
  var prev = state;
  state = next;

  (d.attendance || []).forEach(function (a) {
    var p = personById(a.worker_id);
    if (!p) { return; }
    p.attendance[a.work_date] = {
      in: kstHM(a.check_in), out: kstHM(a.check_out),
      inEdited: !!a.in_edited, outEdited: !!a.out_edited,
      type: (a.work_type === 'support' || a.work_type === 'shop' || a.work_type === 'edu') ? a.work_type : ''   /* 지원 · 외부샵장 · 교육중 (2026-12-01) */
    };
  });
  (d.leaves || []).forEach(function (l) {
    var p = personById(l.worker_id);
    if (!p) { return; }
    p.leaves.push({
      id: l.id, date: l.leave_date, reason: l.reason || '',
      at: kstHM(l.created_at), teamName: l.team_name || '',
      reportTo: l.report_to || '', status: l.status || 'pending',
      ackAt: l.ack_at || '', ackBy: l.ack_by || '',
      decidedAt: l.decided_at || '', decidedBy: l.decided_by || '',
      rejectReason: l.reject_reason || ''
    });
  });
  (d.earlyLeaves || []).forEach(function (e) {
    var p = personById(e.worker_id);
    if (!p) { return; }
    p.earlyLeaves.push({
      id: e.id, date: e.work_date, start: e.start_time || '', end: e.end_time || '',
      gongsu: (e.gongsu === null || e.gongsu === undefined) ? 0 : (+e.gongsu || 0),
      reason: e.reason || '', reportTo: e.reported_to || '',
      status: e.status || 'pending', at: kstHM(e.created_at),
      ackAt: e.ack_at || '', ackBy: e.ack_by || '',
      decidedAt: e.decided_at || '', decidedBy: e.decided_by || '', rejectReason: e.reject_reason || ''
    });
  });
  state.reports = (d.reports || []).map(function (r) {
    var names = safeJson(r.member_names_json, []);
    if (!Array.isArray(names)) { names = []; }
    var ids = names.map(function (n) {
      var q = state.people.filter(function (p) { return p.name === n; })[0];
      return q ? q.id : null;
    }).filter(Boolean);
    var wt = String(r.work_time || '');
    var parts = wt.split('~');
    return {
      id: r.id, teamId: r.team_id || null, teamName: r.team_name || '',
      date: r.report_date, authorName: r.author_name || '', authorRole: '기술인',
      memberIds: ids, memberNames: names,
      location: r.location || '',
      timeFrom: (parts[0] || '').trim(), timeTo: (parts[1] || '').trim(),
      content: r.content || '', note: r.special_note || '',
      submittedAt: kstHM(r.created_at),
      authorId: r.author_id || '',
      updatedAt: r.updated_at ? kstHM(r.updated_at) : '',
      updatedBy: r.updated_by || ''
    };
  });
  state.polls = (d.polls || []).map(function (p) {
    return {
      id: p.id, title: p.title, satKey: p.poll_date, deadline: p.deadline || '',
      open: !!p.is_active, createdAt: kstDate(p.created_at), votes: {}
    };
  });
  (d.responses || []).forEach(function (r) {
    var poll = state.polls.filter(function (p) { return p.id === r.poll_id; })[0];
    if (poll) { poll.votes[r.worker_id] = r.answer; }
  });
  state.notices = (d.notices || []).map(function (n) {
    return {
      id: n.id, title: n.title, body: n.body || '', author: n.author_name || '관리자',
      date: kstDate(n.created_at), pinned: !!n.is_pinned
    };
  });
  state.schedules = (d.schedules || []).map(function (s) {
    var tids = safeJson(s.target_ids, []);
    var tnames = safeJson(s.target_names, []);
    return {
      id: s.id, date: s.sched_date, title: s.title || '', time: s.time_text || '',
      memo: s.memo || '', by: s.created_by || '', at: kstHM(s.created_at),
      targetIds: Array.isArray(tids) ? tids.filter(Boolean) : [],
      targetNames: Array.isArray(tnames) ? tnames.filter(Boolean) : []
    };
  });
  /* ---- 양중 모드 (2026-11-27) ---- */
  state.liftSchedules = (d.liftSchedules || []).map(function (s) {
    return {
      id: s.id, kind: s.kind === 'forklift' ? 'forklift' : 'delivery',
      date: s.sched_date, time: s.time_text || '', title: s.title || '',
      location: s.location || '', memo: s.memo || '', assignee: s.assignee || '', reason: s.reason || '',
      pre: { briti: !!s.pre_briti, dri: !!s.pre_dri, watcher: !!s.pre_watcher },
      done: !!s.done, doneAt: s.done_at || '', by: s.created_by || ''
    };
  }).sort(byLiftOrder);
  state.materialOrders = (d.materialOrders || []).map(function (o) {
    return {
      id: o.id, date: o.order_date, item: o.item_name || '', qty: o.qty || '',
      /* 규격 — 새 spec 컬럼이 생기면 그 값을, 아직 없으면 기존 vendor 칸을 쓴다.
         (기존 material_orders 의 vendor 값은 2026-12-02 확인 결과 모두 null 이라 옛 업체명이 규격으로 보이지 않는다) */
      spec: o.spec || o.vendor || '', vendor: o.vendor || '',
      memo: o.memo || '', received: !!o.received,
      receivedAt: o.received_at || '', by: o.created_by || ''
    };
  }).sort(function (a, b) {
    if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
    return a.item < b.item ? -1 : 1;
  });
  state.sharedTools = (d.sharedTools || []).map(function (t) {
    var qn = parseInt(t.quantity, 10);
    return {
      id: t.id,
      name: t.base_name || t.tool_name || '',
      category: (t.category === '자율점검' || t.category === '소화기') ? t.category : '공도구',
      quantity: isNaN(qn) ? 1 : qn,
      trade: t.trade || '설비',
      company: t.company || '한양이엔지(PCW)',
      checkDate: t.check_date || '',
      qty: t.qty || '',
      location: t.location || '',
      holder: t.holder || '',
      status: t.status || '정상',
      sortOrder: (t.sort_order === null || t.sort_order === undefined) ? 9999 : (+t.sort_order || 0),
      memo: t.memo || ''
    };
  }).sort(function (a, b) {
    var oa = ['공도구', '자율점검', '소화기'].indexOf(a.category);
    var ob = ['공도구', '자율점검', '소화기'].indexOf(b.category);
    if (oa !== ob) { return oa - ob; }
    if (a.sortOrder !== b.sortOrder) { return a.sortOrder - b.sortOrder; }
    return a.name.localeCompare(b.name, 'ko');
  });
  state.ppeSigs = (d.ppeSigs || []).map(function (s) {
    return {
      id: s.id, date: s.sign_date, workerId: s.worker_id, itemKey: s.item_key || 'dust_mask',
      signed: !!s.signed, at: s.signed_at || '', by: s.signed_by || ''
    };
  });
  state.ppeItems = (d.ppeItems || []).map(function (t) {
    return {
      id: t.id, key: t.key || '', label: t.label || t.key || '',
      sortOrder: (t.sort_order === null || t.sort_order === undefined) ? 100 : (+t.sort_order || 0)
    };
  }).filter(function (t) { return !!t.key; }).sort(function (a, b) {
    if (a.sortOrder !== b.sortOrder) { return a.sortOrder - b.sortOrder; }
    return a.label.localeCompare(b.label, 'ko');
  });
  (d.documents || []).forEach(function (doc) {
    var cat = doc.doc_type === 'spec' ? 'spec' : 'risk';
    state.docs[cat].push({
      id: doc.id, name: doc.file_name || doc.title || 'PDF', title: doc.title || '',
      addedAt: kstDate(doc.created_at), url: doc.file_url || storagePublicUrl(doc.storage_path || ''),
      path: doc.storage_path || ''
    });
  });
  ['risk', 'spec'].forEach(function (c) {
    state.docs[c].sort(function (a, b) { return a.addedAt < b.addedAt ? 1 : -1; });
  });

  /* 자료실 — 도면 · 기타정보 · 안내 (v40) */
  state.resCats = (d.resCats || []).map(function (t) {
    return {
      id: t.id, key: t.key || '', label: t.label || t.key || '', ic: t.icon || '📁',
      sortOrder: (t.sort_order === null || t.sort_order === undefined) ? 100 : (+t.sort_order || 0)
    };
  }).filter(function (c) { return !!c.key; }).sort(function (a, b) {
    if (a.sortOrder !== b.sortOrder) { return a.sortOrder - b.sortOrder; }
    return a.label.localeCompare(b.label, 'ko');
  });
  state.resources = (d.resources || []).map(function (r) {
    return {
      id: r.id, title: r.title || '', category: r.category || 'info',
      description: r.description || '',
      fileName: r.file_name || '',
      url: r.file_url || (r.storage_path ? storagePublicUrl(r.storage_path, RESOURCE_BUCKET) : ''),
      path: r.storage_path || '', fileType: r.file_type || '', fileSize: (+r.file_size || 0),
      by: r.uploaded_by || '', addedAt: kstDate(r.created_at)
    };
  });

  /* UI 기본값 · 이전 상태 유지 */
  var ui = prev.ui || {};
  state.ui = {
    workerTab: ui.workerTab || 'home',
    adminTab: ui.adminTab || 'dash',
    adminDashView: ui.adminDashView === 'gongsu' ? 'gongsu' : 'today',
    adminGsTeam: ui.adminGsTeam || 'all',
    gsMonth: ui.gsMonth || todayKey().slice(0, 7),
    /* 인원별 출퇴근 조 필터 — v45 부터 배열 (여러 조 동시 선택). 예전 문자열 값도 받아 준다 */
    adminTeamFilter: Array.isArray(ui.adminTeamFilter) ? ui.adminTeamFilter.filter(Boolean)
      : (ui.adminTeamFilter && ui.adminTeamFilter !== 'all' ? [ui.adminTeamFilter] : []),
    reportDate: ui.reportDate || todayKey(),
    pMonth: ui.pMonth || todayKey().slice(0, 7),
    schedMonth: ui.schedMonth || todayKey().slice(0, 7),
    schedDate: ui.schedDate || todayKey(),
    schedEdit: ui.schedEdit || null,          /* 일정 작성 중인 값 (v50 — 대상자 고르러 갔다 와도 유지) */
    showArchive: !!ui.showArchive,
    personOpen: ui.personOpen || '',
    q_dash: ui.q_dash || '', q_gongsu: ui.q_gongsu || '', q_teams: ui.q_teams || '',
    q_contacts: ui.q_contacts || '', q_resources: ui.q_resources || '',
    resCat: ui.resCat || 'all',
    myGsMonth: ui.myGsMonth || todayKey().slice(0, 7),
    hcDate: /^\d{4}-\d{2}-\d{2}$/.test(String(ui.hcDate || '')) ? ui.hcDate : todayKey(),
    hcMonth: ui.hcMonth || todayKey().slice(0, 7),
    liftingTab: ui.liftingTab || 'all',
    liftDate: /^\d{4}-\d{2}-\d{2}$/.test(String(ui.liftDate || '')) ? ui.liftDate : todayKey(),
    liftForkDate: /^\d{4}-\d{2}-\d{2}$/.test(String(ui.liftForkDate || '')) ? ui.liftForkDate : todayKey(),
    ppeQ: ui.ppeQ || '',
    ppeEarQ: ui.ppeEarQ || '',
    ppeIssueQ: ui.ppeIssueQ || '',
    ppeItem: ui.ppeItem || 'goggles_normal',
    ppeTab: ui.ppeTab || 'issue',
    ppeTeam: ui.ppeTeam || '',
    ppeUnsignedOnly: !!ui.ppeUnsignedOnly,
    ppePage: ui.ppePage || 1,
    ppeEarPage: ui.ppeEarPage || 1,
    ppeShown: ui.ppeShown || 5,
    ppeEarShown: ui.ppeEarShown || 5,
    ppeIssuePage: ui.ppeIssuePage || 1,
    ppeIssueShown: ui.ppeIssueShown || 5,
    ppeExclOpen: !!ui.ppeExclOpen,
    orderFilter: ui.orderFilter || 'all',
    toolFilter: ui.toolFilter || 'all',
    bulkDate: ui.bulkDate || todayKey(),
    bulkOpen: !!ui.bulkOpen,
    certSel: (Array.isArray(ui.certSel) ? ui.certSel : (ui.certFilter ? [ui.certFilter] : []))
      .filter(function (n) { return !!n; }).slice(0, CERT_SEL_MAX),
    certPanel: !!ui.certPanel,
    dashRoleFilter: Array.isArray(ui.dashRoleFilter) ? ui.dashRoleFilter : [],
    dashRolePanel: !!ui.dashRolePanel,
    timeEdit: false,
    pollExpand: ui.pollExpand || '',
    resignOpen: !!ui.resignOpen,
    skipDraft: Array.isArray(ui.skipDraft) ? ui.skipDraft.slice() : null   /* 작업일보 제외 고르는 중 (v50) */
  };
  state.draft = prev.draft;
  /* 로그인 세션은 DB에서 사라졌다고 앱이 함부로 지우지 않는다 (부트에서만 정리) */
  if (state.role === 'admin' && !canAdmin()) { state.role = canManage() ? 'manager' : 'worker'; }
  if (state.role === 'manager' && !canManage()) { state.role = 'worker'; }
  if (state.role === 'lifting' && !canLifting()) { state.role = 'worker'; }
  return state;
}

/* =========================================================
   불러오기 / 새로고침
   ========================================================= */
function fetchTables() {
  var q = [
    '/rest/v1/teams?select=*&order=created_at.asc',
    '/rest/v1/workers?select=*&order=created_at.asc',
    '/rest/v1/attendance?select=*',
    '/rest/v1/leaves?select=*&order=created_at.desc',
    '/rest/v1/saturday_polls?select=*&order=created_at.desc',
    '/rest/v1/saturday_responses?select=*',
    '/rest/v1/daily_reports?select=*&order=report_date.desc',
    '/rest/v1/notices?select=*&order=created_at.desc',
    '/rest/v1/documents?select=*&order=created_at.desc',
    '/rest/v1/schedules?select=*&order=sched_date.asc',
    '/rest/v1/early_leaves?select=*&order=work_date.desc,created_at.desc',
    /* v21 양중 모드 — 아래 4개는 없을 수도 있는 추가 테이블이라 실패해도 앱을 멈추지 않는다 */
    '/rest/v1/lifting_schedules?select=*&order=sched_date.asc',
    '/rest/v1/material_orders?select=*&order=order_date.desc',
    '/rest/v1/shared_tools?select=*&order=created_at.asc',
    '/rest/v1/ppe_signatures?select=*&order=sign_date.desc',
    '/rest/v1/ppe_items?select=*&order=sort_order.asc,created_at.asc',
    /* v31 교육 인원 — 신규자 서류관리(Supabase 함수)에서 최소 필드만 받아 온다 (실패해도 앱은 그대로) */
    '/rest/v1/rpc/onboarding_edu_roster',
    /* v40 자료실 — 도면 · 기타정보 · 안내 (테이블이 없어도 앱은 그대로) */
    '/rest/v1/site_resources?select=*&order=created_at.desc',
    /* v41 자료실 분류 이름·아이콘·추가 분류 (resource_categories · 없으면 기본 3종) */
    '/rest/v1/resource_categories?select=*&order=sort_order.asc,created_at.asc'
  ];
  return Promise.all(q.map(function (path) { return apiGet(path); })).then(function (res) {
    /* schedules · early_leaves · 양중 5개 · 교육 · 자료실은 실패해도 앱 전체를 멈추지 않는다 */
    var soft = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    var bad = res.filter(function (r, i) { return !r.ok && soft.indexOf(i) < 0; })[0];
    if (bad) {
      var e = new Error(bad.error || 'DB 연결 실패');
      e.status = bad.status;
      throw e;
    }
    return {
      teams: res[0].data || [],
      workers: res[1].data || [],
      attendance: res[2].data || [],
      leaves: res[3].data || [],
      polls: res[4].data || [],
      responses: res[5].data || [],
      reports: res[6].data || [],
      notices: res[7].data || [],
      documents: res[8].data || [],
      schedules: (res[9] && res[9].ok && Array.isArray(res[9].data)) ? res[9].data : [],
      earlyLeaves: (res[10] && res[10].ok && Array.isArray(res[10].data)) ? res[10].data : [],
      liftSchedules: softData(res[11]),
      materialOrders: softData(res[12]),
      sharedTools: softData(res[13]),
      ppeSigs: softData(res[14]),
      ppeItems: softData(res[15]),
      eduRoster: softData(res[16]),
      resources: softData(res[17]),
      resCats: softData(res[18])
    };
  });
}

function saveCache(raw) {
  try {
    /* 용량을 아끼려고 최근 90일 근태 · 최근 200건 일보만 보관 */
    var lim = todayKeyAdd(-90);
    var d = {
      teams: raw.teams || [],
      workers: raw.workers || [],
      attendance: (raw.attendance || []).filter(function (a) { return a.work_date >= lim; }),
      leaves: raw.leaves || [],
      polls: (raw.polls || []).slice(0, 20),
      responses: raw.responses || [],
      reports: (raw.reports || []).slice(0, 200),
      notices: (raw.notices || []).slice(0, 50),
      documents: raw.documents || [],
      schedules: raw.schedules || [],
      earlyLeaves: raw.earlyLeaves || [],
      liftSchedules: raw.liftSchedules || [],
      materialOrders: raw.materialOrders || [],
      sharedTools: raw.sharedTools || [],
      ppeSigs: raw.ppeSigs || [],
      ppeItems: raw.ppeItems || [],
      eduRoster: raw.eduRoster || [],
      resources: raw.resources || [],
      resCats: raw.resCats || []
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: new Date().toISOString(), d: d }));
  } catch (e) { /* 저장 불가 */ }
}

async function loadData(opts) {
  opts = opts || {};
  state.sync.phase = 'loading';
  renderSync();
  try {
    var d = await fetchTables();
    state.sync = { phase: 'ok', at: new Date().toISOString(), err: '' };
    buildState(d);
    saveCache(d);
    state.sync = { phase: outboxCount() ? 'pending' : 'ok', at: state.sync.at, err: state.sync.err };
    if (state.draft && !state.draft.teamId) { state.draft = null; }
    if (!opts.silent) { render(); }
    outboxFlush();
    return true;
  } catch (e) {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e2) { cached = null; }
    if (cached && cached.d && (cached.d.workers || []).length && !state.ready) {
      buildState(cached.d);
      state.sync = { phase: 'cache', at: cached.at, err: e.message || 'DB 연결 실패' };
      if (!opts.silent) { render(); }
      return false;
    }
    if (state.ready) {
      state.sync = { phase: 'err', at: state.sync.at, err: e.message || 'DB 연결 실패' };
      renderSync();
      if (!opts.silent) { render(); }
    } else {
      state.sync = { phase: 'err', at: null, err: e.message || 'DB 연결 실패' };
      state.ready = true;
      if (!opts.silent) { render(); }
    }
    return false;
  }
}

/* 주기적 동기화 : 다른 사람이 저장한 내용을 20초마다 받아 온다.
   입력 중이거나 시트가 열려 있으면 화면은 건드리지 않고 데이터만 갱신한다. */
var refreshTimer = null;
async function refresh(silent) {
  if (!state.auth) { return; }
  if (document.hidden) { return; }
  if (outboxCount()) { await outboxFlush(); }
  if (outboxCount()) { renderSync(); return; }
  var typing = (function () {
    var el = document.activeElement;
    if (!el) { return false; }
    var tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  })();
  var sheetOpen = $('#sheetWrap') && $('#sheetWrap').classList.contains('open');
  if (typing || sheetOpen) {
    await loadData({ silent: true });
    renderSync();
    /* 알람 팝업이 떠 있는 중에 새 보고가 올라오면 목록에 바로 더한다 */
    if (sheetOpen && $('#sheetWrap') && $('#sheetWrap').classList.contains('alarm-open')) {
      try { maybeShowLeaveAlarm(); } catch (e) { /* 알람 실패가 새로고침을 막지 않게 */ }
    }
    return;
  }
  var vals = snapshotInputs();
  await loadData({ silent: true });
  render();
  restoreInputs(vals);
}

/* 화면에 적고 있던 입력값을 살려 두기 (20초 자동 새로고침에 글이 지워지지 않게) */
function snapshotInputs() {
  var out = {};
  $$('#screen input[id], #screen select[id], #screen textarea[id]').forEach(function (el) {
    out[el.id] = el.type === 'checkbox' ? (el.checked ? '\u0001on' : '') : el.value;
  });
  return out;
}
function restoreInputs(vals) {
  Object.keys(vals || {}).forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) { return; }
    var v = vals[id];
    if (el.type === 'checkbox') { el.checked = (v === '\u0001on'); return; }
    if (v !== undefined && v !== null) { el.value = v; }
  });
}

function startAutoRefresh() {
  if (refreshTimer) { clearInterval(refreshTimer); }
  refreshTimer = setInterval(function () { refresh(true); }, 20000);
}

/* ---------- 로그인 세션 ---------- */
function sessionRead() {
  try {
    var o = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    if (o && o.v === 2 && o.personId) { return o; }
  } catch (e) { /* 없음 */ }
  return null;
}
function sessionSave(p, role) {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify({
      v: 2, personId: p.id, name: p.name,
      role: (role === 'admin' || role === 'manager' || role === 'lifting') ? role : 'worker',
      at: new Date().toISOString()
    }));
  } catch (e) { /* 저장 불가 */ }
  /* 로그인한 사람의 개인 메모를 다시 받아 온다 (다른 계정 메모가 남지 않게 교체) */
  loadMyMemos();
}
function sessionSetRole(r) {
  var s = sessionRead();
  if (!s) { return; }
  s.role = (r === 'admin' || r === 'manager' || r === 'lifting') ? r : 'worker';
  try { localStorage.setItem(AUTH_KEY, JSON.stringify(s)); } catch (e) { /* 저장 불가 */ }
}
function sessionClear() {
  try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* 없음 */ }
}
function logOut() {
  pushClearToken();          /* 이 휴대폰의 푸시 토큰 연결을 끊는다 */
  sessionClear();
  state.auth = null;
  state.memos = {};          /* 다른 계정 메모가 화면에 남지 않게 비운다 */
  state.role = 'worker';
  state.draft = null;
  state.ui.privacyChecked = false;
  state.ui.sensitiveChecked = false;
  state.ui.schedSheet = false;
  state.ui.schedBackToCal = false;
  closeSheet();
  render();
  toast('로그아웃했어요');
}

/* ---------- 조회 도우미 ---------- */
function me() {
  if (!state.auth) { return null; }
  return personById(state.auth.personId) || null;
}
function personById(id) { return state.people.filter(function (p) { return p.id === id; })[0] || null; }

/* ---------- 개인 메모 (worker_memos · 내가 쓴 메모만 불러오고, 화면에도 내 것만 보인다) ---------- */
function myMemos() { if (!state.memos) { state.memos = {}; } return state.memos; }
function myMemoOf(targetId) {
  var m = myMemos()[targetId];
  return (m && m.memo) ? String(m.memo) : '';
}
async function loadMyMemos() {
  var s = sessionRead();
  if (!s) { state.memos = {}; return false; }
  var r = await apiGet('/rest/v1/worker_memos?select=target_id,memo,updated_at&author_id=' + sbEq(s.personId));
  if (!r.ok || !Array.isArray(r.data)) { return false; }
  var m = {};
  r.data.forEach(function (row) {
    if (!row || !row.target_id || !row.memo) { return; }
    m[row.target_id] = { memo: row.memo, at: row.updated_at || '' };
  });
  state.memos = m;
  if (state.ready && typeof render === 'function') { render(); }
  return true;
}
/* 메모 저장(빈 값이면 삭제) · 실패하면 apiWrite 가 보관함에 넣어 다음 접속에 다시 보낸다 */
function saveContactMemoRow(authorId, targetId, memo) {
  var m = myMemos();
  var text = String(memo === null || memo === undefined ? '' : memo).replace(/\s+$/, '').replace(/^\s+/, '');
  if (!text) {
    delete m[targetId];
    return apiWrite({
      m: 'DELETE',
      path: '/rest/v1/worker_memos?author_id=' + sbEq(authorId) + '&target_id=' + sbEq(targetId),
      prefer: 'return=minimal', label: '메모 삭제'
    });
  }
  m[targetId] = { memo: text, at: new Date().toISOString() };
  return apiWrite({
    m: 'POST',
    path: '/rest/v1/worker_memos?on_conflict=author_id,target_id',
    body: { author_id: authorId, target_id: targetId, memo: text, updated_at: new Date().toISOString() },
    prefer: 'resolution=merge-duplicates,return=minimal', label: '메모 저장'
  });
}
function teamById(id) { return state.teams.filter(function (t) { return t.id === id; })[0] || null; }
/* ---------- 작업일보 제출 제외 조 (v50 · 2026-12-07) ----------
   관리자가 [팀·조]·[작업일보함]에서 조별로 켜고 끈다 (teams.skip_daily_report).
   제외된 조는 제출·미제출 집계 · 전체 취합 · 기술인 작업일보 탭의 '미제출'에서 빠진다. */
function teamSkipsReport(t) { return !!(t && t.skipReport); }
function teamSkipsReportById(tid) { return teamSkipsReport(teamById(tid)); }
/* 일보를 제출해야 하는 조 / 제외된 조 */
function reportTeams() { return state.teams.filter(function (t) { return !t.skipReport; }); }
function skipReportTeams() { return state.teams.filter(function (t) { return !!t.skipReport; }); }
function activePeople() { return state.people.filter(function (p) { return p.status !== 'resigned'; }); }

/* =========================================================
   🎓 교육 인원 (v31 · 2026-12-01)
   신규자 서류관리(onboarding_submissions)의 교육 상태를 메인 앱이 읽어 온다.
   · 서버는 이름 · 업체 · 직종 · 한양교육일 · 홍채등록일 · 상태만 내려 준다
     (주민번호 · 연락처 · 단가 · 계좌 · 서류 주소는 내려오지 않음)
   · 교육 중 판정 : 상태가 '교육 중' 이거나 한양교육일 ≤ 오늘 ≤ 홍채등록일
     (홍채등록일이 아직 없으면 교육일 이후를 교육 기간으로 본다)
   · 교육 인원(교육 중 · 교육예정 · 교육 취소)은 현장 총원에서 뺀다
   ========================================================= */
var EDU_STATUS_LABEL = {
  edu_plan: '취합완료(교육예정)',
  edu_ing: '교육 중',
  edu_cancel: '교육 취소',
  submitted: '입사예정'
};
function eduRows() { return Array.isArray(state.eduRoster) ? state.eduRoster : []; }
function eduKey(s) { return String(s == null ? '' : s).replace(/\s+/g, '').trim(); }
function eduDateOf(v) { return String(v == null ? '' : v).slice(0, 10); }
/* 교육 중 (오늘 k 기준) — 교육 취소는 언제나 제외
   · 상태가 '교육 중'이면 그대로 교육 중
   · 그 밖에는 한양교육일 ≤ 오늘 ≤ 홍채등록일 범위에 오늘이 들어야 한다 (두 날짜가 모두 있어야 함)
     → 이미 현장에 들어온 사람(홍채일 없이 교육일만 있는 경우)을 교육 중으로 잘못 세지 않는다 */
function eduIsNow(x, k) {
  if (!x || x.status === 'edu_cancel') { return false; }
  if (x.status === 'edu_ing') { return true; }
  var from = eduDateOf(x.edu_date);
  var to = eduDateOf(x.iris_date);
  if (!from || !to) { return false; }
  return from <= k && k <= to;
}
/* 교육예정 — 아직 교육이 시작되지 않은 사람 (상태 edu_plan 이거나 일정만 잡힌 submitted) */
function eduIsPlan(x, k) {
  if (!x || x.status === 'edu_cancel' || x.status === 'edu_ing') { return false; }
  if (x.status !== 'edu_plan' && x.status !== 'submitted') { return false; }
  return !eduIsNow(x, k);
}
function eduIsCancel(x) { return !!x && x.status === 'edu_cancel'; }
function eduNowList(k) {
  var d = k || todayKey();
  return eduRows().filter(function (x) { return eduIsNow(x, d); });
}
function eduPlanList(k) {
  var d = k || todayKey();
  return eduRows().filter(function (x) { return eduIsPlan(x, d); })
    .sort(function (a, b) {
      var fa = eduDateOf(a.edu_date) || '9999-99-99';
      var fb = eduDateOf(b.edu_date) || '9999-99-99';
      if (fa !== fb) { return fa < fb ? -1 : 1; }
      return String(a.name || '').localeCompare(String(b.name || ''), 'ko');
    });
}
function eduCancelList() { return eduRows().filter(eduIsCancel); }
/* 교육중 명단 = 신규자 서류관리 교육중 + 근태에서 교육중으로 지정한 사람 (이름 중복 제거 · v33)
   근태로 지정한 사람은 교육 기간·업체가 없으므로 source:'att' 로 표시한다. */
function eduNowRows(k) {
  var d = k || todayKey();
  var list = eduNowList(d).slice();
  var have = {};
  list.forEach(function (x) { var n = eduKey(x.name); if (n) { have[n] = true; } });
  attEduPeople(d).forEach(function (p) {
    var n = eduKey(p.name);
    if (!n || have[n]) { return; }
    have[n] = true;
    list.push({ name: p.name, vendor: teamLabel(p.teamId), job_role: p.job || '', status: 'edu_ing', source: 'att', edu_date: '', iris_date: '' });
  });
  return list;
}
/* 날짜 d 에 교육 일정이 걸린 사람
   · 한양교육일 ~ 홍채등록일 사이면 그 날짜
   · 한쪽 날짜만 있으면 그 날짜와 같은 날만 (열린 구간으로 보면 엉뚱한 날짜까지 걸린다) */
function eduOnDate(x, d) {
  if (!x || x.status === 'edu_cancel') { return false; }
  var from = eduDateOf(x.edu_date);
  var to = eduDateOf(x.iris_date);
  if (!from && !to) { return false; }
  if (!from) { return to === d; }
  if (!to) { return from === d; }
  return from <= d && d <= to;
}
function eduOnDateList(d) { return eduRows().filter(function (x) { return eduOnDate(x, d); }); }
/* 교육 인원 이름 (교육 중 · 교육예정 · 교육 취소 · 입사예정) — 현장 총원에서 빼기 위해
   · onboarding_edu_roster 가 이미 교육 관련 행만 돌려주므로 이름이 있는 행은 모두 '아직 현장에 없는 사람'이다 */
function eduOffsiteNames() {
  var out = {};
  eduRows().forEach(function (x) {
    var k = eduKey(x.name);
    if (k) { out[k] = true; }
  });
  return out;
}
/* ---------- 총원에서 빼는 사람 (2026-12-01 · v32) ----------
   · ① 관리자가 인원 상세에서 [총원에서 제외] 를 켠 사람 (workers.exclude_from_headcount)
   · ② 신규자 서류관리의 교육 인원 (교육중 · 교육예정 · 교육 취소) — 같은 이름
   인원 현황 · 오늘 현황 · 교육 인원 카드가 모두 이 두 기준으로 총원·출력을 센다. */
function headcountSplit(list, k) {
  var ex = eduOffsiteNames();
  var d = k || todayKey();
  var inList = [], outList = [];
  (list || []).forEach(function (p) {
    if (!p) { return; }
    var byAdmin = !!p.excludeHeadcount;
    var byEdu = !!ex[eduKey(p.name)];
    var byAtt = attTypeOf(p, d) === 'edu';    /* 근태로 교육중 지정 (v33) */
    if (byAdmin || byEdu || byAtt) { outList.push({ p: p, admin: byAdmin, edu: byEdu, attEdu: byAtt }); }
    else { inList.push(p); }
  });
  return { list: inList, out: outList };
}
/* 총원·출력에 들어가는 사람만 */
function headcountList(list, k) { return headcountSplit(list, k).list; }
/* 총원에서 뺀 사람 [{p, admin, edu, attEdu}] — 작은 안내 문구용 */
function headcountOutList(list, k) { return headcountSplit(list, k).out; }
function headcountOutNote(list, k) {
  var out = headcountOutList(list, k);
  if (!out.length) { return ''; }
  var admins = out.filter(function (x) { return x.admin; }).map(function (x) { return x.p.name; });
  var eduN = out.filter(function (x) { return x.edu; }).length;
  var attN = out.filter(function (x) { return x.attEdu && !x.edu; }).length;
  var parts = [];
  if (admins.length) { parts.push('직접 제외 ' + admins.length + '명(' + admins.join('·') + ')'); }
  if (eduN) { parts.push('교육 인원 ' + eduN + '명'); }
  if (attN) { parts.push('근태 교육중 ' + attN + '명'); }
  return '총원 제외 ' + out.length + '명 · ' + parts.join(' · ');
}
/* 현장 인원 = 재직자 - (직접 제외 · 교육 인원 · 근태 교육중) */
function onsitePeople(k) { return headcountList(activePeople(), k); }
function eduOffsiteWorkers() {
  var ex = eduOffsiteNames();
  return activePeople().filter(function (p) { return !!ex[eduKey(p.name)]; });
}
function eduRangeText(x) {
  var f = eduDateOf(x && x.edu_date);
  var t = eduDateOf(x && x.iris_date);
  if (!f && !t) { return '일정 미정'; }
  return (f ? shortDate(f) : '?') + ' ~ ' + (t ? shortDate(t) : '홍채 미정');
}
function resignedPeople() { return state.people.filter(function (p) { return p.status === 'resigned'; }); }
function teamMembers(tid) {
  if (!tid) { return []; }
  return activePeople().filter(function (p) { return p.teamId === tid; }).sort(function (a, b) {
    if (a.role === b.role) { return a.name.localeCompare(b.name, 'ko'); }
    return a.role === 'leader' ? -1 : 1;
  });
}
function leaderOf(tid) {
  var t = teamById(tid);
  if (!t) { return null; }
  if (t.leaderId) {
    var l = personById(t.leaderId);
    if (l && l.status !== 'resigned') { return l; }
  }
  return teamMembers(tid).filter(function (p) { return p.role === 'leader'; })[0] || null;
}
function teamLabel(tid) { var t = teamById(tid); return t ? t.name : '미배정'; }
function avgOf(list) {
  var arr = list.filter(function (p) { return p.status !== 'resigned' && (+p.price || 0) > 0; });
  if (!arr.length) { return 0; }
  var s = arr.reduce(function (a, p) { return a + (+p.price || 0); }, 0);
  return Math.round(s / arr.length);
}
function overallAvg() { return avgOf(activePeople()); }
function todayAtt(p) { return p.attendance[todayKey()] || null; }

/* ---------- 자격 필터 · 직종별 인원 (팀·조 화면) ----------
   자격 데이터는 workers.certs_json = [{name, on, exp, custom}, …] 하나뿐이다(별도 cert_tbm_exp 컬럼 없음).
   · on = 보유 체크 · exp = 만료일(YYYY-MM-DD, 빈 값이면 미입력) · T/L 은 만료 없음(certRowHTML 과 같은 규칙)
   · 만료일이 지난 자격은 "보유"로 치지 않는다 (인원 상세의 `만료` 배지와 같은 기준) */
var CERT_BASE = ['T/L', 'TBM 리더', '유도원', '생명줄', '신호수'];
function certHasExp(name) { return name !== 'T/L'; }
function certHeldOf(p, name) {
  if (!p || !name) { return false; }
  var list = p.certs || [];
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (!c || c.name !== name || !c.on) { continue; }
    if (certHasExp(name) && c.exp) {
      var du = daysUntil(c.exp);
      if (du !== null && du < 0) { continue; }
    }
    return true;
  }
  return false;
}
/* 자격 선택 목록 — 기본 5개 + 실제 데이터에 있는 기타 자격(커스텀)을 이름순으로 뒤에 */
function certNameList() {
  var names = CERT_BASE.slice();
  activePeople().forEach(function (p) {
    (p.certs || []).forEach(function (c) {
      if (c && c.name && names.indexOf(c.name) < 0) { names.push(c.name); }
    });
  });
  return names;
}
function certHolders(name) {
  if (!name) { return []; }
  return activePeople().filter(function (p) { return certHeldOf(p, name); });
}
/* ---------- 자격 색 (팀·조 [🏷 자격] 다중 선택) ----------
   · 자격마다 고유한 파스텔 색 — 칩 배경은 부드러운 파스텔(bg), 글씨는 그 톤의 진한 잉크(ink),
     칩 외곽선은 한 톤 진한 파스텔(edge). 흰 글씨·그림자 없이 깨끗하게 읽힌다 (2026-12-01 · v36)
   · 한 사람이 선택 자격 1개 보유 → 그 색으로 칩을 채우고,
     2~3개 중복 보유 → 칩 배경을 색 띠로 나눠(이음선은 2px 남짓 흰 선) 한눈에 보이게 한다 */
var CERT_SEL_MAX = 3;
var CERT_TONES = {
  'T/L':      { bg: '#FBCFE8', ink: '#9D174D', edge: '#F472B6' },  /* 파스텔 로즈 */
  'TBM 리더': { bg: '#BFDBFE', ink: '#1E40AF', edge: '#93C5FD' },  /* 파스텔 스카이 */
  '유도원':   { bg: '#A7F3D0', ink: '#065F46', edge: '#6EE7B7' },  /* 파스텔 민트 */
  '생명줄':   { bg: '#FDE68A', ink: '#92400E', edge: '#FCD34D' },  /* 파스텔 앰버 */
  '신호수':   { bg: '#DDD6FE', ink: '#5B21B6', edge: '#C4B5FD' }   /* 파스텔 라벤더 */
};
var CERT_TONES_MORE = [
  { bg: '#A5F3FC', ink: '#155E75', edge: '#67E8F9' },   /* 아이스 시안 */
  { bg: '#FED7AA', ink: '#9A3412', edge: '#FDBA74' },   /* 코랄 피치 */
  { bg: '#D9F99D', ink: '#3F6212', edge: '#BEF264' },   /* 라임 */
  { bg: '#E9D5FF', ink: '#6B21A8', edge: '#D8B4FE' },   /* 라일락 */
  { bg: '#FECACA', ink: '#991B1B', edge: '#FCA5A5' },   /* 소프트 로즈 */
  { bg: '#C7D2FE', ink: '#3730A3', edge: '#A5B4FC' },   /* 페리윙클 */
  { bg: '#CCFBF1', ink: '#115E59', edge: '#99F6E4' },   /* 파스텔 틸 */
  { bg: '#E2E8F0', ink: '#334155', edge: '#CBD5E1' }    /* 소프트 그레이 */
];
/* 2~3색 분할 칩은 띠마다 잉크가 달라질 수 없어 공통 다크 슬레이트 글씨 */
var CERT_INK_MULTI = '#1E293B';
function certTone(name) {
  if (CERT_TONES[name]) { return CERT_TONES[name]; }
  var i = certNameList().indexOf(name);
  return CERT_TONES_MORE[(i < 0 ? 0 : i) % CERT_TONES_MORE.length];
}
function certColor(name) { return certTone(name).bg; }
/* 지금 고른 자격 목록 (고른 순서 유지) */
function certSelList() {
  return (state.ui && state.ui.certSel) ? state.ui.certSel.filter(Boolean) : [];
}
/* 그 사람이 고른 자격 중 보유한 것만 (고른 순서대로) */
function certHeldIn(p, sel) {
  return (sel || []).filter(function (n) { return certHeldOf(p, n); });
}
/* 색 띠 배경 — 1개는 단색, 2~3개는 칩을 파스텔 색으로 나눔 (이음선은 얇은 흰 선) */
var CERT_SEAM = '#FFFFFF';
function certChipBg(cols) {
  if (!cols || !cols.length) { return ''; }
  if (cols.length === 1) { return cols[0]; }
  var n = cols.length, step = 100 / n, seam = 3, pos = 0, out = [];
  for (var i = 0; i < n; i++) {
    var band = step - (i < n - 1 ? seam : 0);
    out.push(cols[i] + ' ' + pos.toFixed(1) + '%', cols[i] + ' ' + (pos + band).toFixed(1) + '%');
    pos += band;
    if (i < n - 1) {
      out.push(CERT_SEAM + ' ' + pos.toFixed(1) + '%', CERT_SEAM + ' ' + (pos + seam).toFixed(1) + '%');
      pos += seam;
    }
  }
  return 'linear-gradient(96deg,' + out.join(',') + ')';   /* 두 위치 표기(0% 0%)는 옛 웹뷰 호환을 위해 풀어 씀 */
}
/* 직종별 인원 표기 — 배관공·용접공·보통인부는 0명이어도 항상, 품질관리자·기타 직종은 1명 이상일 때만 */
function jobCountIn(list, job) {
  return (list || []).filter(function (p) { return ((p && p.job) || '') === job; }).length;
}
function jobBreakdownOf(list) {
  var parts = ['배관공', '용접공', '보통인부'].map(function (j) {
    return j + ' ' + jobCountIn(list, j) + '명';
  });
  if (jobCountIn(list, '품질관리자') > 0) { parts.push('품질관리자 ' + jobCountIn(list, '품질관리자') + '명'); }
  var others = [];
  (list || []).forEach(function (p) {
    var j = (p && p.job) || '';
    if (!j || j === '품질관리자' || ['배관공', '용접공', '보통인부'].indexOf(j) >= 0) { return; }
    if (others.indexOf(j) < 0) { others.push(j); }
  });
  others.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
  others.forEach(function (j) { parts.push(j + ' ' + jobCountIn(list, j) + '명'); });
  return parts.join(' ');
}
/* 그 날짜 휴무 — 반려(rejected)된 신청은 휴무로 치지 않는다 (0공수 · 명단 · 집계에서 제외) */
function leaveOn(p, k) {
  return (p.leaves || []).filter(function (l) { return l.date === k && l.status !== 'rejected'; })[0] || null;
}
/* 상태와 상관없이 그 날짜에 올라온 신청 (관리자 휴무 관리 목록용) */
function leaveAnyOn(p, k) {
  return (p.leaves || []).filter(function (l) { return l.date === k; })[0] || null;
}
/* 휴무 상태 라벨 */
function leaveStatusLabel(st) {
  return st === 'approved' ? '승인' : st === 'rejected' ? '반려' : '대기';
}
/* 오늘 퇴근 판정 : 입력된 퇴근 시각이 지금보다 미리(미래)면 아직 근무 중
   (예: 06:27~17:00 을 미리 넣어 두고 14:00 에 보면 → 출근/근무중, 표기는 '17:00 예정')
   과거 날짜는 항상 퇴근 */
function isFutureOut(a) {
  if (!a || !a.in || !a.out) { return false; }
  return minFromHM(a.out) > minFromHM(nowHM());
}
function isClockedOutToday(p) {
  var a = todayAtt(p);
  if (!a || !a.in || !a.out) { return false; }
  return !isFutureOut(a);
}
/* ---------- 근무 유형 (attendance.work_type · 2026-12-01 · 교육중 v33) ----------
   null = 일반 근무 · support = 지원 · shop = 외부샵장 · edu = 교육중
   지원 · 외부샵장은 그날 근태를 07:00~17:00(1공수)으로 넣고 유형만 표시한다.
   교육중은 출퇴근 시간 없이 유형만 남기고 현장 공수 0 · 총원·출력·미출근 집계에서 뺀다.
   휴무(leaves · 0공수)와 섞이지 않게 leaves 에는 넣지 않는다 (leaves 는 푸시 알람이 나간다). */
var WORK_TYPE_KEYS = ['support', 'shop', 'edu'];
var WORK_TIME_DEFAULT = { support: { in: '07:00', out: '17:00' }, shop: { in: '07:00', out: '17:00' } };
function workTypeOk(t) { return WORK_TYPE_KEYS.indexOf(t) >= 0; }
function workTypeLabel(t) { return t === 'support' ? '지원' : t === 'shop' ? '외부샵장' : t === 'edu' ? '교육중' : ''; }
function workTypeBadgeCls(t) { return t === 'support' ? 'b-sup' : t === 'edu' ? 'b-edu-ing' : 'b-shop'; }
function workTypeBadge(t) {
  var lb = workTypeLabel(t);
  return lb ? '<span class="badge ' + workTypeBadgeCls(t) + '">' + lb + '</span>' : '';
}
/* 그 사람 그 날짜의 근무 유형 ('' 이면 일반) */
function attTypeOf(p, k) {
  var a = (p && p.attendance) ? p.attendance[k || todayKey()] : null;
  return (a && workTypeOk(a.type)) ? a.type : '';
}
/* 교육중(현장 출근·공수 없음)인 사람들 — 그 날짜 기준 (v33) */
function attEduPeople(k) {
  var d = k || todayKey();
  return activePeople().filter(function (p) { return attTypeOf(p, d) === 'edu'; });
}

function statusOf(p) {
  if (p.status === 'resigned') { return '퇴사'; }
  if (leaveOn(p, todayKey())) { return '휴무'; }
  var a = todayAtt(p);
  if (a && a.type) { return workTypeLabel(a.type); }      /* 지원 · 외부샵장 · 교육중 */
  if (a && a.in && isFutureOut(a)) { return '출근'; }
  if (a && a.in && a.out) { return '퇴근'; }
  if (a && a.in) { return '근무중'; }
  if (isHol(todayKey())) { return '휴일'; }   /* 일요일 · 출근일 아님 (v52) */
  return '미출근';
}
function statusBadge(p) {
  var s = statusOf(p);
  var cls = (s === '근무중' || s === '출근') ? 'b-work' : s === '퇴근' ? 'b-out' : s === '휴무' ? 'b-off2' :
    s === '퇴사' ? 'b-res' : s === '지원' ? 'b-sup' : s === '외부샵장' ? 'b-shop' :
    s === '교육중' ? 'b-edu-ing' : s === '휴일' ? 'b-hol' : 'b-none';
  return '<span class="badge ' + cls + '">' + s + '</span>';
}
function timeText(p) {
  if (p.status === 'resigned') { return '퇴사 ' + (p.resign ? shortDate(p.resign.date) : ''); }
  var lv = leaveOn(p, todayKey());
  if (lv) { return '휴무 · ' + esc(lv.reason); }
  var a = todayAtt(p);
  var wt = (a && a.type) ? workTypeBadge(a.type) + ' ' : '';
  if (a && a.type === 'edu') { return wt + '<i>현장 출근 없음 · 0공수</i>'; }   /* 교육중 (v33) */
  if (!a || !a.in) { return isHol(todayKey()) ? '<i>휴일 · 0공수</i>' : '출근 기록 없음'; }
  if (!a.out) { return wt + '<b>' + a.in + '</b>' + edMark(a.inEdited) + ' 출근 · <i>미퇴근</i>'; }
  if (isFutureOut(a)) {
    return wt + '<b>' + a.in + '</b>' + edMark(a.inEdited) + ' 출근 · <i>' + a.out + ' 예정</i>' + edMark(a.outEdited);
  }
  return wt + '<b>' + a.in + '</b>' + edMark(a.inEdited) + ' 출근 · <i>' + a.out + ' 퇴근</i>' + edMark(a.outEdited);
}
function canAdmin() {
  var p = me();
  return !!(p && p.admin);
}
/* 화면 기준 — 지금 관리자 화면을 보고 있는지 (계정 권한 canAdmin 과 다르다)
   관리자가 상단에서 팀장 · 기술인으로 전환하면 state.role 이 바뀌어 false 가 되고,
   단가 · 관리자 권한 부여 · 암호 변경 · 공지/자료/일괄등록 같은 관리자 전용 요소는
   한 건도 그려지지 않는다. 다시 관리자로 돌아오면 true 로 복귀한다. */
function isAdminView() {
  return state.role === 'admin' && canAdmin();
}
/* 팀장(반장) — is_admin 또는 is_leader 면 관리자/팀장 공용 화면을 쓸 수 있다
   단, 팀장만인 경우 단가·관리자 권한 부여·관리자 암호는 보이지 않는다 */
function canManage() {
  var p = me();
  return !!(p && (p.admin || p.role === 'leader'));
}
/* 자료실 등록·삭제 — 관리자 화면 · 팀장 화면에서만 (기술인 화면에서는 관리 요소를 그리지 않는다) */
function canManageResources() {
  return canManage() && (state.role === 'admin' || state.role === 'manager');
}
function isLeaderOnly() {
  var p = me();
  return !!(p && !p.admin && p.role === 'leader');
}
/* ------------------------------------------------------------
   양중 (2026-11-27) — [양중] 역할/모드
   · workers.is_lifting = true 인 사람은 로그인하면 양중 화면으로 들어간다.
   · 관리자는 상단 전환(관리자 ▾)에서 미리보기로 양중 화면을 열 수 있다.
   ------------------------------------------------------------ */
function canLifting() {
  var p = me();
  return !!(p && (p.lifting || p.admin));
}
function isLiftingView() {
  return state.role === 'lifting' && canLifting();
}
/* 추가 테이블 응답 — 실패(테이블 없음·연결 끊김)면 빈 배열 */
function softData(r) {
  return (r && r.ok && Array.isArray(r.data)) ? r.data : [];
}
function byLiftOrder(a, b) {
  if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
  var ta = a.time || '99:99', tb = b.time || '99:99';
  if (ta !== tb) { return ta < tb ? -1 : 1; }
  return String(a.title || '').localeCompare(String(b.title || ''), 'ko');
}
function liftListOf(kind, dateKey) {
  return (state.liftSchedules || []).filter(function (s) { return s.kind === kind && s.date === dateKey; }).sort(byLiftOrder);
}
function ppeSigOf(workerId, dateKey) {
  return (state.ppeSigs || []).filter(function (s) { return s.workerId === workerId && s.date === dateKey; })[0] || null;
}
/* 품목별 '오늘' 서명 줄 (item_key) */
/* ---------- 보호구 품목 ----------
   품목은 DB ppe_items 가 기준이다. 테이블을 아직 못 읽었을 때(오프라인 · 첫 배포)만 기본 8종을 쓴다. */
var PPE_ITEMS_BASE = [
  { key: 'goggles_normal', label: '일반보안경', sortOrder: 1 },
  { key: 'goggles_glasses', label: '안경보안경', sortOrder: 2 },
  { key: 'goggles_goggle', label: '고글보안경', sortOrder: 3 },
  { key: 'helmet_tech', label: '안전모(기술인)', sortOrder: 4 },
  { key: 'helmet_admin', label: '안전모(관리자)', sortOrder: 5 },
  { key: 'belt', label: '안전벨트', sortOrder: 6 },
  { key: 'shoes', label: '안전화', sortOrder: 7 },
  { key: 'facility', label: '시설물', sortOrder: 8 }
];
function ppeItemList() {
  return (state.ppeItems && state.ppeItems.length) ? state.ppeItems : PPE_ITEMS_BASE;
}
function ppeSigOn(workerId, itemKey, dateKey) {
  return (state.ppeSigs || []).filter(function (s) {
    return s.workerId === workerId && s.itemKey === itemKey && s.date === dateKey;
  })[0] || null;
}
/* 보호구 지급 이력 — 그 품목을 마지막으로 받은 기록 (signed=true 중 가장 최근) */
function ppeGrantOf(workerId, itemKey) {
  var list = (state.ppeSigs || []).filter(function (s) {
    return s.workerId === workerId && s.itemKey === itemKey && s.signed;
  }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return list[0] || null;
}
/* 공도구 정렬 — 분류 순서(공도구 → 자율점검 → 소화기) · 엑셀 원본 순서(sort_order) · 이름 */
function sortTools() {
  state.sharedTools.sort(function (a, b) {
    var oa = ['공도구', '자율점검', '소화기'].indexOf(a.category);
    var ob = ['공도구', '자율점검', '소화기'].indexOf(b.category);
    if (oa !== ob) { return oa - ob; }
    if ((a.sortOrder || 9999) !== (b.sortOrder || 9999)) { return (a.sortOrder || 9999) - (b.sortOrder || 9999); }
    return a.name.localeCompare(b.name, 'ko');
  });
}
/* 보호구 서명지 대상 — 오늘 출근(출근·근무중·퇴근 기록 있음) 인원만.
   휴무(승인·대기)·조퇴(0공수 아님)·미출근(결근) 은 서명 대상에서 빠진다.
   (휴무자가 잘못 서명해 서명지를 못 쓰는 사고를 막기 위해 화면에서 체크 자체를 막는다) */
function ppeTargets(dateKey) {
  var out = { list: [], off: [], absent: [] };
  activePeople().forEach(function (p) {
    var lv = leaveOn(p, dateKey);
    var a = (p.attendance || {})[dateKey];
    if (lv) {
      out.off.push({ p: p, kind: 'leave', reason: lv.reason || '', status: lv.status });
      return;
    }
    if (!a || !a.in) {
      out.absent.push({ p: p, kind: 'absent', reason: '출근 기록 없음' });
      return;
    }
    out.list.push({ p: p, att: a });
  });
  out.list.sort(function (x, y) {
    var ta = x.p.teamId ? teamLabel(x.p.teamId) : '미배정';
    var tb = y.p.teamId ? teamLabel(y.p.teamId) : '미배정';
    if (ta !== tb) { return ta.localeCompare(tb, 'ko'); }
    return x.p.name.localeCompare(y.p.name, 'ko');
  });
  return out;
}
function adminName() { var p = me(); return p ? p.name : '관리자'; }
function findReport(tid, date) {
  return state.reports.filter(function (r) { return r.teamId === tid && r.date === date; })[0] || null;
}
function authorLabel(rep) {
  if (!rep) { return '-'; }
  return (rep.authorName || '알 수 없음') + ' (기술인)';
}
/* ---------- 작업일보 수정 권한 · 휴무자 자동 제외 (v40 · 2026-12-02) ----------
   · 작성자 본인(author_id, 없으면 author_name) 또는 관리자·팀장이 수정할 수 있다.
   · 휴무(leaves · 반려 제외)와 교육중 근태(attendance.work_type='edu')인 사람은
     그 날짜 작업일보의 작업 인원에서 자동으로 뺀다. */
function reportIsMine(rep, p) {
  var who = p || me();
  if (!rep || !who) { return false; }
  if (rep.authorId) { return rep.authorId === who.id; }
  return !!rep.authorName && rep.authorName === who.name;
}
function canEditReport(rep, p) {
  if (!rep) { return false; }
  if (canManage()) { return true; }
  return reportIsMine(rep, p);
}
/* 그 날짜 작업 인원에서 빼야 할 사람 — 휴무(반려 제외) · 교육중 */
function reportExcludedPeople(tid, k) {
  var date = k || todayKey();
  return teamMembers(tid).filter(function (x) {
    return !!leaveOn(x, date) || attTypeOf(x, date) === 'edu';
  }).map(function (x) {
    var lv = leaveOn(x, date);
    return { id: x.id, name: x.name, kind: lv ? 'leave' : 'edu', reason: (lv && lv.reason) || '' };
  });
}
function reportExcludedIds(tid, k) {
  return reportExcludedPeople(tid, k).map(function (x) { return x.id; });
}
function reportMemberIds(tid, k) {
  var ex = reportExcludedIds(tid, k);
  return teamMembers(tid).map(function (p) { return p.id; }).filter(function (id) { return ex.indexOf(id) < 0; });
}
function reportExcludedLabel(tid, k) {
  var list = reportExcludedPeople(tid, k);
  if (!list.length) { return ''; }
  var leave = list.filter(function (x) { return x.kind === 'leave'; }).map(function (x) { return x.name; });
  var edu = list.filter(function (x) { return x.kind === 'edu'; }).map(function (x) { return x.name; });
  var parts = [];
  if (leave.length) { parts.push('휴무자 ' + leave.length + '명'); }
  if (edu.length) { parts.push('교육중 ' + edu.length + '명'); }
  return parts.join(' · ') + ' 자동 제외' + (list.length ? ' (' + list.map(function (x) { return x.name; }).join(', ') + ')' : '');
}
function pollIsOpen(poll) {
  if (!poll || !poll.open) { return false; }
  if (poll.deadline) {
    var t = Date.parse(poll.deadline);
    if (!isNaN(t) && t < Date.now()) { return false; }
  }
  return true;
}
function latestPoll() {
  if (!state.polls.length) { return null; }
  return state.polls.slice().sort(function (a, b) {
    if (pollIsOpen(a) !== pollIsOpen(b)) { return pollIsOpen(a) ? -1 : 1; }
    return String(a.satKey) < String(b.satKey) ? 1 : -1;
  })[0];
}
function pollCounts(poll) {
  var ps = activePeople();
  var yes = 0, no = 0;
  ps.forEach(function (p) {
    var v = poll.votes[p.id];
    if (v === 'yes') { yes++; } else if (v === 'no') { no++; }
  });
  return { yes: yes, no: no, none: Math.max(0, ps.length - yes - no), total: ps.length };
}
/* 토요일 투표 — 조(팀)별 현황 : 조마다 출근/미출근/미응답 인원과 명단 */
function pollTeamGroups(poll) {
  var map = {}, out = [];
  activePeople().forEach(function (p) {
    var tid = (p.teamId && teamById(p.teamId)) ? p.teamId : '';
    if (!map[tid]) {
      map[tid] = { id: tid, name: tid ? teamLabel(tid) : '미배정', list: [], yes: 0, no: 0, none: 0 };
      out.push(map[tid]);
    }
    var v = (poll && poll.votes) ? (poll.votes[p.id] || '') : '';
    if (v !== 'yes' && v !== 'no') { v = ''; }
    map[tid].list.push({ p: p, vote: v });
    if (v === 'yes') { map[tid].yes++; } else if (v === 'no') { map[tid].no++; } else { map[tid].none++; }
  });
  var order = {};
  state.teams.forEach(function (t, i) { order[t.id] = i; });
  out.sort(function (a, b) {
    var oa = a.id ? (order[a.id] === undefined ? 90 : order[a.id]) : 99;
    var ob = b.id ? (order[b.id] === undefined ? 90 : order[b.id]) : 99;
    return oa - ob;
  });
  return out;
}
function avgByTeam() {
  return state.teams.map(function (t) {
    var m = teamMembers(t.id);
    return { id: t.id, name: t.name, count: m.length, avg: avgOf(m) };
  });
}
function fmtDeadline(iso) {
  if (!iso) { return '마감 없음'; }
  var t = Date.parse(iso);
  if (isNaN(t)) { return String(iso); }
  var p = kstParts(t);
  var k = keyOf(p);
  return shortDate(k) + '(' + wd(k) + ') ' + pad2(p.h) + ':' + pad2(p.mi);
}

/* =========================================================
   저장(쓰기) 도우미 — 실패하면 apiWrite 가 보관함에 넣고 재전송
   ========================================================= */
function patchWorker(id, fields, label) {
  return apiWrite({ m: 'PATCH', path: '/rest/v1/workers?id=' + sbEq(id), body: fields, prefer: 'return=minimal', label: label || '인원 저장' });
}
/* [필수] 개인정보 동의 기록 : 화면 상태 + DB(workers.privacy_agreed_at / privacy_version) */
function markPrivacyAgree(p) {
  if (!p) { return ''; }
  var at = new Date().toISOString();
  p.privacyAgreedAt = at;
  p.privacyVersion = PRIVACY_VERSION;
  patchWorker(p.id, { privacy_agreed_at: at, privacy_version: PRIVACY_VERSION }, '개인정보 동의 저장');
  return at;
}
/* [선택] 민감정보(현장 부상 이력) 동의 기록 : workers.sensitive_agreed_at */
function markSensitiveAgree(p) {
  if (!p) { return ''; }
  var at = new Date().toISOString();
  p.sensitiveAgreedAt = at;
  patchWorker(p.id, { sensitive_agreed_at: at }, '민감정보 동의 저장');
  return at;
}
/* ---------- 로그인 중복 등록 방지 ----------
   같은 (이름 · 생년월일 · 전화번호, 하이픈 무시) 이 이미 workers 에 있으면
   새 행을 INSERT 하지 않고 그 계정으로 로그인한다. (2026-11-27)
   결과: { row } 찾음 · { row: null } 없음 · { failed: true } 확인 못함(연결 실패) */
async function findWorkerInDb(name, birth, pd) {
  var r = await apiGet('/rest/v1/workers?select=id,name,birth_date,phone,status,is_admin,is_leader,created_at&name=' + sbEq(name));
  if (!r || !r.ok || !Array.isArray(r.data)) { return { row: null, failed: true }; }
  var hit = r.data.filter(function (w) {
    return String(w.birth_date || '') === String(birth || '') && phoneDigits(w.phone) === String(pd || '');
  });
  if (!hit.length) { return { row: null }; }
  /* 이미 중복된 행이 있으면 재직 중인 것 → 먼저 등록된 것 순서로 고른다 (행을 지우지는 않는다) */
  hit.sort(function (a, b) {
    var ra = (a.status === 'resigned') ? 1 : 0, rb = (b.status === 'resigned') ? 1 : 0;
    if (ra !== rb) { return ra - rb; }
    return String(a.created_at || '') < String(b.created_at || '') ? -1 : 1;
  });
  return { row: hit[0], dupes: hit };
}

/* ---------- 사전 등록 인원 연결 (2026-12-01) ----------
   관리자가 앱·DB 에 미리 넣어 둔 행(아직 로그인한 적 없음 = privacy_agreed_at 없음)을
   이름으로 찾아, 비어 있는 생년월일·전화번호만 본인 입력으로 채운 뒤 **그 행 그대로** 로그인시킨다.
   → 새 행을 INSERT 하지 않으므로 미리 찍어 둔 공수·휴무·단가·팀·권한이 그대로 남는다.
   결과: { row } 찾음 · { row: null } 없음 · { row: null, ambiguous: true } 이름이 겹침
         · { row: null, birthOnly: [...] } 이름·생년월일은 같은데 전화번호가 다름 · { failed: true } 확인 실패 */
async function findPreRegisteredWorker(name, birth, pd) {
  var r = await apiGet('/rest/v1/workers?select=*&name=' + sbEq(name));
  if (!r || !r.ok || !Array.isArray(r.data)) { return { row: null, failed: true }; }
  var pre = r.data.filter(function (w) {
    return w.status !== 'resigned' && !w.privacy_agreed_at;
  });
  var ok = pre.filter(function (w) {
    var wp = phoneDigits(w.phone), wb = String(w.birth_date || '');
    if (wp && wp !== String(pd || '')) { return false; }
    if (wb && wb !== String(birth || '')) { return false; }
    return true;
  });
  if (ok.length === 1) { return { row: ok[0] }; }
  if (ok.length > 1) {
    /* 이름이 겹칠 때는 전화번호까지 같은 한 명만 연결한다 */
    var byPhone = ok.filter(function (w) { return pd && phoneDigits(w.phone) === String(pd); });
    if (byPhone.length === 1) { return { row: byPhone[0] }; }
    return { row: null, ambiguous: true };
  }
  var birthOnly = pre.filter(function (w) {
    return String(w.birth_date || '') === String(birth || '') && phoneDigits(w.phone) && phoneDigits(w.phone) !== String(pd || '');
  });
  return { row: null, birthOnly: birthOnly };
}

function insertWorker(p, label) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/workers', prefer: 'return=minimal', label: label || '신규 인원 등록',
    body: {
      id: p.id, name: p.name, birth_date: p.birth || null, phone: p.phone || null,
      hire_date: p.hireDate || null,
      job_type: p.job || null, team_id: p.teamId || null, is_leader: p.role === 'leader',
      is_admin: !!p.admin, is_lifting: !!p.lifting, daily_rate: p.price || null, certs_json: p.certs || [],
      injury_has: !!p.injury.has, injury_date: p.injury.date || null, injury_note: p.injury.note || null,
      memo: p.memo || null, status: p.status || 'active',
      privacy_agreed_at: p.privacyAgreedAt || null, privacy_version: p.privacyVersion || null,
      sensitive_agreed_at: p.sensitiveAgreedAt || null
    }
  });
}
function saveAttendance(p, dateKey, label) {
  var a = p.attendance[dateKey];
  /* 유형만 있는 행(교육중)은 시간이 비어 있어도 남긴다 (v33) */
  if (!a || (!a.in && !a.out && !a.type)) {
    return apiWrite({
      m: 'DELETE', label: label || '근태 삭제',
      path: '/rest/v1/attendance?worker_id=' + sbEq(p.id) + '&work_date=' + sbEq(dateKey)
    });
  }
  return apiWrite({
    m: 'POST', path: '/rest/v1/attendance?on_conflict=worker_id,work_date',
    prefer: 'resolution=merge-duplicates,return=minimal', label: label || '근태 저장',
    body: {
      worker_id: p.id, work_date: dateKey,
      check_in: a.in ? toIso(dateKey, a.in) : null,
      check_out: a.out ? toIso(dateKey, a.out) : null,
      in_edited: !!a.inEdited, out_edited: !!a.outEdited,
      gongsu: gongsuOf(a),
      work_type: workTypeOk(a.type) ? a.type : null
    }
  });
}
/* 여러 인원 근태를 한 번에 upsert (관리자·팀장 공수 일괄 적용 · 200명도 요청 1회) */
function saveAttendanceBulk(rows, label) {
  if (!rows || !rows.length) { return Promise.resolve({ ok: true }); }
  return apiWrite({
    m: 'POST', path: '/rest/v1/attendance?on_conflict=worker_id,work_date',
    prefer: 'resolution=merge-duplicates,return=minimal', label: label || '공수 일괄 적용',
    body: rows
  });
}
/* 일괄 적용 프리셋 (관리자·팀장 인원별 출퇴근) */
var BULK_PRESETS = {
  early: { in: '05:00', out: '15:00', label: '조출(05:00~15:00)' },
  '1': { in: '07:00', out: '17:00', label: '1공수(07:00~17:00)' },
  '1.5': { in: '07:00', out: '19:00', label: '1.5공수(07:00~19:00)' },
  '2': { in: '07:00', out: '21:00', label: '2공수(07:00~21:00)' },
  earlyout: { in: '07:00', out: '11:00', label: '조퇴(07:00~11:00)' }
};
/* 일괄 적용 체크 선택 (id → 1) · 새로고침해도 유지 */
var bulkSel = {};
function leaveWriteBody(p, l) {
  var st = l.status || 'pending';
  var body = {
    id: l.id, worker_id: p.id, leave_date: l.date, reason: l.reason || null,
    team_name: l.teamName || null, report_to: l.reportTo || null, status: st
  };
  if (st !== 'pending') {
    body.decided_at = l.decidedAt || new Date().toISOString();
    body.decided_by = l.decidedBy || null;
  }
  if (st === 'rejected') { body.reject_reason = l.rejectReason || null; }
  if (l.ackAt) { body.ack_at = l.ackAt; }
  if (l.ackBy) { body.ack_by = l.ackBy; }
  return body;
}
function insertLeave(p, l, label) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/leaves', prefer: 'return=minimal', label: label || '휴무 신청',
    body: leaveWriteBody(p, l)
  });
}
/* 여러 인원 휴무(0공수) 한 번에 등록 (공수 일괄 적용 · 휴무) */
function insertLeaveBulk(items) {
  if (!items || !items.length) { return Promise.resolve({ ok: true }); }
  var at = new Date().toISOString();
  return apiWrite({
    m: 'POST', path: '/rest/v1/leaves', prefer: 'return=minimal', label: '휴무 일괄 등록',
    body: items.map(function (x) {
      return {
        id: x.id, worker_id: x.workerId, leave_date: x.date, reason: x.reason || null,
        team_name: x.teamName || null, report_to: x.reportTo || null, status: 'approved',
        /* 관리자가 직접 만든 휴무는 바로 승인된 것 → 휴무 보고 알람이 다시 뜨지 않게 */
        ack_at: x.ackAt || at, ack_by: x.ackBy || null,
        decided_at: at, decided_by: x.ackBy || null
      };
    })
  });
}
/* 여러 인원 그 날짜 근태 한 번에 삭제 (휴무로 바꿀 때) */
function deleteAttendanceBulk(ids, dateKey) {
  if (!ids || !ids.length) { return Promise.resolve({ ok: true }); }
  return apiWrite({
    m: 'DELETE', label: '근태 일괄 삭제',
    path: '/rest/v1/attendance?work_date=' + sbEq(dateKey) + '&worker_id=in.(' + ids.join(',') + ')'
  });
}
function patchLeave(l) {
  var body = {
    leave_date: l.date, reason: l.reason || null, team_name: l.teamName || null, report_to: l.reportTo || null,
    status: l.status || 'pending'
  };
  if (l.status === 'pending') {
    body.decided_at = null; body.decided_by = null; body.reject_reason = null;   /* 정정해 다시 올린 신청은 대기로 */
  } else {
    body.decided_at = l.decidedAt || null;
    body.decided_by = l.decidedBy || null;
    body.reject_reason = l.status === 'rejected' ? (l.rejectReason || null) : null;
  }
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/leaves?id=' + sbEq(l.id), prefer: 'return=minimal', label: '휴무 정정',
    body: body
  });
}
function deleteLeave(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/leaves?id=' + sbEq(id), label: '휴무 취소' });
}
/* 휴무 승인 / 반려 — 화면 상태 + DB(leaves.status·decided_at·decided_by·reject_reason) */
function decideLeave(l, status, byId, reason) {
  var at = new Date().toISOString();
  l.status = status === 'rejected' ? 'rejected' : 'approved';
  l.decidedAt = at;
  l.decidedBy = byId || '';
  l.rejectReason = l.status === 'rejected' ? (reason || '') : '';
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/leaves?id=' + sbEq(l.id), prefer: 'return=minimal',
    label: l.status === 'approved' ? '휴무 승인' : '휴무 반려',
    body: {
      status: l.status, decided_at: at, decided_by: byId || null,
      reject_reason: l.status === 'rejected' ? (reason || null) : null
    }
  });
}

/* ---------- 휴무 날짜(leave_date)만 관리자가 바로 수정 (2026-12-02 · pcw-site-v37) ----------
   · 잘못 등록한 휴무의 날짜를 관리자·팀장 화면에서 고친다.
   · INSERT 가 아니라 PATCH 만 하므로 leaves 의 푸시 트리거(trg_push_leave = AFTER INSERT → pg_net → send-push)를
     타지 않는다. 새 행을 만들지 않으니 관리자·팀장 기기에 휴무 알람이 다시 가지 않는다.
   · 승인 상태·사유·보고 대상은 건드리지 않고 leave_date 한 칸만 보낸다.
   · 총원·휴무·출력·공수는 모두 p.leaves[].date 로 그때그때 계산하므로 render() 한 번이면 화면이 맞는다. */
function leaveDateDup(p, l, k) {
  return (p.leaves || []).filter(function (x) {
    if (x === l || x.id === l.id) { return false; }
    return x.date === k && (x.status || 'pending') !== 'rejected';
  })[0] || null;
}
function moveLeaveDate(p, l, k) {
  var before = l.date;
  l.date = k;                       /* 화면은 먼저 새 날짜로 */
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/leaves?id=' + sbEq(l.id), prefer: 'return=minimal',
    label: '휴무 날짜 수정', body: { leave_date: k }
  }).then(function (r) {
    /* 권한·형식 오류만 되돌린다. 끊김(retry·network)은 보관함에 들어가 다음 접속에 다시 보내진다 */
    if (!r.ok && !r.retry && !r.network) { l.date = before; }
    return r;
  });
}

/* ---------- 조퇴 신청 (early_leaves · 2026-11-26 추가 · 날짜 선택 2026-11-27) ----------
   휴무(0공수)와 섞이지 않도록 별도 테이블. 신청하면 그 날 근태를 start~end 로 바꿔
   공수를 반영하고, 관리자가 반려하면 신청 전 상태(out 비움)로 되돌린다. */
function earlyLeaveById(p, id) {
  return (p.earlyLeaves || []).filter(function (e) { return e.id === id; })[0] || null;
}
function earlyLeaveOn(p, k) {
  return (p.earlyLeaves || []).filter(function (e) { return e.date === k && e.status !== 'rejected'; })[0] || null;
}
function earlyHours(inHM, outHM) {
  if (!inHM || !outHM) { return 0; }
  var a = minFromHM(inHM), b = minFromHM(outHM);
  if (isNaN(a) || isNaN(b) || b <= a) { return 0; }
  var lunch = Math.max(0, Math.min(b, 13 * 60) - Math.max(a, 11 * 60)) / 60;
  var h = (b - a) / 60 - lunch;
  return Math.round(h * 100) / 100;
}
function earlyHoursLabel(inHM, outHM) {
  var h = earlyHours(inHM, outHM);
  var n = Math.round(h * 10) / 10;
  return (n % 1 === 0 ? String(n) : n.toFixed(1)) + '시간';
}
function earlyLeaveWriteBody(p, e) {
  var st = e.status || 'pending';
  var body = {
    id: e.id, worker_id: p.id, work_date: e.date,
    start_time: e.start, end_time: e.end,
    gongsu: (e.gongsu === null || e.gongsu === undefined) ? calcGongsu(e.start, e.end) : e.gongsu,
    reason: e.reason || null, reported_to: e.reportTo || null, status: st
  };
  if (st !== 'pending') {
    body.decided_at = e.decidedAt || new Date().toISOString();
    body.decided_by = e.decidedBy || null;
  }
  if (st === 'rejected') { body.reject_reason = e.rejectReason || null; }
  if (e.ackAt) { body.ack_at = e.ackAt; }
  if (e.ackBy) { body.ack_by = e.ackBy; }
  return body;
}
function insertEarlyLeave(p, e, label) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/early_leaves', prefer: 'return=minimal', label: label || '조퇴 신청',
    body: earlyLeaveWriteBody(p, e)
  });
}
function patchEarlyLeave(p, e, label) {
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/early_leaves?id=' + sbEq(e.id), prefer: 'return=minimal',
    label: label || '조퇴 신청 수정', body: earlyLeaveWriteBody(p, e)
  });
}
function deleteEarlyLeave(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/early_leaves?id=' + sbEq(id), label: '조퇴 신청 취소' });
}
/* 조퇴 신청 → 오늘 근태 반영 : 출근은 실제 찍은 시각(없으면 신청 시작), 퇴근은 신청 종료 */
function applyEarlyLeaveAttendance(p, e) {
  var k = e.date;
  var a = (p.attendance || {})[k];
  var inHM = (a && a.in) ? a.in : e.start;
  p.attendance[k] = { in: inHM, out: e.end, inEdited: !!(a && a.inEdited), outEdited: !!(a && a.outEdited) };
  return saveAttendance(p, k, '조퇴 근태 반영');
}
/* 반려·취소 → 근태 원복 : 신청이 넣은 퇴근 시각이면 비운다 (그 사이 실제 퇴근했으면 그대로 둔다) */
function revertEarlyLeaveAttendance(p, e) {
  var k = e.date;
  var a = (p.attendance || {})[k];
  if (!a || !a.in || !a.out) { return null; }
  if (a.out !== e.end) { return null; }
  a.out = '';
  a.outEdited = false;
  return saveAttendance(p, k, '조퇴 취소로 근태 원복');
}
/* 승인 / 반려 — 화면 상태 + DB(early_leaves.status·decided_at·decided_by·reject_reason) */
function decideEarlyLeave(p, e, status, byId, reason) {
  var at = new Date().toISOString();
  e.status = status === 'rejected' ? 'rejected' : 'approved';
  e.decidedAt = at;
  e.decidedBy = byId || '';
  e.rejectReason = e.status === 'rejected' ? (reason || '') : '';
  if (e.status === 'rejected') { revertEarlyLeaveAttendance(p, e); }
  else { applyEarlyLeaveAttendance(p, e); }
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/early_leaves?id=' + sbEq(e.id), prefer: 'return=minimal',
    label: e.status === 'approved' ? '조퇴 승인' : '조퇴 반려',
    body: {
      status: e.status, decided_at: at, decided_by: byId || null,
      reject_reason: e.status === 'rejected' ? (reason || null) : null
    }
  });
}
/* 관리자 확인 완료 — early_leaves.ack_at / ack_by */
function ackEarlyLeaves(ids, byId) {
  if (!ids || !ids.length) { return null; }
  var at = new Date().toISOString();
  ids.forEach(function (id) {
    state.people.forEach(function (p) {
      (p.earlyLeaves || []).forEach(function (e) {
        if (e.id === id) { e.ackAt = at; e.ackBy = byId || ''; }
      });
    });
    leaveAlarm.dismissed[id] = 1;
  });
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/early_leaves?id=in.(' + ids.join(',') + ')',
    prefer: 'return=minimal', label: '조퇴 확인',
    body: { ack_at: at, ack_by: byId || null }
  });
}

/* ---------- 휴무 보고 알람 (관리자) ----------
   leaves.ack_at 이 비어 있는 행 = 관리자가 아직 확인하지 않은 휴무 보고
   - dismissed : 이번 세션에서 닫아 둔 행 (새 행이 올라오면 다시 뜨다)
   - notified  : OS 알림을 이미 보낸 행                                             */
var leaveAlarm = { dismissed: {}, notified: {} };
var leaveAlarmOpenIds = null;

function unackedLeaves() {
  var out = [];
  state.people.forEach(function (p) {
    (p.leaves || []).forEach(function (l) {
      if (l.ackAt) { return; }
      if (l.status === 'approved' || l.status === 'rejected') { return; }   /* 이미 승인·반려된 건은 알람에서 뺀다 */
      out.push({
        kind: 'leave',
        id: l.id, name: p.name, workerId: p.id, date: l.date,
        status: l.status || 'pending',
        teamName: l.teamName || (p.teamId ? teamLabel(p.teamId) : '미배정'),
        reason: l.reason || '', reportTo: l.reportTo || '', at: l.at || ''
      });
    });
  });
  out.sort(function (a, b) {
    if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
    return a.name.localeCompare(b.name, 'ko');
  });
  return out;
}

/* 미확인 조퇴 보고 (early_leaves.ack_at IS NULL · 승인/반려된 건 제외) */
function unackedEarlyLeaves() {
  var out = [];
  state.people.forEach(function (p) {
    (p.earlyLeaves || []).forEach(function (e) {
      if (e.ackAt) { return; }
      if (e.status === 'approved' || e.status === 'rejected') { return; }
      out.push({
        kind: 'early',
        id: e.id, name: p.name, workerId: p.id, date: e.date,
        status: e.status || 'pending',
        teamName: p.teamId ? teamLabel(p.teamId) : '미배정',
        start: e.start, end: e.end,
        hours: earlyHoursLabel(e.start, e.end),
        gongsu: (e.gongsu === null || e.gongsu === undefined) ? calcGongsu(e.start, e.end) : (+e.gongsu || 0),
        reason: e.reason || '', reportTo: e.reportTo || '', at: e.at || ''
      });
    });
  });
  return out;
}
/* 알람에 한 번에 띄울 휴무 + 조퇴 (날짜 → 이름 순) */
function unackedReports() {
  var all = unackedLeaves().concat(unackedEarlyLeaves());
  all.sort(function (a, b) {
    if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
    if ((a.kind || '') !== (b.kind || '')) { return a.kind === 'leave' ? -1 : 1; }
    return a.name.localeCompare(b.name, 'ko');
  });
  return all;
}

/* 관리자 확인 완료 — leaves.ack_at / ack_by 저장 + 화면 상태도 갱신 */
function ackLeaves(ids, byId) {
  if (!ids || !ids.length) { return null; }
  var at = new Date().toISOString();
  ids.forEach(function (id) {
    state.people.forEach(function (p) {
      (p.leaves || []).forEach(function (l) {
        if (l.id === id) { l.ackAt = at; l.ackBy = byId || ''; }
      });
    });
    leaveAlarm.dismissed[id] = 1;
  });
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/leaves?id=in.(' + ids.join(',') + ')',
    prefer: 'return=minimal', label: '휴무 확인',
    body: { ack_at: at, ack_by: byId || null }
  });
}
function insertReport(rep) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/daily_reports', prefer: 'return=minimal', label: '작업일보 제출',
    body: {
      id: rep.id, report_date: rep.date, team_id: rep.teamId || null, team_name: rep.teamName || null,
      author_name: rep.authorName || null, author_id: rep.authorId || null,
      member_names_json: rep.memberNames || [],
      location: rep.location || null, work_time: (rep.timeFrom || '') + ' ~ ' + (rep.timeTo || ''),
      content: rep.content || null, special_note: rep.note || null
    }
  });
}
function patchReport(rep) {
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/daily_reports?id=' + sbEq(rep.id), prefer: 'return=minimal', label: '작업일보 수정',
    body: {
      team_name: rep.teamName || null, author_name: rep.authorName || null,
      member_names_json: rep.memberNames || [], location: rep.location || null,
      work_time: (rep.timeFrom || '') + ' ~ ' + (rep.timeTo || ''),
      content: rep.content || null, special_note: rep.note || null,
      updated_at: new Date().toISOString(), updated_by: rep.updatedBy || rep.authorName || null
    }
  });
}
function insertNotice(n) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/notices', prefer: 'return=minimal', label: '공지 등록',
    body: { id: n.id, title: n.title, body: n.body || null, author_name: n.author || null, is_pinned: !!n.pinned }
  });
}
function insertPollDb(poll) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/saturday_polls', prefer: 'return=minimal', label: '토요일 조사 등록',
    body: { id: poll.id, poll_date: poll.satKey, title: poll.title, deadline: poll.deadline || null, is_active: true }
  });
}
function closePollDb(id) {
  return apiWrite({ m: 'PATCH', path: '/rest/v1/saturday_polls?id=' + sbEq(id), body: { is_active: false }, prefer: 'return=minimal', label: '조사 마감' });
}
function saveVote(pollId, workerId, answer) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/saturday_responses?on_conflict=poll_id,worker_id',
    prefer: 'resolution=merge-duplicates,return=minimal', label: '토요일 응답',
    body: { poll_id: pollId, worker_id: workerId, answer: answer }
  });
}
function insertDocument(doc) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/documents', prefer: 'return=minimal', label: 'PDF 등록',
    body: {
      id: doc.id, doc_type: doc.type, title: doc.title || doc.name,
      file_name: doc.name, file_url: doc.url, storage_path: doc.path, uploaded_by: doc.by || null
    }
  });
}
/* ---------- 일정 달력 ---------- */
function insertScheduleDb(s) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/schedules', prefer: 'return=minimal', label: '일정 등록',
    body: {
      id: s.id, sched_date: s.date, title: s.title, time_text: s.time || null, memo: s.memo || null,
      created_by: s.by || null,
      target_ids: s.targetIds || [], target_names: s.targetNames || []
    }
  });
}
function patchScheduleDb(s) {
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/schedules?id=' + sbEq(s.id), prefer: 'return=minimal', label: '일정 수정',
    body: {
      sched_date: s.date, title: s.title, time_text: s.time || null, memo: s.memo || null,
      target_ids: s.targetIds || [], target_names: s.targetNames || []
    }
  });
}
function deleteScheduleDb(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/schedules?id=' + sbEq(id), label: '일정 삭제' });
}
function schedulesOn(dateKey) {
  return (state.schedules || []).filter(function (s) { return s.date === dateKey; });
}
function schedMonthCount(mk) {
  return (state.schedules || []).filter(function (s) { return String(s.date).slice(0, 7) === mk; }).length;
}
function schedSort(a, b) {
  var am = /^\s*(\d{1,2}:\d{2})/.exec(a.time || ''), bm = /^\s*(\d{1,2}:\d{2})/.exec(b.time || '');
  if (am && bm && am[1] !== bm[1]) { return minFromHM(am[1]) - minFromHM(bm[1]); }
  if (am && !bm) { return -1; }
  if (!am && bm) { return 1; }
  return String(a.title).localeCompare(String(b.title), 'ko');
}
function schedById(id) {
  return (state.schedules || []).filter(function (s) { return s.id === id; })[0] || null;
}
/* ---------- 일정 대상자 (v50) ---------- */
function schedTargetIds(s) { return (s && Array.isArray(s.targetIds)) ? s.targetIds : []; }
function schedIsAll(s) { return schedTargetIds(s).length === 0; }
function schedIsMine(s) {
  var p = me();
  return !!(p && schedTargetIds(s).indexOf(p.id) >= 0);
}
/* 화면 표시용 이름 — 저장해 둔 이름 스냅샷 + 지금 이름 */
function schedTargetLabels(s) {
  var ids = schedTargetIds(s);
  if (!ids.length) { return []; }
  return ids.map(function (id, i) {
    var p = personById(id);
    return (p && p.name) || (Array.isArray(s.targetNames) ? s.targetNames[i] : '') || '이름 없음';
  });
}
function schedTargetText(s) {
  var names = schedTargetLabels(s);
  if (!names.length) { return '전체'; }
  if (names.length <= 2) { return names.join(', '); }
  return names[0] + ' 외 ' + (names.length - 1) + '명';
}
/* 나에게 온 일정 — 오늘 이후 (오늘 포함) */
function myUpcomingSchedules(fromKey) {
  var k = fromKey || todayKey();
  return (state.schedules || []).filter(function (s) { return s.date >= k && schedIsMine(s); })
    .sort(function (a, b) { if (a.date !== b.date) { return a.date < b.date ? -1 : 1; } return schedSort(a, b); });
}
function mySchedulesOn(k) {
  return (state.schedules || []).filter(function (s) { return s.date === k && schedIsMine(s); });
}
function schedShiftMonth(n) {
  var mk = shiftMonth(state.ui.schedMonth || todayKey().slice(0, 7), n);
  var day = parseInt(String(state.ui.schedDate || todayKey()).split('-')[2], 10) || 1;
  var last = new Date(parseInt(mk.slice(0, 4), 10), parseInt(mk.slice(5, 7), 10), 0).getDate();
  state.ui.schedMonth = mk;
  state.ui.schedDate = mk + '-' + pad2(Math.min(day, last));
  if (state.ui.schedSheet) { openSchedSheet(); return; }
  render();
}
function deleteDocument(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/documents?id=' + sbEq(id), label: 'PDF 삭제' });
}
/* ---------- 자료실 (site_resources · v40) ---------- */
function insertResourceDb(r) {
  return apiWrite({
    m: 'POST', path: '/rest/v1/site_resources', prefer: 'return=minimal', label: '자료 등록',
    body: {
      id: r.id, title: r.title, category: r.category || 'info', description: r.description || null,
      file_name: r.fileName || null, file_url: r.url || null, storage_path: r.path || null,
      file_type: r.fileType || null, file_size: r.fileSize || null, uploaded_by: r.by || null
    }
  });
}
function deleteResourceDb(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/site_resources?id=' + sbEq(id), label: '자료 삭제' });
}
/* 자료 이름(제목)만 변경 — 파일 · 분류 · 설명은 그대로 (2026-12-03 v44) */
function renameResourceDb(id, title) {
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/site_resources?id=' + sbEq(id), prefer: 'return=minimal',
    label: '자료 이름 변경', body: { title: title }
  });
}
function insertTeam(name) {
  var t = { id: uuid(), name: name, leaderId: null };
  apiWrite({ m: 'POST', path: '/rest/v1/teams', prefer: 'return=minimal', label: '조 만들기', body: { id: t.id, name: name } });
  return t;
}
/* 조 이름 변경 · 조 삭제 (2026-12-01) */
function renameTeamDb(id, name) {
  return apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(id), body: { name: name }, prefer: 'return=minimal', label: '조 이름 변경' });
}
function deleteTeamDb(id) {
  return apiWrite({ m: 'DELETE', path: '/rest/v1/teams?id=' + sbEq(id), prefer: 'return=minimal', label: '조 삭제' });
}
/* 작업일보 제출 제외 켜기/끄기 — 같은 값으로 바꿀 조는 한 번에 (v50) */
function setTeamSkipReportDb(ids, skip) {
  var list = (ids || []).filter(Boolean);
  if (!list.length) { return null; }
  return apiWrite({
    m: 'PATCH', path: '/rest/v1/teams?id=in.(' + list.join(',') + ')',
    body: { skip_daily_report: !!skip }, prefer: 'return=minimal', label: '일보 제외 설정'
  });
}
/* 조 삭제 시 조원 전원을 한 번에 미배정으로 — 요청 1회 */
function clearTeamMembersDb(teamId) {
  return apiWrite({ m: 'PATCH', path: '/rest/v1/workers?team_id=' + sbEq(teamId), body: { team_id: null }, prefer: 'return=minimal', label: '조원 미배정' });
}
/* ---------- 인원 선택 목록 정렬 (2026-12-01)
   팀 이름 가나다 → 이름 가나다 · 팀 미지정은 맨 뒤 (휴무 대리 등록 · 조원 추가 선택) */
function pickTeamName(p) {
  var t = (p && p.teamId) ? teamById(p.teamId) : null;
  return t ? t.name : '';
}
function pickSort(a, b) {
  var ta = pickTeamName(a), tb = pickTeamName(b);
  if (!ta !== !tb) { return ta ? -1 : 1; }
  var c = ta.localeCompare(tb, 'ko');
  if (c) { return c; }
  return String(a.name).localeCompare(String(b.name), 'ko');
}
function pickLabel(p) {
  return teamLabel(p && p.teamId) + ' / ' + ((p && p.name) || '');
}
