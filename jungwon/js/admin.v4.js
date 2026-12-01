/* =========================================================
   중원 P4 PH2 신규자 서류 관리 (관리자)
   · 지정 관리자(이름+전화번호) + 관리자 암호 → 24시간 토큰
   · [📦 중원 양식 ZIP] : 서버가 {YYMMDD}_신규자 양식_김영덕팀 폴더 구조로 만들어 바로 흘려보낸다
   ========================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var AUTH_KEY = 'jw_admin_session_v2';
  var LEGACY_KEY = 'jw_admin_auth_v1';

  var S = {
    token: '', exp: 0, name: '', phone: '',
    rows: [], tab: 'active', q: '', sel: {}, openId: ''
  };

  var DOC_LABEL = {
    idcard: '신분증', edu: '건설기초이수증', photo: '증명사진',
    insurance: '건강보험자격득실확인서', career: '건설경력증명서',
    health: '건강검진', opinion: '소견서', prescription: '처방전/약봉투',
    resume: '이력서', transfer: '이관서류', sil: 'SIL No 캡쳐본', bank: '통장사본'
  };
  var DOC_ORDER = ['idcard', 'edu', 'photo', 'insurance', 'career', 'bank', 'health', 'opinion', 'prescription', 'resume', 'transfer', 'sil'];
  var JOB_ROLES = ['보통인부', '배관공', '용접공', '공사', '안전', '품질'];

  function toast(msg, ms) {
    var el = $('#toast');
    if (!el) { return; }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2800);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  function fmtPhone(v) {
    var d = digits(v).slice(0, 11);
    if (d.length < 4) { return d; }
    if (d.length < 8) { return d.slice(0, 3) + '-' + d.slice(3); }
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(d.length - 4);
  }
  function openModal(id) { var m = document.getElementById(id); if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; } }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (m) { m.classList.remove('open'); }
    if (!$('.modal.open')) { document.body.style.overflow = ''; }
  }
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(b.closest('.modal').id); });
  });
  function ymd(v) {
    var s = String(v || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.replace(/-/g, '.') : '';
  }
  function todayKst() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
  function maskRrn(v) {
    var d = digits(v);
    return d.length >= 7 ? d.slice(0, 6) + '-' + d.charAt(6) + '******' : String(v || '');
  }

  /* 은행명 — 농협·NH농협 → 농협은행, 우리 → 우리은행 (2026-12-01 서하 님) */
  function normBank(v) {
    var s = String(v == null ? '' : v).replace(/\s+/g, '');
    if (!s) { return ''; }
    if (/농협|NH/i.test(s)) { return '농협은행'; }
    if (/우리/.test(s)) { return '우리은행'; }
    return s;
  }

  /* 계좌번호 — 은행별 자리수에 맞춰 - 를 넣는다 (한양 서류관리와 같은 규칙) */
  var ACCT_PAT = {
    '국민': { 14: '6-2-6', 12: '3-2-4-3', 11: '3-2-6' },
    '신한': { 12: '3-3-6', 11: '3-2-6' },
    '우리': { 13: '4-3-6', 14: '3-6-3-2' },
    '하나': { 14: '3-6-5', 12: '3-3-6' },
    '기업': { 14: '3-6-2-3', 12: '3-2-6-1' },
    '농협': { 13: '3-4-4-2', 11: '3-2-6', 12: '3-4-5' },
    '카카오': { 13: '4-2-7' },
    '토스': { 12: '4-4-4' },
    '케이': { 12: '4-3-5', 13: '4-3-6' },
    '신협': { 12: '3-3-6' },
    '새마을': { 13: '4-4-4-1' },
    '우체국': { 14: '6-2-6' },
    '수협': { 11: '3-2-6', 12: '3-3-6' },
    '부산': { 13: '3-4-4-2' },
    '대구': { 13: '3-4-4-2' },
    '경남': { 13: '3-4-4-2' },
    '광주': { 13: '3-4-4-2' },
    '전북': { 13: '3-4-4-2' },
    '제주': { 12: '3-3-6' },
    'SC': { 11: '3-2-6' },
    '씨티': { 12: '3-3-6' }
  };
  var ACCT_GENERIC = { 10: '3-2-5', 11: '3-2-6', 12: '3-3-6', 13: '3-4-4-2', 14: '6-2-6', 15: '4-4-4-3', 16: '4-4-4-4' };

  function bankKey(b) {
    var s = String(b == null ? '' : b).replace(/\s+/g, '');
    if (!s) { return ''; }
    if (/국민|KB/i.test(s)) { return '국민'; }
    if (/신한/.test(s)) { return '신한'; }
    if (/우리/.test(s)) { return '우리'; }
    if (/하나/.test(s)) { return '하나'; }
    if (/기업|IBK/i.test(s)) { return '기업'; }
    if (/농협|NH/i.test(s)) { return '농협'; }
    if (/카카오/.test(s)) { return '카카오'; }
    if (/토스/.test(s)) { return '토스'; }
    if (/케이/.test(s)) { return '케이'; }
    if (/신협/.test(s)) { return '신협'; }
    if (/새마을/.test(s)) { return '새마을'; }
    if (/우체국/.test(s)) { return '우체국'; }
    if (/수협/.test(s)) { return '수협'; }
    if (/부산/.test(s)) { return '부산'; }
    if (/대구|iM/i.test(s)) { return '대구'; }
    if (/경남/.test(s)) { return '경남'; }
    if (/광주/.test(s)) { return '광주'; }
    if (/전북/.test(s)) { return '전북'; }
    if (/제주/.test(s)) { return '제주'; }
    if (/SC|에스씨/i.test(s)) { return 'SC'; }
    if (/씨티/.test(s)) { return '씨티'; }
    return '';
  }

  function applyPat(d, pat) {
    var out = [], i = 0;
    pat.split('-').forEach(function (n) {
      n = Number(n) || 0;
      if (!n) { return; }
      out.push(d.slice(i, i + n));
      i += n;
    });
    if (i < d.length) { out.push(d.slice(i)); }
    return out.filter(function (x) { return x !== ''; }).join('-');
  }

  function fmtAccount(v, bank) {
    var raw = String(v == null ? '' : v).trim();
    if (!raw) { return ''; }
    var d = digits(raw);
    if (!d) { return raw; }
    var table = ACCT_PAT[bankKey(bank)] || {};
    var pat = table[d.length] || ACCT_GENERIC[d.length] || '';
    if (pat) { return applyPat(d, pat); }
    return raw.indexOf('-') >= 0 ? raw.replace(/\s+/g, '') : d;
  }

  /* ---------------- 서버 호출 ---------------- */
  async function api(action, payload) {
    var body = Object.assign({ action: action }, payload || {});
    if (S.token) { body.admin_token = S.token; }
    var res = await fetch(CFG.url + CFG.adminFn, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: CFG.anon,
        Authorization: 'Bearer ' + CFG.anon
      },
      body: JSON.stringify(body)
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401) {
      logout('로그인이 만료되었습니다. 다시 로그인해 주세요.');
      throw new Error('로그인이 만료되었습니다.');
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || ('요청 실패 (' + res.status + ')'));
    }
    if (data.admin_token) { saveAuth(data.admin_token, data.exp, data.admin_name, data.admin_phone); }
    return data;
  }

  function saveAuth(token, exp, name, phone) {
    S.token = String(token || '');
    S.exp = Number(exp) || 0;
    S.name = String(name || S.name || '');
    S.phone = String(phone || S.phone || '');
    try {
      localStorage.setItem(AUTH_KEY, JSON.stringify({ token: S.token, exp: S.exp, name: S.name, phone: S.phone }));
      sessionStorage.removeItem(LEGACY_KEY);
    } catch (e) { /* 무시 */ }
  }

  function loadAuth() {
    try {
      var d = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      if (!d || !d.token || Number(d.exp || 0) <= Date.now()) { return false; }
      S.token = String(d.token);
      S.exp = Number(d.exp) || 0;
      S.name = String(d.name || '');
      S.phone = String(d.phone || '');
      return true;
    } catch (e) { return false; }
  }

  function logout(msg) {
    S.token = ''; S.exp = 0;
    try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* 무시 */ }
    $('#adminView').classList.add('hide');
    $('#loginView').classList.remove('hide');
    if (msg) { showErr(msg); }
  }

  function showErr(msg) {
    var el = $('#loginErr');
    if (!el) { return; }
    el.textContent = msg || '';
    el.classList.toggle('on', !!msg);
  }

  /* ---------------- 로그인 ---------------- */
  async function login() {
    var name = String($('#an').value || '').trim();
    var phone = fmtPhone($('#ap').value);
    var pass = $('#ac').value;
    showErr('');
    if (!name || !phone || !pass) { showErr('이름·전화번호·관리자 암호를 모두 입력해 주세요.'); return; }
    var btn = $('#loginBtn');
    btn.disabled = true;
    btn.textContent = '확인하는 중…';
    try {
      var res = await fetch(CFG.url + CFG.adminFn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CFG.anon, Authorization: 'Bearer ' + CFG.anon },
        body: JSON.stringify({ action: 'login', name: name, phone: phone, passcode: pass })
      });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok || !data || data.ok !== true) {
        showErr((data && data.error) || '관리자로 들어갈 수 없습니다.');
        return;
      }
      if (!data.admin_token) { showErr('로그인 정보를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); return; }
      saveAuth(data.admin_token, data.exp, data.admin_name || name, data.admin_phone || phone);
      startAdmin();
    } catch (e) {
      showErr('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
      btn.textContent = '들어가기';
    }
  }

  function startAdmin() {
    $('#loginView').classList.add('hide');
    $('#adminView').classList.remove('hide');
    $('#whoami').textContent = S.name ? (S.name + ' 님') : '';
    load();
  }

  /* ---------------- 목록 ---------------- */
  function isArchived(r) { return !!r.archived_at; }
  function statusOf(r) {
    if (r.status === 'resigned') { return '퇴사'; }
    if (isArchived(r)) { return '취합완료'; }
    if (r.status === 'hold') { return '보류'; }
    if (r.status === 'hired') { return '확정'; }
    return '진행중';
  }
  function inTab(r, tab) {
    if (tab === 'all') { return r.status !== 'cancelled'; }
    if (tab === 'archived') { return isArchived(r); }
    if (tab === 'hold') { return !isArchived(r) && r.status === 'hold'; }
    if (tab === 'hired') { return !isArchived(r) && r.status === 'hired'; }
    if (tab === 'resigned') { return r.status === 'resigned'; }
    return !isArchived(r) && r.status === 'submitted';
  }
  function editCount(r) { return Array.isArray(r.edit_history) ? r.edit_history.length : 0; }

  function filtered() {
    var q = S.q.toLowerCase().replace(/\s+/g, '');
    return S.rows.filter(function (r) {
      if (!inTab(r, S.tab)) { return false; }
      if (!q) { return true; }
      var hay = [r.name, digits(r.phone), r.job_role].join('').toLowerCase().replace(/\s+/g, '');
      return hay.indexOf(q) >= 0;
    });
  }

  function render() {
    var counts = { active: 0, archived: 0, hold: 0, hired: 0, resigned: 0, all: 0 };
    S.rows.forEach(function (r) { if (r.status !== 'cancelled') { counts.all++; } });
    Object.keys(counts).forEach(function (k) {
      if (k === 'all') { return; }
      counts[k] = S.rows.filter(function (r) { return inTab(r, k); }).length;
    });
    $('#cntActive').textContent = counts.active;
    $('#cntArchived').textContent = counts.archived;
    $('#cntHold').textContent = counts.hold;
    $('#cntHired').textContent = counts.hired;
    $('#cntResigned').textContent = counts.resigned;
    $('#cntAll').textContent = counts.all;
    $('#statAll').textContent = counts.all;
    $('#statWelder').textContent = S.rows.filter(function (r) { return r.is_welder && r.status !== 'cancelled'; }).length;
    var t = todayKst();
    $('#statToday').textContent = S.rows.filter(function (r) { return String(r.created_at || '').slice(0, 10) === new Date(t).toISOString().slice(0, 10); }).length;

    $$('#tabs .tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === S.tab); });

    var list = filtered();
    var body = $('#list');
    if (!list.length) {
      body.innerHTML = '';
      $('#empty').classList.remove('hide');
      $('#empty').textContent = S.q ? '검색 결과가 없습니다.' : '아직 제출된 서류가 없습니다.';
      return;
    }
    $('#empty').classList.add('hide');
    body.innerHTML = list.map(function (r) {
      var id = String(r.id);
      var ed = editCount(r);
      return '<tr>'
        + '<td class="c-chk"><input type="checkbox" data-sel="' + id + '"' + (S.sel[id] ? ' checked' : '') + ' style="width:17px;height:17px;accent-color:#2F6BFF"></td>'
        + '<td class="c-name"><button type="button" class="linkbtn" data-open="' + id + '" style="font-weight:900;color:#14213D;text-decoration:underline">' + esc(r.name || '') + '</button>'
        + (r.is_welder ? '<span class="wbadge">용접</span>' : '') + (ed ? ' <span title="본인 수정 이력" style="color:#B54708;font-size:11px">✏️</span>' : '') + '</td>'
        + '<td>' + esc(r.job_role || '') + '</td>'
        + '<td>' + esc(r.birth6 || '') + '</td>'
        + '<td>' + esc(fmtPhone(r.phone)) + '</td>'
        + '<td>' + esc(fmtPhone(r.emergency_phone)) + '</td>'
        + '<td>' + esc(ymd(r.created_at)) + '</td>'
        + '<td>' + (ed ? '<span style="color:#B54708;font-weight:900">수정됨 ' + ed + '</span>' : '') + '</td>'
        + '<td>' + esc(statusOf(r)) + '</td>'
        + '</tr>';
    }).join('');
    $('#chkAll').checked = list.length > 0 && list.every(function (r) { return !!S.sel[String(r.id)]; });
  }

  async function load() {
    try {
      var d = await api('list');
      S.rows = Array.isArray(d.rows) ? d.rows : [];
      render();
    } catch (e) {
      toast(e.message || '목록을 불러오지 못했습니다.', 3600);
    }
  }

  /* ---------------- ZIP ---------------- */
  function selectedIds() {
    var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    if (ids.length) { return ids; }
    return filtered().map(function (r) { return String(r.id); });
  }

  async function downloadZip(kind, label) {
    var ids = selectedIds();
    if (!ids.length) { toast('내려받을 인원이 없습니다.', 3000); return; }
    try {
      var d = await api('zip_ticket', { ids: ids, kind: kind });
      toast((label || 'ZIP') + ' 준비 완료 — 다운로드를 시작합니다. (' + ids.length + '명)', 3600);
      window.location.href = d.url;
    } catch (e) {
      toast(e.message || 'ZIP을 만들지 못했습니다.', 4000);
    }
  }

  /* ---------------- 상세 ---------------- */
  function rowById(id) {
    for (var i = 0; i < S.rows.length; i++) { if (String(S.rows[i].id) === String(id)) { return S.rows[i]; } }
    return null;
  }
  function fileList(r) { return Array.isArray(r.files_json) ? r.files_json : []; }
  function fileOf(r, type) { return fileList(r).filter(function (f) { return f && f.type === type; })[0] || null; }

  function fieldRow(label, value) {
    return '<b>' + esc(label) + '</b><span>' + (value ? esc(value) : '<span style="color:#98A2B3">-</span>') + '</span>';
  }

  function fileRows(r) {
    var out = '';
    DOC_ORDER.forEach(function (key) {
      var fs = fileList(r).filter(function (f) { return f && f.type === key; });
      fs.forEach(function (f, i) {
        var nm = String(f.name || key);
        var extra = key === 'health' ? (' · ' + esc(f.exam_type || '') + ' ' + esc(f.exam_date || '')) : '';
        out += '<div class="filerow">'
          + '<div class="fn">' + esc(DOC_LABEL[key] || key) + ' — ' + esc(nm) + extra + '</div>'
          + '<button type="button" data-view="' + esc(f.path) + '" data-name="' + esc(nm) + '">👁️ 보기</button>'
          + '<button type="button" data-down="' + esc(f.path) + '" data-name="' + esc(nm) + '">⬇️ 저장</button>'
          + '</div>';
      });
    });
    if (!out) { out = '<div class="filerow"><div class="fn" style="color:#98A2B3">올린 서류가 없습니다.</div></div>'; }
    return out;
  }

  function upRows(r) {
    var types = ['idcard', 'edu', 'photo', 'insurance', 'career', 'bank', 'health', 'opinion', 'prescription', 'resume', 'transfer', 'sil'];
    return '<div class="editg">' + types.map(function (t) {
      return '<div class="field"><label>+' + esc(DOC_LABEL[t]) + '</label>'
        + '<button type="button" class="btn ghost sm" data-up="' + t + '" style="height:36px;font-size:12px">파일 선택</button></div>';
    }).join('') + '</div>';
  }

  function statusBtns(r) {
    var cur = r.status === 'resigned' ? 'resigned' : (isArchived(r) ? 'archived' : (r.status || 'submitted'));
    var defs = [
      ['submitted', '진행중'], ['archived', '취합완료'], ['hold', '보류'], ['hired', '확정'], ['resigned', '퇴사']
    ];
    return '<div class="stline">' + defs.map(function (d) {
      return '<button type="button" class="stbtn' + (cur === d[0] ? ' on' : '') + '" data-st="' + d[0] + '">' + d[1] + '</button>';
    }).join('') + '<button type="button" class="stbtn" data-del="1" style="color:#B42318;border-color:#FDA29B">입사취소(삭제)</button></div>';
  }

  function selectHtml(sel, opts, cur) {
    return '<select ' + sel + '>' + opts.map(function (o) {
      return '<option value="' + esc(o) + '"' + (String(cur) === String(o) ? ' selected' : '') + '>' + esc(o) + '</option>';
    }).join('') + '</select>';
  }

  function openDetail(id) {
    var r = rowById(id);
    if (!r) { return; }
    S.openId = String(id);
    $('#detailTitle').textContent = (r.name || '') + ' 님 제출 정보';
    var ed = Array.isArray(r.edit_history) ? r.edit_history : [];
    var notes = Array.isArray(r.admin_notes) ? r.admin_notes : [];
    var welder = !!r.is_welder;

    var h = '';
    h += '<div style="font-size:12px;color:#667085;line-height:1.6;margin:0 0 6px">제출 ' + esc(ymd(r.created_at)) + ' · ' + esc(fmtPhone(r.phone))
      + (ed.length ? ' · <b style="color:#B54708">✏️ 본인 수정 ' + ed.length + '회</b>' : '') + '</div>';
    h += statusBtns(r);

    h += '<div class="dsec"><h4>기본 정보</h4><div class="kv2">'
      + fieldRow('성명', r.name)
      + fieldRow('생년월일', r.birth6)
      + fieldRow('성별', r.gender)
      + fieldRow('주민번호', maskRrn(r.rrn))
      + fieldRow('연락처', fmtPhone(r.phone))
      + fieldRow('기종', r.phone_os)
      + '<b>주소</b><span>' + esc(r.address || '-') + '</span>'
      + '</div></div>';

    h += '<div class="dsec"><h4>직종 · 지급품</h4><div class="kv2">'
      + fieldRow('직종', r.job_role)
      + fieldRow('용접사', welder ? '예' : '아니오')
      + fieldRow('안전화', (r.shoe_size ? r.shoe_size + 'mm' : '') + (r.shoe_owned ? ' · 보유 ' + r.shoe_owned : ''))
      + fieldRow('조끼', r.vest_size)
      + fieldRow('혈액형', r.blood_type)
      + fieldRow('TBM리더', String(r.tbm_leader || '') === 'X' ? '없음 X' : ymd(r.tbm_leader))
      + fieldRow('TL증', String(r.tl_cert || '') === 'X' ? '없음 X' : (r.tl_cert ? '있음 O' : '-'))
      + fieldRow('건설기초이수증', ymd(r.safety_edu_date))
      + '</div></div>';

    h += '<div class="dsec"><h4>비상연락망 · 경력</h4><div class="kv2">'
      + fieldRow('비상연락망', fmtPhone(r.emergency_phone) + (r.emergency_relation ? ' (' + r.emergency_relation + ')' : ''))
      + fieldRow('관계', r.emergency_relation)
      + fieldRow('총 경력', r.total_career)
      + fieldRow('건설경력(하이테크)', r.construction_career)
      + '</div></div>';

    if (welder) {
      h += '<div class="dsec" style="border-color:#F2C94C;background:#FFFDF5"><h4>용접사 — 상생협력 포탈</h4>'
        + '<div class="kv2">'
        + '<b>아이디</b><span class="pwline"><code id="pwId">' + esc(r.portal_id || '-') + '</code><button type="button" class="copyb" data-copy="pwId">복사</button></span>'
        + '<b>비밀번호</b><span class="pwline"><code id="pwPw">' + esc(r.portal_pw || '-') + '</code><button type="button" class="copyb" data-copy="pwPw">복사</button></span>'
        + '</div>'
        + '<div class="co-box" style="margin:10px 0 3px;padding:9px 11px;border-radius:10px;background:#FFF7E6;border:1.5px solid #F2C94C;font-size:12px;line-height:1.7;color:#7A4F00">'
        + '업체명 <b>중원엔지니어링</b> · 사업자 번호 <b>207-81-48924</b> · 대표자 <b>박정필 민영관</b> — <b>업체 변경 필수!</b></div>'
        + '</div>';
    }

    h += '<div class="dsec"><h4>공무팀 · 중원) 연명부</h4><div class="kv2">'
      + fieldRow('은행', normBank(r.bank_name))
      + fieldRow('예금주', r.bank_holder || r.name)
      + fieldRow('계좌번호', fmtAccount(r.bank_account, r.bank_name))
      + fieldRow('실단가', (r.wage ? Number(digits(r.wage)).toLocaleString('ko-KR') + '원' : ''))
      + fieldRow('입사일', ymd(r.hire_date))
      + fieldRow('소속팀', r.team || '김영덕팀')
      + '</div><p class="hint2">여기 적은 값이 공무팀 서류의 <b>중원) 연명부 양식</b>에 그대로 들어갑니다. 통장사본 사진을 보고 은행·계좌번호를 적어 주세요.</p></div>';

    h += '<div class="dsec"><h4>서류 (' + fileList(r).length + '개)</h4>' + fileRows(r) + '</div>';

    h += '<div class="dsec"><h4>항목 수정</h4><div class="editg">'
      + '<div class="field"><label>직종</label>' + selectHtml('data-meta="job_role"', [''] . concat(JOB_ROLES), r.job_role || '') + '</div>'
      + '<div class="field"><label>연락처</label><input type="tel" data-meta="phone" value="' + esc(fmtPhone(r.phone)) + '"></div>'
      + '<div class="field"><label>안전화 사이즈</label><input type="tel" data-meta="shoe_size" value="' + esc(r.shoe_size || '') + '"></div>'
      + '<div class="field"><label>안전화 보유</label>' + selectHtml('data-meta="shoe_owned"', ['', 'O', 'X'], r.shoe_owned || '') + '</div>'
      + '<div class="field"><label>조끼 사이즈</label>' + selectHtml('data-meta="vest_size"', ['', 'XL', '2XL', '3XL', '4XL'], r.vest_size || '') + '</div>'
      + '<div class="field"><label>혈액형</label><input type="text" data-meta="blood_type" value="' + esc(r.blood_type || '') + '"></div>'
      + '<div class="field"><label>비상연락망</label><input type="tel" data-meta="emergency_phone" value="' + esc(fmtPhone(r.emergency_phone)) + '"></div>'
      + '<div class="field"><label>관계</label><input type="text" data-meta="emergency_relation" value="' + esc(r.emergency_relation || '') + '"></div>'
      + '<div class="field"><label>총 경력</label><input type="text" data-meta="total_career" value="' + esc(r.total_career || '') + '"></div>'
      + '<div class="field"><label>건설경력</label><input type="text" data-meta="construction_career" value="' + esc(r.construction_career || '') + '"></div>'
      + '<div class="field"><label>TBM리더 (X 또는 날짜)</label><input type="text" data-meta="tbm_leader" value="' + esc(r.tbm_leader || '') + '" placeholder="X / 2026-01-01"></div>'
      + '<div class="field"><label>TL증</label>' + selectHtml('data-meta="tl_cert"', ['', 'O', 'X'], String(r.tl_cert || '') === 'X' ? 'X' : (r.tl_cert ? 'O' : '')) + '</div>'
      + '<div class="field"><label>건설기초이수증 취득일</label><input type="date" data-meta="safety_edu_date" value="' + esc(String(r.safety_edu_date || '').slice(0, 10)) + '"></div>'
      + '<div class="field"><label>은행</label><input type="text" data-meta="bank_name" value="' + esc(normBank(r.bank_name)) + '" placeholder="농협은행 · 우리은행"></div>'
      + '<div class="field"><label>예금주</label><input type="text" data-meta="bank_holder" value="' + esc(r.bank_holder || '') + '" placeholder="성명과 같으면 비워도 됩니다"></div>'
      + '<div class="field"><label>계좌번호</label><input type="text" data-meta="bank_account" value="' + esc(fmtAccount(r.bank_account, r.bank_name)) + '" placeholder="숫자만 적어도 - 가 붙습니다"></div>'
      + '<div class="field"><label>실단가(원)</label><input type="tel" inputmode="numeric" data-meta="wage" value="' + esc(r.wage || '') + '" placeholder="250000"></div>'
      + '<div class="field"><label>입사일</label><input type="date" data-meta="hire_date" value="' + esc(String(r.hire_date || '').slice(0, 10)) + '"></div>'
      + '<div class="field"><label>소속팀</label><input type="text" data-meta="team" value="' + esc(r.team || '') + '" placeholder="김영덕팀"></div>'
      + (welder
        ? '<div class="field"><label>포탈 아이디</label><input type="text" data-meta="portal_id" value="' + esc(r.portal_id || '') + '"></div>'
          + '<div class="field"><label>포탈 비밀번호</label><input type="text" data-meta="portal_pw" value="' + esc(r.portal_pw || '') + '"></div>'
        : '')
      + '</div>'
      + '<button type="button" class="btn sm" data-save="1" style="margin:10px 0 14px">저장</button>'
      + '<p class="hint2">직종·지급품·경력은 표에 바로 반영됩니다.</p>'
      + '</div>';

    h += '<div class="dsec"><h4>서류 추가 · 교체</h4>' + upRows(r) + '<p class="hint2">같은 종류는 새 파일로 교체됩니다. 건강검진은 추가됩니다.</p></div>';

    h += '<div class="dsec"><h4>특이사항</h4>'
      + (notes.length
        ? '<ul class="hist">' + notes.map(function (n, i) {
          return '<li><b>' + esc(n.by || '') + '</b> · ' + esc(ymd(n.at)) + '<br>' + esc(n.text || '')
            + ' <button type="button" data-delnote="' + i + '" style="border:0;background:none;color:#B42318;font-size:11px;font-weight:900;text-decoration:underline">삭제</button></li>';
        }).join('') + '</ul>'
        : '<p class="hint2" style="margin:0 0 8px">적힌 특이사항이 없습니다.</p>')
      + '<div class="field" style="margin:8px 0 4px"><textarea id="noteInput" rows="2" placeholder="예) 12/10 첫 출근 예정 · 안전화 275 지급"></textarea></div>'
      + '<button type="button" class="btn ghost sm" data-note="1" style="margin-bottom:14px">특이사항 남기기</button>'
      + '</div>';

    if (ed.length) {
      h += '<div class="dsec"><h4>📝 본인 수정 이력</h4><ul class="hist">'
        + ed.slice().reverse().map(function (e) {
          var ch = Array.isArray(e.changes) ? e.changes : [];
          return '<li><b>' + esc(new Date(e.at || Date.now()).toLocaleString('ko-KR')) + '</b> · ' + esc(e.by || '')
            + ch.map(function (c) { return '<div>· ' + esc(c) + '</div>'; }).join('') + '</li>';
        }).join('') + '</ul></div>';
    }

    $('#detailBody').innerHTML = h;
    bindBankInputs();
    openModal('detailModal');
  }

  /* 은행·계좌 입력칸 — 은행명을 고치면 계좌번호 '-' 도 그 은행 자리수로 다시 맞춘다 */
  function bindBankInputs() {
    var bankEl = $('#detailBody [data-meta="bank_name"]');
    var acctEl = $('#detailBody [data-meta="bank_account"]');
    if (bankEl) {
      var onBank = function () {
        var v = normBank(bankEl.value);
        if (bankEl.value !== v) { bankEl.value = v; }
        if (acctEl && acctEl.value) { acctEl.value = fmtAccount(acctEl.value, v); }
      };
      bankEl.addEventListener('blur', onBank);
      bankEl.addEventListener('change', onBank);
    }
    if (acctEl) {
      acctEl.addEventListener('blur', function () {
        acctEl.value = fmtAccount(acctEl.value, bankEl ? bankEl.value : '');
      });
    }
  }

  /* ---------------- 상세 동작 ---------------- */
  async function saveMeta() {
    var id = S.openId;
    var raw = {};
    $$('#detailBody [data-meta]').forEach(function (el) {
      raw[el.getAttribute('data-meta')] = el.value;
    });
    var meta = {};
    Object.keys(raw).forEach(function (k) {
      var v = raw[k];
      if (k === 'bank_name') { v = normBank(v); }
      if (k === 'bank_account') { v = fmtAccount(v, (raw.bank_name !== undefined ? raw.bank_name : '')); }
      meta[k] = v;
    });
    try {
      var d = await api('update_meta', { id: id, meta: meta });
      if (d.row) {
        var i = S.rows.findIndex(function (x) { return String(x.id) === String(id); });
        if (i >= 0) { S.rows[i] = d.row; }
      }
      render();
      openDetail(id);
      toast('저장했습니다.');
    } catch (e) {
      toast(e.message || '저장하지 못했습니다.', 4000);
    }
  }

  async function setStatus(st) {
    var id = S.openId;
    var r = rowById(id);
    if (!r) { return; }
    try {
      if (st === 'archived') {
        var a = await api('archive', { ids: [id] });
        r.archived_at = new Date().toISOString();
        if (r.status === 'submitted') { r.status = 'submitted'; }
      } else {
        if (isArchived(r)) { await api('unarchive', { ids: [id] }); r.archived_at = null; }
        if (st !== 'submitted' || true) {
          var s = await api('set_status', { id: id, status: st });
          if (s.row) { Object.assign(r, s.row); }
        }
      }
      render();
      openDetail(id);
      toast('상태를 바꿨습니다.');
    } catch (e) {
      toast(e.message || '상태를 바꾸지 못했습니다.', 4000);
    }
  }

  async function delRow() {
    var id = S.openId;
    var r = rowById(id);
    if (!r) { return; }
    if (!confirm(r.name + ' 님의 제출 기록과 올린 파일을 모두 지웁니다.\n되돌릴 수 없습니다. 계속할까요?')) { return; }
    try {
      var d = await api('delete_cancel', { ids: [id] });
      var ok = d.results && d.results[0] && d.results[0].deleted;
      if (!ok) { throw new Error('삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }
      S.rows = S.rows.filter(function (x) { return String(x.id) !== String(id); });
      delete S.sel[id];
      closeModal('detailModal');
      render();
      toast('삭제했습니다.');
    } catch (e) {
      toast(e.message || '삭제하지 못했습니다.', 4000);
    }
  }

  async function signOne(path, name, inline) {
    var d = await api('sign', { items: [{ id: S.openId, path: path, name: name }], inline: !!inline });
    var it = d.items && d.items[0];
    if (!it || !it.url) { throw new Error('파일 주소를 받지 못했습니다.'); }
    return it.url;
  }

  async function viewFile(path, name) {
    try {
      var url = await signOne(path, name, true);
      $('#viewTitle').textContent = name || '서류 보기';
      $('#viewOpen').href = url;
      var isPdf = /\.pdf$/i.test(path) || /pdf/i.test(name);
      var isImg = /\.(jpe?g|png|webp|gif)$/i.test(path) || /이미지/i.test(name);
      $('#viewBody').innerHTML = isPdf
        ? '<iframe src="' + url + '" style="width:100%;height:72vh;border:0;border-radius:10px"></iframe>'
        : (isImg
          ? '<img src="' + url + '" alt="" style="width:100%;border-radius:10px">'
          : '<p style="font-size:13px;color:#475467">미리보기를 지원하지 않는 파일입니다. <a href="' + url + '" target="_blank" rel="noopener">새 창에서 열기</a></p>');
      openModal('viewModal');
    } catch (e) {
      toast(e.message || '파일을 열지 못했습니다.', 3600);
    }
  }

  async function downloadFile(path, name) {
    try {
      var url = await signOne(path, name, false);
      var a = document.createElement('a');
      a.href = url;
      a.download = name || '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast(e.message || '파일을 내려받지 못했습니다.', 3600);
    }
  }

  async function uploadFor(type, file) {
    var r = rowById(S.openId);
    if (!r || !file) { return; }
    var ext = (/\.([a-z0-9]+)$/i.exec(file.name || '') || [])[1] || 'pdf';
    ext = ext.toLowerCase().replace(/^jpeg$/, 'jpg');
    var mime = file.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream');
    try {
      toast('올리는 중…', 2000);
      var sd = await api('sign_upload', { id: S.openId, type: type, ext: ext });
      var put = await fetch(sd.url, { method: 'PUT', headers: { 'Content-Type': mime, 'cache-control': '3600' }, body: file });
      if (!put.ok) { throw new Error('업로드 실패 (' + put.status + ')'); }
      var name = DOC_LABEL[type] + '_' + (r.name || '') + '.' + ext;
      var info = { type: type, path: sd.path, name: name, size: file.size, mime: mime };
      if (type === 'health') {
        var dv = prompt('검진일자를 적어 주세요 (예: 2026-11-20)', '');
        if (!dv) { throw new Error('검진일자가 필요합니다.'); }
        var tp = prompt('검진 종류를 적어 주세요 (일반 / 배치전 / 특수)', '일반');
        if (!tp || ['일반', '배치전', '특수'].indexOf(tp) < 0) { throw new Error('검진 종류가 올바르지 않습니다.'); }
        info.exam_date = dv;
        info.exam_type = tp;
      }
      var all = fileList(r).slice();
      if (type !== 'health') {
        all = all.filter(function (x) { return String(x.type) !== type; });
      }
      all.push(info);
      var res = await api('update_files', { id: S.openId, files: all });
      if (res.row) {
        var i = S.rows.findIndex(function (x) { return String(x.id) === String(S.openId); });
        if (i >= 0) { S.rows[i] = res.row; }
      }
      openDetail(S.openId);
      toast('서류를 올렸습니다.');
    } catch (e) {
      toast(e.message || '서류를 올리지 못했습니다.', 4000);
    }
  }

  async function addNote() {
    var el = $('#noteInput');
    if (!el) { return; }
    var text = String(el.value || '').trim();
    if (!text) { toast('특이사항 내용을 적어 주세요.'); return; }
    try {
      var d = await api('add_note', { id: S.openId, text: text });
      var r = rowById(S.openId);
      if (r) { r.admin_notes = d.notes || []; }
      openDetail(S.openId);
      toast('남겼습니다.');
    } catch (e) {
      toast(e.message || '남기지 못했습니다.', 3600);
    }
  }

  async function delNote(i) {
    try {
      var d = await api('del_note', { id: S.openId, idx: i });
      var r = rowById(S.openId);
      if (r) { r.admin_notes = d.notes || []; }
      openDetail(S.openId);
    } catch (e) {
      toast(e.message || '지우지 못했습니다.', 3600);
    }
  }

  /* ---------------- 이벤트 ---------------- */
  $('#loginBtn').addEventListener('click', login);
  ['#an', '#ap', '#ac'].forEach(function (sel) {
    var el = $(sel);
    if (!el) { return; }
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); login(); } });
  });
  var apEl = $('#ap');
  if (apEl) { apEl.addEventListener('input', function () { this.value = fmtPhone(this.value); }); }
  $('#logoutBtn').addEventListener('click', function () { logout(''); });

  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b) { return; }
    S.tab = b.getAttribute('data-tab');
    S.sel = {};
    render();
  });

  var qEl = $('#q');
  if (qEl) {
    qEl.addEventListener('input', function () { S.q = this.value || ''; render(); });
  }
  $('#chkAll').addEventListener('change', function () {
    var on = this.checked;
    filtered().forEach(function (r) { S.sel[String(r.id)] = on; });
    render();
  });
  $('#list').addEventListener('click', function (e) {
    var op = e.target.closest('[data-open]');
    if (op) { openDetail(op.getAttribute('data-open')); return; }
  });
  $('#list').addEventListener('change', function (e) {
    var cb = e.target.closest('[data-sel]');
    if (!cb) { return; }
    S.sel[cb.getAttribute('data-sel')] = !!cb.checked;
    var list = filtered();
    $('#chkAll').checked = list.length > 0 && list.every(function (r) { return !!S.sel[String(r.id)]; });
  });

  var ZIP_KINDS = [
    ['btnZipAll', 'all', '일괄 알집'],
    ['btnZipSafety', 'safety', '안전팀 서류'],
    ['btnZipOffice', 'office', '공무팀 서류'],
    ['btnZipFiles', 'files', '파일만'],
    ['btnZipIdcard', 'idcard', '신분증만'],
    ['btnZipCareer', 'career', '경력증명서만']
  ];
  ZIP_KINDS.forEach(function (k) {
    var el = document.getElementById(k[0]);
    if (el) { el.addEventListener('click', function () { downloadZip(k[1], k[2]); }); }
  });
  $('#btnRefresh').addEventListener('click', function () { load(); toast('새로고침했습니다.'); });

  $('#detailBody').addEventListener('click', function (e) {
    var st = e.target.closest('[data-st]');
    if (st) { setStatus(st.getAttribute('data-st')); return; }
    if (e.target.closest('[data-del]')) { delRow(); return; }
    if (e.target.closest('[data-save]')) { saveMeta(); return; }
    if (e.target.closest('[data-note]')) { addNote(); return; }
    var dn = e.target.closest('[data-delnote]');
    if (dn) { delNote(Number(dn.getAttribute('data-delnote'))); return; }
    var v = e.target.closest('[data-view]');
    if (v) { viewFile(v.getAttribute('data-view'), v.getAttribute('data-name')); return; }
    var d = e.target.closest('[data-down]');
    if (d) { downloadFile(d.getAttribute('data-down'), d.getAttribute('data-name')); return; }
    var cp = e.target.closest('[data-copy]');
    if (cp) {
      var node = document.getElementById(cp.getAttribute('data-copy'));
      var txt = node ? node.textContent : '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('복사했습니다.'); }).catch(function () { toast('복사하지 못했습니다.'); });
      } else {
        toast('길게 눌러 복사해 주세요.');
      }
      return;
    }
    var up = e.target.closest('[data-up]');
    if (up) {
      var type = up.getAttribute('data-up');
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = type === 'resume' || type === 'transfer'
        ? '.xlsx,.xls,image/*,application/pdf'
        : ((type === 'photo' || type === 'idcard' || type === 'edu' || type === 'prescription' || type === 'sil' || type === 'insurance' || type === 'career' || type === 'bank') ? 'image/*,application/pdf' : 'application/pdf');
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (f) { uploadFor(type, f); }
      });
      inp.click();
    }
  });

  /* ---------------- 시작 ---------------- */
  if (loadAuth()) {
    startAdmin();
  } else {
    $('#loginView').classList.remove('hide');
  }
})();
