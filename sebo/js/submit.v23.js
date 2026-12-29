/* =========================================================
   신규입사자 서류 제출 — 입력 · 파일 변환 · 업로드 · 저장
   · v23 (2026-12-29): 사진 첨부가 안 된다는 제보로 보강 (세보만)
     · file.type 이 비어 오거나 application/octet-stream 으로 오는 사진(카카오톡·안드로이드 인앱 등)도 확장자로 알아본다
     · 아이폰 HEIC/HEIF 사진: 브라우저가 못 열면 vendor/heic2any.min.js 로 JPG 변환 (증명사진 칸 포함)
     · 증명사진 칸도 HEIC 변환·오류 안내를 다른 칸과 같게 맞춘다
   · v22 (2026-12-28): 1. 기본 정보에 비상연락망(번호 · 관계) 칸 추가 (세보만)
     · 번호는 숫자만 적어도 010-1234-5678 하이픈이 자동 · 최소 10자리
     · 관계는 20자까지 (예: 부, 모, 배우자)
     · 본인 수정(불러오기) 때도 채워지고 함께 고친다
   · v21 (2026-12-23): 단가로 직종 자동 분류 규칙 변경 (한양·세보 공통)
     · 단가 25만원 → 용접공 · 17만원 이하 → 보통인부 · 17만원 초과(25만원 제외) → 배관공
     · ☑ 용접공입니다 체크는 그대로 최우선 (단가와 무관하게 용접공)
   · v20 (2026-12-08): 경력증명서를 올리면 근무기간을 년·월로 계산해
     '반도체 경력' 칸을 자동으로 채운다 (js/career.js) — 겹치는 기간은 한 번만 셈
     · 계산한 기간을 작은 안내로 보여 주고, 직접 고치거나 지울 수 있다
     · 글자를 읽지 못한 스캔본·미인쇄은 그대로 두고 직접 입력으로 넘어간다
     · '총 경력'은 기술인이 직접 적는다 (일반 경력 포함)
   · v13 (2026-11-30): 연락처·계좌번호에 - 자동으로 넣기 (은행별 계좌 형식)
     · 단가 140,000원 ~ 170,000원 → 보통인부 (18만~19만은 관리자가 고름)
     · 혈액형 A(+)형 표기
   · v14 (2026-11-30): 경력 서류 칸을 '경력증명서 (또는 건강보험자격득실확인서)'로
     · 올린 PDF 글자를 읽어 자격득실확인서면 '{이름} 자격득실확인서({직종}).pdf',
       경력증명서면 '{이름} 경력증명서({직종}).pdf' 로 저장
     · v15 (2026-11-30): 본인 수정 — 문자 인증을 마치면 이미 제출한 서류를 불러와 채운다.
       · 기존 파일은 '이미 제출됨 · 교체하려면 새 파일 선택' 으로 두고, 교체한 파일만 새로 올린다
       · 저장은 새 행을 만들지 않고 onboarding-otp 의 action 'resubmit' 으로 기존 행을 고친다
       · 단가·용접공을 건드리지 않으면 관리자가 정한 직종(job_role)을 그대로 둔다
   · v16 (2026-11-30): 경력 서류에 '재직증명서' 추가 —
       PDF 글자에 '재직증명서'가 있으면 '{이름} 재직증명서({직종}).pdf' 로 저장
   · v18 (2026-12-01): 직종이 용접사(용접공)일 때 '용접사 추가서류' 칸이 나타난다
       · 용접이관서류(zip·PDF·사진, 여러 개) · 자격득실확인서(PDF·사진) · 상생포탈 ID/PW
       · 용접공 체크·단가 25만원 자동 직종(v21 부터)·관리자가 정한 직종 모두 같은 기준으로 본다
   ========================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    files: {},        // key -> { file, blob, ext, mime, name }
    health: [],       // 건강검진 PDF 목록 (여러 개)
    transfer: [],     // 용접이관서류 목록 (여러 개 · 2026-12-01)
    hseq: 0,
    tseq: 0,
    certs: [],
    busy: false,
    submitted: false,
    id: null,
    uploaded: {},     // 저장 키 -> true (재시도 시 재업로드 방지)
    edit: null        // 본인 수정 중이면 { id, stamp, fields } — 있으면 새 행을 만들지 않는다
  };

  /* ---------------- 공통 ---------------- */
  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }

  function openModal(id) { var m = document.getElementById(id); if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; } }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (m) { m.classList.remove('open'); }
    if (!$('.modal.open')) { document.body.style.overflow = ''; }
  }
  $$('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target.classList.contains('bg')) { closeModal(m.id); }
    });
  });

  function digitsOnly(s, max) {
    var v = String(s || '').replace(/\D/g, '');
    return max ? v.slice(0, max) : v;
  }

  function fmtRRN(v) {
    var d = digitsOnly(v, 13);
    if (d.length <= 6) { return d; }
    return d.slice(0, 6) + '-' + d.slice(6);
  }

  /* 연락처 — 010-1234-5678 · 02-123-4567 · 031-123-4567 (v13) */
  function fmtPhone(v) {
    var d = digitsOnly(v, 11);
    if (!d) { return ''; }
    if (d.indexOf('02') === 0) {
      if (d.length <= 2) { return d; }
      if (d.length < 9) { return '02-' + d.slice(2); }
      return '02-' + d.slice(2, d.length - 4) + '-' + d.slice(d.length - 4);
    }
    if (d.length <= 3) { return d; }
    if (d.length < 8) { return d.slice(0, 3) + '-' + d.slice(3); }
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(d.length - 4);
  }

  /* 계좌번호 — 은행별 하이픈 (v13)
     · 이미 - 가 들어 있으면 손대지 않는다 (직접 적은 형식 존중)
     · 숫자만 들어오면 은행 형식에 맞춰 나눈다 (모르는 은행은 자릿수 기준) */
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
    var s = String(b || '').replace(/\s+/g, '');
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
    if (raw.indexOf('-') >= 0) { return raw; }
    var d = raw.replace(/\D/g, '');
    if (!d) { return raw; }
    var table = ACCT_PAT[bankKey(bank)] || {};
    var pat = table[d.length] || ACCT_GENERIC[d.length] || '';
    return pat ? applyPat(d, pat) : d;
  }

  /* 혈액형 — 'A' · ' A+ ' · 'A(+)' → 'A(+)형', Rh- 는 'A(-)형' (v13) */
  function bloodLabel(v) {
    var s = String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase();
    if (!s) { return ''; }
    var m = /^(AB|A|B|O)/.exec(s);
    if (!m) { return String(v); }
    var rest = s.slice(m[1].length);
    var neg = /[-−]/.test(rest);
    return m[1] + (neg ? '(-)' : '(+)') + '형';
  }

  function fmtWon(v) {
    var d = digitsOnly(v, 9);
    return d;
  }

  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\r\n\t]/g, '').replace(/\s+/g, ' ').trim();
  }

  /* 화면 표시용 파일명 줄이기 (저장·다운로드 이름은 그대로) */
  function shortFile(n) {
    var v = String(n || '');
    return v.length > 24 ? v.slice(0, 22) + '…' : v;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /* ---------------- 입력 자동 서식 ---------------- */
  var rrn = $('#rrn'), phone = $('#phone'), account = $('#account_number'), shoe = $('#shoe_size');
  var emergencyPhone = $('#emergency_phone');
  rrn.addEventListener('input', function () { this.value = fmtRRN(this.value); updateProgress(); });
  phone.addEventListener('input', function () { this.value = fmtPhone(this.value); updateProgress(); });
  if (emergencyPhone) {
    emergencyPhone.addEventListener('input', function () { this.value = fmtPhone(this.value); updateProgress(); });
  }
  account.addEventListener('input', function () { this.value = String(this.value).replace(/[^\d-]/g, '').slice(0, 20); });
  account.addEventListener('blur', function () { this.value = fmtAccount(this.value, ($('#bank') || {}).value || ''); updateProgress(); });
  var bankEl = $('#bank');
  if (bankEl) {
    bankEl.addEventListener('change', function () {
      if (account) { account.value = fmtAccount(account.value, bankEl.value); updateProgress(); }
    });
  }
  shoe.addEventListener('input', function () { this.value = digitsOnly(this.value, 3); });

  $$('input[type=text], input[type=email], input[type=date], select, textarea').forEach(function (el) {
    el.addEventListener('input', updateProgress);
    el.addEventListener('change', updateProgress);
  });
  $$('input[type=radio], input[type=checkbox]').forEach(function (el) {
    el.addEventListener('change', updateProgress);
  });

  /* 입금자명(예금주) — '본인 명의' 체크 시 성명을 실시간 동기화 */
  var nameField = $('#name'), holderField = $('#account_holder'), holderSelf = $('#holder_self');
  function holderIsSelf() { return !!(holderSelf && holderSelf.checked); }
  function normName(s) { return String(s == null ? '' : s).replace(/\s+/g, '').trim(); }
  /* 입금자명(예금주)이 성명과 같은지 — 가족·타인 명의 계좌 차단 */
  function holderMatches() {
    var n = normName(val('#account_holder'));
    return !!n && n === normName(val('#name'));
  }
  function holderOk() { return holderIsSelf() || holderMatches(); }
  function holderWarn() {
    var bad = !!val('#account_holder') && !!val('#name') && !holderMatches();
    var f = holderField && holderField.closest ? holderField.closest('.field') : null;
    if (f) { f.classList.toggle('badholder', bad); }
    var hint = $('#holderHint');
    if (hint) {
      hint.classList.toggle('bad', bad);
      hint.innerHTML = bad
        ? '입금자명이 성명과 다릅니다. <b>본인 명의 계좌만</b> 입사할 수 있습니다.'
        : '체크하면 위 <b>성명</b>과 똑같이 자동 입력됩니다. 체크를 풀면 직접 적을 수 있지만, <b>성명과 다른 이름은 제출되지 않습니다.</b>';
    }
  }
  function syncHolder() {
    if (!holderField) { return; }
    var on = holderIsSelf();
    holderField.readOnly = on;
    holderField.classList.toggle('sync', on);
    if (on) { holderField.value = String((nameField && nameField.value) || '').replace(/\s+/g, ' ').trim(); }
  }
  if (holderSelf) {
    holderSelf.addEventListener('change', function () {
      syncHolder();
      if (!holderIsSelf() && holderField) { holderField.focus(); }
      updateProgress();
    });
  }
  if (nameField) { nameField.addEventListener('input', syncHolder); }

  /* 직종 — 용접공 체크가 우선, 아니면 단가로 자동 분류 (2026-12-23 v21)
     · 25만원 → 용접공
     · 17만원 이하 (1원 이상) → 보통인부
     · 17만원 초과 (25만원 제외) → 배관공
     · 미기재 등 분류할 수 없는 값 → 빈칸 (관리자가 직접 고름) */
  function parseWage(v) {
    var d = String(v == null ? '' : v).replace(/[^0-9]/g, '');
    if (!d) { return 0; }
    var n = Number(d);
    if (!n) { return 0; }
    if (n < 1000) { n = n * 10000; }   // 17 → 170000, 25 → 250000
    return n;
  }
  function roleByWage() {
    var w = parseWage(val('#daily_wage'));
    if (w <= 0) { return ''; }
    if (w === 250000) { return '용접공'; }
    if (w <= 170000) { return '보통인부'; }
    return '배관공';
  }
  function jobRole() {
    var w = $('#is_welder');
    if (w && w.checked) { return '용접공'; }
    return roleByWage();
  }
  /* 본인 수정 — 단가·용접공을 건드리지 않았으면 관리자가 정한 직종을 그대로 둔다 */
  function jobRoleForSubmit() {
    var f = state.edit && state.edit.fields;
    if (!f) { return jobRole(); }
    var wageSame = digitsOnly(val('#daily_wage')) === digitsOnly(f.daily_wage);
    var weldSame = (!!($('#is_welder') && $('#is_welder').checked)) === isWelderJob(f.job_role);
    if (wageSame && weldSame) { return String(f.job_role || ''); }
    return jobRole();
  }

  /* ---------------- 용접사(용접공) 추가서류 (2026-12-01) ----------------
     · 직종이 용접공·용접사이면 '용접사 추가서류' 칸을 보여 준다
       (용접공 체크 · 단가 25만원 자동 분류 · 관리자가 정한 직종 모두 같은 값으로 본다)
     · 용접이관서류(여러 개) · 자격득실확인서 · 상생포탈 ID/PW */
  function isWelderJob(v) {
    var s = String(v == null ? '' : v).trim();
    return s === '용접공' || s === '용접사';
  }
  function welderOn() {
    var w = $('#is_welder');
    if (w && w.checked) { return true; }
    return isWelderJob(jobRole());
  }
  function syncWelder() {
    var on = welderOn();
    var sec = $('#welderSection');
    if (sec) { sec.classList.toggle('hide', !on); }
    insuranceHint();
  }
  /* 자격득실확인서 — 위 경력 서류 칸에 이미 올렸으면 그 파일로 접수된다 */
  function insuranceByCareer() {
    var c = state.files.career;
    return !!(c && c.kind === 'jagyeok');
  }
  function insuranceHint() {
    var el = $('#insuranceHint');
    if (!el) { return; }
    if (state.files.insurance) {
      el.textContent = state.files.insurance.existing
        ? '이미 제출한 서류입니다. [교체]를 눌러 새 파일을 고를 때만 바뀝니다.'
        : '첨부 완료 ✓ — 자격득실확인서로 접수됩니다.';
      return;
    }
    if (insuranceByCareer()) {
      el.textContent = '✅ 위 경력 서류 칸에 올린 건강보험자격득실확인서로 접수됩니다. 따로 올리지 않아도 됩니다.';
      return;
    }
    el.textContent = '건강보험 자격득실확인서(PDF 또는 사진)를 올려 주세요.';
  }
  /* ---------------- 경력 서류 — 경력증명서 / 재직증명서 / 건강보험자격득실확인서 구분 (v14 · 재직증명서 v16) ----------------
     올린 PDF 첫 1~3쪽 글자에 '자격득실' 이 있으면 건강보험자격득실확인서,
     '재직증명서' 가 있으면 재직증명서로 본다.
     글자를 읽지 못한(스캔본) 경우엔 경력증명서로 두고, 관리자가 서류를 보고 고칠 수 있다. */
  function careerKindOfText(text) {
    var flat = String(text || '').replace(/\s+/g, '');
    if (!flat) { return ''; }
    if (/자격득실/.test(flat)) { return 'jagyeok'; }
    if (/재직증명서|재직확인서|재직증명/.test(flat)) { return 'jaetjik'; }
    if (/경력증명서|경력확인서/.test(flat)) { return 'career'; }
    return '';
  }
  function careerKindLabel(kind) {
    if (kind === 'jagyeok') { return '자격득실확인서'; }
    if (kind === 'jaetjik') { return '재직증명서'; }
    return '경력증명서';
  }
  function careerHint() {
    // 카드에는 짧은 이름만 보여 준다. (직종) 이 붙은 저장 이름은 업로드·다운로드 때만 쓴다.
    var el = $('#careerName');
    var f = state.files.career;
    if (el) { el.textContent = f && (f.kind === 'jagyeok' || f.kind === 'jaetjik') ? careerKindLabel(f.kind) : '경력증명서'; }
    var hint = $('#careerKindHint');
    if (!hint) { return; }
    if (!f) {
      hint.textContent = '경력증명서 · 재직증명서 · 건강보험자격득실확인서 중 하나를 올려 주세요.';
      return;
    }
    if (f.existing) {
      hint.textContent = '이미 제출한 서류입니다. [교체]를 눌러 새 파일을 고를 때만 바뀝니다.';
      return;
    }
    if (f.kind === 'jagyeok') {
      hint.textContent = '🔎 건강보험자격득실확인서로 확인했어요. 이름은 "' + (safeName(val('#name')) || '성명') + ' 자격득실확인서(직종).pdf" 로 저장됩니다.';
    } else if (f.kind === 'jaetjik') {
      hint.textContent = '🔎 재직증명서로 확인했어요. 이름은 "' + (safeName(val('#name')) || '성명') + ' 재직증명서(직종).pdf" 로 저장됩니다.';
    } else if (f.kind === 'career') {
      hint.textContent = '🔎 경력증명서로 확인했어요. 이름은 "' + (safeName(val('#name')) || '성명') + ' 경력증명서(직종).pdf" 로 저장됩니다.';
    } else {
      hint.textContent = '🔎 PDF 글자를 읽지 못해 경력증명서로 접수합니다. 관리자가 서류를 보고 이름을 정리합니다.';
    }
  }
  async function detectCareerKind(file) {
    var cur = state.files.career;
    if (!cur || cur.file !== file) { return; }
    cur.kind = '';
    careerHint();
    if (!(window.ExamPDF && window.ExamPDF.ready)) { return; }
    try {
      var txt = await window.ExamPDF.extractText(file, 3);
      if (!state.files.career || state.files.career.file !== file) { return; }
      state.files.career.kind = careerKindOfText(txt);
    } catch (e) {
      if (state.files.career && state.files.career.file === file) { state.files.career.kind = ''; }
    }
    careerHint();
    insuranceHint();
  }

  /* ---------------- 반도체 경력 자동 계산 (2026-12-08) ----------------
     경력증명서 · 재직증명서 · 건강보험자격득실확인서 PDF를 올리면
     근무기간을 년·월로 계산해 '반도체 경력' 칸에 채운다.
     · 기간이 겹치면 한 번만 세고(interval merge), 어떤 기간을 합쳤는지 작은 안내로 보여 준다
     · 스캔본처럼 글자를 읽지 못하면 아무것도 바꾸지 않고 직접 입력을 그대로 둔다
     · 기술인이 이미 적은 값이 있으면 덮어쓰지 않고 [이 값으로 넣기] 를 보여 준다 */
  var semiAuto = { value: '', res: null, reading: false, tried: false };
  /* 안내 박스 접기/펼치기 (v20 더보기) — 기본은 한 줄만 보이고, [더보기]로 상세를 편다 */
  var careerAutoView = { open: false, manual: null, applied: null };

  function paintCareerAuto(open) {
    careerAutoView.open = !!open;
    var body = $('#careerAutoBody');
    var btn = $('#careerAutoToggle');
    if (body) { body.classList.toggle('hide', !careerAutoView.open); }
    if (btn) {
      btn.textContent = careerAutoView.open ? '\uc811\uae30 \u25b4' : '\ub354\ubcf4\uae30 \u25be';
      btn.setAttribute('aria-expanded', careerAutoView.open ? 'true' : 'false');
    }
  }

  function sameCareerText(a, b) {
    return String(a || '').replace(/\s+/g, '') !== '' && String(a || '').replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '');
  }

  function renderCareerAuto() {
    var res = semiAuto.res;
    var box = $('#careerAutoBox');
    var line = $('#careerCalcLine');
    var field = $('#semi_career');
    var cur = field ? String(field.value || '').trim() : '';

    if (semiAuto.reading) {
      if (line) {
        line.classList.remove('hide');
        line.style.color = '#667085';
        line.textContent = '⏳ 경력증명서를 읽어 근무기간을 계산하는 중…';
      }
      if (box) { box.classList.add('hide'); }
      return;
    }
    if (!res || !res.ok) {
      if (box) { box.classList.add('hide'); }
      var noRead = semiAuto.tried && state.files.career && !state.files.career.existing;
      if (line) {
        line.classList.toggle('hide', !noRead);
        line.style.color = '#B54708';
        line.innerHTML = noRead
          ? '\u26a0\ufe0f 경력증명서의 글자를 읽지 못했어요. <b>반도체 경력은 직접 적어 주세요.</b>'
          : '';
      }
      return;
    }

    var periods = res.merged.slice(0, 4).map(function (m) {
      return m.from + ' ~ ' + m.to + ' · ' + window.CareerCalc.label(m.months);
    });
    var more = res.merged.length > 4 ? '\u00b7 외 ' + (res.merged.length - 4) + '구간' : '';
    var applied = sameCareerText(cur, res.label);

    if (box) {
      box.classList.remove('hide');
      $('#careerAutoTitle').textContent = '\u{1F4C4} 경력증명서에서 ' + res.label + '로 계산했어요';
      $('#careerAutoSub').innerHTML = '경력증명서 근무기간 <b>' + res.count + '건</b>을 겹치지 않게 합친 값입니다'
        + (res.merged.length > 1 ? ' (합친 구간 ' + res.merged.length + '개)' : '') + '.';
      $('#careerAutoList').innerHTML = periods.map(function (s) { return '\u00b7 ' + s; }).join('<br>')
        + (more ? '<br>' + more : '');
      var useBtn = $('#careerAutoUse');
      var clearBtn = $('#careerAutoClear');
      if (useBtn) { useBtn.classList.toggle('hide', applied); }
      if (clearBtn) { clearBtn.classList.toggle('hide', !applied); }
      /* 값이 이미 들어가 있으면 한 줄로 접어 두고, [이 값으로 넣기] 가 필요한 상태는 펼쳐 둔다.
         사용자가 직접 여닫은 뒤에는 그 선택을 따른다 (상태가 바뀌면 다시 자동으로). */
      if (careerAutoView.manual !== null && careerAutoView.applied !== applied) { careerAutoView.manual = null; }
      careerAutoView.applied = applied;
      paintCareerAuto(careerAutoView.manual === null ? !applied : careerAutoView.manual);
    }
    if (line) {
      line.classList.remove('hide');
      line.style.color = applied ? '#1D4ED8' : '#B54708';
      line.innerHTML = applied
        ? '\u2705 경력증명서 기준 반도체 경력 <b>' + res.label + '</b> \u2014 직접 고쳐도 됩니다.'
        : '\u{1F4C4} 경력증명서 기준 <b>' + res.label + '</b> · 지금 적힌 값은 <b>' + esc(cur || '비어 있음') + '</b> 입니다.';
    }
  }

  function applyCareerAuto() {
    var res = semiAuto.res;
    var field = $('#semi_career');
    if (!res || !res.ok || !field) { return; }
    field.value = res.label;
    semiAuto.value = res.label;
    careerAutoView.manual = null;
    renderCareerAuto();
    updateProgress();
  }

  /* 경력 서류를 읽어 종류(경력증명서·재직증명서·자격득실)와 근무기간을 한 번에 계산한다 */
  async function detectCareerFile(file) {
    var cur = state.files.career;
    if (!cur || cur.file !== file) { return; }
    cur.kind = '';
    semiAuto.res = null;
    semiAuto.reading = true;
    careerAutoView.manual = null;
    careerHint();
    renderCareerAuto();

    var lines = null;
    if (window.CareerCalc && window.CareerCalc.ready) {
      try { lines = await window.CareerCalc.readLines(file, 5); } catch (e) { lines = null; }
    }
    if (!state.files.career || state.files.career.file !== file) { return; }

    var res = null;
    if (lines && lines.length) {
      state.files.career.kind = careerKindOfText(lines.join(' '));
      try { res = window.CareerCalc.parse(lines, { kind: state.files.career.kind }); } catch (e) { res = null; }
    } else {
      /* PDF.js 로 줄을 못 읽었을 때는 예전 방식(글자 추출)으로 종류만이라도 본다 */
      await detectCareerKind(file);
      lines = null;
    }
    if (!state.files.career || state.files.career.file !== file) { return; }

    semiAuto.reading = false;
    semiAuto.tried = true;
    semiAuto.res = res && res.ok ? res : null;
    careerHint();
    insuranceHint();

    var field = $('#semi_career');
    var now = field ? String(field.value || '').trim() : '';
    if (semiAuto.res && (!now || sameCareerText(now, semiAuto.value))) {
      applyCareerAuto();
      toast('경력증명서에서 계산한 ' + semiAuto.res.label + '을 반도체 경력에 넣었습니다.', 3600);
    } else {
      renderCareerAuto();
      if (!semiAuto.res) {
        toast('경력증명서의 글자를 읽지 못했어요. 반도체 경력은 직접 적어 주세요.', 3800);
      }
    }
  }
  /* 업종을 바꾸면 '용접사 추가서류' 칸도 따라 열고 닫는다 (2026-12-01) */
  var welderBox = $('#is_welder');
  if (welderBox) {
    welderBox.addEventListener('change', function () { careerHint(); syncWelder(); updateProgress(); });
  }
  var wageBox = $('#daily_wage');
  if (wageBox) {
    wageBox.addEventListener('input', syncWelder);
    wageBox.addEventListener('change', syncWelder);
  }

  /* 자격 직접 추가 */
  $('#certAdd').addEventListener('click', function () {
    var inp = $('#certEtc');
    var v = safeName(inp.value);
    if (!v) { return; }
    if (state.certs.indexOf(v) >= 0) { toast('이미 추가된 자격입니다.'); inp.value = ''; return; }
    if (state.certs.length >= 8) { toast('자격은 8개까지 추가할 수 있어요.'); return; }
    state.certs.push(v);
    var label = document.createElement('label');
    label.innerHTML = '<input type="checkbox" checked value=""><span></span>';
    label.querySelector('input').value = v;
    label.querySelector('span').textContent = v;
    label.querySelector('input').addEventListener('change', function () { updateProgress(); });
    label._custom = true;
    $('#certChips').appendChild(label);
    inp.value = '';
    updateProgress();
  });
  $('#certEtc').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#certAdd').click(); }
  });

  /* ---------------- 동의 전문 ---------------- */
  var DOCS = {
    privacy: {
      title: '[필수] 개인정보 수집·이용 동의',
      html: ''
        + '<h4>1. 수집하는 개인정보 항목</h4>'
        + '<p>- 성명, 주민등록번호, 주소, 휴대폰 기종 및 번호, 본인 명의 휴대폰 여부<br>'
        + '- 은행명, 계좌번호, 용접공 여부, 단가(일당), 총 경력, 반도체 경력, 이메일, 혈액형<br>'
        + '- 조끼 사이즈, 안전화 사이즈, 보안경 종류, 보유 자격<br>'
        + '- 상생협력포탈 아이디·비밀번호 (직종이 용접사인 경우에만)<br>'
        + '- 제출 서류: 신분증 사본, 기초안전보건교육 이수증, 통장사본, 증명사진, 건강검진 결과지, 소견서(해당자), 경력증명서,\n'
        + '  용접이관서류·자격득실확인서(직종이 용접사인 경우)</p>'
        + '<h4>2. 개인정보의 수집·이용 목적</h4>'
        + '<p>- 채용 및 입사 절차 진행, 본인 확인<br>'
        + '- 근로계약 체결·인사관리, 급여 지급 및 4대보험 신고 등 법령상 의무 이행<br>'
        + '- 현장 출입·안전 배치, 작업복·안전화 등 지급품 준비</p>'
        + '<h4>3. 보유 및 이용 기간</h4>'
        + '<p>- <b>입사 시부터 퇴사 전까지</b> 보관합니다.<br>'
        + '- <b>입사가 취소되면 지체 없이 즉시 파기(영구 삭제)</b>합니다. 수집 목적을 달성한 경우에도 같은 방법으로 파기합니다.</p>'
        + '<h4>4. 동의를 거부할 권리</h4>'
        + '<p>동의를 거부할 수 있으나, 위 항목은 채용·입사 절차에 반드시 필요한 정보이므로 동의하지 않으시면 입사 절차 진행이 어렵습니다.</p>'
        + '<h4>5. 개인정보 보호를 위한 조치</h4>'
        + '<p>제출 서류와 정보는 담당자만 열람할 수 있는 비공개 저장소에 보관하며, 지정된 관리자 외에는 조회·다운로드할 수 없습니다.</p>'
    },
    unique: {
      title: '[필수] 고유식별정보(주민등록번호) 처리 동의',
      html: ''
        + '<h4>1. 처리하는 고유식별정보</h4>'
        + '<p>- 주민등록번호 (전체 13자리)</p>'
        + '<h4>2. 처리 목적</h4>'
        + '<p>- 본인 확인 및 중복 확인<br>'
        + '- 근로계약 체결, 4대보험 가입 신고, 급여 지급 및 원천징수 등 법령상 의무 이행</p>'
        + '<h4>3. 처리 근거 및 보유 기간</h4>'
        + '<p>- 「개인정보 보호법」 제24조(고유식별정보의 처리 제한)에 따라 별도 동의를 받습니다.<br>'
        + '- 보유 기간: <b>입사 시부터 퇴사 전까지</b>. <b>입사 취소 시 즉시 영구 파기</b>합니다.</p>'
        + '<h4>4. 동의를 거부할 권리</h4>'
        + '<p>동의를 거부할 수 있으나, 주민등록번호가 없으면 근로계약·4대보험 신고 등 법령상 업무를 진행할 수 없어 입사가 어렵습니다.</p>'
    },
    sensitive: {
      title: '[필수] 민감정보(건강검진·혈액형·소견서) 처리 동의',
      html: ''
        + '<h4>1. 처리하는 민감정보</h4>'
        + '<p>- 건강검진 결과지(일반·배치전·특수), 소견서(해당자), 혈액형</p>'
        + '<h4>2. 처리 목적</h4>'
        + '<p>- 현장 업무에 적합한 안전 배치 및 건강 상태 확인<br>'
        + '- 산업안전보건법상 배치전 건강진단 등 법령상 의무 이행<br>'
        + '- 작업복·안전화 등 지급품 준비</p>'
        + '<h4>3. 처리 근거 및 보유 기간</h4>'
        + '<p>- 「개인정보 보호법」 제23조(민감정보의 처리 제한)에 따라 별도 동의를 받습니다.<br>'
        + '- 보유 기간: <b>입사 시부터 퇴사 전까지</b>. <b>입사 취소 시 즉시 영구 파기</b>합니다.</p>'
        + '<h4>4. 동의를 거부할 권리</h4>'
        + '<p>동의를 거부할 수 있으나, 건강검진 결과는 현장 안전 배치를 위해 반드시 필요한 서류입니다. 동의하지 않으시면 입사 절차 진행이 어렵습니다.</p>'
    }
  };

  $$('[data-doc]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = DOCS[b.getAttribute('data-doc')];
      if (!d) { return; }
      $('#docTitle').textContent = d.title;
      $('#docBody').innerHTML = d.html;
      openModal('docModal');
    });
  });

  $$('[data-guide]').forEach(function (b) {
    b.addEventListener('click', function () { openModal('guideModal'); });
  });

  /* 동의 전체 선택 */
  var agreeAll = $('#agreeAll');
  var agrees = $$('.agree');
  agreeAll.addEventListener('change', function () {
    agrees.forEach(function (a) { a.checked = agreeAll.checked; });
    updateProgress();
  });
  agrees.forEach(function (a) {
    a.addEventListener('change', function () {
      agreeAll.checked = agrees.every(function (x) { return x.checked; });
      updateProgress();
    });
  });

  /* =========================================================
     본인 수정 (v15) — 이미 제출한 서류를 불러와 고친다
     · otp.v13.js 가 인증 직후 window.OB_OTP.existing() 과 'ob:existing' 이벤트로 넘겨 준다
     · 기존 파일은 state.files[key] = { existing: true, path, name, url, ... } 로 두고
       [교체]를 눌러 새 파일을 고를 때만 실제로 새로 올린다
     ========================================================= */
  var EDIT_BANNER_ID = 'ob-edit-banner';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function extOfName(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : 'jpg';
  }

  function setExistingRow(key, f) {
    var row = $('[data-file="' + key + '"]');
    if (!row) { return; }
    var nameEl = row.querySelector('[data-name]');
    var thumb = row.querySelector('[data-thumb]');
    row.classList.add('done');
    row.classList.remove('blurry');
    if (nameEl) {
      nameEl.textContent = '이미 제출됨 ✓ ' + shortFile(f.name) + ' · 교체하려면 새 파일 선택';
      nameEl.classList.add('kept');
    }
    var pick = row.querySelector('[data-pick]');
    if (pick) { pick.textContent = '교체'; }
    if (thumb) {
      thumb.innerHTML = '';
      thumb.classList.add('hide');
    }
    if (f.url && !row.querySelector('[data-viewfile]')) {
      var v = document.createElement('button');
      v.type = 'button';
      v.className = 'pick';
      v.setAttribute('data-viewfile', '1');
      v.textContent = '보기';
      v.style.cssText = 'margin-left:6px;background:#fff;color:#344054;border:1.5px solid #D0D5DD';
      v.addEventListener('click', function () { window.open(f.url, '_blank', 'noopener'); });
      if (pick && pick.parentNode) { pick.parentNode.insertBefore(v, pick); }
    }
  }

  function showEditBanner(ex) {
    var host = $('#formArea');
    if (!host) { return; }
    var old = document.getElementById(EDIT_BANNER_ID);
    if (old) { old.remove(); }
    var d = ex.created_at ? new Date(ex.created_at) : null;
    var when = (d && !isNaN(d.getTime())) ? d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) : '';
    var el = document.createElement('div');
    el.id = EDIT_BANNER_ID;
    el.style.cssText = 'margin:0 0 12px;padding:12px 13px;border-radius:12px;background:#EEF4FF;'
      + 'border:1.5px solid #B9CDF5;color:#1D3E7A;font-size:12.5px;line-height:1.65;font-weight:800';
    el.innerHTML = '📝 <b>이미 제출한 서류를 불러왔습니다</b>'
      + (when ? ' · ' + when + ' 제출' : '')
      + (Number(ex.edit_count) ? ' · 본인 수정 ' + Number(ex.edit_count) + '회' : '')
      + '<br><span style="font-weight:600;color:#3B5B9A">바꾼 항목만 저장되고 관리자 화면에 <b>본인 수정 이력</b>으로 남습니다. '
      + '서류는 <b>[교체]</b>를 눌러 새 파일을 고를 때만 바뀝니다.</span>'
      + (ex.archived ? '<br><span style="color:#8A5A00;font-weight:700">관리자가 취합을 마친 서류입니다. 수정하면 취합본과 달라질 수 있습니다.</span>' : '');
    var first = host.querySelector('.card');
    if (first) { host.insertBefore(el, first); } else { host.appendChild(el); }
    var btn = $('#submitBtn');
    if (btn) { btn.textContent = '수정 내용 저장'; }
  }

  function setInputValue(sel, v) {
    var el = $(sel);
    if (!el || v == null) { return; }
    el.value = String(v);
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 무시 */ }
  }

  function checkRadio(name, v) {
    if (!v) { return; }
    var el = document.querySelector('input[name="' + name + '"][value="' + String(v) + '"]');
    if (el) {
      el.checked = true;
      try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { /* 무시 */ }
    }
  }

  function bloodMatch(v) {
    var s = String(v || '').replace(/\s/g, '');
    var sel = $('#blood_type');
    if (!sel || !s) { return ''; }
    var vals = Array.prototype.map.call(sel.options, function (o) { return o.value; });
    if (vals.indexOf(s) >= 0) { return s; }
    var m = /^(AB|A|B|O)\(?([+-])\)?/.exec(s);
    if (m) {
      var cand = m[1] + '(' + m[2] + ')형';
      if (vals.indexOf(cand) >= 0) { return cand; }
    }
    return '';
  }

  function addCertChip(v) {
    var label = document.createElement('label');
    label.innerHTML = '<input type="checkbox" checked value=""><span></span>';
    label.querySelector('input').value = v;
    label.querySelector('span').textContent = v;
    label.querySelector('input').addEventListener('change', function () { updateProgress(); });
    label._custom = true;
    $('#certChips').appendChild(label);
  }

  function applyExisting(ex) {
    if (!ex || !ex.id) { return; }
    var f = ex.fields || {};
    state.edit = { id: String(ex.id), stamp: Date.now().toString(36), fields: f };
    state.id = String(ex.id);

    // 값 채우기 (이름·전화번호는 인증값으로 잠겨 있다)
    setInputValue('#rrn', f.rrn || '');
    setInputValue('#address', f.address || '');
    checkRadio('phone_os', f.phone_os);
    checkRadio('phone_self_owned', f.phone_self_owned);
    setInputValue('#emergency_phone', f.emergency_phone || '');
    setInputValue('#emergency_relation', f.emergency_relation || '');
    setInputValue('#bank', f.bank || '');
    if (f.account_number && account) { account.value = String(f.account_number); }
    if (f.account_holder && holderField) {
      var self = normName(f.account_holder) === normName(val('#name'));
      if (holderSelf) { holderSelf.checked = self; }
      syncHolder();
      if (!self) { holderField.value = String(f.account_holder); holderField.readOnly = false; holderField.classList.remove('sync'); }
    }
    var welder = $('#is_welder');
    if (welder) { welder.checked = isWelderJob(f.job_role); }
    setInputValue('#daily_wage', f.daily_wage || '');
    var bt = bloodMatch(f.blood_type);
    if (bt) { setInputValue('#blood_type', bt); }
    setInputValue('#total_career', f.total_career || '');
    setInputValue('#semi_career', f.semi_career || '');
    setInputValue('#email', f.email || '');
    checkRadio('vest_size', f.vest_size);
    setInputValue('#shoe_size', f.shoe_size || '');
    checkRadio('glasses_type', f.glasses_type);
    setInputValue('#referrer', f.referrer || '');
    setInputValue('#portal_id', f.portal_id || '');
    setInputValue('#portal_pw', f.portal_pw || '');

    // 보유 자격 — 모르는 이름도 칩으로 만들어 그대로 유지한다
    var certs = Array.isArray(f.certs) ? f.certs.map(function (c) { return safeName(c); }) : [];
    $$('#certChips input').forEach(function (i) { i.checked = false; });
    certs.forEach(function (c) {
      if (!c) { return; }
      var hit = null;
      $$('#certChips input').forEach(function (i) {
        var v = i.value && i.value !== 'on' ? i.value : (i.parentNode.querySelector('span') || {}).textContent;
        if (normName(v) === normName(c)) { hit = i; }
      });
      if (hit) { hit.checked = true; } else if (state.certs.length < 8) { state.certs.push(c); addCertChip(c); }
    });

    // 파일 — 이미 제출한 파일은 그대로 두고 [교체] 할 때만 새로 올린다
    state.files = {};
    state.health = [];
    state.transfer = [];
    (ex.files || []).forEach(function (file) {
      var key = String(file.type || '');
      if (key === 'health') {
        state.hseq += 1;
        state.health.push({
          uid: 'h' + state.hseq, existing: true, file: { name: file.name }, path: file.path, name: file.name,
          url: file.url, size: Number(file.size) || 0, blob: null,
          date: file.exam_date || '', type: file.exam_type || '', d2: !!file.d2,
          state: 'done', edit: false, auto: true
        });
        return;
      }
      if (key === 'transfer') {
        state.tseq += 1;
        state.transfer.push({
          uid: 't' + state.tseq, existing: true, file: { name: file.name }, path: file.path, name: file.name,
          url: file.url, size: Number(file.size) || 0, mime: file.mime || '', ext: extOfName(file.name)
        });
        return;
      }
      if (!key || !$('[data-file="' + key + '"]') || state.files[key]) { return; }
      state.files[key] = {
        existing: true, path: file.path, name: file.name, url: file.url,
        size: Number(file.size) || 0, mime: file.mime || '',
        ext: extOfName(file.name),
        kind: key === 'career' ? (/자격득실/.test(String(file.name || '')) ? 'jagyeok' : 'career') : undefined
      };
      setExistingRow(key, file);
    });

    // 주민등록번호가 가려져 있으면 다시 적게 안내
    var rrnEl = $('#rrn');
    if (rrnEl && digitsOnly(rrnEl.value).length < 13) {
      rrnEl.setAttribute('placeholder', '주민등록번호 13자리를 다시 적어 주세요');
      var hint = document.createElement('p');
      hint.className = 'sub';
      hint.style.color = '#B54708';
      hint.textContent = '관리자가 등록한 서류라 주민등록번호가 가려져 있습니다. 13자리를 다시 적어 주세요.';
      if (rrnEl.parentNode) { rrnEl.parentNode.appendChild(hint); }
    }

    // D2 판정 파일이 있으면 체크를 켠다
    var anyD2 = state.health.some(function (h) { return !!h.d2; });
    var d2El = $('#d2Declare');
    if (anyD2 && d2El) { d2El.checked = true; }

    // 이미 동의한 서류 — 세 가지 동의는 다시 체크되어 있다
    agrees.forEach(function (a) { a.checked = true; });
    if (agreeAll) { agreeAll.checked = true; }

    showEditBanner(ex);
    renderHealth();
    renderTransfer();
    careerHint();
    insuranceHint();
    syncWelder();
    updateD2(false);
    updateProgress();
    toast('이미 제출한 서류를 불러왔습니다. 바꿀 항목만 고쳐 주세요.', 3600);
  }

  // 인증이 끝나기 전에 폼이 먼저 떠 있으면(새로고침 복원) 토큰으로 다시 불러온다
  function bootExisting() {
    var ex = window.OB_OTP && window.OB_OTP.existing ? window.OB_OTP.existing() : null;
    if (ex) { applyExisting(ex); }
  }

  /* ---------------- 파일 선택 ---------------- */
  var ALLOWED_IMG = /^image\//;
  var PDF = /\.pdf$/i;

  /* 2026-12-29 — 사진 첨부 보강 (v23)
     · 카카오톡 인앱·일부 안드로이드 파일 선택기는 file.type 을 빈 문자열이나 application/octet-stream 으로 넘긴다.
       그대로 두면 사진인지 못 알아보고 "사진 또는 PDF 파일만" 안내가 떠서 첨부가 막혔다 → 확장자로도 사진인지 본다.
     · 아이폰 HEIC 사진은 크롬·안드로이드·인앱 브라우저가 <img> 로 열지 못한다.
       사파리처럼 바로 열면 그대로 쓰고, 못 열면 heic2any(libheif wasm)로 JPG 로 바꾼다. */
  var IMG_EXT = /\.(jpe?g|jfif|png|webp|gif|bmp|avif|heic|heif)$/i;
  var HEIC_EXT = /\.(heic|heif)$/i;

  function isHeicFile(file) {
    var t = String((file && file.type) || '').toLowerCase();
    return /image\/hei[cf]/.test(t) || HEIC_EXT.test(String((file && file.name) || ''));
  }

  function isImgFile(file) {
    var t = String((file && file.type) || '');
    if (/^image\//.test(t) && !PDF.test(String((file && file.name) || ''))) { return true; }
    return IMG_EXT.test(String((file && file.name) || ''));
  }

  function mimeFromExt(ext) {
    if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') { return 'image/jpeg'; }
    if (ext === 'png') { return 'image/png'; }
    if (ext === 'webp') { return 'image/webp'; }
    if (ext === 'gif') { return 'image/gif'; }
    if (ext === 'bmp') { return 'image/bmp'; }
    if (ext === 'avif') { return 'image/avif'; }
    if (ext === 'heic') { return 'image/heic'; }
    if (ext === 'heif') { return 'image/heif'; }
    if (ext === 'pdf') { return 'application/pdf'; }
    if (ext === 'zip') { return 'application/zip'; }
    return '';
  }

  function fileMime(file, ext) {
    var t = String((file && file.type) || '');
    if (t && t !== 'application/octet-stream') { return t; }
    return mimeFromExt(ext) || t || 'application/octet-stream';
  }

  function setFileRow(key, file, extra) {
    var row = $('[data-file="' + key + '"]');
    if (!row) { return; }
    var nameEl = row.querySelector('[data-name]');
    var thumb = row.querySelector('[data-thumb]');
    var st = state.files[key] || {};
    row.classList.add('done');
    row.classList.toggle('blurry', !!st.blur);
    // 기술인 화면에는 원본 파일명만(길면 줄임) — 변환된 저장 이름은 보여 주지 않는다
    var orig = String((file && file.name) || '');
    if (orig.length > 24) { orig = orig.slice(0, 22) + '…'; }
    nameEl.textContent = (st.blur ? '⚠️ 흐릿함 의심 · ' : '') + (orig ? '첨부 완료 ✓ ' + orig : '첨부 완료 ✓');
    var pick = row.querySelector('[data-pick]');
    if (pick) { pick.textContent = '변경'; }
    if (thumb) {
      // 미리보기 — 변환·편집한 JPG(blob)가 있으면 그것으로, 아니면 원본 사진으로 (HEIC 원본은 브라우저가 못 그려서 blob 사용)
      var tsrc = (st && st.blob && /^image\//.test(String(st.mime || ''))) ? st.blob : null;
      if (!tsrc && file && isImgFile(file) && !isHeicFile(file)) { tsrc = file; }
      if (tsrc) {
        var u = URL.createObjectURL(tsrc);
        thumb.innerHTML = '<img src="' + u + '" alt="">';
        thumb.classList.remove('hide');
      } else {
        thumb.innerHTML = '';
        thumb.classList.add('hide');
      }
    }
  }


  function clearFileRow(key) {
    var row = $('[data-file="' + key + '"]');
    if (!row) { return; }
    row.classList.remove('done');
    row.classList.remove('blurry');
    var thumb = row.querySelector('[data-thumb]');
    if (thumb) { thumb.innerHTML = ''; thumb.classList.add('hide'); }
    row.querySelector('[data-name]').textContent = row.querySelector('[data-name]').getAttribute('data-default') || '선택 안 됨';
    var pick = row.querySelector('[data-pick]');
    if (pick) { pick.textContent = '선택'; }
  }

  $$('[data-default]').forEach(function (el) { el.setAttribute('data-default', el.textContent); });

  /* 사진 → JPG (Canvas) */
  function imageToJpeg(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight;
          var scale = Math.min(1, (maxSide || 1400) / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          cv.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (!blob) { reject(new Error('사진을 JPG로 바꾸지 못했어요.')); return; }
            resolve(blob);
          }, 'image/jpeg', quality || 0.92);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.')); };
      img.src = url;
    });
  }

  /* 아이폰 HEIC/HEIF → JPG (2026-12-29)
     · 사파리처럼 <img> 가 HEIC 를 바로 여는 브라우저는 그대로 JPG 로 바꾼다
     · 크롬·안드로이드·카카오톡 인앱 등 못 여는 브라우저는 heic2any(libheif wasm)를
       그때만 불러와 JPG 로 바꾼 뒤 다시 JPG 로 저장한다 */
  var HEIC_LIB_SRC = 'vendor/heic2any.min.js';
  function loadHeicLib() {
    if (window.heic2any) { return Promise.resolve(window.heic2any); }
    if (window.__seboHeicLib) { return window.__seboHeicLib; }
    window.__seboHeicLib = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = HEIC_LIB_SRC;
      s.async = true;
      s.onload = function () {
        if (window.heic2any) { resolve(window.heic2any); }
        else { window.__seboHeicLib = null; reject(new Error('HEIC 변환 도구를 불러오지 못했어요.')); }
      };
      s.onerror = function () { window.__seboHeicLib = null; reject(new Error('HEIC 변환 도구를 불러오지 못했어요.')); };
      document.head.appendChild(s);
    });
    return window.__seboHeicLib;
  }

  async function heicToJpeg(file, maxSide, quality) {
    try {
      return await imageToJpeg(file, maxSide, quality);   // 사파리 등 HEIC 를 바로 여는 브라우저
    } catch (e0) {
      var h2a = await loadHeicLib();
      var out = await h2a({ blob: file, toType: 'image/jpeg', quality: quality || 0.92 });
      if (Array.isArray(out)) { out = out[0]; }
      if (!out) { throw new Error('HEIC 를 JPG 로 바꾸지 못했어요.'); }
      return await imageToJpeg(out, maxSide, quality);
    }
  }

  function heicFailMsg() {
    return '아이폰 사진(HEIC)을 JPG로 바꾸지 못했어요. 사진 앱에서 한 번 캡처하거나 JPG로 저장한 뒤 다시 올려 주세요.';
  }

  function extOf(file) {
    var m = /\.([a-z0-9]+)$/i.exec(file.name || '');
    if (m) { return m[1].toLowerCase(); }
    if (/^image\/jpeg/.test(file.type)) { return 'jpg'; }
    if (/^image\/png/.test(file.type)) { return 'png'; }
    if (/^image\/heic/.test(file.type)) { return 'heic'; }
    if (file.type === 'application/pdf') { return 'pdf'; }
    return 'jpg';
  }

  function isPdf(file) {
    return file.type === 'application/pdf' || PDF.test(file.name || '');
  }

  /* 어떤 파일이든 — 원본 확장자를 그대로 살린다 (용접이관서류·자격득실확인서, 2026-12-01) */
  function extOfAny(file) {
    var m = /\.([a-z0-9]{1,8})$/i.exec(String((file && file.name) || ''));
    if (m) { return m[1].toLowerCase(); }
    if (/^image\/jpeg/.test(file.type || '')) { return 'jpg'; }
    if (/^image\/png/.test(file.type || '')) { return 'png'; }
    if (/^image\/heic/.test(file.type || '')) { return 'heic'; }
    if (file.type === 'application/pdf') { return 'pdf'; }
    if (file.type === 'application/zip' || file.type === 'application/x-zip-compressed') { return 'zip'; }
    return 'bin';
  }
  function mimeOfAny(ext, file) {
    var t = String((file && file.type) || '');
    if (t) { return t; }
    if (ext === 'pdf') { return 'application/pdf'; }
    if (ext === 'zip') { return 'application/zip'; }
    if (ext === 'jpg' || ext === 'jpeg') { return 'image/jpeg'; }
    if (ext === 'png') { return 'image/png'; }
    if (ext === 'webp') { return 'image/webp'; }
    return 'application/octet-stream';
  }

  function checkSize(file) {
    if (file.size > CFG.maxFileMB * 1048576) {
      alert('파일 용량이 너무 큽니다.\n한 파일은 ' + CFG.maxFileMB + 'MB까지 올릴 수 있어요.\n(' + file.name + ' · ' + (file.size / 1048576).toFixed(1) + 'MB)');
      return false;
    }
    return true;
  }

  $$('[data-file]').forEach(function (row) {
    var key = row.getAttribute('data-file');
    var input = row.querySelector('input[type=file]');
    var pick = row.querySelector('[data-pick]');
    pick.addEventListener('click', function () { input.click(); });

    input.addEventListener('change', async function () {
      var file = input.files && input.files[0];
      if (!file) { return; }
      input.value = '';

      if (key === 'photo') {
        if (!isImgFile(file)) { alert('증명사진은 사진 파일만 올릴 수 있어요.'); return; }
        if (!checkSize(file)) { return; }
        try {
          var blob = isHeicFile(file) ? await heicToJpeg(file, 1400, 0.92) : await imageToJpeg(file, 1400, 0.92);
          state.files[key] = { file: file, blob: blob, ext: 'jpg', mime: 'image/jpeg', converted: 'jpg' };
          setFileRow(key, file);
          updateProgress();
        } catch (e) { alert(isHeicFile(file) ? heicFailMsg() : (e.message || '사진 변환에 실패했어요.')); }
        return;
      }

      /* 자격득실확인서 — PDF·사진·그 밖의 파일도 받는다 (2026-12-01 · 서하 님 요청) */
      if (key === 'insurance') {
        if (!checkSize(file)) { return; }
        var exI = extOfAny(file);
        if (isImgFile(file) && !isPdf(file) && !isHeicFile(file)) {
          peOpen(key, file);   // 사진은 여백 자르기·회전 정리 창을 거친다
          return;
        }
        if (isHeicFile(file)) {
          try {
            var jpgI = await heicToJpeg(file, 2000, 0.95);
            state.files[key] = { file: file, blob: jpgI, ext: 'jpg', mime: 'image/jpeg', converted: 'jpg' };
            setFileRow(key, file);
            insuranceHint();
            updateProgress();
          } catch (e) { alert(heicFailMsg()); }
          return;
        }
        state.files[key] = { file: file, blob: file, ext: exI, mime: fileMime(file, exI) };
        setFileRow(key, file);
        insuranceHint();
        updateProgress();
        return;
      }

      if (key === 'opinion' || key === 'career') {
        if (!isPdf(file)) {
          var label = key === 'career' ? '경력증명서' : '소견서';
          alert(label + '는 PDF 파일만 올릴 수 있어요.\n사진·캡처 파일은 접수되지 않습니다.');
          return;
        }
        if (!checkSize(file)) { return; }
        state.files[key] = { file: file, blob: file, ext: 'pdf', mime: 'application/pdf', kind: '' };
        setFileRow(key, file);
        if (key === 'career') { detectCareerFile(file); }
        updateProgress();
        return;
      }

      // 신분증 / 이수증 / 통장사본 — 사진 또는 PDF
      if (!isImgFile(file) && !isPdf(file)) {
        alert('사진 또는 PDF 파일만 올릴 수 있어요.');
        return;
      }
      if (!checkSize(file)) { return; }
      var ext = extOf(file);
      if (isHeicFile(file) || ext === 'heic' || ext === 'heif') {
        try {
          var jpg = await heicToJpeg(file, 2000, 0.95);
          state.files[key] = { file: file, blob: jpg, ext: 'jpg', mime: 'image/jpeg', converted: 'jpg' };
          setFileRow(key, file);
          updateProgress();
        } catch (e) { alert(heicFailMsg()); }
        return;
      }
      if (isPdf(file)) {
        state.files[key] = { file: file, blob: file, ext: 'pdf', mime: 'application/pdf' };
        setFileRow(key, file);
        updateProgress();
        return;
      }
      // 사진은 여백 자동 자르기 · 흐릿함 확인 · 회전/자르기 편집 창에서 정리한다
      peOpen(key, file);
    });
  });

  /* =========================================================
     사진 편집 — 여백 자동 자르기 · 흐릿함 감지 · 90° 회전 · 직접 자르기
     (신분증 · 기초이수증 · 통장사본의 사진만. PDF 는 그대로 올린다)
     ========================================================= */
  var EDIT_KEYS = { idcard: '신분증', edu: '기초이수증', bank: '통장사본', insurance: '자격득실확인서' };
  var TRIM_ANALYZE = 800;     // 여백 판정용 축소 크기
  var TRIM_LINE_RANGE = 14;   // 한 줄(행/열) 안의 밝기 폭 허용치 — 작을수록 보수적
  var TRIM_LINE_DIFF = 10;    // 가장자리 기준색과 그 줄 평균의 차 허용치
  var TRIM_MAX_SIDE = 0.45;   // 한 변에서 최대로 자를 수 있는 비율
  var TRIM_MIN_KEEP = 0.25;   // 자른 뒤 남아야 하는 최소 비율
  var BLUR_SCALE = 640;       // 흐릿함 판정용 축소 크기
  var BLUR_VAR_MIN = 12;      // 라플라시안 분산이 이보다 작으면 흐릿함
  var BLUR_STD_MIN = 4;       // 거의 단색인 그림은 경고하지 않음
  var WORK_MAX = 2200;        // 편집·저장 최대 변 길이
  var CROP_MIN = 0.06;        // 자르기 최소 크기(비율)

  var PE = null;              // 편집 중인 사진 상태

  function newCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function copyCanvas(src) {
    var c = newCanvas(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  function cropCanvas(src, r) {
    var c = newCanvas(r.w, r.h);
    var x = c.getContext('2d');
    x.fillStyle = '#FFFFFF';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  }

  /* 시계 방향 90° 회전 */
  function rotateCanvas(src) {
    var c = newCanvas(src.height, src.width);
    var x = c.getContext('2d');
    x.translate(c.width, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(src, 0, 0);
    return c;
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('사진을 열지 못했어요. 다른 사진으로 다시 시도해 주세요.'));
      };
      img.src = url;
    });
  }

  /* 회색조로 축소해 픽셀값 뽑기 */
  function grayOf(src, maxSide) {
    var w = src.width, h = src.height;
    var s = Math.min(1, (maxSide || TRIM_ANALYZE) / Math.max(w, h));
    var cw = Math.max(3, Math.round(w * s)), ch = Math.max(3, Math.round(h * s));
    var c = newCanvas(cw, ch);
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.drawImage(src, 0, 0, cw, ch);
    var d = x.getImageData(0, 0, cw, ch).data;
    var g = new Float32Array(cw * ch);
    for (var i = 0, p = 0; i < g.length; i++, p += 4) {
      g[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }
    return { g: g, w: cw, h: ch };
  }

  /* 가장자리에서부터 단색(캡처 여백)인 줄(행/열)을 세어 본다 */
  function blankLines(G, vertical, fromStart, lo, hi) {
    var w = G.w, h = G.h, g = G.g;
    var n = vertical ? h : w;                       /* 줄 개수 */
    var a0 = vertical ? 0 : (lo || 0);
    var a1 = vertical ? w : (hi == null ? h : hi);
    var len = a1 - a0;
    if (len <= 0) { return 0; }
    var pix = vertical
      ? function (line, i) { return g[line * w + a0 + i]; }
      : function (line, i) { return g[(a0 + i) * w + line]; };
    var ref = 0, rn = 0, k, i, line, sum, v, mn, mx;
    for (k = 0; k < 2 && k < n; k++) {
      line = fromStart ? k : n - 1 - k;
      sum = 0;
      for (i = 0; i < len; i++) { sum += pix(line, i); }
      ref += sum / len; rn++;
    }
    ref = rn ? ref / rn : 0;
    var cnt = 0;
    for (k = 0; k < n; k++) {
      var idx = fromStart ? k : n - 1 - k;
      mn = Infinity; mx = -Infinity; sum = 0;
      for (i = 0; i < len; i++) {
        v = pix(idx, i);
        if (v < mn) { mn = v; }
        if (v > mx) { mx = v; }
        sum += v;
      }
      if (mx - mn <= TRIM_LINE_RANGE && Math.abs(sum / len - ref) <= TRIM_LINE_DIFF) { cnt++; }
      else { break; }
    }
    return cnt;
  }

  /* 여백 사각형 (원본 픽셀 기준) — 아니면 changed:false */
  function trimRect(src) {
    var G = grayOf(src, TRIM_ANALYZE);
    var top = blankLines(G, true, true);
    var bot = blankLines(G, true, false);
    if (top > TRIM_MAX_SIDE * G.h) { top = 0; }
    if (bot > TRIM_MAX_SIDE * G.h) { bot = 0; }
    if (top + bot >= G.h) { top = 0; bot = 0; }
    var left = blankLines(G, false, true, top, G.h - bot);
    var right = blankLines(G, false, false, top, G.h - bot);
    if (left > TRIM_MAX_SIDE * G.w) { left = 0; }
    if (right > TRIM_MAX_SIDE * G.w) { right = 0; }
    if (left + right >= G.w) { left = 0; right = 0; }
    var cw = G.w - left - right, ch = G.h - top - bot;
    var any = !!(top || bot || left || right);
    if (!any || cw < TRIM_MIN_KEEP * G.w || ch < TRIM_MIN_KEEP * G.h) {
      return { x: 0, y: 0, w: src.width, h: src.height, changed: false };
    }
    var fx = src.width / G.w, fy = src.height / G.h;
    return {
      x: Math.round(left * fx), y: Math.round(top * fy),
      w: Math.max(1, Math.round(cw * fx)), h: Math.max(1, Math.round(ch * fy)),
      changed: true
    };
  }

  /* 라플라시안 분산(선명도) — 작을수록 흐릿함 */
  function sharpness(src) {
    var G = grayOf(src, BLUR_SCALE);
    var w = G.w, h = G.h, g = G.g;
    if (w < 3 || h < 3) { return { score: 0, std: 0 }; }
    var sum = 0, sum2 = 0, n = 0, s = 0, s2 = 0, x, y, i, v;
    for (y = 1; y < h - 1; y++) {
      for (x = 1; x < w - 1; x++) {
        i = y * w + x;
        v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
        sum += v; sum2 += v * v; n++;
        s += g[i]; s2 += g[i] * g[i];
      }
    }
    var mean = sum / n;
    var score = sum2 / n - mean * mean;
    var m = s / n;
    return { score: score, std: Math.sqrt(Math.max(0, s2 / n - m * m)) };
  }

  function peCropReset() { PE.crop = { x: 0, y: 0, w: 1, h: 1 }; }

  function peCropPx() {
    var W = PE.work.width, H = PE.work.height, c = PE.crop;
    var x = Math.round(c.x * W), y = Math.round(c.y * H);
    var w = Math.round(c.w * W), h = Math.round(c.h * H);
    x = Math.max(0, Math.min(W - 1, x));
    y = Math.max(0, Math.min(H - 1, y));
    w = Math.max(1, Math.min(W - x, w));
    h = Math.max(1, Math.min(H - y, h));
    return { x: x, y: y, w: w, h: h };
  }

  function peCropPaint() {
    var ov = $('#peCrop'), c = PE.crop;
    if (!ov) { return; }
    ov.style.left = (c.x * 100) + '%';
    ov.style.top = (c.y * 100) + '%';
    ov.style.width = (c.w * 100) + '%';
    ov.style.height = (c.h * 100) + '%';
  }

  function peInfoUpdate() {
    var el = $('#peInfo');
    if (!el || !PE) { return; }
    var k = PE.full.width / PE.oriW;             // 원본 → 작업 배율
    var pw = Math.round(PE.work.width / k), ph = Math.round(PE.work.height / k);
    var cp = peCropPx();
    el.textContent = '원본 ' + PE.oriW + '×' + PE.oriH
      + (PE.trimmed ? ' → 여백 자동 정리 ' + pw + '×' + ph : ' · 여백 자동 정리 없음')
      + (PE.rot ? ' · 90° 회전 ' + PE.rot + '회' : '')
      + (PE.blurry && !PE.ackBlur ? ' · 흐릿함 감지' : '');
    el.setAttribute('data-orig', PE.oriW + 'x' + PE.oriH);
    el.setAttribute('data-work', pw + 'x' + ph);
    el.setAttribute('data-trimmed', PE.trimmed ? '1' : '0');
    el.setAttribute('data-rot', String(PE.rot));
    el.setAttribute('data-blur', PE.score.toFixed(1));
    el.setAttribute('data-blurry', PE.blurry ? '1' : '0');
    el.setAttribute('data-crop', [cp.x, cp.y, cp.w, cp.h].join(','));
  }

  function peRender() {
    if (!PE) { return; }
    var box = $('#peBox'), cv = $('#peCanvas');
    if (!box || !cv) { return; }
    var avail = (box.parentNode && box.parentNode.clientWidth) || 320;
    var maxH = Math.max(150, Math.round((window.innerHeight || 700) * 0.42));
    var s = Math.min(avail / PE.work.width, maxH / PE.work.height);
    if (!isFinite(s) || s <= 0) { s = 1; }
    box.style.width = Math.max(80, Math.round(PE.work.width * s)) + 'px';
    box.style.height = Math.max(60, Math.round(PE.work.height * s)) + 'px';
    cv.width = PE.work.width;
    cv.height = PE.work.height;
    cv.getContext('2d').drawImage(PE.work, 0, 0);
    peCropPaint();
    peInfoUpdate();
  }

  function peOpen(key, file) {
    PE = null;
    loadImage(file).then(function (img) {
      var sc = Math.min(1, WORK_MAX / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.max(1, Math.round(img.naturalWidth * sc));
      var h = Math.max(1, Math.round(img.naturalHeight * sc));
      var full = newCanvas(w, h);
      var ctx = full.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      var p = {
        key: key, label: EDIT_KEYS[key], file: file,
        full: full, work: copyCanvas(full),
        crop: { x: 0, y: 0, w: 1, h: 1 },
        oriW: img.naturalWidth, oriH: img.naturalHeight,
        rot: 0, trimmed: false, blurry: false, ackBlur: false, score: 0
      };
      var tr = trimRect(p.work);
      if (tr.changed) { p.work = cropCanvas(p.work, tr); p.trimmed = true; }
      var sh = sharpness(p.work);
      p.score = sh.score;
      p.blurry = sh.score < BLUR_VAR_MIN && sh.std >= BLUR_STD_MIN;

      PE = p;
      $('#peTitle').textContent = p.label + ' 사진 편집';
      $('#peBlur').classList.toggle('hide', !p.blurry);
      var ap = $('#peApply');
      if (ap) { ap.disabled = false; ap.textContent = '이대로 적용'; }
      openModal('photoEditModal');
      peRender();
    }).catch(function (e) {
      alert((e && e.message) || '사진을 열지 못했어요. 다른 사진으로 다시 시도해 주세요.');
    });
  }

  /* ---- 자르기 네모 조절 (터치·마우스 공통) ---- */
  var peDrag = null;

  function pePoint(e) {
    var r = $('#peCanvas').getBoundingClientRect();
    var cl = function (v) { return Math.max(0, Math.min(1, v)); };
    return {
      x: cl(r.width ? (e.clientX - r.left) / r.width : 0),
      y: cl(r.height ? (e.clientY - r.top) / r.height : 0)
    };
  }

  function peDown(e) {
    if (!PE) { return; }
    var hd = e.target.closest ? e.target.closest('[data-h]') : null;
    var onCrop = e.target.closest ? e.target.closest('#peCrop') : null;
    if (e.preventDefault) { e.preventDefault(); }
    var p = pePoint(e);
    peDrag = {
      mode: hd ? 'resize' : (onCrop ? 'move' : 'new'),
      dir: hd ? hd.getAttribute('data-h') : '',
      from: p,
      crop0: { x: PE.crop.x, y: PE.crop.y, w: PE.crop.w, h: PE.crop.h }
    };
    if (peDrag.mode === 'new') { PE.crop = { x: p.x, y: p.y, w: 0, h: 0 }; }
    try { $('#peBox').setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  }

  function peMove(e) {
    if (!peDrag || !PE) { return; }
    if (e.preventDefault) { e.preventDefault(); }
    var p = pePoint(e);
    var c0 = peDrag.crop0;
    var dx = p.x - peDrag.from.x, dy = p.y - peDrag.from.y;
    if (peDrag.mode === 'move') {
      PE.crop.x = Math.max(0, Math.min(1 - c0.w, c0.x + dx));
      PE.crop.y = Math.max(0, Math.min(1 - c0.h, c0.y + dy));
    } else if (peDrag.mode === 'resize') {
      var dir = peDrag.dir;
      var x0 = c0.x, y0 = c0.y, x1 = c0.x + c0.w, y1 = c0.y + c0.h;
      if (dir.indexOf('w') >= 0) { x0 = Math.max(0, Math.min(x1 - CROP_MIN, c0.x + dx)); }
      if (dir.indexOf('e') >= 0) { x1 = Math.min(1, Math.max(x0 + CROP_MIN, c0.x + c0.w + dx)); }
      if (dir.indexOf('n') >= 0) { y0 = Math.max(0, Math.min(y1 - CROP_MIN, c0.y + dy)); }
      if (dir.indexOf('s') >= 0) { y1 = Math.min(1, Math.max(y0 + CROP_MIN, c0.y + c0.h + dy)); }
      PE.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    } else {
      var ax = Math.min(peDrag.from.x, p.x), ay = Math.min(peDrag.from.y, p.y);
      PE.crop = {
        x: ax, y: ay,
        w: Math.abs(p.x - peDrag.from.x),
        h: Math.abs(p.y - peDrag.from.y)
      };
    }
    peCropPaint();
  }

  function peUp() {
    if (!peDrag || !PE) { return; }
    var mode = peDrag.mode;
    peDrag = null;
    if (mode === 'new' && (PE.crop.w < CROP_MIN || PE.crop.h < CROP_MIN)) { peCropReset(); }
    peCropPaint();
    peInfoUpdate();
  }

  var peBoxEl = $('#peBox');
  if (peBoxEl) {
    peBoxEl.addEventListener('pointerdown', peDown);
    peBoxEl.addEventListener('pointermove', peMove);
    peBoxEl.addEventListener('pointerup', peUp);
    peBoxEl.addEventListener('pointercancel', peUp);
  }

  var peApplyBtn = $('#peApply');
  if (peApplyBtn) {
    peApplyBtn.addEventListener('click', function () {
      if (!PE) { return; }
      var out = cropCanvas(PE.work, peCropPx());
      var btn = this;
      btn.disabled = true;
      btn.textContent = '적용 중…';
      out.toBlob(function (blob) {
        btn.disabled = false;
        btn.textContent = '이대로 적용';
        if (!PE) { return; }
        if (!blob) { toast('사진을 저장하지 못했어요. 다시 시도해 주세요.'); return; }
        if (blob.size > CFG.maxFileMB * 1048576) {
          toast('사진 용량이 너무 큽니다. 네모를 조금 더 좁혀 주세요.', 3600);
          return;
        }
        var key = PE.key, f = PE.file, blur = PE.blurry;
        state.files[key] = {
          file: f, blob: blob, ext: 'jpg', mime: 'image/jpeg',
          converted: 'jpg', blur: blur, w: out.width, h: out.height
        };
        setFileRow(key, f);
        if (key === 'insurance') { insuranceHint(); }
        updateProgress();
        closeModal('photoEditModal');
        PE = null;
        toast(blur
          ? '흐릿한 사진으로 첨부했어요. 글자가 잘 보이는지 한 번 더 확인해 주세요.'
          : '사진을 정리해 첨부했어요.', 3200);
      }, 'image/jpeg', 0.9);
    });
  }

  var peRotateBtn = $('#peRotate');
  if (peRotateBtn) {
    peRotateBtn.addEventListener('click', function () {
      if (!PE) { return; }
      PE.work = rotateCanvas(PE.work);
      PE.rot = (PE.rot + 1) % 4;
      peCropReset();
      peRender();
    });
  }

  var peAutoBtn = $('#peAuto');
  if (peAutoBtn) {
    peAutoBtn.addEventListener('click', function () {
      if (!PE) { return; }
      var src = cropCanvas(PE.work, peCropPx());   /* 지금 네모 안쪽에서 다시 찾기 */
      var tr = trimRect(src);
      if (tr.changed) {
        PE.work = cropCanvas(src, tr);
        PE.trimmed = true;
        peCropReset();
        peRender();
        toast('여백을 자동으로 잘랐어요.');
      } else {
        peRender();
        toast('자를 여백을 찾지 못했어요. 사진을 그대로 두었습니다.', 3200);
      }
    });
  }

  var peResetBtn = $('#peReset');
  if (peResetBtn) {
    peResetBtn.addEventListener('click', function () {
      if (!PE) { return; }
      PE.work = copyCanvas(PE.full);
      PE.trimmed = false;
      PE.rot = 0;
      peCropReset();
      peRender();
      toast('처음 사진으로 되돌렸어요.');
    });
  }

  var peReselectBtn = $('#peReselect');
  if (peReselectBtn) {
    peReselectBtn.addEventListener('click', function () {
      if (!PE) { return; }
      var key = PE.key;
      closeModal('photoEditModal');
      PE = null;
      var row = $('[data-file="' + key + '"]');
      var inp = row && row.querySelector('input[type=file]');
      if (inp) { setTimeout(function () { inp.click(); }, 80); }
    });
  }

  var peUseBtn = $('#peUseAnyway');
  if (peUseBtn) {
    peUseBtn.addEventListener('click', function () {
      if (!PE) { return; }
      PE.ackBlur = true;
      $('#peBlur').classList.add('hide');
      peInfoUpdate();
    });
  }

  $$('[data-pe-cancel]').forEach(function (b) {
    b.addEventListener('click', function () {
      closeModal('photoEditModal');
      PE = null;
    });
  });

  /* ---------------- 건강검진 PDF (여러 개 · 자동 인식) ---------------- */
  var healthInput = $('#healthInput');
  var healthList = $('#healthList');
  var HEALTH_TYPES = ['일반', '배치전', '특수'];

  function findByUid(uid) {
    for (var i = 0; i < state.health.length; i++) { if (state.health[i].uid === uid) { return state.health[i]; } }
    return null;
  }

  /* 검진일 유효기간 — 오늘 기준 1년 전 같은 날짜까지 유효 */
  function ymdLocal(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function oneYearAgo() {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setFullYear(d.getFullYear() - 1);
    return ymdLocal(d);
  }
  function expired(h) { return !!(h && h.date && h.date < oneYearAgo()); }
  function d2needed() {
    return state.health.some(function (h) { return !!h.d2; });
  }
  /* 'D2 판정이신가요?' 체크 여부 — 소견서 필수·업로드 칸을 이 값으로 결정 */
  function d2declared() {
    var el = $('#d2Declare');
    return !!(el && el.checked);
  }
  function d2required() {
    return d2needed() || d2declared();
  }

  function updateD2(announce) {
    var auto = d2needed();
    var decl = d2declared();
    var need = auto || decl;
    var box = $('#d2Box');
    var fields = $('#d2Fields');
    var fo = $('#field-opinion');
    var fm = $('#field-medicine');
    var req = $('#opinionReq');
    var opt = $('#opinionOpt');
    var hint = $('#d2AskHint');
    var hasOpinion = !!state.files.opinion;

    // 업로드 칸은 'D2 판정이신가요?' 체크(또는 PDF 자동 감지로 켜진 체크)일 때만 펼친다
    if (fields) { fields.classList.toggle('hide', !decl); }
    if (fo) { fo.classList.toggle('d2need', need && !hasOpinion); }
    if (fm) { fm.classList.toggle('d2need', need && decl); }
    // PDF에서 D2가 감지된 경우엔 체크를 풀어도 소견서는 계속 필수
    if (req) { req.classList.toggle('hide', !need); }
    if (opt) { opt.textContent = need ? 'D2 판정 — 필수' : 'D2 판정을 받은 경우 필수'; }
    if (hint) {
      hint.innerHTML = auto
        ? '검진 결과지(PDF)에서 <b>D2 판정</b>이 확인되어 자동으로 체크했습니다. 소견서는 필수입니다.'
        : (decl
          ? '소견서(<b>필수</b>) · 약봉투(선택) 올리는 칸이 열렸습니다.'
          : 'D2 판정을 받으셨다면 체크해 주세요. 소견서(필수) · 약봉투(선택) 올리는 칸이 열립니다.');
    }
    if (!box) { return; }
    if (!auto) { box.classList.add('hide'); return; }

    box.classList.remove('hide');
    var b = box.querySelector('b');
    var p = box.querySelector('p');
    if (!decl) {
      if (b) { b.textContent = '⚠️ 검진 결과지에서 D2 판정이 확인되었습니다'; }
      if (p) { p.textContent = '소견서는 필수입니다. 아래 버튼을 누르면 올리는 칸이 열립니다.'; }
    } else if (hasOpinion) {
      if (b) { b.textContent = '✅ 소견서가 첨부되었습니다'; }
      if (p) { p.textContent = '복용 중인 약봉투 사진이 있으면 함께 올려 주세요. 없으면 넘어가셔도 됩니다.'; }
    } else {
      if (b) { b.textContent = '⚠️ D2 판정이 확인되었습니다'; }
      if (p) { p.textContent = '소견서(필수)와 복용 중인 약봉투 사진(없으면 패스)을 첨부해 주세요!'; }
    }
    if (announce) {
      toast('D2 판정입니다 — 소견서(필수)와 약봉투 사진을 첨부해 주세요.', 4600);
      try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* 무시 */ }
    }
  }

  function healthOptions(cur) {
    var out = '<option value=""' + (cur ? '' : ' selected') + '>선택</option>';
    HEALTH_TYPES.forEach(function (t) {
      out += '<option value="' + t + '"' + (cur === t ? ' selected' : '') + '>' + t + '</option>';
    });
    return out;
  }

  function renderHealth() {
    if (!healthList) { return; }

    if (!state.health.length) {
      healthList.innerHTML = '<div class="hfile busy" style="text-align:center;color:#98A2B3;font-size:12.5px;padding:16px 12px">아직 올린 검진 파일이 없습니다.</div>';
      return;
    }

    healthList.innerHTML = state.health.map(function (h) {
      var ok = !!(h.date && h.type);
      var bad = expired(h);
      var cls = 'hfile' + (h.state === 'reading' ? ' busy' : (bad ? ' bad' : (ok ? '' : ' warn')));
      var stat;
      if (h.state === 'reading') {
        stat = '⏳ PDF에서 검진일자·종류를 읽는 중…';
      } else if (bad) {
        stat = '❌ 검진일로부터 1년이 지난 서류는 사용할 수 없습니다. 최근 1년 이내 검진 결과지(PDF)를 올려 주세요.';
      } else if (ok) {
        stat = '✅ ' + (h.existing ? '이미 제출됨' : (h.auto ? '자동 인식' : '직접 입력')) + ' · 검진일 ' + esc(h.date) + ' · ' + esc(h.type) + (h.d2 ? ' · <b style="color:#B42318">D2 판정</b>' : '');
      } else if (h.state === 'error') {
        stat = '⚠️ PDF를 읽지 못했어요. 검진일자와 종류를 골라 주세요.';
      } else {
        stat = '⚠️ PDF 글자가 없어 자동 인식을 못 했어요(스캔본 등). 검진일자와 종류를 골라 주세요.';
      }
      var showEdit = h.state !== 'reading' && (!ok || h.edit || bad);

      var metaLine = h.existing
        ? '<small>이미 제출됨 · ' + (h.size ? (h.size / 1048576).toFixed(1) + 'MB · ' : '') + '교체하려면 새 파일 추가</small>'
        : '<small>첨부 완료 ✓ · ' + (((h.blob && h.blob.size) || 0) / 1048576).toFixed(1) + 'MB</small>';
      var viewBtn = h.url
        ? '<button type="button" class="hfix" data-hview="' + esc(h.uid) + '" style="margin:0 6px 0 0">👁️ 보기</button>'
        : '';
      var html = ''
        + '<div class="' + cls + '" data-huid="' + esc(h.uid) + '">'
        + '<div class="hrow">'
        + '<div class="meta"><b>' + esc(shortFile(h.file.name)) + '</b>'
        + metaLine + '</div>'
        + viewBtn
        + '<button type="button" class="hdel" data-hdel="' + esc(h.uid) + '" aria-label="삭제">✕</button>'
        + '</div>'
        + '<div class="hstat">' + stat + '</div>';

      if (showEdit) {
        html += '<div class="hedit"><div class="grid2">'
          + '<div class="field"><label>검진일자</label><input type="date" data-hdate="' + esc(h.uid) + '" value="' + esc(h.date) + '"></div>'
          + '<div class="field"><label>검진 종류</label><select data-htype="' + esc(h.uid) + '">' + healthOptions(h.type) + '</select></div>'
          + '</div></div>';
      }
      if (h.state !== 'reading' && ok && !h.edit) {
        html += '<span class="hfix" data-hfix="' + esc(h.uid) + '">직접 수정</span>';
      }
      return html + '</div>';
    }).join('');
  }

  async function readHealth(h) {
    try {
      var text = await ExamPDF.extractText(h.file, 2);
      var r = ExamPDF.parseExam(text, h.file.name);
      h.date = r.date || '';
      h.type = r.type || '';
      h.d2 = !!r.d2;
      h.auto = !!(r.date || r.type);
      h.state = (r.chars > 0) ? 'done' : 'notext';
    } catch (e) {
      h.state = 'error';
    }
    renderHealth();
    updateProgress();
  }

  async function addHealthFiles(files) {
    var arr = Array.prototype.slice.call(files || []);
    if (!arr.length) { return; }
    var accepted = [];
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      if (state.health.length + accepted.length >= 10) {
        toast('검진 파일은 10개까지 올릴 수 있어요.');
        break;
      }
      if (!isPdf(f)) {
        if (isImgFile(f)) {
          alert('건강검진은 사진이 아니라 PDF 파일만 올릴 수 있어요.\n\n카카오톡에서 검진 결과 PDF를 찾는 방법을 안내해 드릴게요.');
          openModal('guideModal');
        } else {
          alert('건강검진 결과지는 PDF 파일만 올릴 수 있어요.');
        }
        continue;
      }
      if (!checkSize(f)) { continue; }
      accepted.push(f);
    }
    if (!accepted.length) { return; }

    var made = accepted.map(function (f) {
      state.hseq += 1;
      return { uid: 'h' + state.hseq, file: f, blob: f, ext: 'pdf', mime: 'application/pdf', date: '', type: '', d2: false, state: 'reading', edit: false, auto: false };
    });
    state.health = state.health.concat(made);
    renderHealth();
    updateProgress();

    for (var k = 0; k < made.length; k++) { await readHealth(made[k]); }
    var gotD2 = made.some(function (m) { return m.d2; });
    // PDF에서 D2가 감지되면 'D2 판정이신가요?'를 자동으로 켜서 업로드 칸을 펼친다
    var declEl = $('#d2Declare');
    if (gotD2 && declEl) { declEl.checked = true; }
    updateD2(gotD2);
    updateProgress();
  }

  if (healthInput) {
    $('#healthAdd').addEventListener('click', function () { healthInput.click(); });
    healthInput.addEventListener('change', function () {
      var files = Array.prototype.slice.call(healthInput.files || []);
      healthInput.value = '';
      addHealthFiles(files);
    });
  }
  if (healthList) {
    healthList.addEventListener('click', function (e) {
      var del = e.target.closest('[data-hdel]');
      if (del) {
        var uid = del.getAttribute('data-hdel');
        state.health = state.health.filter(function (h) { return h.uid !== uid; });
        renderHealth();
        updateProgress();
        return;
      }
      var vw = e.target.closest('[data-hview]');
      if (vw) {
        var hv = findByUid(vw.getAttribute('data-hview'));
        if (hv && hv.url) { window.open(hv.url, '_blank', 'noopener'); }
        return;
      }
      var fix = e.target.closest('[data-hfix]');
      if (fix) {
        var h = findByUid(fix.getAttribute('data-hfix'));
        if (h) { h.edit = true; renderHealth(); }
      }
    });
    healthList.addEventListener('change', function (e) {
      var d = e.target.closest('[data-hdate]');
      if (d) {
        var h1 = findByUid(d.getAttribute('data-hdate'));
        if (h1) { h1.date = d.value || ''; h1.auto = false; h1.edit = true; renderHealth(); updateProgress(); }
        return;
      }
      var t = e.target.closest('[data-htype]');
      if (t) {
        var h2 = findByUid(t.getAttribute('data-htype'));
        if (h2) { h2.type = t.value || ''; h2.auto = false; h2.edit = true; renderHealth(); updateProgress(); }
      }
    });
  }

  /* ---------------- 용접이관서류 — 여러 개 · 어떤 파일이든 (2026-12-01) ----------------
     · zip·PDF·사진·한글·엑셀 등 가리지 않고 원본 확장자 그대로 올린다
     · 한 번에 여러 개를 고를 수 있고, 고른 만큼 목록에 쌓인다 */
  var transferInput = $('#transferInput');
  var transferList = $('#transferList');
  var TRANSFER_MAX = 10;

  function findTransfer(uid) {
    for (var i = 0; i < state.transfer.length; i++) { if (state.transfer[i].uid === uid) { return state.transfer[i]; } }
    return null;
  }
  function sizeText(n) {
    var v = Number(n || 0);
    if (v >= 1048576) { return (v / 1048576).toFixed(1) + 'MB'; }
    return Math.max(1, Math.round(v / 1024)) + 'KB';
  }
  function renderTransfer() {
    if (!transferList) { return; }
    if (!state.transfer.length) {
      transferList.innerHTML = '<div class="hfile busy" style="text-align:center;color:#98A2B3;font-size:12.5px;padding:16px 12px">아직 올린 용접이관서류가 없습니다.</div>';
      return;
    }
    transferList.innerHTML = state.transfer.map(function (t) {
      var metaLine = t.existing
        ? '<small>이미 제출됨 · 교체하려면 새 파일 추가</small>'
        : '<small>첨부 완료 ✓ · ' + sizeText((t.blob && t.blob.size) || t.size) + ' · ' + esc(String(t.ext || '').toUpperCase() || '파일') + '</small>';
      var view = t.url
        ? '<button type="button" class="hfix" data-tview="' + esc(t.uid) + '" style="margin:0 6px 0 0">👁️ 보기</button>'
        : '';
      return '<div class="hfile" data-tuid="' + esc(t.uid) + '">'
        + '<div class="hrow">'
        + '<div class="thumb">📦</div>'
        + '<div class="meta"><b>' + esc(shortFile((t.file && t.file.name) || t.name || '파일')) + '</b>' + metaLine + '</div>'
        + view
        + '<button type="button" class="hdel" data-tdel="' + esc(t.uid) + '" aria-label="삭제">✕</button>'
        + '</div></div>';
    }).join('');
  }
  function addTransferFiles(files) {
    var arr = Array.prototype.slice.call(files || []);
    if (!arr.length) { return; }
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      if (state.transfer.length >= TRANSFER_MAX) {
        toast('용접이관서류는 ' + TRANSFER_MAX + '개까지 올릴 수 있어요.');
        break;
      }
      if (!checkSize(f)) { continue; }
      state.tseq += 1;
      var ext = extOfAny(f);
      state.transfer.push({
        uid: 't' + state.tseq, file: f, blob: f, ext: ext, mime: mimeOfAny(ext, f), size: f.size
      });
    }
    renderTransfer();
    updateProgress();
  }
  if (transferInput) {
    $('#transferAdd').addEventListener('click', function () { transferInput.click(); });
    transferInput.addEventListener('change', function () {
      var files = Array.prototype.slice.call(transferInput.files || []);
      transferInput.value = '';
      addTransferFiles(files);
    });
  }
  if (transferList) {
    transferList.addEventListener('click', function (e) {
      var del = e.target.closest('[data-tdel]');
      if (del) {
        var uid = del.getAttribute('data-tdel');
        state.transfer = state.transfer.filter(function (t) { return t.uid !== uid; });
        renderTransfer();
        updateProgress();
        return;
      }
      var vw = e.target.closest('[data-tview]');
      if (vw) {
        var tv = findTransfer(vw.getAttribute('data-tview'));
        if (tv && tv.url) { window.open(tv.url, '_blank', 'noopener'); }
      }
    });
  }
  renderTransfer();

  /* ---------------- 진행률 ---------------- */
  function val(sel) { var el = $(sel); return el ? String(el.value || '').trim() : ''; }
  function radio(name) { var el = $('input[name=' + name + ']:checked'); return el ? el.value : ''; }

  function certs() {
    var arr = $$('#certChips input:checked').map(function (i) {
      if (i.value && i.value !== 'on') { return i.value; }
      var sp = i.parentNode.querySelector('span');
      return safeName(sp ? sp.textContent : '');
    });
    return arr.filter(Boolean);
  }

  function healthReady() {
    // 건강검진은 선택 — 올리지 않아도 되고, 올린 파일만 날짜·종류·유효기간을 본다
    return state.health.every(function (h) { return h.date && h.type && !expired(h); });
  }

  function requiredState() {
    return [
      !!val('#name'), digitsOnly(val('#rrn')).length === 13, !!val('#address'),
      !!radio('phone_os'), digitsOnly(val('#phone')).length >= 10, !!radio('phone_self_owned'),
      digitsOnly(val('#emergency_phone')).length >= 10, !!val('#emergency_relation'),
      !!val('#bank'), !!digitsOnly(val('#account_number')), !!val('#account_holder') && holderOk(), !!val('#daily_wage'),
      !!val('#total_career'), !!val('#semi_career'), !!val('#email'),
      !!val('#blood_type'), !!radio('vest_size'), !!val('#shoe_size'),
      !!radio('glasses_type'),
      !!state.files.idcard, !!state.files.edu, !!state.files.bank, !!state.files.photo,
      healthReady(), (!d2required() || !!state.files.opinion), !!state.files.career,
      agrees.every(function (a) { return a.checked; })
    ];
  }

  function updateProgress() {
    holderWarn();
    var s = requiredState();
    var done = s.filter(Boolean).length;
    var pct = Math.round((done / s.length) * 100);
    var bar = $('#prog');
    if (bar) { bar.style.width = pct + '%'; }
    updateD2(false);
    if (state.submitted) { return; }
    var btn = $('#submitBtn');
    if (btn) { btn.disabled = false; }
  }

  /* ---------------- 제출 ---------------- */
  /* 주민등록번호 뒷자리 첫 글자로 성별 계산 (2·4·6·8·0 = 여, 1·3·5·7·9 = 남) */
  function genderFromRrn(rrnv) {
    var d = digitsOnly(rrnv);
    if (d.length < 7) { return ''; }
    var g = d.charAt(6);
    if (g === '1' || g === '3' || g === '5' || g === '7' || g === '9') { return '남'; }
    if (g === '2' || g === '4' || g === '6' || g === '8' || g === '0') { return '여'; }
    return '';
  }

  function buildRow() {
    var name = safeName(val('#name'));
    var rrnv = fmtRRN(val('#rrn'));
    var birth6 = digitsOnly(rrnv).slice(0, 6);
    var now = new Date().toISOString();
    return {
      id: state.id,
      name: name,
      rrn: rrnv,
      birth6: birth6,
      gender: genderFromRrn(rrnv),
      address: val('#address'),
      phone_os: radio('phone_os'),
      phone: fmtPhone(val('#phone')),
      phone_self_owned: radio('phone_self_owned'),
      emergency_phone: fmtPhone(val('#emergency_phone')),
      emergency_relation: String(val('#emergency_relation')).slice(0, 20),
      housing: null,
      bank: val('#bank'),
      account_number: fmtAccount(val('#account_number'), val('#bank')),
      account_holder: val('#account_holder'),
      referrer: val('#referrer'),
      job_role: jobRoleForSubmit(),
      daily_wage: digitsOnly(val('#daily_wage')),
      total_career: val('#total_career'),
      semi_career: val('#semi_career'),
      email: val('#email'),
      blood_type: bloodLabel(val('#blood_type')),
      vest_size: radio('vest_size'),
      shoe_size: digitsOnly(val('#shoe_size')),
      glasses_type: radio('glasses_type'),
      certs: certs(),
      portal_id: String(val('#portal_id')).slice(0, 60),
      portal_pw: String(val('#portal_pw')).slice(0, 60),
      health_exam_date: (state.health[0] && state.health[0].date) || null,
      health_exam_type: (state.health[0] && state.health[0].type) || null,
      files_json: [],
      otp_token: (window.OB_OTP && window.OB_OTP.token()) || null,
      agreed_privacy_at: now,
      agreed_unique_id_at: now,
      agreed_sensitive_at: now,
      status: 'submitted'
    };
  }

  function displayName(key, row) {
    var n = row.name;
    var b6 = row.birth6;
    switch (key) {
      case 'idcard': return '신분증(' + n + ').' + (state.files.idcard.ext);
      case 'edu': return '기초이수증(' + n + ').' + (state.files.edu.ext);
      case 'bank': return '통장사본(' + n + ').' + (state.files.bank.ext);
      case 'photo': return n + '_' + b6 + '.jpg';
      case 'opinion': return n + ' 소견서.pdf';
      case 'medicine': return n + ' 약봉투.' + ((state.files.medicine && state.files.medicine.ext) || 'jpg');
      case 'career': return n + ' ' + careerKindLabel(state.files.career && state.files.career.kind) + (row.job_role ? '(' + row.job_role + ')' : '') + '.pdf';
      case 'insurance': return n + ' 자격득실확인서' + (row.job_role ? '(' + row.job_role + ')' : '') + '.' + ((state.files.insurance && state.files.insurance.ext) || 'pdf');
      default: return n + '_' + key;
    }
  }

  function validate() {
    var problems = [];
    if (!val('#name')) { problems.push(['#name', '성명을 적어 주세요.']); }
    else if (digitsOnly(val('#rrn')).length !== 13) { problems.push(['#rrn', '주민등록번호 13자리를 정확히 적어 주세요.']); }
    else if (!val('#address')) { problems.push(['#address', '주소를 적어 주세요.']); }
    else if (!radio('phone_os')) { problems.push(['#seg-os', '휴대폰 기종(삼성/아이폰)을 골라 주세요.']); }
    else if (digitsOnly(val('#phone')).length < 10) { problems.push(['#phone', '휴대폰번호를 정확히 적어 주세요.']); }
    else if (!radio('phone_self_owned')) { problems.push(['#seg-owned', '본인 명의 휴대폰 여부를 골라 주세요.']); }
    else if (digitsOnly(val('#emergency_phone')).length < 10) { problems.push(['#emergency_phone', '비상연락망 번호를 정확히 적어 주세요.']); }
    else if (!val('#emergency_relation')) { problems.push(['#emergency_relation', '비상연락망 관계를 적어 주세요.']); }
    else if (!val('#bank')) { problems.push(['#bank', '은행을 적어 주세요.']); }
    else if (!digitsOnly(val('#account_number'))) { problems.push(['#account_number', '계좌번호를 적어 주세요.']); }
    else if (!val('#account_holder')) { problems.push(['#account_holder', '입금자명(예금주)을 적어 주세요.']); }
    else if (!holderOk()) { problems.push(['#account_holder', '본인 명의 계좌만 입사할 수 있습니다. 입금자명(예금주)을 성명과 같게 적어 주세요.']); }
    else if (!val('#daily_wage')) { problems.push(['#daily_wage', '단가를 적어 주세요.']); }
    else if (!val('#total_career')) { problems.push(['#total_career', '총 경력을 적어 주세요.']); }
    else if (!val('#semi_career')) { problems.push(['#semi_career', '반도체 경력을 적어 주세요. 없으면 “없음”이라고 적어 주세요.']); }
    else if (!val('#email')) { problems.push(['#email', '이메일을 적어 주세요.']); }
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val('#email'))) { problems.push(['#email', '이메일 주소를 정확히 적어 주세요.']); }
    else if (!val('#blood_type')) { problems.push(['#blood_type', '혈액형을 골라 주세요.']); }
    else if (!radio('vest_size')) { problems.push(['#seg-vest', '조끼 사이즈를 골라 주세요.']); }
    else if (!val('#shoe_size')) { problems.push(['#shoe_size', '안전화 사이즈를 적어 주세요.']); }
    else if (!radio('glasses_type')) { problems.push(['#seg-glasses', '보안경 종류를 골라 주세요.']); }
    else if (!state.files.idcard) { problems.push(['[data-file=idcard]', '신분증 사진을 올려 주세요.']); }
    else if (!state.files.edu) { problems.push(['[data-file=edu]', '기초안전보건교육 이수증을 올려 주세요.']); }
    else if (!state.files.bank) { problems.push(['[data-file=bank]', '통장사본을 올려 주세요.']); }
    else if (!state.files.photo) { problems.push(['[data-file=photo]', '증명사진을 올려 주세요.']); }
    else if (state.health.some(function (h) { return h.state === 'reading'; })) { problems.push(['#healthList', '검진 PDF를 읽는 중입니다. 잠시 뒤 다시 눌러 주세요.']); }
    else if (state.health.some(function (h) { return !h.date || !h.type; })) { problems.push(['#healthList', '검진일자·종류를 읽지 못한 파일이 있어요. 날짜와 종류를 골라 주세요.']); }
    else if (state.health.some(expired)) { problems.push(['#healthList', '❌ 검진일로부터 1년이 지난 서류는 사용할 수 없습니다. 최근 1년 이내 검진 결과지(PDF)를 올려 주세요.']); }
    else if (d2required() && !state.files.opinion) { problems.push(['#field-opinion', 'D2 판정입니다. 소견서 PDF를 올려 주세요.']); }
    else if (!state.files.career) { problems.push(['[data-file=career]', '경력증명서(또는 재직증명서) PDF를 올려 주세요.']); }
    else if (!agrees.every(function (a) { return a.checked; })) { problems.push(['#agreeAll', '개인정보 동의 3가지를 모두 체크해 주세요.']); }
    return problems;
  }

  function uploadItems(row) {
    var items = [];
    DOC_TYPES.forEach(function (d) {
      if (d.key === 'health') {
        state.health.forEach(function (h) {
          if (h.existing) {
            items.push({
              type: 'health', pathKey: h.uid, existing: true, path: h.path, name: h.name,
              size: h.size || 0, mime: 'application/pdf',
              exam_date: h.date, exam_type: h.type, d2: !!h.d2
            });
            return;
          }
          items.push({
            type: 'health', pathKey: h.uid,
            blob: h.blob, ext: 'pdf', mime: 'application/pdf',
            name: ExamPDF.fileName(row.name, h.date, h.type),
            exam_date: h.date, exam_type: h.type, d2: !!h.d2
          });
        });
        return;
      }
      /* 용접이관서류 — 여러 개를 각각 따로 올린다 (2026-12-01) */
      if (d.key === 'transfer') {
        state.transfer.forEach(function (t, i) {
          var nm = row.name + ' 용접이관서류' + (state.transfer.length > 1 ? String(i + 1) : '') + '.' + (t.ext || 'bin');
          if (t.existing) {
            items.push({ type: 'transfer', pathKey: t.uid, existing: true, path: t.path, name: t.name, size: t.size || 0, mime: t.mime || '' });
            return;
          }
          items.push({
            type: 'transfer', pathKey: (state.edit ? t.uid + '-e' + state.edit.stamp : t.uid),
            blob: t.blob, ext: t.ext || 'bin', mime: t.mime || 'application/octet-stream', name: nm
          });
        });
        return;
      }
      var f = state.files[d.key];
      if (!f) { return; }
      if (f.existing) {
        items.push({
          type: d.key, pathKey: d.key, existing: true, path: f.path, name: f.name,
          size: f.size || 0, mime: f.mime || 'application/octet-stream'
        });
        return;
      }
      items.push({
        type: d.key, pathKey: (state.edit ? d.key + '-e' + state.edit.stamp : d.key),
        blob: f.blob, ext: f.ext, mime: f.mime,
        name: displayName(d.key, row)
      });
    });
    return items;
  }

  /* ---------------- 네트워크 재시도 · 한글 안내 (2026-12-04) ----------------
     휴대폰이 잠깐 끊기거나 서버가 잠시 5xx 를 내면 브라우저는 "Failed to fetch" 같은
     영어 문장을 그대로 던진다. 그대로 두면 신규자가 무슨 일인지 알 수 없어서
       · 같은 요청을 최대 2번(0.8초 간격) 다시 보내고
       · 그래도 안 되면 한글 안내로 바꿔 보여 준다.
     다시 보내도 안전한 이유 — 업로드는 같은 경로면 409 Duplicate, 새 제출은 같은 id 면
     409 duplicate key 로 서버가 "이미 있음"을 알려 주고 그 둘은 성공으로 본다. */
  var NET_RETRY_MAX = 2;
  var NET_RETRY_GAP = 800;

  function isNetErr(e) {
    if (!e) { return false; }
    if (e.net === true) { return true; }
    var name = String(e.name || '');
    if (name === 'TypeError' || name === 'AbortError' || name === 'TimeoutError') { return true; }
    var msg = String(e.message || e);
    return /failed to fetch|load failed|networkerror|network error|network request failed|fetch failed|internet connection|timed out|timeout|offline/i.test(msg);
  }

  function netMsg() {
    return '인터넷 연결이 불안정해 전송에 실패했어요. 와이파이·데이터 확인 후 다시 제출하기를 눌러 주세요.';
  }

  function waitMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // 실패한 요청을 다시 보낸다. 돌려주는 Response 에 __net(중간에 인터넷이 끊겼는지) 표시를 붙인다.
  async function fetchRetry(url, init) {
    var hiccup = false;
    var lastRes = null;
    var lastErr = null;
    for (var attempt = 0; attempt <= NET_RETRY_MAX; attempt++) {
      if (attempt > 0) { await waitMs(NET_RETRY_GAP); }
      try {
        var res = await fetch(url, init);
        if (res.status >= 500 && attempt < NET_RETRY_MAX) { hiccup = true; lastRes = res; continue; }
        try { res.__net = hiccup; } catch (e) { /* 무시 */ }
        return res;
      } catch (e) {
        if (!isNetErr(e)) { throw e; }
        hiccup = true;
        lastErr = e;
      }
    }
    if (lastRes) { try { lastRes.__net = hiccup; } catch (e) { /* 무시 */ } return lastRes; }
    throw lastErr || Object.assign(new Error('network error'), { net: true });
  }

  async function uploadOne(row, it) {
    // 이미 제출한 파일은 교체하지 않았으면 다시 올리지 않는다
    if (it.existing) {
      var kept = { type: it.type, path: it.path, name: it.name, size: it.size || 0, mime: it.mime };
      if (it.type === 'health') { kept.exam_date = it.exam_date; kept.exam_type = it.exam_type; kept.d2 = !!it.d2; }
      return kept;
    }
    var path = state.id + '/' + it.pathKey + '.' + it.ext;
    var info = { type: it.type, path: path, name: it.name, size: it.blob.size, mime: it.mime };
    if (it.type === 'health') { info.exam_date = it.exam_date; info.exam_type = it.exam_type; info.d2 = !!it.d2; }
    if (state.uploaded[it.pathKey]) { return info; }

    var res = await fetchRetry(CFG.url + '/storage/v1/object/' + CFG.bucket + '/' + encodeURIComponent(path).replace(/%2F/g, '/'), {
      method: 'POST',
      headers: {
        apikey: CFG.anon,
        Authorization: 'Bearer ' + CFG.anon,
        'Content-Type': it.mime,
        'cache-control': '3600',
        'x-upsert': 'false'
      },
      body: it.blob
    });
    if (!res.ok) {
      var txt = '';
      try { txt = await res.text(); } catch (e) { txt = ''; }
      // 이미 올라간 파일(재시도)은 성공으로 본다
      if (!(res.status === 409 || /Duplicate|already exists/i.test(txt))) {
        if (res.status >= 500) {
          throw new Error(it.name + ' 업로드에 실패했어요. 인터넷 상태를 확인하고 잠시 뒤 다시 제출하기를 눌러 주세요. (' + res.status + ')');
        }
        throw new Error(it.name + ' 업로드 실패 (' + res.status + ')');
      }
    }
    state.uploaded[it.pathKey] = true;
    return info;
  }

  async function submit() {
    if (state.busy || state.submitted) { return; }
    // 게스트 미리보기 모드 — 화면만 보여 주고 실제 제출(DB 저장·파일 업로드)은 하지 않는다
    if (window.GUEST_MODE) {
      toast('게스트 미리보기 모드에서는 실제 제출되지 않습니다.', 4200);
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      return;
    }
    // 휴대폰 문자 인증을 먼저 마쳐야 한다 (이름·번호가 인증 값으로 잠김)
    if (!window.OB_OTP || !window.OB_OTP.isVerified()) {
      toast('휴대폰 본인인증을 먼저 해 주세요.', 3200);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var problems = validate();
    if (problems.length) {
      var first = problems[0];
      if (first[0] === '#field-opinion' && !d2declared()) {
        var dEl = $('#d2Declare');
        if (dEl) { dEl.checked = true; updateD2(false); }
      }
      toast(first[1], 3200);
      var el = document.querySelector(first[0]);
      if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      return;
    }

    state.busy = true;
    var btn = $('#submitBtn');
    var label = btn.textContent;
    btn.disabled = true;

    try {
      if (!state.id) { state.id = uuid(); }
      var row = buildRow();

      var items = uploadItems(row);
      var files = [];
      for (var i = 0; i < items.length; i++) {
        btn.textContent = '서류 올리는 중… (' + (i + 1) + '/' + items.length + ')';
        var info = await uploadOne(row, items[i]);
        if (info) { files.push(info); }
      }

      row.files_json = files;
      btn.textContent = '저장하는 중…';

      // 본인 수정 — 새 행을 만들지 않고 기존 행을 고친다 (onboarding-otp action 'resubmit')
      if (state.edit && state.edit.id) {
        var rs = await fetchRetry(CFG.url + CFG.otpFn, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: CFG.anon,
            Authorization: 'Bearer ' + CFG.anon
          },
          body: JSON.stringify({
            action: 'resubmit',
            token: (window.OB_OTP && window.OB_OTP.token && window.OB_OTP.token()) || '',
            id: state.edit.id,
            row: row,
            files: files
          })
        });
        var rd = null;
        try { rd = await rs.json(); } catch (e) { rd = null; }
        if (!rs.ok || !rd || rd.ok !== true) {
          // 첫 시도가 인터넷에서 끊겨 결과를 못 받았는데 다시 보낸 요청이 401(토큰은 한 번만 쓴다)이면
          // 서버는 이미 저장했을 수 있다 → 실패로 단정하지 않고 확인하라고 안내한다
          if (rs.__net && rs.status === 401) {
            throw new Error('인터넷이 끊겨 저장 결과를 확인하지 못했어요. 새로고침한 뒤 문자 인증을 다시 하고 저장된 내용을 확인해 주세요.');
          }
          throw new Error((rd && rd.error) || ('저장에 실패했어요. (' + rs.status + ') 잠시 뒤 다시 시도해 주세요.'));
        }
        if (!rd.changed) {
          toast('바뀐 내용이 없습니다.', 3200);
          btn.textContent = label;
          btn.disabled = false;
          state.busy = false;
          return;
        }
        // 수정에 쓴 토큰은 서버에서 이미 소모됐다 — 이 탭의 인증 기록도 지워 새로고침하면 인증부터 하게 한다
        if (window.OB_OTP && window.OB_OTP.forget) { window.OB_OTP.forget(); }
        state.submitted = true;
        showDone(row, files, rd.changes);
        return;
      }

      var res = await fetchRetry(CFG.url + '/rest/v1/' + CFG.table, {
        method: 'POST',
        headers: {
          apikey: CFG.anon,
          Authorization: 'Bearer ' + CFG.anon,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(row)
      });

      if (!res.ok) {
        var msg = '';
        try { msg = await res.text(); } catch (e) { msg = ''; }
        var data = null;
        try { data = JSON.parse(msg); } catch (e) { data = null; }
        // 같은 id로 이미 저장된 경우(재시도)는 성공으로 본다
        if (!(res.status === 409 || /duplicate key/i.test(msg))) {
          // 본인인증 토큰 오ퟂ 등 서버(DB 트리거) 검사 메시지는 그대로 보여 준다
          throw new Error((data && data.message) || ('저장에 실패했어요. (' + res.status + ') 잠시 뒤 다시 시도해 주세요.'));
        }
      }

      state.submitted = true;
      showDone(row, files);
    } catch (e) {
      toast(isNetErr(e) ? netMsg() : ((e && e.message) || '제출 중 문제가 생겼어요. 다시 시도해 주세요.'), 4200);
      btn.textContent = '다시 제출하기';
      btn.disabled = false;
    } finally {
      state.busy = false;
      if (!state.submitted) { btn.disabled = false; if (btn.textContent !== '다시 제출하기') { btn.textContent = label; } }
    }
  }

  function showDone(row, files, changes) {
    var edited = Array.isArray(changes) && changes.length > 0;
    var h2 = document.querySelector('#doneModal h2');
    var sub = null;
    $$('#doneModal .done-card p').forEach(function (p) { if (!p.id) { sub = p; } });
    if (h2) { h2.textContent = edited ? '서류가 수정되었습니다' : '서류가 접수되었습니다'; }
    if (sub) { sub.textContent = edited ? '바뀐 내용이 관리자에게 전달되었습니다.' : '담당자가 확인한 뒤 연락드립니다.'; }
    $('#doneName').textContent = row.name + ' 님' + (row.job_role ? ' · ' + row.job_role : '');
    var byType = {};
    files.forEach(function (f) { (byType[f.type] = byType[f.type] || []).push(f); });
    var h = '';
    DOC_TYPES.forEach(function (d) {
      if (d.welder && !isWelderJob(row.job_role)) { return; }
      var arr = byType[d.key] || [];
      if (arr.length) {
        h += '<div>✅ ' + esc(d.label) + (arr.length > 1 ? ' ' + arr.length + '개' : '') + '</div>';
      } else {
        h += '<div>⬜ ' + esc(d.label) + ' — 없음</div>';
      }
    });
    if (edited) {
      h += '<div style="margin-top:10px;padding-top:8px;border-top:1px dashed #D0D5DD;text-align:left">'
        + '<b style="color:#344054">📝 바뀐 내용</b>'
        + changes.map(function (c) { return '<div style="color:#475467;font-size:12px;margin-top:3px">· ' + esc(c) + '</div>'; }).join('')
        + '</div>';
    }
    h += '<div style="margin-top:8px;color:#667085">' + (edited ? '수정 시각: ' : '접수 시각: ') + new Date().toLocaleString('ko-KR') + '</div>';
    $('#doneList').innerHTML = h;
    $('#prog').style.width = '100%';
    var btn = $('#submitBtn');
    btn.textContent = '제출 완료';
    btn.disabled = true;
    openModal('doneModal');
  }

  $('#submitBtn').addEventListener('click', submit);
  $('#doneClose').addEventListener('click', function () {
    closeModal('doneModal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* 이름을 적으면 검진 파일 이름도 같이 바뀜 */
  var nameInput = $('#name');
  if (nameInput) { nameInput.addEventListener('input', renderHealth); }

  /* D2 안내의 바로 올리기 버튼 */
  $$('[data-jump]').forEach(function (b) {
    b.addEventListener('click', function () {
      var dEl = $('#d2Declare');
      if (dEl && !dEl.checked) { dEl.checked = true; updateD2(false); }
      var row = $('[data-file="' + b.getAttribute('data-jump') + '"]');
      var inp = row && row.querySelector('input[type=file]');
      if (inp) { inp.click(); }
    });
  });

  /* 'D2 판정이신가요?' 체크 → 소견서·약봉투 칸 펼침 */
  var d2DeclareEl = $('#d2Declare');
  if (d2DeclareEl) {
    d2DeclareEl.addEventListener('change', function () {
      updateD2(false);
      updateProgress();
      if (this.checked) {
        var f = $('#d2Fields');
        if (f) { try { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* 무시 */ } }
      }
    });
  }

  /* 반도체 경력 자동 계산 — 버튼·직접 수정 (2026-12-08) */
  var careerUseBtn = $('#careerAutoUse');
  if (careerUseBtn) {
    careerUseBtn.addEventListener('click', function () {
      applyCareerAuto();
      toast('경력증명서에서 계산한 값을 넣었습니다.', 2400);
    });
  }
  var careerClearBtn = $('#careerAutoClear');
  if (careerClearBtn) {
    careerClearBtn.addEventListener('click', function () {
      var field = $('#semi_career');
      if (field) { field.value = ''; }
      semiAuto.value = '';
      careerAutoView.manual = null;
      renderCareerAuto();
      updateProgress();
    });
  }
  /* [더보기 ▾] / [접기 ▴] — 상세 내용(합친 기간·지우기 버튼)을 여닿는다 */
  var careerToggleBtn = $('#careerAutoToggle');
  if (careerToggleBtn) {
    careerToggleBtn.addEventListener('click', function () {
      careerAutoView.manual = !careerAutoView.open;
      paintCareerAuto(careerAutoView.manual);
      if (careerAutoView.manual) {
        var body = $('#careerAutoBody');
        if (body) { try { body.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* 무시 */ } }
      }
    });
  }
  var semiField = $('#semi_career');
  if (semiField) {
    semiField.addEventListener('input', renderCareerAuto);
    semiField.addEventListener('change', renderCareerAuto);
  }

  // otp.v13.js 가 인증을 마치면 넘겨 주는 '이미 제출한 서류' (v15)
  document.addEventListener('ob:existing', function (e) {
    var d = (e && e.detail) || {};
    if (d.existing) { applyExisting(d.existing); }
  });
  bootExisting();

  careerHint();
  renderCareerAuto();
  syncHolder();
  syncWelder();
  insuranceHint();
  updateD2(false);

  updateProgress();
  renderGuide();
})();
