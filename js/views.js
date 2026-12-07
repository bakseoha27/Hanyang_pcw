/* =========================================================
   화면 렌더링
   ========================================================= */
var ADMIN_TABS = [['dash', '전체 현황', '📊'], ['teams', '팀·조', '🧩'], ['reports', '작업일보함', '📥'], ['docs', '현장자료', '📁'], ['resources', '자료실', '📚']];
/* 팀장 화면 — 현장자료(위험성평가·시방서)는 관리자만 올리므로 탭을 빼서 단순하게 (v41) */
var MANAGER_TABS = [['dash', '전체 현황', '📊'], ['teams', '팀·조', '🧩'], ['reports', '작업일보함', '📥'], ['resources', '자료실', '📚']];
/* 양중 모드 — PC 에서는 상단 탭, 모바일에서는 하단 탭 4개 */
var LIFTING_TABS = [['all', '전체보기', '🏗️'], ['forklift', '지게차일정', '🚜'], ['orders', '자재주문내역', '📦'], ['tools', '공도구리스트', '🧰']];
var TABS = {
  worker: [['home', '근태', '🕒'], ['contacts', '연락처', '📒'], ['lifting', '양중', '🏗️'], ['resources', '자료', '📚'], ['report', '작업일보', '📝']],
  lifting: LIFTING_TABS,
  admin: ADMIN_TABS,
  manager: MANAGER_TABS
};
/* 화면 역할별로 기억하는 탭 키 */
function tabKeyOf(role) {
  if (role === 'worker') { return 'workerTab'; }
  if (role === 'lifting') { return 'liftingTab'; }
  return 'adminTab';
}

function render() {
  if (!state.ready) {
    $('#topbar').innerHTML = '<div class="tb-row">' + topBrandHTML() + '</div>';
    $('#screen').className = 'screen-loading';
    $('#screen').innerHTML = '<div class="card" style="margin:14px 0"><div class="empty"><span class="e-ic">⏳</span>현장 데이터를 불러오는 중입니다…</div></div>';
    $('#tabbar').innerHTML = '';
    renderSync();
    return;
  }
  if (!state.auth || !me()) {
    renderLoginTop();
    $('#screen').className = 'screen-guest';
    $('#screen').innerHTML = loginView();
    $('#tabbar').innerHTML = '';
    renderSync();
    resetScrollOnce('login');
    return;
  }
  if (state.role === 'admin' && !canAdmin()) { state.role = canManage() ? 'manager' : 'worker'; }
  if (state.role === 'manager' && !canManage()) { state.role = 'worker'; }
  if (state.role === 'lifting' && !canLifting()) { state.role = 'worker'; }

  renderTop();
  var key = tabKeyOf(state.role);
  var valid = TABS[state.role].map(function (t) { return t[0]; });
  if (valid.indexOf(state.ui[key]) < 0) { state.ui[key] = valid[0]; }
  var html = state.role === 'worker' ? workerView() : (state.role === 'lifting' ? liftingView() : adminView());
  /* 화면 폭 기준 (PC 최적화용) — 모바일은 이 클래스로 달라지는 것이 없다 */
  $('#screen').className = state.role === 'worker' ? 'screen-worker' : (state.role === 'lifting' ? 'screen-admin screen-lift' : 'screen-admin');
  $('#screen').innerHTML = html;
  renderTabs();
  renderSync();
  applyNameFilters();
  /* 자료실 카드 — 아직 썸네일이 없는 PDF 는 pdf.js 로 첫 페이지를 그린다 (v42) */
  if (typeof resThumbHydrate === 'function') { resThumbHydrate(); }
  resetScrollOnce(state.role + ':' + state.ui[key]);
  /* 관리자·팀장 : 아직 확인하지 않은 휴무 보고가 있으면 알람 시트를 띄운다 (진입 · 20초 자동 새로고침 공통) */
  if (state.role !== 'worker' && canManage()) { setTimeout(maybeShowLeaveAlarm, 120); }
}

var lastViewKey = null;
function resetScrollOnce(k) {
  if (lastViewKey === k) { return; }
  lastViewKey = k;
  try { window.scrollTo(0, 0); } catch (e) { /* noop */ }
}

/* ---------- 연결 상태 줄 ---------- */
function renderSync() {
  var el = $('#syncbar');
  if (!el) { return; }
  var n = outboxCount();
  var s = state.sync || {};
  var cls = 'syncbar';
  var text = '';
  if (s.phase === 'loading') { cls += ' load'; text = '☁️ Supabase 연결 중…'; }
  else if (s.phase === 'cache') { cls += ' warn'; text = '⚠️ 연결 끊김 · 저장된 화면 (' + (n ? '저장 대기 ' + n + '건' : '전송 대기 없음') + ')'; }
  else if (s.phase === 'err') { cls += ' bad'; text = '⚠️ 서버에 저장하지 못했어요 · 다시 시도 중 (' + (n ? n + '건 대기' : s.err || '') + ')'; }
  else if (n) { cls += ' warn'; text = '📤 저장 대기 ' + n + '건 · 연결되면 자동 전송됩니다'; }
  else { cls += ' ok'; text = '☁️ Supabase 연결됨' + (s.at ? ' · ' + kstHM(s.at) + ' 동기화' : ''); }
  el.className = cls;
  el.innerHTML = '<button class="sync-btn" data-act="refreshNow">' + text + ' <span class="sync-ic">⟳</span></button>';
}

function topBrandHTML() {
  return '<div class="brand"><div class="brand-mark">한</div><div>' +
    '<div class="brand-title">한양 pcw팀</div>' +
    '<div class="brand-sub">한양이엔지(주) PCW · ' + shortDate(todayKey()) + ' (' + wd(todayKey()) + ')</div>' +
    '</div></div>';
}

function renderLoginTop() {
  $('#topbar').innerHTML = '<div class="tb-row">' + topBrandHTML() + '</div>';
}

function renderTop() {
  var p = me();
  if (!p) { renderLoginTop(); return; }
  /* 역할 전환 : 헤더 우측(⚙️ 왼쪽)의 컴팩트 버튼 한 개 + 선택 메뉴
     - 관리자 계정 : 관리자 | 팀장 | 기술인
     - 실제 팀장   : 팀장 | 기술인
     - 일반 기술인 : 버튼 없음 */
  var pairs = roleChoices(p);
  var roleChip = '';
  if (pairs.length > 1) {
    var cur = pairs.filter(function (x) { return x[0] === state.role; })[0] || pairs[0];
    roleChip = '<button class="role-chip" data-act="roleMenu" aria-label="화면 전환 · 지금 ' + cur[1] + '">' +
      '<span class="rc-lab">' + cur[1] + '</span><span class="rc-car">▾</span></button>';
  }
  /* PC(≥900px)에서는 탭을 상단 바 가운데로 옮기고 로그아웃을 오른쪽에 둔다.
     모바일에서는 .tb-tabs · .tb-logout 이 숨겨져 지금 그대로다. */
  $('#topbar').innerHTML =
    '<div class="tb-row">' +
    topBrandHTML() +
    '<div class="tb-tabs" id="tabsTop"></div>' +
    '<div class="tb-btns">' +
    roleChip +
    '<button class="tb-ic" data-act="openSettings" title="내 정보" aria-label="내 정보">⚙️</button>' +
    '<button class="tb-ic tb-logout" data-act="logout" title="로그아웃" aria-label="로그아웃">로그아웃</button>' +
    '</div>' +
    '</div>';
}

/* 지금 계정이 고를 수 있는 화면 목록 [역할키, 표시이름, 설명] */
function roleChoices(p) {
  if (!p) { return []; }
  var liftOpt = ['lifting', '양중', '반입·지게차·자재·공도구·보호구 서명 (단가 없음)'];
  if (p.admin) {
    return [['admin', '관리자', '모든 기능 · 단가 · 권한 · 암호'],
      ['manager', '팀장', '현황 · 일보 · 일정 · 공수표 (단가 제외)'],
      liftOpt,
      ['worker', '기술인', '내 근태 · 작업일보 · 자료 · 내 정보']];
  }
  if (p.lifting && p.role === 'leader') {
    return [['manager', '팀장', '현황 · 일보 · 일정 · 공수표 (단가 제외)'],
      liftOpt,
      ['worker', '기술인', '내 근태 · 작업일보 · 자료 · 내 정보']];
  }
  if (p.lifting) {
    return [liftOpt,
      ['worker', '기술인', '내 근태 · 작업일보 · 자료 · 내 정보']];
  }
  if (p.role === 'leader') {
    return [['manager', '팀장', '현황 · 일보 · 일정 · 공수표 (단가 제외)'],
      ['worker', '기술인', '내 근태 · 작업일보 · 자료 · 내 정보']];
  }
  return [];
}

