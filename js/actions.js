/* =========================================================
   시트 · 동작 · 시작
   ========================================================= */
/* 내 정보 → 개인정보 수정 : 보유 자격 체크를 기존 certs_json 과 병합
   · 관리자가 넣어 둔 custom 자격 · 다른 속성(키)은 그대로 두고 on/exp 만 바꾼다
   · 화면에 없는 자격(이름이 다른 예전 항목)도 지우지 않는다 */
function mergeMyCerts(list, onEls, expEls) {
  var out = (list || []).filter(function (c) { return c && c.name; }).map(function (c) {
    var copy = {};
    Object.keys(c).forEach(function (k) { copy[k] = c[k]; });
    return copy;
  });
  function rowOf(n) {
    for (var i = 0; i < out.length; i++) { if (out[i].name === n) { return out[i]; } }
    var r = { name: n, on: false, exp: '', custom: CERT_BASE.indexOf(n) < 0 };
    out.push(r);
    return r;
  }
  (onEls || []).forEach(function (el) {
    var n = el.getAttribute('data-name');
    if (!n) { return; }
    rowOf(n).on = !!el.checked;
  });
  (expEls || []).forEach(function (el) {
    var n = el.getAttribute('data-name');
    if (!n) { return; }
    rowOf(n).exp = el.value || '';
  });
  return out;
}

function openSheet(title, body, footer, opts) {
  var sb = $('#sheetBody');
  sb.innerHTML =
    '<div class="sheet-title"><b>' + title + '</b><button class="x" data-act="closeSheet">✕</button></div>' +
    body +
    (footer ? '<div class="btn-row">' + footer + '</div>' : '');
  var wrap = $('#sheetWrap');
  var alarm = !!(opts && opts.alarm);
  var wide = !!(opts && opts.wide);
  var sh = wrap ? wrap.querySelector('.sheet') : null;
  if (sh) { sh.classList.toggle('alarm', alarm); sh.classList.toggle('wide', wide); }
  if (wrap) { wrap.classList.toggle('alarm-open', alarm); }
  wrap.classList.add('open');
  document.body.style.overflow = 'hidden';
  sb.scrollTop = 0;
}

function closeSheet() {
  var wrap = $('#sheetWrap');
  wrap.classList.remove('open');
  wrap.classList.remove('alarm-open');
  var sh = wrap.querySelector('.sheet');
  if (sh) { sh.classList.remove('alarm'); }
  document.body.style.overflow = '';
  if (state.ui) { state.ui.schedSheet = false; state.ui.schedBackToCal = false; }
  /* 휴무 알람을 × · 배경으로 닫으면 이번 세션에서는 잠시 숨긴다 (새 보고가 또 올라오면 다시 뜨다) */
  var hadAlarm = !!leaveAlarmOpenIds;
  if (leaveAlarmOpenIds) {
    leaveAlarmOpenIds.forEach(function (id) { leaveAlarm.dismissed[id] = 1; });
    leaveAlarmOpenIds = null;
  }
  /* 다른 창을 열어 둔 사이 새 보고가 올라왔을 수 있으니 닫은 뒤 다시 확인 (새 건이면 바로 다시 팝업) */
  if (hadAlarm && state.ready && state.auth && state.role !== 'worker' && canManage()) {
    setTimeout(function () {
      var w = document.getElementById('sheetWrap');
      if (w && w.classList.contains('open')) { return; }
      var fresh = unackedReports().filter(function (l) { return !leaveAlarm.dismissed[l.id]; });
      if (fresh.length) { maybeShowLeaveAlarm(); }
    }, 260);
  }
}

/* 로그인 화면 관리자 암호 입력칸 */
function loginPassValue() {
  var el = $('#li_pass');
  return el && !$('#li_pass_wrap').classList.contains('hide') ? el.value.trim() : '';
}
function toggleLoginPass(show) {
  var wrap = $('#li_pass_wrap');
  if (!wrap) { return; }
  if (show) { wrap.classList.remove('hide'); } else { wrap.classList.add('hide'); }
}
function showLoginPass(msg) {
  toggleLoginPass(true);
  if (msg) { toast(msg); }
  var el = $('#li_pass');
  if (el) { try { el.focus(); } catch (e) { /* noop */ } }
}

function confirmSheet(title, msg, okLabel, action, extra, danger) {
  openSheet(title, '<p class="confirm-msg">' + msg + '</p>',
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn ' + (danger === false ? 'btn-primary' : 'btn-danger') + '" data-act="' + action + '" ' + (extra || '') + '>' + okLabel + '</button>');
}

/* =========================================================
   명단 선택 / 이동
   ========================================================= */
function openDraftPicker() {
  var p0 = me();
  var tid = p0 ? p0.teamId : null;
  var d = ensureDraft(tid);
  var mem = teamMembers(tid);
  var body = '<div class="hint" style="margin:0 0 6px">작업일보에 넣을 인원을 눌러 주세요.</div>' +
    (mem.map(function (m) {
      var on = d.memberIds.indexOf(m.id) >= 0;
      return '<div class="p-row" data-act="draftToggle" data-id="' + m.id + '">' +
        '<span class="av">' + esc(m.name.slice(0, 1)) + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(m.name) + '</span>' +
        '<span class="p-sub">' + esc(m.job) + ' · ' + teamLabel(m.teamId) + '</span></span>' +
        '<span class="p-right">' + (on ? '<span class="badge b-ok">포함</span>' : '<span class="badge b-res">제외</span>') + '</span></div>';
    }).join('') || '<div class="empty">조원이 없습니다.</div>');
  openSheet('작업자 명단 선택', body,
    '<button class="btn btn-primary" data-act="closeSheet">완료 · ' + d.memberIds.length + '명</button>');
}

function openMoveMember(id) {
  var p = personById(id);
  if (!p) { return; }
  var opts = state.teams.map(function (t) {
    return '<div class="p-row" data-act="setTeam" data-id="' + id + '" data-team="' + t.id + '">' +
      '<span class="av">' + esc(t.name.slice(0, 1)) + '</span>' +
      '<span class="p-main"><span class="p-name">' + esc(t.name) + '</span>' +
      '<span class="p-sub">' + teamMembers(t.id).length + '명' + (isAdminView() ? ' · 평균 ' + won(avgOf(teamMembers(t.id))) + '원' : '') + '</span></span>' +
      '<span class="p-right">' + (p.teamId === t.id ? '<span class="badge b-ok">현재</span>' : '<span class="badge b-res">이동</span>') + '</span></div>';
  }).join('');
  var body = '<div class="sheet-head"><span class="av lg">' + esc(p.name.slice(0, 1)) + '</span>' +
    '<div><div class="sheet-name">' + esc(p.name) + '</div><div class="muted">현재 ' + teamLabel(p.teamId) +
    (isAdminView() ? ' · ' + won(p.price) + '원/일' : '') + '</div></div></div>' +
    '<div class="sect"><div class="sect-t">이동할 조를 선택하세요</div>' +
    (opts || '<div class="empty">아직 만든 조가 없습니다.<br>팀·조 탭에서 조를 먼저 만들어 주세요.</div>') +
    '<div class="p-row" data-act="setTeam" data-id="' + id + '" data-team=""><span class="av">–</span>' +
    '<span class="p-main"><span class="p-name">미배정</span><span class="p-sub">조 편성에서 빼기</span></span></div></div>';
  openSheet('조 이동', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

function openAddMembers(teamId) {
  /* 이동할 인원 목록 — 팀 이름 가나다 → 이름 가나다 (2026-12-01) */
  var mem = activePeople().filter(function (p) { return p.teamId !== teamId; }).slice().sort(pickSort);
  var t = teamById(teamId);
  var body = '<div class="hint" style="margin:0 0 6px">' + esc(t ? t.name : '') + '으로 옮길 인원을 선택하세요. (여러 명 선택 가능)</div>' +
    (mem.map(function (m) {
      return '<label class="p-row" style="cursor:pointer">' +
        '<input type="checkbox" class="addchk" data-id="' + m.id + '" style="width:22px;height:22px;accent-color:#2F6BFF">' +
        '<span class="av">' + esc(m.name.slice(0, 1)) + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(m.name) + '</span>' +
        '<span class="p-sub">' + teamLabel(m.teamId) + ' · ' + esc(m.job) + '</span></span></label>';
    }).join('') || '<div class="empty">이동할 인원이 없습니다.</div>');
  openSheet('조원 이동/추가', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="applyAddMembers" data-team="' + teamId + '">이 조로 이동</button>');
}

function openChangeLeader(teamId) {
  var t = teamById(teamId);
  var cur = leaderOf(teamId);
  var body = '<div class="hint" style="margin:0 0 6px">' + esc(t ? t.name : '') + ' 반장을 선택하세요.</div>' +
    (activePeople().map(function (m) {
      var isCur = cur && cur.id === m.id;
      return '<div class="p-row" data-act="setLeader" data-team="' + teamId + '" data-id="' + m.id + '">' +
        '<span class="av">' + esc(m.name.slice(0, 1)) + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(m.name) + ' ' + (m.role === 'leader' ? '<span class="tag tag-leader">반장</span>' : '') + '</span>' +
        '<span class="p-sub">' + teamLabel(m.teamId) + ' · ' + esc(m.job) + '</span></span>' +
        '<span class="p-right">' + (isCur ? '<span class="badge b-ok">현재 반장</span>' : '<span class="badge b-res">지정</span>') + '</span></div>';
    }).join('') || '<div class="empty">인원이 없습니다.</div>');
  openSheet('반장 지정 / 변경', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

function openRenameTeam(teamId) {
  var t = teamById(teamId);
  if (!t) { toast('조를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
  var n = teamMembers(t.id).length;
  var body = '<label class="field"><span>조 이름</span><input id="tr_name" value="' + esc(t.name) + '" placeholder="예) 배관 3조"></label>' +
    '<div class="hint">이름을 바꿔도 <b>조원 ' + n + '명</b>과 출근 · 근태 · 공수 기록은 그대로 남습니다.</div>';
  openSheet('조 이름 변경', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="renameTeamDo" data-team="' + t.id + '">저장</button>');
}

function openNewTeam() {
  var body = '<label class="field"><span>조 이름</span><input id="teamName" placeholder="예) 배관 3조"></label>' +
    '<div class="banner">만든 뒤 조원은 <b>조원 이동/추가</b>에서 배정할 수 있어요.</div>';
  openSheet('새 팀/조 만들기', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="createTeam">만들기</button>');
}

/* ---------------- 작업일보 제외 조 고르기 (v50 · 2026-12-07) ----------------
   관리자만. 여러 조를 한 번에 켜고 끈다.
   · 시트를 열 때 현재 값으로 초안(state.ui.skipDraft)을 만들고
   · 줄을 누르면 초안만 바뀌고, [저장]에서 바뀐 조만 한 번에 DB에 쓴다 */
function openTeamSkipSheet() {
  var draft = Array.isArray(state.ui.skipDraft) ? state.ui.skipDraft : null;
  if (!draft) {
    draft = skipReportTeams().map(function (t) { return t.id; });
    state.ui.skipDraft = draft;
  }
  var n = draft.length;
  var body = '<div class="hint" style="margin:0 0 8px">작업일보를 <b>내지 않아도 되는 조</b>를 눌러 켜 주세요. 켜 둔 조는 [작업일보함]의 제출·미제출 집계와 전체 취합에서 빠지고, 기술인 작업일보 탭에도 <b>일보 제외</b>로 나옵니다.</div>' +
    (state.teams.map(function (t) {
      var on = draft.indexOf(t.id) >= 0;
      var mem = teamMembers(t.id).length;
      var rep = findReport(t.id, todayKey());
      return '<div class="p-row skip-row' + (on ? ' on' : '') + '" data-act="teamSkipToggle" data-team="' + t.id + '" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '">' +
        '<span class="skip-box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(t.name) + '</span>' +
        '<span class="p-sub">' + (leaderOf(t.id) ? '반장 ' + esc(leaderOf(t.id).name) + ' · ' : '') + '조원 ' + mem + '명' +
        (rep ? ' · 오늘 일보 제출' : '') + '</span></span>' +
        '<span class="p-right">' + (on ? '<span class="badge b-skip">🙅 제외</span>' : '<span class="badge b-ok">제출</span>') + '</span></div>';
    }).join('') || '<div class="empty">아직 만든 조가 없습니다.</div>') +
    '<div class="hint">🙅 일보 제외 <b>' + n + '조</b> · 제출 대상 <b>' + (state.teams.length - n) + '조</b></div>';
  openSheet('작업일보 제외 팀 고르기', body,
    '<button class="btn btn-ghost" data-act="teamSkipCancel">취소</button>' +
    '<button class="btn btn-primary" data-act="teamSkipSave">저장</button>');
}

/* ---------------- 양중 권한 주기 · 해제 (v51 · 2026-12-07) ----------------
   관리자만. 인원 이름을 누르면 그 자리에서 바로 켜지고 꺼진다(바로 저장).
   · 인원별 출퇴근 목록 줄의 🏗️ 버튼과 같은 일을, 한 화면에서 여러 명 연달아 한다
   · 잘못 눌렀으면 한 번 더 누르면 되돌아간다 (단가·팀·다른 권한은 건드리지 않음) */
function openLiftRoleSheet() {
  if (!isAdminView()) { toast('관리자만 양중 권한을 바꿀 수 있습니다.'); return; }
  var order = {};
  state.teams.forEach(function (t, i) { order[t.id] = i; });
  var list = activePeople().sort(function (a, b) {
    if (!!a.lifting !== !!b.lifting) { return a.lifting ? -1 : 1; }   /* 양중 권한자 먼저 */
    var ta = a.teamId ? (order[a.teamId] === undefined ? 90 : order[a.teamId]) : 99;
    var tb = b.teamId ? (order[b.teamId] === undefined ? 90 : order[b.teamId]) : 99;
    if (ta !== tb) { return ta - tb; }
    return String(a.name).localeCompare(String(b.name), 'ko');
  });
  var n = list.filter(function (p) { return p.lifting; }).length;
  var body = '<div class="hint" style="margin:0 0 8px">양중 역할을 줄 사람을 눌러 주세요. 누르면 <b>바로 저장</b>되고, 한 번 더 누르면 해제됩니다.<br>양중 권한이 있으면 로그인할 때 <b>[양중]</b> 을 골라 반입·지게차·자재·공도구 화면으로 들어가고, <b>단가는 나오지 않습니다.</b></div>' +
    (list.length ? list.map(function (p) {
      var on = !!p.lifting;
      return '<div class="p-row skip-row' + (on ? ' on' : '') + '" data-act="liftRoleToggle" data-id="' + p.id + '" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '">' +
        '<span class="skip-box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="p-main"><span class="p-name">' + esc(p.name) +
        (p.role === 'leader' ? ' <span class="tag tag-leader">반장</span>' : '') +
        (p.admin ? ' <span class="tag tag-admin">관리자</span>' : '') + ' ' +
        (on ? '<span class="tag tag-lift">양중</span>' : '') + '</span>' +
        '<span class="p-sub">' + esc(teamLabel(p.teamId)) + ' · ' + esc(p.job || '-') + '</span></span>' +
        '<span class="p-right">' + (on ? '<span class="badge b-ok">양중</span>' : '<span class="badge b-mute">권한 없음</span>') + '</span></div>';
    }).join('') : '<div class="empty">재직 인원이 없습니다.</div>') +
    '<div class="hint">양중 권한 <b>' + n + '명</b> · 재직 <b>' + list.length + '명</b></div>';
  openSheet('🏗️ 양중 권한 주기 · 해제', body,
    '<button class="btn btn-primary" data-act="closeSheet">완료</button>');
}

/* ---------------- 이전 날짜 공수 추가 (기술인 · 미래 불가) ---------------- */
function pastAttHTML(d) {
  d = d || todayKeyAdd(-1);
  return '<div class="hint" style="margin:0 0 8px">오늘 이전 날짜의 출퇴근 시각을 직접 넣어 공수를 추가합니다. <b>미래 날짜는 넣을 수 없습니다.</b><br>공수 = 점심(11:00~13:00) 제외 근무시간 기준 · 8시간 이하 시간×0.125 · 8시간 초과 1.0+(초과×0.25)</div>' +
    '<label class="field"><span>날짜</span><input type="date" id="patt_date" max="' + todayKey() + '" value="' + d + '"></label>' +
    '<div class="grid2">' +
    '<label class="field"><span>출근 시각</span><input type="time" id="patt_in" value="07:00"></label>' +
    '<label class="field"><span>퇴근 시각</span><input type="time" id="patt_out" value="17:00"></label>' +
    '</div>' +
    '<div class="att-prev" id="pattPrev"></div>';
}

function pattPreview() {
  var box = document.getElementById('pattPrev');
  if (!box) { return; }
  var p = me();
  var d = $('#patt_date') ? $('#patt_date').value : '';
  var iv = $('#patt_in') ? $('#patt_in').value : '';
  var ov = $('#patt_out') ? $('#patt_out').value : '';
  var parts = [];
  if (d && iv && ov) {
    parts.push('이 날 계산 공수 <b>' + fmtGs(calcGongsu(iv, ov)) + '공수</b>' +
      (iv !== '07:00' || ov !== '17:00' ? ' <span class="muted">(' + iv + ' ~ ' + ov + ')</span>' : ''));
  }
  if (p && d) {
    var a = (p.attendance || {})[d];
    if (a && a.in) {
      parts.push('이 날짜에 이미 기록이 있습니다 (' + a.in + (a.out ? ' ~ ' + a.out : '') + ') · 저장하면 덮어씁니다');
    }
    if (leaveOn(p, d)) { parts.push('이 날짜는 휴무 신청이 있어 공수가 0으로 계산됩니다'); }
  }
  if (d && d > todayKey()) { parts.push('미래 날짜는 저장할 수 없습니다'); }
  box.innerHTML = parts.join('<br>');
}

function openPastAtt() {
  openSheet('이전 날짜 공수 추가', pastAttHTML(todayKeyAdd(-1)),
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="pastAttSave">공수 저장</button>');
  setTimeout(pattPreview, 30);
}

function pastAttSave() {
  var p = me();
  if (!p) { return; }
  var d = $('#patt_date') ? $('#patt_date').value : '';
  var iv = $('#patt_in') ? $('#patt_in').value : '';
  var ov = $('#patt_out') ? $('#patt_out').value : '';
  if (!d) { toast('날짜를 선택해 주세요.'); return; }
  if (d > todayKey()) { toast('미래 날짜는 공수를 넣을 수 없습니다.<br>오늘까지만 입력할 수 있어요.'); return; }
  if (!iv) { toast('출근 시각을 입력해 주세요.'); return; }
  if (ov && ov <= iv) { toast('퇴근 시각이 출근 시각보다 빠릅니다.<br>시간을 다시 확인해 주세요.'); return; }
  var existed = !!(p.attendance[d] && p.attendance[d].in);
  p.attendance[d] = { in: iv, out: ov || '', inEdited: true, outEdited: !!ov, };
  saveAttendance(p, d, existed ? '이전 공수 수정' : '이전 공수 추가');
  var g = gongsuOf(p.attendance[d]);
  var lv = leaveOn(p, d);
  closeSheet();
  render();
  toast('<b>' + longDate(d) + '</b> ' + iv + ' ~ ' + (ov || '미등록') + ' · <b>' + fmtGs(g) + '공수</b> ' +
    (existed ? '저장했습니다(기존 기록 수정)' : '추가했습니다') +
    (lv ? '<br>이 날짜는 휴무 신청이 있어 공수는 0으로 계산됩니다' : ''));
}

/* ---------------- 조퇴 신청 (기술인 · 날짜 선택) ---------------- */
/* 신청 시트에서 고른 날짜 (기본 오늘) */
function earlyDateKey() {
  var el = document.getElementById('el_date');
  var v = el ? String(el.value || '') : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayKey();
}

function earlyLeaveHTML(p) {
  var k = todayKey();
  var a = (p.attendance || {})[k];
  var iv = (a && a.in) ? a.in : '07:00';
  return '<div class="hint" style="margin:0 0 8px">신청한 날짜에 실제로 일한 시간만 공수로 인정됩니다. <b>점심(11:00~13:00)은 제외</b>되고, 관리자·팀장이 승인하면 그대로 확정됩니다.</div>' +
    '<label class="field"><span>날짜 <span class="req">*</span></span><input type="date" id="el_date" value="' + k + '"></label>' +
    '<div class="grid2">' +
    '<label class="field"><span>시작 시간 <span class="req">*</span></span><input type="time" id="el_start" value="' + iv + '"></label>' +
    '<label class="field"><span>종료(조퇴) 시간 <span class="req">*</span></span><input type="time" id="el_end" value="11:00"></label>' +
    '</div>' +
    '<div class="att-prev" id="elPrev"></div>' +
    '<label class="field"><span>사유 <span class="req">*</span></span><input id="el_reason" placeholder="예) 병원 진료 · 개인 사유"></label>' +
    '<label class="field"><span>보고한 사람 <span class="req">*</span></span><input id="el_report" placeholder="예) 박서하 관리자 / 현장 반장"></label>' +
    '<div class="hint">' + (a && a.in
      ? '오늘 출근 기록 <b>' + esc(a.in) + '</b>을 시작 시간으로 넣었습니다. '
      : '오늘 출근 기록이 없어 <b>07:00</b>으로 시작합니다. ') +
    '오늘뿐 아니라 <b>다른 날짜</b>(과거·미래)도 신청할 수 있고, 신청하면 그 날짜 근태가 신청한 시간으로 바뀝니다.</div>';
}

function earlyLeavePreview() {
  var box = document.getElementById('elPrev');
  if (!box) { return; }
  var k = earlyDateKey();
  var iv = $('#el_start') ? $('#el_start').value : '';
  var ov = $('#el_end') ? $('#el_end').value : '';
  var p = me();
  var du = daysUntil(k);
  var parts = [];
  parts.push('<b>' + longDate(k) + '</b>' +
    (du === 0 ? ' · 오늘' : du === 1 ? ' · 내일' : du === -1 ? ' · 어제' : du > 1 ? ' · ' + du + '일 뒤' : du < -1 ? ' · ' + Math.abs(du) + '일 전' : ''));
  if (iv && ov && ov > iv) {
    parts.push('예상 근무 <b>' + earlyHoursLabel(iv, ov) + ' · ' + fmtGs(calcGongsu(iv, ov)) + '공수</b> <span class="muted">(' + iv + ' ~ ' + ov + ')</span>');
  } else if (iv && ov) {
    parts.push('종료(조퇴) 시간이 시작 시간보다 빨라요');
  } else {
    parts.push('<span class="muted">시작·종료 시간을 넣으면 공수를 계산합니다</span>');
  }
  var a = p ? (p.attendance || {})[k] : null;
  if (a && a.in && a.out) {
    parts.push('이 날짜 근태 기록 <b>' + esc(a.in) + ' ~ ' + esc(a.out) + '</b> — 신청하면 신청한 시간으로 덮어씁니다');
  }
  if (p && leaveOn(p, k)) { parts.push('<b>' + mdLabel(k) + '</b>은 휴무 신청이 있어 조퇴를 신청할 수 없습니다'); }
  if (p && earlyLeaveOn(p, k)) { parts.push('<b>' + mdLabel(k) + '</b>에 조퇴 신청이 이미 있습니다 · 취소 후 다시 신청해 주세요'); }
  box.innerHTML = parts.join('<br>');
}

function openEarlyLeave() {
  var p = me();
  if (!p) { return; }
  openSheet('🏃 조퇴 신청', earlyLeaveHTML(p),
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="earlyLeaveSave">조퇴 신청</button>');
  setTimeout(earlyLeavePreview, 30);
}

/* 조퇴 신청 저장 (날짜 · 시간 · 사유 · 보고한 사람) */
function earlyLeaveSubmit(p, k, iv, ov, reason, to) {
  if (leaveOn(p, k)) { toast('<b>' + mdLabel(k) + '</b>은 휴무 신청이 있어 조퇴를 신청할 수 없어요.'); return; }
  if (earlyLeaveOn(p, k)) { toast('<b>' + mdLabel(k) + '</b>에 조퇴 신청이 이미 있어요.<br>내역에서 <b>취소</b>한 뒤 다시 신청해 주세요.'); return; }
  var e = {
    id: uuid(), date: k, start: iv, end: ov, gongsu: calcGongsu(iv, ov),
    reason: reason, reportTo: to, status: 'pending', at: nowHM()
  };
  if (!p.earlyLeaves) { p.earlyLeaves = []; }
  p.earlyLeaves.push(e);
  applyEarlyLeaveAttendance(p, e);
  closeSheet();
  render();
  insertEarlyLeave(p, e, '조퇴 신청');
  toast('조퇴 신청 완료 · <b>' + mdLabel(k) + ' (' + wd(k) + ')</b> · ' + iv + ' ~ ' + ov + ' · <b>' + fmtGs(e.gongsu) + '공수</b>' +
    '<br>관리자·팀장에게 보고했고, 그 날짜 근태에 반영했습니다');
  setTimeout(function () { refresh(true); }, 700);
}

/* ---------------- 명단 일괄 등록 ---------------- */
function openBulk() {
  var body = '<div class="hint" style="margin:0 0 8px">엑셀에서 복사해 붙여넣으세요. 한 줄에 <b>이름 · 직종 · 생년월일 · 단가 · 조 · 전화번호(선택)</b> 순서입니다. (탭 · 쉼표 · 공백 모두 인식)</div>' +
    '<textarea id="bulkText" rows="8" placeholder="김민수\t배관공\t1992-03-11\t175000\t배관 1조\t010-1234-5678"></textarea>' +
    '<div class="btn-row"><button class="btn btn-line sm" data-act="bulkClear">지우기</button></div>' +
    '<div class="hint" id="bulkHint">없는 조 이름을 적으면 조가 자동으로 만들어집니다.</div>';
  openSheet('명단/엑셀 텍스트 일괄 등록', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="bulkApply">등록하기</button>');
}

function normTeam(s) { return String(s || '').replace(/\s+/g, ''); }

/* ---------------- 인원 직접 등록 (관리자) ---------------- */
function openPersonAdd() {
  if (!canManage()) { toast('관리자·팀장만 인원을 등록할 수 있습니다.'); return; }
  var jobOpts = ['관리자'].concat(JOB_LIST).map(function (j) {
    return '<option value="' + j + '"' + (j === '관리자' ? ' selected' : '') + '>' + j + '</option>';
  }).join('');
  var body =
    '<div class="hint" style="margin:0 0 8px">이름·생년월일·전화번호가 같으면 그대로 로그인됩니다. 생년월일은 <b>851029</b> 처럼 6자리 또는 <b>1985-10-29</b> 처럼 8자리로 적어 주세요.</div>' +
    '<label class="field"><span>이름 <b class="must">*</b></span><input id="pa_name" placeholder="예) 김근하" autocomplete="name"></label>' +
    '<label class="field"><span>생년월일 <b class="must">*</b></span><input id="pa_birth" inputmode="numeric" placeholder="예) 851029 또는 1985-10-29" autocomplete="bday"></label>' +
    '<label class="field"><span>전화번호 <b class="must">*</b></span><input id="pa_phone" type="tel" inputmode="numeric" placeholder="010-0000-0000" autocomplete="tel"></label>' +
    '<label class="field"><span>직종</span><select id="pa_job">' + jobOpts + '</select></label>' +
    '<label class="field"><span>입사일자</span><input id="pa_hire" type="date" value="' + todayKey() + '"></label>' +
    '<label class="field"><span>소속 팀/조</span><select id="pa_team">' + teamOptionsHTML(null) + '</select></label>' +
    (isAdminView()
      ? '<label class="chk" style="margin-top:12px"><input type="checkbox" id="pa_admin" checked> <b>관리자 권한 부여</b> (is_admin)</label>' +
        '<label class="chk" style="margin-top:8px"><input type="checkbox" id="pa_leader"> <b>팀장 권한 부여</b> (is_leader)</label>' +
        '<div class="banner">관리자 = 모든 기능 + 권한 부여 + 암호 변경. 팀장 = 현황·일보·일정·팀·조·공수표·인원 등록(관리자 전용 항목 제외, 관리자 암호 불필요).</div>'
      : '<label class="chk" style="margin-top:12px"><input type="checkbox" id="pa_leader" checked> <b>팀장 권한 부여</b> (is_leader)</label>' +
        '<div class="banner">팀장은 현황·일보·일정·팀·조·공수표·인원 등록을 쓸 수 있습니다. <b>관리자 전용 항목과 관리자 권한 부여는 보이지 않습니다.</b></div>');
  openSheet('인원 직접 등록', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="personAddSubmit">등록</button>');
}

function personAddSubmit() {
  if (!canManage()) { toast('관리자·팀장만 인원을 등록할 수 있습니다.'); return; }
  var name = ($('#pa_name') ? $('#pa_name').value : '').trim();
  var birthRaw = ($('#pa_birth') ? $('#pa_birth').value : '').trim();
  var phoneRaw = ($('#pa_phone') ? $('#pa_phone').value : '').trim();
  var job = $('#pa_job') ? $('#pa_job').value : '관리자';
  var tid = $('#pa_team') ? ($('#pa_team').value || null) : null;
  var isAdmin = isAdminView() && !!(($('#pa_admin') && $('#pa_admin').checked));
  var isLeader = !!(($('#pa_leader') && $('#pa_leader').checked));
  if (!name) { toast('이름을 입력해 주세요.'); return; }
  var birth = birthFromDigits(birthRaw);
  if (!birth) { toast('생년월일을 정확히 입력해 주세요.<br>예) 851029 또는 1985-10-29'); return; }
  var pd = phoneDigits(phoneRaw);
  if (pd.length < 9 || pd.length > 11) { toast('전화번호를 정확히 입력해 주세요.<br>예) 010-2126-5524'); return; }

  var exact = state.people.filter(function (p) {
    return p.name === name && p.birth === birth && phoneDigits(p.phone) === pd;
  })[0];
  if (exact) {
    if (exact.status === 'resigned') {
      toast('퇴사 처리된 인원입니다.<br>인원 상세에서 복직 처리한 뒤 이용해 주세요.');
      return;
    }
    var changed = [];
    if (isAdmin && !exact.admin) {
      exact.admin = true;
      patchWorker(exact.id, { is_admin: true }, '관리자 권한 부여');
      changed.push('관리자 권한 부여');
    }
    if (isLeader && !isAdmin && exact.role !== 'leader') {
      exact.role = 'leader';
      patchWorker(exact.id, { is_leader: true }, '팀장 권한 부여');
      changed.push('팀장 권한 부여');
    }
    if (tid && exact.teamId !== tid) {
      exact.teamId = tid;
      patchWorker(exact.id, { team_id: tid }, '조 배정');
      changed.push(teamLabel(tid) + ' 배정');
    }
    closeSheet();
    render();
    toast('이미 등록된 인원입니다 · <b>' + esc(exact.name) + '</b>' +
      (changed.length ? '<br>' + esc(changed.join(' · ')) + ' 처리했습니다(중복 등록 안 함)' : '<br>중복 등록하지 않았습니다.'));
    return;
  }

  var byPhone = state.people.filter(function (p) { return phoneDigits(p.phone) === pd; })[0];
  if (byPhone) {
    toast('이 전화번호로 이미 등록된 인원이 있습니다: <b>' + esc(byPhone.name) + '</b><br>이름·생년월일을 확인해 주세요(중복 등록 안 함).');
    return;
  }

  var np = {
    id: uuid(), name: name, job: job || '관리자', birth: birth, phone: phonePretty(phoneRaw),
    price: 0, teamId: tid, role: isLeader ? 'leader' : 'worker', admin: isAdmin, status: 'active', resign: null,
    hireDate: ($('#pa_hire') ? $('#pa_hire').value : '') || todayKey(),
    attendance: {}, leaves: [], certs: defaultCerts(),
    injury: { has: false, date: '', note: '' }, memo: '',
    privacyAgreedAt: '', privacyVersion: '', sensitiveAgreedAt: ''
  };
  state.people.push(np);
  insertWorker(np, '인원 직접 등록');
  closeSheet();
  render();
  toast('<b>' + esc(np.name) + '</b> 님을 등록했습니다' + (isAdmin ? ' · 관리자 권한' : (isLeader ? ' · 팀장 권한' : '')) +
    '<br>' + esc(teamLabel(np.teamId)) + ' · 로그인은 이름·생년월일·전화번호로 바로 됩니다');
}

function parseRoster(text) {
  var lines = String(text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length; });
  var out = [], bad = [];
  lines.forEach(function (line, i) {
    var parts;
    if (line.indexOf('\t') >= 0) { parts = line.split('\t'); }
    else if (line.indexOf(',') >= 0) { parts = line.split(','); }
    else { parts = line.split(/\s{2,}/); }
    parts = parts.map(function (s) { return s.trim(); });
    if (i === 0 && /^(이름|성명|name)$/i.test(parts[0])) { return; }
    if (parts.length < 2 || !parts[0]) { bad.push(i + 1); return; }
    out.push({
      name: parts[0],
      job: parts[1] || '배관공',
      birth: birthFromDigits(parts[2] || ''),
      price: num(parts[3] || ''),
      team: (parts[4] || '').trim(),
      phone: parts[5] ? phonePretty(parts[5]) : ''
    });
  });
  return { rows: out, bad: bad };
}

/* ---------------- 토요일 조사 ---------------- */
function defaultDeadlineLocal() {
  var fri = addDays(nextSaturday(), -1);
  return fri + 'T18:00';
}

function openNewPoll() {
  var sat = nextSaturday();
  var body = '<label class="field"><span>공지 제목</span><input id="pollTitle" value="이번 주 토요일(' + shortDate(sat) + ') 출근 여부"></label>' +
    '<label class="field"><span>응답 마감</span><input id="pollDeadline" type="datetime-local" value="' + defaultDeadlineLocal() + '"></label>' +
    '<label class="chk" style="margin-top:10px"><input type="checkbox" id="poll_push" checked> 올리면서 기술인 전체에게 <b>팝업·알람</b> 보내기</label>' +
    '<div class="banner">공지를 올리면 기술인 화면에 <b>예 / 아니오</b> 버튼이 바로 나타나고, 응답이 실시간으로 집계됩니다.</div>';
  openSheet('토요일 출근 여부 공지', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="createPoll">공지 올리기</button>');
}

function openPollDetail(id) {
  var poll = state.polls.filter(function (p) { return p.id === id; })[0];
  if (!poll) { return; }
  var groups = [['yes', '예 (출근 가능)'], ['no', '아니오 (어려움)'], ['none', '미응답']];
  var body = groups.map(function (g) {
    var list = activePeople().filter(function (p) {
      var v = poll.votes[p.id] || 'none';
      return v === g[0];
    });
    return '<div class="sect"><div class="sect-t">' + g[1] + ' · ' + list.length + '명</div>' +
      '<div class="chips">' + (list.map(function (p) {
        return '<span class="chip">' + esc(p.name) + '</span>';
      }).join('') || '<span class="muted">없음</span>') + '</div></div>';
  }).join('');
  openSheet('응답 현황', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

/* 토요일 투표 — 조별 현황 + 인원별 출근/미출근 직접 변경 (관리자·팀장) */
function openPollAdmin(id) {
  var poll = state.polls.filter(function (x) { return x.id === id; })[0];
  if (!poll) { return; }
  if (!canManage()) { toast('관리자·팀장만 바꿀 수 있습니다.'); return; }
  var groups = pollTeamGroups(poll);
  var c = pollCounts(poll);
  var body = '<div class="muted" style="margin:-4px 0 10px">' + esc(poll.title) +
    '<br>출근 <b>' + c.yes + '</b> · 미출근 <b>' + c.no + '</b> · 미응답 <b>' + c.none + '</b>' +
    '<br>전화·카톡으로 확인한 인원은 아래 <b>출근 / 미출근</b>을 눌러 바로 바꿔 주세요.' +
    (pollIsOpen(poll) ? '' : '<br>응답은 마감됐지만 관리자는 계속 바꿀 수 있습니다.') + '</div>';
  body += groups.length ? groups.map(function (g) {
    return '<div class="sect"><div class="sect-t">' + esc(g.name) +
      ' <span class="pt-c"><b class="pt-y">' + g.yes + '</b>출근</span>' +
      ' <span class="pt-c"><b class="pt-n2">' + g.no + '</b>미출근</span>' +
      ' <span class="pt-c"><b class="pt-x">' + g.none + '</b>미응답</span></div>' +
      g.list.map(function (x) {
        return '<div class="pv-row"><span class="av">' + esc(x.p.name.slice(0, 1)) + '</span>' +
          '<span class="pv-main"><span class="p-name">' + esc(x.p.name) + '</span>' +
          '<span class="p-sub">' + (x.vote === 'yes' ? '출근' : x.vote === 'no' ? '미출근' : '미응답') + '</span></span>' +
          '<span class="pv-btns">' +
          '<button class="pv-btn yes' + (x.vote === 'yes' ? ' on' : '') + '" data-act="pollSetVote" data-id="' + poll.id + '" data-wid="' + x.p.id + '" data-v="yes">출근</button>' +
          '<button class="pv-btn no' + (x.vote === 'no' ? ' on' : '') + '" data-act="pollSetVote" data-id="' + poll.id + '" data-wid="' + x.p.id + '" data-v="no">미출근</button>' +
          '</span></div>';
      }).join('') + '</div>';
  }).join('') : '<div class="empty">등록된 인원이 없습니다.</div>';
  openSheet('토요일 투표 · 조별 현황', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (isAdminView() ? '<button class="btn btn-line" data-act="pollPush" data-id="' + poll.id + '">📢 전체 알림</button>' : ''));
}

/* ---------------- 작업일보함 — 조 이름 누르면 그 조 작업일보 창 (v41) ---------------- */
function composeTeamReportText(rep, t) {
  if (!rep) { return ''; }
  var names = rep.memberNames || [];
  var leader = t ? leaderOf(t.id) : null;
  var lines = [];
  lines.push('■ ' + (t ? t.name : (rep.teamName || '')) + ' — ' + longDate(rep.date));
  if (leader) { lines.push('반장 : ' + leader.name); }
  lines.push('작성자 : ' + authorLabel(rep));
  lines.push('투입 : ' + names.length + '명 (' + (names.join(', ') || '-') + ')');
  lines.push('작업위치 : ' + (rep.location || '-'));
  lines.push('작업시간 : ' + (rep.timeFrom || '-') + ' ~ ' + (rep.timeTo || '-'));
  lines.push('작업내용 :');
  String(rep.content || '').split('\n').forEach(function (l) { lines.push('  ' + l); });
  lines.push('특이사항 : ' + (rep.note ? String(rep.note).replace(/\n/g, ' / ') : '없음'));
  lines.push('제출 : ' + (rep.submittedAt || '-'));
  return lines.join('\n');
}

function openTeamReportSheet(tid, date) {
  var t = teamById(tid);
  if (!t) { toast('조를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
  var d = date || state.ui.reportDate || todayKey();
  var rep = findReport(tid, d);
  var mem = teamMembers(tid);
  var leader = leaderOf(tid);
  var names = rep ? (rep.memberNames || []) : [];
  var body = '<div class="rts-h">' +
    '<div class="rts-h1">' + esc(t.name) + '</div>' +
    '<div class="rts-h2">' + longDate(d) + ' · 반장 ' + (leader ? esc(leader.name) : '미지정') + ' · 조원 ' + mem.length + '명</div>' +
    '</div>';
  if (rep) {
    body += '<div class="sect">' +
      '<div class="kv"><span>작성자</span><b>' + esc(authorLabel(rep)) + '</b></div>' +
      '<div class="kv"><span>제출 시각</span><b>' + esc(rep.submittedAt || '-') + '</b></div>' +
      (rep.updatedAt ? '<div class="kv"><span>마지막 수정</span><b>' + esc(rep.updatedAt) + (rep.updatedBy ? ' · ' + esc(rep.updatedBy) : '') + '</b></div>' : '') +
      '<div class="kv"><span>작업위치</span><b>' + esc(rep.location || '-') + '</b></div>' +
      '<div class="kv"><span>작업시간</span><b>' + esc(rep.timeFrom || '-') + ' ~ ' + esc(rep.timeTo || '-') + '</b></div>' +
      '<div class="kv"><span>투입 인원</span><b>' + names.length + '명</b></div>' +
      '</div>' +
      '<div class="sect"><div class="sect-t">작업내용</div>' +
      '<div class="rep-content" style="margin-top:6px">' + esc(rep.content || '') + '</div></div>' +
      '<div class="sect"><div class="sect-t">특이사항</div>' +
      '<div class="rep-note">' + (rep.note ? esc(rep.note).replace(/\n/g, '<br>') : '<span class="muted">없음</span>') + '</div></div>' +
      '<div class="sect"><div class="sect-t">투입 명단</div>' +
      '<div class="chips">' + (names.map(function (n) { return '<span class="chip">' + esc(n) + '</span>'; }).join('') || '<span class="muted">없음</span>') + '</div>' +
      '<button class="btn btn-line sm block" style="margin-top:10px" data-act="repCopy" data-id="' + rep.id + '">📋 이 일보 복사</button>' +
      '</div>';
  } else {
    var ex = reportExcludedPeople(tid, d);
    body += '<div class="rts-none"><b>' + longDate(d) + ' 제출된 작업일보가 없습니다.</b>' +
      '<span>기술인이 일보를 제출하면 이 창에서 바로 볼 수 있어요.</span>' +
      (ex.length ? '<span class="rts-ex">' + ex.map(function (x) { return esc(x.name) + '(' + (x.kind === 'edu' ? '교육' : '휴무') + ')'; }).join(' · ') + ' 는 이 날 작업 인원에서 빠집니다.</span>' : '') +
      '</div>';
  }
  /* 최근 작성 내역 (다른 날짜) */
  var recent = state.reports.filter(function (x) { return x.teamId === tid && x.date !== d; })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
  body += '<div class="sect"><div class="sect-t">최근 작성 내역</div>' +
    (recent.length
      ? '<div class="rts-recent">' + recent.map(function (r) {
        return '<button class="rts-row" data-act="reportDetail" data-id="' + r.id + '">' +
          '<span class="rts-date">' + shortDate(r.date) + ' <em>(' + wd(r.date) + ')</em></span>' +
          '<span class="rts-loc">' + esc(r.location || '-') + '</span>' +
          '<span class="rts-go">›</span></button>';
      }).join('') + '</div>'
      : '<div class="muted" style="font-size:12px">아직 작성된 작업일보가 없습니다.</div>') +
    '</div>';
  openSheet('📝 ' + t.name + ' 작업일보', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (rep && canManage() ? '<button class="btn btn-primary" data-act="repEditOpen" data-id="' + rep.id + '">✎ 일보 수정</button>' : ''));
}

/* ---------------- 작업일보 상세 ---------------- */
function openReportDetail(id) {
  var r = state.reports.filter(function (x) { return x.id === id; })[0];
  if (!r) { return; }
  var t = teamById(r.teamId);
  var names = r.memberNames || [];
  var body = '<div class="sect">' +
    '<div class="kv"><span>조</span><b>' + esc(t ? t.name : (r.teamName || '-')) + '</b></div>' +
    '<div class="kv"><span>작성자</span><b>' + esc(authorLabel(r)) + '</b></div>' +
    '<div class="kv"><span>날짜</span><b>' + longDate(r.date) + '</b></div>' +
    '<div class="kv"><span>제출 시각</span><b>' + esc(r.submittedAt) + '</b></div>' +
    (r.updatedAt ? '<div class="kv"><span>마지막 수정</span><b>' + esc(r.updatedAt) + (r.updatedBy ? ' · ' + esc(r.updatedBy) : '') + '</b></div>' : '') +
    '<div class="kv"><span>작업위치</span><b>' + esc(r.location) + '</b></div>' +
    '<div class="kv"><span>작업시간</span><b>' + esc(r.timeFrom) + ' ~ ' + esc(r.timeTo) + '</b></div>' +
    '<div class="kv"><span>투입 인원</span><b>' + names.length + '명</b></div>' +
    '</div>' +
    '<div class="sect"><div class="sect-t">작업내용</div>' +
    '<div class="rep-content" style="margin-top:6px">' + esc(r.content) + '</div></div>' +
    '<div class="sect"><div class="sect-t">특이사항</div>' +
    '<div class="rep-note">' + (r.note ? esc(r.note).replace(/\n/g, '<br>') : '<span class="muted">없음</span>') + '</div></div>' +
    '<div class="sect"><div class="sect-t">투입 명단</div>' +
    '<div class="chips">' + (names.map(function (n) { return '<span class="chip">' + esc(n) + '</span>'; }).join('') || '<span class="muted">없음</span>') + '</div>' +
    '</div>';
  openSheet('작업일보 상세', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (canManage() ? '<button class="btn btn-primary" data-act="repEditOpen" data-id="' + r.id + '">✎ 일보 수정</button>' : ''));
}

/* 관리자·팀장 작업일보 수정 시트 (v40) — 작성자 이름 · 제출 시각은 그대로 */
function openReportEdit(id) {
  if (!canManage()) { toast('관리자·팀장만 수정할 수 있습니다.'); return; }
  var r = state.reports.filter(function (x) { return x.id === id; })[0];
  if (!r) { toast('작업일보를 찾지 못했어요.'); return; }
  window.__repEditId = r.id;
  var t = teamById(r.teamId);
  var ex = reportExcludedPeople(r.teamId, r.date).filter(function (x) {
    return (r.memberNames || []).indexOf(x.name) >= 0;
  });
  var body = '<div class="muted" style="margin:-4px 0 10px">' +
    esc(t ? t.name : (r.teamName || '')) + ' · ' + longDate(r.date) + ' · 작성자 ' + esc(authorLabel(r)) + '</div>' +
    '<div class="grid2">' +
    '<label class="field"><span>작업위치</span><input id="rp_loc" value="' + esc(r.location) + '"></label>' +
    '<label class="field"><span>작업시간</span><div class="time-row">' +
    '<input id="rp_from" value="' + esc(r.timeFrom) + '" inputmode="numeric">' +
    '<span>~</span>' +
    '<input id="rp_to" value="' + esc(r.timeTo) + '" inputmode="numeric"></div></label>' +
    '</div>' +
    '<label class="field"><span>작업내용</span>' +
    '<textarea class="mono rep-input" rows="8" id="rp_content">' + esc(r.content) + '</textarea></label>' +
    '<label class="field"><span>특이사항</span>' +
    '<textarea rows="2" id="rp_note">' + esc(r.note || '') + '</textarea></label>' +
    (ex.length
      ? '<div class="auto-ex">🙅 저장하면 <b>' + esc(ex.map(function (x) { return x.name; }).join(' · ')) + '</b> 님은 휴무 · 교육중이라 <b>작업 인원에서 빠집니다</b>.</div>'
      : '') +
    '<div class="hint">작성자 이름 · 제출 시각은 그대로 두고 내용만 고칩니다 · 수정한 사람(' + esc(me() ? me().name : '') + ')이 기록에 남습니다.</div>';
  openSheet('작업일보 수정', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="repEditSave">저장</button>');
}

/* ---------------- 📚 자료실 (v40) ---------------- */
var resUploading = false;   /* 지금 Storage 업로드 · DB 등록이 진행 중인가 */
var resActive = null;       /* 지금 올리는 중인 대기열 항목 */
var resQueue = [];          /* 업로드 대기열 (v48 · 2026-12-04) — 먼저 넣은 것이 먼저 올라간다 */
var resBatchSeq = 0;
var RES_MAX_BYTES = 50 * 1024 * 1024;   /* 파일 1개 50MB 제한 */
var resPdfOpen = false;

/* 대기열이 바뀌면 자료실 화면의 진행 표시(올리는 중 · 대기 N건)를 다시 그린다 */
function resQueueSafeRender() {
  try { if (state && state.ready && me()) { render(); } } catch (e) { /* 화면 갱신 실패가 업로드를 막지는 않는다 */ }
}
/* 여러 파일 + 직접 적은 제목 → '제목 - 파일명' (80자 안) */
function resJoinTitle(base, nm) {
  var suffix = nm ? ' - ' + nm : '';
  var room = 80 - suffix.length;
  if (room < 1) { return (base || nm || '').slice(0, 80); }
  return base.slice(0, room) + suffix;
}
/* 한 건을 state 목록에 넣는다 — 한 번에 여러 개를 올렸으면 고른 순서대로 남도록 앞 항목 뒤에 붙인다 */
function resInsertState(r, it) {
  var at = -1;
  if (it && it.afterId) {
    for (var i = 0; i < state.resources.length; i++) {
      if (state.resources[i].id === it.afterId) { at = i; break; }
    }
  }
  if (at >= 0) { state.resources.splice(at + 1, 0, r); }
  else { state.resources.unshift(r); }
  /* 같은 묶음의 다음 항목이 이 자료 바로 뒤에 오도록 */
  if (it && it.batch) {
    for (var j = 0; j < resQueue.length; j++) {
      if (resQueue[j].batch === it.batch && !resQueue[j].afterId) { resQueue[j].afterId = r.id; break; }
    }
  }
}
/* 대기열 한 건 처리 — Storage 업로드 → site_resources 등록 → 목록 반영. 실패해도 다음 항목은 계속 간다 */
async function resQueueUploadOne(it) {
  var p = me();
  var r = {
    id: uuid(), title: it.title, category: it.category || 'info', description: it.description || '',
    fileName: '', fileType: '', fileSize: 0, by: p ? p.name : '', addedAt: todayKey()
  };
  try {
    if (it.file) {
      var f = it.file;
      var path = resObjectPath(r.category, f);
      var up = await withTimeout(
        storageUpload(path, f, f.type || 'application/octet-stream', RESOURCE_BUCKET), 90000,
        '업로드가 90초 안에 끝나지 않았어요. 전화·와이파이 상태를 확인하고 다시 시도해 주세요.');
      if (!up || !up.ok) {
        var why = up ? String(up.error || ('HTTP ' + up.status)) : '알 수 없는 오류';
        toast('자료 업로드에 실패했어요 · <b>' + esc(it.title) + '</b><br><b>' + esc(why) + '</b>' +
          (resQueue.length ? '<br>대기 ' + resQueue.length + '건은 계속 올라갑니다' : ''));
        return;
      }
      r.path = path;
      r.url = storagePublicUrl(path, RESOURCE_BUCKET);
      r.fileName = f.name;
      r.fileType = f.type || '';
      r.fileSize = f.size;
    }
    resInsertState(r, it);
    insertResourceDb(r);
    state.ui.resCat = r.category;
    var wait = resQueue.length;
    toast('자료 등록 완료 · <b>' + esc(r.title) + '</b><br>' + resCat(r.category).label + '에 올렸어요' +
      (wait ? ' · 대기 ' + wait + '건 이어서 올라갑니다' : ''));
  } catch (e) {
    toast('자료 업로드에 실패했어요 · <b>' + esc(it.title) + '</b><br>' + esc((e && e.message) || '알 수 없는 오류') +
      (resQueue.length ? '<br>대기 ' + resQueue.length + '건은 계속 올라갑니다' : ''));
  }
}
/* 순차 처리 워커 — 지금 올리는 파일이 없으면 대기열의 첫 항목을 꺼내 올리고, 끝나면 다음 항목을 이어서 올린다 */
function resQueuePump() {
  if (resUploading) { return; }
  var it = resQueue.shift();
  if (!it) { resActive = null; resQueueSafeRender(); return; }
  resUploading = true;
  resActive = it;
  var wait = resQueue.length;
  if (it.file) {
    toast('자료 업로드 중… (' + (it.file.size / 1024 / 1024).toFixed(1) + 'MB)<br><b>' + esc(it.file.name) + '</b>' +
      (wait ? '<br>대기 ' + wait + '건 · 끝나면 자동으로 이어서 올라가요' : ''));
  } else {
    toast('자료를 등록하는 중…<br><b>' + esc(it.title) + '</b>' + (wait ? '<br>대기 ' + wait + '건' : ''));
  }
  resQueueSafeRender();
  resQueueUploadOne(it).then(function () {
    resUploading = false;
    resActive = null;
    resQueueSafeRender();
    setTimeout(resQueuePump, 0);   /* 다음 대기 항목 이어서 */
  });
}

function resObjectPath(cat, file) {
  var m = /\.([a-zA-Z0-9]{1,8})$/.exec(file.name || '');
  var ext = m ? '.' + m[1].toLowerCase() : '';
  var t = Date.now();
  var rnd = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6) || 'x';
  return cat + '/' + todayKey().replace(/-/g, '') + '_' + t + '_' + rnd + ext;
}
/* 파일명에서 확장자를 뗀 제목 (v47 · 2026-12-04) — 최대 80자, 비면 원래 파일명 */
function resTitleFromFile(f) {
  var nm = (f && f.name) || '';
  return (nm.replace(/\.[^/.]+$/, '') || nm).slice(0, 80);
}
function resFilePicked(input) {
  var files = [];
  if (input && input.files) {
    for (var i = 0; i < input.files.length; i++) { files.push(input.files[i]); }
  }
  var box = document.getElementById('rs_file_name');
  var titleEl = document.getElementById('rs_title');
  if (!files.length) {
    if (box) { box.innerHTML = '파일 없이 제목 · 설명만 올려도 됩니다.'; }
    return;
  }
  if (files.length === 1) {
    var f = files[0];
    if (box) { box.innerHTML = '선택한 파일 · <b>' + esc(f.name) + '</b> (' + resSizeText(f.size) + ')'; }
    /* 제목이 비어 있으면 파일명으로 자동 입력 (직접 적어 둔 제목은 건드리지 않음) */
    if (titleEl && !titleEl.value.trim()) { titleEl.value = resTitleFromFile(f); }
    return;
  }
  /* 여러 개 — 한 번에 대기열에 담아 차례로 올린다 (v48) */
  var total = 0;
  files.forEach(function (x) { total += x.size; });
  if (box) {
    box.innerHTML = '선택한 파일 <b>' + files.length + '개</b> · ' + esc(files[0].name) + ' 외 (' + (files.length - 1) + ')건 (총 ' +
      resSizeText(total) + ')<br>제목을 비우면 <b>파일명이 각각 제목</b>이 되고, 적어 두면 <b>제목 - 파일명</b>으로 들어가요';
  }
}
/* ---------------- 📚 자료실 분류 이름 변경 · 추가 (v41 · 2026-12-02) ----------------
   · 분류 칩을 0.48초 꾹 누르면 이름 · 아이콘 변경 모달
   · 칩 줄 끝 `＋` 로 새 분류 추가 · 자료가 있으면 옮길 분류를 골라 삭제
   · 저장은 Supabase resource_categories → 모든 기기(기술인 화면 포함)에 같이 반영 */
var RES_ICONS = ['📐', '📄', '📌', '📁', '🗂', '📋', '🛠', '🔧', '📊', '📷', '⚠️', '🖼'];
var resCatEditKey = '';
var resTitleEditId = '';

/* ---------------- 📚 자료 이름(제목) 변경 (v44 · 2026-12-03) ----------------
   · 자료 카드를 0.48초 꾹 누르면 이름 변경 모달 (관리자 · 팀장만)
   · 제목만 바뀌고 파일 · 분류 · 설명은 그대로 (site_resources.title PATCH) */
function openResTitleEdit(id) {
  if (!canManageResources()) { toast('관리자·팀장만 자료 이름을 바꿀 수 있습니다.'); return; }
  var r = state.resources.filter(function (x) { return x.id === id; })[0];
  if (!r) { toast('그 자료를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
  resTitleEditId = id;
  var body = '<div class="muted" style="margin:-4px 0 10px">자료 이름(제목)만 바뀌고 <b>파일 · 분류 · 설명</b>은 그대로 남습니다.</div>' +
    '<label class="field"><span>자료 이름</span><input id="rt_title" maxlength="80" value="' + esc(r.title) + '" placeholder="예) P5 4F 배관 도면 (Rev.3)"></label>' +
    (r.fileName ? '<div class="hint">파일 <b>' + esc(r.fileName) + '</b> 은(는) 그대로입니다.</div>' : '') +
    '<div class="hint">저장하면 기술인 <b>자료</b> 탭에도 바로 반영됩니다.</div>';
  openSheet('📚 자료 이름 변경', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="resTitleSave" data-id="' + esc(r.id) + '">저장</button>');
  var el = document.getElementById('rt_title');
  if (el) { try { el.focus(); el.select(); } catch (e) { /* noop */ } }
}

function openResCatEdit(key) {
  if (!canManageResources()) { toast('관리자·팀장만 분류를 바꿀 수 있습니다.'); return; }
  var isNew = !key;
  var c = isNew ? { key: '', label: '', ic: '📁' } : resCat(key);
  if (!isNew && !resCatList().filter(function (x) { return x.key === key; }).length) {
    toast('그 분류를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return;
  }
  resCatEditKey = key || '';
  state.ui.resCatIcon = c.ic || '📁';
  var body = '<div class="muted" style="margin:-4px 0 10px">' +
    (isNew ? '새 분류를 만듭니다. 분류 칩과 <b>＋ 자료 올리기</b>의 분류 선택에 바로 나타납니다.'
      : '분류 이름과 아이콘을 바꿉니다. 이미 올린 자료는 그대로 이 분류에 남습니다.') + '</div>' +
    '<label class="field"><span>분류 이름</span><input id="rc_label" maxlength="10" value="' + esc(c.label) + '" placeholder="예) 안전자료"></label>' +
    '<div class="sect"><div class="field-lb">아이콘</div><div class="rc-icons">' +
    RES_ICONS.map(function (ic) {
      return '<button type="button" class="rc-ic' + (ic === (c.ic || '📁') ? ' on' : '') + '" data-act="resCatIcon" data-ic="' + ic + '" aria-label="아이콘 ' + ic + '">' + ic + '</button>';
    }).join('') + '</div></div>' +
    (isNew ? '' : '<div class="hint">분류 이름만 바뀌고 자료 연결은 그대로 유지됩니다.</div>') +
    (isNew || resCatList().length <= 1 ? '' : '<button class="btn btn-line sm block" style="margin-top:12px;color:#B42318;border-color:#FDA29B" data-act="resCatDel">이 분류 삭제</button>');
  openSheet(isNew ? '📚 분류 추가' : '📚 분류 이름 변경', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="resCatSave">저장</button>');
  var el = document.getElementById('rc_label');
  if (el) { try { el.focus(); } catch (e) { /* noop */ } }
}

function openResourceNew() {
  if (!canManageResources()) { toast('관리자·팀장만 자료를 올릴 수 있습니다.'); return; }
  var cur = (state.ui.resCat && state.ui.resCat !== 'all') ? state.ui.resCat : (resCatList()[0] || {}).key || 'drawing';
  var body = '<div class="muted" style="margin:-4px 0 10px">도면 · 기타정보 · 안내를 올리면 기술인 <b>자료</b> 탭에 바로 보입니다.</div>' +
    '<label class="field"><span>제목</span><input id="rs_title" maxlength="80" placeholder="예) P5 4F 배관 도면 (Rev.3)"></label>' +
    '<label class="field"><span>분류</span><select id="rs_cat">' +
    resCatList().map(function (c) {
      return '<option value="' + esc(c.key) + '"' + (c.key === cur ? ' selected' : '') + '>' + esc(c.ic) + ' ' + esc(c.label) + '</option>';
    }).join('') + '</select></label>' +
    '<label class="field"><span>설명 · 메모</span><textarea id="rs_desc" rows="3" placeholder="예) A-B 49-50 구간 · 3층 전체 배관"></textarea></label>' +
    '<label class="upload-box res-pick"><input type="file" id="rs_file" class="res-in" multiple accept="application/pdf,image/*,.pdf,.png,.jpg,.jpeg,.heic,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.dwg" hidden>' +
    '<span class="ub-ic">＋</span><span class="ub-tx">파일 선택 · PDF · 이미지 · 문서 (50MB) · 여러 개 가능</span></label>' +
    '<div class="hint" id="rs_file_name">파일 없이 제목 · 설명만 올려도 됩니다.</div>';
  openSheet('📚 자료 올리기', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="resSave">저장</button>');
}
function openResource(id, keepPdf) {
  var r = state.resources.filter(function (x) { return x.id === id; })[0];
  if (!r) { toast('자료를 찾지 못했어요.'); return; }
  if (!keepPdf) { resPdfOpen = false; }
  window.__resZoom = 1;
  var c = resCat(r.category);
  var kind = resFileKind(r);
  var body = '<div class="res-dhead">' +
    '<span class="res-cat c-' + c.key + '">' + c.ic + ' ' + c.label + '</span>' +
    '<div class="res-dtitle">' + esc(r.title) + '</div>' +
    '<div class="res-dmeta">' +
    (r.fileName ? esc(r.fileName) + (r.fileSize ? ' · ' + resSizeText(r.fileSize) : '') + ' · ' : '') +
    esc(shortDate(r.addedAt)) + ' 등록' + (r.by ? ' · ' + esc(r.by) : '') + '</div></div>' +
    (r.description ? '<div class="res-desc">' + esc(r.description) + '</div>' : '');
  if (!r.url) {
    body += '<div class="empty" style="padding:16px 4px">첨부파일 없이 올린 자료입니다.</div>';
  } else if (kind === 'img') {
    body += '<div class="res-zoombtns">' +
      '<button class="rz-btn" data-act="resZoom" data-d="-" aria-label="축소">−</button>' +
      '<span class="rz-lab" id="resZoomLab">100%</span>' +
      '<button class="rz-btn" data-act="resZoom" data-d="+" aria-label="확대">＋</button>' +
      '<button class="rz-btn wide" data-act="resZoom" data-d="0">원래대로</button></div>' +
      '<div class="res-view" id="resView"><img id="resImg" src="' + esc(r.url) + '" alt="' + esc(r.title) + '"></div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<a class="btn btn-ghost sm" href="' + esc(r.url) + '" target="_blank" rel="noopener">새 창으로 크게</a>' +
      '<a class="btn btn-primary sm" href="' + esc(r.url) + '" download="' + esc(r.fileName || 'resource') + '">다운로드</a></div>' +
      '<div class="hint"><b>＋ / −</b>로 확대 · 축소하고, 그림을 끌어서(스크롤) 나머지 부분을 볼 수 있어요.</div>';
  } else if (kind === 'pdf') {
    body += '<div class="btn-row">' +
      '<a class="btn btn-ghost sm" href="' + esc(r.url) + '" target="_blank" rel="noopener">다운로드</a>' +
      '<a class="btn btn-primary sm" href="' + esc(r.url) + '" target="_blank" rel="noopener">PDF 열기</a></div>' +
      '<button class="btn btn-line sm block" style="margin-top:8px" data-act="resPdfToggle" data-id="' + r.id + '">' +
      (resPdfOpen ? '미리보기 접기' : '여기서 미리보기') + '</button>' +
      (resPdfOpen ? '<div class="pdf-view"><iframe class="pdf-frame" src="' + esc(r.url) + '" title="' + esc(r.title) + '"></iframe></div>' : '') +
      '<div class="hint"><b>PDF 열기</b>를 누르면 휴대폰 PDF 앱에서 크게 볼 수 있어요.</div>';
  } else {
    body += '<div class="btn-row"><a class="btn btn-primary sm block" href="' + esc(r.url) + '" target="_blank" rel="noopener">파일 열기 / 내려받기</a></div>' +
      '<div class="hint">휴대폰에서 바로 안 열리면 다운로드 폴더에서 열어 주세요.</div>';
  }
  openSheet('자료', body,
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>' +
    (canManageResources() ? '<button class="btn btn-danger" data-act="resDel" data-id="' + r.id + '">삭제</button>' : ''));
}

/* ---------------- PDF 업로드 (Storage) ----------------
   · Storage object key 는 ASCII 만 (한글 파일명은 Supabase Storage 가 400 InvalidKey 로 거절)
     → 경로는 날짜+타임스탬프+난수.pdf, 원본 한글 이름은 DB documents.file_name/title 에 저장
   · 업로드가 끝나지 않아도 안내가 뜨게 시간 제한 + try/catch/finally 로 상태 복구 */
var pdfUploading = false;

function pdfObjectPath(cat, file) {
  var ext = /\.pdf$/i.test(file.name) ? '.pdf' : '.pdf';
  var t = Date.now();
  var rnd = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6) || 'x';
  return cat + '/' + todayKey().replace(/-/g, '') + '_' + t + '_' + rnd + ext;
}

function withTimeout(promise, ms, msg) {
  var timer = null;
  var guard = new Promise(function (resolve, reject) {
    timer = setTimeout(function () { reject(new Error(msg || ('시간 초과 (' + Math.round(ms / 1000) + '초)'))); }, ms);
  });
  return Promise.race([promise, guard]).then(function (r) {
    if (timer) { clearTimeout(timer); }
    return r;
  }, function (e) {
    if (timer) { clearTimeout(timer); }
    throw e;
  });
}

async function handlePdfUpload(input) {
  if (!isAdminView()) { toast('관리자만 현장자료를 올릴 수 있습니다.'); return; }
  if (pdfUploading) { toast('다른 PDF를 올리는 중입니다.<br>잠시만 기다려 주세요.'); return; }
  var cat = input.getAttribute('data-cat') || 'risk';
  var file = input.files && input.files[0];
  if (!file) { return; }
  var label = cat === 'risk' ? '위험성평가' : '시방서';
  var okType = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  if (!okType) { toast('PDF 파일만 올릴 수 있어요.'); return; }
  if (file.size > 50 * 1024 * 1024) {
    toast('50MB 이하 PDF만 올릴 수 있어요.<br>(' + (file.size / 1024 / 1024).toFixed(1) + 'MB)');
    return;
  }
  pdfUploading = true;
  var mb = (file.size / 1024 / 1024).toFixed(1);
  toast('PDF 업로드 중… (' + mb + 'MB)<br><b>' + esc(file.name) + '</b>');
  try {
    var path = pdfObjectPath(cat, file);
    var up = await withTimeout(storageUpload(path, file, 'application/pdf'), 90000,
      '업로드가 90초 안에 끝나지 않았어요. 전화·와이파이 상태를 확인하고 다시 시도해 주세요.');
    if (!up || !up.ok) {
      var why = up ? String(up.error || ('HTTP ' + up.status)) : '알 수 없는 오류';
      var tip = /InvalidKey|Invalid key/i.test(why)
        ? '<br>파일 이름을 영문으로 바꿔 다시 시도해 주세요.'
        : (/exceeded|too large|413/i.test(why) ? '<br>50MB 이하 PDF만 올릴 수 있어요.' : '<br>잠시 후 다시 시도해 주세요.');
      toast('PDF 업로드에 실패했어요.<br><b>' + esc(why) + '</b>' + tip);
      return;
    }
    var doc = {
      id: uuid(), type: cat, name: file.name, title: String(file.name).replace(/\.pdf$/i, ''),
      url: storagePublicUrl(path), path: path, by: (me() ? me().name : ''), addedAt: todayKey()
    };
    if (!state.docs[cat]) { state.docs[cat] = []; }
    state.docs[cat].unshift(doc);
    render();
    insertDocument(doc);
    toast('PDF 업로드 완료 · <b>' + esc(file.name) + '</b><br>' + label + ' 자료가 바로 열립니다');
  } catch (e) {
    toast('PDF 업로드에 실패했어요.<br>' + esc((e && e.message) || '알 수 없는 오류') +
      '<br>전화·와이파이 상태를 확인하고 다시 시도해 주세요.');
  } finally {
    pdfUploading = false;
    try { input.value = ''; } catch (e2) { /* noop */ }
  }
}

/* ---------------- 기술인 오늘 근태 빠른 기록 (조출 · 조퇴) ---------------- */
function setTodayAtt(inHM, outHM, label) {
  var p = me();
  if (!p) { return; }
  var err = applyAttTime(p, inHM, outHM);
  if (err) { toast(err + '<br>다시 확인해 주세요.'); return; }
  saveAttendance(p, todayKey(), label || '근태 저장');
  render();
  var a = todayAtt(p);
  toast('<b>' + label + '</b> 저장했어요 · ' + inHM + ' ~ ' + outHM + ' · <b>' + fmtGs(gongsuOf(a)) + '공수</b>');
}

/* 인원 상세 : 선택 날짜·시각으로 예상 공수 미리보기 */
function pfAttPreview() {
  var box = document.getElementById('pf_prev');
  if (!box) { return; }
  var p = personById(state.ui.personOpen || '');
  var d = ($('#pf_adate') ? $('#pf_adate').value : '') || todayKey();
  var iv = $('#pf_tin') ? $('#pf_tin').value : '';
  var ov = $('#pf_tout') ? $('#pf_tout').value : '';
  var parts = [];
  var tpv = $('#pf_type') ? $('#pf_type').value : '';
  if (tpv === 'support' || tpv === 'shop') {
    parts.push(workTypeBadge(tpv) + ' <b>' + workTypeLabel(tpv) + '</b> 근무로 저장됩니다 <span class="muted">(기본 1공수 · 시간은 여기서 고칠 수 있음)</span>');
  } else if (tpv === 'edu') {
    parts.push(workTypeBadge('edu') + ' <b>교육중</b> — 현장 출근·공수 기록을 지우고 <b>0공수</b>로 저장합니다 <span class="muted">(총원·출력·미출근에서 빠짐)</span>');
  }
  if (iv) {
    parts.push('예상 공수 <b>' + fmtGs(ov ? calcGongsu(iv, ov) : 1) + '공수</b>' +
      (iv !== '07:00' || ov !== '17:00' ? ' <span class="muted">(' + iv + ' ~ ' + (ov || '미퇴근') + ')</span>' : ''));
  } else if (tpv !== 'edu') {
    parts.push('<span class="muted">출근 시각을 넣으면 공수가 계산됩니다</span>');
  }
  if (p) {
    var a = (p.attendance || {})[d];
    if (a && (a.in || a.out)) { parts.push('기존 기록 ' + (a.in || '-') + ' ~ ' + (a.out || '-') + ' · 저장하면 덮어씁니다'); }
    if (leaveOn(p, d)) { parts.push('이 날짜는 휴무 신청이 있어 공수 0으로 표시됩니다'); }
  }
  if (d > todayKey()) { parts.push('미래 날짜는 저장할 수 없습니다'); }
  box.innerHTML = parts.join('<br>');
}

/* 근태 저장 토스트 (인원 상세 · 선택 날짜) */
function attSavedToast(gs, d, hasLeave) {
  toast(longDate(d) + ' 근태 저장 완료 · <b>' + gs + '공수</b>' +
    (hasLeave ? '<br>휴무 신청이 있어 공수는 0으로 표시됩니다' : '<br>전체 현황 · 한달 공수표에 <b>(수정됨)</b>으로 반영됩니다'));
}

/* 공수 일괄 적용 — 시간 선택창 적용
   kind:'att' → 출근·퇴근 시간 저장 / kind:'leave' → 휴무(0공수) 등록 */
var bulkPending = null;

function bulkApplyNow() {
  var b = bulkPending;
  if (!b) { return; }
  var ids = b.ids || [];
  var date = b.date;
  if (!ids.length) { toast('적용할 인원이 없습니다.'); return; }
  /* 교육중 일괄 — 출퇴근 없이 유형만 남긴다 (0공수 · 총원·출력 제외 · v33) */
  if (b.kind === 'edu') {
    var rowsE = [], skipped = 0;
    ids.forEach(function (id) {
      var p = personById(id);
      if (!p) { return; }
      if (leaveOn(p, date)) { skipped++; return; }
      p.attendance = p.attendance || {};
      p.attendance[date] = { in: '', out: '', inEdited: false, outEdited: false, type: 'edu' };
      rowsE.push({
        worker_id: id, work_date: date, check_in: null, check_out: null,
        in_edited: false, out_edited: false, gongsu: 0, work_type: 'edu'
      });
    });
    bulkSel = {};
    bulkPending = null;
    closeSheet();
    render();
    saveAttendanceBulk(rowsE, '교육중 일괄 지정');
    toast('<b>' + rowsE.length + '명</b> ' + longDate(date) + ' <b>교육중</b> 표시 완료<br>0공수 · 총원·출력·미출근에서 빠졌습니다' +
      (skipped ? '<br>휴무 신청 ' + skipped + '명은 그대로 두었습니다' : ''));
    setTimeout(function () { refresh(true); }, 700);
    return;
  }
  if (b.kind === 'leave') {
    var leaveRows = [];
    ids.forEach(function (id) {
      var p = personById(id);
      if (!p) { return; }
      p.leaves = p.leaves || [];
      p.attendance = p.attendance || {};
      delete p.attendance[date];
      if (leaveOn(p, date)) { return; }
      var meId = me() ? me().id : null;
      var l = {
        id: uuid(), date: date, reason: b.reason || '관리자 일괄 휴무', at: nowHM(),
        teamName: teamLabel(p.teamId), reportTo: '관리자', status: 'pending',
        ackAt: new Date().toISOString(), ackBy: meId
      };
      p.leaves.push(l);
      leaveRows.push({
        id: l.id, workerId: p.id, date: date, reason: l.reason, teamName: l.teamName,
        reportTo: l.reportTo, ackAt: l.ackAt, ackBy: meId
      });
    });
    insertLeaveBulk(leaveRows);
    deleteAttendanceBulk(ids, date);
    bulkSel = {};
    bulkPending = null;
    closeSheet();
    render();
    toast('<b>' + ids.length + '명</b> ' + longDate(date) + ' 휴무(0공수) 처리 완료<br>공수표·집계에 바로 0공수로 반영됩니다');
    setTimeout(function () { refresh(true); }, 700);
    return;
  }
  var gs = calcGongsu(b.in, b.out);
  var rows = ids.map(function (id) {
    return {
      worker_id: id, work_date: date,
      check_in: toIso(date, b.in), check_out: toIso(date, b.out),
      in_edited: false, out_edited: false, gongsu: gs,
      work_type: workTypeOk(b.type) ? b.type : null
    };
  });
  ids.forEach(function (id) {
    var p = personById(id);
    p.attendance = p.attendance || {};
    p.attendance[date] = { in: b.in, out: b.out, inEdited: false, outEdited: false, type: b.type || '' };
  });
  bulkSel = {};
  bulkPending = null;
  saveAttendanceBulk(rows, '공수 일괄 적용');
  closeSheet();
  render();
  toast('<b>' + ids.length + '명</b> ' + b.label + ' 적용 완료' + (date === todayKey() ? '' : '<br>' + longDate(date)));
  setTimeout(function () { refresh(true); }, 700);
}

function bulkDoApply(key, date) {
  var preset = BULK_PRESETS[key];
  if (!preset) { return; }
  date = date || todayKey();
  var ids = Object.keys(bulkSel).filter(function (id) {
    var p = personById(id);
    return p && p.status !== 'resigned' && !leaveOn(p, date);
  });
  bulkPending = { kind: 'att', ids: ids, date: date, in: preset.in, out: preset.out, label: preset.label };
  bulkApplyNow();
}

/* 직접 입력칸의 예상 공수 미리보기 */
function bulkPreview() {
  var box = $('#bulkPrev');
  if (!box) { return; }
  var iv = $('#bulk_in') ? $('#bulk_in').value : '';
  var ov = $('#bulk_out') ? $('#bulk_out').value : '';
  if (!iv || !ov) {
    box.innerHTML = '시작·종료 시간을 넣으면 공수가 자동 계산됩니다.';
    return;
  }
  if (minFromHM(ov) <= minFromHM(iv)) {
    box.innerHTML = '<b class="bp-bad">종료 시간이 시작 시간보다 빠릅니다.</b>';
    return;
  }
  box.innerHTML = '예상 공수 <b>' + fmtGs(calcGongsu(iv, ov)) + '공수</b> <span>(점심 11:00~13:00 제외)</span>';
}

/* 내 정보 · 내 한달 공수표 : 날짜별 직접 입력/수정 (미래 날짜 허용) */
function openMyGsEdit(date) {
  var p = me();
  if (!p) { return; }
  var d = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? date : todayKey();
  var a = (p.attendance || {})[d];
  var lv = leaveOn(p, d);
  var body =
    '<div class="muted" style="margin:0 0 8px">날짜를 고르고 출근·퇴근 시각을 넣으면 공수가 바로 계산됩니다. 미래 날짜도 미리 넣을 수 있습니다.</div>' +
    '<label class="field"><span>날짜</span><input type="date" id="mg_date" value="' + d + '"></label>' +
    '<div class="grid2">' +
    '<label class="field"><span>출근 시각</span><input type="time" id="mg_in" value="' + (a && a.in ? a.in : '') + '"></label>' +
    '<label class="field"><span>퇴근 시각</span><input type="time" id="mg_out" value="' + (a && a.out ? a.out : '') + '"></label>' +
    '</div>' +
    '<div class="pf-presets">' +
    '<button class="chip" data-act="mgPreset" data-in="05:00" data-out="15:00">조출 05:00~15:00</button>' +
    '<button class="chip" data-act="mgPreset" data-in="07:00" data-out="17:00">1공수 07:00~17:00</button>' +
    '<button class="chip" data-act="mgPreset" data-in="07:00" data-out="19:00">1.5공수 07:00~19:00</button>' +
    '<button class="chip" data-act="mgPreset" data-in="07:00" data-out="11:00">조퇴 07:00~11:00</button>' +
    '</div>' +
    '<div class="att-now" id="mg_prev"></div>' +
    (lv ? '<div class="hint">이 날짜는 휴무 신청(' + esc(lv.reason) + ')이 있어 공수는 0으로 표시됩니다.</div>' : '') +
    '<div class="hint">출근·퇴근을 모두 비우면 그 날짜 기록을 지웁니다.</div>';
  openSheet('공수 입력 · ' + longDate(d), body,
    '<button class="btn btn-ghost" data-act="myGsBack">취소</button>' +
    (a && (a.in || a.out) ? '<button class="btn btn-line" data-act="myGsDelete" data-date="' + d + '">삭제</button>' : '') +
    '<button class="btn btn-primary" data-act="myGsSave">저장</button>');
  setTimeout(mgPreview, 30);
}
function mgPreview() {
  var box = document.getElementById('mg_prev');
  if (!box) { return; }
  var iv = $('#mg_in') ? $('#mg_in').value : '';
  var ov = $('#mg_out') ? $('#mg_out').value : '';
  var d = ($('#mg_date') ? $('#mg_date').value : '') || todayKey();
  var p = me();
  var parts = [];
  if (iv) {
    parts.push('예상 공수 <b>' + fmtGs(ov ? calcGongsu(iv, ov) : 1) + '공수</b>' +
      (iv !== '07:00' || ov !== '17:00' ? ' <span class="muted">(' + iv + ' ~ ' + (ov || '미퇴근') + ')</span>' : ''));
  } else {
    parts.push('<span class="muted">출근 시각을 넣으면 공수가 계산됩니다</span>');
  }
  if (p) {
    var a = (p.attendance || {})[d];
    if (a && (a.in || a.out)) { parts.push('기존 기록 ' + (a.in || '-') + ' ~ ' + (a.out || '-') + ' · 저장하면 덮어씁니다'); }
    if (leaveOn(p, d)) { parts.push('이 날짜는 휴무 신청이 있어 공수 0으로 표시됩니다'); }
    if (d > todayKey()) { parts.push('미래 날짜 · 본인 공수표에만 합산되고 관리자 전체 공수표에는 표시되지 않습니다'); }
  }
  box.innerHTML = parts.join('<br>');
}

/* ---------------- 출퇴근 시간 반영 (공통) ---------------- */
function applyAttTime(p, inVal, outVal, dateOpt, typeOpt) {
  var k = dateOpt || todayKey();
  if (!p.attendance[k]) { p.attendance[k] = { in: '', out: '', inEdited: false, outEdited: false, type: '' }; }
  var a = p.attendance[k];
  if (typeOpt !== undefined) { a.type = workTypeOk(typeOpt) ? typeOpt : ''; }   /* 일반/지원/외부샵장/교육중 */
  /* 교육중 — 현장 출근·공수 기록 없이 유형만 남긴다 (v33) */
  if (a.type === 'edu') {
    var lvE = leaveOn(p, k);
    if (lvE) { return '이 날짜에 <b>휴무</b>가 있어요. 휴무를 먼저 취소한 뒤 교육중으로 바꿔 주세요.'; }
    a.in = ''; a.out = ''; a.inEdited = false; a.outEdited = false;
    return null;
  }
  var nIn = String(inVal || '').slice(0, 5);
  var nOut = String(outVal || '').slice(0, 5);
  if (!nIn && nOut) { return '출근 시각을 먼저 입력해 주세요.'; }
  if (nIn && nOut && minFromHM(nOut) <= minFromHM(nIn)) { return '퇴근 시각이 출근 시각보다 빠릅니다.'; }
  if (nIn !== (a.in || '')) { a.in = nIn; a.inEdited = !!nIn; }
  if (nOut !== (a.out || '')) { a.out = nOut; a.outEdited = !!nOut; }
  if (nIn) {
    var lv = k === todayKey() ? leaveOn(p, k) : null;
    if (lv) {
      p.leaves = p.leaves.filter(function (x) { return x !== lv; });
      deleteLeave(lv.id);
    }
  }
  if (!a.in && !a.out) { delete p.attendance[k]; }
  return null;
}

/* ---------------- 휴무 정정 ---------------- */
function openLeaveEdit(l, p) {
  var body = '<div class="muted" style="margin-bottom:4px">' + longDate(l.date) + ' 신청 · ' + esc(l.reason) + '</div>' +
    '<label class="field"><span>휴무 날짜</span><input type="date" id="lv_date" value="' + esc(l.date) + '"></label>' +
    '<label class="field"><span>사유</span><input id="lv_reason" value="' + esc(l.reason) + '"></label>' +
    '<label class="field"><span>소속 팀</span><select id="lv_team">' + teamOptionsHTML(l.teamId || p.teamId) + '</select></label>' +
    '<label class="field"><span>보고 대상</span><input id="lv_report" type="text" value="' + esc(leaveReportLabel(l.reportTo)) + '" placeholder="예) 박서하 관리자 또는 현장 리더 이름"></label>' +
    '<div class="hint">내일 이후 날짜로만 바꿀 수 있습니다.</div>';
  openSheet('휴무 정정', body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="saveLeaveEdit" data-id="' + l.id + '">저장</button>');
}

function leaveById(p, id) {
  return (p.leaves || []).filter(function (l) { return l.id === id; })[0] || null;
}
/* id로 조퇴 신청 찾기 */
function earlyFind(id) {
  var found = null;
  state.people.forEach(function (p) {
    (p.earlyLeaves || []).forEach(function (e) { if (e.id === id) { found = { p: p, e: e }; } });
  });
  return found;
}
/* id로 휴무 신청 찾기 (관리자·팀장은 여러 인원의 신청을 다룬다) */
function leaveFind(id) {
  var found = null;
  state.people.forEach(function (p) {
    (p.leaves || []).forEach(function (l) { if (l.id === id) { found = { p: p, l: l }; } });
  });
  return found;
}
/* 승인·반려 뒤 : 시트를 다시 그린다 (남은 알람이 있으면 알람, 없으면 휴무 관리 목록) */
function afterLeaveDecision() {
  var rest = unackedReports();
  leaveAlarmOpenIds = null;
  closeSheet();
  render();
  if (rest.length) { openLeaveAlarmSheet(rest); } else { openLeaveManageSheet(); }
}
/* 근태·휴무 대리 등록 시트 (2026-12-01 · 지원·외부샵장 추가)
   · 인원 목록은 `팀명 / 이름` · 팀 이름 가나다 → 이름 가나다로 정렬한다. */
function proxyKindSync() {
  var kind = $('#lp_kind') ? $('#lp_kind').value : 'leave';
  var box = $('#lp_times');
  var hint = $('#lp_hint');
  if (box) { box.classList.toggle('hide', kind === 'leave' || kind === 'edu'); }
  var def = kind === 'early' ? { in: '07:00', out: '11:00' } : (WORK_TIME_DEFAULT[kind] || null);
  if (def) {
    if ($('#lp_start')) { $('#lp_start').value = def.in; }
    if ($('#lp_end')) { $('#lp_end').value = def.out; }
  }
  if (!hint) { return; }
  if (kind === 'leave') {
    hint.innerHTML = '등록하면 그 날 근태 기록이 지워지고 <b>0공수(휴무)</b>로 바뀝니다.';
  } else if (kind === 'early') {
    hint.innerHTML = '신청한 시간만 근무한 것으로 근태를 바꾸고 <b>조퇴 승인</b>으로 저장합니다.';
  } else if (kind === 'edu') {
    hint.innerHTML = '그 날 근태를 <b>교육중</b>으로 저장합니다 · 현장 출퇴근 기록 없이 <b>0공수</b> · <b>총원·출력·미출근에서 빠집니다</b>.';
  } else {
    hint.innerHTML = '그 날 근태를 <b>' + workTypeLabel(kind) + '(07:00~17:00 · 1공수)</b>로 저장합니다. 시간은 나중에 <b>인원 상세 → 근태 저장/수정</b>에서 고칠 수 있습니다.';
  }
}

function openLeaveProxySheet() {
  var ps = activePeople().slice().sort(pickSort);
  if (!ps.length) { toast('등록된 인원이 없습니다.'); return; }
  var opts = ps.map(function (p) {
    return '<option value="' + p.id + '">' + esc(pickLabel(p)) + '</option>';
  }).join('');
  var body = '<div class="muted" style="margin:-4px 0 8px">전화·카톡으로 받은 휴무·조퇴·지원을 관리자가 대신 등록합니다. <b>바로 승인</b> 상태로 저장됩니다.</div>' +
    '<label class="field"><span>종류</span><select id="lp_kind">' +
    '<option value="leave">휴무 (0공수)</option>' +
    '<option value="early">조퇴 (신청 시간만 근무)</option>' +
    '<option value="support">지원 (07:00~17:00 · 1공수)</option>' +
    '<option value="shop">외부샵장 (07:00~17:00 · 1공수)</option>' +
    '<option value="edu">교육중 (현장 공수 0 · 총원 제외)</option>' +
    '</select></label>' +
    '<label class="field"><span>인원 <span class="muted" style="font-weight:700">(팀 / 이름 · 가나다순)</span></span><select id="lp_worker">' + opts + '</select></label>' +
    '<label class="field"><span>날짜</span><input type="date" id="lp_date" min="' + todayKey() + '" value="' + todayKey() + '"></label>' +
    '<div class="grid2 hide" id="lp_times">' +
    '<label class="field"><span>시작 시간</span><input type="time" id="lp_start" value="07:00"></label>' +
    '<label class="field"><span>종료 시간</span><input type="time" id="lp_end" value="11:00"></label>' +
    '</div>' +
    '<label class="field"><span>사유</span><input id="lp_reason" placeholder="예) 병원 진료"></label>' +
    '<div class="hint" id="lp_hint">등록하면 그 날 근태 기록이 지워지고 <b>0공수(휴무)</b>로 바뀝니다.</div>';
  openSheet('근태·휴무 대리 등록', body,
    '<button class="btn btn-ghost" data-act="leaveManage">돌아가기</button>' +
    '<button class="btn btn-primary" data-act="leaveProxySave">등록 · 승인</button>');
  proxyKindSync();
}

/* =========================================================
   🎓 교육 인원 명단 시트 (v32 · 2026-12-01)
   카드의 두 칸(교육중 · 교육예정)을 누르면 이 시트가 열린다.
   교육예정 시트 안에서 [오늘] · [전체 예정] · 날짜 선택 필터를 쓴다.
   ========================================================= */
function eduSheetPlanDate() {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(state.ui.eduPlanDate || '')) ? state.ui.eduPlanDate : '';
}
function eduSheetListHTML(kind) {
  var tk = todayKey();
  var planDate = eduSheetPlanDate();
  var list, head, none;
  if (kind === 'now') {
    list = eduNowRows(tk);
    head = longDate(tk) + ' 교육 중';
    none = '오늘 교육 중인 인원이 없습니다.';
  } else if (kind === 'cancel') {
    list = eduCancelList();
    head = '교육 취소';
    none = '교육 취소 인원이 없습니다.';
  } else {
    list = eduPlanList(tk);
    if (planDate) { list = list.filter(function (x) { return eduOnDate(x, planDate); }); }
    head = planDate ? longDate(planDate) + ' ' + wd(planDate) + '요일 교육 일정' : '전체 교육예정';
    none = planDate ? shortDate(planDate) + ' 에 교육 일정이 걸린 인원이 없습니다.' : '교육예정 인원이 없습니다.';
  }
  var rows = list.length
    ? '<div class="hc-list">' + list.map(function (x) {
      return eduRowHTML(x, kind === 'now' ? { ing: true } : null);
    }).join('') + '</div>'
    : '<div class="edu-none">' + esc(none) + '</div>';
  return '<div class="edu-sheet-head"><b>' + esc(head) + '</b><span>' + list.length + '명</span></div>' + rows;
}
function eduSheetBody(kind) {
  var planDate = eduSheetPlanDate();
  return '<div class="hint">신규자 서류관리 교육 명단 + 앱에서 <b>교육중</b>으로 지정한 인원입니다 · 이 인원은 <b>총원·출력·미출근에서 빠집니다</b> · 교육 일정은 신규자 서류관리에서 고칩니다.</div>' +
    (kind === 'plan'
      ? '<div class="edu-datebar">' +
        '<input type="date" id="eduSheetDate" value="' + esc(planDate) + '" aria-label="교육 날짜로 보기">' +
        '<button class="edu-today' + (planDate === todayKey() ? ' on' : '') + '" data-act="eduSheetToday">오늘</button>' +
        '<button class="edu-all' + (planDate ? '' : ' on') + '" data-act="eduSheetAll">전체 예정</button>' +
        '</div>'
      : '') +
    '<div id="eduSheetList">' + eduSheetListHTML(kind) + '</div>';
}
function openEduSheet(kind) {
  kind = (kind === 'plan' || kind === 'cancel') ? kind : 'now';
  var title = kind === 'plan' ? '교육예정 명단' : (kind === 'cancel' ? '교육 취소 명단' : '교육중 명단');
  openSheet('🎓 ' + title, eduSheetBody(kind),
    '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}
/* 날짜만 바꿀 때는 시트를 닫지 않고 목록만 다시 그린다 */
function refreshEduSheet(kind) {
  var box = $('#eduSheetList');
  if (!box) { return; }
  box.innerHTML = eduSheetListHTML(kind || 'plan');
  var inp = $('#eduSheetDate');
  if (inp) { inp.value = eduSheetPlanDate(); }
  $$('.edu-datebar .edu-today').forEach(function (b) {
    b.classList.toggle('on', eduSheetPlanDate() === todayKey());
  });
  $$('.edu-datebar .edu-all').forEach(function (b) {
    b.classList.toggle('on', !eduSheetPlanDate());
  });
}

/* =========================================================
   동작 정의
   ========================================================= */
var loginPending = false;   /* 로그인 처리 중복 실행 방지 */

var ACTIONS = {
  /* ----- 공통 ----- */
  role: function (el) {
    var r = el.getAttribute('data-role');
    var went = false;
    if (r === 'worker') {
      state.role = 'worker';
      state.ui.timeEdit = false;
      sessionSetRole('worker');
      went = true;
    } else if (r === 'lifting') {
      if (!canLifting()) { toast('양중 권한이 없습니다.<br>관리자에게 권한 부여를 요청하세요.'); return; }
      state.role = 'lifting';
      state.ui.timeEdit = false;
      state.ui.liftingTab = state.ui.liftingTab || 'all';
      sessionSetRole('lifting');
      went = true;
    } else if (r === 'manager') {
      if (!canManage()) { toast('팀장 권한이 없습니다.<br>관리자에게 권한 부여를 요청하세요.'); return; }
      state.role = 'manager';
      state.ui.timeEdit = false;
      sessionSetRole('manager');
      went = true;
    } else if (r === 'admin') {
      if (!canAdmin()) { toast('관리자 권한이 없습니다.<br>관리자에게 권한 부여를 요청하세요.'); return; }
      state.role = 'admin';
      state.ui.timeEdit = false;
      sessionSetRole('admin');
      went = true;
    }
    if (!went) { return; }
    closeSheet();
    render();
    toast((r === 'admin' ? '관리자' : r === 'manager' ? '팀장' : r === 'lifting' ? '양중' : '기술인') + ' 화면으로 전환했어요');
  },
  roleMenu: function () { openRoleMenu(); },
  tab: function (el) {
    /* 관리자·팀장은 같은 adminTab 을, 양중은 liftingTab 을 쓴다 */
    var key = tabKeyOf(state.role);
    state.ui[key] = el.getAttribute('data-tab');
    state.ui.timeEdit = false;
    render();
  },
  closeSheet: function () { closeSheet(); },
  refreshNow: function () {
    toast('최신 내용을 불러오는 중…');
    refresh(false).then(function () { toast('동기화 완료 · ' + nowHM()); });
  },

  /* ----- 로그인 · 계정 ----- */
  loginSubmit: async function () {
    if (loginPending) { return; }
    loginPending = true;
    try { await ACTIONS.doLoginSubmit(); }
    catch (e) { toast('로그인 중 문제가 생겼어요 · 다시 시도해 주세요.'); }
    finally { loginPending = false; }
  },
  doLoginSubmit: async function () {
    var f = readLoginForm();
    if (f.err) { toast(f.err); return; }
    /* [필수] 개인정보 수집·이용 동의 — 체크하지 않으면 로그인·자동등록 모두 차단 */
    var agreeEl = $('#li_privacy');
    if (!agreeEl || !agreeEl.checked) {
      toast('개인정보 수집·이용 동의에 체크해야 로그인할 수 있습니다.');
      return;
    }
    /* [선택] 민감정보 동의 — 선택 사항이라 미체크여도 로그인 진행 */
    var sensEl = $('#li_sensitive');
    var sensitiveChecked = !!(sensEl && sensEl.checked);
    var found = state.people.filter(function (p) {
      return p.name === f.name && p.birth === f.birth && phoneDigits(p.phone) === f.pd;
    })[0];

    /* 중복 등록 방지 (2026-11-27)
       같은 (이름 · 생년월일 · 전화번호) 이 DB workers 에 이미 있는데 이 화면 데이터에 없으면
       (다른 기기에서 먼저 등록 · 오프라인 캐시 등) 새 행을 만들지 않고 다시 불러와 그 계정으로 로그인한다. */
    if (!found) {
      var chk = await findWorkerInDb(f.name, f.birth, f.pd);
      if (chk.failed) {
        toast('등록된 정보를 확인하지 못했어요.<br>전화 · 와이파이 연결을 확인하고 다시 시도해 주세요.');
        return;
      }
      if (chk.row) {
        await loadData({ silent: true });
        found = state.people.filter(function (p) {
          return p.name === f.name && p.birth === f.birth && phoneDigits(p.phone) === f.pd;
        })[0];
        if (!found) { toast('이미 등록된 계정이 있어요.<br>잠시 후 다시 시도해 주세요.'); return; }
      }
    }

    /* 사전 등록 인원 연결 (2026-12-01)
       관리자가 앱·DB 에 미리 넣어 둔 사람(아직 로그인 전 · 개인정보 동의 전)은
       이름이 같으면 새로 INSERT 하지 않고 그 행으로 로그인한다.
       비어 있는 생년월일·전화번호·직종·입사일만 채우고,
       단가·팀·권한과 이미 찍어 둔 공수·휴무는 건드리지 않는다. */
    var linkedPre = !!(found && !found.privacyAgreedAt);   /* 처음 로그인 = 사전 등록 인원 */
    if (!found) {
      var pre = await findPreRegisteredWorker(f.name, f.birth, f.pd);
      if (pre.failed) {
        toast('등록된 정보를 확인하지 못했어요.<br>전화 · 와이파이 연결을 확인하고 다시 시도해 주세요.');
        return;
      }
      if (pre.ambiguous) {
        toast('같은 이름으로 미리 등록된 인원이 여러 명이에요.<br>관리자에게 계정 연결을 확인해 달라고 해 주세요.');
        return;
      }
      if (!pre.row && pre.birthOnly && pre.birthOnly.length) {
        toast('이 이름으로 미리 등록된 인원이 있는데 <b>전화번호가 달라요</b>.<br>관리자에게 번호 확인을 요청해 주세요(중복 등록하지 않았습니다).');
        return;
      }
      if (pre.row) {
        var fill = {};
        if (!String(pre.row.birth_date || '')) { fill.birth_date = f.birth; }
        if (!phoneDigits(pre.row.phone)) { fill.phone = f.phone; }
        if (!pre.row.job_type && f.job !== LOGIN_MANAGER_LABEL && f.job !== LOGIN_LIFTING_LABEL && f.job !== LOGIN_ADMIN_LABEL) {
          fill.job_type = f.job;
        }
        if (!pre.row.hire_date) { fill.hire_date = ($('#li_hire') ? $('#li_hire').value : '') || todayKey(); }
        if (Object.keys(fill).length) { await patchWorker(pre.row.id, fill, '사전 등록 인원 연결'); }
        await loadData({ silent: true });
        found = state.people.filter(function (p) { return p.id === pre.row.id; })[0];
        linkedPre = true;
        if (!found) {
          toast('미리 등록된 인원 정보를 불러오지 못했어요.<br>잠시 후 다시 시도해 주세요.');
          return;
        }
      }
    }

    /* 팀장 선택 : is_leader 또는 is_admin 인 사람만 통과 · 자동등록 없음 · 관리자만 암호 확인 */
    if (f.job === LOGIN_MANAGER_LABEL) {
      if (!found || !(found.admin || found.role === 'leader')) {
        toast('팀장 권한이 등록된 인원만 선택할 수 있습니다.<br>먼저 관리자에게 권한 등록을 요청해 주세요.');
        return;
      }
      if (found.status === 'resigned') { toast('퇴사 처리된 인원입니다.<br>관리자에게 문의해 주세요.'); return; }
      if (found.admin) {
        var mcode = loginPassValue();
        if (!mcode) { showLoginPass('관리자 계정은 관리자 암호를 입력해야 로그인할 수 있습니다.'); return; }
        var mv = await verifyAdminPasscode(mcode);
        if (!mv.ok) { toast('관리자 암호를 확인하지 못했어요 · 인터넷 연결을 확인해 주세요.'); return; }
        if (!mv.pass) { toast('관리자 암호가 올바르지 않습니다.'); return; }
        adminCodeSet(mcode);
      }
      state.auth = { personId: found.id };
      markPrivacyAgree(found);
      if (sensitiveChecked) { markSensitiveAgree(found); }
      sessionSave(found, found.admin ? 'admin' : 'manager');
      state.role = found.admin ? 'admin' : 'manager';
      state.ui.adminTab = 'dash';
      render();
      pushSyncToken();
      toast(found.name + ' 님 ' + (found.admin ? '관리자' : '팀장') + ' 로그인 완료 · ' + teamLabel(found.teamId));
      return;
    }

    /* 양중 선택 : is_lifting 인 사람만 통과 · 자동등록 없음 · 관리자만 암호 확인 */
    if (f.job === LOGIN_LIFTING_LABEL) {
      if (!found || !found.lifting) {
        toast('양중 권한이 등록된 인원만 선택할 수 있습니다.<br>먼저 관리자에게 권한 등록을 요청해 주세요.');
        return;
      }
      if (found.status === 'resigned') { toast('퇴사 처리된 인원입니다.<br>관리자에게 문의해 주세요.'); return; }
      if (found.admin) {
        var lcode = loginPassValue();
        if (!lcode) { showLoginPass('관리자 계정은 관리자 암호를 입력해야 로그인할 수 있습니다.'); return; }
        var lv = await verifyAdminPasscode(lcode);
        if (!lv.ok) { toast('관리자 암호를 확인하지 못했어요 · 인터넷 연결을 확인해 주세요.'); return; }
        if (!lv.pass) { toast('관리자 암호가 올바르지 않습니다.'); return; }
        adminCodeSet(lcode);
      }
      state.auth = { personId: found.id };
      markPrivacyAgree(found);
      if (sensitiveChecked) { markSensitiveAgree(found); }
      sessionSave(found, 'lifting');
      state.role = 'lifting';
      state.ui.liftingTab = 'all';
      render();
      pushSyncToken();
      toast(found.name + ' 님 양중 로그인 완료 · ' + teamLabel(found.teamId));
      return;
    }

    /* 관리자 선택 : DB에서 is_admin=true 로 등록된 사람만 통과 · 자동등록 없음 · 암호 필수 */
    if (f.job === LOGIN_ADMIN_LABEL) {
      if (!found || !found.admin) {
        toast('관리자 권한이 등록된 인원만 선택할 수 있습니다.<br>먼저 관리자에게 권한 등록을 요청해 주세요.');
        return;
      }
      if (found.status === 'resigned') { toast('퇴사 처리된 인원입니다.<br>관리자에게 문의해 주세요.'); return; }
      var code = loginPassValue();
      if (!code) { showLoginPass('관리자 암호를 입력해 주세요.'); return; }
      var v = await verifyAdminPasscode(code);
      if (!v.ok) { toast('관리자 암호를 확인하지 못했어요 · 인터넷 연결을 확인해 주세요.'); return; }
      if (!v.pass) { toast('관리자 암호가 올바르지 않습니다.'); return; }
      adminCodeSet(code);
      state.auth = { personId: found.id };
      markPrivacyAgree(found);
      if (sensitiveChecked) { markSensitiveAgree(found); }
      sessionSave(found, 'admin');
      state.role = 'admin';
      state.ui.adminTab = 'dash';
      render();
      pushSyncToken();
      toast(found.name + ' 님 관리자 로그인 완료 · ' + teamLabel(found.teamId));
      return;
    }

    if (found) {
      if (found.status === 'resigned') { toast('퇴사 처리된 인원입니다.<br>관리자에게 문의해 주세요.'); return; }
      /* 관리자 권한이 있는 계정은 일반 직종을 골라도 암호를 확인한다 */
      if (found.admin) {
        var code2 = loginPassValue();
        if (!code2) { showLoginPass('관리자 계정은 관리자 암호를 입력해야 로그인할 수 있습니다.'); return; }
        var v2 = await verifyAdminPasscode(code2);
        if (!v2.ok) { toast('관리자 암호를 확인하지 못했어요 · 인터넷 연결을 확인해 주세요.'); return; }
        if (!v2.pass) { toast('관리자 암호가 올바르지 않습니다.'); return; }
        adminCodeSet(code2);
      }
      state.auth = { personId: found.id };
      markPrivacyAgree(found);
      if (sensitiveChecked) { markSensitiveAgree(found); }
      /* 양중 권한이 있는 직원은 로그인하면 자동으로 양중 화면으로 들어간다 (2026-11-27) */
      var autoRole = (found.lifting && !found.admin) ? 'lifting' : 'worker';
      sessionSave(found, autoRole);
      state.role = autoRole;
      if (autoRole === 'lifting') { state.ui.liftingTab = 'all'; } else { state.ui.workerTab = 'home'; }
      render();
      pushSyncToken();
      toast(found.name + ' 님 로그인 완료 · ' + teamLabel(found.teamId) + (autoRole === 'lifting' ? ' · 양중 화면' : '') +
        (linkedPre ? '<br>관리자가 미리 등록해 둔 인원으로 연결했습니다' : ''));
      return;
    }
    var near = state.people.filter(function (p) {
      return p.name === f.name && phoneDigits(p.phone) === f.pd;
    })[0];
    if (near) { toast('생년월일이 등록된 정보와 달라요.<br>다시 확인해 주세요.'); return; }

    var np = {
      id: uuid(), name: f.name, job: f.job || '배관공', birth: f.birth, phone: f.phone,
      price: 0, teamId: null, role: 'worker', admin: false, status: 'active', resign: null,
      hireDate: ($('#li_hire') ? $('#li_hire').value : '') || todayKey(),
      attendance: {}, leaves: [], certs: defaultCerts(),
      injury: { has: false, date: '', note: '' }, memo: '',
      privacyAgreedAt: new Date().toISOString(), privacyVersion: PRIVACY_VERSION,
      sensitiveAgreedAt: sensitiveChecked ? new Date().toISOString() : ''
    };
    state.people.push(np);
    state.auth = { personId: np.id };
    sessionSave(np, 'worker');
    state.role = 'worker';
    state.ui.workerTab = 'home';
    render();
    toast('신규 기술인으로 등록했어요<br>관리자 인원 목록에 추가됩니다');
    insertWorker(np);
    pushSyncToken();
  },
  openPrivacy: function (el) {
    openPrivacySheet(el ? el.getAttribute('data-from') : '');
  },
  leaveAlarmAck: function () {
    var p = me();
    if (!p || !canManage()) { toast('관리자·팀장만 확인할 수 있습니다.'); return; }
    var list = unackedReports();
    if (!list.length) { leaveAlarmOpenIds = null; closeSheet(); render(); return; }
    var lids = list.filter(function (x) { return x.kind !== 'early'; }).map(function (x) { return x.id; });
    var eids = list.filter(function (x) { return x.kind === 'early'; }).map(function (x) { return x.id; });
    if (lids.length) { ackLeaves(lids, p.id); }
    if (eids.length) { ackEarlyLeaves(eids, p.id); }
    leaveAlarmOpenIds = null;
    closeSheet();
    render();
    toast('<b>' + list.length + '건</b> 휴무·조퇴 보고를 <b>확인 완료</b>로 표시했습니다');
  },
  leaveAlarmList: function () {
    /* 알람을 열 수 있는 건 이미 관리자·팀장 화면 → 보던 역할 그대로 유지 (팀장은 팀장 화면에 머문다) */
    if (state.role === 'worker') { state.role = canAdmin() ? 'admin' : 'manager'; }
    state.role = state.role === 'worker' ? (canAdmin() ? 'admin' : 'manager') : state.role;
    leaveAlarmOpenIds = null;
    closeSheet();
    render();
    openLeaveManageSheet();
  },
  openSensitive: function (el) {
    openSensitiveSheet(el ? el.getAttribute('data-from') : '');
  },
  changeAdminPass: async function () {
    var p = me();
    if (!p || !p.admin || !isAdminView()) { toast('관리자만 암호를 바꿀 수 있습니다.'); return; }
    var o = $('#pw_old') ? $('#pw_old').value : '';
    var n = $('#pw_new') ? $('#pw_new').value : '';
    var n2 = $('#pw_new2') ? $('#pw_new2').value : '';
    if (!o) { toast('현재 암호를 입력해 주세요.'); return; }
    if (!n || n.length < 6) { toast('새 암호는 6자 이상으로 정해 주세요.'); return; }
    if (n !== n2) { toast('새 암호 확인이 일치하지 않습니다.'); return; }
    var r = await updateAdminPasscode(o, n);
    if (!r.ok) { toast('암호를 바꾸지 못했어요 · ' + esc(r.error || '인터넷 연결을 확인해 주세요.')); return; }
    if (!r.pass) { toast('현재 암호가 올바르지 않습니다.'); return; }
    adminCodeSet(n);
    if ($('#pw_old')) { $('#pw_old').value = ''; }
    if ($('#pw_new')) { $('#pw_new').value = ''; }
    if ($('#pw_new2')) { $('#pw_new2').value = ''; }
    toast('관리자 암호를 바꿨어요<br>다음 로그인부터 새 암호를 쓰세요');
  },
  openSettings: function (el) {
    var p = (el && el.getAttribute('data-id')) ? personById(el.getAttribute('data-id')) : me();
    openSettings(p || me());
  },
  /* 설정 시트 메뉴 */
  myInfoEdit: function () { openMyInfoEdit(me()); },
  myLeavesOpen: function () { openMyLeavesSheet(me()); },
  myGsOpen: function () { openMyGsCal(); },
  myGsToSettings: function () { openSettings(me()); },
  /* 📋 인원 현황 카드 — 하루씩 이동 · 오늘 복귀 · 한달 보기 */
  hcDay: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10) || 1;
    state.ui.hcDate = addDays(hcDateKey(), d);
    render();
  },
  hcToday: function () {
    state.ui.hcDate = todayKey();
    render();
  },
  /* 🎓 교육 인원 카드 → 명단 시트 (v32) */
  eduOpen: function (el) { openEduSheet(el.getAttribute('data-kind')); },
  eduSheetToday: function () {
    state.ui.eduPlanDate = todayKey();
    refreshEduSheet('plan');
    render();
  },
  eduSheetAll: function () {
    state.ui.eduPlanDate = '';
    refreshEduSheet('plan');
    render();
  },
  /* 총원 포함 / 총원에서 제외 (v32) */
  headcountSet: function (el) {
    if (!isAdminView()) { toast('관리자만 총원 포함 여부를 바꿀 수 있습니다.'); return; }
    var p = personById(state.ui.personOpen || '');
    if (!p) { return; }
    var out = el.getAttribute('data-v') === 'out';
    if (!!p.excludeHeadcount === out) { return; }
    p.excludeHeadcount = out;
    patchWorker(p.id, { exclude_from_headcount: out }, '총원 제외 변경');
    render();
    openPerson(p.id);
    toast('<b>' + esc(p.name) + '</b> 님을 ' + (out ? '총원에서 <b>뺏어요</b>' : '총원에 <b>다시 넣었어요</b>') +
      '<br>[오늘 인원 현황]·[교육 인원]의 총원·출력에 바로 반영됩니다');
  },
  /* 🎓 교육예정 날짜 보기 (v31) */
  eduPlanToday: function () {
    state.ui.eduPlanDate = todayKey();
    if ($('#eduSheetList')) { refreshEduSheet('plan'); }
    render();
  },
  eduPlanAll: function () {
    state.ui.eduPlanDate = '';
    if ($('#eduSheetList')) { refreshEduSheet('plan'); }
    render();
  },
  eduMoreNow: function () {
    state.ui.eduMoreNow = !state.ui.eduMoreNow;
    render();
  },
  eduMorePlan: function () {
    state.ui.eduMorePlan = !state.ui.eduMorePlan;
    render();
  },
  eduCancels: function () {
    var list = eduCancelList();
    if (!list.length) { toast('교육 취소 인원이 없습니다.'); return; }
    openSheet('교육 취소 ' + list.length + '명',
      '<div class="hint">서류는 그대로 보관하고 상태만 <b>교육 취소</b>로 남긴 사람입니다.</div>' +
      '<div class="hc-list">' + list.map(function (x) {
        return '<div class="p-row edu-row"><span class="av">' + esc(String(x.name || '').slice(0, 1)) + '</span>' +
          '<span class="p-main"><span class="p-name">' + esc(x.name) + ' ' + eduBadge(x) + '</span>' +
          '<span class="p-sub">' + esc(x.vendor || '') + (x.vendor ? ' · ' : '') + '교육 ' + esc(eduRangeText(x)) + '</span></span></div>';
      }).join('') + '</div>',
      '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
  },
  hcMonth: function (el) {
    var mk = String((el && el.getAttribute('data-date')) || hcDateKey()).slice(0, 7);
    state.ui.hcMonth = mk;
    openHcMonth(mk);
  },
  hcMonthMove: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10) || 1;
    state.ui.hcMonth = shiftMonth(state.ui.hcMonth || todayKey().slice(0, 7), d);
    var box = $('#hcMonthBox');
    if (box) { box.innerHTML = hcMonthHTML(state.ui.hcMonth); }
  },
  hcPick: function (el) {
    var k = el.getAttribute('data-date');
    if (!k) { return; }
    state.ui.hcDate = k;
    closeSheet();
    render();
    toast(mdLabel(k) + ' (' + wd(k) + ') 인원 현황');
  },
  copyLeaveList: function (el) {
    var k = (el && el.getAttribute('data-date')) || todayKey();
    var text = leaveCopyText(k);
    copyText(text, function (ok) {
      toast(ok ? '휴무자 명단을 복사했어요<br><span class="muted">카톡에 붙여넣기 하세요</span>'
        : '복사가 막혔어요 · 아래 내용을 길게 눌러 복사해 주세요<br><b>' + esc(text).replace(/\n/g, '<br>') + '</b>');
    });
  },
  /* 🏃 [조퇴보고] 복사 — data-id(한 명) 또는 data-date(그 날짜 전부) */
  copyEarlyReport: function (el) {
    var id = el && el.getAttribute('data-id');
    var k = (el && el.getAttribute('data-date')) || hcDateKey();
    var text = '';
    if (id) {
      var f = earlyFind(id);
      if (!f) { toast('조퇴 내역을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
      text = earlyReportText(f);
    } else {
      text = earlyReportAllText(k);
    }
    if (!text) { toast(mdLabel(k) + ' 조퇴 내역이 없어 복사할 내용이 없어요.'); return; }
    copyText(text, function (ok) {
      toast(ok ? '[조퇴보고] 양식을 복사했어요<br><span class="muted">카톡에 붙여넣기 하세요</span>'
        : '복사가 막혔어요 · 아래 내용을 길게 눌러 복사해 주세요<br><b>' + esc(text).replace(/\n/g, '<br>') + '</b>');
    });
  },
  saveMyInfo: function (el) {
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    var name = ($('#mi_name').value || '').trim();
    if (!name) { toast('이름을 입력해 주세요.'); return; }
    var birth = birthFromDigits($('#mi_birth').value);
    if (!birth) { toast('생년월일은 <b>숫자 6자리</b>(예: 961228) 또는 <b>8자리</b>(예: 19961228)로 입력해 주세요.'); return; }
    p.name = name;
    p.birth = birth;
    p.phone = ($('#mi_phone').value || '').trim() || p.phone;
    p.job = $('#mi_job').value || p.job;
    if ($('#mi_hire')) { p.hireDate = $('#mi_hire').value || ''; }
    p.certs = mergeMyCerts(p.certs, $$('#miCertList .mi-cert-on'), $$('#miCertList .mi-cert-exp'));
    var hideEl = $('#mi_hidebirth');
    p.hideBirth = hideEl ? !!hideEl.checked : !!p.hideBirth;
    var s = sessionRead();
    if (s && s.personId === p.id) { sessionSave(p, state.role); }
    patchWorker(p.id, {
      name: p.name, birth_date: p.birth, phone: p.phone, job_type: p.job, hire_date: p.hireDate || null,
      certs_json: p.certs, hide_birthdate: !!p.hideBirth
    }, '내 정보 저장');
    render();
    openSettings(p);
    var held = (p.certs || []).filter(function (c) { return c.on; }).map(function (c) { return c.name; });
    toast('내 정보를 저장했어요 · 관리자 인원 목록에도 반영' +
      '<br><span class="muted">보유 자격: ' + (held.length ? esc(held.join(' · ')) : '없음') + '</span>');
  },
  logout: function () {
    confirmSheet('로그아웃할까요?', '로그아웃하면 다시 <b>이름 · 생년월일 · 전화번호</b>로 로그인해야 합니다.<br>출퇴근 · 휴무 · 일보 기록은 그대로 남아 있어요.',
      '로그아웃', 'doLogout');
  },
  doLogout: function () { closeSheet(); logOut(); },

  /* ----- 기술인 ----- */
  clockIn: function () {
    var p = me();
    if (!p) { return; }
    var k = todayKey();
    if (attTypeOf(p, k) === 'edu') { toast('오늘은 <b>교육중</b>으로 등록되어 있어요.<br>현장 출근 기록은 필요 없습니다 (공수 0)'); return; }
    if (!p.attendance[k]) { p.attendance[k] = { in: '', out: '', inEdited: false, outEdited: false }; }
    if (p.attendance[k].in) { toast('이미 출근 기록이 있어요 · ' + p.attendance[k].in); return; }
    var lv = leaveOn(p, k);
    if (lv) {
      p.leaves = p.leaves.filter(function (l) { return l !== lv; });
      deleteLeave(lv.id);
    }
    p.attendance[k].in = nowHM();
    p.attendance[k].inEdited = false;
    p.attendance[k].outEdited = false;
    render();
    saveAttendance(p, k, '출근 저장');
    toast('출근 완료 · ' + p.attendance[k].in + (lv ? ' (오늘 휴무 신청은 취소됐어요)' : '') + '<br>관리자 전체 현황에 반영됩니다');
  },
  earlyIn: function () {
    var p = me();
    if (!p) { return; }
    var a = todayAtt(p);
    if (a && (a.in || a.out)) {
      confirmSheet('오늘 근태를 조출로 바꿀까요?',
        '05:00 ~ 15:00 · <b>1공수</b>로 덮어씁니다.<br>지금 기록: ' + (a.in || '-') + ' ~ ' + (a.out || '-'),
        '조출로 저장', 'earlyInDo', '', false);
      return;
    }
    setTodayAtt('05:00', '15:00', '조출');
  },
  earlyInDo: function () { setTodayAtt('05:00', '15:00', '조출'); },
  earlyOut: function () {
    var p = me();
    if (!p) { return; }
    var a = todayAtt(p);
    var iv = (a && a.in) ? a.in : '07:00';
    if (a && a.in && a.out) {
      confirmSheet('오늘 근태를 조퇴로 바꿀까요?',
        iv + ' ~ 11:00 · <b>' + fmtGs(calcGongsu(iv, '11:00')) + '공수</b>로 덮어씁니다.<br>지금 기록: ' + a.in + ' ~ ' + a.out,
        '조퇴로 저장', 'earlyOutDo', '', false);
      return;
    }
    setTodayAtt(iv, '11:00', '조퇴');
  },
  earlyOutDo: function () {
    var p = me();
    if (!p) { return; }
    var a = todayAtt(p);
    setTodayAtt((a && a.in) ? a.in : '07:00', '11:00', '조퇴');
  },
  clockOut: function () {
    var p = me();
    var k = todayKey();
    var a = p.attendance[k];
    if (!a || !a.in) { toast('출근 기록이 없어요. 먼저 출근하기를 눌러 주세요.'); return; }
    if (a.out) { toast('이미 퇴근 기록이 있어요 · ' + a.out); return; }
    a.out = nowHM();
    a.outEdited = false;
    render();
    saveAttendance(p, k, '퇴근 저장');
    toast('퇴근 완료 · ' + a.out + '<br>오늘 근무 ' + a.in + ' ~ ' + a.out + ' · ' + fmtGs(gongsuOf(a)) + '공수');
  },
  timeEditOpen: function () { state.ui.timeEdit = true; render(); },
  timeEditCancel: function () { state.ui.timeEdit = false; render(); },
  saveTimeEdit: function () {
    var p = me();
    var iv = $('#te_in') ? $('#te_in').value : '';
    var ov = $('#te_out') ? $('#te_out').value : '';
    var err = applyAttTime(p, iv, ov);
    if (err) { toast(err + '<br>다시 확인해 주세요.'); return; }
    state.ui.timeEdit = false;
    render();
    saveAttendance(p, todayKey(), '출퇴근 시간 수정');
    var a = todayAtt(p);
    if (!a) { toast('출퇴근 기록을 비웠어요'); return; }
    toast('시간 수정 완료 · 출근 ' + a.in + (a.out ? ' · 퇴근 ' + a.out : '') +
      '<br>관리자 전체 현황 · 한달 공수표에 <b>(수정됨)</b>으로 반영됩니다');
  },
  vote: function (el) {
    var v = el.getAttribute('data-v');
    var poll = latestPoll();
    if (!poll) { return; }
    if (!pollIsOpen(poll)) { toast('응답이 마감된 공지예요.'); return; }
    var p = me();
    poll.votes[p.id] = v;
    state.ui.pollExpand = '';   /* 응답하면 큰 박스는 접히고 [투표완료] 한 줄로 */
    render();
    saveVote(poll.id, p.id, v);
    toast(v === 'yes' ? '토요일 <b>출근(예)</b>으로 응답했어요' : '토요일 <b>미출근(아니오)</b>으로 응답했어요');
  },
  applyLeave: function () {
    var p = me();
    var d = $('#leaveDate') ? $('#leaveDate').value : '';
    var r = ($('#leaveReason') ? $('#leaveReason').value : '').trim();
    var teamId = $('#leaveTeam') ? ($('#leaveTeam').value || null) : (p.teamId || null);
    var reportTo = ($('#leaveReport') ? ($('#leaveReport').value || '').trim() : '') || '관리자';
    if (!d) { toast('휴무 날짜를 선택해 주세요.'); return; }
    if (d < todayKey()) { toast('지난 날짜는 휴무 신청할 수 없어요.'); return; }
    if (!r) { r = '개인 사정'; }
    var l = { id: uuid(), date: d, reason: r, at: nowHM(), teamName: teamLabel(teamId), reportTo: reportTo, status: 'pending' };
    p.leaves.push(l);
    var hadAtt = !!p.attendance[d];
    if (d === todayKey()) { delete p.attendance[d]; }
    render();
    insertLeave(p, l);
    if (hadAtt) { saveAttendance(p, d, '휴무로 근태 삭제'); }
    toast(shortDate(d) + ' (' + wd(d) + ') 휴무 신청 완료 · ' + esc(r) +
      '<br>' + esc(teamLabel(teamId)) + ' · 보고 ' + esc(reportTo) + ' · 관리자 현황에 반영됩니다');
  },
  editLeave: function (el) {
    var p = me();
    var l = leaveById(p, el.getAttribute('data-id'));
    if (!l) { return; }
    if (daysUntil(l.date) <= 0) {
      toast('당일 · 지난 휴무는 앱에서 정정할 수 없어요.<br>박서하 총무 또는 관리자에게 연락해 주세요.');
      return;
    }
    openLeaveEdit(l, p);
  },
  saveLeaveEdit: function (el) {
    var p = me();
    var l = leaveById(p, el.getAttribute('data-id'));
    if (!l) { return; }
    var d = $('#lv_date').value;
    var r = ($('#lv_reason').value || '').trim() || l.reason;
    var teamId = $('#lv_team') ? ($('#lv_team').value || null) : null;
    var reportTo = $('#lv_report') ? (($('#lv_report').value || '').trim() || l.reportTo) : l.reportTo;
    if (!d) { toast('휴무 날짜를 선택해 주세요.'); return; }
    if (daysUntil(d) <= 0) { toast('내일 이후 날짜로만 정정할 수 있어요.'); return; }
    l.date = d; l.reason = r; l.teamName = teamLabel(teamId); l.reportTo = reportTo;
    /* 반려됐던 신청을 정정해 다시 올리면 → 대기(pending)로 되돌려 다시 승인받게 한다 */
    if (l.status === 'rejected') { l.status = 'pending'; l.decidedAt = ''; l.decidedBy = ''; l.rejectReason = ''; }
    patchLeave(l);
    render();
    openSettings(p);
    toast('휴무 신청을 정정했어요 · ' + longDate(d));
  },
  /* ----- 관리자·팀장 : 휴무 날짜 수정 (2026-12-02 · pcw-site-v37) ----- */
  leaveDateEdit: function (el) {
    if (!canManage()) { toast('관리자·팀장만 휴무 날짜를 바꿀 수 있습니다.'); return; }
    var f = leaveFind(el.getAttribute('data-id'));
    if (!f) { toast('휴무 내역을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    openLeaveDateEdit(f.l, f.p, el.getAttribute('data-src') || 'mgr');
  },
  leaveDateQuick: function (el) {
    var inp = $('#lvd_date');
    if (!inp) { return; }
    inp.value = todayKeyAdd(parseInt(el.getAttribute('data-d'), 10) || 0);
    var box = $('#lvd_warn');
    if (box) { box.innerHTML = ''; }
  },
  leaveDateBack: function () { openLeaveManageSheet(); },
  leaveDateSave: function (el) {
    if (!canManage()) { toast('관리자·팀장만 휴무 날짜를 바꿀 수 있습니다.'); return; }
    var f = leaveFind(el.getAttribute('data-id'));
    if (!f) { toast('휴무 내역을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var d = $('#lvd_date') ? $('#lvd_date').value : '';
    var src = el.getAttribute('data-src') || 'mgr';
    var warn = $('#lvd_warn');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d))) { toast('바꿀 휴무 날짜를 선택해 주세요.'); return; }
    if (d === f.l.date) { toast('이미 그 날짜로 되어 있어요.'); return; }
    /* 같은 사람 · 바꾸려는 날짜에 이미 대기·승인 휴무가 있으면 중복이라 막는다 */
    var dup = leaveDateDup(f.p, f.l, d);
    if (dup) {
      if (warn) {
        warn.innerHTML = '<div class="hint" style="color:#B42318;margin-top:8px">이미 ' + longDate(d) + '에 <b>' +
          leaveStatusLabel(dup.status || 'pending') + '</b> 휴무가 있습니다. 그 휴무를 먼저 취소하거나 반려한 뒤 바꿔 주세요.</div>';
      }
      toast('<b>' + esc(f.p.name) + '</b> 님은 이미 ' + mdLabel(d) + '에 휴무가 있어요.<br>중복이라 바꿀 수 없습니다');
      return;
    }
    var before = f.l.date;
    moveLeaveDate(f.p, f.l, d).then(function (r) {
      if (!r.ok && !r.retry && !r.network) {
        toast('휴무 날짜를 바꾸지 못했어요 · ' + esc(r.error || '권한을 확인해 주세요'));
        if (warn) { warn.innerHTML = '<div class="hint" style="color:#B42318;margin-top:8px">저장 실패 · ' + esc(r.error || '권한을 확인해 주세요') + '</div>'; }
        return;
      }
      closeSheet();
      render();
      if (src === 'mgr') { openLeaveManageSheet(); }
      toast('<b>' + esc(f.p.name) + '</b> 님 휴무를 <b>' + longDate(d) + '</b>로 바꿨어요' +
        '<br><span class="muted">' + shortDate(before) + ' → ' + shortDate(d) + ' · 총원·휴무·출력·공수에 바로 반영</span>');
      setTimeout(function () { refresh(true); }, 600);
    });
  },

  askCancelLeave: function (el) {
    var p = me();
    var l = leaveById(p, el.getAttribute('data-id'));
    if (!l) { return; }
    if (daysUntil(l.date) < 0) {
      toast('지난 날짜의 휴무는 앱에서 취소할 수 없어요.<br>박서하 총무 또는 관리자에게 연락해 주세요.');
      return;
    }
    var isToday = daysUntil(l.date) === 0;
    confirmSheet('휴무 신청을 취소할까요?',
      '<b>' + longDate(l.date) + '</b> · ' + esc(l.reason) + '<br>' +
      (isToday ? '<b>오늘</b> 휴무입니다. 취소하면 오늘 0공수가 풀리고 <b>미출근</b>으로 바뀝니다.<br>관리자에게도 알려 주세요.' : '취소하면 관리자 현황 · 공수 집계에서도 빠집니다.'),
      '신청 취소', 'doCancelLeave', 'data-id="' + l.id + '"');
  },
  doCancelLeave: function (el) {
    var p = me();
    var l = leaveById(p, el.getAttribute('data-id'));
    if (!l) { closeSheet(); return; }
    p.leaves = p.leaves.filter(function (x) { return x.id !== l.id; });
    deleteLeave(l.id);
    closeSheet();
    render();
    toast('휴무 신청을 취소했어요 · ' + longDate(l.date));
    setTimeout(function () { refresh(true); }, 600);
  },

  /* ----- 관리자·팀장 : 휴무 관리 (승인 · 반려 · 대리 등록) ----- */
  leaveManage: function () {
    if (!canManage()) { toast('관리자·팀장만 볼 수 있습니다.'); return; }
    openLeaveManageSheet();
  },
  leaveApprove: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 승인할 수 있습니다.'); return; }
    var f = leaveFind(el.getAttribute('data-id'));
    if (!f) { toast('휴무 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    decideLeave(f.l, 'approved', who.id);
    afterLeaveDecision();
    toast('<b>' + esc(f.p.name) + '</b> 님 ' + mdLabel(f.l.date) + ' 휴무 <b>승인</b><br>0공수로 집계됩니다');
    setTimeout(function () { refresh(true); }, 600);
  },
  leaveRejectOpen: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 반려할 수 있습니다.'); return; }
    var f = leaveFind(el.getAttribute('data-id'));
    if (!f) { toast('휴무 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var body = '<div class="muted" style="margin:-4px 0 6px">' + esc(f.p.name) + ' · ' + longDate(f.l.date) +
      ' · ' + esc(f.l.reason || '사유 없음') + '</div>' +
      '<label class="field"><span>반려 사유 (선택)</span><input id="lvr_reason" placeholder="예) 현장 인원 부족"></label>' +
      '<div class="hint">반려하면 이 휴무는 <b>인원 현황 · 공수 집계에서 빠지고</b>, 신청자 화면에 <b>반려</b>로 표시됩니다.</div>';
    openSheet('휴무 반려', body,
      '<button class="btn btn-ghost" data-act="leaveManage">돌아가기</button>' +
      '<button class="btn btn-danger" data-act="leaveRejectDo" data-id="' + f.l.id + '">반려하기</button>');
  },
  leaveRejectDo: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 반려할 수 있습니다.'); return; }
    var f = leaveFind(el.getAttribute('data-id'));
    if (!f) { toast('휴무 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var reason = ($('#lvr_reason') ? $('#lvr_reason').value : '').trim();
    decideLeave(f.l, 'rejected', who.id, reason);
    afterLeaveDecision();
    toast('<b>' + esc(f.p.name) + '</b> 님 ' + mdLabel(f.l.date) + ' 휴무 <b>반려</b><br>휴무 집계에서 빠집니다');
    setTimeout(function () { refresh(true); }, 600);
  },
  leaveProxyOpen: function () {
    if (!canManage()) { toast('관리자·팀장만 등록할 수 있습니다.'); return; }
    openLeaveProxySheet();
  },
  leaveProxySave: function () {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 등록할 수 있습니다.'); return; }
    var kind = $('#lp_kind') ? $('#lp_kind').value : 'leave';
    var w = personById($('#lp_worker') ? $('#lp_worker').value : '');
    var d = $('#lp_date') ? $('#lp_date').value : '';
    var r = ($('#lp_reason') ? $('#lp_reason').value : '').trim();
    if (!w) { toast('등록할 인원을 골라 주세요.'); return; }
    if (!d) { toast('날짜를 선택해 주세요.'); return; }
    if (d < todayKey()) { toast('지난 날짜는 대리 등록할 수 없어요.'); return; }
    if (!r) {
      r = kind === 'leave' ? '관리자 대리 등록'
        : kind === 'early' ? '관리자 대리 등록(조퇴)'
          : kind === 'edu' ? '교육중'
            : (kind === 'support' ? '지원' : '외부샵장');
    }

    /* ---- ①-2 교육중 : 현장 출퇴근 없이 유형만 저장 · 0공수 · 총원·출력 제외 (v33) ---- */
    if (kind === 'edu') {
      if (leaveOn(w, d)) {
        toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + '에 <b>휴무</b>가 있어요.<br>휴무를 먼저 취소한 뒤 등록해 주세요.');
        return;
      }
      w.attendance = w.attendance || {};
      w.attendance[d] = { in: '', out: '', inEdited: false, outEdited: false, type: 'edu' };
      saveAttendance(w, d, '교육중 대리 등록');
      closeSheet();
      render();
      openLeaveManageSheet();
      toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + ' <b>교육중</b> 등록<br>현장 공수 0 · <b>총원·출력·미출근에서 빠집니다</b>');
      setTimeout(function () { refresh(true); }, 700);
      return;
    }

    /* ---- ① 지원 · 외부샵장 : 근태(attendance)에만 저장 · 기본 1공수(07:00~17:00) ----
       휴무(leaves · 0공수)·조퇴와 섞이지 않게 쓰지 않고, 공수표·오늘 현황은 근태 그대로 계산된다. */
    if (kind === 'support' || kind === 'shop') {
      if (leaveOn(w, d)) {
        toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + '에 <b>휴무</b>가 있어요.<br>휴무를 먼저 취소한 뒤 등록해 주세요.');
        return;
      }
      var def = WORK_TIME_DEFAULT[kind];
      var iv0 = $('#lp_start') ? $('#lp_start').value : def.in;
      var ov0 = $('#lp_end') ? $('#lp_end').value : def.out;
      if (!iv0 || !ov0) { toast('시작·종료 시간을 넣어 주세요.'); return; }
      if (minFromHM(ov0) <= minFromHM(iv0)) { toast('종료 시간이 시작 시간보다 빠릅니다.<br>다시 확인해 주세요.'); return; }
      var hadAtt = !!(w.attendance && w.attendance[d]);
      w.attendance = w.attendance || {};
      w.attendance[d] = { in: iv0, out: ov0, inEdited: false, outEdited: false, type: kind };
      saveAttendance(w, d, workTypeLabel(kind) + ' 대리 등록');
      closeSheet();
      render();
      openLeaveManageSheet();
      toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + ' <b>' + workTypeLabel(kind) + '</b> 등록 · ' + iv0 + ' ~ ' + ov0 +
        ' · <b>' + fmtGs(calcGongsu(iv0, ov0)) + '공수</b>' + (hadAtt ? '<br>그 날 기존 근태는 이 내용으로 바뀌었습니다' : ''));
      setTimeout(function () { refresh(true); }, 700);
      return;
    }

    /* ---- ② 조퇴 : early_leaves 에 바로 승인으로 넣고 그 날 근태를 시작~종료로 ---- */
    if (kind === 'early') {
      if (leaveOn(w, d)) { toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + '에 <b>휴무</b>가 있어요.<br>휴무를 먼저 취소한 뒤 등록해 주세요.'); return; }
      if (earlyLeaveOn(w, d)) { toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + '에 <b>조퇴 신청</b>이 이미 있어요.<br>내역에서 취소한 뒤 다시 등록해 주세요.'); return; }
      var iv = $('#lp_start') ? $('#lp_start').value : '';
      var ov = $('#lp_end') ? $('#lp_end').value : '';
      if (!iv || !ov) { toast('시작·종료 시간을 넣어 주세요.'); return; }
      if (minFromHM(ov) <= minFromHM(iv)) { toast('종료 시간이 시작 시간보다 빠릅니다.<br>다시 확인해 주세요.'); return; }
      var at0 = new Date().toISOString();
      var e = {
        id: uuid(), date: d, start: iv, end: ov, gongsu: calcGongsu(iv, ov),
        reason: r, reportTo: '관리자', status: 'approved', at: nowHM(),
        decidedAt: at0, decidedBy: who.id, ackAt: at0, ackBy: who.id
      };
      w.earlyLeaves = w.earlyLeaves || [];
      w.earlyLeaves.push(e);
      applyEarlyLeaveAttendance(w, e);
      closeSheet();
      render();
      openLeaveManageSheet();
      insertEarlyLeave(w, e, '조퇴 대리 등록');
      toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + ' 조퇴 <b>대리 등록 · 승인</b> · ' +
        iv + ' ~ ' + ov + ' · <b>' + fmtGs(e.gongsu) + '공수</b>');
      setTimeout(function () { refresh(true); }, 700);
      return;
    }

    /* ---- ③ 휴무 : 0공수 (leaves 에 바로 승인으로 · 그 날 근태 삭제) ---- */
    var at = new Date().toISOString();
    var ex = leaveAnyOn(w, d);
    if (ex) {
      ex.reason = r;
      ex.teamName = teamLabel(w.teamId);
      ex.reportTo = '관리자';
      ex.ackAt = ex.ackAt || at;
      ex.ackBy = ex.ackBy || who.id;
      decideLeave(ex, 'approved', who.id);
      patchLeave(ex);
    } else {
      var l = {
        id: uuid(), date: d, reason: r, at: nowHM(), teamName: teamLabel(w.teamId), reportTo: '관리자',
        status: 'approved', decidedAt: at, decidedBy: who.id, ackAt: at, ackBy: who.id
      };
      w.leaves.push(l);
      insertLeave(w, l, '휴무 대리 등록');
    }
    var had = !!(w.attendance && w.attendance[d]);
    if (had) { delete w.attendance[d]; saveAttendance(w, d, '휴무로 근태 삭제'); }
    closeSheet();
    render();
    openLeaveManageSheet();
    toast('<b>' + esc(w.name) + '</b> 님 ' + longDate(d) + ' 휴무 <b>대리 등록 · 승인</b>' + (had ? '<br>그 날 근태를 지워 0공수로 바꿨어요' : ''));
    setTimeout(function () { refresh(true); }, 700);
  },
  /* ----- 기술인 : 조퇴 신청 (날짜 선택) ----- */
  earlyLeaveOpen: function () { openEarlyLeave(); },
  earlyLeaveSave: function () {
    var p = me();
    if (!p) { return; }
    var k = earlyDateKey();
    var iv = $('#el_start') ? $('#el_start').value : '';
    var ov = $('#el_end') ? $('#el_end').value : '';
    var reason = ($('#el_reason') ? $('#el_reason').value : '').trim();
    var to = ($('#el_report') ? $('#el_report').value : '').trim();
    if (!k) { toast('날짜를 넣어 주세요.'); return; }
    if (!iv || !ov) { toast('시작·종료(조퇴) 시간을 넣어 주세요.'); return; }
    if (ov <= iv) { toast('종료(조퇴) 시간이 시작 시간보다 빠릅니다.<br>시간을 다시 확인해 주세요.'); return; }
    if (!reason) { toast('사유를 적어 주세요.<br>예) 병원 진료'); return; }
    if (!to) { toast('보고한 사람을 적어 주세요.<br>예) 박서하 관리자 / 현장 반장'); return; }
    if (leaveOn(p, k)) { toast('<b>' + mdLabel(k) + '</b>은 휴무 신청이 있어 조퇴를 신청할 수 없어요.'); return; }
    if (earlyLeaveOn(p, k)) { toast('<b>' + mdLabel(k) + '</b>에 조퇴 신청이 이미 있어요.<br>내역에서 <b>취소</b>한 뒤 다시 신청해 주세요.'); return; }
    /* 이미 출근·퇴근이 다 있는 날이면 덮어쓰기 전에 한 번 확인 */
    var a = (p.attendance || {})[k];
    if (a && a.in && a.out && a.out !== ov) {
      state.ui.elDraft = { date: k, start: iv, end: ov, reason: reason, reportTo: to };
      confirmSheet('이 날짜 근태를 조퇴로 바꿀까요?',
        '<b>' + longDate(k) + '</b> · 지금 기록 <b>' + esc(a.in) + ' ~ ' + esc(a.out) + '</b><br>' +
        '신청하면 <b>' + esc(a.in) + ' ~ ' + esc(ov) + '</b> · ' + fmtGs(calcGongsu(a.in, ov)) + '공수로 덮어씁니다.',
        '조퇴로 신청', 'earlyLeaveSaveDo', '', false);
      return;
    }
    earlyLeaveSubmit(p, k, iv, ov, reason, to);
  },
  earlyLeaveSaveDo: function () {
    var p = me();
    var d = state.ui.elDraft;
    state.ui.elDraft = null;
    if (!p || !d) { closeSheet(); return; }
    earlyLeaveSubmit(p, d.date, d.start, d.end, d.reason, d.reportTo);
  },
  askCancelEarly: function (el) {
    var p = me();
    var e = earlyLeaveById(p, el.getAttribute('data-id'));
    if (!e) { return; }
    if (daysUntil(e.date) < 0) { toast('지난 날짜의 조퇴 신청은 취소할 수 없어요.<br>관리자에게 연락해 주세요.'); return; }
    var st = e.status || 'pending';
    confirmSheet('조퇴 신청을 취소할까요?',
      '<b>' + longDate(e.date) + '</b> · ' + esc(e.start) + ' ~ ' + esc(e.end) + ' · <b>' + fmtGs(e.gongsu) + '공수</b><br>' +
      (st === 'approved' ? '이미 <b>승인</b>된 조퇴입니다. 취소하면 승인도 풀리고<br>' : '') +
      '그 날짜 근태가 신청 전으로 돌아갑니다. 관리자에게도 알려 주세요.',
      '신청 취소', 'doCancelEarly', 'data-id="' + e.id + '"');
  },
  doCancelEarly: function (el) {
    var p = me();
    var e = earlyLeaveById(p, el.getAttribute('data-id'));
    if (!e) { closeSheet(); return; }
    p.earlyLeaves = p.earlyLeaves.filter(function (x) { return x.id !== e.id; });
    revertEarlyLeaveAttendance(p, e);
    deleteEarlyLeave(e.id);
    closeSheet();
    render();
    toast('조퇴 신청을 취소했어요 · ' + longDate(e.date) + '<br>그 날짜 근태를 신청 전으로 돌렸습니다');
    setTimeout(function () { refresh(true); }, 700);
  },
  /* ----- 관리자·팀장 : 조퇴 승인 / 반려 ----- */
  earlyApprove: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 승인할 수 있습니다.'); return; }
    var f = earlyFind(el.getAttribute('data-id'));
    if (!f) { toast('조퇴 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    decideEarlyLeave(f.p, f.e, 'approved', who.id);
    afterLeaveDecision();
    toast('<b>' + esc(f.p.name) + '</b> 님 ' + mdLabel(f.e.date) + ' 조퇴 <b>승인</b><br>' +
      esc(f.e.start) + ' ~ ' + esc(f.e.end) + ' · ' + fmtGs(f.e.gongsu) + '공수로 확정됩니다');
    setTimeout(function () { refresh(true); }, 700);
  },
  earlyRejectOpen: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 반려할 수 있습니다.'); return; }
    var f = earlyFind(el.getAttribute('data-id'));
    if (!f) { toast('조퇴 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var body = '<div class="muted" style="margin:-4px 0 6px">' + esc(f.p.name) + ' · ' + longDate(f.e.date) + ' · ' +
      esc(f.e.start) + ' ~ ' + esc(f.e.end) + ' · ' + esc(f.e.reason || '사유 없음') + '</div>' +
      '<label class="field"><span>반려 사유 (선택)</span><input id="elr_reason" placeholder="예) 현장 인원 부족"></label>' +
      '<div class="hint">반려하면 오늘 근태가 <b>신청 전으로 돌아가고</b>, 신청자 화면에 <b>반려</b>로 표시됩니다.</div>';
    openSheet('조퇴 반려', body, '<button class="btn btn-ghost" data-act="leaveManage">돌아가기</button>' +
      '<button class="btn btn-danger" data-act="earlyRejectDo" data-id="' + f.e.id + '">반려하기</button>');
  },
  earlyRejectDo: function (el) {
    var who = me();
    if (!who || !canManage()) { toast('관리자·팀장만 반려할 수 있습니다.'); return; }
    var f = earlyFind(el.getAttribute('data-id'));
    if (!f) { toast('조퇴 신청을 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var reason = ($('#elr_reason') ? $('#elr_reason').value : '').trim();
    decideEarlyLeave(f.p, f.e, 'rejected', who.id, reason);
    afterLeaveDecision();
    toast('<b>' + esc(f.p.name) + '</b> 님 ' + mdLabel(f.e.date) + ' 조퇴 <b>반려</b><br>오늘 근태를 신청 전으로 돌렸습니다');
    setTimeout(function () { refresh(true); }, 700);
  },
  toggleResign: function () {
    state.ui.resignOpen = !state.ui.resignOpen;
    render();
  },
  askResign: function () {
    var paper = $('#resignPaper');
    var tbm = $('#resignTbm');
    var d = $('#resignDate').value;
    var reason = $('#resignReason').value;
    var etc = $('#resignEtc') ? ($('#resignEtc').value || '').trim() : '';
    /* 사직서 작성 · TBM카드 반납 둘 다 체크해야 진행 */
    if (!paper || !tbm || !paper.checked || !tbm.checked) {
      toast('사직서 작성 및 TBM카드 반납 여부를 모두 체크해야 퇴사 처리가 가능합니다.');
      return;
    }
    if (!d) { toast('퇴사일자를 선택해 주세요.'); return; }
    if (reason === '개인사유(직접입력)' && !etc) { toast('개인사유 내용을 적어 주세요.'); return; }
    state.ui.pendingResign = {
      date: d, reason: reason, text: reason === '개인사유(직접입력)' ? etc : '',
      paper: true, tbm: true
    };
    confirmSheet('퇴사 신청을 제출할까요?',
      '<b>' + esc(me().name) + '</b> 님 · 퇴사일 <b>' + longDate(d) + '</b><br>사유 <b>' + esc(reason) + (etc ? ' · ' + esc(etc) : '') + '</b><br>사직서 작성 <b>확인</b> · TBM카드 반납 <b>확인</b><br><br>제출하면 출근 대상 · 조 편성 · 평균단가 계산에서 <b>자동 제외</b>되고 퇴사자 보관함으로 이동합니다.',
      '퇴사 신청 제출', 'resignConfirm');
  },
  resignConfirm: function () {
    var pr = state.ui.pendingResign;
    if (!pr) { return; }
    if (!pr.paper || !pr.tbm) {
      toast('사직서 작성 및 TBM카드 반납 여부를 모두 체크해야 퇴사 처리가 가능합니다.');
      return;
    }
    var p = me();
    p.status = 'resigned';
    p.resign = { date: pr.date, reason: pr.reason, text: pr.text };
    var hadAtt = !!p.attendance[todayKey()];
    delete p.attendance[todayKey()];
    state.ui.resignOpen = false;
    state.ui.pendingResign = null;
    closeSheet();
    render();
    patchWorker(p.id, {
      status: 'resigned', resign_date: pr.date,
      resign_reason: pr.reason + (pr.text ? ' · ' + pr.text : '')
    }, '퇴사 처리');
    if (hadAtt) { saveAttendance(p, todayKey(), '퇴사 근태 삭제'); }
    toast('퇴사 처리 완료 · 출근 대상 · 조 편성' + (isAdminView() ? ' · 평균단가' : '') + '에서 제외됐어요');
  },

  /* ----- 관리자 · 전체 현황 ----- */
  adminDashView: function (el) {
    state.ui.adminDashView = el.getAttribute('data-v') === 'gongsu' ? 'gongsu' : 'today';
    render();
  },
  gsTeam: function (el) {
    state.ui.adminGsTeam = el.getAttribute('data-f') || 'all';
    render();
  },
  gsMonth: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10);
    state.ui.gsMonth = shiftMonth(state.ui.gsMonth || todayKey().slice(0, 7), d);
    render();
  },
  /* 인원별 출퇴근 : 조 필터 — 여러 조를 동시에 토글 (v45)
     `전체` = 모두 해제 · 고른 조를 다시 누르면 해제 · 남는 게 없으면 전체 */
  adminFilter: function (el) {
    var f = el.getAttribute('data-f') || 'all';
    var sel = adminTeamSel().slice();
    if (!f || f === 'all') {
      sel = [];
    } else {
      var i = sel.indexOf(f);
      if (i >= 0) { sel.splice(i, 1); } else { sel.push(f); }
    }
    state.ui.adminTeamFilter = sel;
    state.ui.teamMenu = true;   /* 여러 조를 이어서 고를 수 있게 패널을 연린 채 둔다 */
    render();
  },
  /* 인원별 출퇴근 : [전체 ▾] 조 선택 드롭다운 */
  adminTeamOpen: function () {
    state.ui.teamMenu = !state.ui.teamMenu;
    render();
  },
  /* 인원별 출퇴근 : [☑ 필터] 다중 선택 (역할·직종) */
  dashRoleOpen: function () {
    state.ui.dashRolePanel = !state.ui.dashRolePanel;
    render();
  },
  dashRoleToggle: function (el) {
    var k = el.getAttribute('data-r');
    var sel = dashRoleSel().slice();
    var i = sel.indexOf(k);
    if (i >= 0) { sel.splice(i, 1); } else { sel.push(k); }
    state.ui.dashRoleFilter = sel;
    state.ui.dashRolePanel = true;
    render();
  },
  dashRoleClear: function () {
    state.ui.dashRoleFilter = [];
    render();
  },
  /* 공수 일괄 적용 : 헤더를 눌러 펼치기/접기 (기본 접힘) */
  bulkToggle: function () {
    state.ui.bulkOpen = !state.ui.bulkOpen;
    render();
  },
  toggleArchive: function () {
    state.ui.showArchive = !state.ui.showArchive;
    render();
  },
  /* 이름 검색 : 입력 즉시 목록 필터 (재렌더 없이 DOM 만 → 포커스 유지) */
  searchClear: function (el) {
    var key = el.getAttribute('data-search') || 'dash';
    state.ui['q_' + key] = '';
    var inp = document.querySelector('[data-search="' + key + '"]');
    if (inp) { inp.value = ''; }
    var btn = document.querySelector('[data-act="searchClear"][data-search="' + key + '"]');
    if (btn) { btn.classList.add('hide'); }
    applyNameFilters();
  },
  /* ----- 팀·조 자격 필터 : [🏷 자격] 열기/닫기 · 자격 선택 · 해제 ----- */
  certToggle: function () {
    if (!canManage()) { return; }
    /* 패널을 닫아도 고른 자격의 색은 그대로 남아 칩을 가리지 않는다 (해제 버튼으로만 풀림) */
    state.ui.certPanel = !state.ui.certPanel;
    render();
  },
  certSet: function (el) {
    if (!canManage()) { return; }
    var name = el.getAttribute('data-cert') || '';
    var sel = certSelList().slice();
    if (!name) {
      sel = [];                                    /* 전체 = 선택 해제 */
    } else {
      var i = sel.indexOf(name);
      if (i >= 0) {
        sel.splice(i, 1);                          /* 같은 자격을 다시 누르면 해제 */
      } else {
        if (sel.length >= CERT_SEL_MAX) { toast('자격은 <b>' + CERT_SEL_MAX + '개까지</b> 함께 볼 수 있어요'); return; }
        sel.push(name);
      }
    }
    state.ui.certSel = sel;
    render();
    if (sel.length) {
      var dup = activePeople().filter(function (p) { return certHeldIn(p, sel).length > 1; }).length;
      toast('<b>' + sel.map(esc).join(' · ') + '</b> 보유 <b>' + certSelAnyCount() + '명</b>' +
        (dup ? ' · 중복 <b>' + dup + '명</b>' : '') + '을 색으로 표시했어요');
    }
  },
  certClear: function () {
    if (!canManage()) { return; }
    state.ui.certSel = [];
    render();
  },
  /* 공수 일괄 적용 : 전체 선택 / 선택 해제 (지금 화면에 보이는 인원 기준)
     v45 — 전체 선택할 때는 고른 날짜의 휴무·조퇴 인원을 자동으로 뺀다 */
  bulkAll: function () {
    var vis = bulkChecksVisible();
    var can = bulkChecksSelectable();   /* 휴무·조퇴 제외한 선택 대상 */
    var allOn = can.length > 0 && can.every(function (c) { return c.checked; });
    if (allOn) {
      vis.forEach(function (c) {
        c.checked = false;
        delete bulkSel[c.getAttribute('data-id')];
      });
      syncBulkUI();
      return;
    }
    var date = bulkSelDate();
    var picked = 0, offN = 0;
    vis.forEach(function (c) {
      var id = c.getAttribute('data-id');
      var p = personById(id);
      if (p && bulkOffReason(p, date)) {   /* 휴무·조퇴 — 체크하지 않는다 */
        c.checked = false;
        delete bulkSel[id];
        offN++;
        return;
      }
      c.checked = true;
      bulkSel[id] = 1;
      picked++;
    });
    syncBulkUI();
    if (offN) {
      toast('<b>' + picked + '명</b> 선택 (휴무·조퇴 <b>' + offN + '명</b> 제외)' +
        '<br>' + longDate(date) + ' 기준입니다');
    }
  },
  bulkGsApply: function () {
    if (!canManage()) { toast('관리자·팀장만 공수를 일괄 적용할 수 있습니다.'); return; }
    var date = state.ui.bulkDate || ($('#bulkDate') ? $('#bulkDate').value : '') || todayKey();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('날짜를 선택해 주세요.'); return; }
    if (date > todayKey()) { toast('미래 날짜는 공수를 넣을 수 없습니다.<br>오늘까지만 입력할 수 있어요.'); return; }
    var ids = Object.keys(bulkSel).filter(function (id) {
      var p = personById(id);
      return p && p.status !== 'resigned';
    });
    if (!ids.length) { toast('공수를 넣을 인원을 선택해 주세요.<br>이름 왼쪽 체크박스를 눌러 주세요.'); return; }

    var val = $('#bulkGsSel') ? $('#bulkGsSel').value : 'p:07:00|17:00';
    var sunNote = isHol(date) ? '<br>☀️ 이 날은 <b>일요일(휴일)</b>입니다. 기록이 없으면 자동 <b>0공수</b>이고, 여기서 넣는 건 <b>특근</b>으로 계산됩니다.' : '';

    /* 휴무(0공수) — leaves 에 등록해 공수표·집계 모두 0으로 */
    if (val === 'leave') {
      var hadAtt = ids.filter(function (id) {
        var a = personById(id).attendance[date];
        return !!(a && (a.in || a.out));
      });
      var msg = '<b>' + ids.length + '명</b>을 ' + longDate(date) + ' <b>휴무(0공수)</b>로 처리합니다.<br>휴무 신청 내역에도 함께 남습니다.';
      if (hadAtt.length) { msg += '<br>출퇴근 기록이 있는 <b>' + hadAtt.length + '명</b>은 기록을 지우고 휴무로 바뀝니다.'; }
      bulkPending = { kind: 'leave', ids: ids, date: date, reason: '관리자 일괄 휴무' };
      confirmSheet('휴무(0공수)로 처리할까요?', msg, '휴무 처리', 'bulkGsDo', '', true);
      return;
    }

    var inHM = '', outHM = '', label = '', wtType = '';
    if (val === 'edu') {
      /* 교육중 — 출퇴근 없이 유형만 · 0공수 · 총원·출력 제외 (v33) */
      var leaveIdsE = ids.filter(function (id) { return !!leaveOn(personById(id), date); });
      var msgE = '<b>' + ids.length + '명</b>을 ' + longDate(date) + ' <b>교육중</b>으로 표시합니다.<br>현장 출퇴근 기록은 지우고 <b>0공수</b> · <b>총원·출력·미출근에서 빠집니다</b>.' +
        '<br>나중에 근무 유형을 <b>일반</b>으로 되돌리면 바로 복구됩니다.';
      if (leaveIdsE.length) { msgE += '<br>휴무 신청이 있는 <b>' + leaveIdsE.length + '명</b>은 제외합니다.'; }
      bulkPending = { kind: 'edu', ids: ids, date: date };
      confirmSheet('교육중으로 표시할까요?', msgE, '교육중', 'bulkGsDo', '', true);
      return;
    }
    if (val === 'custom') {
      inHM = $('#bulk_in') ? $('#bulk_in').value : '';
      outHM = $('#bulk_out') ? $('#bulk_out').value : '';
      if (!inHM || !outHM) { toast('시작·종료 시간을 넣어 주세요.'); return; }
      if (minFromHM(outHM) <= minFromHM(inHM)) { toast('종료 시간이 시작 시간보다 빠릅니다.<br>다시 확인해 주세요.'); return; }
      label = fmtGs(calcGongsu(inHM, outHM)) + '공수(' + inHM + '~' + outHM + ')';
    } else if (val === 'support' || val === 'shop') {
      /* 지원 · 외부샵장 — 공수는 기본 1공수(07:00~17:00) · 유형만 저장한다 */
      wtType = val;
      inHM = WORK_TIME_DEFAULT[val].in; outHM = WORK_TIME_DEFAULT[val].out;
      label = workTypeLabel(val) + ' (' + inHM + '~' + outHM + ' · ' + fmtGs(calcGongsu(inHM, outHM)) + '공수)';
    } else {
      var mm = /^p:(\d{2}:\d{2})\|(\d{2}:\d{2})$/.exec(val);
      if (!mm) { toast('적용할 시간을 골라 주세요.'); return; }
      inHM = mm[1]; outHM = mm[2];
      label = fmtGs(calcGongsu(inHM, outHM)) + '공수(' + inHM + '~' + outHM + ')';
    }

    var leaveIds = ids.filter(function (id) { return !!leaveOn(personById(id), date); });
    var useIds = ids.filter(function (id) { return leaveIds.indexOf(id) < 0; });
    if (!useIds.length) { toast('선택한 인원이 모두 그 날짜에 휴무입니다.<br>다른 날짜를 골라 주세요.'); return; }
    var ow = useIds.filter(function (id) {
      var a = personById(id).attendance[date];
      return !!(a && (a.in || a.out));
    });
    bulkPending = { kind: 'att', ids: useIds, date: date, in: inHM, out: outHM, label: label, type: wtType };
    if (ow.length || leaveIds.length) {
      var msg2 = '<b>' + useIds.length + '명</b>에게 ' + longDate(date) + ' <b>' + label + '</b>을 적용합니다.' + sunNote;
      if (ow.length) { msg2 += '<br>이미 기록이 있는 <b>' + ow.length + '명</b>은 덮어씁니다.'; }
      if (leaveIds.length) { msg2 += '<br>휴무 신청이 있는 <b>' + leaveIds.length + '명</b>은 제외합니다.'; }
      confirmSheet('공수를 일괄 적용할까요?', msg2, '적용', 'bulkGsDo', '', false);
      return;
    }
    bulkApplyNow();
  },
  bulkGsDo: function () { bulkApplyNow(); },
  openPerson: function (el) { openPerson(el.getAttribute('data-id')); },
  /* 총원 칸(·총 인원 줄)을 누르면 인원별 출퇴근 목록으로 바로 내려간다 (v33) */
  scrollPeople: function () {
    var el = document.querySelector('[data-anchor="people"]');
    if (!el) {
      toast('인원별 출퇴근 목록을 찾지 못했어요.<br>전체 현황 화면에서 다시 눌러 주세요.');
      return;
    }
    var bar = document.getElementById('topbar');
    var gap = (bar ? bar.getBoundingClientRect().height : 0) + 10;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - gap;
    y = Math.max(0, y);
    try { window.scrollTo({ top: y, behavior: 'smooth' }); }
    catch (e) { window.scrollTo(0, y); }
    el.classList.remove('flash-target');
    void el.offsetWidth;
    el.classList.add('flash-target');
    setTimeout(function () { el.classList.remove('flash-target'); }, 1900);
  },
  /* ----- 연락처 (기술인) : 시트 열기 · .vcf 내려받기 (읽기만 · DB 쓰기 없음) ----- */
  contactOpen: function (el) { openContactSheet(el.getAttribute('data-id')); },
  /* 개인 메모 저장 / 지우기 (worker_memos · author_id = 지금 로그인한 사람) */
  saveContactMemo: function (el) {
    var p = me();
    var w = personById(el.getAttribute('data-id'));
    if (!p || !w) { toast('로그인 정보를 확인하지 못했어요.'); return; }
    var box = $('#ct_memo');
    saveContactMemoRow(p.id, w.id, box ? box.value : '');
    render();
    var saved = myMemoOf(w.id);
    var clr = $('#ct_memo_clr');
    if (clr) { clr.classList.toggle('hide', !saved); }
    var st = $('#ct_memo_state');
    if (st) { st.textContent = saved ? ('저장됨 · ' + nowHM()) : '메모는 나에게만 보입니다'; }
    toast(saved ? '메모를 저장했어요 · 나만 볼 수 있어요' : '메모를 지웠어요');
  },
  clearContactMemo: function (el) {
    var box = $('#ct_memo');
    if (box) { box.value = ''; }
    ACTIONS.saveContactMemo(el);
  },
  contactVcard: function (el) {
    var w = personById(el.getAttribute('data-id'));
    if (!w) { toast('연락처 정보를 찾지 못했어요.<br>다시 시도해 주세요.'); return; }
    downloadVcard(w);
  },
  pmonth: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10);
    state.ui.pMonth = shiftMonth(state.ui.pMonth || todayKey().slice(0, 7), d);
    var block = $('#attBlock');
    var q = personById(state.ui.personOpen || '');
    if (!q && el.closest) {
      var sheet = el.closest('.sheet');
      var idEl = sheet ? sheet.querySelector('[data-act="savePerson"]') : null;
      if (idEl) { q = personById(idEl.getAttribute('data-id')); }
    }
    if (block && q) { block.innerHTML = attBlockHTML(q, block.getAttribute('data-scope') || 'me'); }
  },
  addCert: function () {
    var list = $('#certList');
    if (!list) { return; }
    var div = document.createElement('div');
    div.className = 'cert-row';
    div.innerHTML = '<label class="chk"><input type="checkbox" class="cert-on" checked>' +
      '<input class="cert-name" placeholder="자격 이름"></label>' +
      '<input class="cert-exp" type="date">' +
      '<button class="cert-x" data-act="delCert">✕</button>';
    list.appendChild(div);
    var inp = div.querySelector('.cert-name');
    if (inp) { inp.focus(); }
  },
  certExpAdd: function (el) {
    var row = el.closest ? el.closest('.cert-row') : null;
    if (!row) { return; }
    var inp = document.createElement('input');
    inp.className = 'cert-exp';
    inp.type = 'date';
    row.replaceChild(inp, el);
    inp.focus();
  },
  delCert: function (el) {
    var row = el.closest ? el.closest('.cert-row') : null;
    if (row) { row.parentNode.removeChild(row); }
  },
  injury: function (el) {
    var v = el.getAttribute('data-v');
    var seg = $('#injurySeg');
    var fields = $('#injuryFields');
    if (!seg || !fields) { return; }
    $$('#injurySeg button').forEach(function (b) { b.classList.remove('on'); });
    el.classList.add('on');
    if (v === 'yes') { fields.classList.remove('hide'); } else { fields.classList.add('hide'); }
  },
  savePerson: function (el) {
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    var nameEl = $('#pf_name');
    if (nameEl && nameEl.value.trim()) { p.name = nameEl.value.trim(); }
    p.birth = $('#pf_birth').value;
    p.phone = $('#pf_phone').value.trim();
    p.job = $('#pf_job').value.trim() || p.job;
    var newTeam = $('#pf_team').value || null;
    var oldTeam = p.teamId;
    p.teamId = newTeam;
    if (oldTeam !== newTeam) {
      var ot = teamById(oldTeam);
      if (ot && ot.leaderId === p.id) {
        ot.leaderId = null;
        p.role = 'worker';
        apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(ot.id), body: { leader_id: null }, prefer: 'return=minimal', label: '반장 해제' });
      }
    }
    if (isAdminView() && $('#pf_price')) { p.price = Math.max(0, num($('#pf_price').value)); }
    if ($('#pf_tin') || $('#pf_tout')) {
      var err = applyAttTime(p, $('#pf_tin') ? $('#pf_tin').value : '', $('#pf_tout') ? $('#pf_tout').value : '');
      if (err) { toast(err + '<br>다시 확인해 주세요.'); }
      else { saveAttendance(p, todayKey(), '출퇴근 시간 수정'); }
    }
    p.certs = $$('#certList .cert-row').map(function (row) {
      var onEl = row.querySelector('.cert-on');
      var nameInp = row.querySelector('.cert-name');
      var label = row.querySelector('.cert-label');
      var expEl = row.querySelector('.cert-exp');
      var nm = nameInp ? nameInp.value.trim() : (label ? label.textContent.trim() : '');
      return { name: nm, on: onEl ? onEl.checked : false, exp: (expEl ? expEl.value : ''), custom: !!nameInp };
    }).filter(function (c) { return !!c.name; });
    var injFields = $('#injuryFields');
    p.injury = {
      has: injFields ? !injFields.classList.contains('hide') : false,
      date: $('#pf_injdate') ? $('#pf_injdate').value : '',
      note: $('#pf_injnote') ? $('#pf_injnote').value.trim() : ''
    };
    p.memo = $('#pf_memo') ? $('#pf_memo').value : '';
    if ($('#pf_hire')) { p.hireDate = $('#pf_hire').value || ''; }

    var fields = {
      name: p.name, birth_date: p.birth || null, phone: p.phone || null, job_type: p.job || null,
      hire_date: p.hireDate || null,
      team_id: p.teamId, certs_json: p.certs,
      injury_has: !!p.injury.has, injury_date: p.injury.date || null,
      injury_note: p.injury.note || null, memo: p.memo || null
    };
    if (isAdminView()) { fields.daily_rate = p.price || null; fields.is_leader = (p.role === 'leader'); }
    patchWorker(p.id, fields, '인원 정보 저장');
    if (sessionRead() && sessionRead().personId === p.id) { sessionSave(p, state.role); }
    render();
    openPerson(p.id);
    toast(isAdminView() ? '저장됐어요 · 전체 평균단가 <b>' + won(overallAvg()) + '원</b>' : '저장됐어요');
  },
  toggleAdmin: function (el) {
    if (!isAdminView()) { toast('관리자만 권한을 바꿀 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    p.admin = !p.admin;
    patchWorker(p.id, { is_admin: p.admin }, '관리자 권한 변경');
    if (!canAdmin() && state.role === 'admin') { state.role = 'worker'; }
    render();
    openPerson(p.id);
    toast('<b>' + esc(p.name) + '</b> 님 관리자 권한을 ' + (p.admin ? '부여' : '해제') + '했어요');
  },
  toggleLeader: function (el) {
    if (!isAdminView()) { toast('관리자만 권한을 바꿀 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    var next = p.role !== 'leader';
    p.role = next ? 'leader' : 'worker';
    patchWorker(p.id, { is_leader: next }, '팀장 권한 변경');
    var t = teamById(p.teamId);
    if (t) {
      if (next && !t.leaderId) { t.leaderId = p.id; apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(t.id), body: { leader_id: p.id }, prefer: 'return=minimal', label: '팀장 지정' }); }
      else if (!next && t.leaderId === p.id) { t.leaderId = null; apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(t.id), body: { leader_id: null }, prefer: 'return=minimal', label: '팀장 해제' }); }
    }
    render();
    openPerson(p.id);
    toast('<b>' + esc(p.name) + '</b> 님 팀장 권한을 ' + (next ? '부여' : '해제') + '했어요' +
      (next ? '<br>상단 <b>팀장</b> 화면에서 현황·일보·일정·공수표를 쓸 수 있습니다' : ''));
  },
  toggleLifting: function (el) {
    if (!isAdminView()) { toast('관리자만 양중 권한을 바꿀 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    p.lifting = !p.lifting;
    patchWorker(p.id, { is_lifting: p.lifting }, '양중 권한 변경');
    if (!canLifting() && state.role === 'lifting') { state.role = 'worker'; }
    render();
    openPerson(p.id);
    toast('<b>' + esc(p.name) + '</b> 님 양중 권한을 ' + (p.lifting ? '부여' : '해제') + '했어요' +
      (p.lifting ? '<br>로그인 화면에서 <b>[양중]</b> 을 고르면 양중 화면으로 들어갑니다' : ''));
  },
  /* ----- 양중 권한 한 번에 주기 · 해제 (v51 · 2026-12-07) -----
     · 인원 목록 줄의 🏗️ 를 누르면 그 자리에서 바로 켜고 끈다 (상세를 열지 않는다)
     · [양중 권한 주기 · 해제] 시트에서 여러 명을 연달아 켜고 끈다 */
  liftQuickToggle: function (el) {
    if (!isAdminView()) { toast('관리자만 양중 권한을 바꿀 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    p.lifting = !p.lifting;
    patchWorker(p.id, { is_lifting: p.lifting }, '양중 권한 변경');
    if (!canLifting() && state.role === 'lifting') { state.role = 'worker'; }
    render();
    toast('<b>' + esc(p.name) + '</b> 님 양중 권한을 ' + (p.lifting ? '부여' : '해제') + '했어요');
  },
  liftRoleSheet: function () {
    if (!isAdminView()) { toast('관리자만 양중 권한을 바꿀 수 있습니다.'); return; }
    openLiftRoleSheet();
  },
  liftRoleToggle: function (el) {
    if (!isAdminView()) { toast('관리자만 양중 권한을 바꿀 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    p.lifting = !p.lifting;
    patchWorker(p.id, { is_lifting: p.lifting }, '양중 권한 변경');
    if (!canLifting() && state.role === 'lifting') { state.role = 'worker'; }
    var sb = $('#sheetBody');
    var st = sb ? sb.scrollTop : 0;
    render();
    openLiftRoleSheet();
    var sb2 = $('#sheetBody');
    if (sb2) { sb2.scrollTop = st; }
    toast('<b>' + esc(p.name) + '</b> 님 양중 권한을 ' + (p.lifting ? '부여' : '해제') + '했어요');
  },
  restore: function (el) {
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    p.status = 'active';
    p.resign = null;
    patchWorker(p.id, { status: 'active', resign_date: null, resign_reason: null }, '복직 처리');
    closeSheet();
    render();
    toast(p.name + ' 님을 복직 처리했어요' + (isAdminView() ? ' · 평균단가에 다시 포함됩니다' : ''));
  },
  /* ----- 관리자 : 인원 상세에서 바로 퇴사 처리 (2026-12-01 추가) · 기술인 퇴사 신청과 같은 규칙 ----- */
  adminResignAsk: function (el) {
    if (!isAdminView()) { toast('관리자만 퇴사 처리할 수 있습니다.'); return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p || p.status === 'resigned') { return; }
    if (me() && me().id === p.id) { toast('본인 계정은 여기서 퇴사 처리할 수 없습니다.<br>기술인 화면의 <b>퇴사 신청</b>을 써 주세요.'); return; }
    var paper = $('#rf_paper');
    var tbm = $('#rf_tbm');
    if (!paper || !tbm || !paper.checked || !tbm.checked) {
      toast('사직서 작성 및 TBM카드 반납 여부를 모두 체크해야 퇴사 처리가 가능합니다.');
      return;
    }
    var d = $('#rf_date') ? $('#rf_date').value : '';
    var reason = $('#rf_reason') ? $('#rf_reason').value : '개인사유(직접입력)';
    var etc = ($('#rf_etc') ? $('#rf_etc').value : '').trim();
    if (!d) { toast('퇴사일자를 선택해 주세요.'); return; }
    if (reason === '개인사유(직접입력)' && !etc) { toast('개인사유 내용을 적어 주세요.'); return; }
    state.ui.adminResign = { id: p.id, date: d, reason: reason, text: reason === '개인사유(직접입력)' ? etc : '' };
    confirmSheet('퇴사 처리할까요?',
      '<b>' + esc(p.name) + '</b> 님 · 퇴사일 <b>' + longDate(d) + '</b><br>사유 <b>' + esc(reason) + (etc ? ' · ' + esc(etc) : '') + '</b><br>' +
      '사직서 작성 <b>확인</b> · TBM카드 반납 <b>확인</b><br><br>' +
      '처리하면 출근 대상 · 조 편성 · 평균단가 계산에서 빠지고 <b>퇴사자 보관함</b>으로 이동합니다.<br>잘못 눌렀다면 인원 상세에서 <b>복직 처리</b>할 수 있습니다.',
      '퇴사 처리', 'adminResignDo', '', true);
  },
  adminResignDo: function () {
    var pr = state.ui.adminResign;
    state.ui.adminResign = null;
    if (!isAdminView()) { toast('관리자만 퇴사 처리할 수 있습니다.'); return; }
    if (!pr) { return; }
    var p = personById(pr.id);
    if (!p) { closeSheet(); return; }
    if (p.status === 'resigned') { closeSheet(); return; }
    p.status = 'resigned';
    p.resign = { date: pr.date, reason: pr.reason, text: pr.text };
    /* 퇴사일이 오늘이면 그 날 찍힌 근태만 지운다 (기술인 퇴사 신청과 같은 규칙 · 다른 날 기록은 그대로) */
    var hadAtt = pr.date === todayKey() && !!(p.attendance && p.attendance[pr.date]);
    if (hadAtt) { delete p.attendance[pr.date]; }
    patchWorker(p.id, {
      status: 'resigned', resign_date: pr.date,
      resign_reason: pr.reason + (pr.text ? ' · ' + pr.text : '')
    }, '퇴사 처리');
    if (hadAtt) { saveAttendance(p, pr.date, '퇴사 근태 삭제'); }
    closeSheet();
    render();
    toast('<b>' + esc(p.name) + '</b> 님을 <b>퇴사 처리</b>했어요 · ' + longDate(pr.date) +
      '<br>출근 대상 · 조 편성' + (isAdminView() ? ' · 평균단가' : '') + '에서 빠지고 퇴사자 보관함으로 옮겼습니다');
    setTimeout(function () { refresh(true); }, 900);
  },

  /* ----- 관리자 · 팀·조 ----- */
  newTeam: function () { if (!canManage()) { toast('관리자·팀장만 조를 만들 수 있습니다.'); return; } openNewTeam(); },
  createTeam: function () {
    if (!canManage()) { toast('관리자·팀장만 조를 만들 수 있습니다.'); return; }
    var name = ($('#teamName').value || '').trim();
    if (!name) { toast('조 이름을 입력해 주세요.'); return; }
    var dup = state.teams.filter(function (t) { return normTeam(t.name) === normTeam(name); })[0];
    if (dup) { toast('같은 이름의 조가 이미 있어요.'); return; }
    var t = insertTeam(name);
    state.teams.push(t);
    closeSheet();
    render();
    toast('<b>' + esc(name) + '</b> 조를 만들었어요 · 조원을 배정해 주세요');
  },
  /* ----- 조 이름 변경 · 조 삭제 (2026-12-01 추가) ----- */
  renameTeam: function (el) {
    if (!canManage()) { toast('관리자·팀장만 조 이름을 바꿀 수 있습니다.'); return; }
    openRenameTeam(el.getAttribute('data-team'));
  },
  renameTeamDo: function (el) {
    if (!canManage()) { toast('관리자·팀장만 조 이름을 바꿀 수 있습니다.'); return; }
    var t = teamById(el.getAttribute('data-team'));
    if (!t) { toast('조를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var name = (($('#tr_name') ? $('#tr_name').value : '') || '').trim();
    if (!name) { toast('조 이름을 입력해 주세요.'); return; }
    if (normTeam(name) === normTeam(t.name)) { closeSheet(); return; }
    var dup = state.teams.filter(function (x) { return x.id !== t.id && normTeam(x.name) === normTeam(name); })[0];
    if (dup) { toast('같은 이름의 조가 이미 있어요.'); return; }
    var old = t.name;
    t.name = name;
    renameTeamDb(t.id, name);
    closeSheet();
    render();
    toast('<b>' + esc(old) + '</b> → <b>' + esc(name) + '</b> 로 이름을 바꿨어요 · 조원은 그대로입니다');
    setTimeout(function () { refresh(true); }, 800);
  },
  /* ----- 작업일보 제외 조 (v50 · 2026-12-07) ----- */
  teamSkipReport: function (el) {
    if (!isAdminView()) { toast('관리자만 작업일보 제외를 바꿀 수 있습니다.'); return; }
    var t = teamById(el.getAttribute('data-team'));
    if (!t) { toast('조를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var skip = !t.skipReport;
    t.skipReport = skip;
    setTeamSkipReportDb([t.id], skip);
    render();
    toast('<b>' + esc(t.name) + '</b> 조를 ' + (skip
      ? '작업일보 <b>제외</b>로 바꿨어요<br>미제출 집계 · 전체 취합에서 빠집니다'
      : '다시 <b>제출 대상</b>으로 바꿨어요<br>오늘부터 미제출에 잡힙니다'));
  },
  teamSkipSheet: function () {
    if (!isAdminView()) { toast('관리자만 작업일보 제외를 바꿀 수 있습니다.'); return; }
    state.ui.skipDraft = null;
    openTeamSkipSheet();
  },
  teamSkipToggle: function (el) {
    if (!isAdminView()) { return; }
    var id = el.getAttribute('data-team');
    var draft = Array.isArray(state.ui.skipDraft) ? state.ui.skipDraft : [];
    var i = draft.indexOf(id);
    if (i >= 0) { draft.splice(i, 1); } else { draft.push(id); }
    state.ui.skipDraft = draft;
    openTeamSkipSheet();
  },
  teamSkipCancel: function () { state.ui.skipDraft = null; closeSheet(); },
  teamSkipSave: function () {
    if (!isAdminView()) { toast('관리자만 작업일보 제외를 바꿀 수 있습니다.'); return; }
    var draft = Array.isArray(state.ui.skipDraft) ? state.ui.skipDraft : [];
    var toSkip = [], toKeep = [];
    state.teams.forEach(function (t) {
      var want = draft.indexOf(t.id) >= 0;
      if (want === !!t.skipReport) { return; }
      (want ? toSkip : toKeep).push(t.id);
    });
    state.ui.skipDraft = null;
    if (!toSkip.length && !toKeep.length) {
      closeSheet();
      toast('바뀐 조가 없어요 · 그대로 두었습니다');
      return;
    }
    toSkip.forEach(function (id) { var t = teamById(id); if (t) { t.skipReport = true; } });
    toKeep.forEach(function (id) { var t = teamById(id); if (t) { t.skipReport = false; } });
    setTeamSkipReportDb(toSkip, true);
    setTeamSkipReportDb(toKeep, false);
    closeSheet();
    render();
    toast((toSkip.length ? '<b>' + toSkip.length + '조</b>를 일보 <b>제외</b>' : '') +
      (toSkip.length && toKeep.length ? ' · ' : '') +
      (toKeep.length ? '<b>' + toKeep.length + '조</b>를 <b>제출 대상</b>' : '') + '으로 바꿨어요');
  },
  askDeleteTeam: function (el) {
    if (!isAdminView()) { toast('관리자는 조를 삭제할 수 있습니다.'); return; }
    var t = teamById(el.getAttribute('data-team'));
    if (!t) { toast('조를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var mem = teamMembers(t.id);
    var leaders = mem.filter(function (m) { return m.role === 'leader'; });
    confirmSheet('조를 삭제할까요?',
      '<b>' + esc(t.name) + '</b> · 조원 <b>' + mem.length + '명</b>' +
      (leaders.length ? ' (반장 ' + esc(leaders[0].name) + ')' : '') + '<br><br>' +
      '조원은 <b>삭제되지 않고</b> 미배정으로 바뀝니다.<br>출근 · 근태 · 휴무 · 공수 기록은 그대로 남습니다.',
      '조 삭제', 'deleteTeamDo', 'data-team="' + t.id + '"', true);
  },
  deleteTeamDo: function (el) {
    if (!isAdminView()) { toast('관리자는 조를 삭제할 수 있습니다.'); return; }
    var t = teamById(el.getAttribute('data-team'));
    if (!t) { closeSheet(); return; }
    var mem = teamMembers(t.id);
    /* ① 조원 전원을 미배정으로 (workers.team_id = null) — 행은 지우지 않는다 */
    state.people.filter(function (m) { return m.teamId === t.id; }).forEach(function (m) {
      var wasLeader = m.role === 'leader';
      m.teamId = null;
      if (wasLeader) { m.role = 'worker'; }
      patchWorker(m.id, wasLeader ? { team_id: null, is_leader: false } : { team_id: null }, '조 삭제 · 미배정');
    });
    clearTeamMembersDb(t.id);
    /* ② teams 행 삭제 */
    deleteTeamDb(t.id);
    state.teams = state.teams.filter(function (x) { return x.id !== t.id; });
    closeSheet();
    render();
    toast('<b>' + esc(t.name) + '</b> 조를 삭제했어요<br>조원 ' + mem.length + '명은 <b>미배정</b>으로 바꿨습니다');
    setTimeout(function () { refresh(true); }, 900);
  },
  moveMember: function (el) { if (!canManage()) { return; } openMoveMember(el.getAttribute('data-id')); },
  setTeam: function (el) {
    if (!canManage()) { return; }
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    var tid = el.getAttribute('data-team') || null;
    var old = teamById(p.teamId);
    var wasLeader = p.role === 'leader';
    if (old && old.leaderId === p.id) {
      old.leaderId = null;
      p.role = 'worker';
      wasLeader = false;
      apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(old.id), body: { leader_id: null }, prefer: 'return=minimal', label: '반장 해제' });
    }
    p.teamId = tid;
    var nt = teamById(tid);
    if (nt && !nt.leaderId && p.role === 'leader') { nt.leaderId = p.id; }
    patchWorker(p.id, { team_id: tid, is_leader: p.role === 'leader' }, '조 이동');
    closeSheet();
    render();
    toast(p.name + ' 님을 <b>' + teamLabel(tid) + '</b>(으)로 옮겼어요');
  },
  addMembers: function (el) { if (!canManage()) { return; } openAddMembers(el.getAttribute('data-team')); },
  applyAddMembers: function (el) {
    if (!canManage()) { return; }
    var tid = el.getAttribute('data-team');
    var ids = $$('.addchk').filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-id'); });
    ids.forEach(function (id) {
      var p = personById(id);
      if (!p) { return; }
      var old = teamById(p.teamId);
      if (old && old.leaderId === p.id) {
        old.leaderId = null;
        p.role = 'worker';
        apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(old.id), body: { leader_id: null }, prefer: 'return=minimal', label: '반장 해제' });
      }
      p.teamId = tid;
      patchWorker(p.id, { team_id: tid, is_leader: p.role === 'leader' }, '조 이동');
    });
    closeSheet();
    render();
    toast(ids.length + '명을 <b>' + teamLabel(tid) + '</b>(으)로 옮겼어요');
  },
  changeLeader: function (el) { if (!canManage()) { return; } openChangeLeader(el.getAttribute('data-team')); },
  setLeader: function (el) {
    if (!canManage()) { toast('관리자·팀장만 팀장을 바꿀 수 있습니다.'); return; }
    var tid = el.getAttribute('data-team');
    var pid = el.getAttribute('data-id');
    var t = teamById(tid);
    var p = personById(pid);
    if (!t || !p) { return; }
    var prev = personById(t.leaderId);
    if (prev && prev.id !== p.id && prev.status !== 'resigned') {
      prev.role = 'worker';
      patchWorker(prev.id, { is_leader: false }, '반장 해제');
    }
    t.leaderId = p.id;
    p.role = 'leader';
    p.teamId = tid;
    apiWrite({ m: 'PATCH', path: '/rest/v1/teams?id=' + sbEq(t.id), body: { leader_id: p.id }, prefer: 'return=minimal', label: '반장 지정' });
    patchWorker(p.id, { is_leader: true, team_id: tid }, '반장 지정');
    closeSheet();
    render();
    toast('<b>' + esc(p.name) + '</b> 님을 ' + esc(t.name) + ' 반장으로 지정했어요');
  },
  bulkOpen: function () { if (!isAdminView()) { toast('관리자만 명단을 일괄 등록할 수 있습니다.'); return; } openBulk(); },
  pastAttOpen: function () { openPastAtt(); },
  pastAttSave: function () { pastAttSave(); },
  personAdd: function () { openPersonAdd(); },
  personAddSubmit: function () { personAddSubmit(); },
  bulkClear: function () {
    var ta = $('#bulkText');
    if (ta) { ta.value = ''; }
  },
  bulkApply: function () {
    if (!isAdminView()) { toast('관리자만 명단을 일괄 등록할 수 있습니다.'); return; }
    var ta = $('#bulkText');
    if (!ta) { return; }
    var parsed = parseRoster(ta.value);
    if (!parsed.rows.length) { toast('등록할 명단을 확인해 주세요.<br>이름 · 직종 · 생년월일 · 단가 · 조 순서입니다.'); return; }
    var newTeams = 0, added = 0;
    parsed.rows.forEach(function (r) {
      var tid = null;
      if (r.team) {
        var found = state.teams.filter(function (t) { return normTeam(t.name) === normTeam(r.team); })[0];
        if (!found) {
          found = insertTeam(r.team);
          state.teams.push(found);
          newTeams++;
        }
        tid = found.id;
      }
      var np = {
        id: uuid(), name: r.name, job: r.job || '배관공', birth: r.birth || '', phone: r.phone || '',
        price: r.price || 0, teamId: tid, role: 'worker', admin: false, status: 'active', resign: null,
        attendance: {}, leaves: [], certs: defaultCerts(),
        injury: { has: false, date: '', note: '' }, memo: ''
      };
      state.people.push(np);
      insertWorker(np, '명단 일괄 등록');
      added++;
    });
    closeSheet();
    render();
    toast('<b>' + added + '명</b> 등록 완료' + (newTeams ? ' · 새 조 ' + newTeams + '개 자동 생성' : '') +
      (isAdminView() ? '<br>전체 평균단가 <b>' + won(overallAvg()) + '원</b>으로 다시 계산됐어요' : '') +
      (parsed.rows.some(function (r) { return !r.birth; }) ? '<br>생년월일이 비었거나 형식이 다른 줄은 직접 확인해 주세요.' : ''));
  },

  /* ----- 관리자 · 작업일보함 ----- */
  repPrev: function () {
    state.ui.reportDate = addDays(state.ui.reportDate || todayKey(), -1);
    render();
  },
  repNext: function () {
    state.ui.reportDate = addDays(state.ui.reportDate || todayKey(), 1);
    render();
  },
  reportDetail: function (el) { openReportDetail(el.getAttribute('data-id')); },
  teamReport: function (el) {
    openTeamReportSheet(el.getAttribute('data-team'), el.getAttribute('data-date'));
  },
  repCopy: function (el) {
    var r = state.reports.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!r) { toast('작업일보를 찾지 못했어요.'); return; }
    var text = composeTeamReportText(r, teamById(r.teamId));
    copyText(text, function (ok) {
      toast(ok ? '작업일보를 복사했어요 · 카톡에 붙여넣기 하세요' : '복사가 막혔어요 · 아래 내용을 길게 눌러 복사해 주세요');
    });
  },
  digestAll: function (el) {
    var date = el.getAttribute('data-date') || todayKey();
    var text = composeDailyDigest(date);
    copyText(text, function (ok) {
      toast(ok ? '전체 일보를 복사했어요' : '복사가 막혔어요 · 미리보기에서 직접 복사해 주세요');
    });
    openDigest(date);
  },
  digestCopy: function (el) {
    var date = el.getAttribute('data-date') || todayKey();
    copyText(composeDailyDigest(date), function (ok) {
      toast(ok ? '전체 일보를 복사했어요' : '복사가 막혔어요 · 아래 내용을 길게 눌러 복사해 주세요');
    });
  },
  myGsMonth: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10);
    state.ui.myGsMonth = shiftMonth(myGsMonthKey(), d);
    var box = $('#myGsBox');
    var p = me();
    if (box && p) { box.innerHTML = myGsCalHTML(p); }
  },
  myGsPick: function (el) { openMyGsEdit(el.getAttribute('data-date')); },
  myGsBack: function () { openMyGsCal(); },
  myGsDelete: function (el) {
    var p = me();
    if (!p) { return; }
    var d = el.getAttribute('data-date') || ($('#mg_date') ? $('#mg_date').value : '') || todayKey();
    p.attendance = p.attendance || {};
    delete p.attendance[d];
    state.ui.myGsMonth = d.slice(0, 7);
    saveAttendance(p, d, '내 근태 삭제');
    openMyGsCal();
    toast(longDate(d) + ' 공수 기록을 지었습니다');
  },
  mgPreset: function (el) {
    if ($('#mg_in')) { $('#mg_in').value = el.getAttribute('data-in'); }
    if ($('#mg_out')) { $('#mg_out').value = el.getAttribute('data-out'); }
    mgPreview();
  },
  myGsSave: function () {
    var p = me();
    if (!p) { return; }
    var d = ($('#mg_date') ? $('#mg_date').value : '') || todayKey();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('날짜를 선택해 주세요.'); return; }
    var iv = $('#mg_in') ? $('#mg_in').value : '';
    var ov = $('#mg_out') ? $('#mg_out').value : '';
    var err = applyAttTime(p, iv, ov, d);
    if (err) { toast(err + '<br>다시 확인해 주세요.'); return; }
    saveAttendance(p, d, '내 근태 저장');
    state.ui.myGsMonth = d.slice(0, 7);
    openMyGsCal();
    var a = p.attendance[d];
    toast(longDate(d) + ' 근태 저장 완료 · <b>' + fmtGs(a ? gongsuOf(a) : 0) + '공수</b>' +
      (d > todayKey() ? '<br>미래 날짜 · 본인 공수표에만 합산됩니다' : ''));
  },
  pfPreset: function (el) {
    if ($('#pf_tin')) { $('#pf_tin').value = el.getAttribute('data-in'); }
    if ($('#pf_tout')) { $('#pf_tout').value = el.getAttribute('data-out'); }
    var tp = el.getAttribute('data-type');
    if (tp && $('#pf_type')) { $('#pf_type').value = tp; }
    pfAttPreview();
  },
  saveAttTimes: function (el) {
    var p = personById(el.getAttribute('data-id'));
    if (!p) { return; }
    if (!canManage()) { toast('관리자·팀장만 근태를 수정할 수 있습니다.'); return; }
    var d = ($('#pf_adate') ? $('#pf_adate').value : '') || todayKey();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('날짜를 선택해 주세요.'); return; }
    if (d > todayKey()) { toast('미래 날짜는 공수를 넣을 수 없습니다.<br>오늘까지만 입력할 수 있어요.'); return; }
    var iv = $('#pf_tin') ? $('#pf_tin').value : '';
    var ov = $('#pf_tout') ? $('#pf_tout').value : '';
    var tpSel = $('#pf_type') ? $('#pf_type').value : '';
    if ((tpSel === 'support' || tpSel === 'shop') && (!iv || !ov)) {
      var wtDef = WORK_TIME_DEFAULT[tpSel];
      iv = iv || wtDef.in; ov = ov || wtDef.out;
    }
    if (tpSel === 'edu') { iv = ''; ov = ''; }   /* 교육중 — 현장 출퇴근 없음 (v33) */
    var err = applyAttTime(p, iv, ov, d, tpSel);
    if (err) { toast(err + '<br>다시 확인해 주세요.'); return; }
    saveAttendance(p, d, tpSel === 'edu' ? '교육중 지정' : '출퇴근 시간 수정');
    var sb = $('#sheetBody');
    var keep = sb ? sb.scrollTop : 0;
    p.attendance = p.attendance || {};
    render();
    openPerson(p.id);
    if (sb) { sb.scrollTop = keep; }
    var a = p.attendance[d];
    if (tpSel === 'edu') {
      toast('<b>' + esc(p.name) + '</b> 님 ' + longDate(d) + ' <b>교육중</b>으로 저장<br>현장 공수 0 · <b>총원·출력·미출근에서 빠집니다</b>');
    } else {
      attSavedToast(a ? fmtGs(gongsuOf(a)) : '0', d, !!leaveOn(p, d));
    }
  },

  /* ----- 작업일보 (기술인) ----- */
  loadPrev: function () {
    var p = me();
    var tid = p ? p.teamId : null;
    var prev = state.reports.filter(function (r) { return r.teamId === tid && r.date < todayKey(); })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    if (!prev) { toast('불러올 이전 작업일보가 없어요.'); return; }
    var d = ensureDraft(tid);
    var ex = reportExcludedIds(tid, todayKey());
    d.memberIds = state.people.filter(function (q) {
      return (prev.memberNames || []).indexOf(q.name) >= 0 && ex.indexOf(q.id) < 0;
    }).map(function (q) { return q.id; });
    d.location = prev.location;
    d.timeFrom = prev.timeFrom;
    d.timeTo = prev.timeTo;
    render();
    toast(longDate(prev.date) + ' 명단 ' + d.memberIds.length + '명을 불러왔어요' +
      (ex.length ? '<br>휴무자 · 교육중 ' + ex.length + '명은 자동으로 뺐습니다' : ''));
  },
  loadPrevReport: function () {
    var p = me();
    var tid = p ? p.teamId : null;
    var pick = function (list) {
      return list.sort(function (a, b) {
        if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
        return (a.submittedAt || '') < (b.submittedAt || '') ? 1 : -1;
      })[0];
    };
    /* 1순위: 같은 조의 가장 최근 일보 · 2순위: 본인이 쓴 가장 최근 일보 */
    var prev = pick(state.reports.filter(function (r) { return r.teamId === tid && r.date <= todayKey(); }));
    if (!prev && p) {
      prev = pick(state.reports.filter(function (r) { return r.authorName === p.name && r.date <= todayKey(); }));
    }
    if (!prev) { toast('불러올 이전 작업일보가 없습니다.'); return; }
    var d = ensureDraft(tid);
    d.location = prev.location || d.location;
    d.timeFrom = prev.timeFrom || d.timeFrom;
    d.timeTo = prev.timeTo || d.timeTo;
    d.content = prev.content || d.content;
    d.note = prev.note || '';
    if (!d.memberIds.length) {
      var ex = reportExcludedIds(tid, todayKey());
      d.memberIds = state.people.filter(function (q) {
        return (prev.memberNames || []).indexOf(q.name) >= 0 && ex.indexOf(q.id) < 0;
      }).map(function (q) { return q.id; });
    }
    render();
    toast(longDate(prev.date) + ' 작업일보를 불러왔어요<br>위치 · 시간 · 작업내용 · 특이사항을 채웠습니다');
  },
  draftAdd: function () { openDraftPicker(); },
  draftToggle: function (el) {
    var id = el.getAttribute('data-id');
    var p = me();
    var d = ensureDraft(p ? p.teamId : null);
    var i = d.memberIds.indexOf(id);
    if (i >= 0) { d.memberIds.splice(i, 1); } else { d.memberIds.push(id); }
    render();
    openDraftPicker();
  },
  draftRemove: function (el) {
    var id = el.getAttribute('data-id');
    var p = me();
    var d = ensureDraft(p ? p.teamId : null);
    var i = d.memberIds.indexOf(id);
    if (i >= 0) { d.memberIds.splice(i, 1); }
    render();
  },
  submitReport: function () {
    var p = me();
    var tid = p.teamId;
    var d = ensureDraft(tid);
    var loc = ($('[data-draft="location"]') ? $('[data-draft="location"]').value : d.location || '').trim();
    if (!loc) { toast('작업위치를 입력해 주세요.'); return; }
    /* 휴무(반려 제외) · 교육중 인원은 제출할 때도 작업 인원에서 뺄다 (v40) */
    var exIds = reportExcludedIds(tid, todayKey());
    var ids = d.memberIds.filter(function (id) { return exIds.indexOf(id) < 0; });
    if (!ids.length) {
      toast('작업자 명단을 한 명 이상 넣어 주세요.' +
        (exIds.length ? '<br>휴무자 · 교육중 ' + exIds.length + '명은 자동으로 빠집니다.' : ''));
      return;
    }
    var noteEl = $('#repNote');
    var noteVal = noteEl ? noteEl.value.trim() : (d.note || '');
    var contentEl = $('[data-draft="content"]');
    var contentVal = contentEl ? contentEl.value : d.content;
    /* 작업내용 빈칸 제출 막기 (v46) */
    if (!String(contentVal == null ? '' : contentVal).trim()) {
      toast('작업내용을 적어 주세요.');
      if (contentEl) { try { contentEl.focus(); } catch (e) { /* noop */ } }
      return;
    }
    var editingId = d.editingId || null;
    var orig = editingId ? state.reports.filter(function (r) { return r.id === editingId; })[0] : null;
    var names = ids.map(function (id) { var q = personById(id); return q ? q.name : ''; }).filter(Boolean);
    var rep = {
      id: editingId || uuid(), teamId: tid,
      teamName: teamById(tid) ? teamById(tid).name : null,
      date: todayKey(),
      authorName: orig ? orig.authorName : p.name,
      authorId: orig ? (orig.authorId || '') : p.id,
      authorRole: '기술인',
      memberIds: ids.slice(), memberNames: names,
      location: loc, timeFrom: d.timeFrom || '08:00', timeTo: d.timeTo || '17:00',
      content: contentVal, note: noteVal, submittedAt: orig ? orig.submittedAt : nowHM(),
      updatedAt: editingId ? nowHM() : '', updatedBy: editingId ? p.name : ''
    };
    if (editingId) {
      patchReport(rep);
      state.reports = state.reports.map(function (r) { return r.id === editingId ? rep : r; });
    } else {
      insertReport(rep);
      var old = findReport(tid, todayKey());
      if (old) { state.reports = state.reports.filter(function (r) { return r.id !== old.id; }); }
      state.reports.push(rep);
    }
    state.ui.reportRewrite = null;
    state.draft = null;
    render();
    toast((editingId ? '작업일보 <b>수정 완료</b>' : '작업일보 제출 완료') + ' · ' + rep.submittedAt +
      '<br>' + (editingId ? '관리자 작업일보함에도 바로 반영됐어요' : '관리자 작업일보함에 등록됐어요') +
      (exIds.length ? '<br>휴무자 · 교육중 ' + exIds.length + '명은 작업 인원에서 뺐습니다' : ''));
  },
  reportRewrite: function () {
    var p = me();
    var tid = p ? p.teamId : null;
    var rep = findReport(tid, todayKey());
    if (!rep) { return; }
    if (!canEditReport(rep, p)) { toast('작성한 사람만 수정할 수 있어요.'); return; }
    var d = ensureDraft(tid);
    var ex = reportExcludedIds(tid, todayKey());
    d.memberIds = (rep.memberIds || []).filter(function (id) { return ex.indexOf(id) < 0; });
    d.location = rep.location;
    d.timeFrom = rep.timeFrom;
    d.timeTo = rep.timeTo;
    d.content = rep.content;
    d.note = rep.note || '';
    d.editingId = rep.id;
    state.ui.reportRewrite = rep.id;
    render();
    toast('수정할 수 있게 열었어요. 고친 뒤 <b>수정 저장</b>을 눌러 주세요.' +
      (ex.length ? '<br>휴무자 · 교육중 ' + ex.length + '명은 명단에서 뺐습니다' : ''));
  },

  pollExpand: function (el) {
    state.ui.pollExpand = el.getAttribute('data-id') || '';
    render();
  },
  /* ----- 관리자 · 토요일 조사 ----- */
  newPoll: function () { if (!isAdminView()) { toast('관리자만 조사를 올릴 수 있습니다.'); return; } openNewPoll(); },
  createPoll: function () {
    if (!isAdminView()) { toast('관리자만 조사를 올릴 수 있습니다.'); return; }
    var title = ($('#pollTitle').value || '').trim();
    var dl = ($('#pollDeadline').value || '').trim();
    var wantPush = !!($('#poll_push') && $('#poll_push').checked);
    if (!title) { toast('공지 제목을 입력해 주세요.'); return; }
    var iso = dl ? (dl.length === 16 ? dl + ':00+09:00' : dl) : null;
    var poll = {
      id: uuid(), title: title, satKey: nextSaturday(), deadline: iso || '',
      open: true, createdAt: todayKey(), votes: {}
    };
    state.polls.unshift(poll);
    state.ui.pollExpand = '';
    closeSheet();
    render();
    insertPollDb(poll);
    toast('토요일 출근 여부 공지를 올렸어요<br>기술인 화면에 예 / 아니오 버튼이 생겼습니다');
    if (wantPush) {
      openPushBroadcast('poll', poll.id, '[토요일 출근 조사] ' + title,
        '토요일 출근 여부를 앱에서 예 / 아니오로 응답해 주세요.');
    }
  },
  closePoll: function (el) {
    var id = el.getAttribute('data-id');
    var poll = state.polls.filter(function (p) { return p.id === id; })[0];
    if (poll) { poll.open = false; }
    state.ui.pollExpand = '';
    closePollDb(id);
    render();
    toast('응답을 마감했어요');
  },
  pollDetail: function (el) { openPollDetail(el.getAttribute('data-id')); },
  pollAdmin: function (el) { openPollAdmin(el.getAttribute('data-id')); },
  pollSetVote: function (el) {
    if (!canManage()) { toast('관리자·팀장만 바꿀 수 있습니다.'); return; }
    var id = el.getAttribute('data-id'), wid = el.getAttribute('data-wid'), v = el.getAttribute('data-v');
    var poll = state.polls.filter(function (x) { return x.id === id; })[0];
    if (!poll || !wid || (v !== 'yes' && v !== 'no')) { return; }
    poll.votes[wid] = v;
    saveVote(poll.id, wid, v);
    var sb = $('#sheetBody');
    var keep = sb ? sb.scrollTop : 0;
    render();
    openPollAdmin(poll.id);
    var sb2 = $('#sheetBody');
    if (sb2) { sb2.scrollTop = keep; }
    var wp = personById(wid);
    toast((wp ? esc(wp.name) : '인원') + ' · <b>' + (v === 'yes' ? '출근' : '미출근') + '</b>으로 바꿨어요');
  },

  /* ----- 현장 자료 PDF / 공지 ----- */
  openPdf: function (el) { openPdf(el.getAttribute('data-id')); },
  pdfPreviewToggle: function (el) {
    pdfPreviewOpen = !pdfPreviewOpen;
    openPdf(el.getAttribute('data-id'), true);
  },
  delPdf: function (el) {
    var id = el.getAttribute('data-id');
    var f = pdfById(id);
    confirmSheet('PDF를 삭제할까요?',
      '<b>' + esc(f ? f.name : 'PDF') + '</b><br>삭제하면 기술인 화면에서도 바로 사라집니다.',
      '삭제', 'doDelPdf', 'data-id="' + id + '"');
  },
  doDelPdf: function (el) {
    var id = el.getAttribute('data-id');
    var f = pdfById(id);
    ['risk', 'spec'].forEach(function (c) {
      state.docs[c] = (state.docs[c] || []).filter(function (x) { return x.id !== id; });
    });
    deleteDocument(id);
    if (f && f.path) { storageRemove(f.path); }
    closeSheet();
    render();
    toast('PDF를 삭제했어요');
  },

  /* ----- 📚 자료실 (v40) ----- */
  resCat: function (el) {
    state.ui.resCat = el.getAttribute('data-cat') || 'all';
    render();
  },
  resCatAdd: function () { openResCatEdit(''); },
  resCatIcon: function (el) {
    var ic = el.getAttribute('data-ic') || '📁';
    state.ui.resCatIcon = ic;
    Array.prototype.forEach.call(document.querySelectorAll('.rc-ic'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-ic') === ic);
    });
  },
  resCatSave: function () {
    if (!canManageResources()) { toast('관리자·팀장만 분류를 바꿀 수 있습니다.'); return; }
    var key = resCatEditKey || '';
    var label = (($('#rc_label') ? $('#rc_label').value : '') || '').replace(/\s+/g, ' ').trim();
    var ic = state.ui.resCatIcon || '📁';
    if (!label) { toast('분류 이름을 적어 주세요.'); return; }
    if (label.length > 10) { toast('분류 이름은 10자까지 가능합니다.'); return; }
    var list = resCatList();
    var dup = list.filter(function (c) { return c.key !== key && c.label === label; })[0];
    if (dup) { toast('같은 이름의 분류가 이미 있어요 · <b>' + esc(label) + '</b>'); return; }
    if (!key) {
      var maxNo = 0;
      list.forEach(function (c) { if ((c.sortOrder || 0) > maxNo) { maxNo = c.sortOrder || 0; } });
      var it = { id: uuid(), key: 'c' + Date.now().toString(36), label: label, ic: ic, sortOrder: maxNo + 1 };
      state.resCats = list.concat([it]);
      state.ui.resCat = it.key;
      apiWrite({
        m: 'POST', path: '/rest/v1/resource_categories', prefer: 'return=representation', label: '자료실 분류 추가',
        body: { id: it.id, key: it.key, label: it.label, icon: it.ic, sort_order: it.sortOrder }
      });
      closeSheet();
      render();
      toast('📚 <b>' + esc(label) + '</b> 분류를 만들었어요 · 기술인 화면에도 바로 보입니다');
      return;
    }
    var c = list.filter(function (x) { return x.key === key; })[0];
    if (!c) { closeSheet(); return; }
    var oldLabel = c.label;
    c.label = label; c.ic = ic;
    apiWrite({
      m: 'PATCH', path: '/rest/v1/resource_categories?key=' + sbEq(key), prefer: 'return=minimal',
      label: '자료실 분류 이름 변경', body: { label: label, icon: ic }
    });
    closeSheet();
    render();
    toast('<b>' + esc(oldLabel) + '</b> → <b>' + esc(label) + '</b> 로 바꿨어요 · 기술인 화면에도 바로 반영됩니다');
  },
  resCatDel: function () {
    if (!canManageResources()) { toast('관리자·팀장만 분류를 삭제할 수 있습니다.'); return; }
    var key = resCatEditKey || '';
    var list = resCatList();
    if (list.length <= 1) { toast('분류는 최소 1개는 남겨야 합니다.'); return; }
    var c = list.filter(function (x) { return x.key === key; })[0];
    if (!c) { return; }
    var used = state.resources.filter(function (r) { return r.category === key; });
    var others = list.filter(function (x) { return x.key !== key; });
    var body = '<b>' + esc(c.label) + '</b> 분류를 지웁니다.' +
      (used.length
        ? '<br>이 분류에 자료 <b>' + used.length + '건</b>이 있습니다. 지우기 전에 옮길 분류를 골라 주세요.' +
        '<label class="field" style="margin-top:10px"><span>자료를 옮길 분류</span><select id="rc_move">' +
        others.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(x.ic) + ' ' + esc(x.label) + '</option>'; }).join('') +
        '</select></label>'
        : '<br>이 분류에는 자료가 없습니다. 지우면 분류 칩에서 사라집니다.');
    confirmSheet('분류를 삭제할까요?', body,
      '삭제', 'resCatDelDo', 'data-key="' + esc(key) + '" data-label="' + esc(c.label) + '"', true);
  },
  resCatDelDo: function (el) {
    if (!canManageResources()) { return; }
    var key = el.getAttribute('data-key');
    var label = el.getAttribute('data-label') || key;
    var used = state.resources.filter(function (r) { return r.category === key; });
    var move = ($('#rc_move') ? $('#rc_move').value : '');
    if (used.length) {
      if (!move) { toast('자료를 옮길 분류를 골라 주세요.'); return; }
      used.forEach(function (r) { r.category = move; });
      apiWrite({
        m: 'PATCH', path: '/rest/v1/site_resources?category=' + sbEq(key), prefer: 'return=minimal',
        label: '자료 분류 옮기기', body: { category: move }
      });
    }
    state.resCats = resCatList().filter(function (x) { return x.key !== key; });
    if (state.ui.resCat === key) { state.ui.resCat = 'all'; }
    apiWrite({
      m: 'DELETE', path: '/rest/v1/resource_categories?key=' + sbEq(key), prefer: 'return=minimal',
      label: '자료실 분류 삭제'
    });
    closeSheet();
    render();
    toast('<b>' + esc(label) + '</b> 분류를 삭제했어요' + (used.length ? ' · 자료 ' + used.length + '건은 옮겨 두었습니다' : ''));
  },
  resOpen: function (el) { openResource(el.getAttribute('data-id')); },
  /* 꾹 누른 자료 카드의 이름(제목) 저장 (v44) */
  resTitleSave: function (el) {
    if (!canManageResources()) { toast('관리자·팀장만 자료 이름을 바꿀 수 있습니다.'); return; }
    var id = el.getAttribute('data-id') || resTitleEditId;
    var r = state.resources.filter(function (x) { return x.id === id; })[0];
    if (!r) { closeSheet(); toast('그 자료를 찾지 못했어요 · 새로고침 후 다시 시도해 주세요.'); return; }
    var title = (($('#rt_title') ? $('#rt_title').value : '') || '').replace(/\s+/g, ' ').trim();
    if (!title) { toast('자료 이름을 적어 주세요.'); return; }
    if (title === r.title) { closeSheet(); return; }
    var old = r.title;
    r.title = title;
    renameResourceDb(id, title);
    closeSheet();
    render();
    toast('<b>' + esc(old) + '</b> → <b>' + esc(title) + '</b> 로 바꿨어요 · 기술인 화면에도 바로 반영됩니다');
  },
  resNew: function () { openResourceNew(); },
  resSave: function () {
    if (!canManageResources()) { toast('관리자·팀장만 자료를 올릴 수 있습니다.'); return; }
    var typed = ($('#rs_title') ? $('#rs_title').value : '').replace(/\s+/g, ' ').trim();
    var cat = ($('#rs_cat') ? $('#rs_cat').value : 'info');
    var desc = ($('#rs_desc') ? $('#rs_desc').value : '').trim();
    var input = document.getElementById('rs_file');
    var files = [];
    if (input && input.files) {
      for (var i = 0; i < input.files.length; i++) { files.push(input.files[i]); }
    }
    if (!files.length && !typed) { toast('자료 제목을 적어 주세요.'); return; }
    /* 50MB 넘는 파일은 빼고 나머지만 대기열에 담는다 (v48) */
    var over = [];
    var ok = [];
    files.forEach(function (f) { (f.size > RES_MAX_BYTES ? over : ok).push(f); });
    var overNote = over.length
      ? '50MB 넘는 파일 <b>' + over.length + '개</b>는 뺐어요<br>' +
        esc(over.slice(0, 2).map(function (f) { return f.name; }).join(' · ')) + (over.length > 2 ? ' 외' : '')
      : '';
    if (files.length && !ok.length) { toast(overNote + '<br>50MB 이하 파일을 골라 주세요.'); return; }
    if (overNote && !resUploading) { toast(overNote + (ok.length ? '<br>나머지 ' + ok.length + '개만 올립니다' : '')); }

    var batch = ok.length > 1 ? ('b' + Date.now() + '_' + (++resBatchSeq)) : '';
    var items = [];
    if (!ok.length) {
      /* 파일 없이 제목 · 설명만 */
      items.push({ title: typed, category: cat, description: desc, file: null, batch: '', afterId: '' });
    } else if (ok.length === 1) {
      /* 한 개 — 제목을 비우고 파일만 골랐으면 파일명을 제목으로 (v47) */
      var f1 = ok[0];
      var t1 = typed;
      if (!t1) {
        t1 = resTitleFromFile(f1);
        var tEl = document.getElementById('rs_title');
        if (tEl && !tEl.value.trim()) { tEl.value = t1; }
      }
      items.push({ title: t1, category: cat, description: desc, file: f1, batch: '', afterId: '' });
    } else {
      /* 여러 개 — 제목이 비면 파일명이 각각 제목, 적어 두면 '제목 - 파일명' */
      ok.forEach(function (f) {
        var nm = resTitleFromFile(f);
        items.push({
          title: typed ? resJoinTitle(typed, nm) : nm,
          category: cat, description: desc, file: f, batch: batch, afterId: ''
        });
      });
    }

    var wasBusy = resUploading;
    items.forEach(function (it) { resQueue.push(it); });
    closeSheet();
    if (wasBusy) {
      /* 앞 파일이 올라가는 중 — 막지 않고 대기열 뒤에 붙인다 */
      toast('대기열에 추가했어요 (대기 ' + resQueue.length + '건) · 앞 파일 끝나면 자동으로 올라가요' +
        (overNote ? '<br>' + overNote : ''));
      resQueueSafeRender();
      return;
    }
    /* 50MB 초과 안내를 읽을 수 있게 잠깐 뒤에 시작 (안내가 없으면 바로) */
    if (overNote) { setTimeout(resQueuePump, 1400); }
    else { resQueuePump(); }
  },
  resZoom: function (el) {
    var d = el.getAttribute('data-d');
    var img = document.getElementById('resImg');
    if (!img) { return; }
    var z = window.__resZoom || 1;
    if (d === '+') { z = Math.min(4, z + 0.5); }
    else if (d === '-') { z = Math.max(1, z - 0.5); }
    else { z = 1; }
    window.__resZoom = z;
    img.style.width = Math.round(z * 100) + '%';
    var lab = document.getElementById('resZoomLab');
    if (lab) { lab.textContent = Math.round(z * 100) + '%'; }
  },
  resPdfToggle: function (el) { openResource(el.getAttribute('data-id'), true); },
  resDel: function (el) {
    if (!canManageResources()) { toast('관리자·팀장만 삭제할 수 있습니다.'); return; }
    var id = el.getAttribute('data-id');
    var r = state.resources.filter(function (x) { return x.id === id; })[0];
    confirmSheet('자료를 삭제할까요?',
      '<b>' + esc(r ? r.title : '자료') + '</b><br>파일까지 함께 지우고 기술인 화면에서도 바로 사라집니다.',
      '삭제', 'doResDel', 'data-id="' + id + '"');
  },
  doResDel: function (el) {
    var id = el.getAttribute('data-id');
    var f = state.resources.filter(function (x) { return x.id === id; })[0];
    state.resources = state.resources.filter(function (x) { return x.id !== id; });
    deleteResourceDb(id);
    if (f && f.path) { storageRemove(f.path, RESOURCE_BUCKET); }
    closeSheet();
    render();
    toast('자료를 삭제했어요');
  },
  repEditOpen: function (el) { openReportEdit(el.getAttribute('data-id')); },
  repEditSave: function () {
    if (!canManage()) { toast('관리자·팀장만 수정할 수 있습니다.'); return; }
    var id = window.__repEditId;
    var r = state.reports.filter(function (x) { return x.id === id; })[0];
    if (!r) { toast('작업일보를 찾지 못했어요.'); return; }
    var loc = ($('#rp_loc') ? $('#rp_loc').value : '').trim();
    if (!loc) { toast('작업위치를 적어 주세요.'); return; }
    var exNames = reportExcludedPeople(r.teamId, r.date).map(function (x) { return x.name; });
    var names = (r.memberNames || []).filter(function (n) { return exNames.indexOf(n) < 0; });
    r.location = loc;
    r.timeFrom = ($('#rp_from') ? $('#rp_from').value : '').trim();
    r.timeTo = ($('#rp_to') ? $('#rp_to').value : '').trim();
    r.content = ($('#rp_content') ? $('#rp_content').value : '');
    r.note = ($('#rp_note') ? $('#rp_note').value : '').trim();
    r.memberNames = names;
    r.memberIds = state.people.filter(function (q) { return names.indexOf(q.name) >= 0; }).map(function (q) { return q.id; });
    r.updatedAt = nowHM();
    r.updatedBy = me() ? me().name : '';
    patchReport(r);
    closeSheet();
    render();
    toast('작업일보를 수정했어요' + (exNames.length ? '<br>휴무자 · 교육중 ' + exNames.length + '명은 작업 인원에서 뺐습니다' : ''));
  },
  openNotice: function (el) { openNoticeDetail(el.getAttribute('data-id')); },
  openNoticeList: function () { openNoticeList(); },
  noticeNew: function () { if (!isAdminView()) { toast('관리자만 공지를 올릴 수 있습니다.'); return; } openAddNotice(); },
  createNotice: function () {
    if (!isAdminView()) { toast('관리자만 공지를 올릴 수 있습니다.'); return; }
    var t = ($('#nv_title').value || '').trim();
    var b = ($('#nv_body').value || '').trim();
    var wantPush = !!($('#nv_push') && $('#nv_push').checked);
    if (!t) { toast('공지 제목을 입력해 주세요.'); return; }
    var n = { id: uuid(), title: t, body: b, date: todayKey(), pinned: $('#nv_pin').checked, author: (me() ? me().name : '관리자') };
    state.notices.unshift(n);
    closeSheet();
    render();
    insertNotice(n);
    toast('공지 등록 완료<br>기술인 홈 <b>맨 위</b>에 바로 표시됩니다');
    if (wantPush) {
      openPushBroadcast('notice', n.id, '[공지] ' + t, b || t);
    }
  },

  /* ----- 📢 기술인 전체 알림 ----- */
  pushCompose: function () {
    if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
    openPushCompose();
  },
  broadcastSendCustom: async function () {
    if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
    var t = ($('#bc_title') ? $('#bc_title').value : '').trim();
    var b = ($('#bc_body') ? $('#bc_body').value : '').trim();
    if (!t) { toast('알림 제목을 입력해 주세요.'); return; }
    state.ui.pushBroadcast = { kind: 'custom', id: '', title: t, body: b || t };
    ACTIONS.broadcastSend();
  },
  noticePush: function (el) {
    if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
    var id = el.getAttribute('data-id');
    var n = state.notices.filter(function (x) { return x.id === id; })[0];
    if (!n) { toast('공지를 찾을 수 없어요.'); return; }
    openPushBroadcast('notice', n.id, '[공지] ' + n.title, n.body || n.title);
  },
  pollPush: function (el) {
    if (!isAdminView()) { toast('관리자만 전체 알림을 보낼 수 있습니다.'); return; }
    var id = el.getAttribute('data-id');
    var poll = state.polls.filter(function (x) { return x.id === id; })[0];
    if (!poll) { toast('조사를 찾을 수 없어요.'); return; }
    openPushBroadcast('poll', poll.id, '[토요일 출근 조사] ' + poll.title,
      '토요일 출근 여부를 앱에서 예 / 아니오로 응답해 주세요.');
  },
  broadcastSend: async function () {
    var job = state.ui.pushBroadcast;
    if (!job) { toast('보낼 알림 정보가 없어요. 다시 시도해 주세요.'); return; }
    var code = ($('#bc_code') ? $('#bc_code').value : '').trim();
    if (!code) { toast('관리자 암호를 입력해 주세요.'); return; }
    toast('기술인 전체에게 알림을 보내는 중…');
    var r = await sendPushBroadcast({
      code: code, kind: job.kind, id: job.id, title: job.title, body: job.body, audience: 'all'
    });
    if (r.ok && r.data && r.data.ok) {
      adminCodeSet(code);
      state.ui.pushBroadcast = null;
      closeSheet();
      if (!r.data.total) {
        toast('보낼 알림이 없어요<br><span class="muted">아직 푸시를 등록한 기술인이 없습니다 (앱을 새로 설치하면 자동 등록)</span>');
      } else {
        toast('기술인 전체 알림 발송 완료<br><b>' + (r.data.sent || 0) + '명</b> 수신' +
          (r.data.failed ? ' · 실패 ' + r.data.failed + '건' : ''));
      }
      render();
      return;
    }
    if (r.status === 403) {
      adminCodeClear();
      toast('관리자 암호가 올바르지 않습니다.');
      return;
    }
    toast('전체 알림을 보내지 못했어요 · ' + esc((r.data && (r.data.error || r.data.reason)) || r.error || '인터넷 연결을 확인해 주세요.'));
  },

  /* ----- 일정 달력 ----- */
  openSchedCal: function () {
    if (!state.ui.schedMonth) { state.ui.schedMonth = todayKey().slice(0, 7); }
    if (!state.ui.schedDate) { state.ui.schedDate = todayKey(); }
    openSchedSheet();
  },
  schedPrev: function () { schedShiftMonth(-1); },
  schedNext: function () { schedShiftMonth(1); },
  schedPick: function (el) {
    var d = el.getAttribute('data-d');
    if (!d) { return; }
    state.ui.schedDate = d;
    state.ui.schedMonth = d.slice(0, 7);
    if (state.ui.schedSheet) { openSchedSheet(); return; }
    render();
  },
  schedNew: function () {
    if (!canManage()) { toast('관리자·팀장만 일정을 등록할 수 있습니다.'); return; }
    state.ui.schedBackToCal = !!state.ui.schedSheet;
    state.ui.schedEdit = null;
    openScheduleSheet(null);
  },
  schedEdit: function (el) {
    if (!canManage()) { toast('관리자·팀장만 일정을 수정할 수 있습니다.'); return; }
    state.ui.schedBackToCal = !!state.ui.schedSheet;
    state.ui.schedEdit = null;
    openScheduleSheet(el.getAttribute('data-id'));
  },
  schedCancel: function () {
    state.ui.schedEdit = null;
    var backCal = !!state.ui.schedBackToCal;
    closeSheet();
    if (backCal) { openSchedSheet(); }
  },
  /* ----- 일정 대상자 (v50) ----- */
  schedTargetPick: function () {
    if (!canManage()) { return; }
    openSchedTargetPicker();
  },
  schedTargetToggle: function (el) {
    if (!canManage()) { return; }
    var st = state.ui.schedEdit;
    if (!st) { return; }
    var id = el.getAttribute('data-id');
    if (!id) { return; }
    var i = st.targets.indexOf(id);
    if (i >= 0) { st.targets.splice(i, 1); } else { st.targets.push(id); }
    openSchedTargetPicker();
  },
  schedTargetDone: function () {
    var st = state.ui.schedEdit;
    if (!st) { closeSheet(); return; }
    openScheduleSheet(st.id);
  },
  schedTargetDel: function (el) {
    if (!canManage()) { return; }
    var st = schedReadForm();
    var id = el.getAttribute('data-id');
    var i = st.targets.indexOf(id);
    if (i >= 0) { st.targets.splice(i, 1); }
    openScheduleSheet(st.id);
  },
  schedTargetClear: function () {
    if (!canManage()) { return; }
    var st = schedReadForm();
    st.targets = [];
    openScheduleSheet(st.id);
  },
  schedAskDel: function (el) {
    if (!canManage()) { toast('관리자·팀장만 일정을 삭제할 수 있습니다.'); return; }
    var s = schedById(el.getAttribute('data-id'));
    if (!s) { return; }
    state.ui.schedBackToCal = !!state.ui.schedSheet;
    confirmSheet('일정을 삭제할까요?',
      '<b>' + esc(s.title) + '</b><br>' + longDate(s.date) + (s.time ? ' · ' + esc(s.time) : '') +
      '<br>삭제하면 기술인·관리자 홈 달력에서도 바로 사라집니다.',
      '삭제', 'schedDoDel', 'data-id="' + esc(s.id) + '"');
  },
  schedDoDel: function (el) {
    if (!isAdminView()) { return; }
    var id = el.getAttribute('data-id');
    var backCal = !!state.ui.schedBackToCal;
    state.schedules = (state.schedules || []).filter(function (x) { return x.id !== id; });
    deleteScheduleDb(id);
    closeSheet();
    render();
    if (backCal) { openSchedSheet(); }
    toast('일정을 삭제했어요');
  },
  schedSave: function (el) {
    if (!canManage()) { toast('관리자·팀장만 일정을 저장할 수 있습니다.'); return; }
    var id = el.getAttribute('data-id') || '';
    var st = schedReadForm();
    var date = st.date;
    var title = st.title;
    var time = st.time;
    var memo = st.memo;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('날짜를 선택해 주세요.'); return; }
    if (!title) { toast('일정 제목을 입력해 주세요.'); return; }
    var tIds = (st.targets || []).slice();
    var tNames = tIds.map(function (pid) { var p = personById(pid); return p ? p.name : ''; }).filter(Boolean);
    if (id) {
      var s = schedById(id);
      if (!s) { closeSheet(); render(); return; }
      s.date = date; s.title = title; s.time = time; s.memo = memo;
      s.targetIds = tIds; s.targetNames = tNames;
      patchScheduleDb(s);
      toast('일정을 수정했어요' + (tIds.length ? ' · 👤 ' + tIds.length + '명에게 알림이 갑니다' : ''));
    } else {
      var ns = {
        id: uuid(), date: date, title: title, time: time, memo: memo, by: (me() ? me().name : '관리자'), at: nowHM(),
        targetIds: tIds, targetNames: tNames
      };
      state.schedules.push(ns);
      insertScheduleDb(ns);
      toast('일정을 등록했어요 · ' + shortDate(date) + ' (' + wd(date) + ')' +
        (tIds.length ? '<br>👤 <b>' + tIds.length + '명</b>에게 알림이 갑니다' : ''));
    }
    state.ui.schedEdit = null;
    state.ui.schedMonth = date.slice(0, 7);
    state.ui.schedDate = date;
    var backCal = !!state.ui.schedBackToCal;
    closeSheet();
    render();
    if (backCal) { openSchedSheet(); }
  },

  /* ----- 양중 (2026-11-27 · v21) ----- */
  liftDay: function (el) { liftShiftDay('liftDate', el); },
  liftForkDay: function (el) { liftShiftDay('liftForkDate', el); },
  liftNew: function (el) { openLiftSheet(el.getAttribute('data-kind') || 'delivery', ''); },
  liftEdit: function (el) { openLiftSheet(el.getAttribute('data-kind') || 'delivery', el.getAttribute('data-id')); },
  liftDone: function (el) {
    if (!liftEditOk()) { return; }
    var s = liftById(el.getAttribute('data-id'));
    if (!s) { return; }
    s.done = !s.done;
    s.doneAt = s.done ? new Date().toISOString() : '';
    apiWrite({
      m: 'PATCH', path: '/rest/v1/lifting_schedules?id=' + sbEq(s.id), prefer: 'return=minimal', label: '일정 완료 체크',
      body: { done: s.done, done_at: s.done ? s.doneAt : null }
    });
    render();
    toast(s.done ? '✅ <b>' + esc(s.title) + '</b> 완료로 표시했어요' : '<b>' + esc(s.title) + '</b> 완료를 해제했어요');
  },
  liftDel: function (el) {
    if (!liftEditOk()) { return; }
    var s = liftById(el.getAttribute('data-id'));
    if (!s) { return; }
    confirmSheet('일정을 삭제할까요?',
      '<b>' + esc(s.title) + '</b><br>' + longDate(s.date) + (s.time ? ' · ' + esc(s.time) : '') +
      '<br>삭제하면 양중·관리자 화면에서도 바로 사라집니다.',
      '삭제', 'liftDoDel', 'data-id="' + esc(s.id) + '"');
  },
  liftDoDel: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    state.liftSchedules = state.liftSchedules.filter(function (x) { return x.id !== id; });
    apiWrite({ m: 'DELETE', path: '/rest/v1/lifting_schedules?id=' + sbEq(id), label: '일정 삭제' });
    closeSheet();
    render();
    toast('일정을 삭제했어요');
  },
  liftSave: function (el) {
    if (!liftEditOk()) { return; }
    var kind = el.getAttribute('data-kind') === 'forklift' ? 'forklift' : 'delivery';
    var isF = kind === 'forklift';
    var id = el.getAttribute('data-id') || '';
    var date = ($('#lf_date').value || '').trim();
    var time = ($('#lf_time').value || '').trim();
    var title = ($('#lf_title').value || '').trim();
    var loc = ($('#lf_loc').value || '').trim();
    var assignee = ($('#lf_assignee') ? $('#lf_assignee').value : '').trim();
    var memo = ($('#lf_memo').value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('날짜를 선택해 주세요.'); return; }
    if (!title) { toast(kind === 'forklift' ? '사용 이유 / 반입 물품을 입력해 주세요.' : '반입 품목을 입력해 주세요.'); return; }
    if (id) {
      var s = liftById(id);
      if (!s) { closeSheet(); render(); return; }
      s.date = date; s.time = time; s.title = title; s.location = loc; s.assignee = assignee; s.memo = memo;
      s.reason = isF ? title : '';
      apiWrite({
        m: 'PATCH', path: '/rest/v1/lifting_schedules?id=' + sbEq(id), prefer: 'return=minimal', label: '일정 수정',
        body: { sched_date: date, time_text: time || null, title: title, location: loc || null, assignee: assignee || null, memo: memo || null, reason: isF ? title : null }
      });
      toast('일정을 수정했어요');
    } else {
      var ns = {
        id: uuid(), kind: kind, date: date, time: time, title: title, location: loc,
        memo: memo, assignee: assignee, reason: isF ? title : '',
        pre: { briti: false, dri: false, watcher: false },
        done: false, doneAt: '', by: me() ? me().name : ''
      };
      state.liftSchedules.push(ns);
      apiWrite({
        m: 'POST', path: '/rest/v1/lifting_schedules', prefer: 'return=minimal', label: '일정 등록',
        body: {
          id: ns.id, kind: kind, sched_date: date, time_text: time || null, title: title,
          location: loc || null, memo: memo || null, assignee: assignee || null,
          reason: isF ? title : null,
          created_by: ns.by || null
        }
      });
      toast((kind === 'forklift' ? '지게차 일정' : '반입일정') + '을 등록했어요 · ' + shortDate(date) + ' (' + wd(date) + ')' + (time ? ' ' + esc(time) : ''));
    }
    state.ui.liftDate = date;
    state.ui.liftForkDate = date;
    closeSheet();
    render();
  },
  forkPre: function (el) {
    if (!liftEditOk()) { return; }
    var s = liftById(el.getAttribute('data-id'));
    if (!s) { return; }
    var k = el.getAttribute('data-k');
    var col = { briti: 'pre_briti', dri: 'pre_dri', watcher: 'pre_watcher' }[k];
    if (!col) { return; }
    s.pre = s.pre || {};
    s.pre[k] = !s.pre[k];
    var body = {};
    body[col] = s.pre[k];
    apiWrite({ m: 'PATCH', path: '/rest/v1/lifting_schedules?id=' + sbEq(s.id), prefer: 'return=minimal', label: '전날 체크리스트', body: body });
    render();
    var n = forkPreCount(s);
    toast((s.pre[k] ? '☑ ' : '☐ ') + ({ briti: '브리티 업로드', dri: 'DRI 상신', watcher: '장비감시자 신청' })[k] +
      ' <b>' + (s.pre[k] ? '완료' : '해제') + '</b> · ' + n + '/3' + (n === 3 ? '<br>전날 준비 완료!' : ''));
  },
  orderFilter: function (el) { state.ui.orderFilter = el.getAttribute('data-f') || 'all'; render(); },
  orderMonth: function (el) { state.ui.orderMonth = el.getAttribute('data-m') || 'all'; render(); },
  orderNew: function () { openOrderSheet(''); },
  orderEdit: function (el) { openOrderSheet(el.getAttribute('data-id')); },
  orderReceived: function (el) {
    if (!liftEditOk()) { return; }
    var o = orderById(el.getAttribute('data-id'));
    if (!o) { return; }
    o.received = !o.received;
    o.receivedAt = o.received ? new Date().toISOString() : '';
    apiWrite({
      m: 'PATCH', path: '/rest/v1/material_orders?id=' + sbEq(o.id), prefer: 'return=minimal', label: '입고 체크',
      body: { received: o.received, received_at: o.received ? o.receivedAt : null }
    });
    render();
    toast(o.received ? '✅ <b>' + esc(o.item) + '</b> 완료' : '<b>' + esc(o.item) + '</b> 입고 중으로 되돌렸어요');
  },
  orderDel: function (el) {
    if (!liftEditOk()) { return; }
    var o = orderById(el.getAttribute('data-id'));
    if (!o) { return; }
    confirmSheet('주문 내역을 삭제할까요?', '<b>' + esc(o.item) + '</b><br>' + shortDate(o.date) + (o.qty ? ' · ' + esc(o.qty) : ''), '삭제', 'orderDoDel', 'data-id="' + esc(o.id) + '"');
  },
  orderDoDel: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    state.materialOrders = state.materialOrders.filter(function (x) { return x.id !== id; });
    apiWrite({ m: 'DELETE', path: '/rest/v1/material_orders?id=' + sbEq(id), label: '주문 삭제' });
    closeSheet();
    render();
    toast('주문 내역을 삭제했어요');
  },
  orderSave: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id') || '';
    var date = ($('#of_date').value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('주문일을 선택해 주세요.'); return; }
    var blocks = orderSheetRows(), made = [], bad = '';
    blocks.forEach(function (b) {
      var r = readOrderBlock(b);
      if (!r.item && !r.lines.length && !r.memo) { return; }
      if (!r.item) { bad = bad || '품명을 입력해 주세요.'; return; }
      made.push(r);
    });
    if (bad) { toast(bad); return; }
    if (!made.length) { toast('품명을 입력해 주세요.'); return; }

    if (id) {
      var o = orderById(id);
      if (!o) { closeSheet(); render(); return; }
      var one = made[0];
      var sq = orderSpecQty(one.lines);
      o.date = date; o.item = one.item; o.spec = sq.spec; o.qty = sq.qty; o.memo = one.memo;
      /* 업체 칸은 없어졌다 — 규격은 새 spec 컬럼이 생기기 전까지 기존 vendor 칸에 담는다 */
      apiWrite({
        m: 'PATCH', path: '/rest/v1/material_orders?id=' + sbEq(id), prefer: 'return=minimal', label: '주문 수정',
        body: { order_date: date, item_name: one.item, qty: sq.qty || null, vendor: sq.spec || null, memo: one.memo || null }
      });
      toast('주문 내역을 수정했어요');
    } else {
      var by = me() ? me().name : '';
      made.forEach(function (r) {
        var sq = orderSpecQty(r.lines);
        r.out = { id: uuid(), date: date, item: r.item, spec: sq.spec, qty: sq.qty, memo: r.memo, received: false, receivedAt: '', by: by };
        state.materialOrders.push(r.out);
      });
      apiWrite({
        m: 'POST', path: '/rest/v1/material_orders', prefer: 'return=minimal', label: '주문 등록',
        body: made.map(function (r) {
          var n = r.out;
          return { id: n.id, order_date: n.date, item_name: n.item, qty: n.qty || null, vendor: n.spec || null, memo: n.memo || null, created_by: n.by || null };
        })
      });
      toast(made.length > 1
        ? '품목 <b>' + made.length + '건</b>을 한 번에 등록했어요 · 입고 중'
        : '<b>' + esc(made[0].item) + '</b> 주문을 등록했어요 · 입고 중');
    }
    state.materialOrders.sort(function (a, b) { return a.date === b.date ? (a.item < b.item ? -1 : 1) : (a.date < b.date ? 1 : -1); });
    closeSheet();
    render();
  },
  /* 품목 줄 · 규격 줄 추가/빼기 (등록·수정 시트) */
  orderRowAdd: function () {
    var box = $('#of_rows');
    if (!box) { return; }
    var next = 0;
    orderSheetRows().forEach(function (r) { next = Math.max(next, parseInt(r.getAttribute('data-i'), 10) + 1); });
    box.insertAdjacentHTML('beforeend', orderItemRow(next, null));
    orderRowsSync();
    var rows = orderSheetRows();
    var input = rows.length ? rows[rows.length - 1].querySelector('[data-f="item"]') : null;
    if (input) { try { input.focus(); } catch (e) { /* noop */ } }
  },
  orderRowDel: function (el) {
    var row = el.closest('.of-row');
    if (!row) { return; }
    var rows = orderSheetRows();
    if (rows.length <= 1) {
      rows.forEach(function (r) {
        ['item', 'memo'].forEach(function (k) { var i = r.querySelector('[data-f="' + k + '"]'); if (i) { i.value = ''; } });
        Array.prototype.forEach.call(r.querySelectorAll('.of-line'), function (ln, n) {
          if (n === 0) {
            ['spec', 'qty'].forEach(function (k) { var i = ln.querySelector('[data-f="' + k + '"]'); if (i) { i.value = ''; } });
          } else { ln.parentNode.removeChild(ln); }
        });
      });
    } else {
      row.parentNode.removeChild(row);
    }
    orderRowsSync();
  },
  orderLineAdd: function (el) {
    var row = el.closest('.of-row');
    var box = row ? row.querySelector('[data-lines]') : null;
    if (!box) { return; }
    box.insertAdjacentHTML('beforeend', orderLineHTML(box.children.length, {}));
    orderRowsSync();
    var ins = box.lastElementChild ? box.lastElementChild.querySelector('[data-f="spec"]') : null;
    if (ins) { try { ins.focus(); } catch (e) { /* noop */ } }
  },
  orderLineDel: function (el) {
    var line = el.closest('.of-line');
    var row = el.closest('.of-row');
    if (!line || !row) { return; }
    var lines = row.querySelectorAll('.of-line');
    if (lines.length <= 1) {
      ['spec', 'qty'].forEach(function (k) { var i = line.querySelector('[data-f="' + k + '"]'); if (i) { i.value = ''; } });
    } else {
      line.parentNode.removeChild(line);
    }
    orderRowsSync();
  },
  toolFilter: function (el) { state.ui.toolFilter = el.getAttribute('data-f') || 'all'; render(); },
  toolNew: function () { openToolSheet(''); },
  toolEdit: function (el) { openToolSheet(el.getAttribute('data-id')); },
  toolInc: function (el) { toolBump(el.getAttribute('data-id'), 1); },
  toolDec: function (el) { toolBump(el.getAttribute('data-id'), -1); },
  toolStatus: function (el) {
    if (!liftEditOk()) { return; }
    var t = toolById(el.getAttribute('data-id'));
    if (!t) { return; }
    t.status = t.status === '불량' ? '정상' : '불량';
    apiWrite({
      m: 'PATCH', path: '/rest/v1/shared_tools?id=' + sbEq(t.id), prefer: 'return=minimal', label: '공도구 상태',
      body: { status: t.status }
    });
    render();
    toast('<b>' + esc(t.name) + '</b> ' + (t.status === '정상' ? '정상' : '<span style="color:#B42318">불량</span>') + '으로 바꿨어요');
  },
  toolQtyEdit: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var t = toolById(id);
    if (!t) { return; }
    if (el.parentNode && el.parentNode.classList) { el.parentNode.classList.add('editing'); }
    el.outerHTML = '<span class="tq-edit" id="tqbox_' + id + '">' +
      '<input class="tq-in" id="tq_' + id + '" type="number" inputmode="numeric" min="0" step="1" value="' + (t.quantity || 0) + '" aria-label="갯수">' +
      '<button class="tq-ok" data-act="toolQtySave" data-id="' + id + '">확인</button></span>';
    var inp = document.getElementById('tq_' + id);
    if (inp) { try { inp.focus(); inp.select(); } catch (e) { /* noop */ } }
  },
  toolQtySave: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var t = toolById(id);
    if (!t) { return; }
    var inp = document.getElementById('tq_' + id);
    var v = inp ? parseInt(String(inp.value).replace(/[^0-9]/g, ''), 10) : NaN;
    if (isNaN(v) || v < 0) { toast('갯수를 0 이상 숫자로 넣어 주세요.'); return; }
    t.quantity = v;
    apiWrite({
      m: 'PATCH', path: '/rest/v1/shared_tools?id=' + sbEq(id), prefer: 'return=minimal', label: '공도구 갯수',
      body: { quantity: v }
    });
    render();
    toast('<b>' + esc(t.name) + '</b> 갯수를 <b>' + v + '개</b>로 저장했어요');
  },
  toolDel: function (el) {
    if (!liftEditOk()) { return; }
    var t = toolById(el.getAttribute('data-id'));
    if (!t) { return; }
    confirmSheet('공도구를 삭제할까요?', '<b>' + esc(t.name) + '</b> · ' + (t.quantity || 0) + '개<br>엑셀 목록에서도 빠집니다.', '삭제', 'toolDoDel', 'data-id="' + esc(t.id) + '"');
  },
  toolDoDel: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    state.sharedTools = state.sharedTools.filter(function (x) { return x.id !== id; });
    apiWrite({ m: 'DELETE', path: '/rest/v1/shared_tools?id=' + sbEq(id), label: '공도구 삭제' });
    closeSheet();
    render();
    toast('공도구를 삭제했어요');
  },
  toolSave: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id') || '';
    var category = ($('#tl_cat') ? $('#tl_cat').value : '공도구');
    var name = ($('#tl_name').value || '').trim();
    var qtyRaw = ($('#tl_qty').value || '').trim();
    var memo = ($('#tl_memo') ? $('#tl_memo').value : '').trim();
    var qn = parseInt(String(qtyRaw).replace(/[^0-9]/g, ''), 10);
    if (!name) { toast('품명을 입력해 주세요.'); return; }
    if (isNaN(qn) || qn < 0) { toast('갯수를 숫자로 넣어 주세요.'); return; }
    if (id) {
      var t = toolById(id);
      if (!t) { closeSheet(); render(); return; }
      t.name = name; t.category = category; t.quantity = qn; t.memo = memo;
      apiWrite({
        m: 'PATCH', path: '/rest/v1/shared_tools?id=' + sbEq(id), prefer: 'return=minimal', label: '공도구 수정',
        body: { tool_name: name, base_name: name, category: category, quantity: qn, memo: memo || null }
      });
      toast('<b>' + esc(name) + '</b> 정보를 저장했어요');
    } else {
      var nt = {
        id: uuid(), name: name, category: category, quantity: qn, trade: '설비',
        company: '한양이엔지(PCW)', checkDate: todayKey(), status: '정상', sortOrder: 9999, memo: memo
      };
      state.sharedTools.push(nt);
      sortTools();
      apiWrite({
        m: 'POST', path: '/rest/v1/shared_tools', prefer: 'return=minimal', label: '공도구 등록',
        body: {
          id: nt.id, tool_name: name, base_name: name, category: category, quantity: qn,
          trade: '설비', company: '한양이엔지(PCW)', check_date: todayKey(), status: '정상',
          memo: memo || null, created_by: me() ? me().name : null
        }
      });
      toast('<b>' + esc(name) + '</b> ' + qn + '개를 ' + esc(category) + '에 추가했어요');
    }
    state.ui.toolFilter = category;
    closeSheet();
    render();
  },
  toolExport: function () {
    if (!liftEditOk()) { return; }
    if (typeof XLSX === 'undefined') { toast('엑셀 기능을 불러오지 못했어요.<br>인터넷 연결을 확인하고 새로고침해 주세요.'); return; }
    try { exportToolsXlsx(); } catch (e) { toast('엑셀을 만들지 못했어요 · ' + esc(e && e.message || e)); }
  },
  /* ----- 🛡️ 보호구 서명지 (v23) ----- */
  ppeTab: function (el) {
    state.ui.ppeTab = el.getAttribute('data-tab') || 'issue';
    render();
    ppeScrollTop();
  },
  ppeItem: function (el) {
    state.ui.ppeItem = el.getAttribute('data-key') || '';
    state.ui.ppeIssueShown = PPE_SHOW_INIT;
    state.ui.ppeIssuePage = 1;
    render();
  },
  /* ▦ 한눈에 보기 — 품목 그리드에서 고르면 그 품목 서명 화면으로 이동 */
  ppeGrid: function () {
    openSheet('▦ 품목 한눈에 보기',
      '<div class="hint">등록된 품목 <b>' + ppeItemList().length + '가지</b> — 품목을 누르면 그 품목 서명 화면으로 바로 이동합니다.</div>' +
      '<div class="ppe-grid">' + ppeGridCells() + '</div>' +
      '<div class="hint">품목이 빠졌으면 안전시설물 줄의 <b>＋ 품목 추가</b>로 넣어 주세요.</div>',
      '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
  },
  ppePick: function (el) {
    var key = el.getAttribute('data-key') || '';
    if (!key) { return; }
    state.ui.ppeItem = key;
    state.ui.ppeTab = 'issue';
    state.ui.ppeIssueShown = PPE_SHOW_INIT;
    state.ui.ppeIssuePage = 1;
    closeSheet();
    render();
    ppeScrollTop();
  },
  ppeItemAdd: function () {
    if (!liftEditOk()) { return; }
    openSheet('🛡️ 안전시설물 품목 추가',
      '<div class="sect"><label class="field"><span>품목 이름</span><input id="pi_label" maxlength="20" placeholder="예) 절연장갑"></label></div>' +
      '<div class="hint">종이 서명지에 적힌 이름 그대로 넣어 주세요. 추가한 품목은 품목 줄과 <b>한눈에 보기</b>에 바로 생기고, 다른 사람 화면에도 반영됩니다.</div>',
      '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
      '<button class="btn btn-primary" data-act="ppeItemAddSave">추가</button>');
    var el = document.getElementById('pi_label');
    if (el) { try { el.focus(); } catch (e) { /* noop */ } }
  },
  ppeItemAddSave: function () {
    if (!liftEditOk()) { return; }
    var inp = document.getElementById('pi_label');
    var label = (inp && inp.value ? inp.value : '').trim();
    if (!label) { toast('품목 이름을 입력해 주세요.'); return; }
    var dup = ppeItemList().filter(function (x) { return x.label === label; })[0];
    if (dup) { toast('이미 있는 품목이에요 · <b>' + esc(label) + '</b>'); return; }
    var maxNo = 0;
    ppeItemList().forEach(function (x) { if ((x.sortOrder || 0) > maxNo) { maxNo = x.sortOrder || 0; } });
    var it = { id: uuid(), key: 'c' + Date.now().toString(36), label: label, sortOrder: maxNo + 1 };
    state.ppeItems = ppeItemList().concat([it]);
    state.ui.ppeItem = it.key;
    state.ui.ppeTab = 'issue';
    state.ui.ppeIssueShown = PPE_SHOW_INIT;
    state.ui.ppeIssuePage = 1;
    apiWrite({
      m: 'POST', path: '/rest/v1/ppe_items', prefer: 'return=representation', label: '보호구 품목 추가',
      body: { id: it.id, key: it.key, label: it.label, sort_order: it.sortOrder }
    });
    closeSheet();
    render();
    toast('🛡️ <b>' + esc(label) + '</b> 품목을 추가했어요');
  },
  ppeItemDel: function (el) {
    if (!liftEditOk()) { return; }
    var key = el.getAttribute('data-key');
    var label = el.getAttribute('data-label') || ppeItemLabel(key);
    var n = (state.ppeSigs || []).filter(function (s) { return s.itemKey === key; }).length;
    confirmSheet('이 품목을 삭제할까요?',
      '<b>' + esc(label) + '</b> 품목을 목록에서 지웁니다.' +
      (n ? '<br>이 품목으로 기록된 지급 서명 <b>' + n + '건</b>은 지우지 않고 그대로 보관합니다.' : '') +
      '<br>삭제하면 품목 줄에서 사라지고 다른 사람 화면에도 바로 반영됩니다.',
      '삭제', 'ppeItemDelDo', 'data-key="' + esc(key) + '" data-label="' + esc(label) + '"');
  },
  ppeItemDelDo: function (el) {
    if (!liftEditOk()) { return; }
    var key = el.getAttribute('data-key');
    var list = ppeItemList();
    if (list.length <= 1) { closeSheet(); toast('품목은 최소 1개는 남겨야 합니다.'); return; }
    state.ppeItems = list.filter(function (x) { return x.key !== key; });
    if (state.ui.ppeItem === key) { state.ui.ppeItem = state.ppeItems[0] ? state.ppeItems[0].key : ''; }
    apiWrite({ m: 'DELETE', path: '/rest/v1/ppe_items?key=' + sbEq(key), prefer: 'return=minimal', label: '보호구 품목 삭제' });
    closeSheet();
    render();
    toast('품목을 삭제했어요');
  },
  ppeTeam: function (el) {
    state.ui.ppeTeam = el.getAttribute('data-team') || '';
    state.ui.ppePage = 1; state.ui.ppeEarPage = 1;
    state.ui.ppeShown = PPE_SHOW_INIT; state.ui.ppeEarShown = PPE_SHOW_INIT;
    render();
  },
  /* 보호구 팀 필터 순서 바꾸기 (v33) — ◀ ▶ 로 이동 · 이 기기에 저장 */
  ppeMove: function (el) {
    var id = el.getAttribute('data-team');
    var d = parseInt(el.getAttribute('data-d'), 10) || 0;
    var ids = ppeSortedTeams().map(function (t) { return t.id; });
    var i = ids.indexOf(id);
    var j = i + d;
    if (i < 0 || j < 0 || j >= ids.length || !d) { return; }
    var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
    ppeTeamOrderSave(ids);
    render();
  },
  ppeOrderDone: function () {
    state.ui.ppeTeamOrder = false;
    render();
    toast('팀 순서를 저장했어요 · 이 기기에서 계속 이 순서로 보입니다');
  },
  ppeUnsigned: function () {
    state.ui.ppeUnsignedOnly = !state.ui.ppeUnsignedOnly;
    state.ui.ppePage = 1; state.ui.ppeEarPage = 1;
    state.ui.ppeShown = PPE_SHOW_INIT; state.ui.ppeEarShown = PPE_SHOW_INIT;
    render();
  },
  /* 5명 → 15명 펼치기 */
  ppeMore: function (el) {
    var k = ppeStKey(el.getAttribute('data-item'), 'shown');
    state.ui[k] = Math.min(PPE_PAGE, (state.ui[k] || PPE_SHOW_INIT) + (PPE_PAGE - PPE_SHOW_INIT));
    render();
  },
  ppeMoreIssue: function () {
    state.ui.ppeIssueShown = Math.min(PPE_PAGE, (state.ui.ppeIssueShown || PPE_SHOW_INIT) + (PPE_PAGE - PPE_SHOW_INIT));
    render();
  },
  ppePage: function (el) {
    var item = el.getAttribute('data-item') || '';
    var d = parseInt(el.getAttribute('data-d'), 10) || 0;
    if (item === 'issue') {
      state.ui.ppeIssuePage = Math.max(1, (state.ui.ppeIssuePage || 1) + d);
      state.ui.ppeIssueShown = PPE_SHOW_INIT;
    } else {
      var pk = ppeStKey(item, 'page'), sk = ppeStKey(item, 'shown');
      state.ui[pk] = Math.max(1, (state.ui[pk] || 1) + d);
      state.ui[sk] = PPE_SHOW_INIT;
    }
    render();
  },
  ppeClear: function (el) {
    var item = (el && el.getAttribute('data-item')) || ppeTabKey();
    var k = ppeStKey(item, 'q');
    state.ui[k] = '';
    state.ui[ppeStKey(item, 'page')] = 1;
    state.ui[ppeStKey(item, 'shown')] = PPE_SHOW_INIT;
    render();
    var inp = document.getElementById(item === PPE_EAR_KEY ? 'ppe_ear_q' : 'ppe_q');
    if (inp) { try { inp.focus(); } catch (e) { /* noop */ } }
  },
  ppeIssueClear: function () {
    state.ui.ppeIssueQ = '';
    state.ui.ppeIssuePage = 1;
    state.ui.ppeIssueShown = PPE_SHOW_INIT;
    render();
    var inp = $('#ppe_issue_q');
    if (inp) { try { inp.focus(); } catch (e) { /* noop */ } }
  },
  /* ① 보호구 지급 기록 */
  ppeGrant: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var item = el.getAttribute('data-item') || (ppeItemList()[0] || {}).key;
    var p = personById(id);
    if (!p || !item) { return; }
    var d = todayKey();
    var at = new Date().toISOString();
    var by = me() ? me().name : '';
    var cur = ppeSigOn(id, item, d);
    if (cur) { cur.signed = true; cur.at = at; cur.by = by; }
    else { state.ppeSigs.push({ id: uuid(), date: d, workerId: id, itemKey: item, signed: true, at: at, by: by }); }
    apiWrite({
      m: 'POST', path: '/rest/v1/ppe_signatures?on_conflict=sign_date,worker_id,item_key',
      prefer: 'resolution=merge-duplicates,return=minimal', label: '보호구 지급',
      body: { sign_date: d, worker_id: id, item_key: item, signed: true, signed_at: at, signed_by: by || null }
    });
    render();
    toast('🛡️ <b>' + esc(p.name) + '</b> · ' + esc(ppeItemLabel(item)) + ' <b>' + mdShort(d) + ' 제출함</b>으로 기록했어요');
  },
  /* 🔒 지급함 → 재지급(분실·교체) 확인 후 1회 해제 */
  ppeUnlock: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var item = el.getAttribute('data-item');
    var date = el.getAttribute('data-date');
    var p = personById(id);
    if (!p) { return; }
    confirmSheet('재지급으로 처리할까요?',
      '<b>' + esc(p.name) + '</b> 님은 ' + esc(ppeItemLabel(item)) + '을 <b>' + mdShort(date) + ' 지급함</b>으로 잠겨 있습니다.<br>' +
      '분실 · 교체 때만 재지급하세요. 확인하면 잠금이 풀려 다시 서명할 수 있습니다.',
      '재지급', 'ppeReissueDo', 'data-id="' + id + '" data-item="' + item + '" data-date="' + date + '"', true);
  },
  ppeReissueDo: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var item = el.getAttribute('data-item');
    var date = el.getAttribute('data-date');
    var row = (state.ppeSigs || []).filter(function (s) {
      return s.workerId === id && s.itemKey === item && s.date === date && s.signed;
    })[0];
    if (row) { row.signed = false; row.at = ''; row.by = ''; }
    apiWrite({
      m: 'PATCH', path: '/rest/v1/ppe_signatures?worker_id=' + sbEq(id) + '&item_key=' + sbEq(item) + '&sign_date=' + sbEq(date),
      prefer: 'return=minimal', label: '보호구 재지급',
      body: { signed: false, signed_at: null }
    });
    closeSheet();
    render();
    toast('재지급으로 잠금을 풀었어요 · 다시 <b>서명 체크</b>하면 오늘 날짜로 기록됩니다');
  },
  /* 날짜 이동 (◀ 전날 · 다음날 ▶ · 오늘) — 날짜를 바꾸면 그 날짜 서명 현황을 본다 */
  ppeDay: function (el) {
    var d = parseInt(el.getAttribute('data-d'), 10) || 0;
    var cur = ppeDateKey();
    state.ui.ppeDate = d === 0 ? todayKey() : addDays(cur, d);
    if (state.ui.ppeDate > todayKey()) { state.ui.ppeDate = todayKey(); }
    render();
  },
  /* 반기(1~15일 / 16~말일) 이동 — 그 기간 첫날로 */
  ppePeriod: function (el) {
    var n = parseInt(el.getAttribute('data-d'), 10) || 0;
    var k = ppePeriodMove(ppeDateKey(), n);
    state.ui.ppeDate = k > todayKey() ? todayKey() : k;
    render();
  },
  /* ② 방진마스크 · ③ 귀마개 — 이름 칩을 누르면 바로 서명/해제 (선택한 날짜 기준) */
  ppeChip: function (el) {
    if (!liftEditOk()) { return; }
    var id = el.getAttribute('data-id');
    var item = el.getAttribute('data-item');
    var p = personById(id);
    if (!p || !item) { return; }
    var d = ppeDateKey();
    var st = ppeDayState(p, d);
    if (st === 'leave') {
      toast('<b>' + esc(p.name) + '</b> 님은 ' + shortDate(d) + ' <b>휴무</b>입니다 · 서명 대상이 아니에요');
      return;
    }
    if (st === 'edu') {
      toast('<b>' + esc(p.name) + '</b> 님은 ' + shortDate(d) + ' <b>교육중</b>입니다 · 서명 대상이 아니에요');
      return;
    }
    if (st === 'off') {
      toast('<b>' + esc(p.name) + '</b> 님은 ' + shortDate(d) + ' <b>출근 기록이 없습니다</b><br>출근을 찍은 뒤에 서명할 수 있어요');
      return;
    }
    var cur = ppeSigOn(id, item, d);
    var on = !(cur && cur.signed);
    var at = on ? new Date().toISOString() : '';
    var by = me() ? me().name : '';
    if (cur) { cur.signed = on; cur.at = at; cur.by = on ? by : ''; }
    else { state.ppeSigs.push({ id: uuid(), date: d, workerId: id, itemKey: item, signed: true, at: at, by: by }); }
    apiWrite({
      m: 'POST', path: '/rest/v1/ppe_signatures?on_conflict=sign_date,worker_id,item_key',
      prefer: 'resolution=merge-duplicates,return=minimal', label: ppeItemLabel(item) + ' 서명',
      body: { sign_date: d, worker_id: id, item_key: item, signed: on, signed_at: on ? at : null, signed_by: by || null }
    });
    render();
    var c = ppeDayCounts(item, d);
    toast((on ? '☑ <b>' + esc(p.name) + '</b> ' + esc(ppeItemLabel(item)) + ' ' + shortDate(d) + ' 서명 완료'
      : '<b>' + esc(p.name) + '</b> ' + esc(ppeItemLabel(item)) + ' ' + shortDate(d) + ' 서명을 취소했어요') +
      '<br>' + shortDate(d) + ' 서명 ' + c.done + '명 / 미서명 ' + c.left + '명');
  }
};

/* =========================================================
   양중 도우미 (2026-11-27)
   ========================================================= */
function liftEditOk() {
  if (!isLiftingView()) { toast('양중 화면에서만 바꿀 수 있습니다.'); return false; }
  return true;
}
/* 보호구 카드를 화면 위로 — 바로가기 · 품목 선택 뒤 스크롤 없이 바로 작업 */
function ppeScrollTop() {
  var el = document.getElementById('ppeCard');
  if (!el) { return; }
  try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  catch (e) { try { el.scrollIntoView(); } catch (e2) { /* noop */ } }
}
function liftById(id) { return (state.liftSchedules || []).filter(function (x) { return x.id === id; })[0] || null; }
function orderById(id) { return (state.materialOrders || []).filter(function (x) { return x.id === id; })[0] || null; }
function toolById(id) { return (state.sharedTools || []).filter(function (x) { return x.id === id; })[0] || null; }
function liftShiftDay(key, el) {
  var dir = parseInt(el.getAttribute('data-d'), 10);
  var cur = state.ui[key] || todayKey();
  state.ui[key] = dir === 0 ? todayKey() : addDays(cur, dir);
  render();
}
function openLiftSheet(kind, id) {
  if (!liftEditOk()) { return; }
  var isF = kind === 'forklift';
  var s = id ? liftById(id) : null;
  var date = s ? s.date : (state.ui[isF ? 'liftForkDate' : 'liftDate'] || todayKey());
  var body =
    '<div class="sect">' +
    '<label class="field"><span>날짜</span><input type="date" id="lf_date" value="' + esc(date) + '"></label>' +
    '<label class="field"><span>시간 <span class="muted">(비우면 종일)</span></span><input type="time" id="lf_time" value="' + esc(s ? s.time : '') + '"></label>' +
    '<label class="field"><span>' + (isF ? '사용 이유 / 반입 물품' : '품목') + '</span><input id="lf_title" value="' + esc(isF && s ? (s.reason || s.title) : (s ? s.title : '')) + '" placeholder="' + (isF ? '예) 3톤 자재 하차 · 배관 자재 반입' : '예) 배관 자재 · 2톤') + '"></label>' +
    '<label class="field"><span>' + (isF ? '사용 위치' : '장소') + '</span><input id="lf_loc" value="' + esc(s ? s.location : '') + '" placeholder="' + (isF ? '예) A동 1층' : '예) 정문 하차장') + '"></label>' +
    (isF ? '<label class="field"><span>담당자</span><input id="lf_assignee" value="' + esc(s ? s.assignee : '') + '" placeholder="예) 김한솔"></label>' : '') +
    '<label class="field"><span>비고</span><input id="lf_memo" value="' + esc(s ? s.memo : '') + '" placeholder="예) 10시 이후 반입"></label>' +
    '</div>' +
    '<div class="hint">등록하면 양중·관리자 화면에 바로 반영됩니다. 완료되면 목록에서 <b>완료</b>를 눌러 주세요.</div>';
  openSheet((isF ? '🚜 지게차일정 ' : '🏗️ 반입일정 ') + (id ? '수정' : '등록'), body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="liftSave" data-kind="' + kind + '" data-id="' + (id || '') + '">저장</button>');
}
/*   ― 한 날짜에 여러 품목 · 한 품목에 규격×수량 여러 줄 (v38) */
function orderSheetRows() {
  return Array.prototype.slice.call(document.querySelectorAll('#of_rows .of-row'));
}
/* 규격 줄 하나 — 규격 + 수량 (+ 빼기) */
function orderLineHTML(n, line) {
  line = line || {};
  return '<div class="of-line">' +
    '<label class="field of-spec"><span>규격</span><input data-f="spec" value="' + esc(line.spec || '') + '" placeholder="예) 100A"></label>' +
    '<label class="field of-qty"><span>수량 (EA)</span><input data-f="qty" inputmode="numeric" value="' + esc(eaStrip(line.qty || '')) + '" placeholder="예) 3"></label>' +
    '<button type="button" class="of-line-del" data-act="orderLineDel" aria-label="이 규격 줄 빼기">✕</button>' +
    '</div>';
}
/* 품목 한 덩이 — 품명 · (규격×수량 줄들) · 비고 */
function orderItemRow(i, o, lone) {
  o = o || {};
  var lines = (o.lines && o.lines.length) ? o.lines : [{ spec: o.spec || '', qty: o.qty || '' }];
  return '<div class="of-row' + (lone ? ' lone' : '') + '" data-i="' + i + '">' +
    (lone ? '' : '<div class="of-row-head"><span>품목 ' + (i + 1) + '</span>' +
      '<button type="button" class="of-row-del" data-act="orderRowDel" aria-label="이 품목 줄 빼기">✕</button></div>') +
    '<label class="field of-name"><span>품명</span><input data-f="item" value="' + esc(o.item || '') + '" placeholder="예) 직관클램프"></label>' +
    '<div class="of-lines" data-lines="' + i + '">' + lines.map(function (l, n) { return orderLineHTML(n, l); }).join('') + '</div>' +
    '<button type="button" class="of-line-add" data-act="orderLineAdd">＋ 규격 추가</button>' +
    '<label class="field"><span>비고</span><input data-f="memo" value="' + esc(o.memo || '') + '" placeholder="예) 급한 건"></label>' +
    '</div>';
}
/* 저장용 — 품명 · 비고 · [{규격, 수량}] (완전히 빈 줄은 버린다) */
function readOrderBlock(b) {
  var out = { item: (b.querySelector('[data-f="item"]').value || '').trim(), memo: (b.querySelector('[data-f="memo"]').value || '').trim(), lines: [] };
  Array.prototype.forEach.call(b.querySelectorAll('.of-line'), function (ln) {
    var sp = (ln.querySelector('[data-f="spec"]').value || '').trim();
    var qt = (ln.querySelector('[data-f="qty"]').value || '').trim();
    if (!sp && !qt) { return; }
    out.lines.push({ spec: sp, qty: eaStrip(qt) });
  });
  return out;
}
/* 규격 줄들 → DB 에 담을 규격/수량.
   · 1줄이면 지금까지처럼 규격 · 수량을 따로 (카드에 규격 줄 + 수량 배지)
   · 2줄 이상이면 `100A × 3개 · 300A × 3개` 한 덩이로 규격 칸에 담는다 */
function orderSpecQty(lines) {
  var ls = (lines || []).filter(function (l) { return l && (l.spec || l.qty); });
  if (!ls.length) { return { spec: '', qty: '' }; }
  if (ls.length === 1) { return { spec: ls[0].spec || '', qty: ls[0].qty || '' }; }
  return {
    spec: ls.map(function (l) {
      return (l.spec && l.qty) ? (l.spec + ' × ' + l.qty) : (l.spec || l.qty);
    }).join(' · '),
    qty: ''
  };
}
/* 저장된 규격 한 덩이를 규격 줄들로 되돌린다 (수정 시트) */
function orderSpecLines(o) {
  var sp = String((o && o.spec) || '');
  if (sp.indexOf(' · ') >= 0 || sp.indexOf(' × ') >= 0) {
    return sp.split('·').map(function (part) {
      var t = part.trim();
      var k = t.indexOf(' × ');
      if (k < 0) { return { spec: t, qty: '' }; }
      return { spec: t.slice(0, k).trim(), qty: eaStrip(t.slice(k + 3).trim()) };
    });
  }
  return [{ spec: sp, qty: eaStrip((o && o.qty) || '') }];
}
/* 품목 번호 · 규격 줄 빼기 버튼 · ＋ 품목 추가 문구를 줄 수에 맞춘다 */
function orderRowsSync() {
  var rows = orderSheetRows();
  rows.forEach(function (r, i) {
    var lab = r.querySelector('.of-row-head span');
    if (lab) { lab.textContent = '품목 ' + (i + 1); }
    var del = r.querySelector('.of-row-del');
    if (del) { del.setAttribute('aria-label', rows.length > 1 ? '이 품목 줄 빼기' : '품목 칸 비우기'); }
    var lines = r.querySelectorAll('.of-line');
    Array.prototype.forEach.call(lines, function (ln, n) {
      var ld = ln.querySelector('.of-line-del');
      if (ld) { ld.setAttribute('aria-label', lines.length > 1 ? '이 규격 줄 빼기' : '규격 칸 비우기'); }
    });
  });
  var add = document.querySelector('.of-add');
  if (add) { add.textContent = rows.length > 1 ? '＋ 품목 추가 · ' + rows.length + '개' : '＋ 품목 추가'; }
  return rows.length;
}
function openOrderSheet(id) {
  if (!liftEditOk()) { return; }
  var o = id ? orderById(id) : null;
  var note = '<div class="hint">등록하면 <b>입고 중</b>으로 들어가고, 물건이 오면 <b>✓ 완료</b>를 눌러 주세요.</div>';
  var body;
  if (o) {
    /* 수정 — 그 1건만 (주문일 · 품명 · 규격×수량 · 비고) */
    body =
      '<div class="sect">' +
      '<label class="field"><span>주문일</span><input type="date" id="of_date" value="' + esc(o.date) + '"></label>' +
      '</div>' +
      '<div class="of-items" id="of_rows">' +
      orderItemRow(0, { item: o.item, memo: o.memo, lines: orderSpecLines(o) }, true) +
      '</div>' + note;
  } else {
    /* 등록 — 주문일 하나에 품목 줄 여러 개, 품목마다 규격×수량 줄 여러 개 */
    body =
      '<div class="sect">' +
      '<label class="field"><span>주문일</span><input type="date" id="of_date" value="' + esc(todayKey()) + '"></label>' +
      '</div>' +
      '<div class="of-items">' +
      '<div class="of-items-head"><b>품목</b><span class="muted">한 날짜에 여러 개를 한 번에 넣을 수 있어요</span></div>' +
      '<div id="of_rows">' + orderItemRow(0, null) + '</div>' +
      '<button class="of-add" data-act="orderRowAdd">＋ 품목 추가</button>' +
      '</div>' + note;
  }
  openSheet('📦 자재 주문 ' + (o ? '수정' : '등록'), body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    '<button class="btn btn-primary" data-act="orderSave" data-id="' + (id || '') + '">저장</button>');
  orderRowsSync();
}
function openToolSheet(id) {
  if (!liftEditOk()) { return; }
  var t = id ? toolById(id) : null;
  var cat = t ? t.category : (state.ui.toolFilter !== 'all' ? state.ui.toolFilter : '공도구');
  var opts = TOOL_CATS.map(function (x) {
    return '<option value="' + x + '"' + (cat === x ? ' selected' : '') + '>' + x + '</option>';
  }).join('');
  var body =
    '<div class="sect big-form">' +
    '<label class="field big"><span>분류</span><select id="tl_cat">' + opts + '</select></label>' +
    '<label class="field big"><span>품명</span><input id="tl_name" value="' + esc(t ? t.name : '') + '" placeholder="예) 수동 용접기"></label>' +
    '<label class="field big"><span>갯수</span><input id="tl_qty" type="number" inputmode="numeric" min="0" step="1" value="' + (t ? (t.quantity || 0) : '1') + '" placeholder="예) 4"></label>' +
    '<label class="field"><span>비고 <span class="muted">(선택)</span></span><input id="tl_memo" value="' + esc(t ? t.memo : '') + '" placeholder="예) 케이블 교체 필요"></label>' +
    '</div>' +
    '<div class="hint">같은 품목이 여러 개면 <b>품명</b> 하나에 <b>갯수</b>만 넣으면 됩니다. (예: 수동 용접기 · 4개)</div>';
  openSheet('🧰 공도구 ' + (id ? '수정' : '추가'), body,
    '<button class="btn btn-ghost" data-act="closeSheet">취소</button>' +
    (id ? '<button class="btn btn-danger" data-act="toolDel" data-id="' + id + '">삭제</button>' : '') +
    '<button class="btn btn-primary" data-act="toolSave" data-id="' + (id || '') + '">저장</button>');
}

function toolBump(id, d) {
  if (!liftEditOk()) { return; }
  var t = toolById(id);
  if (!t) { return; }
  var v = Math.max(0, (t.quantity || 0) + d);
  if (v === t.quantity) { return; }
  t.quantity = v;
  apiWrite({
    m: 'PATCH', path: '/rest/v1/shared_tools?id=' + sbEq(id), prefer: 'return=minimal', label: '공도구 갯수',
    body: { quantity: v }
  });
  render();
}

/* 원본 엑셀(3장) 양식으로 내보내기 — 갯수만큼 품명-1 ~ 품명-N 으로 펼친다 */
function exportToolsXlsx() {
  var wb = XLSX.utils.book_new();
  var widths = [{ wch: 6.13 }, { wch: 10.76 }, { wch: 11.38 }, { wch: 15 }, { wch: 15.76 }, { wch: 6.51 }, { wch: 5.76 }, { wch: 28.13 }, { wch: 10.26 }];
  TOOL_CATS.forEach(function (cat) {
    var meta = TOOL_META[cat] || { sheet: cat, title: cat + ' LIST' };
    var list = state.sharedTools.filter(function (t) { return t.category === cat; });
    var aoa = [
      [meta.title, '', '', '', '', '', '', '', ''],
      [],
      ['점검위치', '', '', TOOL_HEAD.loc, '', '신청자', '', TOOL_HEAD.applicant, '(서명)'],
      ['점검시간', '', '', TOOL_HEAD.time, '', '점검자', '', '', '(서명)'],
      [],
      ['No.', '점검일', '공종', '업체명', '품명', '정상', '불량', '지적내용', '조치여부']
    ];
    var n = 0;
    var dateCells = [];
    list.forEach(function (t) {
      var q = Math.max(1, parseInt(t.quantity, 10) || 0);
      for (var i = 1; i <= q; i++) {
        n++;
        var r = aoa.length;
        aoa.push([
          n, t.checkDate ? new Date(t.checkDate + 'T00:00:00') : new Date(),
          t.trade || '설비', t.company || '한양이엔지(PCW)',
          t.name + '-' + i,
          t.status === '불량' ? '' : 'O',
          t.status === '불량' ? 'O' : '',
          t.status === '불량' ? (t.memo || '') : '',
          ''
        ]);
        dateCells.push('B' + (r + 1));
      }
    });
    if (!n) { aoa.push(['', '', '', '', '(등록된 품목 없음)', '', '', '', '']); }
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = widths;
    ws['!rows'] = [{ hpt: 27.75 }, {}, {}, { hpt: 17.25 }];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 2 } },
      { s: { r: 2, c: 3 }, e: { r: 2, c: 4 } },
      { s: { r: 2, c: 5 }, e: { r: 2, c: 6 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 2 } },
      { s: { r: 3, c: 5 }, e: { r: 3, c: 6 } }
    ];
    dateCells.forEach(function (ref) {
      if (ws[ref]) { ws[ref].z = 'mm-dd-yy'; }
    });
    XLSX.utils.book_append_sheet(wb, ws, meta.sheet.slice(0, 31));
  });
  XLSX.writeFile(wb, '한양이엔지(PCW) 공도구 점검 리스트_' + todayKey().replace(/-/g, '') + '.xlsx');
}

/* =========================================================
   연락처 (기술인) — 인원 시트 · 휴대폰 주소록 저장용 .vcf
   · 이름 · 직종 · 연락처 · 생년월일만 넣고, 단가(daily_rate)는 절대 넣지 않는다
   ========================================================= */
function openContactSheet(id) {
  var w = personById(id);
  if (!w) { toast('연락처 정보를 찾지 못했어요.<br>연결을 확인하고 다시 시도해 주세요.'); return; }
  var tel = phoneDigits(w.phone);
  var mine = !!(state.auth && state.auth.personId === w.id);
  var born = contactBirthLine(w);
  var hidden = (born === '비공개');
  var body =
    '<div class="ct-hero">' +
    '<span class="av lg">' + esc(String(w.name || '?').slice(0, 1)) + '</span>' +
    '<div class="ct-hero-main"><div class="ct-h-name">' + esc(w.name) + '</div>' +
    '<div class="muted">' + esc(w.job || '기술인') + ' · ' + esc(teamLabel(w.teamId)) + ' · 한양이엔지(주) PCW</div></div>' +
    '</div>' +
    '<div class="ct-kv"><span>연락처</span><b>' + (tel ? esc(phonePretty(w.phone)) : '미등록') + '</b></div>' +
    '<div class="ct-kv"><span>생년월일</span><b' + (hidden ? ' class="ct-v-dim"' : '') + '>' + esc(born) + '</b></div>' +
    '<div class="btn-row ct-acts">' +
    '<button class="btn btn-line" data-act="contactVcard" data-id="' + w.id + '">📥 연락처에 저장</button>' +
    (tel
      ? '<a class="btn btn-line" href="tel:' + esc(tel) + '">📞 전화걸기</a>'
      : '<button class="btn btn-line" disabled>📞 번호 없음</button>') +
    '</div>' +
    '<div class="hint"><b>연락처에 저장</b>을 누르면 이름 · 전화' + (hidden ? '' : ' · 생년월일') +
    '이 담긴 .vcf 파일이 내려받아집니다. 파일을 열면 휴대폰 연락처에 <b>한양이엔지 PCW팀</b>으로 추가됩니다.</div>' +
    (state.auth && !mine ? '<div class="ct-memo-box" id="ct_memo_box">' + contactMemoBoxHTML(w) + '</div>' : '') +
    (state.auth && mine ? '<div class="hint">내 메모는 연락처 탭에서 다른 사람을 고를 때 적을 수 있어요.</div>' : '');
  openSheet('연락처', body, '<button class="btn btn-ghost" data-act="closeSheet">닫기</button>');
}

/* 시트 · 목록에 보이는 생년월일 (본인 것이거나 공개한 경우만 숫자, 아니면 비공개) */
function contactBirthLine(w) {
  var mine = !!(state.auth && state.auth.personId === w.id);
  if (w.hideBirth && !mine) { return '비공개'; }
  return w.birth ? birthText(w.birth) : '미등록';
}

/* 연락처 시트의 메모 칸 (나만 보는 메모 · 저자 = 지금 로그인한 사람) */
function contactMemoBoxHTML(w) {
  var memo = myMemoOf(w.id);
  var at = (myMemos()[w.id] || {}).at;
  var stateTxt = memo ? ('저장됨' + (at ? ' · ' + kstDate(at) + ' ' + kstHM(at) : '')) : '메모는 나에게만 보입니다';
  return '<div class="ct-memo-t">메모</div>' +
    '<textarea id="ct_memo" class="ct-memo-in" rows="3" maxlength="300" placeholder="이 사람에 대해 나만 보는 메모">' + esc(memo) + '</textarea>' +
    '<div class="btn-row ct-memo-acts">' +
    '<button class="btn btn-line sm" data-act="saveContactMemo" data-id="' + w.id + '">저장</button>' +
    '<button class="btn btn-ghost sm' + (memo ? '' : ' hide') + '" id="ct_memo_clr" data-act="clearContactMemo" data-id="' + w.id + '">지우기</button>' +
    '</div>' +
    '<div class="ct-memo-state" id="ct_memo_state">' + esc(stateTxt) + '</div>';
}

/* vCard 값 이스케이프 (역슬래시 · 줄바꿈 · 쉼표 · 세미콜론) */
function vcEsc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/\\/g, '\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}
/* vCard 3.0 · UTF-8 — 안드로이드·아이폰 연락처가 그대로 읽는 형식 */
function vcardText(w) {
  var name = String(w.name || '').trim();
  var tel = phoneDigits(w.phone);
  var mine = !!(state.auth && state.auth.personId === w.id);
  var bdOpen = !w.hideBirth || mine;   /* 생년월일 비공개면 BDAY 를 넣지 않는다 */
  var bd = bdOpen && /^\d{4}-\d{2}-\d{2}$/.test(String(w.birth || '')) ? String(w.birth) : '';
  var lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  lines.push('N:;' + vcEsc(name) + ';;;');
  lines.push('FN:' + vcEsc(name));
  lines.push('ORG:한양이엔지 PCW팀');
  if (tel) { lines.push('TEL;TYPE=CELL:' + vcEsc(phonePretty(w.phone) || tel)); }
  if (bd) { lines.push('BDAY:' + bd); }
  lines.push('END:VCARD');
  return lines.join('\r\n') + '\r\n';
}
function downloadVcard(w) {
  var text = vcardText(w);
  var safe = String(w.name || '연락처').replace(/[\\/:*?"<>|\s]/g, '');
  var fname = '한양PCW_' + (safe || '연락처') + '.vcf';
  try {
    var blob = new Blob([text], { type: 'text/vcard;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fname;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { if (a.parentNode) { a.parentNode.removeChild(a); } } catch (e) { /* noop */ }
      try { URL.revokeObjectURL(url); } catch (e2) { /* noop */ }
    }, 2500);
    toast('<b>' + esc(w.name) + '</b> 님 연락처 파일을 내려받았어요<br>파일을 열면 연락처에 추가됩니다');
  } catch (err) {
    toast('연락처 파일을 만들지 못했어요 · 다시 시도해 주세요.');
  }
}


/* =========================================================
   이벤트 · 시작
   ========================================================= */
/* 보호구 팀 필터 — 꾹 누르기(0.48초)로 순서 바꾸기 모드 (v33)
   · .ppe2-team[data-ppe-lp] 만 (전체는 고정)
   · 손가락이 10px 넘게 움직이거나 손을 떼면 취소
   · 모바일 WebView 는 pointer 이벤트가 없을 수 있어 touch 도 함께 본다 */
var ppeLpTimer = null, ppeLpFiredAt = 0, ppeLpStartX = 0, ppeLpStartY = 0;
function ppeLpBegin(e) {
  var el = e.target && e.target.closest ? e.target.closest('.ppe2-team[data-ppe-lp]') : null;
  if (!el) { return; }
  if (state.ui.ppeTeamOrder || liftRo()) { return; /* 기술인 보기 전용에서는 순서 바꾸기 금지 */ }
  ppeLpClear();
  ppeLpStartX = e.clientX || 0; ppeLpStartY = e.clientY || 0;
  ppeLpTimer = setTimeout(function () {
    ppeLpTimer = null;
    ppeLpFiredAt = Date.now();
    state.ui.ppeTeamOrder = true;
    render();
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (err) { /* noop */ } }
    toast('팀 순서 바꾸기 · <b>◀ ▶</b> 로 옮기고 <b>완료</b>를 누르세요');
  }, 480);
}
function ppeLpMove(e) {
  if (!ppeLpTimer) { return; }
  var dx = Math.abs((e.clientX || 0) - ppeLpStartX), dy = Math.abs((e.clientY || 0) - ppeLpStartY);
  if (dx > 10 || dy > 10) { ppeLpClear(); }
}
function ppeLpClear() {
  if (ppeLpTimer) { clearTimeout(ppeLpTimer); ppeLpTimer = null; }
}

/* 자료실 꾹 누르기 (0.48초) — 분류 칩 → 이름·아이콘 변경 (v41) / 자료 카드 → 자료 이름 변경 (v44) */
var resLpTimer = null, resLpFiredAt = 0, resLpX = 0, resLpY = 0;
function resLpTarget(e) {
  var t = e.target;
  if (!t || !t.closest) { return null; }
  return t.closest('.res-chip[data-res-lp]') || t.closest('.res-card[data-res-lp]');
}
function resLpBegin(e) {
  var el = resLpTarget(e);
  if (!el) { return; }
  resLpClear();
  resLpX = e.clientX || 0; resLpY = e.clientY || 0;
  var key = el.getAttribute('data-cat');
  var id = el.getAttribute('data-id');
  var onCard = el.classList.contains('res-card');
  resLpTimer = setTimeout(function () {
    resLpTimer = null;
    resLpFiredAt = Date.now();
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (err) { /* noop */ } }
    if (onCard) { openResTitleEdit(id); } else { openResCatEdit(key); }
  }, 480);
}
function resLpMove(e) {
  if (!resLpTimer) { return; }
  var dx = Math.abs((e.clientX || 0) - resLpX), dy = Math.abs((e.clientY || 0) - resLpY);
  if (dx > 10 || dy > 10) { resLpClear(); }
}
function resLpClear() {
  if (resLpTimer) { clearTimeout(resLpTimer); resLpTimer = null; }
}

function onClick(e) {
  /* 보호구 팀 버튼을 길게 누른 직후의 클릭은 팀 선택으로 번지지 않게 한다 (v33) */
  if (ppeLpFiredAt && Date.now() - ppeLpFiredAt < 800) {
    var lpEl = e.target.closest ? e.target.closest('.ppe2-teams') : null;
    if (lpEl) { e.preventDefault(); return; }
  }
  /* 자료실 분류 칩을 꾹 누른 직후의 클릭은 분류 선택으로 번지지 않게 한다 (v41) */
  if (resLpFiredAt && Date.now() - resLpFiredAt < 800) {
    var rcEl = e.target.closest ? e.target.closest('.res-chips') : null;
    if (rcEl) { e.preventDefault(); return; }
  }
  /* 자료실 자료 카드를 꾹 누른 직후의 클릭은 자료 열기로 번지지 않게 한다 (v44) */
  if (resLpFiredAt && Date.now() - resLpFiredAt < 800) {
    var rcCard = e.target.closest ? e.target.closest('.res-card') : null;
    if (rcCard) { e.preventDefault(); return; }
  }
  /* 인원 선택 체크박스는 상세 열기(data-act)로 번지지 않게 먼저 처리 */
  var tgt = e.target;
  if (tgt && tgt.matches && tgt.matches('input.bulk-chk')) {
    var cid = tgt.getAttribute('data-id');
    if (tgt.checked) { bulkSel[cid] = 1; } else { delete bulkSel[cid]; }
    syncBulkUI();
    return;
  }
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el) { return; }
  var act = el.getAttribute('data-act');
  if (act === 'closeSheet' && el.classList.contains('sheet-bg')) { closeSheet(); return; }
  var fn = ACTIONS[act];
  if (!fn) { return; }
  e.preventDefault();
  try {
    var r = fn(el, e);
    if (r && r.catch) { r.catch(function (err) { toast('처리하지 못했어요 · ' + esc(err && err.message || err)); }); }
  } catch (err) {
    toast('처리하지 못했어요 · ' + esc(err && err.message || err));
  }
}

function onInput(e) {
  var el = e.target;
  if (el.hasAttribute && el.hasAttribute('data-draft') && state.draft) {
    state.draft[el.getAttribute('data-draft')] = el.value;
  }
  if (el.hasAttribute && el.hasAttribute('data-search')) {
    var key = el.getAttribute('data-search');
    state.ui['q_' + key] = el.value;
    var clr = document.querySelector('[data-act="searchClear"][data-search="' + key + '"]');
    if (clr) { clr.classList.toggle('hide', !el.value); }
    applyNameFilters();
    return;
  }
  if (el.id === 'ppe_q') {
    state.ui.ppeQ = el.value;
    state.ui.ppePage = 1;
    state.ui.ppeShown = 5;
    render();
    var pq = document.getElementById('ppe_q');
    if (pq) { try { pq.focus(); pq.setSelectionRange(pq.value.length, pq.value.length); } catch (e) { /* noop */ } }
    return;
  }
  if (el.id === 'ppe_ear_q') {
    state.ui.ppeEarQ = el.value;
    state.ui.ppeEarPage = 1;
    state.ui.ppeEarShown = 5;
    render();
    var eq = document.getElementById('ppe_ear_q');
    if (eq) { try { eq.focus(); eq.setSelectionRange(eq.value.length, eq.value.length); } catch (e) { /* noop */ } }
    return;
  }
  if (el.id === 'ppe_issue_q') {
    state.ui.ppeIssueQ = el.value;
    state.ui.ppeIssuePage = 1;
    state.ui.ppeIssueShown = 5;
    render();
    var iq = document.getElementById('ppe_issue_q');
    if (iq) { try { iq.focus(); iq.setSelectionRange(iq.value.length, iq.value.length); } catch (e) { /* noop */ } }
    return;
  }
  if (el.id === 'pf_tin' || el.id === 'pf_tout') { pfAttPreview(); }
  if (el.id === 'pf_type') { pfAttPreview(); }
  if (el.id === 'mg_in' || el.id === 'mg_out') { mgPreview(); }
  if (el.id === 'el_start' || el.id === 'el_end' || el.id === 'el_date') { earlyLeavePreview(); }
}

function onChange(e) {
  var el = e.target;
  /* 보호구 서명지 날짜 선택 (v41) — 달력에서 고른 날짜로 바로 이동 */
  if (el.id === 'ppe_date') {
    var pk = /^\d{4}-\d{2}-\d{2}$/.test(String(el.value || '')) ? el.value : todayKey();
    state.ui.ppeDate = pk > todayKey() ? todayKey() : pk;
    render();
    return;
  }
  if (el.id === 'li_privacy') {
    state.ui.privacyChecked = !!el.checked;
  }
  if (el.id === 'li_sensitive') {
    state.ui.sensitiveChecked = !!el.checked;
  }
  if (el.id === 'li_job') {
    toggleLoginPass(el.value === LOGIN_ADMIN_LABEL);
  }
  if (el.id === 'patt_date' || el.id === 'patt_in' || el.id === 'patt_out') {
    pattPreview();
  }
  if (el.id === 'mg_in' || el.id === 'mg_out') { mgPreview(); }
  if (el.id === 'el_start' || el.id === 'el_end' || el.id === 'el_date') { earlyLeavePreview(); }
  if (el.classList && el.classList.contains('bulk-chk')) {
    var bid = el.getAttribute('data-id');
    if (el.checked) { bulkSel[bid] = 1; } else { delete bulkSel[bid]; }
    syncBulkUI();
  }
  if (el.id === 'bulkDate') { state.ui.bulkDate = el.value || todayKey(); }
  if (el.id === 'eduDate' || el.id === 'eduSheetDate') {
    state.ui.eduPlanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(el.value || '')) ? el.value : '';
    if (el.id === 'eduSheetDate') { refreshEduSheet('plan'); }
    render();
    return;
  }
  if (el.id === 'bulkGsSel') {
    var cust = $('#bulkCustom');
    if (cust) { cust.classList.toggle('hide', el.value !== 'custom'); }
    if (el.value === 'custom') { bulkPreview(); }
  }
  if (el.id === 'bulk_in' || el.id === 'bulk_out') { bulkPreview(); }
  if (el.id === 'mg_date') {
    var mp = me();
    var md = el.value || todayKey();
    var ma = mp ? (mp.attendance || {})[md] : null;
    if ($('#mg_in')) { $('#mg_in').value = ma && ma.in ? ma.in : ''; }
    if ($('#mg_out')) { $('#mg_out').value = ma && ma.out ? ma.out : ''; }
    mgPreview();
  }
  if (el.id === 'pf_adate') {
    var pp = personById(state.ui.personOpen || '');
    var dd = el.value || todayKey();
    var aa = pp ? (pp.attendance || {})[dd] : null;
    if ($('#pf_tin')) { $('#pf_tin').value = aa && aa.in ? aa.in : ''; }
    if ($('#pf_tout')) { $('#pf_tout').value = aa && aa.out ? aa.out : ''; }
    if ($('#pf_type')) { $('#pf_type').value = (aa && workTypeOk(aa.type)) ? aa.type : ''; }
    pfAttPreview();
  }
  if (el.id === 'lp_kind') { proxyKindSync(); }
  if (el.id === 'rf_reason') {
    var rw = $('#rfEtcWrap');
    if (rw) { rw.classList.toggle('hide', el.value !== '개인사유(직접입력)'); }
  }
  if (el.id === 'resignReason') {
    var wrap = $('#resignEtcWrap');
    if (wrap) {
      if (el.value === '개인사유(직접입력)') { wrap.classList.remove('hide'); }
      else { wrap.classList.add('hide'); }
    }
  }
  if (el.classList && el.classList.contains('pdf-in')) {
    handlePdfUpload(el);
  }
  if (el.id === 'rs_file') { resFilePicked(el); }
}

function onKey(e) {
  if (e.key !== 'Enter') { return; }
  var id = e.target && e.target.id;
  if (id && /^tq_/.test(id)) {
    e.preventDefault();
    var btn = document.querySelector('[data-act="toolQtySave"][data-id="' + id.slice(3) + '"]');
    if (btn) { btn.click(); }
    return;
  }
  if (id && /^li_(name|birth|phone)$/.test(id)) {
    e.preventDefault();
    ACTIONS.loginSubmit();
  }
}

window.pcwSyncChanged = function () { renderSync(); };
window.pcwSyncError = function (msg) {
  state.sync.err = msg;
  if (state.sync.phase === 'ok') { state.sync.phase = 'err'; }
  renderSync();
};
window.pcwAfterFlush = function () { refresh(true); };

async function boot() {
  var s = sessionRead();
  if (s) { state.auth = { personId: s.personId }; }
  state.ready = false;
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  /* 보호구 팀 · 자료실 칩 · 자료 카드 꾹 누르기 (v33 · v41 · v44) */
  document.addEventListener('pointerdown', function (e) {
    if (!e.target || !e.target.closest) { return; }
    resLpBegin(e);
    ppeLpBegin(e);
  }, true);
  document.addEventListener('pointermove', function (e) { ppeLpMove(e); resLpMove(e); }, true);
  document.addEventListener('pointerup', function () { ppeLpClear(); resLpClear(); }, true);
  document.addEventListener('pointercancel', function () { ppeLpClear(); resLpClear(); }, true);
  document.addEventListener('touchstart', function (e) {
    var t = e.touches && e.touches[0];
    if (!t) { return; }
    var ev = { target: e.target, clientX: t.clientX, clientY: t.clientY };
    resLpBegin(ev);
    ppeLpBegin(ev);
  }, true);
  document.addEventListener('touchmove', function (e) {
    var t = e.touches && e.touches[0];
    if (t) { ppeLpMove({ clientX: t.clientX, clientY: t.clientY }); resLpMove({ clientX: t.clientX, clientY: t.clientY }); }
  }, true);
  document.addEventListener('touchend', function () { ppeLpClear(); resLpClear(); }, true);
  document.addEventListener('touchcancel', function () { ppeLpClear(); resLpClear(); }, true);
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && (e.target.closest('.ppe2-team[data-ppe-lp]') || e.target.closest('.res-chip[data-res-lp]') || e.target.closest('.res-card[data-res-lp]'))) { e.preventDefault(); }
  }, true);
  setInterval(function () {
    var el = document.getElementById('liveClock');
    if (el) { el.textContent = nowHM(); }
  }, 20000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { refresh(true); pushSyncToken(); }
  });

  var ok = await loadData({ silent: false });
  if (state.auth && !personById(state.auth.personId)) {
    sessionClear();
    state.auth = null;
    render();
    if (ok) { toast('등록된 정보를 찾지 못해 다시 로그인해야 해요.'); }
  }
  /* 관리자로 로그인했던 휴대폰은 다시 열어도 관리자 화면으로 시작 */
  var sess = sessionRead();
  if (state.auth && sess && sess.role === 'admin' && canAdmin() && state.role !== 'admin') {
    state.role = 'admin';
    state.ui.timeEdit = false;
    render();
  } else if (state.auth && sess && sess.role === 'manager' && canManage() && state.role === 'worker') {
    /* 관리자 계정이 팀장 화면으로 두고 나갔던 경우도 그대로 복원 */
    state.role = 'manager';
    state.ui.timeEdit = false;
    render();
  } else if (state.auth && sess && sess.role === 'lifting' && canLifting() && state.role === 'worker') {
    /* 양중 화면으로 두고 나갔던 경우도 그대로 복원 */
    state.role = 'lifting';
    state.ui.timeEdit = false;
    render();
  }
  startAutoRefresh();
  pushSyncToken();
  loadMyMemos();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* 오프라인 캐시는 없어도 동작 */ });
  }
}

boot();