function openRoleMenu() {
  var p = me();
  var list = roleChoices(p);
  if (list.length < 2) { return; }
  var body = '<div class="muted" style="margin:-4px 0 10px">보고 싶은 화면을 골라 주세요. 고른 화면은 앱을 다시 열어도 유지됩니다.</div>' +
    '<div class="role-list">' + list.map(function (x) {
      var on = state.role === x[0];
      return '<button class="role-opt' + (on ? ' on' : '') + '" data-act="role" data-role="' + x[0] + '">' +
        '<span class="ro-main"><span class="ro-t">' + x[1] + '</span><span class="ro-s">' + x[2] + '</span></span>' +
        '<span class="ro-ck">' + (on ? '✓' : '') + '</span></button>';
    }).join('') + '</div>';
  openSheet('화면 전환', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

function renderTabs() {
  var list = TABS[state.role];
  var key = tabKeyOf(state.role);
  var cur = state.ui[key];
  var html = list.map(function (t) {
    var on = cur === t[0] ? ' active' : '';
    return '<button class="tab' + on + '" data-act="tab" data-tab="' + t[0] + '">' +
      '<span class="ic">' + t[2] + '</span><span class="lb">' + t[1] + '</span></button>';
  }).join('');
  $('#tabbar').innerHTML = html;
  /* PC 상단 바의 탭 (모바일에서는 CSS 로 숨김) */
  var top = document.getElementById('tabsTop');
  if (top) { top.innerHTML = html; }
}

/* =========================================================
   이름 검색 · 공수 일괄 적용 (관리자·팀장 200명 규모)
   ========================================================= */
var NAME_LISTS = ['dash', 'gongsu', 'teams', 'contacts', 'orders', 'resources'];
function normNameQ(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
function nameQuery(key) { return normNameQ(state.ui['q_' + key]); }
function nameSearchHTML(key, ph) {
  var v = state.ui['q_' + key] || '';
  return '<div class="name-search">' +
    '<span class="ns-ic">🔍</span>' +
    '<input class="ns-in" data-search="' + key + '" value="' + esc(v) + '" placeholder="' +
    (ph || '이름 검색...') + '" autocomplete="off" inputmode="search" aria-label="이름 검색">' +
    '<button class="ns-clr' + (v ? '' : ' hide') + '" data-act="searchClear" data-search="' + key + '" aria-label="검색어 지우기">×</button>' +
    '</div>';
}
function applyNameFilters() {
  NAME_LISTS.forEach(function (key) {
    var q = nameQuery(key);
    var box = document.querySelector('[data-list="' + key + '"]');
    if (!box) { return; }
    var items = box.querySelectorAll('[data-name]');
    var shown = 0;
    Array.prototype.forEach.call(items, function (el) {
      var hit = !q || normNameQ(el.getAttribute('data-name')).indexOf(q) >= 0;
      el.classList.toggle('q-hide', !hit);
      if (hit) { shown++; }
    });
    /* 팀·조 카드 : 조원이 모두 걸러지면 카드도 숨김 */
    var cards = box.querySelectorAll('[data-teamcard]');
    Array.prototype.forEach.call(cards, function (card) {
      var chips = card.querySelectorAll('.chips [data-name]');
      if (!chips.length) { return; }
      var any = Array.prototype.some.call(chips, function (c) { return !c.classList.contains('q-hide'); });
      card.classList.toggle('q-hide', !!q && !any);
    });
    /* 한달 공수표 : 이름 열만 남기고 계(합계) 다시 계산 */
    var table = box.querySelector('table.gs-table');
    if (table) { filterGsTable(table, q); shown = table.querySelectorAll('thead th[data-name]:not(.q-hide)').length || (q ? 0 : items.length); }
    var empty = box.querySelector('.q-empty');
    if (empty) { empty.classList.toggle('hide', !q || shown > 0); }
    var cnt = document.querySelector('[data-count="' + key + '"]');
    if (cnt) {
      var unit = key === 'resources' ? '건' : '명';
      cnt.textContent = q ? shown + unit + ' 표시 / 전체 ' + items.length + unit : items.length + unit;
    }
  });
  /* 자재주문내역 — 품목이 모두 걸러진 날짜 칸은 통째로 숨기고, 다 걸러지면 안내 */
  var obox = document.querySelector('[data-list="orders"]');
  if (obox) {
    var oq = nameQuery('orders'), ototal = 0;
    Array.prototype.forEach.call(obox.querySelectorAll('.ord-day'), function (day) {
      var any = 0;
      Array.prototype.forEach.call(day.querySelectorAll('.ord-card'), function (card) {
        if (!card.classList.contains('q-hide')) { any++; }
      });
      day.classList.toggle('q-hide', !any);
      ototal += any;
    });
    var oempty = obox.querySelector('[data-empty="orders"]');
    if (oempty) { oempty.classList.toggle('hide', !oq || ototal > 0); }
  }
  syncBulkUI();
}
function filterGsTable(table, q) {
  var head = table.querySelector('thead tr');
  if (!head) { return; }
  var ths = Array.prototype.slice.call(head.querySelectorAll('th[data-name]'));
  var show = ths.map(function (th) { return !q || normNameQ(th.getAttribute('data-name')).indexOf(q) >= 0; });
  ths.forEach(function (th, i) { th.classList.toggle('q-hide', !show[i]); });
  var rows = table.querySelectorAll('tbody tr');
  Array.prototype.forEach.call(rows, function (tr) {
    var cells = tr.children;
    show.forEach(function (on, i) { if (cells[i + 1]) { cells[i + 1].classList.toggle('q-hide', !on); } });
    var last = cells[cells.length - 1];
    if (!last) { return; }
    var sum = 0, any = false;
    for (var i = 1; i < cells.length - 1; i++) {
      if (cells[i].classList.contains('q-hide')) { continue; }
      var v = parseFloat(cells[i].getAttribute('data-v'));
      if (!isNaN(v)) { sum += v; any = true; }
    }
    if (any) { last.textContent = sum ? fmtGs(Math.round(sum * 1000) / 1000) : '·'; }
  });
}
function syncBulkUI() {
  var n = Object.keys(bulkSel).length;
  var c = document.getElementById('bulkCnt');
  if (c) { c.textContent = n + '명 선택'; c.classList.toggle('hide', !n); }
  var box = document.querySelector('[data-list="dash"]');
  var chks = box ? box.querySelectorAll('.bulk-chk') : [];
  var vis = Array.prototype.filter.call(chks, function (x) {
    var row = x.closest('.p-row');
    return row && !row.classList.contains('q-hide');
  });
  var can = bulkChecksSelectable();
  var allOn = can.length > 0 && can.every(function (x) { return x.checked; });
  var b = document.getElementById('bulkAllBtn');
  if (b) { b.textContent = allOn ? '선택 해제' : '전체 선택'; }
  /* 인원별 출퇴근 줄의 [☑️ 전체 선택] — 아코디언을 열지 않아도 바로 선택/해제 */
  var q = document.getElementById('bulkQuickBtn');
  if (q) {
    var lab = q.querySelector('.fa-lab');
    if (lab) { lab.textContent = allOn ? '선택 해제' : '전체 선택'; }
    var cnt = q.querySelector('.fa-cnt');
    if (n && !allOn) {
      if (!cnt) { cnt = document.createElement('span'); cnt.className = 'fa-cnt'; q.appendChild(cnt); }
      cnt.textContent = String(n);
    } else if (cnt) { cnt.parentNode.removeChild(cnt); }
    q.classList.toggle('on', n > 0);
    q.setAttribute('aria-pressed', allOn ? 'true' : 'false');
  }
}
function bulkChecksVisible() {
  var box = document.querySelector('[data-list="dash"]');
  var chks = box ? box.querySelectorAll('.bulk-chk') : [];
  return Array.prototype.filter.call(chks, function (x) {
    var row = x.closest('.p-row');
    return row && !row.classList.contains('q-hide') && !row.classList.contains('q-off');
  });
}
/* 전체 선택 대상 — 지금 화면에 보이면서 그 날짜에 휴무·조퇴가 아닌 사람 (v45) */
function bulkChecksSelectable() {
  var date = bulkSelDate();
  return bulkChecksVisible().filter(function (c) {
    return !bulkOffReason(personById(c.getAttribute('data-id')), date);
  });
}
/* 공수 일괄 적용 날짜 — 입력값이 없으면 오늘 (v45) */
function bulkSelDate() {
  var inp = document.getElementById('bulkDate');
  var v = (inp && inp.value) || state.ui.bulkDate || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayKey();
}
/* 그 날짜에 휴무·조퇴면 이유 문자열, 아니면 '' (v45 — 전체 선택에서 자동 제외) */
function bulkOffReason(p, date) {
  if (!p) { return ''; }
  if (leaveOn(p, date)) { return '휴무'; }
  if (earlyLeaveOn(p, date)) { return '조퇴'; }
  if (attTypeOf(p, date) === 'leave') { return '휴무'; }
  return '';
}

/* 공수 일괄 적용 — 시간 선택창 항목
   값 형식: "p:시작|종료" (프리셋) · "leave" (휴무 0공수) · "support"/"shop" (지원·외부샵장 1공수) · "custom" (직접 입력) */
function bulkGsOptionsHTML() {
  var list = [
    ['p:07:00|11:00', '0.5공수 · 조퇴 (07:00~11:00)'],
    ['p:07:00|17:00', '1공수 (07:00~17:00)'],
    ['p:07:00|19:00', '1.5공수 (07:00~19:00)'],
    ['p:07:00|21:00', '2공수 (07:00~21:00)'],
    ['p:05:00|15:00', '조출 (05:00~15:00 · 1공수)'],
    ['support', '지원 (07:00~17:00 · 1공수)'],
    ['shop', '외부샵장 (07:00~17:00 · 1공수)'],
    ['edu', '교육중 (0공수 · 총원·출력 제외)'],
    ['leave', '휴무 (0공수)'],
    ['custom', '직접 입력 (시간 → 자동 공수계산)']
  ];
  return list.map(function (x) {
    return '<option value="' + x[0] + '"' + (x[0] === 'p:07:00|17:00' ? ' selected' : '') + '>' + x[1] + '</option>';
  }).join('');
}

/* =========================================================
   로그인
   ========================================================= */
function jobOptionsHTML(sel) {
  var list = JOB_LIST.slice();
  /* 목록에 없는 직종(예: '관리자')이 이미 저장돼 있으면 그 값을 맨 위에 그대로 보여 준다 */
  if (sel && list.indexOf(sel) < 0) { list = [sel].concat(list); }
  return list.map(function (j) {
    return '<option value="' + j + '"' + (sel === j ? ' selected' : '') + '>' + j + '</option>';
  }).join('');
}

/* 로그인 화면 전용 : 직종 + 맨 아래 [관리자] 선택칸 */
var LOGIN_ADMIN_LABEL = '관리자';
var LOGIN_MANAGER_LABEL = '팀장';
var LOGIN_LIFTING_LABEL = '양중';
function loginJobOptionsHTML(sel) {
  return jobOptionsHTML(sel) +
    '<option value="' + LOGIN_LIFTING_LABEL + '"' + (sel === LOGIN_LIFTING_LABEL ? ' selected' : '') + '>' + LOGIN_LIFTING_LABEL + '</option>' +
    '<option value="' + LOGIN_MANAGER_LABEL + '"' + (sel === LOGIN_MANAGER_LABEL ? ' selected' : '') + '>' + LOGIN_MANAGER_LABEL + '</option>' +
    '<option value="' + LOGIN_ADMIN_LABEL + '"' + (sel === LOGIN_ADMIN_LABEL ? ' selected' : '') + '>' + LOGIN_ADMIN_LABEL + '</option>';
}

function teamOptionsHTML(sel) {
  return '<option value="">미배정</option>' + state.teams.map(function (t) {
    return '<option value="' + t.id + '"' + (sel === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>';
  }).join('');
}

function loginView() {
  var err = '';
  if (state.sync.phase === 'err' && state.sync.err) {
    err = '<div class="banner bad" style="margin-bottom:10px">서버에 연결하지 못했어요 · ' + esc(state.sync.err) +
      '<br>전화 · 와이파이 상태를 확인하고 다시 시도해 주세요.</div>';
  }
  var agreed = !!(state.ui && state.ui.privacyChecked);
  var sensitive = !!(state.ui && state.ui.sensitiveChecked);
  return '<div class="login-brand card">' +
    '<div class="lb-mark">한</div>' +
    '<div class="lb-t">한양 pcw팀 로그인</div>' +
    '<div class="lb-s">한양이엔지(주) PCW · 처음이면 입력한 정보로 자동 등록됩니다</div>' +
    '</div>' +
    '<div class="card">' + err +
    '<label class="field"><span>이름</span><input id="li_name" placeholder="예) 김기종" autocomplete="name"></label>' +
    '<label class="field"><span>생년월일</span><input id="li_birth" type="text" inputmode="numeric" placeholder="예) 961228 또는 19961228" autocomplete="bday"></label>' +
    '<label class="field"><span>전화번호</span><input id="li_phone" type="tel" inputmode="numeric" placeholder="010-0000-0000" autocomplete="tel"></label>' +
    '<label class="field"><span>직종</span><select id="li_job">' + loginJobOptionsHTML('배관공') + '</select></label>' +
    '<label class="field"><span>입사일자 <span class="muted">(처음 등록할 때만 저장)</span></span><input id="li_hire" type="date" value="' + todayKey() + '"></label>' +
    '<label class="field hide" id="li_pass_wrap"><span>🔐 관리자 암호</span>' +
    '<input id="li_pass" type="password" autocomplete="current-password" placeholder="관리자 암호를 입력하세요"></label>' +
    '<div class="privacy-box">' +
    '<div class="privacy-row">' +
    '<label class="privacy-agree"><input type="checkbox" id="li_privacy"' + (agreed ? ' checked' : '') + '>' +
    '<span class="privacy-txt"><b>[필수]</b> 개인정보 수집·이용에 동의합니다</span></label>' +
    '<button type="button" class="privacy-view" data-act="openPrivacy" data-from="login">내용 보기</button>' +
    '</div>' +
    '<div class="privacy-row">' +
    '<label class="privacy-agree"><input type="checkbox" id="li_sensitive"' + (sensitive ? ' checked' : '') + '>' +
    '<span class="privacy-txt"><b class="opt">[선택]</b> 민감정보(현장 부상 이력) 수집·이용에 동의합니다</span></label>' +
    '<button type="button" class="privacy-view" data-act="openSensitive" data-from="login">내용 보기</button>' +
    '</div>' +
    '</div>' +
    '<button class="btn btn-primary block" style="margin-top:12px" data-act="loginSubmit">로그인</button>' +
    '<div class="hint">등록된 <b>이름 · 생년월일 · 전화번호</b>가 같으면 바로 로그인됩니다. 처음이면 기술인으로 자동 등록돼요.' +
    '<br>관리자가 미리 등록해 둔 인원은 <b>이름</b>이 같으면 그 계정으로 연결되고, 비어 있는 생년월일·전화번호만 채워집니다.</div>' +
    '<div class="hint"><b>팀장</b>은 팀장 권한을, <b>양중</b>은 양중 권한을, <b>관리자</b>는 관리자 권한을 등록받은 분만 선택할 수 있습니다.<br>팀장·양중은 암호 없이, 관리자 계정은 관리자 암호를 한 번 더 넣고 로그인합니다.</div>' +
    '<div class="hint">로그인은 이 휴대폰에 저장돼 <b>앱을 닫아도 풀리지 않습니다</b>. 로그아웃은 <b>⚙️ 내 정보</b>에서 직접 눌러야 해요.</div>' +
    '</div>' +
    '<div class="foot-note">한양 pcw팀<br>입력한 정보는 현장 Supabase DB에 저장됩니다</div>';
}

/* =========================================================
   개인정보 수집·이용 동의서
   ========================================================= */
function privacyDocHTML() {
  return '<div class="pdoc">' +
    '<div class="lead">한양이엔지(주) PCW팀은 「개인정보 보호법」 제15조에 따라 아래와 같이 개인정보를 수집·이용합니다. 내용을 확인하신 뒤 동의 여부를 결정해 주세요.</div>' +

    '<h3>1. 개인정보처리자</h3>' +
    '<p>· 상호: 한양이엔지(주) PCW팀</p>' +
    '<p>· 개인정보 관리자: 박서하</p>' +
    '<p>· 문의: 현장 관리자(박서하)에게 직접 연락</p>' +
    '<p>· 보관 장소: 현장 앱 클라우드 데이터베이스(Supabase · 서울 리전)</p>' +

    '<h3>2. 수집·이용 목적</h3>' +
    '<p>· 현장 인원·근태·공수 관리</p>' +
    '<p>· 작업일보 취합</p>' +
    '<p>· 안전교육 및 자격 만료 관리</p>' +
    '<p>· 현장 공지 및 비상 연락</p>' +

    '<h3>3. 수집·이용하는 개인정보 항목 <span class="must">(필수)</span></h3>' +
    '<p>· 성명, 생년월일, 휴대전화번호, 직종, 소속 팀/조</p>' +
    '<p>· 출퇴근·공수·휴무·퇴사 정보(사직서 작성·TBM카드 반납 확인 포함)</p>' +
    '<p>· 작업일보</p>' +
    '<p>· 자격 정보(TBM·유도원 등)</p>' +
    '<p>· 업무 알림 발송용 기기 식별 토큰(FCM) — 휴무·조퇴·공지 등 휴대폰 상단 알림(푸시) 발송 목적으로만 사용</p>' +
    '<p>· 현장 부상 이력 등 민감정보는 이 동의서에 포함하지 않으며, 아래 <b>[선택] 민감정보 수집·이용 동의서</b>로 따로 동의를 받습니다.</p>' +

    '<h3>4. 보유 및 이용 기간</h3>' +
    '<p>· 근무 기간 중 보유하며, 퇴사 및 목적 달성 후 지체 없이 파기합니다.</p>' +
    '<p>· 단, 근로기준법 등 관계 법령에 따라 보존 의무가 있는 경우에는 해당 법정 기간 동안 보관합니다.</p>' +

    '<h3>5. 동의를 거부할 권리 및 불이익</h3>' +
    '<p>· 동의를 거부할 권리가 있습니다.</p>' +
    '<p>· 다만 필수 항목에 대한 동의를 거부하시면 「한양 pcw팀」 앱 로그인 및 현장 근태·작업일보 서비스 이용이 제한됩니다.</p>' +

    '<h3>6. 동의 기록</h3>' +
    '<p>· 로그인할 때 동의 사실과 동의 일시가 앱 데이터베이스에 자동으로 기록됩니다. (동의서 버전 ' + esc(PRIVACY_VERSION) + ')</p>' +
    '<div class="meta">시행일 2026년 11월 26일 · 이 동의서는 「내 정보」에서 언제든 다시 볼 수 있습니다.</div>' +
    '</div>';
}

function openPrivacySheet(from) {
  var footer = (from === 'settings'
    ? '<button class="btn btn-line" data-act="openSettings">내 정보로</button>' : '') +
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>';
  openSheet('개인정보 수집·이용 동의서', privacyDocHTML(), footer);
}

/* =========================================================
   민감정보(현장 부상 이력) 별도 동의서 — 개인정보 보호법 제23조
   ========================================================= */
var SENSITIVE_DOC_VERSION = '2026-11-26-v1';
function sensitiveDocHTML() {
  return '<div class="pdoc">' +
    '<div class="lead">한양이엔지(주) PCW팀은 「개인정보 보호법」 제23조(민감정보의 처리 제한)에 따라 아래 민감정보를 별도로 수집·이용합니다. 이 동의는 <b>선택</b>이며, 동의하지 않아도 앱 로그인과 기본 근태·작업일보 이용에는 제한이 없습니다. (같은 법 제16조 제3항에 따라 다른 동의와 구분하여 받습니다.)</div>' +

    '<h3>1. 근거</h3>' +
    '<p>· 「개인정보 보호법」 제23조(민감정보의 처리 제한)</p>' +

    '<h3>2. 수집·이용 목적</h3>' +
    '<p>· 현장 안전관리 및 산업재해·부상 발생 시 응급 대응</p>' +
    '<p>· 업무 배치 참고</p>' +

    '<h3>3. 수집 항목 <span class="must">(선택)</span></h3>' +
    '<p>· 현장 부상 이력 및 안전 특이사항(관리자 열람·기록 전용)</p>' +

    '<h3>4. 보유 및 이용 기간</h3>' +
    '<p>· 현장 투입 종료·퇴사 시 지체 없이 파기</p>' +
    '<p>· 단, 산업안전보건법·근로기준법 등 법정 보존 필요 시 해당 기간 보관</p>' +

    '<h3>5. 동의 거부 권리 및 불이익</h3>' +
    '<p>· 민감정보 수집·이용 동의를 거부할 수 있습니다.</p>' +
    '<p>· 거부하더라도 앱 로그인 및 기본 근태·작업일보 이용에는 제한이 없습니다.</p>' +

    '<h3>6. 동의 기록</h3>' +
    '<p>· 동의한 경우에만 동의 일시가 앱 데이터베이스에 자동으로 기록됩니다. (동의서 버전 ' + esc(SENSITIVE_DOC_VERSION) + ')</p>' +
    '<div class="meta">시행일 2026년 11월 26일 · 이 동의서는 「내 정보」에서 언제든 다시 볼 수 있습니다.</div>' +
    '</div>';
}

function openSensitiveSheet(from) {
  var footer = (from === 'settings'
    ? '<button class="btn btn-line" data-act="openSettings">내 정보로</button>' : '') +
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>';
  openSheet('민감정보 수집·이용 동의서', sensitiveDocHTML(), footer);
}

/* =========================================================
   🔔 관리자 휴무 보고 알람
   ========================================================= */
function mdLabel(k) {
  var p = String(k || '').split('-');
  if (p.length < 3) { return String(k || ''); }
  return parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일';
}

function leaveAlarmRowHTML(l) {
  var isEarly = l.kind === 'early';
  var sub = isEarly
    ? esc(mdLabel(l.date)) + ' · ' + esc(l.start + '~' + l.end) + ' · ' + fmtGs(l.gongsu) + '공수 · ' + esc(l.teamName || '미배정')
    : esc(mdLabel(l.date)) + ' · ' + esc(l.teamName || '미배정');
  return '<div class="la-row">' +
    '<span class="la-av' + (isEarly ? ' em' : '') + '">' + esc(String(l.name || '?').slice(0, 1)) + '</span>' +
    '<span class="la-main">' +
    '<span class="la-name">' + esc(l.name) + (isEarly ? ' <em class="la-kind">조퇴</em>' : '') + '</span>' +
    '<span class="la-sub">' + sub + '</span>' +
    '</span>' +
    '<span class="la-right">' +
    '<span class="la-reason">' + (l.reason ? esc(l.reason) : '사유 없음') + '</span>' +
    '<span class="la-to">보고 ' + esc(l.reportTo || '관리자') + '</span>' +
    '<span class="la-acts">' +
    (isEarly
      ? (canManage() ? '<button class="lv-btn cp" data-act="copyEarlyReport" data-id="' + l.id + '" title="[조퇴보고] 양식 복사">복사</button>' : '') +
        '<button class="lv-btn ok" data-act="earlyApprove" data-id="' + l.id + '">승인</button>' +
        '<button class="lv-btn del" data-act="earlyRejectOpen" data-id="' + l.id + '">반려</button>'
      : '<button class="lv-btn ok" data-act="leaveApprove" data-id="' + l.id + '">승인</button>' +
        '<button class="lv-btn del" data-act="leaveRejectOpen" data-id="' + l.id + '">반려</button>') +
    '</span></div></div>';
}

function leaveAlarmHTML(list) {
  var rows = list.map(leaveAlarmRowHTML).join('');
  var nEarly = list.filter(function (l) { return l.kind === 'early'; }).length;
  var nLeave = list.length - nEarly;
  return '<div class="la-sum">🔔 확인이 필요합니다 · <b>' + list.length + '건</b>' +
    ' <span class="la-sum-d">(휴무 ' + nLeave + (nEarly ? ' · 조퇴 ' + nEarly : '') + ')</span></div>' +
    '<div class="la-note">휴무는 [승인]하면 0공수, [반려]하면 집계에서 빠집니다. 조퇴는 [승인]하면 신청한 근무시간 그대로, [반려]하면 신청 전으로 돌아갑니다. 조퇴는 [복사]로 [조퇴보고] 양식을 바로 복사합니다. 확인 완료를 누르면 이 알람은 다시 뜨지 않습니다.</div>' +
    rows;
}

function openLeaveAlarmSheet(list) {
  list = list || unackedReports();
  if (!list.length) { return; }
  leaveAlarmOpenIds = list.map(function (l) { return l.id; });
  openSheet('🔔 새 휴무/조퇴 보고가 올라왔어요 (' + list.length + '건)', leaveAlarmHTML(list),
    '<button class="btn btn-line" data-act="leaveAlarmList">휴무·조퇴 관리</button>' +
    '<button class="btn btn-primary" data-act="leaveAlarmAck">확인 완료</button>',
    { alarm: true });
  try { if (navigator.vibrate) { navigator.vibrate([90, 60, 90]); } } catch (e) { /* 진동 미지원 */ }
}

/* =========================================================
   관리자·팀장 휴무 관리 (승인 · 반려 · 대리 등록)
   ========================================================= */
function adminLeaveAllRows() {
  var rows = [];
  state.people.forEach(function (p) {
    (p.leaves || []).forEach(function (l) { rows.push({ p: p, l: l }); });
  });
  return rows;
}
function adminLeaveRowHTML(x, withActs) {
  var p = x.p, l = x.l, st = l.status || 'pending';
  return '<div class="lv-row">' +
    '<div class="lv-main">' +
    '<div class="lv-date">' + esc(p.name) + ' · ' + mdLabel(l.date) + ' <em class="lvm-wd">' + wd(l.date) + '</em> ' +
    '<span class="badge ' + leaveBadgeCls(st) + '">' + leaveStatusLabel(st) + '</span></div>' +
    '<div class="lv-sub">' + esc(l.reason || '사유 없음') + ' · ' + esc(l.teamName || teamLabel(p.teamId)) +
    ' · 보고 ' + esc(leaveReportLabel(l.reportTo)) + '</div>' +
    (st === 'rejected' && l.rejectReason ? '<div class="lv-sub lv-rej">반려 사유 · ' + esc(l.rejectReason) + '</div>' : '') +
    '</div>' +
    (canManage() ? '<span class="lv-acts">' +
      '<button class="lv-btn date" data-act="leaveDateEdit" data-id="' + l.id + '" data-src="mgr" title="휴무 날짜 수정">날짜</button>' +
      (withActs ? '<button class="lv-btn ok" data-act="leaveApprove" data-id="' + l.id + '">승인</button>' +
      '<button class="lv-btn del" data-act="leaveRejectOpen" data-id="' + l.id + '">반려</button>' : '') + '</span>' : '') +
    '</div>';
}
/* ---- 조퇴 신청 행 (관리자·팀장) ---- */
function adminEarlyAllRows() {
  var rows = [];
  state.people.forEach(function (p) {
    (p.earlyLeaves || []).forEach(function (e) { rows.push({ p: p, e: e }); });
  });
  return rows;
}
function adminEarlyRowHTML(x, withActs) {
  var p = x.p, e = x.e, st = e.status || 'pending';
  var gs = (e.gongsu === null || e.gongsu === undefined) ? calcGongsu(e.start, e.end) : (+e.gongsu || 0);
  var copyBtn = canManage()
    ? '<button class="lv-btn cp" data-act="copyEarlyReport" data-id="' + e.id + '" title="[조퇴보고] 양식 복사">복사</button>' : '';
  return '<div class="lv-row">' +
    '<div class="lv-main">' +
    '<div class="lv-date">' + esc(p.name) + ' · ' + mdLabel(e.date) + ' <em class="lvm-wd">' + wd(e.date) + '</em> ' +
    '<span class="badge ' + leaveBadgeCls(st) + '">' + leaveStatusLabel(st) + '</span></div>' +
    '<div class="lv-sub">🏃 ' + esc(e.start) + ' ~ ' + esc(e.end) + ' · ' + earlyHoursLabel(e.start, e.end) + ' · <b>' + fmtGs(gs) + '공수</b>' +
    ' · ' + esc(e.reason || '사유 없음') + '</div>' +
    '<div class="lv-sub">보고 ' + esc(leaveReportLabel(e.reportTo)) + (p.teamId ? ' · ' + esc(teamLabel(p.teamId)) : '') + '</div>' +
    (st === 'rejected' && e.rejectReason ? '<div class="lv-sub lv-rej">반려 사유 · ' + esc(e.rejectReason) + '</div>' : '') +
    '</div>' +
    '<span class="lv-acts">' + copyBtn +
    (withActs ? '<button class="lv-btn ok" data-act="earlyApprove" data-id="' + e.id + '">승인</button>' +
      '<button class="lv-btn del" data-act="earlyRejectOpen" data-id="' + e.id + '">반려</button>' : '') +
    '</span>' +
    '</div>';
}
function adminLeaveManageHTML() {
  var rows = adminLeaveAllRows();
  var pend = rows.filter(function (x) { return (x.l.status || 'pending') === 'pending'; })
    .sort(function (a, b) { return a.l.date === b.l.date ? a.p.name.localeCompare(b.p.name, 'ko') : (a.l.date < b.l.date ? -1 : 1); });
  var done = rows.filter(function (x) { return (x.l.status || 'pending') !== 'pending'; })
    .sort(function (a, b) { return a.l.date === b.l.date ? a.p.name.localeCompare(b.p.name, 'ko') : (a.l.date > b.l.date ? -1 : 1); })
    .slice(0, 30);
  var eRows = adminEarlyAllRows();
  var ePend = eRows.filter(function (x) { return (x.e.status || 'pending') === 'pending'; })
    .sort(function (a, b) { return a.e.date === b.e.date ? a.p.name.localeCompare(b.p.name, 'ko') : (a.e.date < b.e.date ? -1 : 1); });
  var eDone = eRows.filter(function (x) { return (x.e.status || 'pending') !== 'pending'; })
    .sort(function (a, b) { return a.e.date === b.e.date ? a.p.name.localeCompare(b.p.name, 'ko') : (a.e.date > b.e.date ? -1 : 1); })
    .slice(0, 30);
  var html = '<div class="muted" style="margin:-4px 0 8px">휴무를 <b>승인</b>하면 0공수, <b>반려</b>하면 집계에서 빠집니다. 조퇴는 <b>승인</b>하면 신청한 근무시간 그대로, <b>반려</b>하면 신청 전 근태로 되돌립니다.</div>' +
    '<button class="btn btn-line sm block" data-act="leaveProxyOpen">＋ 근태·휴무 대리 등록</button>' +
    '<div class="hint" style="margin-top:6px">휴무(0공수) · 조퇴 · <b>지원 · 외부샵장(1공수)</b>을 관리자가 대신 등록합니다.</div>' +
    '<div class="divider"></div>' +
    '<div class="lvm-t">🏃 조퇴 · 대기 <b>' + ePend.length + '건</b></div>' +
    (ePend.length ? ePend.map(function (x) { return adminEarlyRowHTML(x, true); }).join('')
      : '<div class="empty" style="padding:14px 4px">대기 중인 조퇴 보고가 없습니다.</div>') +
    '<div class="divider"></div>' +
    '<div class="lvm-t">🏖️ 휴무 · 대기 <b>' + pend.length + '건</b></div>' +
    (pend.length ? pend.map(function (x) { return adminLeaveRowHTML(x, true); }).join('')
      : '<div class="empty" style="padding:14px 4px">대기 중인 휴무 신청이 없습니다.</div>') +
    '<div class="divider"></div>' +
    '<div class="lvm-t">처리된 내역 <b>' + (done.length + eDone.length) + '건</b></div>' +
    (done.length || eDone.length
      ? done.map(function (x) { return adminLeaveRowHTML(x, false); }).join('') +
        eDone.map(function (x) { return adminEarlyRowHTML(x, false); }).join('')
      : '<div class="empty" style="padding:14px 4px">아직 승인·반려한 내역이 없습니다.</div>');
  return html;
}
function openLeaveManageSheet() {
  openSheet('🏖️ 휴무·조퇴 관리 · 승인 / 반려', '<div id="leaveMgrBox">' + adminLeaveManageHTML() + '</div>',
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

/* 관리자·팀장 — 휴무 날짜 수정 시트 (2026-12-02 · pcw-site-v37)
   잘못 등록한 휴무의 날짜만 바꾼다. 사유·보고 대상·승인 상태는 그대로. */
function openLeaveDateEdit(l, p, src) {
  var st = l.status || 'pending';
  var body = '<div class="muted" style="margin:-4px 0 8px">' + esc(p.name) + ' 님 · 지금 <b>' + longDate(l.date) + '</b> · ' +
    esc(l.reason || '사유 없음') + ' · <span class="badge ' + leaveBadgeCls(st) + '">' + leaveStatusLabel(st) + '</span></div>' +
    '<label class="field"><span>바꿀 휴무 날짜</span><input type="date" id="lvd_date" value="' + esc(l.date) + '"></label>' +
    '<div id="lvd_warn"></div>' +
    '<div class="pf-presets">' +
    '<button class="chip" data-act="leaveDateQuick" data-d="-1">어제</button>' +
    '<button class="chip" data-act="leaveDateQuick" data-d="0">오늘</button>' +
    '<button class="chip" data-act="leaveDateQuick" data-d="1">내일</button>' +
    '<button class="chip" data-act="leaveDateQuick" data-d="2">모레</button>' +
    '</div>' +
    '<div class="hint">저장하면 <b>바꾼 날짜는 휴무(0공수)</b>, 원래 날짜는 <b>휴무가 풀립니다.</b><br>' +
    '사유·보고 대상·승인 상태는 그대로 두고 날짜만 바꿉니다. 휴무 알림은 새로 가지 않습니다.</div>';
  openSheet('휴무 날짜 수정', body,
    '<button class="btn btn-ghost" data-act="' + (src === 'mgr' ? 'leaveDateBack' : 'closeSheet') + '">취소</button>' +
    '<button class="btn btn-primary" data-act="leaveDateSave" data-id="' + l.id + '" data-src="' + esc(src || 'mgr') + '">날짜 저장</button>');
}

function osNotifyLeave(n, first) {
  try {
    if (!window.Notification || Notification.permission !== 'granted') { return; }
    var title = '🔔 새 휴무/조퇴 보고 ' + n + '건';
    var body = first ? (first.name + ' · ' + mdLabel(first.date) + ' · ' + (first.kind === 'early' ? '조퇴 ' + first.start + '~' + first.end : (first.reason || '사유 없음'))) : '관리자 화면에서 확인해 주세요.';
    var opt = { body: body, tag: 'pcw-leave-' + (first ? first.id : n), renotify: false };
    try { new Notification(title, opt); } catch (e) { /* 아이콘 없는 환경 */ }
  } catch (e) { /* 알림 미지원 */ }
}

/* 관리자 화면에 그려질 때마다 호출 — 새 행이 있으면 팝업 · OS 알림
   - 창이 닫혀 있으면: 아직 닫지 않은 새 보고가 있을 때 즉시 다시 팝업
   - 알람창이 떠 있으면: 그 사이 새로 올라온 건이 있으면 목록을 다시 그린다
   - 다른 시트를 보는 중이면 양보 (closeSheet 에서 다시 확인) */
function maybeShowLeaveAlarm() {
  try {
    if (!state.ready || !state.auth || state.role === 'worker' || !canManage()) { return; }
    var wrap = document.getElementById('sheetWrap');
    var list = unackedReports();
    if (!list.length) { return; }
    if (wrap && wrap.classList.contains('open')) {
      if (wrap.classList.contains('alarm-open') && leaveAlarmOpenIds) {
        var extra = list.filter(function (l) { return leaveAlarmOpenIds.indexOf(l.id) < 0; });
        if (extra.length) {
          openLeaveAlarmSheet(list);
          extra.forEach(function (l) { leaveAlarm.notified[l.id] = 1; });
          osNotifyLeave(extra.length, extra[0]);
        }
      }
      return;
    }
    var fresh = list.filter(function (l) { return !leaveAlarm.dismissed[l.id]; });
    if (!fresh.length) { return; }
    openLeaveAlarmSheet(list);
    var newOnes = list.filter(function (l) { return !leaveAlarm.notified[l.id]; });
    if (newOnes.length) {
      newOnes.forEach(function (l) { leaveAlarm.notified[l.id] = 1; });
      osNotifyLeave(newOnes.length, newOnes[0]);
    }
  } catch (e) { /* 알람 실패가 화면을 막지 않게 */ }
}

function readLoginForm() {
  var name = ($('#li_name') ? $('#li_name').value : '').trim();
  var birthRaw = ($('#li_birth') ? $('#li_birth').value : '').trim();
  var phoneRaw = ($('#li_phone') ? $('#li_phone').value : '').trim();
  var job = $('#li_job') ? $('#li_job').value : '배관공';
  if (!name) { return { err: '이름을 입력해 주세요.' }; }
  if (!birthRaw) { return { err: '생년월일을 입력해 주세요.<br>예) 961228 또는 19961228' }; }
  var birth = birthFromDigits(birthRaw);
  if (!birth) { return { err: '생년월일은 숫자 6자리(예: 961228) 또는 8자리(예: 19961228)로 입력해 주세요.' }; }
  var pd = phoneDigits(phoneRaw);
  if (pd.length < 9 || pd.length > 11) { return { err: '전화번호를 정확히 입력해 주세요.<br>예) 010-1234-5678' }; }
  return { name: name, birth: birth, birthRaw: birthRaw, phone: phonePretty(phoneRaw), pd: pd, job: job };
}

/* =========================================================
   내 정보 · 설정
   ========================================================= */
function leaveReportLabel(v) { return v ? String(v) : '관리자'; }
function leaveBadgeCls(st) { return st === 'approved' ? 'b-work' : st === 'rejected' ? 'b-res' : 'b-warn'; }

function myLeaveRowsHTML(p) {
  var leaves = (p.leaves || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  if (!leaves.length) {
    return '<div class="empty" style="padding:16px 4px">신청한 휴무가 없습니다.</div>';
  }
  return leaves.map(function (l) {
    var du = daysUntil(l.date);
    var st = l.status || 'pending';
    var badge = du > 0 ? '<span class="badge b-warn">D-' + du + '</span>'
      : du === 0 ? '<span class="badge b-work">오늘</span>'
        : '<span class="badge b-res">지난 휴무</span>';
    var stBadge = '<span class="badge ' + leaveBadgeCls(st) + '">' + leaveStatusLabel(st) + '</span>';
    var acts = '';
    if (du >= 0) {
      acts = '<span class="lv-acts">' +
        (du > 0 ? '<button class="lv-btn" data-act="editLeave" data-id="' + l.id + '">정정</button>' : '') +
        '<button class="lv-btn del" data-act="askCancelLeave" data-id="' + l.id + '">취소</button></span>';
    }
    return '<div class="lv-row">' +
      '<div class="lv-main"><div class="lv-date">' + longDate(l.date) + ' ' + badge + ' ' + stBadge + '</div>' +
      '<div class="lv-sub">' + esc(l.reason) + ' · ' + esc(l.teamName || teamLabel(p.teamId)) + ' · 보고 ' + esc(leaveReportLabel(l.reportTo)) + '</div>' +
      (st === 'rejected' && l.rejectReason ? '<div class="lv-sub lv-rej">반려 사유 · ' + esc(l.rejectReason) + '</div>' : '') +
      '</div>' + acts + '</div>';
  }).join('');
}

/* 기술인 홈 · 조퇴 신청 내역 */
function myEarlyRowsHTML(p) {
  var list = (p.earlyLeaves || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  if (!list.length) {
    return '<div class="empty" style="padding:16px 4px">신청한 조퇴가 없습니다.</div>';
  }
  return list.map(function (e) {
    var st = e.status || 'pending';
    var du = daysUntil(e.date);
    var gs = (e.gongsu === null || e.gongsu === undefined) ? calcGongsu(e.start, e.end) : (+e.gongsu || 0);
    var badge = du === 0 ? '<span class="badge b-work">오늘</span>'
      : du > 0 ? '<span class="badge b-warn">D-' + du + '</span>'
        : '<span class="badge b-res">지난 조퇴</span>';
    var stBadge = '<span class="badge ' + leaveBadgeCls(st) + '">' + leaveStatusLabel(st) + '</span>';
    var acts = (st !== 'rejected' && du >= 0)
      ? '<span class="lv-acts"><button class="lv-btn del" data-act="askCancelEarly" data-id="' + e.id + '">취소</button></span>' : '';
    return '<div class="lv-row">' +
      '<div class="lv-main"><div class="lv-date">🏃 ' + mdLabel(e.date) + ' ' + wd(e.date) + ' · ' + esc(e.start) + '~' + esc(e.end) + ' ' + badge + ' ' + stBadge + '</div>' +
      '<div class="lv-sub">' + earlyHoursLabel(e.start, e.end) + ' · <b>' + fmtGs(gs) + '공수</b> · ' + esc(e.reason) + ' · 보고 ' + esc(leaveReportLabel(e.reportTo)) + '</div>' +
      (st === 'rejected' && e.rejectReason ? '<div class="lv-sub lv-rej">반려 사유 · ' + esc(e.rejectReason) + '</div>' : '') +
      '</div>' + acts + '</div>';
  }).join('');
}

/* 설정 시트의 메뉴 한 줄 (아이콘 · 제목 · 설명 · ›) */
function setRowHTML(act, ic, title, sub) {
  return '<button class="set-row" data-act="' + act + '">' +
    '<span class="set-ic">' + ic + '</span>' +
    '<span class="set-main"><span class="set-t">' + title + '</span>' +
    '<span class="set-s">' + sub + '</span></span>' +
    '<span class="set-go">›</span></button>';
}

function openSettings(p) {
  if (!p) { return; }
  var passSect = '';
  if (isAdminView() && p.admin) {
    passSect =
      '<div class="sect">' +
      '<div class="sect-t">🔐 관리자 암호 변경</div>' +
      '<div class="muted">관리자 화면과 관리자 계정 로그인에 쓰는 암호입니다.</div>' +
      '<label class="field"><span>현재 암호</span><input id="pw_old" type="password" autocomplete="current-password" placeholder="지금 쓰는 암호"></label>' +
      '<div class="grid2">' +
      '<label class="field"><span>새 암호</span><input id="pw_new" type="password" autocomplete="new-password" placeholder="6자 이상"></label>' +
      '<label class="field"><span>새 암호 확인</span><input id="pw_new2" type="password" autocomplete="new-password" placeholder="한 번 더"></label>' +
      '</div>' +
      '<button class="btn btn-line sm block" style="margin-top:9px" data-act="changeAdminPass">암호 변경</button>' +
      '<div class="hint">현재 암호가 맞아야 새 암호로 바뀝니다. 잊어버리면 앱에서 바꿀 수 없으니 꼭 기억해 두세요.</div>' +
      '</div>';
  }
  var mk0 = todayKey().slice(0, 7);
  var mGs = gongsuMonth(p, mk0);
  var mDays = 0;
  Object.keys(p.attendance || {}).forEach(function (k) {
    if (k.slice(0, 7) !== mk0) { return; }
    if (p.attendance[k] && p.attendance[k].in && !leaveOn(p, k)) { mDays++; }
  });
  var leaves = (p.leaves || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  var nextLv = leaves.filter(function (l) { return l.date >= todayKey(); })[0];
  var leaveSub = !leaves.length ? '신청한 휴무 없음'
    : (leaves.length + '건 신청' + (nextLv ? ' · 다음 휴무 ' + shortDate(nextLv.date) + '(' + wd(nextLv.date) + ')' : ''));

  var body =
    '<div class="sheet-head">' +
    '<span class="av lg">' + esc(p.name.slice(0, 1)) + '</span>' +
    '<div style="flex:1"><div class="sheet-name">' + esc(p.name) + ' <span class="tag tag-job">' +
    (p.admin ? '관리자' : p.role === 'leader' ? '팀장' : '기술인') + '</span></div>' +
    '<div class="muted">' + teamLabel(p.teamId) + ' · ' + esc(p.job) + ' · ' + birthText(p.birth) + '생' +
    (p.hireDate ? ' · 입사 ' + shortDate(p.hireDate) : '') + '</div></div>' +
    '</div>' +

    '<div class="set-list">' +
    setRowHTML('myInfoEdit', '👤', '개인정보 수정', esc(p.name) + ' · ' + esc(p.job) + ' · ' + esc(p.phone)) +
    setRowHTML('myLeavesOpen', '🏖️', '휴무신청내역', leaveSub) +
    setRowHTML('myGsOpen', '📅', '공수표 확인', monthLabel(mk0) + ' · ' + fmtGs(mGs) + '공수 · 출근 ' + mDays + '일') +
    '</div>' +

    '<div class="sect">' +
    '<div class="sect-t">개인정보 · 민감정보 동의</div>' +
    '<div class="kv"><span>개인정보 수집·이용 동의</span><b>' + (p.privacyAgreedAt
      ? kstDate(p.privacyAgreedAt) + ' ' + kstHM(p.privacyAgreedAt)
      : '미가입 · 첫 로그인 때 기록') + '</b></div>' +
    '<div class="kv"><span>동의서 버전</span><b>' + esc(p.privacyVersion || PRIVACY_VERSION) + '</b></div>' +
    '<button class="btn btn-line blue sm block" style="margin-top:9px" data-act="openPrivacy" data-from="settings">개인정보 수집·이용 동의서 보기</button>' +
    '<div class="kv" style="margin-top:11px"><span>민감정보 동의</span><b>' + (p.sensitiveAgreedAt
      ? '동의함(' + kstDate(p.sensitiveAgreedAt) + ' ' + kstHM(p.sensitiveAgreedAt) + ')'
      : '미동의') + '</b></div>' +
    '<button class="btn btn-line blue sm block" style="margin-top:6px" data-act="openSensitive" data-from="settings">민감정보 동의서 보기</button>' +
    '<div class="hint">로그인할 때 동의 일시가 자동으로 기록됩니다. 민감정보(현장 부상 이력)는 <b>[선택]</b> 동의로 따로 받습니다.</div>' +
    '</div>' +

    passSect +

    '<div class="sect">' +
    '<div class="sect-t">계정</div>' +
    '<div class="kv"><span>로그인 계정</span><b>' + esc(p.name) + ' · ' + esc(p.phone) + '</b></div>' +
    '<div class="kv"><span>관리자 권한</span><b>' + (p.admin ? '있음' : '없음') + '</b></div>' +
    '<div class="kv"><span>DB 연결</span><b>' + (state.sync.phase === 'ok' ? '정상' : (state.sync.phase === 'loading' ? '연결 중' : '끊김 · 재전송 대기')) + '</b></div>' +
    '<button class="btn btn-ghost sm block" style="margin-top:10px" data-act="logout">로그아웃</button>' +
    '<div class="hint">로그인은 이 휴대폰에 저장돼 <b>앱을 닫아도 풀리지 않습니다</b>. 위 <b>로그아웃</b>을 직접 눌렀을 때만 로그아웃돼요.</div>' +
    '</div>';

  openSheet('내 정보', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

/* 내 정보 → 개인정보 수정 : 보유 자격 선택 (본인이 직접 체크)
   · workers.certs_json = [{name, on, exp, custom}] 그대로 · 기본 5개 + 관리자가 등록해 둔 custom 자격
   · T/L 은 2024년 5월 이후 발급분만 인정 (안내 문구 고정) · TBM 리더는 만료일(date)까지 입력 */
var TL_NOTICE = '※ 2024년 5월 이후 발급/취득 면허증만 해당';
function myCertRowsHTML(p) {
  var cur = {};
  (p.certs || []).forEach(function (c) { if (c && c.name) { cur[c.name] = c; } });
  return certNameList().map(function (n) {
    var c = cur[n] || { on: false, exp: '', custom: CERT_BASE.indexOf(n) < 0 };
    var hasExp = (n === 'TBM 리더');
    return '<div class="cert-row mi-cert-row' + (hasExp ? ' has-exp' : '') + '" data-mcert="' + esc(n) + '">' +
      '<label class="chk"><input type="checkbox" class="mi-cert-on" data-name="' + esc(n) + '"' + (c.on ? ' checked' : '') + '>' +
      '<span class="cert-label">' + esc(n) + '</span>' +
      (c.custom ? '<span class="mi-cert-tag">관리자 등록</span>' : '') + '</label>' +
      (hasExp ? '<div class="mi-cert-expwrap"><span>만료일</span>' +
        '<input class="mi-cert-exp" type="date" data-name="' + esc(n) + '" value="' + esc(c.exp || '') + '" aria-label="TBM 리더 만료일"></div>' : '') +
      '</div>' +
      (n === 'T/L' ? '<div class="cert-note" data-certnote="tl">' + TL_NOTICE + '</div>' : '');
  }).join('');
}

/* 내 정보 → 개인정보 수정 (접힌 서브시트) */
function openMyInfoEdit(p) {
  if (!p) { return; }
  var body =
    '<div class="grid2">' +
    '<label class="field"><span>이름</span><input id="mi_name" value="' + esc(p.name) + '"></label>' +
    '<label class="field"><span>생년월일</span><input id="mi_birth" type="text" inputmode="numeric" value="' + esc(p.birth) + '" placeholder="예) 961228 또는 19961228"></label>' +
    '<label class="field"><span>전화번호</span><input id="mi_phone" type="tel" value="' + esc(p.phone) + '"></label>' +
    '<label class="field"><span>직종</span><select id="mi_job">' + jobOptionsHTML(p.job) + '</select></label>' +
    '<label class="field"><span>입사일자</span><input id="mi_hire" type="date" value="' + esc(p.hireDate || '') + '"></label>' +
    '</div>' +
    '<label class="mi-toggle"><input type="checkbox" id="mi_hidebirth"' + (p.hideBirth ? ' checked' : '') + '>' +
    '<span>연락처에 생년월일 비공개</span></label>' +
    '<div class="hint">켜 두면 <b>연락처 탭</b>과 내려받은 <b>.vcf</b> 에 생년월일 대신 <b>비공개</b>가 표시됩니다. 전화번호는 그대로 보입니다.</div>' +
    '<div class="hint">이름 · 직종 · 연락처 · 생년월일 · 입사일자는 관리자 인원 목록에도 바로 반영됩니다. 생년월일은 <b>숫자 6자리(961228)</b> 또는 <b>8자리(19961228)</b>로 적어 주세요.</div>' +
    '<div class="sect">' +
    '<div class="sect-t">보유 자격</div>' +
    '<div class="muted">본인이 가진 자격을 직접 체크하세요. 저장하면 <b>인원 상세 자격</b>과 <b>팀·조 [🏷 자격] 필터</b>에 바로 반영됩니다.</div>' +
    '<div id="miCertList">' + myCertRowsHTML(p) + '</div>' +
    '<div class="hint">관리자가 인원 상세에서 등록한 자격도 함께 나옵니다. 만료일이 지난 자격은 <b>보유</b>로 치지 않아요.</div>' +
    '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:9px" data-act="saveMyInfo" data-id="' + p.id + '">개인정보 저장</button>';
  openSheet('개인정보 수정', body,
    '<button class="btn btn-ghost" data-act="myGsToSettings">설정으로</button>');
}

/* 내 정보 → 휴무신청내역 (서브시트) */
function openMyLeavesSheet(p) {
  if (!p) { return; }
  var body = '<div class="muted" style="margin:-4px 0 8px">내일 이후 휴무는 앱에서 바로 정정 · 취소할 수 있습니다.</div>' +
    '<div id="myLeaveList">' + myLeaveRowsHTML(p) + '</div>';
  openSheet('휴무신청내역', body,
    '<button class="btn btn-ghost" data-act="myGsToSettings">설정으로</button>' +
    '<button class="btn btn-primary" data-act="closeSheet">닫기</button>');
}

/* =========================================================
   공지사항
   ========================================================= */
function noticeSorted() {
  return state.notices.slice().sort(function (a, b) {
    if (!!a.pinned !== !!b.pinned) { return a.pinned ? -1 : 1; }
    if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
    return String(a.id) < String(b.id) ? 1 : -1;
  });
}

function noticePreview(body) {
  var s = String(body || '').replace(/\s+/g, ' ').trim();
  return s.length > 48 ? s.slice(0, 48) + '…' : s;
}

/* 📢 공지사항 맨 위 — 토요일 출근 조사 (2026-11-26 : 단독 카드에서 이리로 통합)
   · 진행 중 : 출근(예) / 미출근(아니오) 바로 응답 · 관리자·팀장은 조별 현황 · 조사 종료
   · 종료 후 : `[종료] 11월 28일 토요일 출근조사 여부` 한 줄 (관리자·팀장은 눌러서 결과 보기) */
function pollOpenNow() {
  var poll = latestPoll();
  return !!(poll && pollIsOpen(poll));
}
function noticePollHTML(who) {
  var poll = latestPoll();
  var mgr = canManage() && state.role !== 'worker';
  if (!poll) { return ''; }
  if (!pollIsOpen(poll)) {
    var line = '[종료] ' + mdLabel(poll.satKey) + ' 토요일 출근조사 여부';
    var lineHTML = '<span class="pm-t">' + esc(line) + '</span>';
    return mgr
      ? '<button class="poll-mini tap" data-act="pollAdmin" data-id="' + poll.id + '">' + lineHTML + '<em>결과 ›</em></button>'
      : '<div class="poll-mini">' + lineHTML + '</div>';
  }
  var c = pollCounts(poll);
  var p0 = me();
  var myVote = p0 ? poll.votes[p0.id] : null;
  /* 이미 투표했으면 큰 투표 박스를 접고 `[투표완료] …` 한 줄 (누르면 다시 열려 수정) */
  if (myVote && state.ui.pollExpand !== poll.id) {
    return '<button class="poll-mini done" data-act="pollExpand" data-id="' + poll.id + '">' +
      '<span class="pm-t">' + esc('[투표완료] ' + mdLabel(poll.satKey) + ' 토요일 출근조사 여부') + '</span>' +
      '<em>' + (myVote === 'yes' ? '출근' : '미출근') + ' ›</em></button>';
  }
  return '<div class="poll-inline">' +
    '<div class="pi-top"><span class="pi-flag">📅 토요일 출근 조사</span><span class="badge b-warn">응답 중</span></div>' +
    '<div class="poll-title">' + esc(poll.title) + '</div>' +
    '<div class="muted" style="margin-top:2px">마감 ' + esc(fmtDeadline(poll.deadline)) + ' · 응답 ' + (c.yes + c.no) + '/' + c.total + '명</div>' +
    '<div class="vote-row">' +
    '<button class="btn vote-btn yes' + (myVote === 'yes' ? ' on' : '') + '" data-act="vote" data-v="yes">출근(예)</button>' +
    '<button class="btn vote-btn no' + (myVote === 'no' ? ' on' : '') + '" data-act="vote" data-v="no">미출근(아니오)</button>' +
    '</div>' +
    (myVote
      ? '<div class="hint">내 응답 · <b>' + (myVote === 'yes' ? '출근(예)' : '미출근(아니오)') + '</b> · 다시 눌러 변경할 수 있어요</div>'
      : '<div class="hint">토요일 출근이 가능한지 선택해 주세요.</div>') +
    (mgr ? '<div class="btn-row" style="margin-top:8px">' +
      '<button class="btn btn-line sm" data-act="pollAdmin" data-id="' + poll.id + '">조별 현황 · 변경</button>' +
      '<button class="btn btn-line sm" data-act="pollPush" data-id="' + poll.id + '">📢 전체 알림</button>' +
      '<button class="btn btn-ghost sm" data-act="closePoll" data-id="' + poll.id + '">조사 종료</button></div>' : '') +
    '</div>';
}

function noticeBannerHTML(who) {
  var ns = noticeSorted();
  var canNotice = who === 'admin' && isAdminView();
  var addBtn = canNotice ? '<button class="link-btn" data-act="noticeNew">＋ 새 공지 올리기</button>' : '';
  var pollBtn = (canNotice && !pollOpenNow()) ? '<button class="link-btn" data-act="newPoll">＋ 토요일 조사</button>' : '';
  var pushBtn = canNotice ? '<button class="link-btn" data-act="pushCompose">📢 전체 알림</button>' : '';
  var pollBlock = noticePollHTML(who);
  var footExtra = (addBtn || pollBtn || pushBtn) ? '<span class="nf-acts">' + addBtn + pollBtn + pushBtn + '</span>' : '';
  if (!ns.length) {
    return '<div class="card notice-card">' +
      pollBlock +
      '<div class="notice-head"><span class="notice-flag">📢 공지사항</span>' +
      '<span class="notice-meta">' + longDate(todayKey()) + '</span></div>' +
      '<div class="notice-empty">등록된 공지가 없습니다.</div>' +
      (canNotice ? '<div class="notice-foot">' + footExtra + '</div>' : '') +
      '</div>';
  }
  var n = ns[0];
  var rest = ns.length - 1;
  return '<div class="card notice-card">' +
    pollBlock +
    '<div class="notice-head">' +
    '<span class="notice-flag' + (n.pinned ? ' pin' : '') + '">' + (n.pinned ? '📌 필독 공지' : '📢 공지사항') + '</span>' +
    '<span class="notice-meta">' + shortDate(n.date) + ' (' + wd(n.date) + ') · ' + esc(n.author || '관리자') + '</span>' +
    '</div>' +
    '<button class="notice-body" data-act="openNotice" data-id="' + esc(n.id) + '">' +
    '<span class="notice-title">' + esc(n.title) + '</span>' +
    '<span class="notice-prev">' + esc(noticePreview(n.body)) + '</span>' +
    '<span class="notice-more">자세히 보기 ›</span>' +
    '</button>' +
    (rest > 0 || canNotice
      ? '<div class="notice-foot">' +
        (rest > 0 ? '<button class="link-btn" data-act="openNoticeList">공지 ' + ns.length + '건 전체 보기</button>' : '<span></span>') +
        (canNotice ? '<button class="link-btn" data-act="noticePush" data-id="' + esc(n.id) + '">📢 전체 알림</button>' : '') +
        footExtra + '</div>'
      : '') +
    '</div>';
}

function openNoticeDetail(id) {
  var n = state.notices.filter(function (x) { return x.id === id; })[0];
  if (!n) { toast('공지를 찾을 수 없어요.'); return; }
  var body = '<div class="notice-detail">' +
    '<div class="nd-top">' + (n.pinned ? '<span class="badge b-warn">필독</span>' : '<span class="badge b-out">공지</span>') + '</div>' +
    '<div class="nd-title">' + esc(n.title) + '</div>' +
    '<div class="nd-meta"><span>작성자 <b>' + esc(n.author || '관리자') + '</b></span>' +
    '<span>작성일 <b>' + longDate(n.date) + '</b></span></div>' +
    '<div class="nd-body">' + esc(n.body || '').replace(/\n/g, '<br>') + '</div>' +
    '</div>';
  openSheet('공지사항', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (isAdminView() ? '<button class="btn btn-line" data-act="noticePush" data-id="' + esc(n.id) + '">📢 전체 알림</button>' : '') +
    (isAdminView() ? '<button class="btn btn-line" data-act="noticeNew">새 공지 올리기</button>' : ''));
}

function openNoticeList() {
  var ns = noticeSorted();
  var rows = ns.length ? ns.map(function (n) {
    return '<div class="p-row" data-act="openNotice" data-id="' + esc(n.id) + '">' +
      '<span class="av' + (n.pinned ? '' : ' green') + '">' + (n.pinned ? '📌' : '📢') + '</span>' +
      '<span class="p-main"><span class="p-name">' + esc(n.title) + '</span>' +
      '<span class="p-sub">' + shortDate(n.date) + ' (' + wd(n.date) + ') · ' + esc(n.author || '관리자') + '</span></span>' +
      '<span class="p-right"><span class="notice-date">자세히 ›</span></span></div>';
  }).join('') : '<div class="empty">등록된 공지가 없습니다.</div>';
  openSheet('공지사항 목록', '<div class="pick-grid">' + rows + '</div>',
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>', { wide: true });
}

/* 전체 알림 — 제목·내용을 직접 적어 보내기 (공지로 등록하지 않아도 됨) */
function openPushCompose() {
  if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
  state.ui.pushBroadcast = null;
  var html = '<div class="banner">재직 중인 <b>기술인 전체</b>의 휴대폰에 팝업·소리 알림이 울립니다.</div>' +
    '<label class="field"><span>제목</span><input id="bc_title" placeholder="예) [공지] 내일 07:00 현장 집결"></label>' +
    '<label class="field"><span>내용</span><textarea id="bc_body" rows="3" placeholder="전할 내용을 적어 주세요 (앱을 누르면 열립니다)"></textarea></label>' +
    '<label class="field" style="margin-top:8px"><span>🔐 관리자 암호</span>' +
    '<input id="bc_code" type="password" value="' + esc(adminCodeGet()) + '" placeholder="관리자 암호를 입력하세요"></label>' +
    '<div class="hint">보낸 뒤에는 취소할 수 없어요. 내용을 확인하고 눌러 주세요.</div>';
  openSheet('📢 기술인 전체 알림', html,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="broadcastSendCustom">전체에게 보내기</button>');
}

function openAddNotice() {
  var body = '<label class="field"><span>공지 제목</span><input id="nv_title" placeholder="예) [안전] 11/27(금) 정기 안전교육 안내"></label>' +
    '<label class="field"><span>내용</span><textarea id="nv_body" rows="5" placeholder="현장 인원에게 전달할 내용을 적어 주세요"></textarea></label>' +
    '<label class="chk" style="margin-top:12px"><input type="checkbox" id="nv_pin"> 상단에 고정 (필독)</label>' +
    '<label class="chk" style="margin-top:6px"><input type="checkbox" id="nv_push" checked> 올리면서 기술인 전체에게 <b>팝업·알람</b> 보내기</label>' +
    '<div class="banner">올리면 기술인 홈 <b>맨 위 공지 카드</b>에 바로 표시됩니다.</div>';
  openSheet('새 공지 올리기', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="createNotice">공지 올리기</button>');
}

/* =========================================================
   📢 기술인 전체 알림 (공지사항 · 토요일 출근 조사)
   — 관리자 암호로 확인한 뒤 Edge Function(broadcast-push)이
     재직 중인 기술인 전원의 휴대폰에 팝업·소리 알림을 보낸다.
   ========================================================= */
function openPushBroadcast(kind, id, title, body) {
  if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
  state.ui.pushBroadcast = { kind: kind, id: id, title: title, body: body };
  var code = adminCodeGet();
  var html = '<div class="banner">재직 중인 <b>기술인 전체</b>의 휴대폰에 팝업·소리 알림이 울립니다.<br>알림을 받은 사람이 누르면 앱이 열립니다.</div>' +
    '<div class="sect"><div class="sect-t">보낼 알림</div>' +
    '<div class="kv"><span>제목</span><b>' + esc(title) + '</b></div>' +
    '<div class="kv"><span>내용</span><b style="white-space:pre-wrap">' + esc(body || '') + '</b></div></div>' +
    '<label class="field" style="margin-top:8px"><span>🔐 관리자 암호</span>' +
    '<input id="bc_code" type="password" value="' + esc(code) + '" placeholder="관리자 암호를 입력하세요"></label>' +
    '<div class="hint">보낸 뒤에는 취소할 수 없어요. 내용을 확인하고 눌러 주세요.</div>';
  openSheet('📢 기술인 전체 알림', html,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="broadcastSend">전체에게 보내기</button>');
}

/* =========================================================
   기술인 화면
   ========================================================= */
function workerView() {
  var p = me();
  if (!p) { return ''; }
  if (p.status === 'resigned') { return resignedWorkerView(p); }
  if (state.ui.workerTab === 'contacts') { return contactsView(p); }
  if (state.ui.workerTab === 'report') { return teamReport(p); }
  if (state.ui.workerTab === 'resources') { return resourcesView(); }
  if (state.ui.workerTab === 'lifting') { return liftingView(); }
  return workerHome(p);
}

function resignedWorkerView(p) {
  return '<div class="hello"><span class="av lg">' + esc(p.name.slice(0, 1)) + '</span><div>' +
    '<div class="h-name">' + esc(p.name) + ' 님</div>' +
    '<div class="muted">' + teamLabel(p.teamId) + ' · 퇴사 처리됨</div></div></div>' +
    '<div class="card">' +
    '<div class="sec-t">퇴사 처리 완료</div>' +
    '<div class="kv"><span>퇴사일</span><b>' + (p.resign ? longDate(p.resign.date) : '-') + '</b></div>' +
    '<div class="kv"><span>퇴사 사유</span><b>' + (p.resign ? esc(p.resign.reason) + (p.resign.text ? ' · ' + esc(p.resign.text) : '') : '-') + '</b></div>' +
    '<div class="hint">퇴사자는 출근 대상 · 조 편성 · 평균단가 계산에서 자동으로 제외되고, 관리자 <b>퇴사자 보관함</b>에 보관됩니다.</div>' +
    '</div>' +
    '<div class="foot-note">다시 일하게 되면 관리자에게 <b>복직 처리</b>를 요청해 주세요</div>';
}

function workerHome(p) {
  var a = todayAtt(p);
  var edit = !!state.ui.timeEdit;
  var hol = isHol(todayKey());        /* 일요일 = 휴일 · 0공수 (v52) */
  var holWork = hol && attWorked(a);  /* 일요일 특근 기록이 있으면 그대로 보여 준다 */

  var attInner;
  if (edit) {
    attInner =
      '<div class="grid2 att-edit">' +
      '<label class="field"><span>출근 시각</span><input type="time" id="te_in" value="' + (a && a.in ? a.in : '') + '"></label>' +
      '<label class="field"><span>퇴근 시각</span><input type="time" id="te_out" value="' + (a && a.out ? a.out : '') + '"></label>' +
      '</div>' +
      '<div class="btn-row">' +
      '<button class="btn btn-ghost" data-act="timeEditCancel">취소</button>' +
      '<button class="btn btn-primary" data-act="saveTimeEdit">시간 저장</button>' +
      '</div>' +
      '<div class="hint">늦게 찍었을 때 실제 시각으로 고쳐 주세요. 저장하면 관리자 <b>전체 현황</b> · <b>한달 공수표</b>에 <b>(수정됨)</b>으로 바로 반영됩니다.</div>';
  } else if (hol && !holWork) {
    attInner =
      '<div class="hol-today">' +
      '<div class="hol-today-ic">☀️</div>' +
      '<div class="hol-today-t">일요일 · 휴일</div>' +
      '<div class="hol-today-s">오늘은 출근일이 아니에요 · 공수 <b>0</b></div>' +
      '</div>' +
      '<button class="btn btn-line sm block" style="margin-top:9px" data-act="timeEditOpen">일요일 특근 기록이 있으면 직접 입력</button>' +
      '<div class="hint">일요일은 근태 기록이 없으면 자동으로 <b>0공수</b>로 계산됩니다. 실제로 나와 일한 경우에만 특근 출퇴근을 넣으면 그 시간으로 공수가 계산됩니다.</div>';
  } else {
    attInner =
      '<div class="atttimes">' +
      '<div class="attbox' + (a && a.in ? ' on' : '') + '"><div class="lab">출근</div><div class="val' + (a && a.in ? '' : ' dim') + '">' +
      (a && a.in ? a.in + edMark(a.inEdited) : '미등록') + '</div></div>' +
      '<div class="attbox' + (a && a.out ? ' out' : '') + '"><div class="lab">퇴근</div><div class="val' + (a && a.out ? '' : ' dim') + '">' +
      (a && a.out ? a.out + edMark(a.outEdited) + (isFutureOut(a) ? ' <span class="muted">예정</span>' : '') : '미등록') + '</div></div>' +
      '</div>' +
      '<div class="btn-row">' +
      '<button class="btn btn-in" data-act="clockIn"' + (a && a.in ? ' disabled' : '') + '>출근하기</button>' +
      '<button class="btn btn-out" data-act="clockOut"' + (a && a.in && !a.out ? '' : ' disabled') + '>퇴근하기</button>' +
      '</div>' +
      (a && a.in ? '<button class="btn btn-line sm block time-edit-btn" data-act="timeEditOpen">🕘 시간 수정' + (a.out ? ' · 출근 / 퇴근' : ' · 출근만 기록됨') + '</button>' : '') +
      (holWork ? '<div class="wt-line">☀️ 일요일 <b>특근</b> 기록 · 이 시간으로 공수를 계산합니다</div>' : '') +
      '<button class="btn btn-line sm block" style="margin-top:8px" data-act="earlyLeaveOpen">🏃 조퇴 신청</button>' +
      (a && a.in && a.out ? '<div class="done-line">오늘 근무 완료 · ' + a.in + ' ~ ' + a.out + ' · ' + fmtGs(gongsuOf(a)) + '공수</div>' : '') +
      (a && a.in && !a.out ? '<div class="small-note">퇴근할 때 <b>퇴근하기</b>를 눌러 주세요. 누른 시각이 관리자 화면에 바로 표시됩니다.</div>' : '');
  }

  var wtToday = attTypeOf(p, todayKey());
  var eduToday = wtToday === 'edu';
  var attCard =
    '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">오늘 근태</div><div class="muted">' + longDate(todayKey()) + '</div></div>' +
    '<div class="clock" id="liveClock">' + nowHM() + '</div></div>' +
    (wtToday && !edit && !eduToday ? '<div class="wt-line">' + workTypeBadge(wtToday) + ' 오늘은 <b>' + workTypeLabel(wtToday) + '</b> 근무로 등록되어 있어요 <span class="muted">(관리자 등록 · 기본 1공수)</span></div>' : '') +
    (eduToday && !edit ? '<div class="wt-line">' + workTypeBadge('edu') + ' 오늘은 <b>교육중</b>으로 등록되어 있어요 <span class="muted">(관리자 등록 · 현장 출근·공수 없음)</span></div>' +
      '<div class="small-note">교육중인 날은 현장 출근 기록이 필요 없고 공수는 <b>0</b>입니다. 잘못되었다면 관리자에게 알려 주세요.</div>' : attInner) +
    '</div>';

  var leaveCard =
    '<div class="card">' +
    '<div class="sec-t">휴무 신청</div>' +
    '<div class="muted" style="margin-top:2px">휴무 날짜와 사유를 남기면 관리자 현황에 바로 반영됩니다.</div>' +
    '<div class="grid2">' +
    '<label class="field"><span>휴무 날짜</span><input type="date" id="leaveDate" value="' + todayKeyAdd(1) + '"></label>' +
    '<label class="field"><span>사유</span><input id="leaveReason" placeholder="예) 병원 진료"></label>' +
    '</div>' +
    '<label class="field"><span>소속 팀</span><select id="leaveTeam">' + teamOptionsHTML(p.teamId) + '</select></label>' +
    '<label class="field"><span>보고 대상</span><input id="leaveReport" type="text" placeholder="예) 박서하 관리자 또는 현장 리더 이름"></label>' +
    '<div class="hint" style="margin-top:5px">보고한 사람 이름을 직접 적어 주세요. 비워 두면 <b>관리자</b>로 기록됩니다.</div>' +
    '<button class="btn btn-ghost sm block" style="margin-top:10px" data-act="applyLeave">휴무 신청하기</button>' +
    '<div class="divider"></div>' +
    '<div class="muted" style="font-weight:800;color:#475467">신청 내역</div>' +
    '<div id="homeLeaveList">' + myLeaveRowsHTML(p) + '</div>' +
    '<div class="hint">신청한 휴무는 여기서 바로 <b>취소</b>할 수 있습니다. 내일 이후 날짜는 <b>정정</b>도 됩니다. (지난 날짜는 관리자에게)</div>' +
    '</div>';

  var earlyCard =
    '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">🏃 조퇴 신청</div>' +
    '<div class="muted">신청한 날짜의 조퇴 근무 시간이 공수에 바로 반영됩니다</div></div>' +
    '<button class="btn btn-line sm" data-act="earlyLeaveOpen">신청</button></div>' +
    '<div id="homeEarlyList">' + myEarlyRowsHTML(p) + '</div>' +
    '<div class="hint">신청하면 그 날짜 근태가 신청한 시간으로 바뀌고 관리자·팀장에게 <b>보고</b>됩니다. 오늘뿐 아니라 다른 날짜(과거·미래)도 신청할 수 있습니다. 승인되면 확정되고, 반려·취소하면 신청 전 근태로 돌아갑니다.</div>' +
    '</div>';

  var openResign = !!state.ui.resignOpen;
  var resignCard =
    '<div class="card">' +
    '<div class="card-head" style="cursor:pointer" data-act="toggleResign">' +
    '<div style="text-align:left"><div class="sec-t" style="color:#B42318">퇴사 신청</div><div class="muted">제출하면 퇴사자 보관함으로 이동합니다</div></div>' +
    '<span class="badge b-res">' + (openResign ? '접기' : '펼치기') + '</span></div>' +
    (openResign ?
      '<div class="resign-checks">' +
      '<label class="chk"><input type="checkbox" id="resignPaper"><span>사직서 작성 여부</span></label>' +
      '<label class="chk"><input type="checkbox" id="resignTbm"><span>TBM카드 반납 여부</span></label>' +
      '</div>' +
      '<div class="grid2" style="margin-top:4px">' +
      '<label class="field"><span>퇴사일자</span><input type="date" id="resignDate" value="' + todayKeyAdd(7) + '"></label>' +
      '<label class="field"><span>퇴사사유</span><select id="resignReason">' +
      '<option value="개인사유(직접입력)">개인사유(직접입력)</option>' +
      '<option value="부상(다쳐서)">부상(다쳐서)</option>' +
      '<option value="타현장 이동">타현장 이동</option>' +
      '<option value="계약만료">계약만료</option>' +
      '</select></label>' +
      '</div>' +
      '<label class="field" id="resignEtcWrap"><span>개인사유 내용</span><input id="resignEtc" placeholder="예) 가족 간호"></label>' +
      '<div class="banner">퇴사 처리되면 <b>출근 대상 · 조 편성 · 평균단가 계산에서 자동 제외</b>되고 퇴사자 보관함에 보관됩니다.</div>' +
      '<button class="btn btn-danger sm block" style="margin-top:10px" data-act="askResign">퇴사 신청 제출</button>'
      : '') +
    '</div>';

  return noticeBannerHTML('worker') + schedSummaryHTML() +
    '<div class="hello"><span class="av lg">' + esc(p.name.slice(0, 1)) + '</span><div>' +
    '<div class="h-name">' + esc(p.name) + ' 님</div>' +
    '<div class="muted">' + teamLabel(p.teamId) + ' · ' + esc(p.job) + ' · 한양이엔지(주) PCW</div></div></div>' +
    attCard + leaveCard + earlyCard + pdfQuickHTML() + resignCard +
    '<div class="foot-note">한양 pcw팀 · Supabase 실시간 저장</div>';
}

/* =========================================================
   연락처 (기술인) — 이름 · 직종 · 연락처 · 생년월일
   · 재직중(status = active) 기술인만 · 단가(daily_rate)는 화면에 절대 넣지 않는다
   · 이름을 누르면 [연락처에 저장(.vcf)] · [전화걸기] 시트가 열린다
   ========================================================= */
function contactPeople() {
  return state.people.filter(function (p) { return p.status === 'active'; })
    .slice()
    .sort(function (a, b) {
      return String(a.name).localeCompare(String(b.name), 'ko') ||
        String(a.job || '').localeCompare(String(b.job || ''), 'ko');
    });
}
/* 검색용 글자 : 이름 · 직종 · 전화(표시형·숫자만) · 생년월일(비공개면 제외) · 내 메모 */
function contactBirthVisible(p) {
  return !p.hideBirth || !!(state.auth && state.auth.personId === p.id);
}
function contactSearchKey(p) {
  var b = contactBirthVisible(p) ? String(p.birth || '').replace(/[^0-9]/g, '') : '';
  return normNameQ([
    p.name, p.job,
    p.phone, phoneDigits(p.phone),
    b, b.slice(2), b ? birthText(p.birth) : '',
    myMemoOf(p.id)
  ].join(' '));
}
/* 목록에 보이는 메모 한 줄 (길면 …) */
function memoShort(s) {
  var t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > 46 ? t.slice(0, 46) + '…' : t;
}
function contactsView(p) {
  var list = contactPeople();
  var myId = p ? p.id : '';
  var rows = list.map(function (w) {
    var tel = phoneDigits(w.phone);
    var bdOpen = contactBirthVisible(w);
    var memo = myMemoOf(w.id);
    return '<div class="p-row ct-row" data-act="contactOpen" data-id="' + w.id + '" data-name="' + esc(contactSearchKey(w)) + '">' +
      '<span class="av">' + esc(String(w.name || '?').slice(0, 1)) + '</span>' +
      '<span class="p-main">' +
      '<span class="ct-top"><b class="ct-name">' + esc(w.name) + '</b>' +
      (w.id === myId ? '<span class="tag tag-me">나</span>' : '') +
      '<span class="tag tag-job">' + esc(w.job || '기술인') + '</span></span>' +
      '<span class="ct-line">' +
      '<span class="ct-k">연락처</span><b class="ct-v">' + (tel ? esc(phonePretty(w.phone)) : '미등록') + '</b>' +
      '<span class="ct-sep">·</span>' +
      (bdOpen
        ? '<span class="ct-k">생년월일</span><b class="ct-v">' + (w.birth ? esc(birthText(w.birth)) : '미등록') + '</b>'
        : '<span class="ct-k">생년월일</span><b class="ct-v ct-v-dim">비공개</b>') +
      '</span>' +
      (memo ? '<span class="ct-memo">' + esc(memoShort(memo)) + '</span>' : '') +
      '</span>' +
      '<span class="ct-go">›</span></div>';
  }).join('');

  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">📒 연락처</div>' +
    '<div class="muted">한양이엔지(주) PCW팀 · 재직 기술인</div></div>' +
    '<span class="muted" data-count="contacts">' + list.length + '명</span></div>' +
    nameSearchHTML('contacts', '이름 · 직종 · 전화 · 생년월일 · 메모 검색') +
    '<div class="ct-list" data-list="contacts">' +
    (rows || '<div class="empty">등록된 인원이 없습니다.</div>') +
    '<div class="empty q-empty hide">검색 결과가 없습니다.</div>' +
    '</div>' +
    '<div class="hint">이름을 누르면 <b>연락처에 저장</b>(휴대폰 주소록에 추가) 과 <b>전화걸기</b>를 고를 수 있어요.</div>' +
    '</div>' +
    '<div class="foot-note">한양 pcw팀 · 연락처는 재직 기술인 ' + list.length + '명만 표시됩니다</div>';
}

/* =========================================================
   작업일보 (기술인)
   ========================================================= */
/* 직전 일보의 작업위치 — 같은 조의 오늘 이전 최근 일보 (v45 자동 채움) */
function lastReportLocation(tid) {
  var prev = state.reports.filter(function (r) {
    return r.teamId === tid && r.date < todayKey() && String(r.location || '').trim();
  }).sort(function (a, b) {
    if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
    return (a.submittedAt || '') < (b.submittedAt || '') ? 1 : -1;
  })[0];
  return prev ? String(prev.location).trim() : '';
}
function ensureDraft(tid) {
  if (!state.draft || state.draft.teamId !== tid) {
    state.draft = {
      teamId: tid,
      memberIds: reportMemberIds(tid, todayKey()),   /* 휴무자 · 교육중은 처음부터 빠진다 (v40) */
      location: lastReportLocation(tid),             /* v45 — 직전 일보 작업위치로 미리 채움 */
      timeFrom: '08:00',
      timeTo: '17:00',
      content: '',   /* v45 — 기본 양식은 실제 값이 아니라 회색 placeholder 예시로만 보여 준다 */
      note: ''
    };
  }
  if (state.draft.note === undefined) { state.draft.note = ''; }
  return state.draft;
}

function recentReportsHTML(tid) {
  var list = state.reports.filter(function (r) { return r.teamId === tid; })
    .sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
      return (a.submittedAt || '') < (b.submittedAt || '') ? 1 : -1;
    }).slice(0, 3);
  if (!list.length) { return ''; }
  return '<div class="card">' +
    '<div class="card-head"><div class="sec-t">최근 제출</div><span class="muted">최근 ' + list.length + '건</span></div>' +
    list.map(function (r) {
      var day = parseInt(String(r.date).split('-')[2], 10);
      return '<div class="p-row" data-act="reportDetail" data-id="' + r.id + '">' +
        '<span class="av' + (r.date === todayKey() ? '' : ' green') + '">' + pad2(day) + '</span>' +
        '<span class="p-main"><span class="p-name">' + shortDate(r.date) + ' (' + wd(r.date) + ') · ' + esc(r.location || '-') + '</span>' +
        '<span class="p-sub">작성자 ' + esc(authorLabel(r)) + ' · 제출 ' + esc(r.submittedAt || '-') + '</span></span>' +
        '<span class="p-right"><span class="badge b-ok">제출</span></span></div>';
    }).join('') +
    '<div class="hint">누르면 작업일보 전체 내용을 볼 수 있어요.</div></div>';
}

function teamReport(p) {
  var tid = p.teamId;
  if (!tid) {
    return '<div class="card"><div class="card-head"><div class="sec-t">작업일보</div><span class="badge b-none">조 미배정</span></div>' +
      '<div class="empty"><span class="e-ic">🧩</span>아직 소속 조가 없습니다.<br>관리자 <b>팀·조</b>에서 조를 배정하면<br>작업일보를 작성할 수 있어요.</div></div>' +
      '<div class="foot-note">조 배정은 관리자(박서하)에게 요청해 주세요</div>';
  }
  var tk = todayKey();
  var t = teamById(tid);
  var todayRep = findReport(tid, tk);
  var editing = !!(todayRep && state.ui.reportRewrite === todayRep.id);   /* 작성자 본인이 고치는 중 */
  var rep = editing ? null : todayRep;
  var d = ensureDraft(tid);
  var exLabel = reportExcludedLabel(tid, tk);
  var exEl = exLabel ? '<div class="auto-ex">🙅 ' + esc(exLabel) + '</div>' : '';
  var skips = teamSkipsReport(t);   /* 관리자가 정한 일보 제외 조 (v50) */

  var head = '<div class="card"><div class="card-head"><div><div class="sec-t">작업일보</div>' +
    '<div class="muted">' + (t ? esc(t.name) : '') + ' · ' + longDate(tk) + (skips ? '' : ' · 마감 18:00') + '</div></div>' +
    (editing ? '<span class="badge b-edit">수정 중</span>' :
      (rep ? '<span class="badge b-ok">제출완료 ' + rep.submittedAt + '</span>' :
        (skips ? '<span class="badge b-skip">🙅 일보 제외</span>' : '<span class="badge b-bad">미제출</span>'))) + '</div>' +
    (skips
      ? '<div class="hint" style="margin-top:0">이 조는 관리자가 <b>작업일보 제외</b>로 정한 조입니다.</div>'
      : '<div class="hint" style="margin-top:0">우리 조 작업일보입니다. 현장에서 바로 적어 제출하면 관리자 <b>작업일보함</b>에 전달됩니다.</div>') +
    '</div>';

  /* 일보 제외 조 — 오늘 일보가 없으면 제출 양식 대신 안내 (v50) */
  if (skips && !todayRep) {
    return head +
      '<div class="card skip-card">' +
      '<div class="empty"><span class="e-ic">🙅</span>이 조는 <b>작업일보 제출 대상이 아닙니다.</b><br>' +
      '제출하지 않아도 <b>미제출</b>로 잡히지 않습니다.</div>' +
      '<div class="hint">일보가 필요해지면 관리자가 [팀·조]에서 <b>일보 제외</b>를 끄면 다시 작성할 수 있어요.</div>' +
      '</div>' + recentReportsHTML(tid) +
      '<div class="foot-note">작업일보는 관리자 <b>작업일보함</b>에서 취합합니다</div>';
  }

  if (rep) {
    var editable = canEditReport(rep, p);
    return head +
      '<div class="card">' +
      '<div class="kv"><span>작성자</span><b>' + esc(authorLabel(rep)) + '</b></div>' +
      '<div class="kv"><span>작업위치</span><b>' + esc(rep.location) + '</b></div>' +
      '<div class="kv"><span>작업시간</span><b>' + esc(rep.timeFrom) + ' ~ ' + esc(rep.timeTo) + '</b></div>' +
      '<div class="kv"><span>투입 인원</span><b>' + (rep.memberNames || []).length + '명</b></div>' +
      (function () {
        var inRep = reportExcludedPeople(tid, tk).filter(function (x) {
          return (rep.memberNames || []).indexOf(x.name) >= 0;
        });
        if (!inRep.length) { return ''; }
        return '<div class="auto-ex">🙅 이 일보 명단에 오늘 <b>휴무 · 교육중</b>인 ' +
          esc(inRep.map(function (x) { return x.name; }).join(', ')) + ' 님이 들어 있습니다.' +
          (editable ? ' <b>수정</b>에서 저장하면 작업 인원에서 자동으로 빠집니다.' : '') + '</div>';
      })() +
      (rep.updatedAt ? '<div class="kv"><span>마지막 수정</span><b>' + esc(rep.updatedAt) + (rep.updatedBy ? ' · ' + esc(rep.updatedBy) : '') + '</b></div>' : '') +
      '<div class="rep-content">' + esc(rep.content) + '</div>' +
      (rep.note ? '<div class="rep-note"><b>특이사항</b>' + esc(rep.note).replace(/\n/g, '<br>') + '</div>' : '') +
      '<div class="hint">제출 시각 ' + rep.submittedAt + ' · 관리자 작업일보함에 등록되었습니다.</div>' +
      (editable
        ? '<button class="btn btn-primary sm block rep-edit-btn" style="margin-top:12px" data-act="reportRewrite">✎ 작업일보 수정</button>' +
          '<div class="hint">작성한 본인과 관리자·팀장이 고칠 수 있어요. 저장하면 새 일보가 아니라 <b>이 일보가 수정</b>됩니다.</div>'
        : '<div class="auto-ex">✍️ ' + esc(authorLabel(rep)) + '님이 쓴 일보입니다. 작성한 사람만 수정할 수 있어요.</div>') +
      '</div>' + recentReportsHTML(tid);
  }

  var editBanner = editing
    ? '<div class="banner edit-banner">✎ <b>' + esc(authorLabel(todayRep)) + '</b> 일보를 고치는 중입니다. <b>수정 저장</b>을 누르면 새 일보가 아니라 이 일보가 바뀝니다.</div>'
    : '';

  return head +
    '<div class="card">' +
    editBanner +
    '<label class="field"><span>팀명</span><input value="' + (t ? esc(t.name) : '') + '" readonly></label>' +
    '<div class="field"><span>작업자 명단 · <b>' + d.memberIds.length + '명</b></span>' +
    '<div class="btn-row" style="margin:2px 0 4px">' +
    '<button class="btn btn-line sm" data-act="loadPrev">이전 명단 불러오기</button>' +
    '<button class="btn btn-line sm" data-act="loadPrevReport">이전 일보 불러오기</button>' +
    '</div>' +
    exEl +
    '<div class="chips">' +
    d.memberIds.map(function (id) {
      var q = personById(id);
      return q ? '<span class="chip">' + esc(q.name) + ' <i data-act="draftRemove" data-id="' + id + '">×</i></span>' : '';
    }).join('') +
    '<button class="chip add" data-act="draftAdd">＋ 추가</button>' +
    '</div></div>' +
    '<div class="grid2">' +
    '<label class="field"><span>작업위치</span><input data-draft="location" value="' + esc(d.location) + '" placeholder="P5 4F A-B 49-50"></label>' +
    '<label class="field"><span>작업시간</span><div class="time-row">' +
    '<input data-draft="timeFrom" value="' + esc(d.timeFrom) + '" inputmode="numeric">' +
    '<span>~</span>' +
    '<input data-draft="timeTo" value="' + esc(d.timeTo) + '" inputmode="numeric">' +
    '</div></label>' +
    '</div>' +
    '<div class="banner">물량이 없더라도 반드시 아래 양식을 포함해 주세요 · <b>서포트는 완전 설치 시 카운트</b></div>' +
    '<label class="field"><span>작업내용</span>' +
    '<textarea class="mono rep-input" rows="6" data-draft="content" placeholder="예) RD 용접 FINAL 0P&#10;RD 서포트 0EA">' + esc(d.content) + '</textarea></label>' +
    '<div class="hint">예시처럼 작업 내용과 수량(P / EA)을 적어 주세요. 글자를 쓰면 예시는 사라집니다.</div>' +
    '<label class="field"><span>특이사항</span>' +
    '<textarea rows="2" id="repNote" data-draft="note" placeholder="예)10:00~11:00정기교육으로 출문">' + esc(d.note || '') + '</textarea></label>' +
    '<div class="hint">교육 · 시험 · 자재 지연 등 전달할 내용을 적어 주세요. 없으면 비워 두셔도 됩니다.</div>' +
    (d.memberIds.length ? '' : '<div class="auto-ex">⚠️ 오늘 이 조의 작업 인원이 0명입니다. <b>＋ 추가</b>로 인원을 넣거나 관리자에게 확인해 주세요.</div>') +
    '<button class="btn btn-primary block" style="margin-top:11px" data-act="submitReport">' +
    (editing ? '수정 저장' : '작업일보 제출') + '</button>' +
    '</div>' +
    recentReportsHTML(tid) +
    '<div class="foot-note">' + (editing ? '수정하면 관리자 <b>작업일보함</b>에도 바로 반영됩니다' : '제출하면 관리자 <b>작업일보함</b>에 즉시 등록됩니다') + '</div>';
}

/* =========================================================
   📚 자료실 (v40 · 2026-12-02) — 도면 · 기타정보 · 안내
   · 기술인 · 팀장 · 관리자 모두 열람 / 관리자 · 팀장은 등록 · 삭제
   · 상단 검색(자료명 · 내용) + 분류 칩(전체 · 도면 · 기타정보 · 안내)
   · 저장: Supabase site_resources 테이블 + site-resources 버킷
   ========================================================= */
/* 분류는 DB resource_categories 가 기준 (v41). 못 읽었을 때만 기본 3종을 쓴다. */
var RES_CATS = [
  { key: 'drawing', label: '도면', ic: '📐' },
  { key: 'info', label: '기타정보', ic: '📄' },
  { key: 'guide', label: '안내', ic: '📌' }
];
function resCatList() {
  return (state.resCats && state.resCats.length) ? state.resCats : RES_CATS;
}
function resCat(key) {
  var l = resCatList();
  return l.filter(function (c) { return c.key === key; })[0] || l[0] || { key: key, label: key, ic: '📁' };
}
function resCatNames() {
  return resCatList().map(function (c) { return c.label; }).join(' · ');
}
function resFileKind(f) {
  var t = String((f && f.fileType) || '');
  var n = String((f && f.fileName) || '');
  if (t.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|bmp|heic)$/i.test(n)) { return 'img'; }
  if (t === 'application/pdf' || /\.pdf$/i.test(n)) { return 'pdf'; }
  return 'file';
}
function resIcon(f) {
  var k = resFileKind(f);
  return k === 'img' ? '🖼' : (k === 'pdf' ? '📕' : '📎');
}
function resSizeText(n) {
  if (!n) { return ''; }
  if (n < 1024 * 1024) { return Math.max(1, Math.round(n / 1024)) + 'KB'; }
  return (n / 1024 / 1024).toFixed(1) + 'MB';
}
function resSearchKey(r) {
  return normNameQ([r.title, r.description, r.fileName, resCat(r.category).label, r.by].join(' '));
}
/* 카드에 적는 파일 종류 — 아이콘 대신 글자(PDF · HWP · ZIP …)만 쓴다 (v42) */
function resExtText(r) {
  var m = /\.([a-z0-9]{1,6})$/i.exec(String((r && r.fileName) || ''));
  if (m) { return m[1].toUpperCase(); }
  if (resFileKind(r) === 'pdf') { return 'PDF'; }
  if (resFileKind(r) === 'img') { return 'IMG'; }
  return 'FILE';
}
/* 미리보기 칸 (위) — 이미지는 실제 사진, PDF 는 첫 페이지 썸네일, 나머지는 파일 종류 글자 */
function resPrevHTML(r) {
  var c = resCat(r.category);
  var kind = resFileKind(r);
  if (kind === 'img' && r.url) {
    return '<div class="rc-prev"><img src="' + esc(r.url) + '" alt="" loading="lazy" decoding="async"></div>';
  }
  if (kind === 'pdf' && r.url) {
    var cached = resThumbCached(r.url);
    if (cached) {
      return '<div class="rc-prev cut"><img src="' + cached + '" alt=""><span class="rc-tag">PDF</span></div>';
    }
    return '<div class="rc-prev wait" data-pdfthumb="' + esc(r.url) + '">' +
      '<span class="rc-ext">PDF</span><span class="rc-nopv">미리보기 없음</span>' +
      '<span class="rc-spin"></span><span class="rc-tag">PDF</span></div>';
  }
  if (!r.url) {
    /* 파일 없이 제목·설명만 올린 자료 — 설명을 미리보기 칸에 그대로 보여 준다 */
    if (r.description) {
      return '<div class="rc-prev plain note"><span class="rc-note-t">' +
        esc(String(r.description).replace(/\s+/g, ' ')) + '</span></div>';
    }
    return '<div class="rc-prev plain"><span class="rc-ext">' + esc(c.label) + '</span></div>';
  }
  return '<div class="rc-prev plain"><span class="rc-ext">' + esc(resExtText(r)) + '</span>' +
    '<span class="rc-nopv">미리보기 없음</span></div>';
}
function resCardHTML(r, canEdit) {
  var c = resCat(r.category);
  /* 자료 카드 — 관리자·팀장은 꾹 누르면 이름(제목) 변경 (v44) */
  return '<div class="res-card" data-act="resOpen" data-id="' + r.id + '" data-name="' + esc(resSearchKey(r)) + '"' +
    (canEdit ? ' data-res-lp="title" title="꾹 누르면 자료 이름 바꾸기"' : '') + '>' +
    resPrevHTML(r) +
    '<div class="rc-info">' +
    '<b class="rc-title">' + esc(r.title) + '</b>' +
    '<span class="rc-meta"><span class="res-cat c-' + c.key + '">' + c.ic + ' ' + c.label + '</span>' +
    '<span class="rc-file">' + (r.fileName ? esc(r.fileName) : '') + '</span>' +
    '<span class="rc-date">' + (r.fileName ? '· ' : '') + esc(shortDate(r.addedAt)) + ' 등록</span></span>' +
    '</div></div>';
}
/* 업로드 진행 표시 (v48) — actions.js 의 resUploading · resActive · resQueue 를 읽는다 */
function resProgressHTML() {
  var busy = (typeof resUploading !== 'undefined') && resUploading;
  var q = (typeof resQueue !== 'undefined' && resQueue) ? resQueue.length : 0;
  if (!busy && !q) { return ''; }
  var parts = [];
  if (busy) { parts.push('올리는 중 1건'); }
  if (q) { parts.push('대기 ' + q + '건'); }
  var now = (typeof resActive !== 'undefined' && resActive && resActive.title) ? resActive.title : '';
  return '<div class="res-queue">' +
    '<div class="rq-row"><span class="rq-ic">📤</span><b>' + esc(parts.join(' · ')) + '</b></div>' +
    '<div class="rq-sub"' + (now ? '' : ' style="margin-top:3px"') + '>' +
    (now ? '<b class="rq-now">' + esc(now) + '</b> · ' : '') +
    (q ? '앞 파일이 끝나면 자동으로 이어서 올라가요' : '끝나면 목록에 바로 반영돼요') + '</div></div>';
}
function resourcesView() {
  var canEdit = canManageResources();
  var cat = state.ui.resCat || 'all';
  var all = state.resources.slice().sort(function (a, b) {
    if (a.addedAt !== b.addedAt) { return a.addedAt < b.addedAt ? 1 : -1; }
    return 0;
  });
  var list = cat === 'all' ? all : all.filter(function (r) { return r.category === cat; });
  var counts = { all: all.length };
  var cats = resCatList();
  cats.forEach(function (c) { counts[c.key] = all.filter(function (r) { return r.category === c.key; }).length; });
  /* 분류 칩 — 관리자·팀장은 꾹 누르면 이름 · 아이콘 변경 (v41) */
  var chips = '<div class="res-chips">' +
    '<button class="res-chip' + (cat === 'all' ? ' on' : '') + '" data-act="resCat" data-cat="all">전체 <b>' + counts.all + '</b></button>' +
    cats.map(function (c) {
      return '<button class="res-chip' + (cat === c.key ? ' on' : '') + '" data-act="resCat" data-cat="' + esc(c.key) + '"' +
        (canEdit ? ' data-res-lp="1" title="꾹 누르면 이름 · 아이콘 바꾸기"' : '') + '>' +
        esc(c.ic) + ' ' + esc(c.label) + ' <b>' + (counts[c.key] || 0) + '</b></button>';
    }).join('') +
    (canEdit ? '<button class="res-chip res-chip-add" data-act="resCatAdd" aria-label="분류 추가">＋</button>' : '') +
    '</div>';
  var catHint = canEdit ? '<div class="res-lp-hint">분류 칩을 <b>꾹 누르면</b> 이름 · 아이콘을 바꿀 수 있어요 · <b>＋</b> 로 분류 추가<br>자료 카드를 <b>꾹 누르면</b> 그 자료 이름(제목)을 바꿀 수 있어요</div>' : '';
  var rows = list.map(function (r) { return resCardHTML(r, canEdit); }).join('');
  var emptyMsg = all.length
    ? '이 분류에 올린 자료가 없습니다.'
    : (canEdit ? '아직 올린 자료가 없습니다.<br>아래 <b>＋ 자료 올리기</b>로 자료를 올려 주세요.' : '관리자가 아직 자료를 올리지 않았습니다.');
  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">📚 자료실</div>' +
    '<div class="muted">' + esc(resCatNames()) + '를 바로 보고 찾을 수 있어요</div></div>' +
    '<span class="muted" data-count="resources">' + all.length + '건</span></div>' +
    nameSearchHTML('resources', '자료명 · 내용 검색...') +
    chips + catHint + resProgressHTML() +
    (canEdit ? '<button class="btn btn-line sm block res-add" data-act="resNew">＋ 자료 올리기</button>' : '') +
    '<div class="res-list" data-list="resources">' +
    (rows || '<div class="empty res-empty"><span class="e-ic">📚</span>' + emptyMsg + '</div>') +
    '<div class="empty q-empty">검색 결과가 없습니다.</div>' +
    '</div>' +
    '<div class="hint">제목 · 설명 · 파일명으로 바로 검색되고, <b>' + esc(resCatNames()) + '</b> 로 나눠 볼 수 있어요.</div>' +
    '</div>' +
    '<div class="foot-note">자료는 관리자 · 팀장이 올리고, 기술인은 언제든 볼 수 있습니다</div>';
}

/* =========================================================
   현장 자료 (PDF)
   ========================================================= */
var DOC_CATS = [
  { key: 'risk', label: '위험성평가', btn: '위험성평가 확인하기', ic: '⚠️' },
  { key: 'spec', label: '시방서', btn: '시방서 확인하기', ic: '📘' }
];

function pdfQuickHTML() {
  var r = (state.docs.risk || [])[0];
  var s = (state.docs.spec || [])[0];
  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">현장 자료</div>' +
    '<div class="muted">위험성평가 · 시방서 PDF를 바로 열어 볼 수 있어요</div></div>' +
    '<span class="badge b-work">PDF</span></div>' +
    '<div class="btn-row">' +
    '<button class="btn btn-line sm" data-act="openPdf" data-id="' + (r ? r.id : '') + '"' + (r ? '' : ' disabled') + '>위험성평가 확인하기</button>' +
    '<button class="btn btn-line sm" data-act="openPdf" data-id="' + (s ? s.id : '') + '"' + (s ? '' : ' disabled') + '>시방서 확인하기</button>' +
    '</div></div>';
}

function pdfById(id) {
  var all = (state.docs.risk || []).concat(state.docs.spec || []);
  return all.filter(function (f) { return f.id === id; })[0] || null;
}

var pdfPreviewOpen = false;

function openPdf(id, keepPreview) {
  var f = pdfById(id);
  if (!f) { toast('등록된 PDF가 없어요.'); return; }
  if (!keepPreview) { pdfPreviewOpen = false; }
  var body =
    '<div class="pdf-cover">' +
    '<span class="pdf-cover-ic">PDF</span>' +
    '<div class="pdf-cover-main"><div class="pdf-cover-name">' + esc(f.name) + '</div>' +
    '<div class="pdf-cover-sub">' + (f.addedAt ? shortDate(f.addedAt) + ' 등록' : '등록됨') + '</div></div>' +
    '</div>' +
    '<div class="btn-row" style="margin-top:12px">' +
    '<a class="btn btn-ghost sm" href="' + esc(f.url) + '" target="_blank" rel="noopener">다운로드</a>' +
    '<a class="btn btn-primary sm" href="' + esc(f.url) + '" target="_blank" rel="noopener">PDF 열기</a>' +
    '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:8px" data-act="pdfPreviewToggle" data-id="' + f.id + '">' +
    (pdfPreviewOpen ? '미리보기 접기' : '여기서 미리보기') + '</button>' +
    (pdfPreviewOpen
      ? '<div class="pdf-view"><iframe class="pdf-frame" src="' + esc(f.url) + '" title="' + esc(f.name) + '"></iframe></div>'
      : '') +
    '<div class="hint"><b>PDF 열기</b>를 누르면 휴대폰 PDF 뷰어로 바로 열립니다.<br>열리지 않으면 <b>다운로드</b>를 눌러 주세요.</div>';
  openSheet('PDF', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

function pdfRowHTML(cat, f, isAdmin) {
  return '<div class="pdf-row">' +
    '<span class="pdf-ic">PDF</span>' +
    '<span class="pdf-main"><span class="pdf-name">' + esc(f.name) + '</span>' +
    '<span class="pdf-sub">' + (f.addedAt ? shortDate(f.addedAt) + ' 등록' : '') + '</span></span>' +
    '<button class="pdf-open" data-act="openPdf" data-id="' + f.id + '">열기</button>' +
    (isAdmin ? '<button class="doc-del" data-act="delPdf" data-id="' + f.id + '" data-cat="' + cat + '">삭제</button>' : '') +
    '</div>';
}

function docsViewerHTML(who) {
  var isAdmin = who === 'admin' && isAdminView();
  return '<div class="docs-grid">' + DOC_CATS.map(function (c) {
    var files = state.docs[c.key] || [];
    var latest = files[0];
    var list = files.length
      ? files.map(function (f) { return pdfRowHTML(c.key, f, isAdmin); }).join('')
      : '<div class="empty" style="padding:14px 4px">' + (isAdmin ? '아직 올린 PDF가 없습니다. 아래에서 파일을 올려 주세요.' : '관리자가 아직 등록하지 않았습니다.') + '</div>';
    return '<div class="card">' +
      '<div class="card-head"><div><div class="sec-t">' + c.ic + ' ' + c.label + '</div>' +
      '<div class="muted">' + (files.length ? 'PDF ' + files.length + '개 · 최근 등록 ' + shortDate(files[0].addedAt) : '등록된 PDF 없음') + '</div></div>' +
      '<span class="badge b-work">PDF</span></div>' +
      '<button class="btn btn-primary block doc-open-btn" data-act="openPdf" data-id="' + (latest ? latest.id : '') + '"' + (latest ? '' : ' disabled') + '>' + c.btn + '</button>' +
      '<div class="pdf-list">' + list + '</div>' +
      (isAdmin
        ? '<label class="upload-box"><input type="file" accept="application/pdf,.pdf" class="pdf-in" data-cat="' + c.key + '" hidden>' +
          '<span class="ub-ic">＋</span><span class="ub-tx">' + c.label + ' PDF 파일 업로드</span></label>'
        : '') +
      '</div>';
  }).join('') + '</div>' +
    '<div class="foot-note">' + (isAdmin
      ? 'PDF는 Supabase Storage <b>site-docs</b> 버킷에 저장됩니다 · 파일당 50MB까지'
      : '자료는 관리자가 등록 · 교체합니다') + '</div>';
}

/* =========================================================
   일정 달력 (홈)
   ========================================================= */
function schedMonthKey() {
  var mk = state.ui.schedMonth || todayKey().slice(0, 7);
  return /^\d{4}-\d{2}$/.test(mk) ? mk : todayKey().slice(0, 7);
}
function schedSelDate() {
  var d = state.ui.schedDate || todayKey();
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : todayKey();
}
function schedTimeText(s) { return s.time ? esc(s.time) : '종일'; }

function monthDayLabel(k) {
  var p = String(k).split('-');
  return parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일';
}

/* 홈에 보이는 한 줄 요약 카드 — 누르면 전체 달력이 열린다 */
function schedSummaryHTML() {
  var tk = todayKey();
  var day = tk;
  var list = schedulesOn(tk).slice().sort(schedSort);
  if (!list.length) {
    var future = (state.schedules || []).filter(function (s) { return s.date > tk; }).sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
      return schedSort(a, b);
    });
    if (future.length) { day = future[0].date; list = schedulesOn(day).slice().sort(schedSort); }
  }
  var main;
  if (list.length) {
    var mineList = list.filter(schedIsMine);
    var pick = mineList.length ? mineList[0] : list[0];
    main = '<b class="sched-sum-date">' + monthDayLabel(day) + '</b>' +
      '<span class="sched-sum-title">' + esc(pick.title) + '</span>' +
      (mineList.length ? '<span class="sched-sum-mine">👤 내 일정</span>' : '') +
      (list.length > 1 ? '<span class="sched-sum-more">외 ' + (list.length - 1) + '건</span>' : '');
  } else {
    main = '<b class="sched-sum-date">' + monthDayLabel(tk) + '</b>' +
      '<span class="sched-sum-title none">등록된 일정 없음</span>';
  }
  return '<button class="card sched-sum" data-act="openSchedCal">' +
    '<span class="sched-sum-flag">📅 일정</span>' +
    '<span class="sched-sum-main">' + main + '</span>' +
    '<span class="sched-sum-go">달력 ›</span>' +
    '</button>';
}

function schedCalendarHTML() {
  var mk = schedMonthKey();
  var sel = schedSelDate();
  var p = mk.split('-');
  var y = parseInt(p[0], 10), m = parseInt(p[1], 10);
  var firstDow = new Date(y, m - 1, 1).getDay();
  var last = new Date(y, m, 0).getDate();
  var tk = todayKey();
  var cells = [];
  var i;
  for (i = 0; i < firstDow; i++) { cells.push('<span class="sched-cell blank"></span>'); }
  for (var d = 1; d <= last; d++) {
    var k = y + '-' + pad2(m) + '-' + pad2(d);
    var n = schedulesOn(k).length;
    var cls = 'sched-cell';
    if (k === sel) { cls += ' sel'; }
    if (k === tk) { cls += ' today'; }
    if (n) { cls += ' has'; }
    cells.push('<span class="' + cls + '" data-act="schedPick" data-d="' + k + '" role="button" tabindex="0">' +
      '<span class="n">' + d + '</span>' +
      (n ? '<span class="sched-dot">' + (n > 1 ? n : '') + '</span>' : '') + '</span>');
  }
  while (cells.length % 7 !== 0) { cells.push('<span class="sched-cell blank"></span>'); }

  var list = schedulesOn(sel).slice().sort(schedSort);
  var rows = list.length ? list.map(function (s) {
    var mine = schedIsMine(s);
    return '<div class="sched-item' + (mine ? ' mine' : '') + '">' +
      '<span class="sched-time">' + schedTimeText(s) + '</span>' +
      '<span class="sched-main"><span class="sched-title">' + esc(s.title) +
        (mine ? ' <span class="badge b-mine">내 일정</span>' : '') + '</span>' +
      '<span class="sched-who">' + (schedIsAll(s) ? '👥 전체' : '👤 ' + esc(schedTargetText(s))) + '</span>' +
      (s.memo ? '<span class="sched-memo">' + esc(s.memo).replace(/\n/g, '<br>') + '</span>' : '') + '</span>' +
      (canManage() ? '<span class="sched-acts">' +
        '<button class="sched-ib" data-act="schedEdit" data-id="' + esc(s.id) + '" aria-label="일정 수정">✎</button>' +
        '<button class="sched-ib del" data-act="schedAskDel" data-id="' + esc(s.id) + '" aria-label="일정 삭제">🗑</button></span>' : '') +
      '</div>';
  }).join('') : '<div class="sched-empty">등록된 일정이 없습니다</div>';

  return '<div class="card sched-card">' +
    '<div class="card-head">' +
    '<div><div class="sec-t">📅 ' + monthDayLabel(sel) + ' (' + wd(sel) + ')</div><div class="muted">이번 달 ' + schedMonthCount(mk) + '건 · ' + longDate(sel) + '</div></div>' +
    '<div class="sched-nav">' +
    '<button class="sched-arrow" data-act="schedPrev" aria-label="이전 달">‹</button>' +
    '<b class="sched-month">' + monthLabel(mk) + '</b>' +
    '<button class="sched-arrow" data-act="schedNext" aria-label="다음 달">›</button>' +
    '</div></div>' +
    '<div class="sched-week">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w, idx) {
      return '<span class="sched-wd' + (idx === 0 ? ' sun' : idx === 6 ? ' sat' : '') + '">' + w + '</span>';
    }).join('') + '</div>' +
    '<div class="sched-grid">' + cells.join('') + '</div>' +
    '<div class="sched-dayhead">' +
    '<div class="sched-daytitle">' + longDate(sel) + (sel === todayKey() ? ' <span class="badge b-work">오늘</span>' : '') + '</div>' +
    (canManage() ? '<button class="btn btn-line sm" data-act="schedNew">+ 일정 추가</button>' : '') +
    '</div>' +
    '<div class="sched-list">' + rows + '</div>' +
    (!canManage() ? '<div class="hint">일정 등록·수정은 관리자·팀장만 할 수 있습니다.</div>' : '') +
    '</div>';
}

/* 일정 작성 상태 초기화 — 대상자 고르기 창을 다녀와도 적던 값이 남아 있게 (v50) */
function schedEditState(key) {
  var cur = state.ui.schedEdit;
  if (!cur || cur.id !== key) {
    var s = key ? schedById(key) : null;
    cur = {
      id: key,
      date: s ? s.date : schedSelDate(),
      title: s ? s.title : '',
      time: s ? s.time : '',
      memo: s ? s.memo : '',
      targets: s ? schedTargetIds(s).slice() : []
    };
    state.ui.schedEdit = cur;
  }
  return cur;
}

function schedTargetChipsHTML(list) {
  if (!list.length) {
    return '<div class="tgt-empty">아직 고른 대상자가 없어요 · 비워 두면 <b>전체 일정</b>으로 등록되고 알림은 가지 않습니다.</div>';
  }
  return '<div class="tgt-chips">' + list.map(function (id) {
    var p = personById(id);
    return '<span class="tgt-chip">👤 ' + esc(p ? p.name : '이름 없음') +
      '<button class="tgt-x" data-act="schedTargetDel" data-id="' + id + '" aria-label="' + esc(p ? p.name : '') + ' 빼기">✕</button></span>';
  }).join('') + '</div>';
}

function openScheduleSheet(id) {
  var key = id || '';
  var st = schedEditState(key);
  var d = st.date || schedSelDate();
  var n = st.targets.length;
  var body =
    '<label class="field"><span>날짜</span><input type="date" id="sc_date" value="' + esc(d) + '"></label>' +
    '<label class="field"><span>제목</span><input id="sc_title" value="' + esc(st.title) + '" placeholder="예) 정기 안전교육"></label>' +
    '<label class="field"><span>시간 <span class="muted">(선택)</span></span><input id="sc_time" value="' + esc(st.time) + '" placeholder="예) 08:30 또는 10:00~11:00"></label>' +
    '<label class="field"><span>메모 <span class="muted">(선택)</span></span><textarea id="sc_memo" rows="3" placeholder="예) 전 인원 참석, 교육 후 TBM">' + esc(st.memo) + '</textarea></label>' +
    '<div class="sect"><div class="sect-t">👤 누구 일정인가요? <span class="muted">(선택)</span></div>' +
    '<div class="muted" style="margin:2px 0 8px">대상자를 고르면 일정 목록에 <b>이름이 표시</b>되고, 저장할 때 <b>그 사람들에게만 알림</b>이 갑니다.</div>' +
    schedTargetChipsHTML(st.targets) +
    '<div class="btn-row" style="margin-top:8px">' +
    '<button class="btn btn-line sm" data-act="schedTargetPick">👤 대상자 고르기</button>' +
    (n ? '<button class="btn btn-ghost sm" data-act="schedTargetClear">비우기</button>' : '') +
    '</div></div>' +
    '<div class="banner">' + (n
      ? '<b>' + n + '명</b>에게 알림이 갑니다 · 등록하면 그 사람 폰에 팝업이 뜨고 홈 일정에 <b>내 일정</b>으로 표시됩니다.'
      : '대상자를 비워 두면 <b>전체 일정</b>입니다 · 홈 일정 달력에 보이지만 알림은 가지 않습니다.') + '</div>';
  openSheet(key ? '일정 수정' : '일정 추가', body,
    '<button class="btn btn-ghost" data-act="schedCancel">취소</button>' +
    '<button class="btn btn-primary" data-act="schedSave" data-id="' + (key ? esc(key) : '') + '">' + (key ? '저장' : '등록') + '</button>');
}

/* 대상자 고르기 — 일정 작성 값을 잠시 보관하고 사람 목록을 띄운다 */
function schedReadForm() {
  var st = state.ui.schedEdit || { id: '', date: schedSelDate(), title: '', time: '', memo: '', targets: [] };
  if ($('#sc_date')) { st.date = ($('#sc_date').value || '').trim() || st.date; }
  if ($('#sc_title')) { st.title = ($('#sc_title').value || '').trim(); }
  if ($('#sc_time')) { st.time = ($('#sc_time').value || '').trim(); }
  if ($('#sc_memo')) { st.memo = ($('#sc_memo').value || '').trim(); }
  state.ui.schedEdit = st;
  return st;
}

function openSchedTargetPicker() {
  var st = schedReadForm();
  var list = activePeople().slice().sort(pickSort);
  var body = '<div class="hint" style="margin:0 0 8px">일정을 알려 줄 사람을 눌러 주세요 · 여러 명 고를 수 있습니다.</div>' +
    (list.length ? list.map(function (p) {
      var on = st.targets.indexOf(p.id) >= 0;
      return '<div class="p-row tgt-row' + (on ? ' on' : '') + '" data-act="schedTargetToggle" data-id="' + p.id + '" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '">' +
        '<span class="skip-box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(p.name) + (p.role === 'leader' ? ' <span class="tag tag-leader">반장</span>' : '') + '</span>' +
        '<span class="p-sub">' + esc(teamLabel(p.teamId)) + ' · ' + esc(p.job) + '</span></span>' +
        '<span class="p-right">' + (on ? '<span class="badge b-mine">선택</span>' : '') + '</span></div>';
    }).join('') : '<div class="empty">재직 인원이 없습니다.</div>') +
    '<div class="hint">고른 대상자 <b>' + st.targets.length + '명</b></div>';
  openSheet('👤 일정 대상자 고르기', body,
    '<button class="btn btn-ghost" data-act="schedTargetDone">완료 · ' + st.targets.length + '명</button>');
}

/* 홈 요약 카드를 누르면 열리는 전체 달력 (시트) */
function openSchedSheet() {
  var sb = $('#sheetBody');
  var st = (sb && $('#sheetWrap').classList.contains('open')) ? sb.scrollTop : 0;
  openSheet('일정 달력', schedCalendarHTML(), '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
  if (sb) { sb.scrollTop = st; }
  state.ui.schedSheet = true;
}

/* =========================================================
   관리자 화면
   ========================================================= */
function adminView() {
  var tab = state.ui.adminTab;
  if (tab === 'teams') { return adminTeams(); }
  if (tab === 'reports') { return adminReports(); }
  if (tab === 'docs') { return docsViewerHTML('admin'); }
  if (tab === 'resources') { return resourcesView(); }
  return adminDash();
}

function adminDash() {
  var view = state.ui.adminDashView === 'gongsu' ? 'gongsu' : 'today';
  var seg = '<div class="seg big" style="margin-bottom:11px">' +
    '<button class="' + (view === 'today' ? 'on' : '') + '" data-act="adminDashView" data-v="today">오늘 현황</button>' +
    '<button class="' + (view === 'gongsu' ? 'on' : '') + '" data-act="adminDashView" data-v="gongsu">한달 공수표</button>' +
    '</div>';
  return seg + (view === 'gongsu' ? adminGongsu() : adminTodayBody());
}

function gsPeopleList() {
  var f = state.ui.adminGsTeam || 'all';
  var order = {};
  state.teams.forEach(function (t, i) { order[t.id] = i; });
  var list = activePeople();
  if (f === 'none') { list = list.filter(function (p) { return !p.teamId || !teamById(p.teamId); }); }
  else if (f !== 'all') { list = list.filter(function (p) { return p.teamId === f; }); }
  return list.sort(function (a, b) {
    var ta = a.teamId ? (order[a.teamId] === undefined ? 90 : order[a.teamId]) : 99;
    var tb = b.teamId ? (order[b.teamId] === undefined ? 90 : order[b.teamId]) : 99;
    if (ta !== tb) { return ta - tb; }
    if (a.role !== b.role) { return a.role === 'leader' ? -1 : 1; }
    return a.name.localeCompare(b.name, 'ko');
  });
}

function adminGongsu() {
  var mk = state.ui.gsMonth || todayKey().slice(0, 7);
  var f = state.ui.adminGsTeam || 'all';
  var mem = gsPeopleList();
  var days = monthDayKeys(mk);
  var totals = {};
  var grand = 0;
  mem.forEach(function (m) { totals[m.id] = gongsuMonthUpTo(m, mk); grand += totals[m.id]; });
  grand = Math.round(grand * 1000) / 1000;

  var unassigned = activePeople().filter(function (p) { return !p.teamId || !teamById(p.teamId); });
  var filters = [['all', '전체']].concat(state.teams.map(function (t) { return [t.id, t.name]; }));
  if (unassigned.length) { filters.push(['none', '미배정']); }
  var filterHtml = '<div class="filter-row">' + filters.map(function (x) {
    return '<button class="fchip' + (f === x[0] ? ' on' : '') + '" data-act="gsTeam" data-f="' + x[0] + '">' + esc(x[1]) + '</button>';
  }).join('') + '</div>';

  var nav = '<div class="month-nav">' +
    '<button data-act="gsMonth" data-d="-1">\u2039</button>' +
    '<span class="m-lab">' + monthLabel(mk) + '</span>' +
    '<button data-act="gsMonth" data-d="1">\u203a</button>' +
    '</div>';

  var teamSummary = '';
  if (f === 'all' && state.teams.length) {
    var rows = state.teams.map(function (t) {
      var m = teamMembers(t.id);
      var sum = 0;
      m.forEach(function (q) { sum += gongsuMonthUpTo(q, mk); });
      sum = Math.round(sum * 1000) / 1000;
      return { name: t.name, n: m.length, gs: sum };
    });
    if (unassigned.length) {
      var nsum = 0;
      unassigned.forEach(function (q) { nsum += gongsuMonthUpTo(q, mk); });
      rows.push({ name: '미배정', n: unassigned.length, gs: Math.round(nsum * 1000) / 1000 });
    }
    teamSummary = '<div class="gs-team">' +
      '<div class="gs-team-row head"><span>조</span><span class="tc">인원</span><span class="tg">월 공수</span><span class="ta">1인 평균</span></div>' +
      rows.map(function (r) {
        return '<div class="gs-team-row"><span>' + esc(r.name) + '</span><span class="tc">' + r.n + '명</span>' +
          '<span class="tg">' + fmtGs(r.gs) + '</span>' +
          '<span class="ta">' + (r.n ? fmtGs(Math.round((r.gs / r.n) * 1000) / 1000) : '-') + '</span></div>';
      }).join('') +
      '<div class="gs-team-row total"><span>전체</span><span class="tc">' + mem.length + '명</span>' +
      '<span class="tg">' + fmtGs(grand) + '공수</span>' +
      '<span class="ta">' + (mem.length ? fmtGs(Math.round((grand / mem.length) * 1000) / 1000) : '-') + '</span></div>' +
      '</div>';
  }

  var thead = '<tr><th class="gs-name">일자</th>' +
    mem.map(function (m) { return '<th class="gs-phead" data-act="openPerson" data-id="' + m.id + '" data-name="' + esc(m.name) + '">' + esc(m.name) + '</th>'; }).join('') +
    '<th class="gs-day">계</th></tr>';

  var rows = days.map(function (k) {
    var hol = isHol(k);   /* 일요일 = 휴일 · 기본 0공수 (v52) */
    var dsum = 0, worked = 0;
    var tds = mem.map(function (m) {
      var v = gongsuOn(m, k);
      var wt = attTypeOf(m, k);
      dsum += v;
      if (v) { worked++; }
      return '<td class="gs-c' + (v ? ' on v' + String(v).replace('.', '') : '') + (wt ? ' wt-' + wt : '') +
        '" data-v="' + v + '"' + (wt ? ' title="' + workTypeLabel(wt) + '"' : '') + '>' + (v ? fmtGs(v) : '·') + '</td>';
    }).join('');
    return '<tr' + (hol ? ' class="gs-hol"' : '') + '><td class="gs-name">' + shortDate(k) + '<em>' + wd(k) + '</em>' +
      (hol ? '<span class="gs-hol-b">' + (worked ? '특근' : '휴일') + '</span>' : '') + '</td>' + tds +
      '<td class="gs-day">' + (dsum ? fmtGs(Math.round(dsum * 1000) / 1000) : '·') + '</td></tr>';
  }).join('');

  var totalRow = '<tr class="gs-sum"><td class="gs-name">월 합계</td>' +
    mem.map(function (m) { return '<td class="gs-t" data-v="' + totals[m.id] + '">' + fmtGs(totals[m.id]) + '</td>'; }).join('') +
    '<td class="gs-day gs-t">' + fmtGs(grand) + '</td></tr>';

  var table;
  if (!mem.length) {
    table = '<div class="empty"><span class="e-ic">\ud83d\udc65</span>이 조에 인원이 없습니다.<br>다른 조를 선택해 보세요.</div>';
  } else if (!days.length) {
    table = '<div class="empty"><span class="e-ic">\ud83d\udcc5</span>이 달 공수 기록이 없습니다.<br>지난 달로 이동해 확인해 보세요.</div>';
  } else {
    table = '<div class="gs-wrap"><table class="gs-table"><thead>' + thead + '</thead><tbody>' + rows + totalRow + '</tbody></table></div>';
  }

  var sumCard = '';
  if (f !== 'all' && mem.length) {
    sumCard = '<div class="card">' +
      '<div class="card-head"><div class="sec-t">인원별 월 합계</div><span class="pill-mini">' + monthLabel(mk) + '</span></div>' +
      mem.map(function (m) {
        return '<div class="kv"><span>' + esc(m.name) + ' ' + (m.role === 'leader' ? '<span class="tag tag-leader">반장</span>' : '') + '</span>' +
          '<b>' + fmtGs(totals[m.id]) + '공수</b></div>';
      }).join('') +
      '</div>';
  }

  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">' + (f === 'all' ? '전체' : esc(teamLabel(f))) + ' · 한달 공수표</div>' +
    '<div class="muted">' + monthLabel(mk) + ' · <span data-count="gongsu">' + mem.length + '명</span></div></div>' +
    '<span class="badge b-work">총 ' + fmtGs(grand) + '공수</span></div>' +
    nav + filterHtml + nameSearchHTML('gongsu') +
    '<div data-list="gongsu">' + teamSummary + table +
    '<div class="empty q-empty hide">검색 결과가 없습니다.</div></div>' +
    '<div class="hint">공수 기준 · 점심 11:00~13:00 제외 · 출근은 분이 있으면 다음 정각부터 · <b>8시간 이하 = 시간 × 0.125</b> · <b>8시간 초과 = 1.0 + (초과 × 0.25)</b> · 휴무·미출근 0<br><b>일요일은 휴일</b>이라 기록이 없으면 전체 <b>0공수</b>입니다(특근으로 직접 넣은 출퇴근만 계산). 이름을 누르면 그 사람의 월 근태·공수 상세가 열립니다.</div>' +
    '</div>' + sumCard +
    '<div class="foot-note">날짜별 공수는 출퇴근 시각으로 자동 계산됩니다 · 시간을 수정하면 바로 다시 계산됩니다</div>';
}

/* TBM 리더 자격 알림 */
function tbmAlerts() {
  var out = [];
  activePeople().forEach(function (p) {
    (p.certs || []).forEach(function (c) {
      if (c.name !== 'TBM 리더' || !c.on || !c.exp) { return; }
      var du = daysUntil(c.exp);
      if (du !== null && du <= 30) { out.push({ p: p, exp: c.exp, du: du }); }
    });
  });
  return out.sort(function (a, b) { return a.du - b.du; });
}

function tbmAlertHTML() {
  var list = tbmAlerts();
  if (!list.length) { return ''; }
  var expired = list.filter(function (x) { return x.du < 0; }).length;
  var soon = list.length - expired;
  return '<div class="card tbm-card">' +
    '<div class="card-head"><div><div class="sec-t">⚠️ TBM 리더 자격 알림</div>' +
    '<div class="muted">만료 <b>' + expired + '명</b> · 30일 이내 만료 <b>' + soon + '명</b></div></div>' +
    '<span class="badge b-bad">확인 필요</span></div>' +
    '<div class="tbm-chips">' +
    list.map(function (x) {
      return '<button class="tbm-chip" data-act="openPerson" data-id="' + x.p.id + '">' +
        '<span class="nm">' + esc(x.p.name) + '</span>' +
        '<span class="du' + (x.du < 0 ? ' out' : '') + '">' + (x.du < 0 ? '만료 ' + Math.abs(x.du) + '일' : 'D-' + x.du) + '</span></button>';
    }).join('') +
    '</div>' +
    '<div class="hint">이름을 누르면 인원 상세에서 <b>TBM 리더 자격 만료일</b>을 바로 고칠 수 있어요.</div>' +
    '</div>';
}

/* ---------- 📋 오늘 인원 현황 요약 카드 ---------- */
/* 카톡 보고용 휴무자 명단 텍스트 */
function leaveCopyText(dateKey) {
  var k = dateKey || todayKey();
  var p = String(k).split('-');
  var head = parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일 ' + wd(k) + '요일 휴무자 명단';
  var list = [];
  peopleAsOf(k).forEach(function (x) {
    var l = leaveOn(x, k);
    if (l) { list.push({ name: x.name, reason: l.reason || '사유 미입력' }); }
  });
  list.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
  if (!list.length) { return head + ' : 없음'; }
  return head + '\n' + list.map(function (x, i) {
    return (i === 0 ? ': ' : '  ') + x.name + '(사유 : ' + x.reason + ')';
  }).join('\n');
}

/* ---------- 🏃 조퇴 명단 · [조퇴보고] 복사 양식 ---------- */
/* 그 날짜 조퇴자 (반려 제외) — 이름 순. [{p: 사람, e: 조퇴신청}] */
function earlyListFor(k) {
  var key = k || todayKey();
  var out = [];
  peopleAsOf(key).forEach(function (p) {
    (p.earlyLeaves || []).forEach(function (e) {
      if (e.date !== key) { return; }
      if ((e.status || 'pending') === 'rejected') { return; }
      out.push({ p: p, e: e });
    });
  });
  return out.sort(function (a, b) { return a.p.name.localeCompare(b.p.name, 'ko'); });
}
/* 카톡에 붙여넣는 [조퇴보고] 양식 — x = {p, e} 또는 {name, date, start, end, reason} */
function earlyReportText(x) {
  var e = (x && x.e) || x || {};
  var nm = (x && x.p) ? x.p.name : (e.name || '');
  var k = e.date || todayKey();
  var sp = String(k).split('-');
  var dateText = sp.length === 3
    ? (parseInt(sp[1], 10) + '월 ' + parseInt(sp[2], 10) + '일 ' + wd(k) + '요일')
    : String(k);
  return '[조퇴보고]\n' +
    '날짜 : ' + dateText + '\n' +
    '이름 : ' + nm + '\n' +
    '사유 : ' + (e.reason ? e.reason : '사유 미입력') + '\n' +
    '근무시간 : ' + (e.start || '') + '~' + (e.end || '');
}
/* 여러 명이면 사람 블록을 빈 줄(\n\n)로 구분해 한 번에 복사 */
function earlyReportAllText(k) {
  var list = earlyListFor(k);
  if (!list.length) { return ''; }
  return list.map(function (x) { return earlyReportText(x); }).join('\n\n');
}

function hcDateKey() {
  var d = state.ui && state.ui.hcDate;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : todayKey();
}
/* 그 날짜 기준 재직자 (그 뒤에 퇴사한 사람은 포함) */
function peopleAsOf(k) {
  return state.people.filter(function (p) {
    if (p.status !== 'resigned') { return true; }
    var rd = p.resign && p.resign.date;
    return !!(rd && rd > k);
  });
}
/* 그 날짜까지 퇴사한 사람 */
function resignedAsOf(k) {
  return state.people.filter(function (p) {
    if (p.status !== 'resigned') { return false; }
    var rd = p.resign && p.resign.date;
    return !rd || rd <= k;
  });
}
function hcOffList(ps, k) {
  var out = [];
  ps.forEach(function (p) {
    var l = leaveOn(p, k);
    if (l) { out.push({ id: l.id, name: p.name, reason: l.reason || '' }); }
  });
  return out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
}

/* 인원 현황 카드에 보이는 퇴사자 = 퇴사일로부터 7일 이내 (일주일 지나면 카드에서 숨김 · 보관함에는 그대로) */
function resignedInCard(tk) {
  return state.people.filter(function (p) {
    if (p.status !== 'resigned') { return false; }
    var rd = p.resign && p.resign.date;
    if (!rd) { return false; }
    if (rd > tk) { return false; }
    var gap = Math.round((parseKey(tk) - parseKey(rd)) / 86400000);
    return gap >= 0 && gap <= 7;
  }).sort(function (a, b) {
    var da = (a.resign && a.resign.date) || '';
    var db = (b.resign && b.resign.date) || '';
    return da === db ? a.name.localeCompare(b.name, 'ko') : (da < db ? 1 : -1);
  });
}

function adminHeadcountCard() {
  var tk = hcDateKey();
  var isToday = tk === todayKey();
  var allPs = peopleAsOf(tk);
  /* 총원 · 출력은 [총원에서 제외] 인원(김영필·이빈 등)과 교육 인원·근태 교육중을 빼고 센다 (v32 · v33) */
  var hc = headcountSplit(allPs, tk);
  var ps = hc.list;
  var res = resignedInCard(tk);
  var offs = hcOffList(ps, tk);
  var exOffs = hcOffList(hc.out.map(function (x) { return x.p; }), tk);
  var hol = isHol(tk);   /* 일요일 = 휴일 · 전체 0공수 (v52) */
  var nIn = 0, nNone = 0;
  ps.forEach(function (p) {
    if (leaveOn(p, tk)) { return; }
    var a = (p.attendance || {})[tk];
    if (a && a.in) { nIn++; }
    else if (!hol) { nNone++; }
  });
  var outCnt = hol ? nIn : Math.max(0, ps.length - offs.length);   /* 일요일 출력 = 특근 인원만 */
  var hcNote = headcountOutNote(allPs, tk);

  var earlies = earlyListFor(tk);
  var earlyRows = earlies.length
    ? '<div class="hc-list">' + earlies.map(function (x) {
      var e = x.e, st = e.status || 'pending';
      return '<div class="hc-row hc-el-row">' +
        '<span class="hc-name">' + esc(x.p.name) + '</span>' +
        '<span class="hc-sub">' + esc(e.start) + '~' + esc(e.end) + ' · ' +
        (e.reason ? esc(e.reason) : '사유 미입력') + '</span>' +
        '<span class="badge ' + leaveBadgeCls(st) + ' hc-el-bd">' + leaveStatusLabel(st) + '</span>' +
        (canManage() ? '<button class="hc-copy hc-copy-mini" data-act="copyEarlyReport" data-id="' + e.id + '">복사</button>' : '') +
        '</div>';
    }).join('') + '</div>'
    : '';

  var offList = offs.length
    ? (hol
      /* 일요일은 휴일 — 휴무 기록이 쌓여 있어도 줄 하나로만 보여 준다 (v52) */
      ? '<div class="hc-exline hc-hol-off">' + offs.map(function (o) {
        return esc(o.name) + (o.reason ? '(' + esc(o.reason) + ')' : '');
      }).join(', ') + '</div>'
      : '<div class="hc-list">' + offs.map(function (o) {
      return '<div class="hc-row"><span class="hc-name">' + esc(o.name) + '</span>' +
        '<span class="hc-sub">' + (o.reason ? '(' + esc(o.reason) + ')' : '(사유 미입력)') + '</span>' +
        (canManage() ? '<button class="hc-copy hc-copy-mini hc-edit" data-act="leaveDateEdit" data-id="' + o.id + '" data-src="hc" title="휴무 날짜 수정">날짜</button>' : '') +
        '</div>';
    }).join('') + '</div>')
    : '';

  var resList = res.length
    ? '<div class="hc-list">' + res.map(function (p) {
      var r = p.resign || {};
      return '<div class="hc-row"><span class="hc-name">' + esc(p.name) + '</span>' +
        '<span class="hc-sub">(' + (r.date ? String(r.date).replace(/-/g, '-') + ' 퇴사' : '퇴사') +
        (r.reason ? ' · ' + esc(r.reason) : '') + ')</span></div>';
    }).join('') + '</div>'
    : '';

  return '<div class="card hc-card">' +
    '<div class="hc-nav">' +
    '<button class="hc-arrow" data-act="hcDay" data-d="-1" aria-label="이전 날짜">‹</button>' +
    '<div class="hc-navmid"><div class="sec-t">📋 ' + mdLabel(tk) + ' 인원 현황</div>' +
    '<div class="muted">' + wd(tk) + '요일' + (isToday ? ' · 오늘' : '') + '</div></div>' +
    '<button class="hc-arrow" data-act="hcDay" data-d="1" aria-label="다음 날짜">›</button>' +
    '</div>' +
    (hol ? '<div class="hc-holbar">☀️ ' + wd(tk) + '요일 · <b>휴일</b> — 출근일이 아닙니다 · 전체 <b>0공수</b>' +
      (nIn ? ' · 특근 <b>' + nIn + '명</b>' : '') + '</div>' : '') +
    '<div class="hc-tools">' +
    (isToday ? '' : '<button class="hc-today" data-act="hcToday">오늘</button>') +
    '<button class="hc-month" data-act="hcMonth" data-date="' + tk + '">한달 보기</button>' +
    '<span class="hc-foot-inline">' + (hol
      ? (nIn ? '특근 <b>' + nIn + '</b> · 휴일 <b>0공수</b>' : '<b>휴일 · 전체 0공수</b>')
      : '출근 <b>' + nIn + '</b> · 미출근 <b>' + nNone + '</b>') + '</span>' +
    '</div>' +
    '<div class="hc-grid">' +
    '<button class="hc-item hc-item-go" data-act="scrollPeople" aria-label="인원별 출퇴근 목록으로 이동">' +
    '<div class="hc-num">' + ps.length + '</div><div class="hc-lab">총원</div>' +
    '<div class="hc-go">목록 보기 \u203a</div></button>' +
    '<div class="hc-item"><div class="hc-num c-off">' + offs.length + '</div><div class="hc-lab">휴무</div></div>' +
    '<div class="hc-item"><div class="hc-num c-out">' + outCnt + '</div><div class="hc-lab">' + (hol ? '특근' : '출력인원') + '</div></div>' +
    '</div>' +
    (hcNote ? '<div class="hc-exnote">' + esc(hcNote) + '</div>' : '') +
    '<div class="hc-sect">' +
    '<div class="hc-head2"><div class="hc-t">' + (hol ? '휴무 기록' : '휴무') + ' <b>' + offs.length + '명</b>' + (offs.length ? '' : ' <span class="hc-none-inline">(없음)</span>') +
    (hol && offs.length ? ' <span class="hc-sub2">일요일 휴일 · 집계 영향 없음</span>' : '') + '</div>' +
    (canManage() ? '<button class="hc-copy" data-act="leaveManage">휴무 관리</button>' : '') +
    (canManage() ? '<button class="hc-copy" data-act="copyLeaveList" data-date="' + tk + '">복사</button>' : '') +
    '</div>' +
    offList +
    (exOffs.length ? '<div class="hc-exline">총원 제외 휴무 · ' + exOffs.map(function (o) {
      return esc(o.name) + (o.reason ? '(' + esc(o.reason) + ')' : '');
    }).join(', ') + '</div>' : '') + '</div>' +
    '<div class="hc-sect hc-el-sect"><div class="hc-head2"><div class="hc-t">🏃 조퇴 <b>' + earlies.length + '명</b>' +
    (earlies.length ? '' : ' <span class="hc-none-inline">(없음)</span>') + '</div>' +
    (canManage() && earlies.length ? '<button class="hc-copy" data-act="copyEarlyReport" data-date="' + tk + '">전체 복사</button>' : '') +
    '</div>' +
    earlyRows + '</div>' +
    '<div class="hc-sect"><div class="hc-head2"><div class="hc-t">퇴사자 <b>' + res.length + '명</b>' +
    (res.length ? '' : ' <span class="hc-none-inline">(없음)</span>') + '</div>' +
    '<span class="hc-sub2">최근 7일</span></div>' +
    resList + '</div>' +
    '</div>';
}

/* ---------- 🎓 교육 인원 (v32 · 2026-12-01) — 신규자 서류관리에서 자동으로 가져온다 ----------
   · 카드는 두 칸 : 교육중 / 교육예정 — 칸을 누르면 명단 시트(data-act="eduOpen") 가 열린다
   · 교육 취소는 카드 아래 작은 버튼으로만 (칸은 두 개 그대로)
   · 교육 인원(교육중 · 교육예정 · 교육 취소)은 현장 총원·출력에서 빠진다 (store.js headcountSplit) */
function eduBadge(x, opt) {
  var st = x && x.status;
  if (opt && opt.ing) {
    return '<span class="badge b-edu-ing">교육 중</span>';
  }
  var cls = st === 'edu_cancel' ? 'b-edu-cancel' : (st === 'edu_ing' ? 'b-edu-ing' : 'b-edu-plan');
  var lab = st === 'submitted' ? '교육예정' : (EDU_STATUS_LABEL[st] || '교육');
  return '<span class="badge ' + cls + '">' + esc(lab) + '</span>';
}
function eduRowHTML(x, opt) {
  var meta = [];
  if (x.vendor) { meta.push(x.vendor); }
  if (x.job_role) { meta.push(x.job_role); }
  var isAtt = x && x.source === 'att';
  var nm = String(x.name || '');
  return '<div class="p-row edu-row">' +
    '<span class="av">' + esc(nm.slice(0, 1)) + '</span>' +
    '<span class="p-main"><span class="p-name">' + esc(nm) + ' ' + eduBadge(x, opt) + '</span>' +
    '<span class="p-sub">' + esc(meta.join(' · ')) + (meta.length ? ' · ' : '') +
    (isAtt ? '근태에서 교육중으로 지정 (현장 공수 0)' : '교육 ' + esc(eduRangeText(x))) + '</span></span>' +
    '</div>';
}
/* 교육 인원 기간 묶음 — 같은 기간이면 "11/30 ~ 12/07", 섞여 있으면 "여러 기간"
   근태에서 지정한 사람(기간 없음)은 기간 판단에서 빼고 "… 외"로만 덧붙인다 (v33) */
function eduBatchText(list) {
  var set = {}, attOnly = 0;
  (list || []).forEach(function (x) {
    if (x && x.source === 'att') { attOnly++; return; }
    set[eduRangeText(x)] = 1;
  });
  var keys = Object.keys(set);
  if (!keys.length) { return attOnly ? '근태 지정' : ''; }
  if (keys.length === 1) { return keys[0] + (attOnly ? ' 외' : ''); }
  return '여러 기간'; 
}
/* 카드의 한 칸 — 누르면 명단 시트가 열린다 */
function eduCell(kind, n, lab, mode, cls) {
  return '<button class="hc-item edu-cell" data-act="eduOpen" data-kind="' + kind + '" aria-label="' + lab + ' 명단 보기">' +
    '<div class="hc-num ' + cls + '">' + n + '</div>' +
    '<div class="hc-lab">' + lab + '</div>' +
    '<div class="hc-mode">' + esc(mode) + '</div>' +
    '<div class="edu-cell-go">명단 보기 <span>\u203a</span></div></button>';
}
function adminEduCard() {
  if (!isAdminView()) { return ''; }
  var tk = todayKey();
  var rows = eduRows();
  var now = eduNowRows(tk);
  var planAll = eduPlanList(tk);
  var cancels = eduCancelList();

  var planDate = /^\d{4}-\d{2}-\d{2}$/.test(String(state.ui.eduPlanDate || '')) ? state.ui.eduPlanDate : '';
  var planList = planDate ? planAll.filter(function (x) { return eduOnDate(x, planDate); }) : planAll;

  return '<div class="card edu-card">' +
    '<div class="card-head"><div><div class="sec-t">🎓 교육 인원</div>' +
    '<div class="muted">신규자 서류관리와 자동으로 연결 · ' + mdLabel(tk) + ' ' + wd(tk) + '요일</div></div>' +
    '<span class="pill-mini">총원에서 제외</span></div>' +
    '<div class="hc-grid edu-2">' +
    eduCell('now', now.length, '교육중', now.length ? eduBatchText(now) : '오늘 기준', 'c-in') +
    eduCell('plan', planList.length, '교육예정', planDate ? shortDate(planDate) + ' 일정' : '전체 예정', 'c-out') +
    '</div>' +
    (cancels.length ? '<button class="edu-cancel-btn" data-act="eduOpen" data-kind="cancel">교육 취소 ' + cancels.length + '명 보기 \u203a</button>' : '') +
    '<div class="edu-foot">' + (rows.length
      ? '칸을 누르면 누가 있는지 <b>명단</b>이 열립니다 · 교육 인원(신규자 서류관리 + 근태 <b>교육중</b>)은 <b>총원·출력·미출근</b>에서 빠집니다 · 근태 지정은 인원 이름을 눌러 <b>근무 유형</b>에서 고르면 됩니다.'
      : '불러온 교육 인원이 없습니다. 신규자 서류관리에서 상태를 <b>취합완료(교육예정) · 교육 중</b>으로 바꾸면 여기에 나옵니다.') +
    '</div>' +
    '</div>';
}
/* 한달 간단히 보기 — 날짜별 출근·휴무·퇴사 요약 */
function hcMonthHTML(mk) {
  var sp = String(mk).split('-');
  var y = parseInt(sp[0], 10), m = parseInt(sp[1], 10);
  var last = new Date(y, m, 0).getDate();
  var tk = todayKey();
  var rows = [];
  var tot = { in: 0, off: 0, res: 0, days: 0, empty: 0 };
  for (var d = 1; d <= last; d++) {
    var k = mk + '-' + pad2(d);
    var ps = peopleAsOf(k);
    var offs = hcOffList(ps, k);
    var rs = state.people.filter(function (p) {
      return p.status === 'resigned' && p.resign && p.resign.date === k;
    });
    var nIn = 0;
    ps.forEach(function (p) {
      if (leaveOn(p, k)) { return; }
      var a = (p.attendance || {})[k];
      if (a && a.in) { nIn++; }
    });
    tot.in += nIn; tot.off += offs.length; tot.res += rs.length;
    if (nIn || offs.length || rs.length) { tot.days++; }
    var hol = isHol(k);   /* 일요일은 기록이 없어도 '휴일 · 0공수' 로 남긴다 (v52) */
    var empty = !nIn && !offs.length && !rs.length;
    /* 기록 없는 날은 목록에서 빼고(오늘·일요일은 항상 표시) 아래에 몇 일인지 알려 준다 */
    if (hol) { tot.hol = (tot.hol || 0) + 1; }
    else if (empty && k !== tk) { tot.empty++; continue; }
    rows.push('<div class="hm-day' + (hol ? ' hol' : '') + (k === tk ? ' today' : '') + (k > tk ? ' fut' : '') + (empty ? ' empty' : '') + '" data-act="hcPick" data-date="' + k + '" role="button" tabindex="0">' +
      '<div class="hm-top"><span class="hm-d">' + shortDate(k) + ' <em>' + wd(k) + '</em>' +
      (k === tk ? ' <span class="hm-today">오늘</span>' : '') + '</span>' +
      '<span class="hm-cs">' +
      (hol && !nIn && !offs.length ? '<i class="hm-c hi-hol">휴일 · 0공수</i>'
        : '<i class="hm-c hi-in">' + (hol ? '특근 ' : '출근 ') + nIn + '</i>' +
          '<i class="hm-c hi-off">휴무 ' + offs.length + '</i>' +
          '<i class="hm-c hi-res">퇴사 ' + rs.length + '</i>') +
      '</span></div>' +
      (offs.length ? '<div class="hm-names">휴무 · ' + offs.map(function (o) {
        return esc(o.name) + (o.reason ? '(' + esc(o.reason) + ')' : '');
      }).join(', ') + '</div>' : '') +
      (rs.length ? '<div class="hm-names">퇴사 · ' + rs.map(function (x) { return esc(x.name); }).join(', ') + '</div>' : '') +
      '</div>');
  }
  return '<div class="month-nav">' +
    '<button data-act="hcMonthMove" data-d="-1" aria-label="이전 달">\u2039</button>' +
    '<span class="m-lab">' + monthLabel(mk) + '</span>' +
    '<button data-act="hcMonthMove" data-d="1" aria-label="다음 달">\u203a</button>' +
    '</div>' +
    '<div class="hm-sum">이번 달 <b>출근 연인원 ' + tot.in + '명</b> · <b>휴무 ' + tot.off + '명</b> · <b>퇴사 ' + tot.res + '명</b>' +
    '<br>기록이 있는 날 <b>' + tot.days + '일</b>' + (tot.hol ? ' · 일요일 휴일 <b>' + tot.hol + '일</b>' : '') + (tot.empty ? ' · 기록 없는 날 ' + tot.empty + '일' : '') + '</div>' +
    '<div class="hm-list">' + (rows.join('') || '<div class="empty">이 달 기록이 없습니다.</div>') + '</div>' +
    '<div class="hint">날짜별 <b>출근</b>은 그 날 출근 기록이 있는 인원, <b>휴무</b>는 휴무 신청(보고) 인원입니다.<br><b>일요일은 휴일</b>이라 출근·공수 없이 <b>0공수</b>로 보이며, 그 날 특근을 넣었을 때만 <b>특근 N</b>으로 나옵니다. 날짜를 누르면 그 날짜 현황으로 이동합니다.</div>';
}

function openHcMonth(mk) {
  openSheet('인원 현황 · 한달 보기',
    '<div id="hcMonthBox">' + hcMonthHTML(mk || hcDateKey().slice(0, 7)) + '</div>',
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

function adminTodayBody() {
  var allPs = activePeople();
  /* 오늘 현황도 총원과 같은 기준 — [총원에서 제외] 인원·교육 인원·근태 교육중은 세지 않는다 (v32 · v33) */
  var ps = headcountList(allPs, todayKey());
  var hcNote = headcountOutNote(allPs, todayKey());
  var eduPeople = attEduPeople(todayKey());
  var eduNameText = eduPeople.map(function (p) { return esc(p.name); }).join('·');
  var cnt = { in: 0, out: 0, off: 0, none: 0, sup: 0, shop: 0 };
  var wtList = [];
  var hol = isHol(todayKey());   /* 일요일 = 휴일 · 전체 0공수 (v52) */
  ps.forEach(function (p) {
    var a = todayAtt(p);
    var lv = leaveOn(p, todayKey());
    if (lv) { cnt.off++; }
    else if (a && a.in) {
      cnt.in++;
      if (a.out && !isFutureOut(a)) { cnt.out++; }
      if (a.type === 'support') { cnt.sup++; wtList.push(p); }
      else if (a.type === 'shop') { cnt.shop++; wtList.push(p); }
    }
    else if (!hol) { cnt.none++; }
  });
  var res = resignedPeople().length;
  var teams = avgByTeam();
  var maxAvg = Math.max.apply(null, teams.map(function (t) { return t.avg; }).concat([1]));
  var barRef = Math.max(200000, maxAvg);

  var statCard = '<div class="card">' +
    '<div class="card-head"><div class="sec-t">오늘 현황</div><div class="muted">' + longDate(todayKey()) + '</div></div>' +
    '<div class="stat-grid">' +
    '<div class="stat"><div class="s-num c-in">' + cnt.in + '</div><div class="s-lab">출근</div></div>' +
    '<div class="stat"><div class="s-num c-out">' + cnt.out + '</div><div class="s-lab">퇴근</div></div>' +
    '<div class="stat"><div class="s-num c-off">' + cnt.off + '</div><div class="s-lab">휴무</div></div>' +
    '<div class="stat"><div class="s-num c-res">' + res + '</div><div class="s-lab">퇴사 누적</div></div>' +
    '</div>' +
    '<button class="stat-foot sf-go" data-act="scrollPeople" aria-label="인원별 출퇴근 목록으로 이동">총 인원 <b>' + ps.length + '명</b> (퇴사자 제외) · ' +
    (hol ? '<b>일요일 휴일</b> · 전체 <b>0공수</b>' : '미출근 <b>' + cnt.none + '명</b>') +
    '<span class="sf-go-ic">목록 보기 \u203a</span></button>' +
    (hol ? '<div class="stat-foot hol-foot">☀️ 일요일은 출근일이 아니에요 · 근태 기록이 없으면 자동으로 <b>0공수</b>' +
      (cnt.in ? ' · 오늘 특근 <b>' + cnt.in + '명</b> (그 기록만 공수 계산)' : '') + '</div>' : '') +
    (hcNote ? '<div class="stat-foot hc-ex-foot">' + esc(hcNote) + '</div>' : '') +
    (eduPeople.length ? '<div class="stat-foot wt-foot">🎓 교육중 <b>' + eduPeople.length + '명</b> ' + eduNameText +
      ' <span class="muted">(총원·출력·미출근 제외 · 0공수)</span></div>' : '') +
    (wtList.length ? '<div class="stat-foot wt-foot">' +
      (cnt.sup ? '지원 <b>' + cnt.sup + '명</b>' : '') +
      (cnt.sup && cnt.shop ? ' · ' : '') +
      (cnt.shop ? '외부샵장 <b>' + cnt.shop + '명</b>' : '') +
      ' <span class="muted">(출근에 포함 · 1공수)</span></div>' : '') +
    '</div>';

  var avgCard = !isAdminView() ? '' : '<div class="card">' +
    '<div class="card-head"><div class="sec-t">평균 단가</div><span class="pill-mini">퇴사자 자동 제외</span></div>' +
    '<div class="avg-big"><b>' + won(overallAvg()) + '</b><span>원 / 1일</span></div>' +
    '<div class="avg-sub">전체 ' + allPs.length + '명 기준 · 단가 미입력 인원 제외 · 수정하면 즉시 다시 계산</div>' +
    '<div class="avg-teams">' +
    (teams.length ? teams.map(function (t) {
      var w = Math.round((t.avg / barRef) * 100);
      return '<div class="avg-row"><span class="an">' + esc(t.name) + '</span>' +
        '<span class="abar"><i style="width:' + w + '%"></i></span>' +
        '<span class="av2">' + won(t.avg) + '</span>' +
        '<span class="ac">' + t.count + '명</span></div>';
    }).join('') : '<div class="muted">아직 만든 조가 없습니다.</div>') +
    '</div></div>';

  var filters = [['all', '전체']].concat(state.teams.map(function (t) { return [t.id, t.name]; }));
  var rp = resignedPeople();
  var hasNone = activePeople().filter(function (p) { return teamKeyOf(p) === 'none'; }).length > 0;
  if (hasNone) { filters.push(['none', '미배정']); }
  var f = adminTeamSel();   /* v45 — 여러 조 동시 선택 ([] = 전체) */
  var rsel = dashRoleSel();
  var tOpen = !!state.ui.teamMenu;
  /* 팀 칩을 한 줄에 늘어놓지 않고 [전체 ▾] 드롭다운 하나로 (2026-11-27 요청) */
  var teamBtn = '<button class="fchip fteam' + (f.length ? ' on' : '') + '" data-act="adminTeamOpen" aria-expanded="' +
    (tOpen ? 'true' : 'false') + '" aria-label="조 선택">' +
    '<span class="ft-lab">' + esc(teamFilterLabel(f)) + '</span> <i>' + (tOpen ? '▴' : '▾') + '</i></button>';
  var roleBtn = '<button class="fchip ffilter' + (rsel.length ? ' on' : '') + '" data-act="dashRoleOpen" aria-expanded="' +
    (state.ui.dashRolePanel ? 'true' : 'false') + '">☑ 필터' + (rsel.length ? ' ' + rsel.length : '') +
    ' <i>' + (state.ui.dashRolePanel ? '▴' : '▾') + '</i></button>';
  var selN0 = Object.keys(bulkSel).length;
  var pickBtn = '<button class="fchip fall' + (selN0 ? ' on' : '') + '" id="bulkQuickBtn" data-act="bulkAll" aria-label="현재 목록 전체 선택">' +
    '☑️ <span class="fa-lab">전체 선택</span>' + (selN0 ? '<span class="fa-cnt">' + selN0 + '</span>' : '') + '</button>';
  var filterHtml = '<div class="filter-row frow-main">' + teamBtn + roleBtn + pickBtn + '</div>' +
    (tOpen ? teamMenuHTML(filters, f) : '') +
    (state.ui.dashRolePanel ? dashRolePanelHTML() : '');

  var list = adminPeopleList();
  var rows = list.map(function (p) {
    return '<div class="p-row" data-act="openPerson" data-id="' + p.id + '" data-name="' + esc(p.name) + '">' +
      '<input type="checkbox" class="bulk-chk" data-id="' + p.id + '"' + (bulkSel[p.id] ? ' checked' : '') + ' aria-label="' + esc(p.name) + ' 선택">' +
      '<span class="av">' + esc(p.name.slice(0, 1)) + '</span>' +
      '<span class="p-main"><span class="p-name">' + esc(p.name) + ' ' +
      (p.role === 'leader' ? '<span class="tag tag-leader">반장</span>' : '') +
      (p.lifting ? '<span class="tag tag-lift">양중</span>' : '') +
      (p.admin ? '<span class="tag tag-admin">관리자</span>' : '') + '</span>' +
      '<span class="p-sub">' + teamLabel(p.teamId) + ' · ' + birthText(p.birth) + '생' + (isAdminView() ? ' · ' + won(p.price) + '원' : '') + '</span></span>' +
      '<span class="p-right">' +
      (isAdminView() ? '<button class="lift-tgl' + (p.lifting ? ' on' : '') + '" data-act="liftQuickToggle" data-id="' + p.id + '" aria-label="' + esc(p.name) + ' 양중 권한" aria-pressed="' + (p.lifting ? 'true' : 'false') + '" title="양중 권한 주기 · 해제">🏗️</button>' : '') +
      statusBadge(p) + '</span>' +
      '</div>';
  }).join('');

  var bOpen = !!state.ui.bulkOpen;
  var selN = Object.keys(bulkSel).length;
  var bulkBar = '<div class="bulk-bar' + (bOpen ? ' open' : '') + '">' +
    '<button class="bulk-top" data-act="bulkToggle" aria-expanded="' + (bOpen ? 'true' : 'false') + '">' +
    '<span class="bulk-t">☑️ 공수 일괄 적용</span>' +
    '<span class="bulk-cnt' + (selN ? '' : ' hide') + '" id="bulkCnt">' + selN + '명 선택</span>' +
    '<span class="bulk-car2">' + (bOpen ? '▴' : '▾') + '</span></button>' +
    (bOpen ? '<div class="bulk-body">' +
    '<div class="bulk-top2"><span class="muted" style="font-size:11px">목록에서 인원을 체크한 뒤 적용하세요</span>' +
    '<button class="bulk-all" id="bulkAllBtn" data-act="bulkAll">전체 선택</button></div>' +
    '<div class="bulk-date"><span>날짜</span><input type="date" id="bulkDate" max="' + todayKey() + '" value="' + (state.ui.bulkDate || todayKey()) + '"></div>' +
    '<div class="bulk-pick"><span class="bulk-lab">시간</span>' +
    '<span class="bulk-selwrap"><select id="bulkGsSel" aria-label="공수 선택">' + bulkGsOptionsHTML() + '</select><i class="bulk-car">▾</i></span>' +
    '<button class="bulk-apply" data-act="bulkGsApply">적용</button></div>' +
    '<div class="bulk-custom hide" id="bulkCustom">' +
    '<div class="bulk-times">' +
    '<label class="bt-f"><span>시 작</span><input type="time" id="bulk_in"></label>' +
    '<label class="bt-f"><span>종 료</span><input type="time" id="bulk_out"></label>' +
    '</div>' +
    '<div class="bulk-prev" id="bulkPrev">시작·종료 시간을 넣으면 공수가 자동 계산됩니다.</div>' +
    '</div></div>' : '') + '</div>';

  var peopleCard = '<div class="card" data-anchor="people">' +
    '<div class="card-head"><div class="sec-t">인원별 출퇴근</div><span class="muted" data-count="dash">' + list.length + '명</span></div>' +
    nameSearchHTML('dash') +
    filterHtml +
    bulkBar +
    '<div data-list="dash">' +
    (rows || '<div class="empty">해당 인원이 없습니다.<br>팀·조 탭에서 <b>명단 일괄 등록</b>으로 인원을 넣어 주세요.</div>') +
    '<div class="empty q-empty hide">검색 결과가 없습니다.</div>' +
    '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:12px" data-act="toggleArchive">퇴사자 보관함 ' + (state.ui.showArchive ? '닫기' : '보기') + ' (' + rp.length + '명)</button>' +
    (state.ui.showArchive ?
      '<div class="divider"></div>' +
      (rp.length ? rp.map(function (p) {
        return '<div class="p-row" data-act="openPerson" data-id="' + p.id + '">' +
          '<span class="av">' + esc(p.name.slice(0, 1)) + '</span>' +
          '<span class="p-main"><span class="p-name">' + esc(p.name) + ' <span class="tag tag-job">퇴사</span></span>' +
          '<span class="p-sub">' + (p.resign ? longDate(p.resign.date) : '') + ' · ' + (p.resign ? esc(p.resign.reason) : '') + '</span></span>' +
          '<span class="p-right"><span class="badge b-res">보관</span><span class="p-time">' + teamLabel(p.teamId) + '</span></span>' +
          '</div>';
      }).join('') : '<div class="empty">퇴사자가 없습니다.</div>') +
      '<div class="hint">퇴사자는 출근 명단 · 조 편성' + (isAdminView() ? ' · 평균단가 계산' : '') + '에서 자동으로 빠져 있습니다. 잘못 처리했다면 상세 화면에서 복직시킬 수 있어요.</div>'
      : '') +
    '</div>';

  var todayLeaves = activePeople().filter(function (p) { return !!leaveOn(p, todayKey()); });
  /* 오늘 지원 · 외부샵장 (2026-12-01) */
  var wtCard = wtList.length ? '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">오늘 지원 · 외부샵장</div>' +
    '<div class="muted">' + longDate(todayKey()) + ' · ' + wtList.length + '명 · 기본 1공수</div></div>' +
    '<span class="badge b-sup">지원 ' + cnt.sup + '</span> <span class="badge b-shop">샵장 ' + cnt.shop + '</span></div>' +
    wtList.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); }).map(function (p) {
      var t = attTypeOf(p, todayKey());
      var a = todayAtt(p) || {};
      return '<div class="p-row" data-act="openPerson" data-id="' + p.id + '">' +
        '<span class="av">' + esc(p.name.slice(0, 1)) + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(p.name) + ' ' + workTypeBadge(t) + '</span>' +
        '<span class="p-sub">' + esc(teamLabel(p.teamId)) + ' · ' + esc(a.in || '-') + ' ~ ' + esc(a.out || '-') + ' · ' + fmtGs(gongsuOf(a)) + '공수</span></span>' +
        '<span class="p-right"><span class="p-time">' + (p.teamId ? esc(teamLabel(p.teamId)) : '미배정') + '</span></span></div>';
    }).join('') +
    '<div class="hint">지원 · 외부샵장은 그날 근태를 07:00~17:00(1공수)으로 넣습니다. 시간을 바꾸려면 인원 이름을 눌러 <b>근태 저장 / 수정</b>에서 고치면 됩니다.</div>' +
    '</div>' : '';

  var leaveCard = todayLeaves.length ? '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">오늘 휴무</div>' +
    '<div class="muted">' + longDate(todayKey()) + ' · ' + todayLeaves.length + '명</div></div>' +
    '<button class="hc-copy" data-act="copyLeaveList" data-date="' + todayKey() + '">복사</button></div>' +
    (hol
      /* 일요일은 휴일 — 쌓인 휴무 기록을 나열하지 않고 한 줄로만 (v52) */
      ? '<div class="stat-foot hol-foot">☀️ 일요일 휴일이라 휴무 기록 <b>' + todayLeaves.length + '건</b>은 공수·인원 집계에 영향이 없어요.</div>'
      : todayLeaves.map(function (p) {
        var l = leaveOn(p, todayKey());
        return '<div class="p-row" data-act="openPerson" data-id="' + p.id + '">' +
          '<span class="av">' + esc(p.name.slice(0, 1)) + '</span>' +
          '<span class="p-main"><span class="p-name">' + esc(p.name) + ' <span class="tag tag-job">휴무</span></span>' +
          '<span class="p-sub">' + esc(l.reason) + ' · ' + esc(l.teamName || teamLabel(p.teamId)) + ' · 보고 ' + esc(leaveReportLabel(l.reportTo)) + '</span></span>' +
          '<span class="p-right"><span class="badge b-off2">' + esc(shortDate(l.date)) + '</span>' +
          '<span class="p-time">신청 ' + esc(l.at || '-') + '</span></span></div>';
      }).join('') +
        '<div class="hint">당일 휴무 취소는 기술인이 직접 할 수 없어 관리자에게 연락해야 합니다.</div>') +
    '</div>' : '';

  /* PC(≥900px)는 2단 대시보드 — 왼쪽 = 공지/토요일 조사 · 일정 · 인원 현황 · TBM 알림,
     오른쪽 = 오늘 현황 통계 · 휴무 · 평균 단가 · 인원별 출퇴근.
     모바일에서는 .dash-col{display:contents} 로 위에서 아래로 지금과 같은 순서로 흐른다. */
  return '<div class="dash-grid">' +
    '<div class="dash-col dash-col-l">' +
      noticeBannerHTML('admin') + schedSummaryHTML() + adminHeadcountCard() + adminEduCard() + tbmAlertHTML() + adminLiftCard() +
    '</div>' +
    '<div class="dash-col dash-col-r">' +
      statCard + wtCard + leaveCard + avgCard + peopleCard +
    '</div>' +
    '</div>' +
    '<div class="foot-note">Supabase 실시간 저장 · 20초마다 자동 새로고침</div>';
}

function adminPeopleList() {
  var sel = adminTeamSel();
  var list = activePeople();
  if (sel.length) { list = list.filter(function (p) { return sel.indexOf(teamKeyOf(p)) >= 0; }); }
  list = dashRoleFilterList(list);
  /* 정렬 : 관리자 → 팀장(관리자 제외) → 용접공 → 배관공 → 그 외 · 각 그룹 안은 가나다순 */
  return list.sort(function (a, b) {
    var ra = dashSortRank(a), rb = dashSortRank(b);
    if (ra !== rb) { return ra - rb; }
    return a.name.localeCompare(b.name, 'ko');
  });
}

/* ---------- 인원별 출퇴근 : [필터] 다중 선택 (역할·직종) ---------- */
var DASH_ROLE_OPTS = [['admin', '관리자'], ['leader', '팀장'], ['lifting', '양중'], ['용접공', '용접공'], ['배관공', '배관공'], ['보통인부', '보통인부'], ['edu', '교육중']];
function dashRoleSel() {
  return Array.isArray(state.ui.dashRoleFilter) ? state.ui.dashRoleFilter : [];
}
function dashRoleMatch(p, key) {
  if (key === 'admin') { return !!p.admin; }
  if (key === 'leader') { return !p.admin && p.role === 'leader'; }
  if (key === 'lifting') { return !!p.lifting; }   /* 양중 권한 (v51) */
  if (key === 'edu') { return attTypeOf(p, todayKey()) === 'edu'; }   /* 오늘 교육중 (v33) */
  return ((p && p.job) || '') === key;
}
function dashRoleFilterList(list) {
  var sel = dashRoleSel();
  if (!sel.length) { return list; }
  return list.filter(function (p) {
    return sel.some(function (k) { return dashRoleMatch(p, k); });
  });
}
function dashRoleCount(key) {
  return activePeople().filter(function (p) { return dashRoleMatch(p, key); }).length;
}
function dashSortRank(p) {
  if (p.admin) { return 0; }
  if (p.role === 'leader') { return 1; }
  if ((p.job || '') === '용접공') { return 2; }
  if ((p.job || '') === '배관공') { return 3; }
  return 4;
}
/* 인원별 출퇴근 : 조 필터 — 여러 조를 함께 고를 수 있다 (v45)
   [] = 전체 · ['none'] = 미배정 · ['t1','t2'] = 그 조들만 합쳐서 */
function adminTeamSel() {
  var v = state.ui.adminTeamFilter;
  if (Array.isArray(v)) { return v.filter(Boolean); }
  return (!v || v === 'all') ? [] : [v];
}
function teamKeyOf(p) {
  return (p && p.teamId && teamById(p.teamId)) ? p.teamId : 'none';
}
/* 조 선택 라벨 — [전체 ▾] 버튼에 표시 */
function teamFilterLabel(f) {
  var sel = Array.isArray(f) ? f.filter(Boolean) : (!f || f === 'all' ? [] : [f]);
  if (!sel.length) { return '전체'; }
  var nm = sel.map(function (k) {
    if (k === 'none') { return '미배정'; }
    var t = teamById(k);
    return t ? t.name : '미배정';
  });
  return sel.length === 1 ? nm[0] : nm[0] + ' 외 ' + (sel.length - 1);
}
/* [전체 ▾] 드롭다운 패널 — 실제 등록된 조 목록 (인원 수 포함) · 여러 개 토글 */
function teamMenuHTML(filters, f) {
  var sel = Array.isArray(f) ? f.filter(Boolean) : (!f || f === 'all' ? [] : [f]);
  return '<div class="cert-panel team-menu" data-teammenu="1">' +
    filters.map(function (x) {
      var n = x[0] === 'all' ? activePeople().length
        : x[0] === 'none' ? activePeople().filter(function (p) { return teamKeyOf(p) === 'none'; }).length
          : teamMembers(x[0]).length;
      var on = x[0] === 'all' ? !sel.length : sel.indexOf(x[0]) >= 0;
      return '<button class="cert-opt' + (on ? ' on' : '') + '" data-act="adminFilter" data-f="' + x[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        (on && x[0] !== 'all' ? '✓ ' : '') + esc(x[1]) + ' <b>' + n + '명</b></button>';
    }).join('') +
    (sel.length ? '<button class="cert-opt all" data-act="adminFilter">전체 해제</button>' : '') +
    '</div>' +
    '<div class="cert-hint">조를 여러 개 함께 고를 수 있어요 · 다시 누르면 해제 · 이름 검색·☑ 필터와 함께 적용됩니다</div>';
}

function dashRolePanelHTML() {
  var sel = dashRoleSel();
  return '<div class="cert-panel dash-fpanel" data-rolepanel="1">' +
    DASH_ROLE_OPTS.map(function (o) {
      var on = sel.indexOf(o[0]) >= 0;
      return '<button class="cert-opt' + (on ? ' on' : '') + '" data-act="dashRoleToggle" data-r="' + o[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        (on ? '✓ ' : '') + esc(o[1]) + ' <b>' + dashRoleCount(o[0]) + '</b></button>';
    }).join('') +
    (sel.length ? '<button class="cert-opt all" data-act="dashRoleClear">전체 해제</button>' : '') +
    '</div>' +
    '<div class="cert-hint">여러 개를 함께 고를 수 있어요 · 아무것도 고르지 않으면 전체 표시 · 팀 선택·이름 검색과 함께 적용됩니다</div>';
}

/* ---------------- 팀·조 편성 ---------------- */
/* 자격 필터 — [자격] 버튼 + 선택 패널 (관리자·팀장 공통 · 단가와 무관) */
function certDot(name, cls) {
  return '<i class="cdot' + (cls ? ' ' + cls : '') + '" style="--cc:' + certColor(name) + '"></i>';
}
function certSelAnyCount() {
  var sel = certSelList();
  if (!sel.length) { return 0; }
  return activePeople().filter(function (p) { return certHeldIn(p, sel).length > 0; }).length;
}
function certFilterHTML() {
  var sel = certSelList();
  var open = !!state.ui.certPanel;
  var names = certNameList();
  var dots = sel.map(function (n) { return certDot(n); }).join('');
  var bar = '<div class="cert-bar' + (sel.length ? ' on' : '') + '">' +
    '<button class="cert-btn' + (sel.length ? ' on' : '') + '" data-act="certToggle" aria-expanded="' + (open ? 'true' : 'false') + '">' +
    '🏷 자격' + (sel.length ? ' <b class="cert-dots">' + dots + '</b>' : '') +
    ' <span class="cb-car">' + (open ? '▴' : '▾') + '</span></button>' +
    (sel.length ? '<span class="cert-status" data-certstatus="1">' +
      sel.map(function (n) { return certDot(n) + '<b>' + esc(n) + '</b>'; }).join('<span class="csep">·</span>') +
      ' <b class="cnum">' + certSelAnyCount() + '명</b></span>' +
      '<button class="cert-clr" data-act="certClear">해제</button>' : '') +
    '</div>';
  if (!open) { return bar; }
  return bar + '<div class="cert-panel" data-certpanel="1">' +
    '<button class="cert-opt all' + (sel.length ? '' : ' on') + '" data-act="certSet" data-cert="">전체</button>' +
    names.map(function (n) {
      var on = sel.indexOf(n) >= 0;
      var tn = certTone(n);
      return '<button class="cert-opt' + (on ? ' on' : '') + '" data-act="certSet" data-cert="' + esc(n) + '"' +
        ' style="--cc:' + tn.bg + ';--ci:' + tn.ink + ';--ce:' + tn.edge + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        certDot(n) + esc(n) + ' <b>' + certHolders(n).length + '</b></button>';
    }).join('') +
    '</div>' +
    '<div class="cert-hint">자격을 <b>여러 개</b> 고를 수 있어요(최대 ' + CERT_SEL_MAX + '개) · 1개 보유는 그 파스텔 색으로, 2~3개 중복은 칩을 색 띠로 나눠 표시 · 진한 남색 테두리 = 반장 · 만료된 자격은 보유로 치지 않아요</div>';
}
/* 팀·조 카드 왼쪽 원형 배지 — 반장 이니셜 대신 그 조의 총 인원수 (2026-12-01) */
function teamCountBadge(n) {
  var s = String(n);
  return '<span class="av team-cnt' + (s.length > 2 ? ' narrow' : '') + '" title="총 ' + s + '명" aria-label="총 ' + s + '명">' +
    '<b>' + s + '</b><i>명</i></span>';
}
/* 조원 칩 — 고른 자격을 1개 보유하면 그 자격 색, 2~3개 중복이면 색 띠로 나눔 */
function memberChipHTML(m, sel) {
  var list = sel || certSelList();
  var held = certHeldIn(m, list);
  var cls = 'chip' + (m.role === 'leader' ? ' leader' : '');
  var style = '';
  if (list.length) {
    if (held.length) {
      var tones = held.map(certTone);
      var multi = tones.length > 1;
      cls += ' cert-hold' + (multi ? ' cert-multi' : '') + (m.role === 'leader' ? ' cert-lead' : '');
      style = ' style="--ci:' + (multi ? CERT_INK_MULTI : tones[0].ink) + ';--ce:' +
        (multi ? '#FFFFFF' : tones[0].edge) + ';background:' +
        certChipBg(tones.map(function (t) { return t.bg; })) + '"';
    } else {
      cls += ' cert-dim';
    }
  }
  var tip = held.length ? held.join(' · ') : '';
  return '<button class="' + cls + '"' + style + ' data-act="moveMember" data-id="' + m.id + '" data-name="' + esc(m.name) + '"' +
    (list.length ? ' data-hold="' + (held.length ? '1' : '0') + '"' : '') +
    (tip ? ' title="' + esc((m.role === 'leader' ? '반장 · ' : '') + tip) + '"' : '') +
    '>' + esc(m.name) + ' <i>⇄</i></button>';
}
function adminTeams() {
  var ps = activePeople();
  /* 미배정 인원은 가나다순 (2026-12-01) */
  var un = ps.filter(function (p) { return !p.teamId || !teamById(p.teamId); })
    .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });

  var skipN = skipReportTeams().length;
  var head = '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">팀 · 조 편성</div>' +
    '<div class="muted">전체 ' + ps.length + '명 · ' + state.teams.length + '개 조 · 미배정 ' + un.length + '명' +
    (skipN ? ' · 일보 제외 ' + skipN + '조' : '') + '</div></div>' +
    '<span class="badge ' + (un.length ? 'b-warn' : 'b-ok') + '">' + (un.length ? '미배정 있음' : '전원 배정') + '</span></div>' +
    certFilterHTML() +
    '<div class="btn-row">' +
    '<button class="btn btn-dark sm" data-act="newTeam">+ 새 팀/조 만들기</button>' +
    '<button class="btn btn-dark sm" data-act="personAdd">+ 인원 직접 등록</button>' +
    '</div>' +
    (isAdminView() ? '<button class="btn btn-line sm block" style="margin-top:8px" data-act="bulkOpen">명단/엑셀 일괄 등록</button>' : '') +
    (isAdminView() ? '<div class="hint">엑셀 명단을 붙여넣으면 조와 인원이 한 번에 만들어지고 평균단가도 다시 계산됩니다.</div>' : '') +
    nameSearchHTML('teams') +
    '<div class="muted" style="font-size:11.5px"><span data-count="teams">' + ps.length + '명</span></div>' +
    '</div>';

  var sel = certSelList();
  var cards = state.teams.map(function (t) {
    var mem = teamMembers(t.id);
    var leader = leaderOf(t.id);
    var rep = findReport(t.id, todayKey());
    var sub = '반장 ' + (leader ? esc(leader.name) : '미지정') + ' · ' + jobBreakdownOf(mem);
    if (sel.length) {
      /* 이 조에서 1명 이상 보유한 자격만 덧붙임 (0명까지 적으면 줄이 너무 길어짐) */
      var cparts = sel.map(function (n) {
        return { n: n, c: mem.filter(function (m) { return certHeldOf(m, n); }).length };
      }).filter(function (x) { return x.c > 0; });
      if (cparts.length) {
        sub += ' · ' + cparts.map(function (x) { return esc(x.n) + ' ' + x.c + '명'; }).join(' · ');
      }
    }
    var liftN = mem.filter(function (m) { return m.lifting; }).length;
    if (liftN) { sub += ' · 양중 ' + liftN + '명'; }
    if (isAdminView()) { sub += ' · 평균 ' + won(avgOf(mem)) + '원'; }
    return '<div class="card team-card" data-teamcard="1" data-teamid="' + t.id + '">' +
      '<div class="card-head" style="margin-bottom:6px">' +
      '<div class="row gap8">' + teamCountBadge(mem.length) +
      '<div><div class="team-name-row">' +
      (canManage()
        ? '<button class="team-name tn-edit" data-act="renameTeam" data-team="' + t.id + '" aria-label="' + esc(t.name) + ' 조 이름 바꾸기">' + esc(t.name) + '<span class="tn-pen" aria-hidden="true">✎</span></button>'
        : '<div class="team-name">' + esc(t.name) + '</div>') +
      '</div>' +
      '<div class="team-sub" data-teamsub="1">' + sub + '</div></div></div>' +
      '<span class="badge ' + (t.skipReport ? 'b-skip' : (rep ? 'b-ok' : 'b-warn')) + '">' +
      (t.skipReport ? '🙅 일보 제외' : (rep ? '일보 제출' : '일보 미제출')) + '</span>' +
      '</div>' +
      '<div class="chips">' +
      (mem.length ? mem.map(function (m) { return memberChipHTML(m, sel); }).join('') : '<span class="muted">조원이 없습니다</span>') +
      '</div>' +
      '<div class="btn-row team-acts">' +
      '<button class="btn btn-line sm" data-act="changeLeader" data-team="' + t.id + '">반장 변경</button>' +
      '<button class="btn btn-line sm" data-act="addMembers" data-team="' + t.id + '">조원 이동/추가</button>' +
      (isAdminView() ? '<button class="btn btn-line sm" data-act="teamSkipReport" data-team="' + t.id + '">' + (t.skipReport ? '일보 제출 대상' : '🙅 일보 제외') + '</button>' : '') +
      (isAdminView() ? '<button class="btn btn-line sm btn-del-team" data-act="askDeleteTeam" data-team="' + t.id + '">조 삭제</button>' : '') +
      '</div>' +
      '</div>';
  }).join('');

  var unCard = '';
  if (un.length) {
    unCard = '<div class="card unassigned team-card" data-teamcard="1">' +
      '<div class="card-head"><div><div class="team-name">미배정 ' + un.length + '명</div>' +
      '<div class="team-sub">조를 지정하면 조 편성에 포함됩니다 · 가나다순</div></div><span class="badge b-warn">미배정</span></div>' +
      '<div class="chips">' + un.map(function (m) { return memberChipHTML(m, sel); }).join('') + '</div></div>';
  }

  return head +
    '<div data-list="teams">' + cards + unCard +
    '<div class="empty q-empty hide">검색 결과가 없습니다.</div></div>' +
    '<div class="foot-note">' + (canManage() ? '조 이름을 누르면 바로 이름을 바꿀 수 있어요 · ' : '') + '조 이동은 조원 이름을 눌러서 바꿀 수 있어요 · [🏷 자격]으로 자격 보유자를 한눈에 볼 수 있습니다' +
    (isAdminView() ? ' · <b>일보 제외</b>는 [작업일보함]에서 여러 조를 한 번에 고를 수도 있어요' : '') + '</div>';
}

/* ---------------- 작업일보함 ---------------- */
function adminReports() {
  var date = state.ui.reportDate || todayKey();
  var teamsAll = state.teams;
  var teams = reportTeams();               /* 일보 제출 대상 조 (v50) */
  var skipT = skipReportTeams();           /* 일보 제외 조 */
  var subs = teams.filter(function (t) { return !!findReport(t.id, date); }).length;
  var miss = teams.length - subs;
  var pct = teams.length ? Math.round((subs / teams.length) * 100) : 0;
  var skipSubs = skipT.filter(function (t) { return !!findReport(t.id, date); }).length;

  var nav = '<div class="card">' +
    '<div class="date-nav">' +
    '<button data-act="repPrev">‹</button>' +
    '<div class="d-mid"><b>' + longDate(date) + '</b><div class="muted">' + (date === todayKey() ? '오늘' : date === addDays(todayKey(), -1) ? '어제' : '') + '</div></div>' +
    '<button data-act="repNext">›</button>' +
    '</div>' +
    '<div class="rep-sum"><span>제출 <b style="color:#027A48">' + subs + '조</b></span><span>미제출 <b style="color:#B42318">' + miss + '조</b></span><span class="bar"><i style="width:' + pct + '%"></i></span></div>' +
    (skipT.length ? '<div class="rep-skip-sum">🙅 일보 제외 <b>' + skipT.length + '조</b><span class="muted">' +
      skipT.map(function (t) { return esc(t.name); }).join(' · ') + '</span></div>' : '') +
    '<button class="btn btn-dark block digest-btn" style="margin-top:12px" data-act="digestAll" data-date="' + date + '">' +
    '<span class="ic">📋</span>전체 일보 취합 복사</button>' +
    '<div class="hint">제출된 모든 조의 일보를 날짜 · 조 · 명단 · 작업내용 · 특이사항 순서로 한 번에 모아 복사합니다.</div>' +
    (isAdminView() && teamsAll.length ?
      '<button class="btn btn-line sm block skip-open" style="margin-top:10px" data-act="teamSkipSheet">' +
      '🙅 일보 제외 팀 고르기' + (skipT.length ? ' · ' + skipT.length + '조 제외 중' : '') + '</button>' : '') +
    '</div>';

  var cards = teams.map(function (t) {
    var rep = findReport(t.id, date);
    var mem = teamMembers(t.id);
    var leader = leaderOf(t.id);
    if (rep) {
      var shortContent = String(rep.content).split('\n').slice(0, 3).join('\n');
      return '<div class="card rep-card">' +
        '<div class="card-head" style="margin-bottom:4px">' +
        '<button class="rep-team rts-open" data-act="teamReport" data-team="' + t.id + '" data-date="' + date + '" aria-label="' + esc(t.name) + ' 작업일보 보기">' + esc(t.name) + '<span class="rts-ic" aria-hidden="true">↗</span></button>' +
        '<span class="badge b-ok">제출완료 ' + rep.submittedAt + '</span></div>' +
        '<div class="rep-meta">📍 ' + esc(rep.location) + ' · 🕗 ' + esc(rep.timeFrom) + '~' + esc(rep.timeTo) + ' · 👥 ' + (rep.memberNames || []).length + '명 · 반장 ' + (leader ? esc(leader.name) : '-') + '</div>' +
        '<div class="rep-author">✍️ 작성자 <b>' + esc(authorLabel(rep)) + '</b> · 제출 ' + esc(rep.submittedAt || '-') + '</div>' +
        '<div class="rep-content">' + esc(shortContent) + '</div>' +
        '<button class="btn btn-line sm block" style="margin-top:10px" data-act="reportDetail" data-id="' + rep.id + '">상세보기</button>' +
        '</div>';
    }
    return '<div class="card rep-card missing">' +
      '<div class="card-head" style="margin-bottom:4px">' +
      '<button class="rep-team rts-open" data-act="teamReport" data-team="' + t.id + '" data-date="' + date + '" aria-label="' + esc(t.name) + ' 작업일보 보기">' + esc(t.name) + '<span class="rts-ic" aria-hidden="true">↗</span></button>' +
      '<span class="badge b-bad">미제출</span></div>' +
      '<div class="rep-meta">반장 ' + (leader ? esc(leader.name) : '미지정') + ' · 조원 ' + mem.length + '명 · 마감 18:00</div>' +
      '</div>';
  }).join('');

  var skipCard = '';
  if (skipT.length) {
    skipCard = '<div class="card skip-card">' +
      '<div class="card-head" style="margin-bottom:2px"><div><div class="sec-t">🙅 일보 제외 ' + skipT.length + '조</div>' +
      '<div class="muted">이 조는 제출 · 미제출 집계와 전체 취합에서 빠집니다</div></div>' +
      (isAdminView() ? '<button class="btn btn-line sm" data-act="teamSkipSheet">설정</button>' : '') + '</div>' +
      '<div class="chips" style="margin-top:8px">' + skipT.map(function (t) {
        var rep = findReport(t.id, date);
        return '<button class="chip skip-chip' + (rep ? ' on' : '') + '" data-act="teamReport" data-team="' + t.id + '" data-date="' + date + '">' +
          esc(t.name) + (rep ? ' <i>제출</i>' : '') + '</button>';
      }).join('') + '</div>' +
      (skipSubs ? '<div class="hint">이 중 ' + skipSubs + '조는 오늘도 일보를 냈어요 · 조 이름을 누르면 볼 수 있습니다</div>' :
        '<div class="hint">일보를 다시 받아야 하면 [설정]에서 <b>일보 제출 대상</b>으로 되돌리면 됩니다.</div>') +
      '</div>';
  }

  var body;
  if (teams.length) {
    body = '<div class="rep-grid">' + cards + '</div>';
  } else if (skipT.length) {
    body = '<div class="card"><div class="empty"><span class="e-ic">🙅</span>모든 조가 <b>일보 제외</b>로 되어 있습니다.<br>[설정]에서 일보를 받을 조를 다시 골라 주세요.</div></div>';
  } else {
    body = '<div class="card"><div class="empty"><span class="e-ic">🧩</span>아직 만든 조가 없습니다.<br>팀·조 탭에서 조를 만들고 인원을 배정해 주세요.</div></div>';
  }

  return nav + body + skipCard +
    '<div class="foot-note">조 이름을 누르면 그 조 작업일보를 창으로 볼 수 있어요 · 작업일보는 기술인이 제출하면 이 화면에 바로 나타납니다</div>';
}

/* ---------------- 일보 전체 취합 ---------------- */
function composeDailyDigest(date) {
  var teams = reportTeams();              /* 일보 제외 조는 취합에서 뺀다 (v50) */
  var skipT = skipReportTeams();
  var subs = teams.filter(function (t) { return !!findReport(t.id, date); }).length;
  var lines = [];
  lines.push('[한양이엔지(주) PCW 작업일보] ' + longDate(date));
  lines.push('제출 ' + subs + '조 / 미제출 ' + (teams.length - subs) + '조');
  if (skipT.length) {
    lines.push('일보 제외 ' + skipT.length + '조 (' + skipT.map(function (t) { return t.name; }).join(', ') + ')');
  }
  lines.push('');
  /* 제출 대상 조 + (일보 제외 조 중 오늘 일보를 낸 조 — 빠뜨리지 않고 뒤에 모아 준다) */
  var digTeams = teams.concat(skipT.filter(function (t) { return !!findReport(t.id, date); }));
  digTeams.forEach(function (t) {
    var rep = findReport(t.id, date);
    var leader = leaderOf(t.id);
    if (!rep) {
      lines.push('■ ' + t.name + ' (미제출)');
      lines.push('반장 : ' + (leader ? leader.name : '미지정'));
      lines.push('');
      return;
    }
    var names = rep.memberNames || [];
    lines.push('■ ' + t.name + (t.skipReport ? ' (일보 제외)' : ''));
    lines.push('반장 : ' + (leader ? leader.name : '-'));
    lines.push('작성자 : ' + authorLabel(rep));
    lines.push('투입 : ' + names.length + '명 (' + (names.join(', ') || '-') + ')');
    lines.push('작업위치 : ' + (rep.location || '-'));
    lines.push('작업시간 : ' + (rep.timeFrom || '-') + ' ~ ' + (rep.timeTo || '-'));
    lines.push('작업내용 :');
    String(rep.content || '').split('\n').forEach(function (l) { lines.push('  ' + l); });
    lines.push('특이사항 : ' + (rep.note ? String(rep.note).replace(/\n/g, ' / ') : '없음'));
    lines.push('제출 : ' + (rep.submittedAt || '-'));
    lines.push('');
  });
  return lines.join('\n').replace(/\n+$/, '');
}

function fallbackCopy(text) {
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}

function copyText(text, cb) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { cb(true); }, function () { cb(fallbackCopy(text)); });
  } else {
    cb(fallbackCopy(text));
  }
}

function openDigest(date) {
  var text = composeDailyDigest(date);
  var subs = reportTeams().filter(function (t) { return !!findReport(t.id, date); }).length;
  var body = '<div class="muted" style="margin-bottom:8px">' + longDate(date) + ' · 제출 ' + subs + '조 취합</div>' +
    '<pre class="digest-pre" id="digestText">' + esc(text) + '</pre>' +
    '<div class="hint">이 내용이 그대로 복사됩니다. 메신저 · 문자에 붙여넣어 공유하세요.</div>';
  openSheet('전체 일보 취합', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    '<button class="btn btn-primary" data-act="digestCopy" data-date="' + date + '">전체 복사</button>',
    { wide: true });
}

/* ---------------- 인원 상세 시트 ---------------- */
function certRowHTML(c) {
  var noExp = c.name === 'T/L';
  var du = (!noExp && c.exp) ? daysUntil(c.exp) : null;
  var badge = '';
  if (du !== null) {
    if (du < 0) { badge = '<span class="exp-warn">만료</span>'; }
    else if (du <= 30) { badge = '<span class="exp-warn">곧 만료</span>'; }
  }
  var nameHtml = c.custom
    ? '<input class="cert-name" value="' + esc(c.name) + '" placeholder="자격 이름">'
    : '<span class="cert-label">' + esc(c.name) + '</span>';
  var expHtml = noExp
    ? '<span class="cert-noexp">만료 없음</span>'
    : (c.exp ? '<input class="cert-exp" type="date" value="' + esc(c.exp) + '">'
      : '<button class="cert-exp-add" data-act="certExpAdd">만료일 입력</button>');
  return '<div class="cert-row" data-cert="' + esc(c.name) + '">' +
    '<label class="chk"><input type="checkbox" class="cert-on"' + (c.on ? ' checked' : '') + '>' + nameHtml + '</label>' +
    (badge || '') +
    expHtml +
    '<button class="cert-x" data-act="delCert">✕</button>' +
    '</div>';
}

/* 내 정보 · 📅 내 한달 공수표 — 달력형 (일~토 7열 · 미래 날짜도 입력·합산) */
function myGsMonthKey() {
  var mk = state.ui.myGsMonth || todayKey().slice(0, 7);
  return /^\d{4}-\d{2}$/.test(mk) ? mk : todayKey().slice(0, 7);
}

function myGsCalCellHTML(p, k, d, tk) {
  var a = (p.attendance || {})[k];
  var lv = leaveOn(p, k);
  var hol = isHol(k);   /* 일요일 = 휴일 · 0공수 (v52) */
  var gs = lv ? 0 : gongsuOf(a);
  var cls = 'mgc';
  if (String(k) === tk) { cls += ' today'; }
  if (k > tk) { cls += ' fut'; }
  if (lv) { cls += ' leave'; }
  else if (a && a.in) { cls += ' has'; }
  else if (hol) { cls += ' hol'; }
  var inner = '<span class="mgc-d">' + d + '</span>';
  if (lv) {
    inner += '<span class="mgc-b off">휴무</span>';
  } else if (a && a.in) {
    var hmShort = function (t) { return String(t || '').replace(':00', ''); };
    inner += '<span class="mgc-b g' + String(gs).replace('.', '') + '">' + fmtGs(gs) + '</span>' +
      '<span class="mgc-t' + (a.type ? ' wt' : '') + '">' +
      (hol ? '특근' : (a.type ? esc(workTypeLabel(a.type)) : (a.out ? hmShort(a.in) + '~' + hmShort(a.out) : hmShort(a.in)))) + '</span>';
  } else if (hol) {
    inner += '<span class="mgc-b hol">휴일</span>';
  }
  return '<button class="' + cls + '" data-act="myGsPick" data-date="' + k + '" aria-label="' +
    longDate(k) + (hol ? ' 휴일 · 0공수 (특근이면 직접 입력)' : ' 출퇴근 입력') + (a && a.type ? ' · ' + workTypeLabel(a.type) : '') + '">' + inner + '</button>';
}

function myGsCalHTML(p) {
  var mk = myGsMonthKey();
  var sp = mk.split('-');
  var y = parseInt(sp[0], 10), m = parseInt(sp[1], 10);
  var firstDow = new Date(y, m - 1, 1).getDay();
  var last = new Date(y, m, 0).getDate();
  var tk = todayKey();
  var cells = [];
  var total = 0, workDays = 0, offDays = 0;
  var i, d;
  for (i = 0; i < firstDow; i++) { cells.push('<span class="mgc blank"></span>'); }
  for (d = 1; d <= last; d++) {
    var k = mk + '-' + pad2(d);
    var a = (p.attendance || {})[k];
    var lv = leaveOn(p, k);
    if (lv) { offDays++; } else if (a && a.in) { workDays++; total += gongsuOf(a); }
    cells.push(myGsCalCellHTML(p, k, d, tk));
  }
  while (cells.length % 7 !== 0) { cells.push('<span class="mgc blank"></span>'); }
  total = Math.round(total * 1000) / 1000;

  return '<div class="mgc-nav">' +
    '<button class="mgc-arrow" data-act="myGsMonth" data-d="-1" aria-label="이전 달">‹</button>' +
    '<b class="mgc-lab">' + monthLabel(mk) + '</b>' +
    '<button class="mgc-arrow" data-act="myGsMonth" data-d="1" aria-label="다음 달">›</button>' +
    '</div>' +
    '<div class="mgc-week">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w, idx) {
      return '<span class="mgc-wd' + (idx === 0 ? ' sun' : idx === 6 ? ' sat' : '') + '">' + w + '</span>';
    }).join('') + '</div>' +
    '<div class="mgc-grid">' + cells.join('') + '</div>' +
    '<div class="mgc-legend">' +
      '<span class="lg-i"><i class="lg-d g1"></i>1공수</span>' +
      '<span class="lg-i"><i class="lg-d g15"></i>1.5</span>' +
      '<span class="lg-i"><i class="lg-d off"></i>휴무</span>' +
      '<span class="lg-i"><i class="lg-d hol"></i>휴일 0</span>' +
      '<span class="lg-i lg-tip">날짜를 누르면 출퇴근 입력</span>' +
    '</div>' +
    '<div class="mygs-total">이번 달 총 공수: <b>' + fmtGs(total) + '공수</b> · 출근 <b>' + workDays + '일</b>' +
      (offDays ? ' · 휴무 <b>' + offDays + '일</b>' : '') + '</div>' +
    '<div class="hint">일요일은 <b>휴일</b>이라 기본 <b>0공수</b>예요. 그 일요일에 특근한 기록이 있으면 날짜를 누르면 직접 넣으면 그 공수만 계산됩니다.</div>';
}

function openMyGsCal() {
  var p = me();
  if (!p) { return; }
  var body = '<div class="muted" style="margin:-6px 0 2px">날짜를 누르면 그 날 출근·퇴근 시간을 직접 입력·수정할 수 있습니다. <b>미래 날짜</b>도 미리 넣을 수 있어요.</div>' +
    '<div id="myGsBox">' + myGsCalHTML(p) + '</div>';
  openSheet('📅 내 한달 공수표', body,
    '<button class="btn btn-ghost" data-act="myGsToSettings">설정으로</button>' +
    '<button class="btn btn-primary" data-act="closeSheet">닫기</button>');
}

function attBlockHTML(p, scope) {
  var mk = state.ui.pMonth || todayKey().slice(0, 7);
  var days = {};
  Object.keys(p.attendance || {}).forEach(function (k) {
    if (k.slice(0, 7) === mk) { days[k] = { att: p.attendance[k] }; }
  });
  (p.leaves || []).forEach(function (l) {
    if (String(l.date).slice(0, 7) === mk) { days[l.date] = { leave: l }; }
  });
  var keys = Object.keys(days).sort().reverse();
  if (scope === 'admin') { keys = keys.filter(function (k) { return k <= todayKey(); }); }
  var workDays = keys.filter(function (k) { return days[k].att && days[k].att.in; }).length;
  var offDays = keys.filter(function (k) { return !!days[k].leave; }).length;
  var monthGs = scope === 'admin' ? gongsuMonthUpTo(p, mk) : gongsuMonth(p, mk);

  var rows = keys.map(function (k) {
    var d = days[k];
    var day = parseInt(String(k).split('-')[2], 10);
    var left = '<span class="ad">' + pad2(day) + '일<em>' + wd(k) + '</em></span>';
    if (d.leave) {
      return '<div class="att-tr">' + left +
        '<span class="at dim">--:--</span><span class="at dim">--:--</span>' +
        '<span class="ab"><span class="gs-badge off">0</span><span class="badge b-off2">휴무 · ' + esc(d.leave.reason) + '</span>' +
        (scope === 'admin' && canManage() ? '<button class="lv-btn date mini" data-act="leaveDateEdit" data-id="' + d.leave.id + '" data-src="person" title="휴무 날짜 수정">날짜</button>' : '') +
        '</span></div>';
    }
    var a = d.att;
    var gs = gongsuOf(a);
    var wt = (a && a.type) ? a.type : '';
    var st = (a.type === 'edu') ? '' : (a.out ? '' : (k === todayKey() ? '<span class="badge b-work">근무중</span>' : '<span class="badge b-none">미퇴근</span>'));
    return '<div class="att-tr">' + left +
      '<span class="at">' + (a.in || '--:--') + '</span>' +
      '<span class="at out">' + (a.out || '--:--') + '</span>' +
      '<span class="ab"><span class="gs-badge g' + String(gs).replace('.', '') + '">' + fmtGs(gs) + '공수</span>' + workTypeBadge(wt) + st + '</span></div>';
  }).join('');

  return '<div class="month-nav">' +
    '<button data-act="pmonth" data-d="-1">‹</button>' +
    '<span class="m-lab">' + monthLabel(mk) + '</span>' +
    '<button data-act="pmonth" data-d="1">›</button>' +
    '</div>' +
    '<div class="att-sum">' +
    '<div>출근 <b>' + workDays + '</b>일</div>' +
    '<div>월 공수 <b>' + fmtGs(monthGs) + '</b>공수</div>' +
    '<div>휴무 <b>' + offDays + '</b>일</div>' +
    '</div>' +
    '<div class="att-table">' + (rows || '<div class="empty" style="padding:18px 4px">이 달 기록이 없습니다.</div>') + '</div>';
}

function openPerson(id) {
  var p = personById(id);
  if (!p) { return; }
  state.ui.personOpen = id;
  var ta = todayAtt(p);
  var taEdited = !!(ta && (ta.inEdited || ta.outEdited));
  var todaySec = p.status === 'resigned' ? '' :
    '<div class="sect">' +
    '<div class="sect-t">출퇴근 기록 직접 입력 · 수정</div>' +
    '<div class="muted">날짜를 고르고 시각을 넣으면 공수가 바로 계산됩니다. 미래 날짜는 넣을 수 없습니다.</div>' +
    '<label class="field"><span>날짜</span><input type="date" id="pf_adate" max="' + todayKey() + '" value="' + todayKey() + '"></label>' +
    '<label class="field"><span>근무 유형</span><select id="pf_type">' +
    '<option value="">일반</option>' +
    '<option value="support"' + (ta && ta.type === 'support' ? ' selected' : '') + '>지원 (07:00~17:00 · 1공수)</option>' +
    '<option value="shop"' + (ta && ta.type === 'shop' ? ' selected' : '') + '>외부샵장 (07:00~17:00 · 1공수)</option>' +
    '<option value="edu"' + (ta && ta.type === 'edu' ? ' selected' : '') + '>교육중 (현장 공수 0 · 총원 제외)</option>' +
    '</select></label>' +
    '<div class="grid2">' +
    '<label class="field"><span>출근 시각</span><input type="time" id="pf_tin" value="' + (ta && ta.in ? ta.in : '') + '"></label>' +
    '<label class="field"><span>퇴근 시각</span><input type="time" id="pf_tout" value="' + (ta && ta.out ? ta.out : '') + '"></label>' +
    '</div>' +
    '<div class="pf-presets">' +
    '<button class="chip" data-act="pfPreset" data-in="05:00" data-out="15:00">조출 05:00~15:00</button>' +
    '<button class="chip" data-act="pfPreset" data-in="07:00" data-out="17:00">1공수 07:00~17:00</button>' +
    '<button class="chip" data-act="pfPreset" data-in="07:00" data-out="19:00">1.5공수 07:00~19:00</button>' +
    '<button class="chip" data-act="pfPreset" data-in="07:00" data-out="11:00">조퇴 07:00~11:00</button>' +
    '<button class="chip" data-act="pfPreset" data-in="07:00" data-out="17:00" data-type="support">지원</button>' +
    '<button class="chip" data-act="pfPreset" data-in="07:00" data-out="17:00" data-type="shop">외부샵장</button>' +
    '<button class="chip" data-act="pfPreset" data-in="" data-out="" data-type="edu">교육중</button>' +
    '</div>' +
    '<div class="att-now" id="pf_prev">예상 공수 <b>' + fmtGs(gongsuOf(ta)) + '공수</b>' + (taEdited ? ' <span class="ed-mark">(수정됨)</span>' : '') + '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:9px" data-act="saveAttTimes" data-id="' + p.id + '">근태 저장 / 수정</button>' +
    '<div class="hint">지원 · 외부샵장을 고르면 <b>07:00~17:00(1공수)</b>로 넣고, 시간을 바꿔 공수를 고칠 수 있습니다. <b>교육중</b>을 고르면 그 날 출근·공수 기록을 지우고 <b>0공수</b>로 표시하며 <b>총원·출력·미출근</b>에서 뺍니다. 저장하면 <b>전체 현황 · 한달 공수표</b>에 바로 다시 계산됩니다. 출근·퇴근을 모두 비우면 그 날짜 기록을 지웁니다.<br><b>일요일은 휴일</b>이라 기록이 없으면 <b>0공수</b>입니다 — 실제로 나온 날만 시간을 넣으면 <b>특근</b>으로 계산됩니다.</div>' +
    '</div>';
  var teamOpts = '<option value="">미배정</option>' + state.teams.map(function (t) {
    return '<option value="' + t.id + '"' + (p.teamId === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>';
  }).join('');

  var body =
    '<div class="sheet-head">' +
    '<span class="av lg">' + esc(p.name.slice(0, 1)) + '</span>' +
    '<div style="flex:1"><div class="sheet-name">' + esc(p.name) + ' ' +
    (p.role === 'leader' ? '<span class="tag tag-leader">반장</span>' : '<span class="tag tag-job">기술인</span>') +
    (p.admin ? ' <span class="tag tag-admin">관리자 권한</span>' : '') +
    (p.lifting ? ' <span class="tag tag-lift">양중</span>' : '') +
    (p.status === 'resigned' ? ' <span class="badge b-res">퇴사</span>' : '') +
    (p.status !== 'resigned' && !p.privacyAgreedAt ? ' <span class="badge b-none">미가입</span>' : '') + '</div>' +
    '<div class="muted">' + teamLabel(p.teamId) + ' · ' + esc(p.job) + ' · ' + (p.status === 'resigned' ? '퇴사자 보관함' : statusOf(p)) + '</div></div>' +
    '</div>' +

    '<div class="sect">' +
    '<div class="sect-t">신상 정보' + (isAdminView() ? ' · 단가' : '') + '</div>' +
    '<div class="grid2">' +
    '<label class="field"><span>이름</span><input id="pf_name" value="' + esc(p.name) + '"></label>' +
    '<label class="field"><span>생년월일</span><input id="pf_birth" type="date" value="' + esc(p.birth) + '"></label>' +
    '<label class="field"><span>연락처</span><input id="pf_phone" type="tel" value="' + esc(p.phone) + '"></label>' +
    '<label class="field"><span>소속 조</span><select id="pf_team">' + teamOpts + '</select></label>' +
    '<label class="field"><span>직종</span><input id="pf_job" value="' + esc(p.job) + '"></label>' +
    '<label class="field"><span>입사일자</span><input id="pf_hire" type="date" value="' + esc(p.hireDate || '') + '"></label>' +
    (isAdminView() ? '<label class="field"><span>단가 (원/일)</span><input id="pf_price" type="number" inputmode="numeric" value="' + p.price + '"></label>' : '') +
    '</div>' +
    (isAdminView() ? '<div class="hint">단가를 저장하면 전체 · 조별 평균단가가 바로 다시 계산됩니다.</div>' : '') +
    '</div>' +

    todaySec +

    '<div class="sect">' +
    '<div class="sect-t">매달 근태 확인 · 공수</div>' +
    '<div id="attBlock" data-scope="admin">' + attBlockHTML(p, 'admin') + '</div>' +
    '</div>' +

    '<div class="sect">' +
    '<div class="sect-t">자격 확인</div>' +
    '<div id="certList">' + (p.certs || []).map(certRowHTML).join('') + '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:9px" data-act="addCert">+ 자격 추가</button>' +
    '</div>' +

    '<div class="sect">' +
    '<div class="sect-t">현장 부상 이력</div>' +
    '<div class="seg-toggle" id="injurySeg">' +
    '<button class="' + (p.injury.has ? '' : 'on') + '" data-act="injury" data-v="no">없음</button>' +
    '<button class="' + (p.injury.has ? 'on' : '') + '" data-act="injury" data-v="yes">있음</button>' +
    '</div>' +
    '<div id="injuryFields" class="' + (p.injury.has ? '' : 'hide') + '">' +
    '<div class="grid2">' +
    '<label class="field"><span>부상 날짜</span><input id="pf_injdate" type="date" value="' + esc(p.injury.date) + '"></label>' +
    '<label class="field"><span>부상 내용</span><input id="pf_injnote" value="' + esc(p.injury.note) + '" placeholder="예) 우측 손목 염좌"></label>' +
    '</div></div>' +
    '</div>' +

    (isAdminView() ?
    '<div class="sect">' +
    '<div class="sect-t">총원 포함</div>' +
    '<div class="muted">[오늘 인원 현황]·[교육 인원]의 <b>총원·출력</b>에 이 사람을 넣을지 정합니다. 빼도 연락처·근태·공수표에는 그대로 나옵니다.</div>' +
    '<div class="seg-toggle" id="exhcSeg">' +
    '<button class="' + (p.excludeHeadcount ? '' : 'on') + '" data-act="headcountSet" data-v="in">총원 포함</button>' +
    '<button class="' + (p.excludeHeadcount ? 'on' : '') + '" data-act="headcountSet" data-v="out">총원에서 제외</button>' +
    '</div>' +
    '<div class="kv"><span>지금</span><b>' + (p.excludeHeadcount ? '총원에서 제외됨' : '총원에 포함') + '</b></div>' +
    (eduOffsiteNames()[eduKey(p.name)] ? '<div class="hint">이 사람은 신규자 서류관리의 <b>교육 인원</b>이라 총원에서 자동으로 빠집니다.</div>' : '') +
    '</div>' : '') +

    (isAdminView() ?
    '<div class="sect">' +
    '<div class="sect-t">권한 부여</div>' +
    '<div class="muted">관리자 화면 전체 권한과, 단가를 뺀 팀장 공용 화면 권한을 따로 줄 수 있습니다.</div>' +
    '<div class="kv"><span>관리자 권한</span><b>' + (p.admin ? '있음' : '없음') + '</b></div>' +
    '<button class="btn ' + (p.admin ? 'btn-danger' : 'btn-line') + ' sm block" style="margin-top:6px" data-act="toggleAdmin" data-id="' + p.id + '">' +
    (p.admin ? '관리자 권한 해제' : '관리자 권한 부여') + '</button>' +
    '<div class="kv" style="margin-top:11px"><span>팀장 권한</span><b>' + (p.role === 'leader' ? '있음' : '없음') + '</b></div>' +
    '<button class="btn ' + (p.role === 'leader' ? 'btn-danger' : 'btn-line') + ' sm block" style="margin-top:6px" data-act="toggleLeader" data-id="' + p.id + '">' +
    (p.role === 'leader' ? '팀장 권한 해제' : '팀장 권한 부여') + '</button>' +
    '<div class="kv" style="margin-top:11px"><span>양중 권한</span><b>' + (p.lifting ? '있음' : '없음') + '</b></div>' +
    '<button class="btn ' + (p.lifting ? 'btn-danger' : 'btn-line') + ' sm block" style="margin-top:6px" data-act="toggleLifting" data-id="' + p.id + '">' +
    (p.lifting ? '양중 권한 해제' : '양중 권한 부여') + '</button>' +
    '<div class="hint">팀장은 전체 현황 · 팀·조 · 일보함 · 일정 · 공수표를 쓰지만 <b>단가·관리자 권한·암호</b>는 볼 수 없습니다. 관리자 권한이 있으면 상단 <b>관리자</b> 버튼도 생깁니다.<br><b>양중</b> 권한이 있으면 로그인할 때 <b>[양중]</b> 을 고를 수 있고, 로그인하면 양중 화면(반입·지게차·자재·공도구·보호구 서명)으로 들어갑니다. <b>단가는 양중 화면에 나오지 않습니다.</b></div>' +
    '</div>' : '') +

    '<div class="sect">' +
    '<div class="sect-t">특이사항 메모</div>' +
    '<textarea id="pf_memo" rows="3" placeholder="예) 장비 반입 담당, 토요일 근무 가능">' + esc(p.memo) + '</textarea>' +
    '</div>' +

    (p.status === 'resigned' ?
      '<div class="sect"><div class="sect-t">퇴사 정보</div>' +
      '<div class="kv"><span>퇴사일</span><b>' + (p.resign ? longDate(p.resign.date) : '-') + '</b></div>' +
      '<div class="kv"><span>사유</span><b>' + (p.resign ? esc(p.resign.reason) : '-') + '</b></div>' +
      '<button class="btn btn-line sm block" style="margin-top:10px" data-act="restore" data-id="' + p.id + '">복직 처리' + (isAdminView() ? ' (평균단가 · 조 편성에 다시 포함)' : ' (조 편성에 다시 포함)') + '</button>' +
      '</div>' :
      (isAdminView() ?
        '<div class="sect" id="adminResignSec">' +
        '<div class="sect-t" style="color:#B42318">퇴사 처리 (관리자)</div>' +
        '<div class="muted">관리자가 바로 퇴사 처리합니다. 기술인이 직접 <b>퇴사 신청</b>하는 것과 같은 규칙으로, <b>사직서 작성 · TBM카드 반납</b>을 모두 체크해야 저장됩니다.</div>' +
        '<div class="resign-checks">' +
        '<label class="chk"><input type="checkbox" id="rf_paper"><span>사직서 작성 여부</span></label>' +
        '<label class="chk"><input type="checkbox" id="rf_tbm"><span>TBM카드 반납 여부</span></label>' +
        '</div>' +
        '<div class="grid2" style="margin-top:4px">' +
        '<label class="field"><span>퇴사일자</span><input type="date" id="rf_date" value="' + todayKey() + '"></label>' +
        '<label class="field"><span>퇴사사유</span><select id="rf_reason">' +
        '<option value="개인사유(직접입력)">개인사유(직접입력)</option>' +
        '<option value="부상(다쳐서)">부상(다쳐서)</option>' +
        '<option value="타현장 이동">타현장 이동</option>' +
        '<option value="계약만료">계약만료</option>' +
        '</select></label>' +
        '</div>' +
        '<label class="field" id="rfEtcWrap"><span>개인사유 내용</span><input id="rf_etc" placeholder="예) 가족 간호"></label>' +
        '<div class="banner">퇴사 처리하면 <b>출근 대상 · 조 편성 · 평균단가 계산에서 빠지고</b> 퇴사자 보관함으로 옮겨집니다. 잘못 놀렀다면 이 화면에서 <b>복직 처리</b>할 수 있습니다.</div>' +
        (me() && me().id === p.id
          ? '<div class="hint">본인 계정은 여기서 퇴사 처리할 수 없습니다. 본인 퇴사는 <b>기술인 화면 → 퇴사 신청</b>으로 해 주세요.</div>'
          : '<button class="btn btn-danger sm block" style="margin-top:10px" data-act="adminResignAsk" data-id="' + p.id + '">퇴사 처리</button>') +
        '</div>' : ''));

  var footer = '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (p.status === 'resigned' ? '' : '<button class="btn btn-primary" data-act="savePerson" data-id="' + p.id + '">저장</button>');

  openSheet('인원 상세', body, footer);
}

/* =========================================================
   양중 화면 (2026-11-27 · v21)
   · [양중] 역할 — 반입일정 · 지게차일정 · 자재주문내역 · 공도구리스트 · 보호구 서명지
   · 이 화면에는 단가·평균단가·일당 등 어떤 금액도 그리지 않는다.
   ========================================================= */
/* 기술인 화면의 [양중] 탭은 보기 전용 — 쓰기 버튼은 그리지도 않고, 동작도 막는다 (v41)
   v43 : 기술인은 반입일정 · 공도구 갯수만 보는 단순 화면 (보호구 서명지 · 지게차 · 자재주문 없음) */
function liftRo() { return state.role !== 'lifting'; }

function liftingView() {
  var p = me();
  if (!p) { return ''; }
  if (liftRo()) { return liftWorkerView(p); }
  var tab = state.ui.liftingTab || 'all';
  var body = tab === 'forklift' ? liftForkliftView() :
    tab === 'orders' ? liftOrdersView() :
      tab === 'tools' ? liftToolsView() : liftAllView();
  var head = '<div class="hello lift-hello"><span class="av lg">' + esc(p.name.slice(0, 1)) + '</span>' +
    '<div><div class="h-name">' + esc(p.name) + ' 님 · 양중 <span class="tag tag-lift">양중</span></div>' +
    '<div class="muted">' + longDate(todayKey()) + ' · 반입 · 지게차 · 자재 · 공도구 · 보호구 서명</div></div></div>';
  return head + body;
}

/* =========================================================
   기술인 [양중] 탭 (v43 · 2026-12-02)
   · 반입일정 · 공도구 리스트(갯수)만 — 기술인에게 필요 없는
     보호구 서명지 · 지게차 일정 · 자재주문내역은 그리지 않는다.
   · 쓰기(등록 · 수정 · 삭제 · 갯수 ± · 서명) 버튼은 0개.
   ========================================================= */
function liftWorkerView(p) {
  var today = todayKey();
  var d = state.ui.liftDate || today;
  var dl = liftListOf('delivery', d);
  var todayN = liftListOf('delivery', today).length;
  var head = '<div class="hello lift-hello"><span class="av lg">' + esc(p.name.slice(0, 1)) + '</span>' +
    '<div><div class="h-name">' + esc(p.name) + ' 님 · 양중 <span class="tag tag-ro">보기 전용</span></div>' +
    '<div class="muted">' + longDate(today) + ' · 반입일정 · 공도구 갯수 <b>보기만</b></div></div></div>';

  var sum = '<div class="card lift-sum-card"><div class="lift-sum two">' +
    '<div class="ls"><b>' + todayN + '</b><span>오늘 반입</span></div>' +
    '<div class="ls"><b>' + toolQtyTotal('all') + '</b><span>공도구 갯수</span></div>' +
    '</div></div>';

  var delivery = '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">🏗️ 반입일정</div>' +
    '<div class="muted">양중 · 자재 반입 일정 (보기)</div></div></div>' +
    liftDateNav('liftDay', 'liftDate') +
    '<div class="lift-list">' +
    (dl.length ? dl.map(function (s) { return liftRowHTML(s, 'delivery'); }).join('') :
      '<div class="empty"><span class="e-ic">🏗️</span>이 날짜에 반입일정이 없습니다.</div>') +
    '</div></div>';

  /* 공도구리스트 — liftRo() 가 참이라 갯수만 보이고 추가·수정·± 버튼은 없다 */
  return head + sum + delivery + liftToolsView();
}

function liftDateNav(act, key) {
  var d = state.ui[key] || todayKey();
  return '<div class="date-nav">' +
    '<button data-act="' + act + '" data-d="-1" aria-label="이전 날짜">‹</button>' +
    '<div class="d-mid"><b>' + longDate(d) + '</b><div class="muted">' +
    (d === todayKey() ? '오늘' : wd(d) + '요일') + '</div></div>' +
    '<button data-act="' + act + '" data-d="1" aria-label="다음 날짜">›</button>' +
    '</div>' +
    (d === todayKey() ? '' : '<button class="lift-today" data-act="' + act + '" data-d="0">오늘로</button>');
}

/* 전체보기 — 요약 · 반입일정 · 보호구 서명지 */
function liftAllView() {
  var d = todayKey();
  var dl = liftListOf('delivery', d);
  var fk = liftListOf('forklift', d);
  var wait = state.materialOrders.filter(function (o) { return !o.received; }).length;
  var tg = ppeRoster(d);
  var done = ppeDailyDone(tg, PPE_MASK_KEY, d);
  var left = tg.list.length - done;

  var sum = '<div class="card lift-sum-card"><div class="lift-sum">' +
    '<div class="ls"><b>' + dl.length + '</b><span>오늘 반입</span></div>' +
    '<div class="ls"><b>' + fk.length + '</b><span>지게차 일정</span></div>' +
    '<div class="ls"><b>' + wait + '</b><span>자재 입고 중</span></div>' +
    '<div class="ls"><b class="' + (left ? 'warn' : 'ok') + '">' + left + '</b><span>보호구 미서명</span></div>' +
    '</div></div>';

  var delivery = '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">🏗️ 반입일정</div>' +
    '<div class="muted">양중 · 자재 반입 일정' + (liftRo() ? ' (보기)' : '') + '</div></div>' +
    (liftRo() ? '' : '<button class="lift-add" data-act="liftNew" data-kind="delivery">＋ 등록</button>') + '</div>' +
    liftDateNav('liftDay', 'liftDate') +
    '<div class="lift-list">' +
    (dl.length ? dl.map(function (s) { return liftRowHTML(s, 'delivery'); }).join('') :
      '<div class="empty"><span class="e-ic">🏗️</span>이 날짜에 반입일정이 없습니다.' + (liftRo() ? '' : '<br><b>＋ 등록</b>으로 반입 품목 · 시간을 넣어 주세요.') + '</div>') +
    '</div></div>';

  return sum + '<div class="lift-cols">' + delivery + ppeCardHTML(tg) + '</div>' +
    '<div class="foot-note">' + (liftRo() ? '기술인 화면 · 보기 전용 · 20초마다 자동 새로고침' : '양중 화면 · 20초마다 자동 새로고침 · 저장은 Supabase 에 바로 반영됩니다') + '</div>';
}

function liftRowHTML(s, kind) {
  if (kind === 'forklift') { return forkRowHTML(s); }
  var sub = [];
  if (s.location) { sub.push('📍 ' + esc(s.location)); }
  if (s.memo) { sub.push(esc(s.memo)); }
  var acts = liftRo() ? (s.done ? '<span class="badge b-out">완료</span>' : '') :
    '<div class="lr-acts">' +
    '<button class="lift-chk' + (s.done ? ' on' : '') + '" data-act="liftDone" data-id="' + s.id + '" aria-label="완료 체크">' +
    (s.done ? '✅ 완료' : '완료') + '</button>' +
    '<button class="lift-ic" data-act="liftEdit" data-kind="' + kind + '" data-id="' + s.id + '" aria-label="수정">✎</button>' +
    '<button class="lift-ic del" data-act="liftDel" data-kind="' + kind + '" data-id="' + s.id + '" aria-label="삭제">🗑</button>' +
    '</div>';
  return '<div class="lift-row' + (s.done ? ' done' : '') + '">' +
    '<div class="lr-time">' + esc(s.time || '종일') + '</div>' +
    '<div class="lr-main">' +
    '<div class="lr-title">' + esc(s.title) + (s.done && liftRo() ? '' : (s.done ? ' <span class="badge b-out">완료</span>' : '')) + '</div>' +
    '<div class="lr-sub">' + (sub.length ? sub.join(' · ') : '—') + '</div>' +
    '</div>' + acts + '</div>';
}

/* 지게차 일정 카드 — 사용 위치 · 사용 이유/반입 물품 + 전날 체크리스트 3종 */
var FORK_PRE = [['briti', '브리티 업로드'], ['dri', 'DRI 상신'], ['watcher', '장비감시자 신청']];
function forkPreCount(s) {
  var pre = s.pre || {};
  return (pre.briti ? 1 : 0) + (pre.dri ? 1 : 0) + (pre.watcher ? 1 : 0);
}
function forkRowHTML(s) {
  var pre = s.pre || {};
  var n = forkPreCount(s);
  var tomorrow = s.date === todayKeyAdd(1);
  var warn = tomorrow && n < 3;
  var sub = [];
  if (s.location) { sub.push('📍 ' + esc(s.location)); }
  if (s.assignee) { sub.push('👤 ' + esc(s.assignee)); }
  if (s.memo) { sub.push(esc(s.memo)); }
  var ro = liftRo();
  var chips = FORK_PRE.map(function (k) {
    var on = !!pre[k[0]];
    return ro ? '<span class="fp-chip' + (on ? ' on' : '') + '">' + (on ? '☑' : '☐') + ' ' + k[1] + '</span>'
      : '<button class="fp-chip' + (on ? ' on' : '') + '" data-act="forkPre" data-id="' + s.id + '" data-k="' + k[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      (on ? '☑' : '☐') + ' ' + k[1] + '</button>';
  }).join('');
  var acts = ro ? (s.done ? '<span class="badge b-out">완료</span>' : '') :
    '<div class="lr-acts">' +
    '<button class="lift-chk' + (s.done ? ' on' : '') + '" data-act="liftDone" data-id="' + s.id + '" aria-label="완료 체크">' +
    (s.done ? '✅ 완료' : '완료') + '</button>' +
    '<button class="lift-ic" data-act="liftEdit" data-kind="forklift" data-id="' + s.id + '" aria-label="수정">✎</button>' +
    '<button class="lift-ic del" data-act="liftDel" data-kind="forklift" data-id="' + s.id + '" aria-label="삭제">🗑</button>' +
    '</div>';
  return '<div class="lift-row fork' + (s.done ? ' done' : '') + '">' +
    '<div class="fork-top">' +
    '<div class="lr-time">' + esc(s.time || '종일') + '</div>' +
    '<div class="lr-main"><div class="lr-title">' + esc(s.reason || s.title) + ((s.done && !ro) ? ' <span class="badge b-out">완료</span>' : '') + '</div>' +
    '<div class="lr-sub">' + (sub.length ? sub.join(' · ') : '—') + '</div></div>' +
    acts + '</div>' +
    '<div class="fork-pre' + (n === 3 ? ' ok' : '') + '">' +
    '<div class="fp-head"><span class="fp-t">전날 체크리스트 <b>' + n + '/3</b></span>' +
    (warn ? '<span class="fp-warn">전날 준비 미완료 (' + n + '/3)</span>' : '') +
    (n === 3 ? '<span class="fp-ok">준비 완료</span>' : '') +
    '<span class="fp-due">전날 20:00까지</span></div>' +
    '<div class="fp-btns">' + chips + '</div>' +
    '</div></div>';
}

/* =========================================================
   🛡️ 보호구 서명지 (v23)
   ① 안전시설물 — 장기 지급(품목은 DB ppe_items, 중복 지급 방지)
   ② 방진마스크 ③ 귀마개 — 오늘 출근자 일일 소모품 서명
   · 반입일정 바로 아래 3개 바로가기(안전시설물 · 방진마스크 · 귀마개)로 섹션 전환
   · 목록은 1줄(44px) 체크 — 줄을 누르면 바로 서명/해제
   · 번호 · 정렬은 이름 가나다순 · 기본 5명 · [더보기]로 한 쪽(15명)까지
   ========================================================= */
var PPE_MASK_KEY = 'dust_mask';
var PPE_EAR_KEY = 'earplugs';
var PPE_PAGE = 15;          /* 한 쪽 최대 인원 (더보기 최대치) */
var PPE_SHOW_INIT = 5;      /* 기본 노출 인원 */
var PPE_TABS = [
  { key: 'issue', no: 1, ic: '🛡️', lb: '안전시설물' },
  { key: PPE_MASK_KEY, no: 2, ic: '😷', lb: '방진마스크' },
  { key: PPE_EAR_KEY, no: 3, ic: '👂', lb: '귀마개' }
];
function ppeTabKey() {
  var t = state.ui.ppeTab;
  return (t === PPE_MASK_KEY || t === PPE_EAR_KEY) ? t : 'issue';
}
function ppeTabInfo(key) {
  for (var i = 0; i < PPE_TABS.length; i++) { if (PPE_TABS[i].key === key) { return PPE_TABS[i]; } }
  return PPE_TABS[0];
}
function ppeItemLabel(key) {
  var list = ppeItemList();
  for (var i = 0; i < list.length; i++) { if (list[i].key === key) { return list[i].label; } }
  return '방진마스크';
}
/* 일일 서명(방진마스크 · 귀마개) 상태 키 — 섹션마다 검색어·더보기·쪽을 따로 기억 */
function ppeStKey(itemKey, kind) {
  var ear = itemKey === PPE_EAR_KEY;
  if (kind === 'q') { return ear ? 'ppeEarQ' : 'ppeQ'; }
  if (kind === 'shown') { return ear ? 'ppeEarShown' : 'ppeShown'; }
  return ear ? 'ppeEarPage' : 'ppePage';
}
/* 이름 가나다순 번호 — 오늘 출근자만 1번부터 (휴무·결근 제외) */
function ppeRoster(dateKey) {
  var tg = ppeTargets(dateKey);
  tg.list.sort(function (a, b) { return a.p.name.localeCompare(b.p.name, 'ko'); });
  tg.list.forEach(function (x, i) { x.no = i + 1; });
  return tg;
}
function ppeDailyDone(tg, itemKey, dateKey) {
  var n = 0;
  tg.list.forEach(function (x) {
    var s = ppeSigOn(x.p.id, itemKey, dateKey);
    if (s && s.signed) { n++; }
  });
  return n;
}
function mdShort(k) {
  var p = String(k).split('-');
  return parseInt(p[1], 10) + '/' + parseInt(p[2], 10);
}
/* 활성 인원 이름 가나다순 (안전시설물 목록 기준) */
function ppeNameList() {
  var arr = activePeople().map(function (p) { return { p: p }; });
  arr.sort(function (a, b) { return a.p.name.localeCompare(b.p.name, 'ko'); });
  return arr;
}
/* 더보기 / 쪽 넘김 공통 */
function ppeMoreBtn(itemKey, shown, total, act) {
  return '<button class="ppe-more" data-act="' + (act || 'ppeMore') + '" data-item="' + itemKey + '">' +
    '더보기 (' + shown + ' / ' + total + '명) ▾</button>';
}
function ppePager(itemKey, page, pages, total) {
  if (pages < 2) { return ''; }
  return '<div class="ppe2-pager ppe1-pager">' +
    '<button data-act="ppePage" data-item="' + itemKey + '" data-d="-1"' + (page <= 1 ? ' disabled' : '') + ' aria-label="이전 15명">‹</button>' +
    '<span class="pp-lab"><b>' + page + '</b> / ' + pages + '쪽<em>전체 ' + total + '명</em></span>' +
    '<button data-act="ppePage" data-item="' + itemKey + '" data-d="1"' + (page >= pages ? ' disabled' : '') + ' aria-label="다음 15명">›</button>' +
    '</div>';
}

/* =========================================================
   🛡️ 보호구 서명지 v41 (2026-12-02)
   · 방진마스크 · 귀마개 — 이름만 있는 칩 그리드 (한 줄 4명 · 25명 한눈에)
     서명하면 칩 전체가 바로 파스텔 민트로, 휴무자는 자동 파스텔 빨강
   · 날짜 이동 (◀ 전날 · 날짜 선택 · 다음날 ▶ · 오늘) — 전날 것도 그대로 조회
   · 반기(1~15일 / 16~말일) 기간 · 그 기간 총 사인 합계 (지급 대장 總計)
   ========================================================= */
function ppeDateKey() {
  var k = state.ui.ppeDate;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(k || '')) ? k : todayKey();
}
/* 반기 — 1~15일 / 16~말일 (말일은 28·29·30·31 자동) */
function ppePeriodOf(k) {
  var a = String(k || todayKey()).split('-');
  var y = parseInt(a[0], 10), m = parseInt(a[1], 10), d = parseInt(a[2], 10);
  var last = new Date(y, m, 0).getDate();
  var from = d <= 15 ? 1 : 16;
  var to = d <= 15 ? 15 : last;
  return {
    y: y, m: m, from: from, to: to, last: last,
    start: y + '-' + pad2(m) + '-' + pad2(from),
    end: y + '-' + pad2(m) + '-' + pad2(to),
    label: m + '.' + from + ' ~ ' + m + '.' + to
  };
}
/* 반기 이동 — n = -1 이전 반기 · 1 다음 반기 (그 반기의 1일로) */
function ppePeriodMove(k, n) {
  var p = ppePeriodOf(k);
  if (n > 0) { return p.to < p.last ? p.start.slice(0, 8) + '16' : addDays(p.end, 1); }
  return p.from === 16 ? p.start.slice(0, 8) + '01' : ppePeriodOf(addDays(p.start, -1)).start;
}
/* 그 반기에 이 품목으로 찍힌 사인 수 (지급 대장 총 계) */
function ppePeriodSum(itemKey, k) {
  var per = ppePeriodOf(k);
  var n = 0;
  (state.ppeSigs || []).forEach(function (s) {
    if (s.itemKey !== itemKey || !s.signed) { return; }
    if (s.date >= per.start && s.date <= per.end) { n++; }
  });
  return n;
}
/* 그 반기에 서명한 사람 수 (같은 사람이 여러 날 찍어도 1명) */
function ppePeriodWho(itemKey, k) {
  var per = ppePeriodOf(k);
  var seen = {};
  (state.ppeSigs || []).forEach(function (s) {
    if (s.itemKey !== itemKey || !s.signed) { return; }
    if (s.date >= per.start && s.date <= per.end) { seen[s.workerId] = 1; }
  });
  return Object.keys(seen).length;
}
/* 그 날짜의 사람 상태 — 출근(in) · 휴무(leave) · 교육중(edu) · 미출근(off) */
function ppeDayState(p, k) {
  if (leaveOn(p, k)) { return 'leave'; }
  if (attTypeOf(p, k) === 'edu') { return 'edu'; }
  var a = (p.attendance || {})[k];
  return (a && a.in) ? 'in' : 'off';
}
function ppeDayRows(itemKey, k) {
  var rows = activePeople().map(function (p) {
    var s = ppeSigOn(p.id, itemKey, k);
    return { p: p, st: ppeDayState(p, k), sig: !!(s && s.signed), at: (s && s.at) || '', by: (s && s.by) || '' };
  });
  rows.sort(function (a, b) { return a.p.name.localeCompare(b.p.name, 'ko'); });
  rows.forEach(function (x, i) { x.no = i + 1; });
  return rows;
}
function ppeDayCounts(itemKey, k) {
  var t = 0, d = 0;
  activePeople().forEach(function (p) {
    if (ppeDayState(p, k) !== 'in') { return; }
    t++;
    var s = ppeSigOn(p.id, itemKey, k);
    if (s && s.signed) { d++; }
  });
  return { target: t, done: d, left: t - d };
}
/* 날짜 이동 바 — ◀ 전날 · 날짜(눌러서 달력) · 다음날 ▶ · 오늘 */
function ppeDateBarHTML(d) {
  var today = todayKey();
  return '<div class="ppe-db">' +
    '<button class="pdb-a" data-act="ppeDay" data-d="-1" aria-label="전날 보기">◀</button>' +
    '<div class="pdb-m">' +
    '<input type="date" id="ppe_date" class="pdb-in" value="' + esc(d) + '" max="' + today + '" aria-label="날짜 선택">' +
    '<div class="pdb-t"><b>' + shortDate(d) + ' (' + wd(d) + ')</b>' +
    (d === today ? '<em class="pdb-now">오늘</em>' : '<em class="pdb-prev">' + (d > today ? '예정' : '지난 날') + '</em>') +
    '</div></div>' +
    '<button class="pdb-a" data-act="ppeDay" data-d="1" aria-label="다음날 보기"' + (d >= today ? ' disabled' : '') + '>▶</button>' +
    '<button class="pdb-today" data-act="ppeDay" data-d="0"' + (d === today ? ' disabled' : '') + '>오늘</button>' +
    '</div>';
}
/* 반기 기간 · 총 사인 합계 */
function ppePeriodHTML(itemKey, d) {
  var per = ppePeriodOf(d);
  var sum = ppePeriodSum(itemKey, d);
  var who = ppePeriodWho(itemKey, d);
  var prevK = ppePeriodMove(d, -1), nextK = ppePeriodMove(d, 1);
  var prevSum = ppePeriodSum(itemKey, prevK);
  var canNext = nextK <= todayKey();
  return '<div class="ppe-per">' +
    '<div class="pper-top"><span class="pper-lb">기간</span><b class="pper-rg">' + per.label + '</b>' +
    '<span class="pper-cap">2주 취합 · 1~15일 / 16~말일</span></div>' +
    '<div class="pper-sum"><b>' + sum + '</b><span class="u">건</span>' +
    '<em>총 사인 합계' + (who ? ' · ' + who + '명' : '') + '</em></div>' +
    '<div class="pper-nav">' +
    '<button data-act="ppePeriod" data-d="-1">◀ ' + ppePeriodOf(prevK).label + '<em>' + prevSum + '건</em></button>' +
    '<button data-act="ppePeriod" data-d="1"' + (canNext ? '' : ' disabled') + '>' + ppePeriodOf(nextK).label + ' ▶' +
    (canNext ? '<em>' + ppePeriodSum(itemKey, nextK) + '건</em>' : '') + '</button>' +
    '</div></div>';
}
/* 이름만 있는 칩 — 서명 완료 / 휴무 / 교육 / 미출근을 색으로만 구분 */
function ppeChipHTML(x, itemKey) {
  var ro = liftRo();
  var cls = 'ppe-ch', tag = '';
  if (x.st === 'leave') { cls += ' lv'; tag = '휴무'; }
  else if (x.st === 'edu') { cls += ' edu'; tag = '교육'; }
  else if (x.st === 'off') { cls += ' off'; tag = '미출근'; }
  else if (x.sig) { cls += ' on'; tag = '서명'; }
  return '<button type="button" class="' + cls + '"' +
    (ro ? ' aria-disabled="true" tabindex="-1"' : ' data-act="ppeChip" data-id="' + x.p.id + '" data-item="' + esc(itemKey) + '" aria-pressed="' + (x.sig ? 'true' : 'false') + '"') +
    ' aria-label="' + esc(x.p.name + (tag ? ' ' + tag : '')) + '">' +
    '<b class="ch-n">' + esc(x.p.name) + '</b>' +
    '<em class="ch-t">' + (tag || '&nbsp;') + '</em></button>';
}

function ppeCardHTML(tg) {
  var tab = ppeTabKey();
  var dSel = ppeDateKey();
  var sw = '<div class="ppe-switch" role="tablist">' + PPE_TABS.map(function (t) {
    var on = tab === t.key;
    var cnt = '';
    if (t.key !== 'issue') {
      var c = ppeDayCounts(t.key, dSel);
      cnt = '<em class="ppe-sw-n' + (c.left ? ' warn' : '') + '">' + c.left + '</em>';
    }
    return '<button class="ppe-sw' + (on ? ' on' : '') + '" data-act="ppeTab" data-tab="' + t.key + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '">' +
      '<span class="ppe-sw-ic">' + t.ic + '</span><span class="ppe-sw-lb">' + t.lb + '</span>' + cnt + '</button>';
  }).join('') + '</div>';
  var body = tab === 'issue' ? ppeIssueHTML(tg) : ppeDailyHTML(tab);
  return '<div class="card ppe2-card" id="ppeCard">' + sw +
    '<div id="ppeBody"><div class="ppe-sec" data-sec="' + tab + '">' + body + '</div></div></div>';
}

function ppeIssueHTML(tg) {
  var items = ppeItemList();
  var item = state.ui.ppeItem || (items[0] && items[0].key) || 'goggles_normal';
  if (!items.filter(function (x) { return x.key === item; }).length) { item = items[0] ? items[0].key : 'goggles_normal'; }

  var ro = liftRo();
  var chips = '<div class="ppe2-tabs ppe-item-tabs">' + items.map(function (x) {
    var on = item === x.key;
    return '<div class="ppe2-tab' + (on ? ' on' : '') + '" data-act="ppeItem" data-key="' + esc(x.key) + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '">' +
      '<span>' + esc(x.label) + '</span>' +
      ((on && !ro) ? '<button class="ppe-tab-del" data-act="ppeItemDel" data-key="' + esc(x.key) + '" data-label="' + esc(x.label) + '" aria-label="' + esc(x.label) + ' 품목 삭제">✕</button>' : '') +
      '</div>';
  }).join('') + '</div>';

  var q = normNameQ(state.ui.ppeIssueQ || '');
  var all = ppeNameList();
  var src = q ? all : all.filter(function (x) {
    return tg.list.filter(function (y) { return y.p.id === x.p.id; }).length > 0;
  });
  var vis = src.filter(function (x) { return !q || normNameQ(x.p.name).indexOf(q) >= 0; });
  vis.forEach(function (x, i) { x.no = i + 1; });
  var pages = Math.max(1, Math.ceil(vis.length / PPE_PAGE));
  var page = Math.min(Math.max(1, state.ui.ppeIssuePage || 1), pages);
  var pageRows = vis.slice((page - 1) * PPE_PAGE, page * PPE_PAGE);
  var shown = Math.min(Math.max(PPE_SHOW_INIT, state.ui.ppeIssueShown || PPE_SHOW_INIT), pageRows.length || PPE_SHOW_INIT);

  var rows = pageRows.slice(0, shown).map(function (x) {
    var g = ppeGrantOf(x.p.id, item);
    return '<div class="ppe1-row' + (g ? ' got' : '') + '"' + ((g || ro) ? '' : ' data-act="ppeGrant" data-id="' + x.p.id + '" data-item="' + esc(item) + '" role="checkbox" aria-checked="false" tabindex="0"') + '>' +
      '<span class="ppe1-box' + (g ? ' on' : '') + '">' + (g ? '☑' : '☐') + '</span>' +
      '<span class="ppe1-no">' + x.no + '</span>' +
      '<span class="ppe1-nm">' + esc(x.p.name) + '</span>' +
      '<span class="ppe1-tm">' + esc(teamLabel(x.p.teamId)) + '</span>' +
      (g && !ro ? '<button class="ppe1-date" data-act="ppeUnlock" data-id="' + x.p.id + '" data-item="' + esc(item) + '" data-date="' + esc(g.date) + '" aria-label="재지급">' + mdShort(g.date) + '</button>' : (g ? '<span class="ppe1-date ro">' + mdShort(g.date) + '</span>' : '')) +
      '</div>';
  }).join('');

  return '<div class="ppe2-head"><div class="sec-t">1. 🛡️ 안전시설물 <span class="ppe2-cap">(중복 지급 방지)</span></div>' +
    '<div class="muted">품목을 눌러 고르고, 줄을 누르면 지급 서명 · 오른쪽 날짜는 이미 지급</div></div>' +
    '<div class="ppe-issue-bar"><span class="ppe-issue-lb">품목</span>' +
    '<button class="ppe-mini" data-act="ppeGrid">▦ 한눈에 보기</button>' +
    (ro ? '' : '<button class="ppe-mini" data-act="ppeItemAdd">＋ 품목 추가</button>') + '</div>' +
    chips +
    '<label class="name-search ppe2-search"><span class="ns-ic">🔍</span>' +
    '<input id="ppe_issue_q" class="ns-in" placeholder="이름으로 찾기" value="' + esc(state.ui.ppeIssueQ || '') + '">' +
    '<button class="ns-x' + (state.ui.ppeIssueQ ? '' : ' hide') + '" data-act="ppeIssueClear" aria-label="검색 지우기">×</button></label>' +
    '<div class="ppe1-list" id="ppeIssueList">' + (rows || '<div class="empty"><span class="e-ic">🛡️</span>' + (q ? '검색 결과가 없습니다.' : '오늘 출근한 사람이 없습니다.') + '</div>') + '</div>' +
    (shown < pageRows.length ? ppeMoreBtn('issue', shown, pageRows.length, 'ppeMoreIssue') : '') +
    ppePager('issue', page, pages, vis.length) +
    '<div class="ppe2-item-hint">' + (ro ? '보기 전용 · 지급 날짜는 마지막으로 받은 날' : '날짜 배지를 누르면 <b>재지급</b>(분실·교체) 확인 후 다시 지급할 수 있습니다.') + '</div>';
}

/* ② 방진마스크 · ③ 귀마개 — 오늘 출근자 1줄 체크 */
/* ---------- 팀 필터 순서 바꾸기 (v33 · 2026-12-01) ----------
   팀 버튼을 꾹 누르면 순서 바꾸기 모드가 열리고 ◀ ▶ 로 이동한다.
   바뀜 순서는 이 기기에 저장(localStorage) — 새로고침·앱을 다시 열어도 유지된다. */
var PPE_TEAM_ORDER_KEY = 'pcw_ppe_team_order_v1';
function ppeTeamOrderIds() {
  try {
    var a = JSON.parse(localStorage.getItem(PPE_TEAM_ORDER_KEY) || '[]');
    return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : [];
  } catch (e) { return []; }
}
function ppeTeamOrderSave(ids) {
  try { localStorage.setItem(PPE_TEAM_ORDER_KEY, JSON.stringify(ids || [])); } catch (e) { /* 저장 불가 */ }
}
/* 저장된 순서대로 정렬 — 순서에 없는 조는 원래 순서대로 뒤에 */
function ppeSortedTeams() {
  var order = ppeTeamOrderIds();
  return state.teams.slice().sort(function (a, b) {
    var ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    if (ia < 0 && ib < 0) { return 0; }
    if (ia < 0) { return 1; }
    if (ib < 0) { return -1; }
    return ia - ib;
  });
}
function ppeTeamChipsHTML(teamF) {
  return '<div class="ppe2-teams">' +
    '<button class="ppe2-team' + (teamF === '' ? ' on' : '') + '" data-act="ppeTeam" data-team="">전체</button>' +
    ppeSortedTeams().map(function (t) {
      return '<button class="ppe2-team' + (teamF === t.id ? ' on' : '') + '" data-act="ppeTeam" data-team="' + t.id + '" data-ppe-lp="1">' + esc(t.name) + '</button>';
    }).join('') + '</div>';
}
function ppeTeamOrderHTML() {
  var teams = ppeSortedTeams();
  if (!teams.length) { return '<div class="edu-none">등록된 조가 없습니다.</div>'; }
  return '<div class="ppe2-teams ppe2-order">' +
    '<span class="ppe-ord-tip">팀 버튼을 <b>길게 눌러</b> 순서 바꾸기가 열렸어요 · <b>◀ ▶</b> 로 옮기고 <b>완료</b>를 누르면 이 기기에 저장됩니다</span>' +
    '<div class="ppe-ord-item"><span class="ppe-ord-nm">전체</span><span class="ppe-ord-fixed">맨 앞 고정</span></div>' +
    teams.map(function (t, i) {
      return '<div class="ppe-ord-item"><span class="ppe-ord-nm">' + esc(t.name) + '</span>' +
        '<button class="ppe-ord-b" data-act="ppeMove" data-team="' + t.id + '" data-d="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="' + esc(t.name) + ' 앞으로">◀</button>' +
        '<button class="ppe-ord-b" data-act="ppeMove" data-team="' + t.id + '" data-d="1"' + (i === teams.length - 1 ? ' disabled' : '') + ' aria-label="' + esc(t.name) + ' 뒤로">▶</button></div>';
    }).join('') +
    '<button class="ppe-ord-done" data-act="ppeOrderDone">순서 저장 · 완료</button></div>';
}
function ppeDailyHTML(itemKey) {
  var ro = liftRo();
  var d = ppeDateKey();
  var T = ppeTabInfo(itemKey);
  var qk = ppeStKey(itemKey, 'q');
  var q = normNameQ(state.ui[qk] || '');
  var teamF = state.ui.ppeTeam || '';
  var onlyUns = !!state.ui.ppeUnsignedOnly;
  var rows = ppeDayRows(itemKey, d);
  var cnt = ppeDayCounts(itemKey, d);
  var nl = 0, ne = 0, no = 0;
  rows.forEach(function (x) {
    if (x.st === 'leave') { nl++; } else if (x.st === 'edu') { ne++; } else if (x.st === 'off') { no++; }
  });

  var vis = rows.filter(function (x) {
    if (teamF && String(x.p.teamId || '') !== teamF) { return false; }
    if (onlyUns && !(x.st === 'in' && !x.sig)) { return false; }
    if (q && normNameQ(x.p.name).indexOf(q) < 0) { return false; }
    return true;
  });
  var chips = vis.map(function (x) { return ppeChipHTML(x, itemKey); }).join('');

  return '<div class="ppe2-head"><div class="sec-t">' + T.no + '. ' + T.ic + ' ' + T.lb +
    ' <span class="ppe2-cap">' + shortDate(d) + ' (' + wd(d) + ')</span></div>' +
    '<div class="muted">' + (ro ? '이름만 보이는 서명 현황 · 보기 전용' : '이름을 누르면 바로 서명 · 한 번 더 누르면 취소') + '</div></div>' +
    ppeDateBarHTML(d) +
    ppePeriodHTML(itemKey, d) +
    '<div class="ppe-dayline">' +
    '<span class="pd-lab">' + shortDate(d) + ' (' + wd(d) + ')</span>' +
    '<span class="pd-ok">서명 <b>' + cnt.done + '</b></span>' +
    '<span class="pd-no">미서명 <b>' + cnt.left + '</b></span>' +
    '<span class="pd-t">대상 ' + cnt.target + '명</span>' +
    '</div>' +
    '<div class="ppe2-toolbar">' +
    '<label class="name-search ppe2-search"><span class="ns-ic">🔍</span>' +
    '<input id="' + (itemKey === PPE_EAR_KEY ? 'ppe_ear_q' : 'ppe_q') + '" class="ns-in" placeholder="이름으로 찾기" value="' + esc(state.ui[qk] || '') + '">' +
    '<button class="ns-x' + (state.ui[qk] ? '' : ' hide') + '" data-act="ppeClear" data-item="' + itemKey + '" aria-label="검색 지우기">×</button></label>' +
    '<button class="ppe2-uns' + (onlyUns ? ' on' : '') + '" data-act="ppeUnsigned" aria-pressed="' + (onlyUns ? 'true' : 'false') + '">미서명만</button>' +
    '</div>' +
    (state.ui.ppeTeamOrder && !ro ? ppeTeamOrderHTML() : ppeTeamChipsHTML(teamF)) +
    '<div class="ppe-legend"><i class="lgd on"></i>서명<i class="lgd lv"></i>휴무<i class="lgd edu"></i>교육<i class="lgd off"></i>미출근' +
    (!ro ? '<i class="lgd none"></i>미서명' : '') + '</div>' +
    '<div class="ppe-chips">' + (chips || '<div class="empty" style="grid-column:1/-1"><span class="e-ic">🛡️</span>조건에 맞는 사람이 없습니다.<br>검색어 · 팀 필터를 바꿔 보세요.</div>') + '</div>' +
    ((nl || ne || no) ? '<div class="ppe-dayx">서명 대상 아님 · ' +
      (nl ? '휴무 <b>' + nl + '</b>명 ' : '') + (ne ? '교육중 <b>' + ne + '</b>명 ' : '') + (no ? '미출근 <b>' + no + '</b>명' : '') + '</div>' : '') +
    (ro ? '<div class="ppe-ro-note">보기 전용 · 서명은 양중 담당자 · 관리자 · 팀장이 합니다</div>'
      : '<div class="ppe2-note">이름 가나다순 · 한 사람당 하루 1번만 서명됩니다(중복은 DB에서 차단). 휴무 · 교육중 · 미출근은 서명 대상이 아닙니다.</div>');
}

/* ▦ 한눈에 보기 — 등록된 모든 품목 그리드 (누르면 그 품목으로 이동) */
function ppeGridCells() {
  var items = ppeItemList();
  var cur = state.ui.ppeItem || (items[0] && items[0].key) || '';
  var all = activePeople();
  return items.map(function (x) {
    var got = 0;
    all.forEach(function (p) { if (ppeGrantOf(p.id, x.key)) { got++; } });
    return '<button class="ppe-g-cell' + (x.key === cur ? ' on' : '') + '" data-act="ppePick" data-key="' + esc(x.key) + '">' +
      '<b>' + esc(x.label) + '</b><span>지급 ' + got + ' / ' + all.length + '명</span></button>';
  }).join('');
}

/* 지게차일정 */
function liftForkliftView() {
  var d = state.ui.liftForkDate || todayKey();
  var list = liftListOf('forklift', d);
  var pending = list.filter(function (s) { return !s.done; }).length;
  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">🚜 지게차일정</div>' +
    '<div class="muted">' + (pending ? '미완료 ' + pending + '건 · ' : '') + '날짜 · 작업 구역 · 담당자</div></div>' +
    (liftRo() ? '' : '<button class="lift-add" data-act="liftNew" data-kind="forklift">＋ 등록</button>') + '</div>' +
    liftDateNav('liftForkDay', 'liftForkDate') +
    '<div class="lift-list">' +
    (list.length ? list.map(function (s) { return liftRowHTML(s, 'forklift'); }).join('') :
      '<div class="empty"><span class="e-ic">🚜</span>이 날짜에 지게차 일정이 없습니다.' + (liftRo() ? '' : '<br><b>＋ 등록</b>으로 작업 구역 · 내용을 넣어 주세요.') + '</div>') +
    '</div></div>' +
    '<div class="foot-note">' + (liftRo() ? '기술인 화면 · 보기 전용' : '완료 체크하면 목록에 완료로 표시되고 다른 사람 화면에도 바로 반영됩니다') + '</div>';
}

/* 자재주문내역 — 월별 · 날짜별 칸으로 묶고, 품목 카드마다 우상단 ✕ (v38)
   v39 : 카드는 한 줄 — 왼쪽 품명·수량(규격·비고는 작은 아랫줄), 오른쪽 끝에 입고/완료 · 수정 */
function orderMonthKey(o) { return String(o.date || '').slice(0, 7); }
function orderMonthName(k) { var p = String(k).split('-'); return parseInt(p[1], 10) + '월'; }
/* 규격×수량 여러 개를 한 줄로 저장했을 때(예: 100A × 3개 · 300A × 3개) */
function orderSpecPairs(spec) { return String(spec || '').indexOf('×') >= 0; }

/* 수량 표기 — 항상 EA (v41 · 2026-12-02)
   · '100' · '3개' · '3ea' → '100 EA' · '3 EA' · '3 EA' (이미 EA 면 그대로)
   · 규격×수량 한 덩이 '100A × 3개 · 300A × 3' → '100A × 3 EA · 300A × 3 EA'
   · 수량이 아닌 글자('2톤' 등)는 건드리지 않는다 */
function eaOne(s) {
  var t = String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  if (!t) { return t; }
  var m = /^([\d,.]+)\s*(ea|개)?$/i.exec(t);
  return m ? (m[1] + ' EA') : t;
}
function eaQty(v) {
  var t = String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim();
  if (!t) { return ''; }
  if (t.indexOf('×') >= 0) {
    return t.split('·').map(function (part) {
      return part.split('×').map(function (seg, i) { return i === 0 ? seg.trim() : eaOne(seg); }).join(' × ');
    }).join(' · ');
  }
  return eaOne(t);
}
/* 입력칸에는 숫자만 — '3 EA' · '3개' → '3' */
function eaStrip(v) {
  var t = String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim();
  var m = /^([\d,.]+)\s*(ea|개)?$/i.exec(t);
  return m ? m[1] : t;
}

function orderCardHTML(o) {
  var ro = liftRo();
  var spec = String(o.spec || '');
  var pairs = orderSpecPairs(spec);
  var sub = '';
  if (spec) {
    sub += '<div class="ord-spec' + (pairs ? ' ord-pairs' : '' ) + '"><span class="ord-spec-k">규격</span>' + esc(eaQty(spec)) + '</div>';
  }
  if (o.memo) { sub += '<div class="ord-memo">' + esc(o.memo) + '</div>'; }
  /* v41 — 오른쪽은 입고/완료만, 품명(왼쪽)을 누르면 수정 모달 */
  var acts = ro ? '<span class="ord-st ro' + (o.received ? ' on' : '') + '">' + (o.received ? '✓ 완료' : '입고 중') + '</span>' :
    '<div class="ord-acts">' +
    '<button class="ord-st' + (o.received ? ' on' : '') + '" data-act="orderReceived" data-id="' + o.id + '" aria-pressed="' + (o.received ? 'true' : 'false') + '" aria-label="' + (o.received ? '입고 중으로 되돌리기' : '완료로 바꾸기') + '">' +
    (o.received ? '✓ 완료' : '입고 중') + '</button>' +
    '</div>';
  return '<div class="ord-card' + (o.received ? ' done' : '') + '" data-name="' + esc((o.item || '') + ' ' + spec + ' ' + (o.memo || '')) + '">' +
    '<div class="ord-body">' +
    '<div class="ord-main' + (ro ? '' : ' ord-hit') + '"' + (ro ? '' : ' data-act="orderEdit" data-id="' + o.id + '" role="button" tabindex="0" aria-label="' + esc(o.item) + ' 수정"') + '>' +
    '<div class="ord-line"><span class="ord-item" title="' + esc(o.item) + '">' + esc(o.item) + '</span>' +
    (!pairs && o.qty ? '<span class="ord-qty">' + esc(eaQty(o.qty)) + '</span>' : '') +
    (ro ? '' : '<span class="ord-pen" aria-hidden="true">✎</span>') + '</div>' +
    sub +
    '</div>' +
    acts +
    '</div>' +
    (ro ? '' : '<button class="ord-x" data-act="orderDel" data-id="' + o.id + '" aria-label="삭제" title="삭제">✕</button>') +
    '</div>';
}

function liftOrdersView() {
  var f = state.ui.orderFilter || 'all';
  var mv = state.ui.orderMonth || 'all';
  var wait = state.materialOrders.filter(function (o) { return !o.received; }).length;

  /* 달별 — 데이터가 있는 달만 (최근 달부터) */
  var months = [];
  state.materialOrders.forEach(function (o) {
    var k = orderMonthKey(o);
    if (k && months.indexOf(k) < 0) { months.push(k); }
  });
  months.sort(function (a, b) { return a < b ? 1 : -1; });
  if (mv !== 'all' && months.indexOf(mv) < 0) { mv = 'all'; }

  var list = state.materialOrders.filter(function (o) {
    if (f === 'wait' && o.received) { return false; }
    if (f === 'done' && !o.received) { return false; }
    if (mv !== 'all' && orderMonthKey(o) !== mv) { return false; }
    return true;
  });

  /* 같은 날짜끼리 한 칸으로 */
  var days = [];
  list.forEach(function (o) {
    var d = null;
    for (var i = 0; i < days.length; i++) { if (days[i].date === o.date) { d = days[i]; break; } }
    if (!d) { d = { date: o.date, items: [] }; days.push(d); }
    d.items.push(o);
  });
  days.sort(function (a, b) { return a.date < b.date ? 1 : -1; });

  var chips = [['all', '전체'], ['wait', '입고 중'], ['done', '완료']];
  var mchips = [['all', '전체']].concat(months.map(function (k) { return [k, orderMonthName(k)]; }));

  var body = days.map(function (d) {
    return '<div class="ord-day">' +
      '<div class="od-head"><span class="od-date">' + shortDate(d.date) + '</span>' +
      '<span class="od-wd">(' + wd(d.date) + ')</span>' +
      '<span class="od-cnt">' + d.items.length + '건</span></div>' +
      '<div class="ord-day-items">' + d.items.map(orderCardHTML).join('') + '</div></div>';
  }).join('');

  var empty = state.materialOrders.length
    ? '<div class="empty"><span class="e-ic">📦</span>조건에 맞는 주문이 없습니다.</div>'
    : '<div class="empty"><span class="e-ic">📦</span>주문 내역이 없습니다.' + (liftRo() ? '' : '<br><b>＋ 등록</b>으로 품명 · 수량을 넣어 주세요.') + '</div>';

  return '<div class="card">' +
    '<div class="card-head"><div><div class="sec-t">📦 자재주문내역</div>' +
    '<div class="muted">입고 중 <b>' + wait + '</b>건' + (liftRo() ? '' : ' · <b>자재명을 누르면 수정</b> · 오른쪽 버튼으로 입고/완료') + '</div></div>' +
    (liftRo() ? '' : '<button class="lift-add" data-act="orderNew">＋ 등록</button>') + '</div>' +
    '<div class="ord-mrow"><span class="ord-mlab">월별</span>' + mchips.map(function (c) {
      return '<button class="mchip' + (mv === c[0] ? ' on' : '') + '" data-act="orderMonth" data-m="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>' +
    '<div class="filter-row">' + chips.map(function (c) {
      return '<button class="fchip' + (f === c[0] ? ' on' : '') + '" data-act="orderFilter" data-f="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>' +
    nameSearchHTML('orders', '자재명 · 규격 검색...') +
    '<div data-list="orders">' + (body || empty) +
    '<div class="empty hide" data-empty="orders"><span class="e-ic">🔍</span>검색 결과가 없습니다.</div></div>' +
    '</div>' +
    '<div class="foot-note">' + (liftRo() ? '기술인 화면 · 보기 전용' : '자재명을 누르면 수정 · 오른쪽 버튼으로 입고 여부를 바꿉니다') + '</div>';
}

/* 공도구리스트 — 실제 엑셀(공도구 · 자율점검 · 소화기) 기준 · 공구장님용 큰 UI */
var TOOL_CATS = ['공도구', '자율점검', '소화기'];
var TOOL_META = {
  '공도구': { sheet: '갱신 공도구 점검', title: '갱신 공도구 반입 점검 LIST(P5 FAB1 PH1 FAB)' },
  '자율점검': { sheet: '갱신 자율 점검', title: '갱신 자율 점검 LIST(P5 FAB1 PH1 FAB)' },
  '소화기': { sheet: '갱신 소화기 점검 필증', title: '갱신 소화기 점검 필증 LIST(P5 FAB1 PH1 FAB)' }
};
var TOOL_HEAD = { loc: 'P5 4F A-B 49-50', applicant: '모화수 (010-9640-8223)', time: '08:30:00' };
function toolCatCount(cat) {
  return state.sharedTools.filter(function (t) { return cat === 'all' || t.category === cat; }).length;
}
function toolQtyTotal(cat) {
  return state.sharedTools.filter(function (t) { return cat === 'all' || t.category === cat; })
    .reduce(function (n, t) { return n + (t.quantity || 0); }, 0);
}

function liftToolsView() {
  var f = state.ui.toolFilter || 'all';
  var list = state.sharedTools.filter(function (t) { return f === 'all' || t.category === f; });
  var cats = [['all', '전체']].concat(TOOL_CATS.map(function (c) { return [c, c]; }));
  var chips = '<div class="tool-cats">' + cats.map(function (c) {
    return '<button class="tool-cat' + (f === c[0] ? ' on' : '') + '" data-act="toolFilter" data-f="' + c[0] + '">' +
      '<b>' + c[1] + '</b><span>' + toolCatCount(c[0]) + '종 · ' + toolQtyTotal(c[0]) + '개</span></button>';
  }).join('') + '</div>';

  var ro = liftRo();
  var rows = list.map(function (t) {
    var ok = t.status !== '불량';
    var qty = ro
      ? '<span class="tq-num ro">' + (t.quantity || 0) + '개</span>'
      : '<div class="tool-qty-ctl">' +
      '<button class="tq-btn" data-act="toolDec" data-id="' + t.id + '" aria-label="하나 줄이기">－</button>' +
      '<button class="tq-num" data-act="toolQtyEdit" data-id="' + t.id + '" aria-label="갯수 수정">' + (t.quantity || 0) + '개</button>' +
      '<button class="tq-btn" data-act="toolInc" data-id="' + t.id + '" aria-label="하나 늘리기">＋</button>' +
      '</div>';
    return '<div class="tool-row' + (ok ? '' : ' bad') + '" data-id="' + t.id + '" data-name="' + esc(t.name) + '">' +
      '<div class="tr-main"><div class="tr-name">' + esc(t.name) + '</div>' +
      '<div class="tr-sub">' + esc(t.category) +
      '<span class="tr-co"> · ' + esc(t.company || '한양이엔지(PCW)') + '</span>' +
      (t.checkDate ? ' · 점검 ' + shortDate(t.checkDate) : '') + '</div></div>' +
      qty +
      (ro ? '' : '<button class="lift-ic" data-act="toolEdit" data-id="' + t.id + '" aria-label="이름 · 정보 수정">✎</button>') +
      '</div>';
  }).join('');

  return '<div class="card tool-card">' +
    '<div class="card-head"><div><div class="sec-t">🧰 공도구리스트</div>' +
    '<div class="muted">' + (f === 'all' ? '전체 ' + toolCatCount('all') + '종 · ' + toolQtyTotal('all') + '개' : esc(f) + ' ' + toolCatCount(f) + '종 · ' + toolQtyTotal(f) + '개') +
    (ro ? '' : ' · 갯수를 눌러 바로 고칠 수 있습니다') + '</div></div></div>' +
    chips +
    (ro ? '' : '<button class="tool-add-big" data-act="toolNew">＋ 공도구 추가</button>') +
    '<div class="tool-list">' + (rows || '<div class="empty"><span class="e-ic">🧰</span>이 분류에 등록된 공도구가 없습니다.' + (ro ? '' : '<br><b>＋ 공도구 추가</b>를 눌러 주세요.') + '</div>') + '</div>' +
    (ro ? '' : '<button class="tool-export" data-act="toolExport">📊 엑셀 내보내기 <span>원본 양식 3장</span></button>' +
      '<div class="hint">엑셀은 <b>공도구 · 자율점검 · 소화기</b> 3장으로 나오고, 갯수만큼 <b>품명-1 ~ 품명-N</b> 으로 펼쳐집니다.</div>') +
    '</div>' +
    '<div class="foot-note">' + (ro ? '기술인 화면 · 보기 전용' : '공구장님 화면 · 갯수는 − / ＋ 또는 숫자를 눌러 수정') + '</div>';
}

/* 관리자 전체 현황에 붙는 양중 요약 (4탭 UX 는 그대로) */
function adminLiftCard() {
  if (!isAdminView()) { return ''; }
  var d = todayKey();
  var dl = liftListOf('delivery', d).length;
  var fk = liftListOf('forklift', d).length;
  var wait = state.materialOrders.filter(function (o) { return !o.received; }).length;
  var tg = ppeTargets(d);
  var done = 0;
  tg.list.forEach(function (x) { var s = ppeSigOn(x.p.id, PPE_MASK_KEY, d); if (s && s.signed) { done++; } });
  /* 양중 권한을 가진 사람 — 이 카드에서 바로 주고 뺀다 (v51) */
  var liftPs = activePeople().filter(function (p) { return p.lifting; })
    .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });
  return '<div class="card lift-admin">' +
    '<div class="card-head"><div class="sec-t">🏗️ 양중</div>' +
    '<span class="pill-mini">오늘</span></div>' +
    '<div class="lift-mini">' +
    '<span>반입 <b>' + dl + '</b></span><span>지게차 <b>' + fk + '</b></span>' +
    '<span>입고 중 <b>' + wait + '</b></span>' +
    '<span>보호구 미서명 <b>' + (tg.list.length - done) + '</b></span></div>' +
    '<div class="lift-role">' +
    '<div class="lift-role-top"><span class="lr-lab">양중 권한</span><b>' + liftPs.length + '명</b></div>' +
    '<div class="lift-role-names">' + (liftPs.length
      ? liftPs.map(function (p) { return '<span class="tag tag-lift">' + esc(p.name) + '</span>'; }).join('')
      : '<span class="muted">아직 없습니다</span>') + '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:8px" data-act="liftRoleSheet">양중 권한 주기 · 해제</button>' +
    '<div class="hint">아래 버튼을 누르면 누구에게 줄지 바로 고를 수 있어요. 양중 권한이 있으면 로그인할 때 <b>[양중]</b> 을 고를 수 있습니다.</div>' +
    '</div>' +
    '<button class="btn btn-line sm block" style="margin-top:10px" data-act="role" data-role="lifting">양중 화면 열기 ›</button>' +
    '</div>';
}
