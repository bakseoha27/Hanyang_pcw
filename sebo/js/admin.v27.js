/* =========================================================
   관리자 페이지 — 조회 · 엑셀 취합 · ZIP 다운로드 · 입사취소 파기
   · 브라우저에는 anon 키만 있고, 실제 조회·다운로드는
     Edge Function(sebo-admin)이 서비스롤 키로 처리합니다.
   · v9 (2026-11-27): PC 최적화 · [보류] 탭 분리 · [선택한 인원 처리] 드롭다운
   · v10 (2026-11-27): 세보교육일자/홍채등록일자 분리 · 상태·단가 바로 수정 ·
     단가 변경 이력 · 취합완료 배지 숨김 · P5 PH1 명단 엑셀
   · v11 (2026-11-27): 상단 탭 6개 부제 문구 제거 (이름·카운트 배지는 유지)
   · v12 (2026-11-27): 탭 순서 퇴사↔전체 맞바꿈(전체가 맨 끝) · 선택 탭 flex-grow 확장 애니메이션
   · v13 (2026-11-30): [📊 엑셀 취합] 을 서하 님 원본 양식 '확정 (2)' 시트 그대로
     (A 번호 + B~T 19칸 · 예시 행 · 열 너비/숨김/글꼴/채우기/테두리/표시형식 1:1 · 덧붙인 열 전부 삭제)
   · v14 (2026-11-30): 숙소(L)는 모든 인원 'X' 고정 · 인원이 몇 명이든 3행부터 모든 줄에
     원본 행 서식(높이 16.5 · 굴림체 9 · 검정 얇은 테두리 · 가운데 정렬 · 표시형식)과
     F/K열 목록 검증(삼성·아이폰 / 배관공·보통인부·용접공)을 그 줄 수만큼 자동으로 입힘
   · v15 (2026-11-30): [📦 서류 ZIP] 8개씩 동시 내려받기 + 진행률 창 + Blob ZIP 직접 조립(JSZip 제거),
     카톡·네이버 인앱 브라우저는 서버 스트리밍(zip_ticket)
   · v16 (2026-11-30): [📦 서류 ZIP] 누르면 묶는 방법을 고른다 — 사람별 / 서류 종류별
     (이수증 · 신분증 · 건강검진 · 통장사본 · 증명사진 · 경력증명서 · 소견서 · 약봉투 폴더)
   · v17 (2026-11-30): 연락처(010-1234-5678 · 02-123-4567) · 계좌번호(은행별 -) ·
     혈액형(A(+)형)을 관리자 화면과 [📊 엑셀 취합]에 같은 형식으로 표시
   · v18 (2026-11-30): 리더팀장(leader_name) 입력칸을 화면에서 뺌 (DB 열·P5 명단은 그대로)
     · 경력 서류 이름을 '{이름} 경력증명서({직종}).pdf' / '{이름} 자격득실확인서({직종}).pdf' 로
       · 올릴 때 PDF 글자를 읽어 경력증명서인지 자격득실확인서인지 자동으로 고름
       · 직종을 바꾸면 그 사람 경력 서류 이름도 같이 바뀜
   · v19 (2026-11-30): 본인 수정 이력 — 목록 '수정됨' 배지 · 상세 '📝 본인 수정 이력'
   · v20 (2026-11-30): [📋 P5 PH1 명단] 엑셀에서 '리더팀장' 열을 뺌
     (성명·성별·생년월일·근로자번호·직종·홍채 등록일자·특이사항 7칸 · 나머지 열 너비·서식·병합 그대로)
     · 경력 서류에 '재직증명서' 종류 추가 — '{이름} 재직증명서({직종}).pdf'
       (PDF 글자에 '재직증명서'가 있으면 자동, 관리자가 직접 골라도 됨 · 직종을 바꿔도 이름이 그대로)
   · v21 (2026-11-30): 관리자 24시간 자동 로그인 — 서버가 서명한 24시간 관리자 토큰(HMAC)을
     localStorage 에 두고, 다시 열면 암호 없이 바로 목록으로 들어간다.
     · 관리자 암호 원문은 브라우저 저장소(localStorage·sessionStorage)에 담지 않는다
     · 토큰이 만료(24시간)·위조·관리자 명단 제외면 서버가 401/403 → 저장소를 비우고 로그인 화면
     · 머리글 [로그아웃] — 저장소를 비우고 로그인 화면으로
   · v22 (2026-12-01): 용접사(용접공) 전용 — 용접이관서류(어떤 파일이든 여러 개) ·
     자격득실확인서 · 상생포탈 ID/PW 를 상세에서 보고 고친다 (ZIP 에도 계정 파일 포함)
   · v23 (2026-12-01): 교육 인원 관리 — 상태에 취합완료(교육예정) · 교육 중 · 교육 취소 추가,
     [🎓 교육] 탭 신설. 교육 취소는 서류를 지우지 않고 상태로만 남긴다.
     세보교육일자 · 홍채등록일자는 그대로 표·상세에서 고친다 (메인 앱 교육 현황이 이 값을 읽는다)
   · v24 (2026-12-14): 퇴사일자도 목록에서 클릭해 바로 고친다 — 날짜 선택기 · ✕ 지우기.
     퇴사일자를 넣으면 상태도 '퇴사'로 함께 바뀌고(퇴사 처리 기록도 남김), 지우면 날짜만 지운다
   · v25 (2026-12-28): 상세 보기 · 기본 정보 수정에 비상연락망(번호) · 관계 추가 (세보만)
     · 번호는 010-1234-5678 하이픈 형식으로 보여 주고, 숫자만 적어도 서버가 같은 형식으로 저장
     · 엑셀 '확정 (2)' A~T 양식은 그대로 (비상연락망 열 없음 — 열을 더하지 않는다)
   · v26 (2026-12-28): [+ 신규자 직접 추가] 창에도 비상연락망(번호) · 관계 칸 추가 (세보만)
     · 직접 추가는 비워 둘 수 있고(빈 값은 NULL 저장), 값이 있으면 번호는 하이픈 자동·10자리 미만 거절,
       관계는 20자까지. 추가한 뒤에는 상세의 기본 정보 수정에서 언제든 고칠 수 있다
   · v27 (2026-12-29): 제출 일시(한국 시간 KST)를 목록 이름 아래와 상세에 표시 —
     목록은 '제출 2026-12-28 14:32' · 상세는 '제출 일시' 와 '(KST)' 를 함께 보여 준다.
     원래 제출 시각(created_at)은 본인이 수정해도 바뀌지 않고, '수정됨' 배지는 그대로 둔다.
   ========================================================= */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = {
    auth: null,       /* { token, exp, name, phone } — 관리자 암호 원문은 담지 않는다 */
    pending: null,    /* 로그인 확인 중에만 { name, phone, passcode } */
    rows: [],
    vendors: [],
    irisMiss: [],
    sel: {},
    q: '',
    tab: 'active',
    fStatus: {},
    fGender: {},
    fVendor: {},
    sort: { key: '', dir: 0 },
    dateField: '',
    dateVal: '',
    busy: false,
    detailId: null,
    zipRows: null
  };
  var AUTH_KEY = 'sebo_admin_session_v2';     // localStorage — { token, exp, name, phone }
  var LEGACY_KEY = 'sebo_admin_auth_v1';      // sessionStorage — v20 이하가 암호 원문을 담던 자리
  var DOC_LABEL = {};
  DOC_TYPES.forEach(function (d) { DOC_LABEL[d.key] = d.label; });

  /* 서류 종류별 ZIP 폴더 이름 — 서하 님이 부른 이름 그대로 */
  var TYPE_FOLDER = {
    edu: '이수증', idcard: '신분증', health: '건강검진', bank: '통장사본',
    photo: '증명사진', career: '경력증명서', opinion: '소견서', medicine: '약봉투',
    insurance: '자격득실확인서', transfer: '용접이관서류'
  };
  var PORTAL_FOLDER = '상생포탈';
  /* 용접사(용접공) — 제출 폼과 같은 기준 (2026-12-01) */
  function isWelderJob(v) {
    var s = String(v == null ? '' : v).trim();
    return s === '용접공' || s === '용접사';
  }
  function isWelderRow(r) {
    return !!(r && (isWelderJob(r.job_role) || String(r.portal_id || '').trim() || String(r.portal_pw || '').trim()));
  }
  /* ZIP 에 넣을 상생포탈 계정 글자 */
  function portalTextOf(r) {
    var id = String((r && r.portal_id) || '').trim();
    var pw = String((r && r.portal_pw) || '').trim();
    if (!id && !pw) { return ''; }
    return '상생협력포탈 아이디: ' + (id || '(없음)')
      + '\r\n상생협력포탈 비밀번호: ' + (pw || '(없음)')
      + '\r\n\r\n업체 변경(상생협력포탈) 등록에만 사용합니다.';
  }
  function typeFolder(key) {
    return TYPE_FOLDER[key] || DOC_LABEL[key] || String(key || '기타').replace(/[\\/\u0000-\u001f]/g, '_');
  }
  function docKeyOrder(map) {
    var ks = DOC_TYPES.map(function (d) { return d.key; });
    Object.keys(map).forEach(function (k) { if (ks.indexOf(k) < 0) { ks.push(k); } });
    return ks;
  }

  /* 글자 복사 — 클립보드 API 가 막힌 화면(비보안 주소·인앱 브라우저)도 되게 */
  function copyText(v) {
    var s = String(v == null ? '' : v);
    if (!s) { toast('복사할 값이 없습니다.'); return; }
    var done = function () { toast('복사했습니다.', 1800); };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = s;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      } catch (e) { toast('복사하지 못했습니다. 값을 길게 눌러 복사해 주세요.', 3200); }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).then(done, fallback);
        return;
      }
    } catch (e) { /* 아래로 */ }
    fallback();
  }

  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* 연락처 — 010-1234-5678 · 02-123-4567 · 031-123-4567 (v17) */
  function fmtPhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (!d) { return ''; }
    if (d.length > 11) { d = d.slice(0, 11); }
    if (d.indexOf('02') === 0) {
      if (d.length <= 2) { return d; }
      if (d.length < 9) { return '02-' + d.slice(2); }
      return '02-' + d.slice(2, d.length - 4) + '-' + d.slice(d.length - 4);
    }
    if (d.length <= 3) { return d; }
    if (d.length < 8) { return d.slice(0, 3) + '-' + d.slice(3); }
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(d.length - 4);
  }

  /* 계좌번호 — 은행별 하이픈. 이미 - 가 있으면 그대로 둔다 (v17) */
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

  /* 혈액형 — 'A' · 'A+' · 'A(+)' → 'A(+)형', Rh- 는 'A(-)형' (v17) */
  function bloodLabel(v) {
    var s = String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase();
    if (!s) { return ''; }
    var m = /^(AB|A|B|O)/.exec(s);
    if (!m) { return String(v); }
    var rest = s.slice(m[1].length);
    var neg = /[-−]/.test(rest);
    return m[1] + (neg ? '(-)' : '(+)') + '형';
  }
  function maskRRN(v) {
    var s = String(v || '');
    if (s.length < 8) { return s; }
    return s.slice(0, 8) + '******';
  }
  /* 모든 시각은 한국 시간(Asia/Seoul, UTC+9)으로 표시한다 (v27) — 보는 기기의 시간대와 무관하게 KST */
  var KST_MS = 9 * 60 * 60 * 1000;
  function dstr(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    if (isNaN(d)) { return iso; }
    var k = new Date(d.getTime() + KST_MS);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return k.getUTCFullYear() + '-' + p(k.getUTCMonth() + 1) + '-' + p(k.getUTCDate()) + ' ' + p(k.getUTCHours()) + ':' + p(k.getUTCMinutes());
  }
  function dnum(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    return isNaN(d) ? '' : d;
  }
  function isNum(v) { return v != null && String(v).trim() !== '' && !isNaN(Number(String(v).replace(/,/g, ''))); }
  function vendorOf(r) {
    var v = String(r.outsource_company || '').trim();
    if (v) { return v; }
    return r.is_outsource ? '외주' : '';
  }
  function isResigned(r) {
    return !!String(r.resign_date || '').trim() || r.status === 'resigned' || !!String(r.resigned_at || '').trim();
  }
  // 입사예정 / 취합완료(교육예정) / 교육 중 / 교육 취소 / 근무중 / 입사보류 / 퇴사
  //   — DB status 대신 퇴사일자까지 함께 본다 (v8 · 교육 상태 v23)
  function stateOf(r) {
    if (isResigned(r)) { return 'resigned'; }
    if (r.status === 'edu_cancel') { return 'edu_cancel'; }
    if (r.status === 'edu_ing') { return 'edu_ing'; }
    if (r.status === 'edu_plan') { return 'edu_plan'; }
    if (r.status === 'hold') { return 'hold'; }
    return r.status === 'hired' ? 'working' : 'plan';
  }
  var STATE_LABEL = {
    plan: '입사예정', edu_plan: '취합완료(교육예정)', edu_ing: '교육 중', edu_cancel: '교육 취소',
    working: '근무중', hold: '입사보류', resigned: '퇴사'
  };
  var STATE_ORDER = ['plan', 'edu_plan', 'edu_ing', 'edu_cancel', 'working', 'hold', 'resigned'];
  // 화면 상태 키 → DB status 값
  var DB_STATUS = {
    plan: 'submitted', edu_plan: 'edu_plan', edu_ing: 'edu_ing', edu_cancel: 'edu_cancel',
    working: 'hired', hold: 'hold', resigned: 'resigned'
  };
  function stateText(r) { return STATE_LABEL[stateOf(r)] || ''; }
  function notesOf(r) { return Array.isArray(r.admin_notes) ? r.admin_notes : []; }
  function notesText(r) {
    return notesOf(r).map(function (n) {
      return (n && n.by ? n.by + ': ' : '') + String((n && n.text) || '');
    }).filter(Boolean).join('\n');
  }
  function noteTime(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    if (isNaN(d)) { return ''; }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function todayISO() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function statusText(r) {
    if (isResigned(r)) { return '퇴사'; }
    if (r.status === 'edu_cancel' || r.status === 'edu_ing' || r.status === 'edu_plan') {
      return STATE_LABEL[stateOf(r)];
    }
    if (isArchived(r)) { return '취합완료'; }
    if (r.status === 'hold') { return '입사보류'; }
    return r.status === 'hired' ? '입사확정' : '제출';
  }
  function wageText(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) { return ''; }
    return isNum(s) ? Number(String(s).replace(/,/g, '')).toLocaleString('ko-KR') + '원' : s;
  }
  function genderDig(r) {
    var dg = String(r.rrn || '').replace(/\D/g, '');
    return dg.length >= 7 ? dg.charAt(6) : '';
  }
  function genderOf(r) {
    if (r.gender === '여' || r.gender === '남') { return r.gender; }
    var g = genderDig(r);
    if ('13579'.indexOf(g) >= 0 && g) { return '남'; }
    if ('24680'.indexOf(g) >= 0 && g) { return '여'; }
    return '';
  }
  function birthText(r) {
    var b6 = String(r.birth6 || '').replace(/\D/g, '');
    if (b6.length < 6) {
      var dg = String(r.rrn || '').replace(/\D/g, '');
      if (dg.length >= 6) { b6 = dg.slice(0, 6); }
    }
    if (b6.length < 6) { return ''; }
    var g = genderDig(r);
    var yy = Number(b6.slice(0, 2));
    var nowYY = new Date().getFullYear() % 100;
    var century = '19';
    if (g === '3' || g === '4' || g === '7' || g === '8') { century = '20'; }
    else if (g === '9' || g === '0') { century = '18'; }
    else if (!g) { century = (yy <= nowYY) ? '20' : '19'; }
    return century + b6.slice(0, 2) + '-' + b6.slice(2, 4) + '-' + b6.slice(4, 6);
  }
  function wageNum(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) { return ''; }
    return isNum(s) ? Number(String(s).replace(/,/g, '')).toLocaleString('ko-KR') : s;
  }
  // 단가 원문(숫자만) — 인라인 수정칸 초기값
  function wageRaw(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) { return ''; }
    return isNum(s) ? String(Number(String(s).replace(/,/g, '').replace(/[^\d.-]/g, ''))) : s;
  }
  // '150000' → '150,000원' / '18' → '18만원' (만원 단위로 적은 값) / 비면 '미기재'
  function wonText(v, empty) {
    var s = String(v == null ? '' : v).trim();
    if (!s) { return empty || '미기재'; }
    var n = Number(String(s).replace(/[,\s]/g, ''));
    if (!isFinite(n)) { return s; }
    if (n > 0 && n < 1000) { return n.toLocaleString('ko-KR') + '만원'; }
    return n.toLocaleString('ko-KR') + '원';
  }
  function wageAtText(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    if (isNaN(d)) { return String(iso); }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function wageHistoryOf(r) {
    return Array.isArray(r && r.wage_history) ? r.wage_history : [];
  }
  /* 본인 수정 이력 (v19) — 신규자가 문자 인증 후 서류를 고칠 때 onboarding-otp 가 남긴다 */
  function editHistoryOf(r) {
    return Array.isArray(r && r.edit_history) ? r.edit_history : [];
  }
  function editTimeText(iso) {
    var d = new Date(String(iso || ''));
    if (isNaN(d.getTime())) { return ''; }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  // 2026-12-07 → 261207
  function ymd6(v) {
    var s = String(v || '').replace(/\D/g, '');
    if (s.length === 8) { return s.slice(2); }
    return s.length === 6 ? s : '';
  }
  // 2026-12-07 → 26.12.07
  function dotDate(v) {
    var s = ymd6(v);
    return s ? s.slice(0, 2) + '.' + s.slice(2, 4) + '.' + s.slice(4, 6) : '';
  }
  // 2026-12-07 → 12.07
  function mdDot(v) {
    var s = ymd6(v);
    return s ? s.slice(2, 4) + '.' + s.slice(4, 6) : '';
  }

  /* 직종 — 미정 / 보통인부 · 배관공 · 용접공 · 품질관리자 / 직접입력 (v7) */
  var JOB_LIST = ['보통인부', '배관공', '용접공', '품질관리자'];
  function jobSplit(cur) {
    var c = String(cur == null ? '' : cur).trim();
    if (!c) { return { sel: '', custom: '' }; }
    if (JOB_LIST.indexOf(c) >= 0) { return { sel: c, custom: '' }; }
    return { sel: '__custom', custom: c };
  }
  function jobOptions(cur) {
    var j = jobSplit(cur);
    var h = '<option value=""' + (j.sel === '' ? ' selected' : '') + '>미정</option>';
    h += JOB_LIST.map(function (v) {
      return '<option value="' + v + '"' + (j.sel === v ? ' selected' : '') + '>' + v + '</option>';
    }).join('');
    h += '<option value="__custom"' + (j.sel === '__custom' ? ' selected' : '') + '>직접입력</option>';
    return h;
  }
  function jobText(r) {
    var c = String((r && r.job_role) || '').trim();
    return c;
  }

  /* P5 PH1 자격 (v10) — 상세에서 켜고 끄면 보유 자격(certs)에 저장되고,
     [📋 P5 PH1 명단] 엑셀 2번째 시트(자격자 명단)로 나간다. */
  var P5_QUALS = [
    { key: 'tbm', label: 'TBM 리더', icon: '🎯', cert: 'TBM 리더' },
    { key: 'drive', label: 'TL 운전원', icon: '🚚', cert: 'TL 운전원' },
    { key: 'guide', label: 'TL 유도원', icon: '🚩', cert: 'TL 유도원' }
  ];
  function qualList(r) {
    var certs = Array.isArray(r && r.certs) ? r.certs.map(function (c) { return String(c || ''); }) : [];
    var out = [];
    var add = function (k) { if (out.indexOf(k) < 0) { out.push(k); } };
    certs.forEach(function (c) {
      var s = c.replace(/\s+/g, '');
      if (!s) { return; }
      if (/TBM/i.test(s)) { add('tbm'); }
      else if (/유도|신호수/.test(s)) { add('guide'); }
      else if (/TL|운전|굴절/i.test(s)) { add('drive'); }
    });
    return { keys: out, certs: certs };
  }
  function qualOf(r) { return qualList(r).keys; }
  function certIsQual(c, key) {
    var s = String(c || '').replace(/\s+/g, '');
    if (!s) { return false; }
    if (key === 'tbm') { return /TBM/i.test(s); }
    if (key === 'guide') { return /유도|신호수/.test(s) && !/TBM/i.test(s); }
    return /TL|운전|굴절/i.test(s) && !/유도|신호수/.test(s) && !/TBM/i.test(s);
  }

  function filesOf(row) {
    var arr = Array.isArray(row.files_json) ? row.files_json : [];
    var map = {};
    arr.forEach(function (f) {
      if (!f || !f.type) { return; }
      (map[f.type] = map[f.type] || []).push(f);
    });
    return map;
  }
  function firstOf(map, key) {
    return (map[key] && map[key][0]) || null;
  }
  function missingOf(row) {
    var map = filesOf(row);
    return DOC_TYPES.filter(function (d) { return d.required && !firstOf(map, d.key); }).map(function (d) { return d.label; });
  }
  function saveFile(blob, name) {
    var a = document.createElement('a');
    var u = URL.createObjectURL(blob);
    a.href = u; a.download = name;
    document.body.appendChild(a);
    a.click();
    // v15: 1.5초 만에 blob 주소를 회수하면 큰 ZIP 은 내려받기가 시작되기도 전에 끊긴다 → 2분 뒤 회수
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 120000);
  }
  function todayStr() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }

  /* ---------------- 인증 ----------------
     v21: 관리자 암호 대신 서버가 서명한 24시간 토큰을 쓴다.
       · 암호는 로그인할 때 한 번만 서버로 보내고(S.pending), 응답의 admin_token 만 저장한다.
         → localStorage·sessionStorage 어디에도 암호 원문이 남지 않는다.
       · 이후 모든 요청은 body.admin_token 하나로 나간다.
       · 서버가 401/403 을 주면(만료·위조·관리자 명단 제외) 저장소를 비우고 로그인 화면으로. */
  function clearSession() {
    S.auth = null; S.rows = []; S.sel = {}; S.detailId = null;
    try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
    try { sessionStorage.removeItem(LEGACY_KEY); } catch (e) {}
  }

  function hasToken() {
    return !!(S.auth && S.auth.token);
  }

  /* 서버가 준 세션을 저장한다 — 응답에 새 토큰이 실려 오면 그것으로 갱신된다 */
  function saveSession(d) {
    var prev = S.auth || {};
    var token = (d && d.admin_token) ? String(d.admin_token) : prev.token;
    if (!token) { return false; }
    S.auth = {
      token: token,
      exp: Number(d && d.exp) || prev.exp || 0,
      name: (d && d.admin_name) || prev.name || '',
      phone: (d && d.admin_phone) || prev.phone || ''
    };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(S.auth)); } catch (e) { /* 저장 못 해도 이번 창에서는 쓴다 */ }
    try { sessionStorage.removeItem(LEGACY_KEY); } catch (e) {}
    return true;
  }

  function tokenAlive(s) {
    return !!(s && s.token && (!s.exp || Number(s.exp) > Date.now()));
  }

  async function call(action, extra) {
    var body = { action: action };
    if (hasToken()) {
      body.admin_token = S.auth.token;          // 24시간 토큰 — 암호는 보내지 않는다
    } else if (S.pending) {
      body.name = S.pending.name;
      body.phone = S.pending.phone;
      body.passcode = S.pending.passcode;
    }
    if (extra) { Object.keys(extra).forEach(function (k) { body[k] = extra[k]; }); }
    var res = await fetch(CFG.url + CFG.adminFn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.anon, Authorization: 'Bearer ' + CFG.anon },
      body: JSON.stringify(body)
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401 || res.status === 403) {
      var err = new Error((data && data.error) || '권한이 없습니다.');
      err.auth = true;
      throw err;
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || ('요청 실패 (' + res.status + ')'));
    }
    // 암호로 들어온 첫 응답에는 24시간 토큰이 함께 온다 — 그 뒤로는 토큰만 쓴다
    if (data.admin_token) { saveSession(data); }
    return data;
  }

  async function login() {
    var name = $('#an').value.trim();
    var phone = fmtPhone($('#ap').value);   // 하이픈 유무와 무관하게 숫자로 비교된다
    var pass = $('#ac').value;
    var err = $('#loginErr');
    err.classList.remove('on');
    if (!name || !phone || !pass) { err.textContent = '이름·전화번호·관리자 암호를 모두 입력해 주세요.'; err.classList.add('on'); return; }
    var btn = $('#loginBtn');
    btn.disabled = true; btn.textContent = '확인하는 중…';
    S.auth = null;                       // 옛 세션이 남아 있지 않도록
    S.pending = { name: name, phone: phone, passcode: pass };
    try {
      var d = await call('list');
      if (!saveSession(d)) { throw new Error('로그인 정보를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }
      S.rows = d.rows || [];
      S.vendors = Array.isArray(d.vendors) ? d.vendors : [];
      S.irisMiss = Array.isArray(d.unregistered_iris) ? d.unregistered_iris : [];
      showAdmin();
      toast('환영합니다, ' + name + ' 님 · 24시간 동안 다시 묻지 않습니다');
    } catch (e) {
      clearSession();
      err.textContent = e.message || '들어갈 수 없습니다.';
      err.classList.add('on');
      if (e.auth) { err.textContent = e.message + ' (지정된 관리자 이름·전화번호와 관리자 암호를 확인해 주세요.)'; }
    } finally {
      S.pending = null;
      if (S.auth && S.auth.token) { $('#ac').value = ''; }   // 들어온 뒤에는 암호를 화면에 남기지 않는다
      btn.disabled = false; btn.textContent = '들어가기';
    }
  }

  function showAdmin() {
    $('#loginView').classList.add('hide');
    $('#adminView').classList.remove('hide');
    $('#whoami').textContent = S.auth.name;
    if (S.auth.exp) {
      var e = new Date(Number(S.auth.exp));
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      $('#whoami').title = '자동 로그인 만료 ' + (e.getMonth() + 1) + '월 ' + e.getDate() + '일 '
        + p(e.getHours()) + ':' + p(e.getMinutes()) + ' (24시간) · [로그아웃]을 누르면 바로 지웁니다';
    }
    render();
  }

  function logout(quiet) {
    clearSession();
    $('#adminView').classList.add('hide');
    $('#loginView').classList.remove('hide');
    $('#an').value = ''; $('#ap').value = ''; $('#ac').value = '';
    $('#loginErr').classList.remove('on');
    if (!quiet) { toast('로그아웃했습니다. 이 기기에 저장한 로그인 정보를 지웠습니다.'); }
  }

  async function refresh(quiet) {
    if (!S.auth) { return; }
    try {
      var d = await call('list');
      S.rows = d.rows || [];
      S.vendors = Array.isArray(d.vendors) ? d.vendors : [];
      S.irisMiss = Array.isArray(d.unregistered_iris) ? d.unregistered_iris : [];
      var keep = S.sel;
      S.sel = {};
      S.rows.forEach(function (r) { if (keep[r.id]) { S.sel[r.id] = true; } });
      render();
      if (!quiet) { toast('최신 현황으로 새로고침했습니다.'); }
    } catch (e) {
      if (e.auth) { logout(true); toast('로그인이 만료되었습니다. 다시 로그인해 주세요.', 3200); return; }
      toast(e.message || '불러오지 못했습니다.', 3200);
    }
  }

  /* ---------------- 렌더 ---------------- */
  function isArchived(r) { return !!r.archived_at; }

  /* 탭 분류 (v10 · 교육 v23) — 한 사람은 반드시 한 탭에만 들어간다
     · 퇴사    : status='resigned' 또는 퇴사일/퇴사처리일이 있음
     · 보류    : 입사보류(hold)
     · 확정    : 근무중(hired)
     · 교육    : 취합완료(교육예정) · 교육 중 · 교육 취소
     · 취합완료: 입사예정(submitted) + 취합완료(archived_at)
     · 진행중  : 입사예정(submitted) + 취합 전
     · 전체    : 모두 */
  function tabOf(r) {
    if (isResigned(r)) { return 'resigned'; }
    if (r.status === 'edu_plan' || r.status === 'edu_ing' || r.status === 'edu_cancel') { return 'edu'; }
    if (r.status === 'hold') { return 'hold'; }
    if (r.status === 'hired') { return 'hired'; }
    return isArchived(r) ? 'archived' : 'active';
  }
  function tabRows() {
    if (S.tab === 'all') { return S.rows.slice(); }
    return S.rows.filter(function (r) { return tabOf(r) === S.tab; });
  }
  function picked(obj) { return Object.keys(obj).filter(function (k) { return obj[k]; }); }
  // 필터 그룹 사이는 AND, 그룹 안의 여러 체크는 OR (입사예정+근무중 → 둘 다)
  function matchesFilters(r) {
    var st = picked(S.fStatus);
    if (st.length && st.indexOf(stateOf(r)) < 0) { return false; }
    var gd = picked(S.fGender);
    if (gd.length && gd.indexOf(genderOf(r)) < 0) { return false; }
    var vd = picked(S.fVendor);
    if (vd.length && vd.indexOf(vendorOf(r)) < 0) { return false; }
    return true;
  }
  function filtered() {
    var rows = tabRows();
    if (S.tab === 'all') { rows = rows.filter(matchesFilters); }
    // 특정 일자만 골라 보기 (v10)
    if (S.dateField && S.dateVal) {
      rows = rows.filter(function (r) { return dateValOf(r, S.dateField) === S.dateVal; });
    }
    var q = S.q.trim().toLowerCase();
    if (q) {
      rows = rows.filter(function (r) {
        return [r.name, r.phone, r.job_role, r.bank, r.referrer, vendorOf(r), notesText(r)]
          .join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    return applySort(rows);
  }

  /* ---------------- 날짜 정렬 (v10) — 기본 → 최신순(↓) → 오래된순(↑) ---------------- */
  var SORT_LABEL = { hire: '세보교육일자', iris: '홍채등록일자', resign: '퇴사일자' };
  function dateValOf(r, key) {
    if (key === 'hire') { return String(r.hire_date || ''); }
    if (key === 'iris') { return String(r.iris_date || ''); }
    if (key === 'resign') { return String(r.resign_date || ''); }
    return '';
  }
  function applySort(rows) {
    var s = S.sort;
    if (!s || !s.key || !s.dir) { return rows; }
    var has = [], none = [];
    rows.forEach(function (r) { (dateValOf(r, s.key) ? has : none).push(r); });
    has.sort(function (a, b) {
      var x = dateValOf(a, s.key);
      var y = dateValOf(b, s.key);
      if (x === y) { return 0; }
      return s.dir > 0 ? (x < y ? 1 : -1) : (x < y ? -1 : 1);
    });
    return has.concat(none);   // 날짜가 없는 사람은 항상 뒤로
  }
  function renderSortMarks() {
    $$('.tbl thead th[data-sort]').forEach(function (th) {
      var k = th.getAttribute('data-sort');
      var on = S.sort.key === k && S.sort.dir !== 0;
      th.classList.toggle('sorted', on);
      var ar = th.querySelector('.sar');
      if (ar) { ar.textContent = on ? (S.sort.dir > 0 ? ' ↓' : ' ↑') : ''; }
      th.title = SORT_LABEL[k] + ' 정렬 (' + (on ? (S.sort.dir > 0 ? '최신순' : '오래된순') : '누를 때마다 기본→최신순→오래된순') + ')';
    });
    var sel = $('#sortSel');
    if (sel) {
      var v = S.sort.key && S.sort.dir ? (S.sort.key + ':' + S.sort.dir) : '';
      sel.value = v;
    }
  }
  function cycleSort(key) {
    if (!key) { return; }
    if (S.sort.key !== key) { S.sort = { key: key, dir: 1 }; }
    else if (S.sort.dir === 1) { S.sort = { key: key, dir: -1 }; }
    else { S.sort = { key: '', dir: 0 }; }
    render();
  }

  // 필터 칩(상태·성별·업체) 다시 그리기 — 인원 수는 [전체] 탭 기준
  function chipHtml(attr, value, label, count, on) {
    return '<label><input type="checkbox" ' + attr + '="' + esc(value) + '"' + (on ? ' checked' : '')
      + '><span>' + esc(label) + ' <b style="opacity:.7">' + count + '</b></span></label>';
  }
  function renderFilters() {
    var panel = $('#filterPanel');
    if (!panel) { return; }
    panel.classList.toggle('hide', S.tab !== 'all');
    if (S.tab !== 'all') { return; }
    var rows = S.rows;
    var cnt = function (f) { return rows.filter(f).length; };
    $('#fStatus').innerHTML = STATE_ORDER.map(function (k) {
      return chipHtml('data-fst', k, STATE_LABEL[k], cnt(function (r) { return stateOf(r) === k; }), !!S.fStatus[k]);
    }).join('');
    $('#fGender').innerHTML = ['남', '여'].map(function (k) {
      return chipHtml('data-fgd', k, k === '남' ? '남자' : '여자', cnt(function (r) { return genderOf(r) === k; }), !!S.fGender[k]);
    }).join('');
    var vendors = S.vendors.slice();
    rows.forEach(function (r) {
      var v = vendorOf(r);
      if (v && vendors.indexOf(v) < 0) { vendors.push(v); }
    });
    $('#fVendor').innerHTML = vendors.map(function (k) {
      return chipHtml('data-fvd', k, k, cnt(function (r) { return vendorOf(r) === k; }), !!S.fVendor[k]);
    }).join('');
    var n = filtered().length;
    $('#fSum').textContent = (picked(S.fStatus).length + picked(S.fGender).length + picked(S.fVendor).length)
      ? '필터 ' + n + '명 / 전체 ' + rows.length + '명'
      : '전체 ' + rows.length + '명 · 칩을 눌러 걸러 볼 수 있습니다.';
  }

  /* ⚠️ 홍채등록일 지남 · 앱 미가입 (v10) — 세보는 연결된 앱 명단이 없어 서버가 빈 목록을 준다 */
  var IRIS_OPEN = false;
  function renderIris() {
    var panel = $('#irisPanel');
    if (!panel) { return; }
    var list = Array.isArray(S.irisMiss) ? S.irisMiss : [];
    panel.classList.toggle('hide', list.length === 0);
    if (!list.length) {
      IRIS_OPEN = false;
      $('#irisCount').textContent = '0';
      if ($('#irisList')) { $('#irisList').classList.add('hide'); $('#irisList').innerHTML = ''; }
      return;
    }
    $('#irisCount').textContent = list.length;
    var today = todayISO();
    var t0 = new Date(today + 'T00:00:00').getTime();
    $('#irisList').innerHTML = list.map(function (x) {
      var d0 = new Date(String(x.iris_date) + 'T00:00:00').getTime();
      var late = isNaN(d0) ? 0 : Math.round((t0 - d0) / 86400000);
      var st = x.status === 'hired' ? 'working' : (x.status === 'edu_plan' ? 'edu_plan' : (x.status === 'edu_ing' ? 'edu_ing' : 'plan'));
      return '<button type="button" class="iriitem" data-iri-detail="' + esc(x.id) + '">'
        + '<b>' + esc(x.name) + '</b>'
        + '<span class="tag st ' + st + '">' + esc(STATE_LABEL[st]) + '</span>'
        + (x.outsource_company ? '<span class="tag vendor">' + esc(x.outsource_company) + '</span>' : '')
        + '<span class="irl">홍채 ' + esc(x.iris_date) + (late > 0 ? ' · <b>' + late + '일 지남</b>' : ' · 오늘') + '</span>'
        + '<span class="go">상세 ›</span>'
        + '</button>';
    }).join('');
    $('#irisList').classList.toggle('hide', !IRIS_OPEN);
    $('#irisArrow').textContent = IRIS_OPEN ? '▴' : '▾';
  }

  function render() {
    var rows = filtered();
    var list = $('#list');
    var tab = tabRows();

    // 탭 인원 수 (v12: 진행중 · 취합완료 · 교육 · 보류 · 확정 · 퇴사 · 전체)
    var cnt = { active: 0, archived: 0, edu: 0, hold: 0, hired: 0, resigned: 0 };
    S.rows.forEach(function (r) {
      var k = tabOf(r);
      cnt[k] = (cnt[k] || 0) + 1;
    });
    $('#cntActive').textContent = cnt.active;
    $('#cntArchived').textContent = cnt.archived;
    if ($('#cntEdu')) { $('#cntEdu').textContent = cnt.edu; }
    $('#cntHold').textContent = cnt.hold;
    $('#cntHired').textContent = cnt.hired;
    $('#cntResigned').textContent = cnt.resigned;
    $('#cntAll').textContent = S.rows.length;
    $('#statAll').textContent = tab.length;
    $('#statMiss').textContent = tab.filter(function (r) { return missingOf(r).length > 0; }).length;
    var t = new Date(); t.setHours(0, 0, 0, 0);
    $('#statToday').textContent = tab.filter(function (r) { return new Date(r.created_at) >= t; }).length;

    $('#empty').textContent = S.tab === 'archived' ? '취합완료된 인원이 없습니다.'
      : (S.tab === 'edu' ? '교육예정 · 교육 중 · 교육 취소 인원이 없습니다.'
        : (S.tab === 'hold' ? '입사보류 인원이 없습니다.'
          : (S.tab === 'hired' ? '확정(근무중) 인원이 없습니다.'
            : (S.tab === 'resigned' ? '퇴사자가 없습니다.'
              : (S.tab === 'all' ? '등록된 인원이 없습니다.' : '입사예정인 인원이 없습니다.')))));
    // 퇴사 탭에서만 표의 특이사항 열을 보여 준다 (v10)
    var tbl = $('.tbl');
    if (tbl) { tbl.classList.toggle('show-notes', S.tab === 'resigned'); }
    renderFilters();
    renderIris();
    renderSortMarks();
    var dfb = $('#dfilter');
    if (dfb) {
      var act = !!(S.dateField && S.dateVal);
      dfb.classList.toggle('on', act);
      var dl = dfb.querySelector('.dl');
      if (dl) { dl.textContent = act ? (SORT_LABEL[S.dateField] + ' ' + S.dateVal + ' · ' + rows.length + '명') : '날짜 검색'; }
    }

    if (!rows.length) {
      list.innerHTML = '';
      $('#empty').classList.remove('hide');
      if ((S.tab === 'all' && picked(S.fStatus).length + picked(S.fGender).length + picked(S.fVendor).length)
        || (S.dateField && S.dateVal)) {
        $('#empty').textContent = '조건에 맞는 인원이 없습니다.';
      }
      $('#chkAll').checked = false;
      syncBulk();
      return;
    }
    $('#empty').classList.add('hide');

    list.innerHTML = rows.map(function (r) {
      var miss = missingOf(r);
      var tags = '';
      var st = stateOf(r);
      // 상태 배지 = 클릭하면 5가지(근무중·입사예정·입사보류·입사취소·퇴사) 드롭다운 (v10)
      tags += '<button type="button" class="tag st ' + st + ' stbtn" data-st-edit="' + r.id + '" title="상태 바꾸기">'
        + esc(STATE_LABEL[st]) + ' ▾</button>';
      if (miss.length) { tags += '<span class="tag miss" title="미제출: ' + esc(miss.join(', ')) + '">미비 ' + miss.length + '</span>'; }
      var ehN = editHistoryOf(r).length;
      if (ehN) {
        tags += '<span class="tag" data-edited="1" style="background:#EEF2FF;color:#4338CA" title="본인이 문자 인증으로 수정한 이력 '
          + ehN + '건">✏️ 수정됨</span>';
      }
      var vn = vendorOf(r);
      var out = '<button type="button" class="tag vendor vbtn' + (vn === '외주' ? ' out' : '') + (vn ? '' : ' none')
        + '" data-vendor-edit="' + r.id + '" title="업체 바로 바꾸기">' + esc(vn || '업체') + ' ▾</button>';
      // 제출 일시 (v27) — 원래 제출 시각 created_at 을 한국 시간으로 보여 준다
      var submitted = dstr(r.created_at);
      return '<tr data-id="' + r.id + '"' + (S.sel[r.id] ? ' class="sel"' : '') + '>'
        + '<td class="c-chk"><input type="checkbox" data-check="' + r.id + '" ' + (S.sel[r.id] ? 'checked' : '') + '></td>'
        + '<td class="c-name">' + out + '<b>' + esc(r.name) + '</b>' + tags
        + (submitted ? '<div class="sat" title="제출 일시 (한국 시간 KST): ' + esc(submitted) + '"><span class="sl">제출</span><time datetime="' + esc(r.created_at) + '">' + esc(submitted) + '</time></div>' : '')
        + '</td>'
        + '<td>' + esc(birthText(r)) + '</td>'
        + '<td>' + esc(fmtPhone(r.phone)) + '</td>'
        + '<td class="c-date"><button type="button" class="dbtn' + (r.hire_date ? '' : ' none')
        + '" data-hire-edit="' + r.id + '" title="세보교육일자 바로 고치기">' + esc(r.hire_date || '—') + '</button></td>'
        + '<td class="c-date"><button type="button" class="dbtn iris' + (r.iris_date ? '' : ' none')
        + '" data-iris-edit="' + r.id + '" title="홍채등록일자 바로 고치기">' + esc(r.iris_date || '—') + '</button></td>'
        + '<td class="c-date"><button type="button" class="dbtn resign' + (r.resign_date ? '' : ' none')
        + '" data-resign-edit="' + r.id + '" title="퇴사일자 바로 고치기">' + esc(r.resign_date || '—') + '</button></td>'
        + '<td class="num c-wage"><button type="button" class="wbtn' + (r.daily_wage ? '' : ' none')
        + '" data-wage-edit="' + r.id + '" title="단가 바로 고치기">' + esc(wageNum(r.daily_wage) || '—') + '</button></td>'
        + '<td class="c-gender">' + esc(genderOf(r)) + '</td>'
        + '<td class="c-note">' + (notesOf(r).length
          ? '<span class="nsum" title="' + esc(notesText(r)) + '">' + esc(notesText(r).split('\n')[0]) + '</span>'
          : '<span style="color:#98A2B3">—</span>') + '</td>'
        + '<td class="c-act">'
        + '<button type="button" data-detail="' + r.id + '">상세</button>'
        + '<button type="button" class="del" data-del="' + r.id + '">삭제</button>'
        + '</td>'
        + '</tr>';
    }).join('');

    $('#chkAll').checked = rows.length > 0 && rows.every(function (r) { return S.sel[r.id]; });
    syncBulk();
  }

  function rowById(id) {
    for (var i = 0; i < S.rows.length; i++) { if (S.rows[i].id === id) { return S.rows[i]; } }
    return null;
  }

  function targets() {
    var rows = filtered();
    var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    if (!ids.length) { return rows; }
    return rows.filter(function (r) { return S.sel[r.id]; });
  }

  /* ---------------- 선택한 인원 처리 (드롭다운, v9) ---------------- */
  function selRows() {
    return S.rows.filter(function (r) { return !!S.sel[r.id]; });
  }
  function syncBulk() {
    var sel = $('#bulkSel');
    if (!sel) { return; }
    var n = selRows().length;
    sel.disabled = n === 0;
    sel.classList.toggle('armed', n > 0);
    if (sel.options[0]) {
      sel.options[0].textContent = n ? '선택한 인원 처리 ▾ (' + n + '명)' : '선택한 인원 처리 ▾';
    }
    var nt = $('#listNotice');
    if (nt) {
      nt.innerHTML = n
        ? '선택한 <b>' + n + '명</b>에게 할 일을 오른쪽 드롭다운에서 고르세요.'
        : '인원을 체크하면 오른쪽 <b>[선택한 인원 처리]</b>가 열립니다. (엑셀·ZIP은 체크가 없으면 이 탭 전체)';
    }
  }

  async function bulkHold(rows) {
    if (!rows.length) { return; }
    var names = rows.map(function (r) { return r.name; }).join(', ');
    if (!confirm('선택한 인원을 입사보류로 옮길까요?\n\n대상(' + rows.length + '명): ' + names
      + '\n\n· [보류] 탭으로 이동합니다. 서류는 그대로 보관됩니다.')) { return; }
    try {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.status !== 'hold') {
          await call('set_status', { id: r.id, status: 'hold' });
          r.status = 'hold';
        }
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: r.id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      S.sel = {};
      await refresh(true);
      toast(rows.length + '명을 입사보류로 옮겼습니다. [보류] 탭에서 볼 수 있습니다.', 3200);
    } catch (e) {
      toast(e.message || '입사보류로 옮기지 못했습니다.', 3200);
    }
  }

  async function bulkPlan(rows) {
    if (!rows.length) { return; }
    var names = rows.map(function (r) { return r.name; }).join(', ');
    if (!confirm('선택한 인원을 입사예정(진행중)으로 되돌릴까요?\n\n대상(' + rows.length + '명): ' + names
      + '\n\n· 입사보류를 풀고 [진행중] 탭으로 옮깁니다.')) { return; }
    try {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.status !== 'submitted') {
          await call('set_status', { id: r.id, status: 'submitted' });
          r.status = 'submitted';
        }
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: r.id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      var archIds = rows.filter(isArchived).map(function (r) { return r.id; });
      if (archIds.length) {
        await call('unarchive', { ids: archIds });
        archIds.forEach(function (id) { var x = rowById(id); if (x) { x.archived_at = null; } });
      }
      S.sel = {};
      await refresh(true);
      toast(rows.length + '명을 입사예정(진행중)으로 되돌렸습니다.', 3200);
    } catch (e) {
      toast(e.message || '입사예정으로 되돌리지 못했습니다.', 3200);
    }
  }

  function runBulk(act) {
    var rows = selRows();
    if (!rows.length) { toast('처리할 인원을 먼저 체크해 주세요.', 2600); syncBulk(); return; }
    if (act === 'hired') { bulkHired(rows); return; }
    if (act === 'archive') { setArchived(rows, true); return; }
    if (act === 'edu_plan') { bulkEdu(rows, 'edu_plan'); return; }
    if (act === 'edu_ing') { bulkEdu(rows, 'edu_ing'); return; }
    if (act === 'edu_cancel') { bulkEdu(rows, 'edu_cancel'); return; }
    if (act === 'hold') { bulkHold(rows); return; }
    if (act === 'plan') { bulkPlan(rows); return; }
    if (act === 'resigned') { bulkResign(rows); return; }
    if (act === 'delete') { deleteRows(rows); return; }
  }

  /* 🎓 교육 상태 일괄 — 취합완료(교육예정) · 교육 중 · 교육 취소 (v23)
     교육 취소는 입사취소와 달리 서류를 지우지 않고 상태로만 남긴다. */
  async function bulkEdu(rows, target) {
    if (!rows.length) { return; }
    var names = rows.map(function (r) { return r.name; }).join(', ');
    var ask = target === 'edu_cancel'
      ? '선택한 인원을 교육 취소로 바꿀까요?\n\n대상(' + rows.length + '명): ' + names
        + '\n\n· 서류는 지우지 않고 그대로 보관합니다.\n· [교육] 탭에 그대로 남고, 메인 앱 교육 인원에서는 빠집니다.'
      : '선택한 인원을 ' + STATE_LABEL[target] + ' 상태로 바꿀까요?\n\n대상(' + rows.length + '명): ' + names
        + '\n\n· [교육] 탭으로 이동합니다. (서류는 그대로 보관)';
    if (!confirm(ask)) { return; }
    var dbStatus = DB_STATUS[target] || 'submitted';
    try {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.status !== dbStatus) {
          await call('set_status', { id: r.id, status: dbStatus });
          r.status = dbStatus;
        }
        r.resigned_at = '';
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: r.id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      S.sel = {};
      await refresh(true);
      toast(rows.length + '명을 ' + STATE_LABEL[target] + '(으)로 바꿨습니다. [교육] 탭에서 볼 수 있습니다.', 3200);
    } catch (e) {
      toast(e.message || '상태를 바꾸지 못했습니다.', 3200);
    }
  }

  /* ✅ 확정(근무중) — 고른 인원을 한 번에 근무중으로 (v10) */
  async function bulkHired(rows) {
    var names = rows.map(function (r) { return r.name; }).join(', ');
    if (!confirm('선택한 인원을 확정(근무중)으로 바꿈까요?\n\n대상(' + rows.length + '명): ' + names
      + '\n\n· [확정] 탭으로 이동합니다.')) { return; }
    try {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        await call('set_status', { id: r.id, status: 'hired' });
        r.status = 'hired';
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: r.id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      S.sel = {};
      await refresh(true);
      toast(rows.length + '명을 확정(근무중)으로 바꿈었습니다.', 3200);
    } catch (e) {
      toast(e.message || '확정으로 바꾸지 못했습니다.', 3200);
    }
  }

  /* 🚪 퇴사 처리 — 퇴사일이 비어 있으면 오늘(KST) (v10) */
  async function bulkResign(rows) {
    var names = rows.map(function (r) { return r.name; }).join(', ');
    if (!confirm('선택한 인원을 퇴사 처리할까요?\n\n대상(' + rows.length + '명): ' + names
      + '\n\n· 퇴사일이 비어 있으면 오늘로 저장하고 [퇴사] 탭으로 이동합니다.')) { return; }
    try {
      for (var i = 0; i < rows.length; i++) {
        var d = await call('set_status', { id: rows[i].id, status: 'resigned' });
        var p = (d && d.patch) || {};
        rows[i].status = 'resigned';
        if ('resign_date' in p) { rows[i].resign_date = p.resign_date || ''; }
        if ('resigned_at' in p) { rows[i].resigned_at = p.resigned_at || ''; }
      }
      S.sel = {};
      await refresh(true);
      toast(rows.length + '명을 퇴사 처리했습니다.', 3200);
    } catch (e) {
      toast(e.message || '퇴사 처리하지 못했습니다.', 3200);
    }
  }

  /* ---------------- 목록에서 바로 고치기 (v9) — 업체 · 입사일자 ---------------- */
  function vendorListFor(cur) {
    var list = S.vendors.slice();
    if (cur && list.indexOf(cur) < 0) { list.push(cur); }
    if (list.indexOf('외주') < 0) { list.push('외주'); }
    return list;
  }
  function openVendorEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-vendor-edit="' + id + '"]');
    if (!cell || cell.tagName === 'SELECT') { return; }
    var cur = vendorOf(r);
    var list = vendorListFor(cur);
    var h = '<select class="vsel" data-vendor-sel="' + id + '" title="업체 선택">'
      + '<option value="">미지정</option>'
      + list.map(function (v) {
        return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('')
      + '</select>';
    cell.outerHTML = h;
    var sel = $('[data-vendor-sel="' + id + '"]');
    if (sel) { sel.value = cur; sel.focus(); }
  }
  async function saveVendor(id, val) {
    var r = rowById(id);
    if (!r) { return; }
    var v = String(val || '').trim().slice(0, 60);
    if (v === vendorOf(r)) { render(); return; }
    try {
      await call('update_meta', { id: id, meta: { outsource_company: v } });
      r.outsource_company = v;
      r.is_outsource = !!v;
      if (v && S.vendors.indexOf(v) < 0) { S.vendors.push(v); }
      render();
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(v ? r.name + ' 님 업체를 ' + v + '(으)로 저장했습니다.' : r.name + ' 님 업체를 미지정으로 저장했습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '업체를 저장하지 못했습니다.', 3200);
    }
  }
  function openHireEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-hire-edit="' + id + '"]');
    if (!cell || cell.tagName === 'INPUT') { return; }
    cell.outerHTML = '<span class="dinline"><input type="date" class="dsel" data-hire-sel="' + id
      + '" value="' + esc(r.hire_date || '') + '" title="입사일자 선택">'
      + '<button type="button" class="dclear" data-hire-clear="' + id + '" title="입사일자 지우기">✕</button></span>';
    var inp = $('[data-hire-sel="' + id + '"]');
    if (inp) {
      inp.focus();
      try { inp.showPicker(); } catch (e) { /* 일부 브라우저는 showPicker 를 막아 둔다 */ }
    }
  }
  async function saveHire(id, val) {
    var r = rowById(id);
    if (!r) { return; }
    var v = String(val || '').trim();
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast('날짜를 다시 골라 주세요.'); return; }
    if (v === String(r.hire_date || '')) { render(); return; }
    try {
      await call('update_meta', { id: id, meta: { hire_date: v } });
      r.hire_date = v;
      render();
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(v ? r.name + ' 님 세보교육일자를 ' + v + '로 저장했습니다.' : r.name + ' 님 세보교육일자를 지웠습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '세보교육일자를 저장하지 못했습니다.', 3200);
    }
  }

  /* 목록에서 홍채등록일자 바로 고치기 (v10) */
  function openIrisEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-iris-edit="' + id + '"]');
    if (!cell || cell.tagName === 'INPUT') { return; }
    cell.outerHTML = '<span class="dinline"><input type="date" class="dsel" data-iris-sel="' + id
      + '" value="' + esc(r.iris_date || '') + '" title="홍채등록일자 선택">'
      + '<button type="button" class="dclear" data-iris-clear="' + id + '" title="홍채등록일자 지우기">✕</button></span>';
    var inp = $('[data-iris-sel="' + id + '"]');
    if (inp) {
      inp.focus();
      try { inp.showPicker(); } catch (e) { /* 일부 브라우저는 showPicker 를 막아 둔다 */ }
    }
  }
  async function saveIris(id, val) {
    var r = rowById(id);
    if (!r) { return; }
    var v = String(val || '').trim();
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast('날짜를 다시 골라 주세요.'); return; }
    if (v === String(r.iris_date || '')) { render(); return; }
    try {
      await call('update_meta', { id: id, meta: { iris_date: v } });
      r.iris_date = v;
      await refresh(true);
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(v ? r.name + ' 님 홍채등록일자를 ' + v + '로 저장했습니다.' : r.name + ' 님 홍채등록일자를 지웠습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '홍채등록일자를 저장하지 못했습니다.', 3200);
    }
  }

  /* 목록에서 퇴사일자 바로 고치기 (v24) */
  function openResignEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-resign-edit="' + id + '"]');
    if (!cell || cell.tagName === 'INPUT') { return; }
    cell.outerHTML = '<span class="dinline"><input type="date" class="dsel" data-resign-sel="' + id
      + '" value="' + esc(r.resign_date || '') + '" title="퇴사일자 선택">'
      + '<button type="button" class="dclear" data-resign-clear="' + id + '" title="퇴사일자 지우기">✕</button></span>';
    var inp = $('[data-resign-sel="' + id + '"]');
    if (inp) {
      inp.focus();
      try { inp.showPicker(); } catch (e) { /* 일부 브라우저는 showPicker 를 막아 둔다 */ }
    }
  }
  async function saveResign(id, val) {
    var r = rowById(id);
    if (!r) { return; }
    var v = String(val || '').trim();
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast('날짜를 다시 골라 주세요.'); return; }
    if (v === String(r.resign_date || '')) { render(); return; }
    var meta = { resign_date: v };
    // 날짜만 넣고 끝내면 '근무중'인 사람이 퇴사일만 가진 채 남는다 — 같이 퇴사로 넘긴다
    var toResigned = !!v && r.status !== 'resigned';
    if (toResigned) { meta.status = 'resigned'; }
    try {
      await call('update_meta', { id: id, meta: meta });
      r.resign_date = v;
      if (toResigned) {
        r.status = 'resigned';
        // 퇴사 처리 기록(resigned_at)은 set_status 가 남긴다 — 이미 적은 퇴사일자는 그대로 둔다
        try {
          var st = await call('set_status', { id: id, status: 'resigned' });
          var p = (st && st.patch) || {};
          if ('resign_date' in p) { r.resign_date = p.resign_date || ''; }
          if ('resigned_at' in p) { r.resigned_at = p.resigned_at || ''; }
        } catch (e2) { /* 상태는 update_meta 로 이미 넘겼다 — 날짜 저장은 살린다 */ }
      }
      await refresh(true);
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(v ? r.name + ' 님 퇴사일자를 ' + r.resign_date + '로 저장했습니다.' : r.name + ' 님 퇴사일자를 지웠습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '퇴사일자를 저장하지 못했습니다.', 3200);
    }
  }

  /* ---------------------------------------------------------
     목록에서 상태 배지 클릭 → 입사예정 / 취합완료(교육예정) / 교육 중 / 교육 취소 /
     근무중 / 입사보류 / 퇴사 / 입사취소(삭제) (v10 · 교육 v23)
     --------------------------------------------------------- */
  var ST_STATES = ['working', 'plan', 'edu_plan', 'edu_ing', 'edu_cancel', 'hold', 'cancel', 'resigned'];
  var ST_TEXT = {
    working: '근무중', plan: '입사예정', edu_plan: '취합완료(교육예정)', edu_ing: '교육 중',
    edu_cancel: '교육 취소', hold: '입사보류', cancel: '입사취소(삭제)', resigned: '퇴사'
  };
  var ST_DB = {
    working: 'hired', plan: 'submitted', edu_plan: 'edu_plan', edu_ing: 'edu_ing',
    edu_cancel: 'edu_cancel', hold: 'hold', resigned: 'resigned'
  };

  function openStateEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-st-edit="' + id + '"]');
    if (!cell || cell.tagName === 'SELECT') { return; }
    var cur = stateOf(r);
    var h = '<select class="stsel2 st-' + cur + '" data-st-sel="' + id + '" title="상태 바꾸기">'
      + ST_STATES.map(function (k) {
        return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + ST_TEXT[k] + '</option>';
      }).join('')
      + '</select>';
    cell.outerHTML = h;
    var sel = $('[data-st-sel="' + id + '"]');
    if (sel) { sel.value = cur; sel.focus(); }
  }

  async function applyState(id, target) {
    var r = rowById(id);
    if (!r) { return; }
    var cur = stateOf(r);
    if (!target || target === cur) { render(); return; }

    if (target === 'cancel') {
      if (!confirm('정말 입사취소(삭제)하시겠습니까?')) { render(); return; }
      await deleteRows([r], '정말 입사취소(삭제)하시겠습니까?');
      return;
    }

    try {
      if (target === 'resigned') {
        var d = await call('set_status', { id: id, status: 'resigned' });
        r.status = 'resigned';
        var p = (d && d.patch) || {};
        if ('resign_date' in p) { r.resign_date = p.resign_date || ''; }
        if ('resigned_at' in p) { r.resigned_at = p.resigned_at || ''; }
      } else {
        var st = ST_DB[target] || 'submitted';
        await call('set_status', { id: id, status: st });
        r.status = st;
        r.resigned_at = '';
        // 퇴사일자가 남아 있으면 계속 퇴사로 보이므로 같이 지운다
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      await refresh(true);
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(r.name + ' 님 상태를 ' + ST_TEXT[target] + '(으)로 바꿨습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '상태를 바꾸지 못했습니다.', 3200);
    }
  }

  /* 목록에서 단가 클릭 → 인라인 수정 + 확인창 → update_meta (서버가 이력 기록) (v10) */
  function openWageEditor(id) {
    var r = rowById(id);
    if (!r) { return; }
    var cell = $('[data-wage-edit="' + id + '"]');
    if (!cell || cell.tagName === 'INPUT') { return; }
    cell.outerHTML = '<span class="winline">'
      + '<input type="text" inputmode="numeric" class="wsel" data-wage-sel="' + id + '" value="' + esc(wageRaw(r.daily_wage))
      + '" title="단가 수정 (엔터로 저장)">'
      + '<button type="button" class="wok" data-wage-save="' + id + '" title="저장">✓</button>'
      + '<button type="button" class="wxx" data-wage-cancel="' + id + '" title="취소">✕</button></span>';
    var inp = $('[data-wage-sel="' + id + '"]');
    if (inp) { inp.focus(); inp.select(); }
  }
  async function saveWage(id, val) {
    var r = rowById(id);
    if (!r) { return; }
    var v = String(val == null ? '' : val).replace(/[,\s원]/g, '').trim();
    if (v && !/^\d+$/.test(v)) { toast('단가는 숫자로 적어 주세요. (예: 200000)', 3200); render(); return; }
    var prev = String(r.daily_wage == null ? '' : r.daily_wage).replace(/[,\s원]/g, '').trim();
    if (v === prev) { render(); return; }
    var ask = '정말로 수정하시겠습니까?\n이전 단가: ' + wonText(prev) + ' → 변경 후 단가: ' + wonText(v);
    if (!confirm(ask)) { render(); return; }
    try {
      var d = await call('update_meta', { id: id, meta: { daily_wage: v } });
      r.daily_wage = v;
      if (d && Array.isArray(d.wage_history)) { r.wage_history = d.wage_history; }
      render();
      if ($('#detailModal').classList.contains('open') && S.detailId === id) { openDetail(id); }
      toast(r.name + ' 님 단가를 ' + wonText(v) + '로 바꿨습니다.', 3000);
    } catch (e) {
      render();
      toast(e.message || '단가를 저장하지 못했습니다.', 3200);
    }
  }

  /* 상세 — 파일 이름 · 검진일/종류 수정 */
  var EDIT = { key: '' };
  var UP = { id: null, items: [] };   // 상세 시트에서 올릴 서류(대기 목록)

  function examText(row, map) {
    var arr = map.health || [];
    if (!arr.length) { return (row.health_exam_date || '') + (row.health_exam_type ? ' ' + row.health_exam_type : ''); }
    var txt = arr.map(function (f) {
      var d = f.exam_date || '';
      var t = f.exam_type || '';
      return d || t ? (d + ' ' + t).trim() : '';
    }).filter(Boolean).join(' / ');
    var d2 = arr.some(function (f) { return !!f.d2; });
    return txt + (d2 ? ' (D2)' : '');
  }

  function editForm(r, idx, f) {
    var isH = f.type === 'health';
    var types = ['', '일반', '배치전', '특수'];
    var h = '<div class="feditform" data-fidx="' + idx + '">'
      + '<label>파일 이름</label>'
      + '<input type="text" data-fname value="' + esc(f.name || '') + '">';
    if (isH) {
      h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px">'
        + '<div><label>검진일자</label><input type="date" data-fdate value="' + esc(f.exam_date || '') + '"></div>'
        + '<div><label>검진 종류</label><select data-ftype>' + types.map(function (t) {
          return '<option value="' + t + '"' + ((f.exam_type || '') === t ? ' selected' : '') + '>' + (t || '선택') + '</option>';
        }).join('') + '</select></div>'
        + '</div>';
    }
    h += '<div style="display:flex;gap:6px;margin-top:8px">'
      + '<button type="button" class="btn sm" data-fsave style="width:auto;padding:0 14px;height:38px">저장</button>'
      + '<button type="button" class="btn sm gray" data-fcancel style="width:auto;padding:0 14px;height:38px">취소</button>'
      + '</div></div>';
    return h;
  }

  async function saveFileEdit(id, idx) {
    var r = rowById(id);
    if (!r) { return; }
    var form = $('.feditform[data-fidx="' + idx + '"]');
    if (!form) { return; }
    var all = (Array.isArray(r.files_json) ? r.files_json : []).slice();
    var f = all[idx];
    if (!f) { return; }
    var nameEl = form.querySelector('[data-fname]');
    var nm = nameEl ? String(nameEl.value || '').replace(/\s+/g, ' ').trim() : '';
    if (!nm) { toast('파일 이름을 적어 주세요.'); return; }
    var next = {
      type: f.type, path: f.path, name: nm, size: f.size, mime: f.mime
    };
    if (f.type === 'health') {
      next.d2 = !!f.d2;
      var dEl = form.querySelector('[data-fdate]');
      var tEl = form.querySelector('[data-ftype]');
      next.exam_date = dEl ? dEl.value : (f.exam_date || '');
      next.exam_type = tEl ? tEl.value : (f.exam_type || '');
      if (!next.exam_date || !next.exam_type) { toast('검진일자와 종류를 모두 골라 주세요.'); return; }
    }
    all[idx] = next;
    try {
      await call('update_files', { id: id, files: all });
      r.files_json = all;
      var h0 = all.filter(function (x) { return x.type === 'health'; })[0];
      r.health_exam_date = (h0 && h0.exam_date) || '';
      r.health_exam_type = (h0 && h0.exam_type) || '';
      EDIT.key = '';
      render();
      openDetail(id);
      toast('파일 정보를 수정했습니다.');
    } catch (e) {
      toast(e.message || '수정하지 못했습니다.', 3200);
    }
  }

  /* ---------------- 상세 ---------------- */
  async function openDetail(id) {
    var r = rowById(id);
    if (!r) { return; }
    var map = filesOf(r);
    var allFiles = Array.isArray(r.files_json) ? r.files_json : [];
    var kv = [
      ['성명', r.name],
      ['업체구분', vendorOf(r)],
      ['주민등록번호', r.rrn],
      ['주소', r.address],
      ['휴대폰', fmtPhone(r.phone) + (r.phone_os ? ' (' + r.phone_os + ')' : '')],
      ['본인 명의', r.phone_self_owned],
      ['비상연락망', fmtPhone(r.emergency_phone)],
      ['관계', r.emergency_relation],
      ['숙소', r.housing],
      ['은행 / 계좌', ((r.bank || '') + ' ' + fmtAccount(r.account_number, r.bank)).trim()],
      ['입금자명(예금주)', r.account_holder],
      ['직종', jobText(r)],
      ['단가', wageText(r.daily_wage)],
      ['총 경력', r.total_career],
      ['반도체 경력', r.semi_career],
      ['이메일', r.email],
      ['혈액형', bloodLabel(r.blood_type)],
      ['조끼 / 안전화', (r.vest_size || '') + ' / ' + (r.shoe_size || '')],
      ['보안경', r.glasses_type],
      ['보유 자격', (Array.isArray(r.certs) ? r.certs.join(', ') : '')],
      ['소개자', r.referrer],
      ['세보교육일자', r.hire_date],
      ['홍채등록일자', r.iris_date],
      ['퇴사일자', r.resign_date],
      ['근로자번호', r.worker_no],
      ['성별', genderOf(r)],
      ['건강검진', examText(r, map)],
      ['제출 일시', r.created_at ? dstr(r.created_at) + ' (KST)' : ''],
      ['취합완료', r.archived_at ? dstr(r.archived_at) : ''],
      ['상태', statusText(r)],
      ['동의', '개인정보 ' + dstr(r.agreed_privacy_at) + ' · 고유식별 ' + dstr(r.agreed_unique_id_at) + ' · 민감정보 ' + dstr(r.agreed_sensitive_at)]
    ];
    var h = '<dl class="kv">';
    kv.forEach(function (p) {
      if (p[0] === '숙소' && !p[1]) { return; }
      h += '<dt>' + esc(p[0]) + '</dt><dd>' + (p[1] ? esc(p[1]) : '<span style="color:#98A2B3">—</span>') + '</dd>';
    });
    h += '</dl>';

    /* 상태 — 한 번 누르면 바로 바뀐다. ⏸️ 입사보류를 다시 누르면 해제(v8) */
    var curSt = stateOf(r);
    h += '<div class="stsel">'
      + '<div class="sh"><b>상태</b><span>' + esc(STATE_LABEL[curSt] || '')
      + (curSt === 'hold' ? ' · ⏸️ 입사보류를 한 번 더 누르면 해제됩니다' : '') + '</span></div>'
      + '<div class="stbtns">'
      + STATE_ORDER.map(function (k) {
        var lbl = k === 'working' ? '입사확정(근무중)' : (k === 'hold' ? '⏸️ 입사보류' : STATE_LABEL[k]);
        return '<button type="button" data-setstate="' + k + '"' + (curSt === k ? ' class="on"' : '') + '>' + esc(lbl) + '</button>';
      }).join('')
      + '<button type="button" class="stcancel" data-stcancel="1">🗑️ 입사취소</button>'
      + '</div></div>';

    var genOpt = ['', '여', '남'].map(function (g) {
      var cur = genderOf(r);
      return '<option value="' + g + '"' + (cur === g ? ' selected' : '') + '>' + (g || '선택') + '</option>';
    }).join('');
    var vOf = vendorOf(r);
    var vendorList = S.vendors.slice();
    if (vOf && vendorList.indexOf(vOf) < 0) { vendorList.push(vOf); }
    var venOpt = '<option value="">없음</option>' + vendorList.map(function (v) {
      return '<option value="' + esc(v) + '"' + (vOf === v ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
    h += '<div class="metaform">'
      + '<div class="field"><label>업체구분</label><select data-meta="outsource_company">' + venOpt + '</select></div>'
      + '<div class="field"><label>성별</label><select data-meta="gender">' + genOpt + '</select></div>'
      + '<div class="field"><label>세보교육일자</label><input type="date" data-meta="hire_date" value="' + esc(r.hire_date || '') + '"></div>'
      + '<div class="field"><label>홍채등록일자</label><input type="date" data-meta="iris_date" value="' + esc(r.iris_date || '') + '"></div>'
      + '<div class="field"><label>퇴사일자</label><input type="date" data-meta="resign_date" value="' + esc(r.resign_date || '') + '"></div>'
      + '<div class="field"><label>단가</label><input type="text" data-meta="daily_wage" value="' + esc(r.daily_wage || '') + '" placeholder="예) 180000 / 미기재" inputmode="numeric"></div>'
      + '<div class="field"><label>직종</label>'
      + '<select data-meta="job_role" data-jobsel>' + jobOptions(jobText(r)) + '</select>'
      + '<input type="text" data-jobcustom value="' + esc(jobSplit(jobText(r)).custom) + '" placeholder="직종 직접 입력" maxlength="20"'
      + (jobSplit(jobText(r)).sel === '__custom' ? '' : ' style="display:none"') + '></div>'
      + '<div class="field"><label>근로자번호 <span style="color:#98A2B3;font-weight:700">P5</span></label>'
      + '<input type="text" data-meta="worker_no" value="' + esc(r.worker_no || '') + '" placeholder="예) 25165593" inputmode="numeric"></div>'
      + '<div class="field"><label>비상연락망</label><input type="tel" data-meta="emergency_phone" value="' + esc(fmtPhone(r.emergency_phone)) + '" placeholder="예) 010-1234-5678" inputmode="numeric" maxlength="13"></div>'
      + '<div class="field"><label>관계</label><input type="text" data-meta="emergency_relation" value="' + esc(r.emergency_relation || '') + '" placeholder="예) 부, 모, 배우자" maxlength="20"></div>'
      + (isWelderRow(r)
        ? '<div class="field"><label>상생포탈 ID <span style="color:#2F6BFF;font-weight:700">용접사</span></label>'
          + '<div style="display:flex;gap:6px"><input type="text" data-meta="portal_id" value="' + esc(r.portal_id || '') + '" placeholder="아이디" maxlength="60" style="flex:1;min-width:0">'
          + '<button type="button" class="btn sm gray" data-copyportal="portal_id" style="width:auto;padding:0 10px;height:38px">복사</button></div></div>'
          + '<div class="field"><label>상생포탈 PW <span style="color:#2F6BFF;font-weight:700">용접사</span></label>'
          + '<div style="display:flex;gap:6px"><input type="password" data-meta="portal_pw" value="' + esc(r.portal_pw || '') + '" placeholder="비밀번호" maxlength="60" autocomplete="new-password" style="flex:1;min-width:0">'
          + '<button type="button" class="btn sm gray" data-showpw="1" style="width:auto;padding:0 10px;height:38px">보기</button>'
          + '<button type="button" class="btn sm gray" data-copyportal="portal_pw" style="width:auto;padding:0 10px;height:38px">복사</button></div></div>'
        : '')
      + '</div>'
      + '<div class="p5qbox"><div class="qh"><b>🧰 P5 자격</b><span>P5 PH1 명단 2번째 시트(자격자 명단)에 들어갑니다</span></div>'
      + '<div class="qchips">' + P5_QUALS.map(function (q) {
        var on = qualOf(r).indexOf(q.key) >= 0;
        return '<button type="button" class="qchip' + (on ? ' on' : '') + '" data-qual="' + q.key + '">'
          + esc(q.icon + ' ' + q.label) + '</button>';
      }).join('') + '</div></div>'
      + '<button type="button" class="btn sm gray" data-metasave style="width:auto;padding:0 16px;height:38px;margin:2px 0 12px">기본 정보 저장</button>';

    /* 특이사항 — 적은 관리자 이름이 자동으로 붙는다 */
    var notes = notesOf(r);
    h += '<div class="notebox">'
      + '<div class="nh"><b>📝 특이사항</b><span>적은 관리자 이름이 자동으로 붙어 저장됩니다</span></div>'
      + (notes.length
        ? '<div class="nlist">' + notes.map(function (n, i) {
          var own = String((n && n.by) || '') === String(S.auth ? S.auth.name : '');
          return '<div class="nitem"><span class="nby">' + esc((n && n.by) || '') + '</span>'
            + '<span class="ntx">' + esc((n && n.text) || '') + '</span>'
            + '<span class="ndt">' + esc(noteTime((n && n.at) || '')) + '</span>'
            + (own ? '<button type="button" class="ndel" data-ndel="' + i + '" title="내가 적은 메모 지우기">✕</button>' : '')
            + '</div>';
        }).join('') + '</div>'
        : '<div class="nempty">아직 적어 둔 특이사항이 없습니다.</div>')
      + '<div class="nadd"><input type="text" id="noteInput" maxlength="300" placeholder="예) 12/1 첫 출근, 안전교육 이수"><button type="button" data-noteadd="1">추가</button></div>'
      + '</div>';

    /* 💰 단가 변경 이력 — 서버가 update_meta 때마다 남긴다 (v10) */
    var wh = wageHistoryOf(r);
    h += '<div class="wagebox">'
      + '<div class="wh"><b>💰 단가 변경 이력</b><span>'
      + (wh.length ? wh.length + '건' : '아직 변경 없음') + '</span></div>'
      + (wh.length
        ? '<div class="wlist">' + wh.slice().reverse().map(function (w) {
          var at = wageAtText((w && w.at) || '');
          return '<div class="witem"><span class="wdt">' + esc(at) + '</span>'
            + '<span class="wtx">' + esc(wonText(w && w.prev, '(빈값)')) + ' → <b>' + esc(wonText(w && w.next, '(빈값)')) + '</b></span>'
            + '<span class="wby">' + esc((w && w.by) || '') + '</span></div>';
        }).join('') + '</div>'
        : '<div class="wempty">단가를 바꾸면 날짜·이전값·바꾼 사람이 여기에 남습니다.</div>')
      + '</div>';

    /* 📝 본인 수정 이력 — 신규자가 직접 고친 날짜와 바뀐 항목 (v19) */
    var eh = editHistoryOf(r);
    h += '<div class="wagebox" style="border-color:#DCD6FF;background:#FAF9FF">'
      + '<div class="wh"><b>📝 본인 수정 이력</b><span style="color:#5B4BC4">'
      + (eh.length ? eh.length + '건 · 최근 ' + esc(editTimeText((eh[eh.length - 1] || {}).at)) : '아직 없음') + '</span></div>'
      + (eh.length
        ? '<div class="wlist">' + eh.slice().reverse().map(function (e) {
          var ch = Array.isArray(e && e.changes) ? e.changes : [];
          return '<div class="witem" style="align-items:flex-start;flex-wrap:wrap">'
            + '<span class="wdt">' + esc(editTimeText((e && e.at) || '')) + '</span>'
            + '<span class="wtx">' + ch.map(function (c) {
              return '<span style="display:block;line-height:1.55">· ' + esc(c) + '</span>';
            }).join('') + '</span>'
            + '<span class="wby">' + esc((e && e.by) || '본인 수정') + '</span></div>';
        }).join('') + '</div>'
        : '<div class="wempty">신규자가 문자 인증 후 서류를 고치면 날짜와 바뀐 항목이 여기에 남습니다.</div>')
      + '</div>';

    h += '<div class="files">';
    DOC_TYPES.forEach(function (d) {
      if (d.welder && !isWelderRow(r)) { return; }
      var arr = map[d.key] || [];
      if (!arr.length) {
        h += '<a class="miss" href="javascript:void(0)"><span class="ic">' + d.icon + '</span><span style="flex:1">' + esc(d.label) + ' — 미제출</span></a>';
        return;
      }
      arr.forEach(function (f) {
        var idx = allFiles.indexOf(f);
        var when = '';
        if (d.key === 'health' && (f.exam_date || f.exam_type)) {
          when = '<span class="fwhen"> · ' + esc((f.exam_date || '') + ' ' + (f.exam_type || '')) + '</span>';
        }
        h += '<div class="fline">'
          + '<a href="#" data-dl="' + esc(f.path) + '" data-dlname="' + esc(f.name) + '" data-id="' + esc(r.id) + '">'
          + '<span class="ic">' + d.icon + '</span><span style="flex:1;min-width:0;word-break:break-all">' + esc(f.name) + when + '</span><span>⬇</span></a>'
          + '<button type="button" class="fview" data-fview="' + idx + '" title="보기">👁️</button>'
          + '<button type="button" data-fedit="' + idx + '" title="파일 이름 수정">✎</button>'
          + '</div>';
        if (EDIT.key === r.id + ':' + idx) { h += editForm(r, idx, f); }
      });
    });
    h += '</div>';

    /* 서류 추가 · 교체 (관리자 직접 업로드) */
    var otherDocs = DOC_TYPES.filter(function (d) { return d.key !== 'health'; });
    h += '<div class="upbox">'
      + '<div class="uh"><b>📤 서류 추가 · 교체</b><span>같은 종류는 새 파일로 바뀝니다</span></div>'
      + '<div class="upbtns">'
      + '<button type="button" class="btn sm gray" data-uphealth="1">+ 검진 PDF 추가</button>'
      + '<button type="button" class="btn sm gray" data-upother="1">+ 다른 서류 올리기</button>'
      + '</div>'
      + '<div class="upform hide" id="upOtherForm">'
      + '<select id="upType">' + otherDocs.map(function (d) {
        return '<option value="' + d.key + '">' + esc(d.icon + ' ' + d.label) + '</option>';
      }).join('') + '</select>'
      + '<button type="button" class="btn sm" data-uppick="1">파일 선택</button>'
      + '</div>'
      + '<div class="uplist" id="upList"></div>'
      + '<button type="button" class="btn" id="upGo" data-upgo="1" style="display:none">올리기</button>'
      + '<input type="file" id="upHealthIn" accept="application/pdf,.pdf" multiple hidden>'
      + '<input type="file" id="upOtherIn" hidden>'
      + '</div>';

    h += '<div class="toolbar" style="margin-top:14px">'
      + '<button class="btn sm gray" data-dlall="' + esc(r.id) + '" style="width:auto;padding:0 14px">📦 이 사람 서류 ZIP</button>'
      + '<button class="btn sm gray" data-status="' + esc(r.id) + '" style="width:auto;padding:0 14px">' + (r.status === 'hired' ? '입사확정 취소' : '입사확정') + '</button>'
      + '</div>';

    $('#detailTitle').textContent = r.name + ' 님 제출 정보';
    S.detailId = id;
    if (UP.id !== id) { UP = { id: id, items: [] }; }
    $('#detailBody').innerHTML = h;
    /* 직종 [직접입력] 을 고르면 입력칸이 열린다 */
    var jobSel = $('#detailBody [data-jobsel]');
    if (jobSel) {
      jobSel.addEventListener('change', function () { jobCustomToggle('#detailBody'); });
    }
    renderUpList();
    openModal('detailModal');
  }

  function jobCustomToggle(scope) {
    var sel = $(scope + ' [data-jobsel]');
    var inp = $(scope + ' [data-jobcustom]');
    if (!sel || !inp) { return; }
    var on = sel.value === '__custom';
    inp.style.display = on ? '' : 'none';
    if (on) { inp.focus(); }
  }

  /* 선택값 + 직접입력값 → 저장할 직종 한 줄 */
  function jobPick(scope) {
    var sel = $(scope + ' [data-jobsel]');
    var inp = $(scope + ' [data-jobcustom]');
    if (!sel) { return ''; }
    if (sel.value !== '__custom') { return sel.value; }
    return String((inp && inp.value) || '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20);
  }

  async function saveMeta(id) {
    var r = rowById(id);
    if (!r) { return; }
    var prevJob = String(r.job_role || '');
    var meta = {};
    $$('#detailBody [data-meta]').forEach(function (el) {
      var k = el.getAttribute('data-meta');
      if (k === 'job_role') { return; }
      meta[k] = (el.type === 'checkbox') ? el.checked : String(el.value || '').trim();
    });
    meta.job_role = jobPick('#detailBody');
    try {
      var d = await call('update_meta', { id: id, meta: meta });
      Object.keys(meta).forEach(function (k) { r[k] = meta[k]; });
      if (d && 'wage_history' in d) { r.wage_history = Array.isArray(d.wage_history) ? d.wage_history : wageHistoryOf(r); }
      if ('outsource_company' in meta) {
        var v = String(meta.outsource_company || '').trim();
        r.is_outsource = !!v;
        if (v && S.vendors.indexOf(v) < 0) { S.vendors.push(v); }
      }
      /* 직종이 바뀌면 경력 서류 이름도 '{이름} 경력증명서·재직증명서·자격득실확인서({직종}).pdf' 로 맞춘다 (v18 · 재직증명서 v20) */
      var jobChanged = ('job_role' in meta) && String(meta.job_role || '') !== prevJob;
      var renamed = jobChanged ? await syncCareerNames(r) : true;
      render();
      openDetail(id);
      toast(meta.resign_date
        ? '저장했습니다. 퇴사일자가 있어 상태가 퇴사로 표시됩니다.'
        : ('기본 정보를 저장했습니다.' + (renamed ? '' : ' (경력 서류 이름은 바꾸지 못했습니다 — 서류를 다시 올려 주세요.)')));
    } catch (e) {
      toast(e.message || '저장하지 못했습니다.', 3200);
    }
  }

  /* 그 사람 경력 서류 이름을 지금 직종에 맞춘다. 파일이 없으면 아무것도 안 한다. */
  async function syncCareerNames(r) {
    var all = Array.isArray(r.files_json) ? r.files_json.slice() : [];
    var changed = false;
    var next = all.map(function (f) {
      if (!f || f.type !== 'career') { return f; }
      var nm = careerFileName(r, careerKindOfFile(f));
      if (nm === f.name) { return f; }
      changed = true;
      var o = {};
      Object.keys(f).forEach(function (k) { o[k] = f[k]; });
      o.name = nm;
      return o;
    });
    if (!changed) { return true; }
    try {
      var res = await call('update_files', { id: r.id, files: next });
      r.files_json = (res && res.files) || next;
      return true;
    } catch (e) {
      return false;
    }
  }

  /* =========================================================
     서류 보기 (👁️) — 서명 URL 로 모달 안에서 바로 본다
     ========================================================= */
  function extOf(f) {
    var n = String((f && f.name) || (f && f.path) || '').toLowerCase();
    var m = /\.([a-z0-9]+)$/.exec(n);
    var e = m ? m[1] : '';
    if (e === 'jpeg') { e = 'jpg'; }
    if (!e) {
      var t = String((f && f.type) || '');
      if (t === 'application/pdf') { e = 'pdf'; }
      else if (t === 'image/png') { e = 'png'; }
      else if (t === 'image/webp') { e = 'webp'; }
      else if (t === 'image/jpeg') { e = 'jpg'; }
    }
    return e;
  }
  function mimeOf(ext) {
    if (ext === 'pdf') { return 'application/pdf'; }
    if (ext === 'png') { return 'image/png'; }
    if (ext === 'webp') { return 'image/webp'; }
    if (ext === 'jpg' || ext === 'jpeg') { return 'image/jpeg'; }
    if (ext === 'zip') { return 'application/zip'; }
    return 'application/octet-stream';
  }
  function kb(n) {
    var v = Number(n || 0);
    if (v >= 1024 * 1024) { return (v / 1024 / 1024).toFixed(1) + 'MB'; }
    return Math.max(1, Math.round(v / 1024)) + 'KB';
  }
  function basePath() {
    var tag = document.querySelector('script[src*="js/admin.v"]');
    return (tag && tag.src) ? tag.src.replace(/js\/admin\.v\d+\.js.*$/, '') : './';
  }

  async function openView(id, idx) {
    var r = rowById(id);
    var all = Array.isArray(r && r.files_json) ? r.files_json : [];
    var f = all[idx];
    if (!f) { return; }
    $('#viewTitle').textContent = f.name || '서류 보기';
    $('#viewOpen').href = '#';
    $('#viewBody').innerHTML = '<div class="vload">불러오는 중…</div>';
    openModal('viewModal');
    try {
      var d = await call('sign', { items: [{ id: id, path: f.path, name: f.name }], inline: true });
      var it = (d.items || [])[0];
      if (!it || !it.url) { throw new Error('파일을 열 수 없습니다.'); }
      var url = it.url;
      $('#viewOpen').href = url;
      var ext = extOf(f);
      var body = $('#viewBody');
      if (['jpg', 'png', 'webp', 'gif'].indexOf(ext) >= 0) {
        body.innerHTML = '';
        var img = document.createElement('img');
        img.className = 'vimg';
        img.alt = f.name || '서류';
        img.src = url;
        body.appendChild(img);
      } else if (ext === 'pdf') {
        body.innerHTML = '<div class="vpdf" id="vpdf"></div>';
        renderPdf(url, $('#vpdf'));
      } else {
        body.innerHTML = '<div class="vload">미리보기를 지원하지 않는 형식입니다.</div>';
      }
    } catch (e) {
      $('#viewBody').innerHTML = '<div class="vload">' + esc(e.message || '파일을 열지 못했습니다.') + '</div>';
    }
  }

  /* PDF 첫 쪽부터 캔버스로 그린다 (PDF.js 로컬 번들) */
  async function renderPdf(url, box) {
    if (!box) { return; }
    try {
      if (!window.pdfjsLib) { throw new Error('PDF 뷰어를 불러오지 못했습니다.'); }
      var base = basePath();
      try {
        if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'vendor/pdfjs/pdf.worker.min.js';
        }
      } catch (e0) { /* 무시 */ }
      var doc = await window.pdfjsLib.getDocument({
        url: url,
        cMapUrl: base + 'vendor/pdfjs/cmaps/',
        cMapPacked: true,
        isEvalSupported: false
      }).promise;
      box.innerHTML = '';
      var max = Math.min(doc.numPages || 1, 30);
      for (var p = 1; p <= max; p++) {
        var page = await doc.getPage(p);
        var v1 = page.getViewport({ scale: 1 });
        var scale = Math.min(3, ((box.clientWidth || 340) * (window.devicePixelRatio || 1)) / v1.width);
        var vp = page.getViewport({ scale: scale });
        var cv = document.createElement('canvas');
        cv.className = 'vcanvas';
        cv.width = Math.round(vp.width);
        cv.height = Math.round(vp.height);
        box.appendChild(cv);
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        try { page.cleanup(); } catch (e1) { /* 무시 */ }
      }
      if (doc.numPages > max) {
        var more = document.createElement('div');
        more.className = 'vmore';
        more.textContent = doc.numPages + '쪽 중 ' + max + '쪽까지 보여 줍니다. 전체는 [새 창]으로 보세요.';
        box.appendChild(more);
      }
    } catch (e) {
      box.innerHTML = '<div class="vload">PDF를 화면에 그리지 못했습니다.<br>위 [새 창]으로 열어 보세요.</div>';
    }
  }

  /* =========================================================
     서류 추가 · 교체 — 관리자가 직접 업로드 (sign_upload)
     ========================================================= */
  /* =========================================================
     경력 서류 이름 — '{이름} 경력증명서({직종}).pdf' / '{이름} 재직증명서({직종}).pdf' /
                     '{이름} 자격득실확인서({직종}).pdf' (v18 · 재직증명서 v20)
     · 직종이 없으면 괄호 없이 쓴다.
     · 종류는 올릴 때 PDF 글자('자격득실' · '재직증명서')로 확인하고, 못 읽었으면 관리자가 고른다.
       (files_json 서버 정리에는 type·path·name… 만 남으므로 종류는 이름에 기억한다.)
     ========================================================= */
  var CAREER_KINDS = ['career', 'jaetjik', 'jagyeok'];
  function careerKindOfText(text) {
    var flat = String(text || '').replace(/\s+/g, '');
    if (!flat) { return ''; }
    if (/자격득실/.test(flat)) { return 'jagyeok'; }
    if (/재직증명서|재직확인서|재직증명/.test(flat)) { return 'jaetjik'; }
    if (/경력증명서|경력확인서/.test(flat)) { return 'career'; }
    return '';
  }
  function careerKindOfFile(f) {
    var dk = String((f && f.docKind) || '');
    if (CAREER_KINDS.indexOf(dk) >= 0) { return dk; }
    var nm = String((f && f.name) || '');
    if (/자격득실/.test(nm)) { return 'jagyeok'; }
    if (/재직증명서/.test(nm)) { return 'jaetjik'; }
    return 'career';
  }
  function careerKindLabel(kind) {
    if (kind === 'jagyeok') { return '자격득실확인서'; }
    if (kind === 'jaetjik') { return '재직증명서'; }
    return '경력증명서';
  }
  function careerFileName(r, kind) {
    var n = String((r && r.name) || '').trim() || '성명';
    var j = String((r && r.job_role) || '').trim();
    return n + ' ' + careerKindLabel(kind) + (j ? '(' + j + ')' : '') + '.pdf';
  }

  function docName(r, type, ext, extra) {
    var n = String((r && r.name) || '').trim();
    var b6 = String((r && r.birth6) || String((r && r.rrn) || '').replace(/\D/g, '').slice(0, 6));
    if (type === 'idcard') { return '신분증(' + n + ').' + ext; }
    if (type === 'edu') { return '기초이수증(' + n + ').' + ext; }
    if (type === 'bank') { return '통장사본(' + n + ').' + ext; }
    if (type === 'photo') { return n + '_' + b6 + '.' + (ext || 'jpg'); }
    if (type === 'opinion') { return n + ' 소견서.pdf'; }
    if (type === 'medicine') { return n + ' 약봉투.' + ext; }
    if (type === 'career') { return careerFileName(r, extra && extra.docKind); }
    if (type === 'insurance') {
      var jb = String((r && r.job_role) || '').trim();
      return n + ' 자격득실확인서' + (jb ? '(' + jb + ')' : '') + '.' + ext;
    }
    if (type === 'transfer') { return n + ' 용접이관서류.' + ext; }
    if (type === 'health') {
      if (window.ExamPDF && window.ExamPDF.fileName) {
        return window.ExamPDF.fileName(n, extra && extra.date, extra && extra.typeSel);
      }
      return String((extra && extra.date) || '').replace(/-/g, '').slice(2) + '_' + n + ' ' + ((extra && extra.typeSel) || '') + '.pdf';
    }
    return n + '_' + type + '.' + ext;
  }

  var UPLOAD_EXT = ['pdf', 'jpg', 'png', 'webp'];
  /* 용접이관서류·자격득실확인서는 아무 파일이나 (zip·한글·엑셀·워드 …) — 2026-12-01 */
  function extOk(type, ext) {
    if (UPLOAD_EXT.indexOf(ext) >= 0) { return true; }
    if (type === 'transfer' || type === 'insurance') { return /^[a-z0-9]{1,8}$/.test(ext); }
    return false;
  }

  async function addPending(type, files) {
    var r = rowById(UP.id);
    if (!r || !files || !files.length) { return; }
    var maxMB = Number((window.CFG && CFG.maxFileMB) || 25);
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var ext = extOf({ name: f.name, type: f.type });
      if (!ext && (type === 'transfer' || type === 'insurance')) { ext = 'bin'; }
      if (f.size > maxMB * 1024 * 1024) { toast(f.name + ' — ' + maxMB + 'MB가 넘습니다.', 3600); continue; }
      if (type === 'health' && ext !== 'pdf') { toast('건강검진은 PDF만 올릴 수 있습니다.', 3600); continue; }
      if ((type === 'opinion' || type === 'career') && ext !== 'pdf') { toast(DOC_LABEL[type] + '은(는) PDF만 올릴 수 있습니다.', 3600); continue; }
      if (type === 'photo' && ext === 'pdf') { toast('증명사진은 사진(JPG·PNG·WEBP)만 올릴 수 있습니다.', 3600); continue; }
      if (!extOk(type, ext)) { toast('이 서류는 PDF · JPG · PNG · WEBP 만 올릴 수 있습니다.', 3600); continue; }
      var it = { type: type, file: f, ext: ext, date: '', typeSel: '', d2: false, src: '', docKind: '' };
      if (type === 'health' && window.ExamPDF && window.ExamPDF.ready) {
        try {
          var txt = await window.ExamPDF.extractText(f, 2);
          var p = window.ExamPDF.parseExam(txt, f.name);
          it.date = p.date || '';
          it.typeSel = p.type || '';
          it.d2 = !!p.d2;
          it.src = [p.dateSrc, p.typeSrc].filter(Boolean).join('/');
        } catch (e) { it.src = ''; }
      }
      if (type === 'career' && window.ExamPDF && window.ExamPDF.ready) {
        // 경력증명서인지 재직증명서인지 건강보험자격득실확인서인지 PDF 글자로 가른다
        try {
          var ct = await window.ExamPDF.extractText(f, 3);
          it.docKind = careerKindOfText(ct);
        } catch (e) { it.docKind = ''; }
      }
      UP.items.push(it);
    }
    renderUpList();
  }

  function renderUpList() {
    var box = $('#upList');
    if (!box) { return; }
    var r = rowById(UP.id);
    var go = $('#upGo');
    if (!UP.items.length) {
      box.innerHTML = '';
      if (go) { go.style.display = 'none'; go.disabled = false; }
      return;
    }
    box.innerHTML = UP.items.map(function (it, i) {
      var nm = docName(r, it.type, it.ext, it);
      var need = it.type === 'health' && (!it.date || !it.typeSel);
      var extra = '';
      if (it.type === 'health') {
        extra = '<div class="upfields">'
          + '<input type="date" data-upfield="date" data-i="' + i + '" value="' + esc(it.date) + '">'
          + '<select data-upfield="type" data-i="' + i + '">'
          + ['', '일반', '배치전', '특수'].map(function (t) {
            return '<option value="' + t + '"' + (it.typeSel === t ? ' selected' : '') + '>' + (t || '종류 선택') + '</option>';
          }).join('')
          + '</select></div>'
          + (need
            ? '<small class="uwarn">⚠️ 검진일자·종류를 골라 주세요' + (it.src ? '' : ' (PDF에서 읽지 못했습니다)') + '</small>'
            : '<small class="uok">' + (it.src ? 'PDF에서 읽음 · ' : '') + esc(it.date + ' ' + it.typeSel) + (it.d2 ? ' · D2' : '') + '</small>');
      }
      if (it.type === 'career') {
        var ck = CAREER_KINDS.indexOf(String(it.docKind || '')) >= 0 ? it.docKind : 'career';
        extra = '<div class="upfields"><select data-upkind="' + i + '">'
          + CAREER_KINDS.map(function (k) {
            return '<option value="' + k + '"' + (ck === k ? ' selected' : '') + '>' + careerKindLabel(k) + '</option>';
          }).join('')
          + '</select></div>'
          + '<small class="uok">' + (it.docKind ? 'PDF에서 읽음 · ' + esc(careerKindLabel(it.docKind)) : 'PDF 글자를 읽지 못했습니다 · 직접 골라 주세요') + '</small>';
      }
      return '<div class="upitem' + (need ? ' warn' : '') + '">'
        + '<div class="upmain"><b>' + esc(nm) + '</b>'
        + '<small>' + esc((DOC_LABEL[it.type] || it.type) + ' · ' + kb(it.file.size)) + '</small>'
        + extra + '</div>'
        + '<button type="button" data-updel="' + i + '" title="빼기">✕</button>'
        + '</div>';
    }).join('');
    if (go) { go.style.display = ''; go.disabled = false; go.textContent = '올리기 (' + UP.items.length + ')'; }
  }

  async function uploadPending() {
    var r = rowById(UP.id);
    if (!r || !UP.items.length) { return; }
    for (var i = 0; i < UP.items.length; i++) {
      var it0 = UP.items[i];
      if (it0.type === 'health' && (!it0.date || !it0.typeSel)) {
        toast('검진일자·종류를 골라 주세요. (' + it0.file.name + ')', 3600);
        return;
      }
    }
    var go = $('#upGo');
    if (go) { go.disabled = true; go.textContent = '올리는 중…'; }
    var added = [];
    try {
      for (var j = 0; j < UP.items.length; j++) {
        var item = UP.items[j];
        if (go) { go.textContent = '올리는 중… (' + (j + 1) + '/' + UP.items.length + ')'; }
        var nm = docName(r, item.type, item.ext, item);
        var sd = await call('sign_upload', { id: r.id, type: item.type, ext: item.ext });
        var put = await fetch(sd.url, {
          method: 'PUT',
          headers: { 'Content-Type': mimeOf(item.ext), 'cache-control': '3600' },
          body: item.file
        });
        if (!put.ok) { throw new Error(nm + ' 업로드 실패 (' + put.status + ')'); }
        var info = { type: item.type, path: sd.path, name: nm, size: item.file.size, mime: mimeOf(item.ext) };
        if (item.type === 'health') { info.exam_date = item.date; info.exam_type = item.typeSel; info.d2 = !!item.d2; }
        added.push(info);
      }
      var all = (Array.isArray(r.files_json) ? r.files_json.slice() : []);
      added.forEach(function (info) {
        if (info.type !== 'health' && info.type !== 'transfer') {
          all = all.filter(function (x) { return String((x && x.type) || '') !== info.type; });
        }
        all.push(info);
      });
      var res = await call('update_files', { id: r.id, files: all });
      r.files_json = (res && res.files) || all;
      var h0 = r.files_json.filter(function (x) { return x && x.type === 'health'; })[0] || null;
      r.health_exam_date = h0 ? (h0.exam_date || '') : '';
      r.health_exam_type = h0 ? (h0.exam_type || '') : '';
      UP.items = [];
      render();
      openDetail(r.id);
      toast(added.length + '건 올렸습니다.' + (res && res.dropped ? ' (이전 파일 ' + res.dropped + '개 정리)' : ''));
    } catch (e) {
      toast(e.message || '서류를 올리지 못했습니다.', 4000);
      renderUpList();
    }
  }

  /* 특이사항 — 서버가 로그인한 관리자 이름을 붙여 저장한다 */
  async function addNote(id) {
    var el = $('#noteInput');
    if (!el) { return; }
    var text = String(el.value || '').replace(/\s+/g, ' ').trim();
    if (!text) { toast('특이사항 내용을 적어 주세요.'); el.focus(); return; }
    var btn = $('#detailBody [data-noteadd]');
    if (btn) { btn.disabled = true; }
    try {
      var d = await call('add_note', { id: id, text: text });
      var r = rowById(id);
      if (r) { r.admin_notes = d.notes || []; }
      render();
      openDetail(id);
      toast(S.auth.name + ': ' + text + ' — 특이사항을 저장했습니다.', 3200);
    } catch (e) {
      toast(e.message || '특이사항을 저장하지 못했습니다.', 3200);
    } finally {
      if (btn) { btn.disabled = false; }
    }
  }

  async function delNote(id, idx) {
    var r = rowById(id);
    var n = r && notesOf(r)[idx];
    if (!n) { return; }
    if (!confirm('이 특이사항을 지울까요?\n\n' + (n.by || '') + ': ' + (n.text || ''))) { return; }
    try {
      var d = await call('del_note', { id: id, index: idx });
      if (r) { r.admin_notes = d.notes || []; }
      render();
      openDetail(id);
      toast('특이사항을 지웠습니다.');
    } catch (e) {
      toast(e.message || '지우지 못했습니다.', 3200);
    }
  }

  /* ---------------- 신규자 직접 추가 ---------------- */
  function vendorOptions(cur) {
    var list = S.vendors.slice();
    if (cur && list.indexOf(cur) < 0) { list.push(cur); }
    return '<option value="">해당 없음</option>' + list.map(function (v) {
      return '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }

  function openAdd() {
    ['m_name', 'm_rrn', 'm_birth', 'm_phone', 'm_emergency_phone', 'm_emergency_relation', 'm_hire', 'm_iris', 'm_resign', 'm_wage', 'm_worker_no', 'm_referrer', 'm_note', 'm_job_custom'].forEach(function (k) {
      var el = $('#' + k); if (el) { el.value = ''; }
    });
    $('#m_gender').value = '';
    $('#m_status').value = 'submitted';
    $('#m_vendor').innerHTML = vendorOptions('');
    $('#m_job').innerHTML = jobOptions('');
    jobCustomToggle('#addModal');
    openModal('addModal');
  }

  async function saveAdd() {
    var name = $('#m_name').value.trim();
    if (!name) { toast('성명을 입력해 주세요.'); return; }
    // 비상연락망 (v26) — 직접 추가라 비워 둘 수 있다. 값이 있으면 번호 10자리 이상만 (서버도 같은 검증)
    var emgPhone = $('#m_emergency_phone').value.trim();
    var emgDigits = emgPhone.replace(/\D/g, '');
    if (emgDigits && emgDigits.length < 10) { toast('비상연락망 번호를 정확히 적어 주세요.'); return; }
    var vendor = $('#m_vendor').value;
    var row = {
      name: name,
      rrn: $('#m_rrn').value,
      birth_date: $('#m_birth').value,
      gender: $('#m_gender').value,
      phone: $('#m_phone').value,
      emergency_phone: emgPhone,
      emergency_relation: $('#m_emergency_relation').value.trim(),
      hire_date: $('#m_hire').value,
      iris_date: $('#m_iris').value,
      resign_date: $('#m_resign').value,
      worker_no: $('#m_worker_no').value,
      status: $('#m_status').value,
      daily_wage: $('#m_wage').value,
      job_role: jobPick('#addModal'),
      outsource_company: vendor,
      is_outsource: !!vendor,
      referrer: $('#m_referrer').value,
      note: $('#m_note').value
    };
    var btn = $('#m_save');
    btn.disabled = true; btn.textContent = '등록하는 중…';
    try {
      var d = await call('create_manual', { row: row });
      closeModal('addModal');
      S.tab = 'all';
      $$('#tabs .tab').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === 'all'); });
      await refresh(true);
      toast(((d.row && d.row.name) || name) + ' 님을 추가했습니다.');
    } catch (e) {
      toast(e.message || '추가하지 못했습니다.', 3600);
    } finally {
      btn.disabled = false; btn.textContent = '등록';
    }
  }

  /* P5 자격 켜기/끄기 — 보유 자격(certs)에 저장 (v10) */
  async function toggleQual(id, key) {
    var r = rowById(id);
    if (!r) { return; }
    var q = P5_QUALS.filter(function (x) { return x.key === key; })[0];
    if (!q) { return; }
    var list = qualList(r).certs.slice();
    var on = qualOf(r).indexOf(key) >= 0;
    if (on) {
      list = list.filter(function (c) { return !certIsQual(c, key); });
    } else if (list.indexOf(q.cert) < 0) {
      list.push(q.cert);
    }
    try {
      await call('update_meta', { id: id, meta: { certs: list } });
      r.certs = list;
      render();
      openDetail(id);
      toast(r.name + ' 님 ' + q.label + (on ? ' 자격을 껐습니다.' : ' 자격을 켰습니다. (P5 명단 2번째 시트에 들어갑니다)'), 3200);
    } catch (e) {
      toast(e.message || '자격을 저장하지 못했습니다.', 3200);
    }
  }

  function openModal(id) {
    var m = document.getElementById(id);
    if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
  }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (m) { m.classList.remove('open'); }
    if (!$('.modal.open')) { document.body.style.overflow = ''; }
  }

  /* 사진/PDF 미리보기 대신 내려받기 (서명 URL) */
  async function downloadSigned(items, fallbackName) {
    var d = await call('sign', { items: items });
    var got = 0, fail = 0;
    for (var i = 0; i < d.items.length; i++) {
      var it = d.items[i];
      if (!it.url) { fail++; continue; }
      if (items.length === 1) {
        window.open(it.url, '_blank');
        got++;
      } else {
        var a = document.createElement('a');
        a.href = it.url; a.download = it.name || fallbackName; a.target = '_blank';
        document.body.appendChild(a); a.click(); a.remove();
        got++;
        await new Promise(function (r) { setTimeout(r, 400); });
      }
    }
    return { got: got, fail: fail };
  }

  /* ---------------- 엑셀 — 서하 님 원본 양식 '확정 (2)' 그대로 ----------------
     원본 파일: 신규근로자명단(확정 (2) 시트) 의 '확정 (2)' 시트 (2026-11-30 서하 님 지시)
       · A열 = 번호(머리글 칸은 비어 있음) · B~T열 = 19칸. 그 밖의 열은 만들지 않는다.
       · 열 너비 · 숨김(D 입사일자 · L 숙소) · 머리글 색 · 글꼴 · 테두리 · 표시형식을 원본과 같게.
       · 2행은 원본과 같은 '예시' 행, 3행부터 인원이 들어간다. 시트는 하나뿐.
     ========================================================= */
  var TPL_SHEET   = '확정 (2)';
  var TPL_HEAD_BG = 'FF4E81BD';   /* 머리글 진한 파랑 (원본) */
  var TPL_NO_BG   = 'FF3C77ED';   /* 번호 칸 파랑 (원본) */
  var TPL_EX_BG   = 'FFFBD5B5';   /* 예시 행 연한 주황 (원본 테마 accent6 F79646 + 60% 밝게) */
  var TPL_LINE    = 'FF000000';
  var TPL_ROW_H   = 16.5;         /* 원본 데이터 행 높이 */
  var TPL_HOUSING = 'X';          /* 숙소(L) — 인원마다 항상 X (2026-11-30 서하 님 지시) */

  /* 원본 F·K열에 걸려 있던 목록 검증 */
  var TPL_OS_LIST  = ['삼성', '아이폰'];
  var TPL_JOB_LIST = ['배관공', '보통인부', '용접공'];

  /* A~S 는 원본의 파란 머리글, T(보유 자격 현황)는 원본 그대로 머리글 서식 없음 */
  var TPL_COLS = [
    { key: 'no',             w: 6.005,  t: '',                fmt: 'General' },
    { key: 'name',           w: 6.005,  t: '성명',             fmt: 'General' },
    { key: 'rrn',            w: 13.88,  t: '주민번호',          fmt: '@' },
    { key: 'hire_date',      w: 13.13,  t: '입사일자',          fmt: 'mm-dd-yy', hidden: true },
    { key: 'address',        w: 58.005, t: '주소',             fmt: 'General' },
    { key: 'phone_os',       w: 10.38,  t: '핸드폰기종',        fmt: 'General' },
    { key: 'phone',          w: 14.13,  t: '휴대폰',           fmt: '@' },
    { key: 'daily_wage',     w: 8.88,   t: '월급/일당',         fmt: '#,##0' },
    { key: 'bank',           w: 11.005, t: '은행명',           fmt: 'General' },
    { key: 'account_number', w: 18.88,  t: '계좌번호',          fmt: '@' },
    { key: 'job_role',       w: 18.88,  t: '직종',             fmt: 'General' },
    { key: 'housing',        w: 12.505, t: '숙소',             fmt: 'General', hidden: true },
    { key: 'total_career',   w: 10.38,  t: '총경력',           fmt: 'General' },
    { key: 'semi_career',    w: 13.63,  t: '반도체경력',        fmt: 'General' },
    { key: 'email',          w: 26.13,  t: '이메일',           fmt: 'General' },
    { key: 'blood_type',     w: 10.38,  t: '혈액형',           fmt: 'General' },
    { key: 'vest_size',      w: 10.38,  t: '조끼 사이즈',        fmt: 'General' },
    { key: 'shoe_size',      w: 12.38,  t: '안전화 사이즈',      fmt: 'General' },
    { key: 'glasses_type',   w: 16.13,  t: '보안경(일반/안경)',  fmt: 'General' },
    { key: 'certs',          w: 24.255, t: '보유 자격 현황',     fmt: 'General', plainHead: true }
  ];

  /* 원본 2행 '예시' — 값 · 표시형식 · 글꼴 크기까지 원본 그대로 */
  var TPL_EXAMPLE = [
    { v: '예시' },
    { v: '홍길동' },
    { v: '123456-7891011', fmt: 'General' },
    { v: '2025-07-21', date: true },
    { v: '경기도 안성시 외가천리 15-5' },
    { v: '삼성/아이폰', f: 11 },
    { v: '010-1234-5678', fmt: '#,##0' },
    { v: 100000 },
    { v: '농협' },
    { v: '123-456-78910' },
    { v: '보통인부/배관공/용접공' },
    { v: 'O/X', f: 11 },
    { v: '3년6개월', f: 11 },
    { v: '3년6개월', f: 11 },
    { v: 'tleng123@daum.net', f: 11 },
    { v: 'A(+) 형 ', f: 11 },
    { v: '2XL', f: 11 },
    { v: 260, f: 11 },
    { v: '일반형/안경형', f: 11 },
    { v: '', f: 11, bare: true }      /* T2 — 원본에 채우기·테두리 없음 */
  ];

  function tplDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) { return null; }
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));   /* 엑셀 일련번호 = UTC 기준 */
  }

  function tplValues(r, i) {
    return {
      no: i + 1,
      name: r.name || '',
      rrn: r.rrn || '',
      hire_date: tplDate(r.hire_date),
      address: r.address || '',
      phone_os: r.phone_os || '',
      phone: fmtPhone(r.phone),
      daily_wage: isNum(r.daily_wage) ? Number(String(r.daily_wage).replace(/,/g, '')) : (r.daily_wage || ''),
      bank: r.bank || '',
      account_number: fmtAccount(r.account_number, r.bank),
      job_role: r.job_role || '',
      housing: TPL_HOUSING,   /* 숙소는 값이 무엇이든 항상 X */
      total_career: r.total_career || '',
      semi_career: r.semi_career || '',
      email: r.email || '',
      blood_type: bloodLabel(r.blood_type),
      vest_size: r.vest_size || '',
      shoe_size: isNum(r.shoe_size) ? Number(r.shoe_size) : (r.shoe_size || ''),
      glasses_type: r.glasses_type || '',
      certs: Array.isArray(r.certs) ? r.certs.join(', ') : (r.certs || '')
    };
  }

  async function exportExcel(rows) {
    if (!rows.length) { toast('내보낼 인원이 없습니다.'); return; }
    if (!window.ExcelJS) { toast('엑셀 라이브러리를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.', 3600); return; }

    var wb = new ExcelJS.Workbook();
    wb.creator = '세보';
    wb.created = new Date();
    var ws = wb.addWorksheet(TPL_SHEET, {
      pageSetup: { paperSize: 9, orientation: 'portrait' }   /* 원본과 같이 A4 세로 */
    });
    ws.properties.defaultRowHeight = 16.5;   /* 원본 기본 행 높이 */

    ws.columns = TPL_COLS.map(function (c) {
      var col = { width: c.w };
      if (c.hidden) { col.hidden = true; }
      return col;
    });

    var line = { style: 'thin', color: { argb: TPL_LINE } };
    var border = { top: line, left: line, bottom: line, right: line };
    var headFont = { name: '굴림체', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    var bodyFont = { name: '굴림체', size: 9, color: { argb: 'FF000000' } };
    var noFont = { name: '맑은 고딕', size: 11, color: { argb: 'FF000000' } };
    var mid = { horizontal: 'center', vertical: 'middle' };

    /* 1행 머리글 */
    var hrow = ws.getRow(1);
    TPL_COLS.forEach(function (c, i) {
      var cell = hrow.getCell(i + 1);
      if (c.t) { cell.value = c.t; }
      cell.alignment = mid;
      if (c.plainHead) {
        cell.font = { name: '맑은 고딕', size: 11 };
      } else {
        cell.font = headFont;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TPL_HEAD_BG } };
        cell.border = border;
      }
    });

    /* 2행 원본 '예시' */
    var erow = ws.getRow(2);
    TPL_EXAMPLE.forEach(function (e, i) {
      var c = TPL_COLS[i];
      var cell = erow.getCell(i + 1);
      var val = e.date ? tplDate(e.v) : e.v;
      if (val !== '' && val !== null) { cell.value = val; }
      cell.numFmt = e.fmt || c.fmt;
      cell.font = { name: e.f === 11 ? '맑은 고딕' : '굴림체', size: e.f === 11 ? 11 : 9, color: { argb: 'FF000000' } };
      if (!e.bare) {
        cell.alignment = mid;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TPL_EX_BG } };
        cell.border = border;
      }
    });

    /* 3행부터 인원 — 인원 수(1명·51명·200명…)와 상관없이 모든 줄에 원본 서식을 그대로 입힌다 */
    rows.forEach(function (r, i) {
      var v = tplValues(r, i);
      var row = ws.getRow(i + 3);
      row.height = TPL_ROW_H;   /* 행 높이 16.5 (줄마다) */
      TPL_COLS.forEach(function (c, j) {
        var cell = row.getCell(j + 1);
        var val = v[c.key];
        if (val !== '' && val !== null && val !== undefined) { cell.value = val; }
        cell.numFmt = c.fmt;
        cell.alignment = mid;
        if (c.key === 'no') {
          cell.font = noFont;
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TPL_NO_BG } };
        } else {
          cell.font = bodyFont;
        }
        cell.border = border;
      });
    });

    /* F(핸드폰기종)·K(직종) 목록 검증 — 원본과 같은 목록을 3행부터 마지막 인원 행까지 */
    var lastRow = rows.length + 2;
    ws.dataValidations.add('F3:F' + lastRow, {
      type: 'list', allowBlank: true, showErrorMessage: false,
      formulae: ['"' + TPL_OS_LIST.join(',') + '"']
    });
    ws.dataValidations.add('K3:K' + lastRow, {
      type: 'list', allowBlank: true, showErrorMessage: false,
      formulae: ['"' + TPL_JOB_LIST.join(',') + '"']
    });

    var buf = await wb.xlsx.writeBuffer();
    saveFile(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      '세보_신규입사자_서류취합_' + todayStr() + '.xlsx');
    toast(rows.length + '명 엑셀을 만들었습니다.');
  }

  /* =========================================================
     P5 PH1 명단 엑셀 (v10) — 서하 님이 보내 준 실제 양식
       · 1시트 : P5 PH1 근로자 명단 (근무중) + 아래 P5 PH1 퇴사자 명단 (퇴사)
       · 2시트 : TBM리더 및 TL 운전 및 유도 (자격자)
     ========================================================= */
  var P5_HEAD = ['성명', '성별', '생년월일', '근로자번호', '직종', '홍채 등록일자', '특이사항'];
  var P5_HEAD_OUT = ['성명', '성별', '생년월일', '근로자번호', '직종', '신규홍채 등록일자', '특이사항'];
  var P5_JOBS = ['공사관리자', '품질관리자', '배관공', '용접공', '보통인부'];

  function p5Birth(r) {
    var b6 = String(r.birth6 || '').replace(/\D/g, '');
    if (b6.length >= 6) { return b6.slice(0, 6); }
    var bt = birthText(r).replace(/\D/g, '');
    return bt.length === 8 ? bt.slice(2) : '';
  }
  // 특이사항 — 세보교육일자/홍채일자 + 관리자 메모 (예: '260904 세보교육/ 0914 홍채 등록예정')
  function p5Note(r) {
    var parts = [];
    var hire = ymd6(r.hire_date);
    var iris = ymd6(r.iris_date);
    if (hire) { parts.push(hire + ' 세보교육'); }
    if (iris) { parts.push(iris.slice(2) + ' 홍채 등록' + (String(r.iris_date) >= todayISO() ? '예정' : '')); }
    if (isResigned(r) && r.resign_date) { parts.push(dotDate(r.resign_date) + ' 퇴사'); }
    var head = parts.join('/ ');
    var notes = notesText(r);
    return [head, notes].filter(Boolean).join('\n');
  }

  async function exportP5() {
    if (!window.ExcelJS) { toast('엑셀 라이브러리를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.', 3600); return; }
    var workers = S.rows.filter(function (r) { return stateOf(r) === 'working'; });
    var resigned = S.rows.filter(function (r) { return stateOf(r) === 'resigned'; });
    if (!workers.length && !resigned.length) {
      toast('근무중·퇴사 인원이 없습니다. 상태를 먼저 바꿔 주세요.', 3600);
      return;
    }

    var wb = new ExcelJS.Workbook();
    wb.creator = '세보';
    wb.created = new Date();

    var thin = { style: 'thin', color: { argb: 'FFBFBFBF' } };
    var border = { top: thin, left: thin, bottom: thin, right: thin };
    var headFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F8' } };
    var titleFont = { name: '맑은 고딕', size: 16, bold: true, color: { argb: 'FF14213D' } };
    var subFont = { name: '맑은 고딕', size: 12, bold: true, color: { argb: 'FF14213D' } };
    var headFont = { name: '맑은 고딕', size: 10.5, bold: true };
    var bodyFont = { name: '맑은 고딕', size: 10.5 };

    /* ---------------- 1시트 ---------------- */
    var ws = wb.addWorksheet('P5 PH1 근로자 명단', {
      views: [{ state: 'frozen', ySplit: 7 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    });
    ws.columns = [
      { width: 3.5 }, { width: 13.4 }, { width: 8.5 }, { width: 11.6 }, { width: 12.6 },
      { width: 13.0, style: { numFmt: '@' } }, { width: 17.2 }, { width: 52.7 }
    ];

    function put(row, col, val, opt) {
      var cell = ws.getCell(row, col);
      cell.value = (val === '' || val === null || val === undefined) ? null : val;
      if (opt && opt.font) { cell.font = opt.font; }
      if (opt && opt.fill) { cell.fill = opt.fill; }
      if (opt && opt.align) { cell.alignment = { horizontal: opt.align, vertical: 'middle', wrapText: !!opt.wrap }; }
      if (opt && opt.border) { cell.border = opt.border; }
      return cell;
    }

    // 상단 수정일
    put(1, 7, '수정일:', { font: { name: '맑은 고딕', size: 10, bold: true }, align: 'right' });
    put(1, 8, todayISO(), { font: { name: '맑은 고딕', size: 10 }, align: 'left' });

    // 제목 (B5:H6 병합)
    ws.mergeCells(5, 2, 6, 8);
    put(5, 2, 'P5 PH1 근로자 명단', { font: titleFont, align: 'center' });
    ws.getRow(5).height = 22;
    ws.getRow(6).height = 10;

    // 머리글
    var hrow = 7;
    P5_HEAD.forEach(function (t, i) {
      put(hrow, 2 + i, t, { font: headFont, fill: headFill, align: 'center', wrap: true, border: border });
    });
    ws.getRow(hrow).height = 24;

    // 근무중 인원
    var r0 = hrow + 1;
    workers.forEach(function (r, i) {
      var row = r0 + i;
      put(row, 2, r.name || '', { font: bodyFont, align: 'center', border: border });
      put(row, 3, genderOf(r), { font: bodyFont, align: 'center', border: border });
      put(row, 4, p5Birth(r), { font: bodyFont, align: 'center', border: border });
      put(row, 5, String(r.worker_no || ''), { font: bodyFont, align: 'center', border: border });
      put(row, 6, r.job_role || '', { font: bodyFont, align: 'center', border: border });
      put(row, 7, dotDate(r.iris_date), { font: bodyFont, align: 'center', border: border });
      put(row, 8, p5Note(r), { font: bodyFont, align: 'left', wrap: true, border: border });
      ws.getRow(row).height = String(p5Note(r)).length > 30 ? 28 : 18;
    });
    var lastData = r0 + Math.max(workers.length, 1) - 1;

    // 직종별 인원 · 현장 총원
    var cntRow = lastData + 2;
    var countOf = function (job) {
      return workers.filter(function (r) { return String(r.job_role || '').trim() === job; }).length;
    };
    P5_JOBS.forEach(function (job, i) {
      var row = cntRow + i;
      put(row, 2, job, { font: bodyFont, fill: headFill, align: 'center', border: border });
      ws.mergeCells(row, 3, row, 5);
      put(row, 3, countOf(job), { font: bodyFont, align: 'center', border: border });
      ws.getCell(row, 4).border = border;
      ws.getCell(row, 5).border = border;
    });
    var totRow = cntRow + P5_JOBS.length;
    put(totRow, 2, '현장 총원', { font: { name: '맑은 고딕', size: 10.5, bold: true }, fill: headFill, align: 'center', border: border });
    ws.mergeCells(totRow, 3, totRow, 5);
    put(totRow, 3, workers.length, { font: { name: '맑은 고딕', size: 10.5, bold: true }, align: 'center', border: border });
    ws.getCell(totRow, 4).border = border;
    ws.getCell(totRow, 5).border = border;

    // 퇴사자 명단 (아래)
    var t1 = totRow + 3;
    ws.mergeCells(t1, 2, t1 + 1, 8);
    put(t1, 2, 'P5 PH1 퇴사자 명단', { font: subFont, align: 'center' });
    ws.getRow(t1).height = 20;
    var th = t1 + 3;
    P5_HEAD_OUT.forEach(function (t, i) {
      put(th, 2 + i, t, { font: headFont, fill: headFill, align: 'center', wrap: true, border: border });
    });
    ws.getRow(th).height = 24;
    resigned.forEach(function (r, i) {
      var row = th + 1 + i;
      put(row, 2, r.name || '', { font: bodyFont, align: 'center', border: border });
      put(row, 3, genderOf(r), { font: bodyFont, align: 'center', border: border });
      put(row, 4, p5Birth(r), { font: bodyFont, align: 'center', border: border });
      put(row, 5, String(r.worker_no || ''), { font: bodyFont, align: 'center', border: border });
      put(row, 6, r.job_role || '', { font: bodyFont, align: 'center', border: border });
      put(row, 7, dotDate(r.iris_date), { font: bodyFont, align: 'center', border: border });
      put(row, 8, p5Note(r), { font: bodyFont, align: 'left', wrap: true, border: border });
      ws.getRow(row).height = String(p5Note(r)).length > 30 ? 28 : 18;
    });

    /* ---------------- 2시트 — TBM리더 및 TL 운전 및 유도 ---------------- */
    var ws2 = wb.addWorksheet('TBM리더 및 TL 운전 및 유도', {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    });
    ws2.columns = [{ width: 3.0 }, { width: 14.1 }, { width: 14.6 }, { width: 14.6 }, { width: 3.0 }];
    var put2 = function (row, col, val, opt) {
      var cell = ws2.getCell(row, col);
      cell.value = (val === '' || val === null || val === undefined) ? null : val;
      if (opt && opt.font) { cell.font = opt.font; }
      if (opt && opt.fill) { cell.fill = opt.fill; }
      if (opt && opt.align) { cell.alignment = { horizontal: opt.align, vertical: 'middle', wrapText: !!opt.wrap }; }
      if (opt && opt.border) { cell.border = opt.border; }
      return cell;
    };
    put2(2, 2, todayISO(), { font: { name: '맑은 고딕', size: 10 }, align: 'center' });
    ws2.mergeCells(4, 2, 5, 5);
    put2(4, 2, '각 종 자격자 명단', { font: subFont, align: 'center' });
    put2(7, 3, 'P5 PH1(일반배관)', { font: headFont, align: 'center' });
    ['NO', 'TBM 리더', 'TL 운전원', 'TL 유도원'].forEach(function (t, i) {
      put2(8, 2 + i, t, { font: headFont, fill: headFill, align: 'center', border: border });
    });
    var tbm = [], drive = [], guide = [];
    workers.forEach(function (r) {
      var q = qualOf(r);
      if (q.indexOf('tbm') >= 0) { tbm.push(r.name); }
      if (q.indexOf('drive') >= 0) { drive.push(r.name); }
      if (q.indexOf('guide') >= 0) { guide.push(r.name); }
    });
    var qn = Math.max(tbm.length, drive.length, guide.length);
    for (var i = 0; i < qn; i++) {
      var row = 9 + i;
      put2(row, 2, i + 1, { font: bodyFont, align: 'center', border: border });
      put2(row, 3, tbm[i] || '', { font: bodyFont, align: 'center', border: border });
      put2(row, 4, drive[i] || '', { font: bodyFont, align: 'center', border: border });
      put2(row, 5, guide[i] || '', { font: bodyFont, align: 'center', border: border });
    }
    var sumRow = 9 + Math.max(qn, 1);
    put2(sumRow, 2, '계', { font: { name: '맑은 고딕', size: 10.5, bold: true }, fill: headFill, align: 'center', border: border });
    put2(sumRow, 3, tbm.length, { font: bodyFont, align: 'center', border: border });
    put2(sumRow, 4, drive.length, { font: bodyFont, align: 'center', border: border });
    put2(sumRow, 5, guide.length, { font: bodyFont, align: 'center', border: border });

    var buf = await wb.xlsx.writeBuffer();
    saveFile(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      'P5_PH1_근로자_퇴사자_명단_' + todayStr() + '.xlsx');
    toast('근무중 ' + workers.length + '명 · 퇴사 ' + resigned.length + '명 P5 PH1 명단 엑셀을 만들었습니다.', 3600);
  }

  /* ---------------- ZIP ----------------
     (v14 · 2026-11-30) 예전에는 파일마다 서명 URL 을 받아 하나씩 내려받고(파일당 왕복 1회)
     JSZip 으로 압축한 뒤에야 다운로드를 걸었다. 51명·138개·53MB 실측 3분 20초였고
     그 전까지 다운로드 목록에는 아무것도 뜨지 않았으며 휴대폰에서는 메모리 때문에 탭이 죽었다.
     이제 8개씩 동시에 받아 브라우저 Blob 으로 ZIP 을 바로 조립한다(진행률 표시).
     카톡·네이버 같은 인앱 브라우저는 blob 저장이 막히므로 서버가 만들어 주는 주소로 받는다. */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256), c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) { c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); }
      t[n] = c >>> 0;
    }
    return t;
  })();
  function sleepMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function crcOfBlob(blob) {
    var crc = 0xFFFFFFFF;
    var apply = function (u8) {
      for (var i = 0, n = u8.length; i < n; i++) { crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ u8[i]) & 0xFF]; }
    };
    if (blob.stream && blob.stream().getReader) {
      var rd = blob.stream().getReader();
      var step = function () {
        return rd.read().then(function (r) {
          if (r.done) { return (crc ^ 0xFFFFFFFF) >>> 0; }
          apply(r.value);
          return step();
        });
      };
      return step();
    }
    return blob.arrayBuffer().then(function (b) { apply(new Uint8Array(b)); return (crc ^ 0xFFFFFFFF) >>> 0; });
  }
  function dosStamp() {
    var d = new Date();
    return {
      time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff,
      date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff
    };
  }
  function zipNameBytes(name) { return new TextEncoder().encode(name); }
  function zipLocalHead(nameBytes, crc, size, dt) {
    var b = new Uint8Array(30 + nameBytes.length);
    var v = new DataView(b.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);          // 필요한 버전 2.0
    v.setUint16(6, 0x0800, true);      // 파일 이름 UTF-8 (한글)
    v.setUint16(8, 0, true);           // STORE — 사진·PDF 는 압축해도 거의 줄지 않는다
    v.setUint16(10, dt.time, true);
    v.setUint16(12, dt.date, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, size, true);
    v.setUint32(22, size, true);
    v.setUint16(26, nameBytes.length, true);
    v.setUint16(28, 0, true);
    b.set(nameBytes, 30);
    return b;
  }
  function zipCentralHead(nameBytes, crc, size, offset, dt) {
    var b = new Uint8Array(46 + nameBytes.length);
    var v = new DataView(b.buffer);
    v.setUint32(0, 0x02014b50, true);
    v.setUint16(4, 0x0314, true);
    v.setUint16(6, 20, true);
    v.setUint16(8, 0x0800, true);
    v.setUint16(10, 0, true);
    v.setUint16(12, dt.time, true);
    v.setUint16(14, dt.date, true);
    v.setUint32(16, crc, true);
    v.setUint32(20, size, true);
    v.setUint32(24, size, true);
    v.setUint16(28, nameBytes.length, true);
    v.setUint32(38, 0, true);
    v.setUint32(42, offset, true);
    b.set(nameBytes, 46);
    return b;
  }
  function zipEndRecord(count, cdSize, cdOffset) {
    var b = new Uint8Array(22);
    var v = new DataView(b.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, count, true);
    v.setUint16(10, count, true);
    v.setUint32(12, cdSize, true);
    v.setUint32(16, cdOffset, true);
    return b;
  }
  function inAppBrowser() {
    var ua = navigator.userAgent || '';
    return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp/i.test(ua);
  }

  /* ZIP 진행률 창 — 큰 ZIP 은 30초 이상 걸리므로 화면에 계속 보여 준다 */
  function progressUI() {
    var el = document.getElementById('zipProg');
    if (!el) {
      el = document.createElement('div');
      el.id = 'zipProg';
      el.setAttribute('style', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99999;'
        + 'background:#111827;color:#fff;padding:18px 20px 16px;border-radius:14px;min-width:250px;max-width:86vw;'
        + 'box-shadow:0 12px 34px rgba(0,0,0,.4);font-size:14px;line-height:1.5;display:none;text-align:center');
      el.innerHTML = '<div id="zipProgMsg" style="font-weight:700;margin-bottom:10px">서류를 모으는 중…</div>'
        + '<div style="height:10px;background:#374151;border-radius:99px;overflow:hidden">'
        + '<div id="zipProgBar" style="height:100%;width:0%;background:#22c55e;transition:width .15s"></div></div>'
        + '<div id="zipProgSub" style="margin-top:8px;font-size:12px;color:#CBD5E1"></div>';
      document.body.appendChild(el);
    }
    return el;
  }
  function progressShow(msg) {
    var el = progressUI();
    el.style.display = 'block';
    document.getElementById('zipProgMsg').textContent = msg || '서류를 모으는 중…';
    document.getElementById('zipProgBar').style.width = '2%';
    document.getElementById('zipProgSub').textContent = '';
  }
  function progressSet(pct, sub, msg) {
    var el = document.getElementById('zipProg');
    if (!el) { return; }
    document.getElementById('zipProgBar').style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (sub !== undefined) { document.getElementById('zipProgSub').textContent = sub; }
    if (msg) { document.getElementById('zipProgMsg').textContent = msg; }
  }
  function progressHide() {
    var el = document.getElementById('zipProg');
    if (el) { el.style.display = 'none'; }
  }

  /* ZIP 에 넣을 목록을 만든다.
     groupBy='person' → '홍길동/신분증(홍길동).jpg'   (이름 폴더 안에 한 사람 서류 전부 · 기본)
     groupBy='type'   → '신분증/신분증(홍길동).jpg'   (서류 종류 폴더 안에 사람별 파일)
     파일 이름은 제출 때 바뀐 한글 이름 그대로 두고, 같은 폴더에서 이름이 겹치면 (2) 를 붙인다. */
  function zipPlanItems(rows, groupBy) {
    var byType = groupBy === 'type';
    var items = [], seenFolder = {}, seenName = {};

    function add(folder, r, f) {
      if (!f || !f.path) { return; }
      var nm = String(f.name || f.path.split('/').pop() || 'file')
        .replace(/[\\/\u0000-\u001f]/g, '_').trim().slice(0, 90) || 'file';
      var full = folder + '/' + nm, n = 2;
      while (seenName[full]) {
        var dot = nm.lastIndexOf('.');
        nm = (dot > 0 ? nm.slice(0, dot) : nm) + ' (' + (n++) + ')' + (dot > 0 ? nm.slice(dot) : '');
        full = folder + '/' + nm;
      }
      seenName[full] = 1;
      items.push({ id: r.id, path: f.path, name: f.name, folder: folder, zipName: full });
    }

    /* Storage 파일이 아닌 글자(상생포탈 계정) — ZIP 안에 직접 쓴다 (2026-12-01) */
    function addText(folder, raw, text) {
      var nm = String(raw || 'file.txt').replace(/[\\/\u0000-\u001f]/g, '_').trim().slice(0, 90) || 'file.txt';
      var full = folder + '/' + nm, n = 2;
      while (seenName[full]) {
        var dot = nm.lastIndexOf('.');
        nm = (dot > 0 ? nm.slice(0, dot) : nm) + ' (' + (n++) + ')' + (dot > 0 ? nm.slice(dot) : '');
        full = folder + '/' + nm;
      }
      seenName[full] = 1;
      items.push({ id: r.id, path: '', name: '', folder: folder, zipName: full, text: text });
    }

    if (!byType) {
      rows.forEach(function (r) {
        var map = filesOf(r);
        var base = String(r.name || '이름없음').replace(/[\\/\u0000-\u001f]/g, '_').trim() || '이름없음';
        seenFolder[base] = (seenFolder[base] || 0) + 1;
        var folder = seenFolder[base] === 1 ? base : base + '(' + seenFolder[base] + ')';
        docKeyOrder(map).forEach(function (k) {
          (map[k] || []).forEach(function (f) { add(folder, r, f); });
        });
        var pt = portalTextOf(r);
        if (pt) { addText(folder, base + ' 상생포탈계정.txt', pt); }
      });
      return items;
    }

    /* 서류 종류별 — DOC_TYPES 순서대로 폴더를 만들고, 그 안에 사람별 파일을 넣는다 */
    var keys = [];
    rows.forEach(function (r) {
      docKeyOrder(filesOf(r)).forEach(function (k) { if (keys.indexOf(k) < 0) { keys.push(k); } });
    });
    keys.forEach(function (k) {
      var folder = typeFolder(k);
      rows.forEach(function (r) {
        (filesOf(r)[k] || []).forEach(function (f) { add(folder, r, f); });
      });
    });
    /* 상생포탈 계정은 종류별에서도 '상생포탈' 폴더에 모은다 */
    rows.forEach(function (r) {
      var pt = portalTextOf(r);
      if (pt) { addText(PORTAL_FOLDER, String(r.name || '이름없음') + ' 상생포탈계정.txt', pt); }
    });
    return items;
  }

  async function zipSignAll(items) {
    /* 글자로 직접 넣는 항목(text)은 서명 URL 이 필요 없다 → null 로 비워 두고 순서를 맞춘다 */
    var signed = new Array(items.length);
    var idx = [];
    for (var i0 = 0; i0 < items.length; i0++) { if (items[i0] && items[i0].path) { idx.push(i0); } }
    for (var i = 0; i < idx.length; i += 100) {
      var part = idx.slice(i, i + 100);
      var chunk = part.map(function (k) { return { id: items[k].id, path: items[k].path, name: items[k].name }; });
      var d = await call('sign', { items: chunk });
      var got = d.items || [];
      for (var k2 = 0; k2 < part.length; k2++) {
        var gi = got[k2] || {};
        signed[part[k2]] = { url: gi.url, zipName: items[part[k2]].zipName, name: gi.name };
      }
    }
    return signed;
  }

  /* 8개씩 동시에 내려받는다 (하나씩 받으면 파일당 왕복 때문에 3분 넘게 걸린다) */
  async function zipFetchAll(signed, onStep) {
    var out = new Array(signed.length), failed = [], next = 0, done = 0, bytes = 0;
    var worker = async function () {
      while (next < signed.length) {
        var i = next++;
        var s = signed[i], blob = null;
        if (!s) { done++; onStep(done, bytes); continue; }
        for (var a = 0; a < 3 && !blob; a++) {
          try {
            if (!s.url) { break; }
            var res = await fetch(s.url, { cache: 'no-store' });
            if (!res.ok) { throw new Error('HTTP ' + res.status); }
            blob = await res.blob();
          } catch (e) {
            if (a < 2) { await sleepMs(300 * (a + 1)); }
          }
        }
        out[i] = blob;
        if (!blob) { failed.push(s.zipName || s.name || '파일'); }
        done++;
        bytes += blob ? blob.size : 0;
        onStep(done, bytes);
      }
    };
    var ws = [];
    var n = Math.min(8, Math.max(1, signed.length));
    for (var w = 0; w < n; w++) { ws.push(worker()); }
    await Promise.all(ws);
    return { blobs: out, failed: failed };
  }

  async function exportZipLocal(rows, groupBy) {
    var items = zipPlanItems(rows, groupBy);
    if (!items.length) { toast('내려받을 서류가 없습니다.'); return; }
    progressShow(groupBy === 'type' ? '서류를 종류별로 모으는 중…' : '서류를 모으는 중…');
    try {
      var signed = await zipSignAll(items);
      var total = signed.length;
      progressSet(3, total + '개 서류');
      var got = await zipFetchAll(signed, function (done, bytes) {
        progressSet(3 + (done / Math.max(1, total)) * 85,
          done + '/' + total + '개 · ' + (Math.round(bytes / 104857.6) / 10) + 'MB',
          '서류 받는 중…');
      });

      var dt = dosStamp(), parts = [], entries = [], offset = 0, lastFolder = null, ok = 0;
      var scan = 0;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var blob = it.text != null
          ? new Blob(['\ufeff' + it.text], { type: 'text/plain;charset=utf-8' })
          : got.blobs[i];
        if (it.folder !== lastFolder) {
          lastFolder = it.folder;
          var dn = zipNameBytes(it.folder + '/');
          var dh = zipLocalHead(dn, 0, 0, dt);
          entries.push({ nameBytes: dn, crc: 0, size: 0, offset: offset });
          parts.push(dh);
          offset += dh.length;
        }
        if (!blob) { continue; }
        progressSet(88 + (scan++ / Math.max(1, total)) * 10, '압축하는 중… ' + (ok + 1) + '/' + total, 'ZIP 만드는 중…');
        var crc = await crcOfBlob(blob);
        var nb = zipNameBytes(it.zipName);
        var lh = zipLocalHead(nb, crc, blob.size, dt);
        parts.push(lh);
        parts.push(blob);
        entries.push({ nameBytes: nb, crc: crc, size: blob.size, offset: offset });
        offset += lh.length + blob.size;
        ok++;
      }
      if (!ok) { throw new Error('서류를 하나도 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }

      var cdir = [], cdSize = 0;
      entries.forEach(function (e) {
        var h = zipCentralHead(e.nameBytes, e.crc, e.size, e.offset, dt);
        cdir.push(h);
        cdSize += h.length;
      });
      cdir.push(zipEndRecord(entries.length, cdSize, offset));
      progressSet(100, ok + '개 서류 · ' + (Math.round(offset / 104857.6) / 10) + 'MB', '저장 중…');

      saveFile(new Blob(parts.concat(cdir), { type: 'application/zip' }),
        zipFileBase(groupBy) + '.zip');
      progressHide();
      toast(ok + '개 서류를 ' + (groupBy === 'type' ? '서류 종류별' : '사람별') + ' 폴더로 ZIP 저장했습니다.'
        + (got.failed.length ? ' (' + got.failed.length + '개 실패: ' + got.failed.slice(0, 2).join(', ')
          + (got.failed.length > 2 ? ' 외' : '') + ')' : ''), 4600);
    } finally {
      progressHide();
    }
  }

  function zipFileBase(groupBy) {
    return (groupBy === 'type' ? '세보_신규입사자_서류_종류별_' : '세보_신규입사자_서류_') + todayStr();
  }

  /* 인앱 브라우저·아주 느린 회선용: 서버가 만들어 주는 주소를 브라우저가 직접 내려받는다 */
  async function exportZipFromServer(rows, groupBy) {
    if (rows.length > 120) { throw new Error('한 번에 120명까지입니다. 인원을 나눠 받아 주세요.'); }
    var d = await call('zip_ticket', {
      ids: rows.map(function (r) { return r.id; }),
      group_by: groupBy === 'type' ? 'type' : 'person'
    });
    if (!d || !d.url) { throw new Error('내려받기 주소를 만들지 못했습니다.'); }
    var a = document.createElement('a');
    a.href = d.url;
    a.setAttribute('download', d.filename || (zipFileBase(groupBy) + '.zip'));
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); }, 60000);
    toast(inAppBrowser()
      ? '다운로드를 시작합니다. 이 화면(카톡·인앱)에서 저장이 안 되면 크롬으로 열어 주세요.'
      : '다운로드를 시작합니다. 브라우저 다운로드 목록에서 확인해 주세요.', 5200);
  }

  async function exportZip(rows, groupBy) {
    var g = groupBy === 'type' ? 'type' : 'person';
    if (!rows.length) { toast('내보낼 인원이 없습니다.'); return; }
    if (inAppBrowser()) { return exportZipFromServer(rows, g); }
    try {
      return await exportZipLocal(rows, g);
    } catch (e) {
      if (window.console && console.warn) { console.warn('[ZIP] 브라우저 생성 실패 → 서버로 받기', e); }
      return exportZipFromServer(rows, g);
    }
  }

  /* ---------------- 상태 변경 / 삭제 ---------------- */
  async function toggleStatus(id) {
    var r = rowById(id);
    if (!r) { return; }
    var next = r.status === 'hired' ? 'submitted' : 'hired';
    try {
      await call('set_status', { id: id, status: next });
      r.status = next;
      render();
      if ($('#detailModal').classList.contains('open')) { openDetail(id); }
      toast(next === 'hired' ? r.name + ' 님을 입사확정으로 표시했습니다.' : '입사확정을 취소했습니다.');
    } catch (e) { toast(e.message || '변경하지 못했습니다.', 3000); }
  }

  async function setState(id, target) {
    var r = rowById(id);
    if (!r) { return; }
    var cur = stateOf(r);
    var next = target;
    if (next === 'hold' && cur === 'hold') { next = 'plan'; }   // ⏸️ 다시 누르면 해제
    if (next === cur) { toast('이미 ' + STATE_LABEL[cur] + ' 상태입니다.'); return; }
    var labels = { plan: '입사예정', edu_plan: '취합완료(교육예정)', edu_ing: '교육 중', edu_cancel: '교육 취소', working: '입사확정(근무중)', hold: '입사보류', resigned: '퇴사' };
    try {
      if (next === 'resigned') {
        var td = todayISO();
        if (!confirm(r.name + ' 님을 퇴사 처리할까요?\n\n· 퇴사일자를 오늘(' + td + ')로 저장합니다.')) { return; }
        var d2 = await call('set_status', { id: id, status: 'resigned' });
        var p2 = (d2 && d2.patch) || {};
        r.status = 'resigned';
        r.resign_date = ('resign_date' in p2) ? (p2.resign_date || '') : (r.resign_date || td);
        if ('resigned_at' in p2) { r.resigned_at = p2.resigned_at || ''; }
      } else {
        if (next === 'edu_cancel' && !confirm(r.name + ' 님을 교육 취소로 바꿀까요?\n\n· 서류는 지우지 않고 그대로 보관합니다.\n· 인원은 [교육] 탭에 남고 메인 앱 교육 인원에서 빠집니다.')) { return; }
        var status = ST_DB[next] || 'submitted';
        await call('set_status', { id: id, status: status });
        r.status = status;
        r.resigned_at = '';
        // 퇴사일자가 남아 있으면 목록에서는 계속 퇴사로 보이므로 같이 지운다
        if (String(r.resign_date || '').trim()) {
          await call('update_meta', { id: id, meta: { resign_date: '' } });
          r.resign_date = '';
        }
      }
      render();
      openDetail(id);
      toast(r.name + ' 님 상태를 ' + labels[next] + '로 바꿨습니다.');
    } catch (e) {
      toast(e.message || '상태를 바꾸지 못했습니다.', 3200);
    }
  }

  async function setArchived(rows, on) {
    if (!rows.length) { return; }
    var names = rows.map(function (r) { return r.name; }).join(', ');
    var ask = on
      ? '취합완료로 옮길까요?\n\n대상: ' + names + '\n\n· [취합완료] 탭으로 이동합니다. 서류는 그대로 보관됩니다.'
      : '진행중으로 되돌릴까요?\n\n대상: ' + names;
    if (!confirm(ask)) { return; }
    try {
      // 취합완료 = 서류접수완료 이므로 상태도 입사예정(submitted)으로 맞춤춥니다 (v10)
      if (on) {
        for (var i = 0; i < rows.length; i++) {
          if (rows[i].status !== 'submitted') {
            await call('set_status', { id: rows[i].id, status: 'submitted' });
            rows[i].status = 'submitted';
          }
        }
      }
      var d = await call(on ? 'archive' : 'unarchive', { ids: rows.map(function (r) { return r.id; }) });
      var n = (d.results || []).filter(function (x) { return x.ok; }).length;
      S.sel = {};
      await refresh(true);
      toast((on ? '취합완료로 옮겼습니다' : '진행중으로 복구했습니다') + ' (' + n + '명)');
    } catch (e) {
      toast(e.message || '변경하지 못했습니다.', 3200);
    }
  }

  async function deleteRows(rows, askText) {
    if (!rows.length) { return; }
    var names = rows.map(function (r) { return r.name; }).join(', ');
    if (askText) {
      if (!confirm(askText + '\n\n대상: ' + names + '\n· 제출된 서류 파일과 기록이 함께 영구 삭제됩니다.')) { render(); return; }
    } else {
      var ask = '입사 취소 처리합니다.\n\n대상: ' + names + '\n\n· 제출된 서류 파일과 제출 기록이 모두 영구 삭제됩니다.\n· 되돌릴 수 없습니다.\n\n계속할까요?';
      if (!confirm(ask)) { return; }
      if (!confirm('마지막 확인입니다. ' + rows.length + '명의 서류를 정말 영구 삭제할까요?')) { return; }
    }
    try {
      var d = await call('delete_cancel', { ids: rows.map(function (r) { return r.id; }) });
      var doneIds = {};
      (d.results || []).forEach(function (x) { if (x.deleted) { doneIds[x.id] = true; } });
      S.rows = S.rows.filter(function (r) { return !doneIds[r.id]; });
      S.irisMiss = (S.irisMiss || []).filter(function (x) { return !doneIds[x.id]; });
      S.sel = {};
      render();
      if ($('#detailModal').classList.contains('open') && doneIds[S.detailId]) { closeModal('detailModal'); S.detailId = null; }
      toast(Object.keys(doneIds).length + '명의 서류와 기록을 삭제했습니다.');
    } catch (e) {
      toast(e.message || '삭제하지 못했습니다.', 3600);
    }
  }

  /* ---------------- 외주 업체 추가 ---------------- */
  async function addVendor() {
    var raw = prompt('추가할 외주 업체 이름을 적어 주세요.\n예) 세보, OO업체');
    if (raw === null) { return; }
    var name = String(raw).replace(/\s+/g, ' ').trim();
    if (!name) { toast('업체 이름을 입력해 주세요.'); return; }
    try {
      var d = await call('add_vendor', { vendor: name });
      S.vendors = Array.isArray(d.vendors) ? d.vendors : S.vendors;
      render();
      toast('업체 "' + name + '"을(를) 추가했습니다. 상세·직접추가 선택지에도 나옵니다.', 3200);
    } catch (e) {
      toast(e.message || '업체를 추가하지 못했습니다.', 3200);
    }
  }

  /* ---------------- 이벤트 ---------------- */
  $('#loginBtn').addEventListener('click', login);
  $('#ac').addEventListener('keydown', function (e) { if (e.key === 'Enter') { login(); } });
  $('#ap').addEventListener('input', function () { this.value = fmtPhone(this.value); });
  $('#logoutBtn').addEventListener('click', logout);
  $('#btnRefresh').addEventListener('click', function () { refresh(false); });
  $('#q').addEventListener('input', function () { S.q = this.value; render(); });
  /* 날짜 정렬 (v10) — 헤더 클릭 · 모바일 드롭다운 */
  $$('.tbl thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () { cycleSort(th.getAttribute('data-sort')); });
  });
  var ssort = $('#sortSel');
  if (ssort) {
    ssort.addEventListener('change', function () {
      var v = this.value;
      if (!v) { S.sort = { key: '', dir: 0 }; } else {
        var p = v.split(':');
        S.sort = { key: p[0], dir: Number(p[1]) || 1 };
      }
      render();
    });
  }
  /* 날짜만 골라 보기 (v10) */
  var dff = $('#dfField');
  if (dff) { dff.addEventListener('change', function () { S.dateField = this.value; render(); }); }
  var dfd = $('#dfDate');
  if (dfd) { dfd.addEventListener('change', function () { S.dateVal = this.value; render(); }); }
  var dfc = $('#dfClear');
  if (dfc) {
    dfc.addEventListener('click', function () {
      S.dateField = ''; S.dateVal = '';
      if (dff) { dff.value = ''; }
      if (dfd) { dfd.value = ''; }
      render();
    });
  }
  $('#chkAll').addEventListener('change', function () {
    var on = this.checked;
    filtered().forEach(function (r) { if (on) { S.sel[r.id] = true; } else { delete S.sel[r.id]; } });
    render();
  });
  /* [선택한 인원 처리 ▾] — 고르면 확인 후 바로 실행, 선택은 자동 해제 (v9) */
  $('#bulkSel').addEventListener('change', function () {
    var v = this.value;
    this.selectedIndex = 0;
    if (!v) { syncBulk(); return; }
    runBulk(v);
  });

  $('#list').addEventListener('click', function (e) {
    var t = e.target;
    var ve = t.closest('[data-vendor-edit]');
    if (ve) {
      e.stopPropagation(); e.preventDefault();
      openVendorEditor(ve.getAttribute('data-vendor-edit'));
      return;
    }
    var he = t.closest('[data-hire-edit]');
    if (he) {
      e.stopPropagation(); e.preventDefault();
      openHireEditor(he.getAttribute('data-hire-edit'));
      return;
    }
    var hc = t.closest('[data-hire-clear]');
    if (hc) {
      e.stopPropagation(); e.preventDefault();
      saveHire(hc.getAttribute('data-hire-clear'), '');
      return;
    }
    var ie = t.closest('[data-iris-edit]');
    if (ie) {
      e.stopPropagation(); e.preventDefault();
      openIrisEditor(ie.getAttribute('data-iris-edit'));
      return;
    }
    var ic = t.closest('[data-iris-clear]');
    if (ic) {
      e.stopPropagation(); e.preventDefault();
      saveIris(ic.getAttribute('data-iris-clear'), '');
      return;
    }
    var re = t.closest('[data-resign-edit]');
    if (re) {
      e.stopPropagation(); e.preventDefault();
      openResignEditor(re.getAttribute('data-resign-edit'));
      return;
    }
    var rc = t.closest('[data-resign-clear]');
    if (rc) {
      e.stopPropagation(); e.preventDefault();
      saveResign(rc.getAttribute('data-resign-clear'), '');
      return;
    }
    var se = t.closest('[data-st-edit]');
    if (se) {
      e.stopPropagation(); e.preventDefault();
      openStateEditor(se.getAttribute('data-st-edit'));
      return;
    }
    var we = t.closest('[data-wage-edit]');
    if (we) {
      e.stopPropagation(); e.preventDefault();
      openWageEditor(we.getAttribute('data-wage-edit'));
      return;
    }
    var ws = t.closest('[data-wage-save]');
    if (ws) {
      e.stopPropagation(); e.preventDefault();
      var wid = ws.getAttribute('data-wage-save');
      var win = $('[data-wage-sel="' + wid + '"]');
      saveWage(wid, win ? win.value : '');
      return;
    }
    var wx = t.closest('[data-wage-cancel]');
    if (wx) { e.stopPropagation(); e.preventDefault(); render(); return; }
    var chk = t.closest('[data-check]');
    if (chk) {
      e.stopPropagation();
      var id = chk.getAttribute('data-check');
      if (chk.checked) { S.sel[id] = true; } else { delete S.sel[id]; }
      var row = chk.closest('tr');
      if (row) { row.classList.toggle('sel', !!S.sel[id]); }
      syncBulk();
      return;
    }
    var det = t.closest('[data-detail]');
    if (det) { e.stopPropagation(); openDetail(det.getAttribute('data-detail')); return; }
    var st = t.closest('[data-status]');
    if (st) { e.stopPropagation(); toggleStatus(st.getAttribute('data-status')); return; }
    var del = t.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      var r = rowById(del.getAttribute('data-del'));
      if (r) { deleteRows([r]); }
    }
  });

  /* 목록에서 바로 고치기 — 업체(select) · 입사일자(date) (v9) */
  $('#list').addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) { return; }
    e.stopPropagation();
    var vs = t.getAttribute('data-vendor-sel');
    if (vs) { saveVendor(vs, t.value); return; }
    var hs = t.getAttribute('data-hire-sel');
    if (hs) { saveHire(hs, t.value); return; }
    var is = t.getAttribute('data-iris-sel');
    if (is) { saveIris(is, t.value); return; }
    var rs = t.getAttribute('data-resign-sel');
    if (rs) { saveResign(rs, t.value); return; }
    var ss = t.getAttribute('data-st-sel');
    if (ss) { applyState(ss, t.value); return; }
  });
  $('#list').addEventListener('keydown', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) { return; }
    var vs = t.getAttribute('data-vendor-sel');
    var hs = t.getAttribute('data-hire-sel');
    var is = t.getAttribute('data-iris-sel');
    var rs = t.getAttribute('data-resign-sel');
    var ss = t.getAttribute('data-st-sel');
    var ws = t.getAttribute('data-wage-sel');
    if (!vs && !hs && !is && !rs && !ss && !ws) { return; }
    if (e.key === 'Escape') { e.preventDefault(); render(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (vs) { saveVendor(vs, t.value); }
      else if (hs) { saveHire(hs, t.value); }
      else if (is) { saveIris(is, t.value); }
      else if (rs) { saveResign(rs, t.value); }
      else if (ss) { applyState(ss, t.value); }
      else { saveWage(ws, t.value); }
    }
  });
  /* 그냥 닫으면 저장하지 않고 원래 값으로 돌린다 */
  $('#list').addEventListener('blur', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) { return; }
    if (!t.getAttribute('data-vendor-sel') && !t.getAttribute('data-hire-sel')
      && !t.getAttribute('data-iris-sel') && !t.getAttribute('data-resign-sel')
      && !t.getAttribute('data-st-sel') && !t.getAttribute('data-wage-sel')) { return; }
    setTimeout(function () {
      var a = document.activeElement;
      if (a && (a.getAttribute('data-vendor-sel') || a.getAttribute('data-hire-sel') || a.getAttribute('data-iris-sel')
        || a.getAttribute('data-resign-sel') || a.getAttribute('data-st-sel') || a.getAttribute('data-wage-sel')
        || (a.closest && a.closest('.dinline,.winline')))) { return; }
      if (document.querySelector('[data-vendor-sel],[data-hire-sel],[data-iris-sel],[data-resign-sel],[data-st-sel],[data-wage-sel]')) { render(); }
    }, 220);
  }, true);

  $('#btnExcel').addEventListener('click', function () {
    var rows = targets();
    toast(rows.length + '명 엑셀을 만드는 중…', 3000);
    exportExcel(rows).catch(function (e) { toast((e && e.message) || '엑셀을 만들지 못했습니다.', 3600); });
  });
  $('#btnP5').addEventListener('click', function () {
    exportP5().catch(function (e) { toast((e && e.message) || 'P5 PH1 명단 엑셀을 만들지 못했습니다.', 3600); });
  });
  /* [📦 서류 ZIP] — 누르면 묶는 방법을 먼저 고른다 (사람별 / 서류 종류별) */
  $('#btnZip').addEventListener('click', function () {
    var rows = targets();
    if (!rows.length) { toast('내보낼 인원이 없습니다.'); return; }
    S.zipRows = rows;
    var sub = $('#zipChoiceSub');
    if (sub) {
      var files = rows.reduce(function (n, r) {
        return n + Object.keys(filesOf(r)).reduce(function (m, k) { return m + (filesOf(r)[k] || []).length; }, 0);
      }, 0);
      sub.innerHTML = '<b>' + rows.length + '명 · 서류 ' + files + '개</b>를 내려받습니다.<br>어떤 폴더로 묶을까요?';
    }
    openModal('zipChoiceModal');
  });
  $$('#zipChoiceModal [data-zipgroup]').forEach(function (b) {
    b.addEventListener('click', function () {
      var g = b.getAttribute('data-zipgroup') === 'type' ? 'type' : 'person';
      var rows = S.zipRows || [];
      S.zipRows = null;
      closeModal('zipChoiceModal');
      if (!rows.length) { return; }
      exportZip(rows, g).catch(function (e) { toast((e && e.message) || 'ZIP을 만들지 못했습니다.', 3600); });
    });
  });
  $$('#tabs .tab').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-tab');
      S.tab = ['active', 'archived', 'edu', 'hold', 'hired', 'all', 'resigned'].indexOf(t) >= 0 ? t : 'active';
      S.sel = {};
      $$('#tabs .tab').forEach(function (x) { x.classList.toggle('on', x === b); });
      render();
    });
  });
  $('#filterPanel').addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) { return; }
    if (t.getAttribute('data-fst')) { S.fStatus[t.getAttribute('data-fst')] = t.checked; }
    else if (t.getAttribute('data-fgd')) { S.fGender[t.getAttribute('data-fgd')] = t.checked; }
    else if (t.getAttribute('data-fvd')) { S.fVendor[t.getAttribute('data-fvd')] = t.checked; }
    else { return; }
    render();
  });
  $('#btnAddVendor').addEventListener('click', addVendor);
  $('#irisToggle').addEventListener('click', function () { IRIS_OPEN = !IRIS_OPEN; renderIris(); });
  $('#irisPanel').addEventListener('click', function (e) {
    var it = e.target.closest('[data-iri-detail]');
    if (it) { e.preventDefault(); openDetail(it.getAttribute('data-iri-detail')); }
  });
  $('#btnAdd').addEventListener('click', openAdd);
  $('#m_save').addEventListener('click', saveAdd);
  $('#m_job').addEventListener('change', function () { jobCustomToggle('#addModal'); });
  $('#m_phone').addEventListener('input', function () { this.value = fmtPhone(this.value); });
  $('#m_emergency_phone').addEventListener('input', function () { this.value = fmtPhone(this.value); });
  $('#m_rrn').addEventListener('input', function () {
    var d = this.value.replace(/\D/g, '').slice(0, 13);
    this.value = d.length > 6 ? d.slice(0, 6) + '-' + d.slice(6) : d;
  });
  $('#detailBody').addEventListener('click', function (e) {
    var ms = e.target.closest('[data-metasave]');
    if (ms) { e.preventDefault(); saveMeta(S.detailId); return; }
    var cp = e.target.closest('[data-copyportal]');
    if (cp) {
      e.preventDefault();
      var rr = rowById(S.detailId);
      var pk = cp.getAttribute('data-copyportal');
      copyText(pk === 'portal_pw' ? String((rr && rr.portal_pw) || '') : String((rr && rr.portal_id) || ''));
      return;
    }
    var spw = e.target.closest('[data-showpw]');
    if (spw) {
      e.preventDefault();
      var pwInp = $('#detailBody [data-meta="portal_pw"]');
      if (pwInp) {
        pwInp.type = pwInp.type === 'password' ? 'text' : 'password';
        spw.textContent = pwInp.type === 'password' ? '보기' : '숨기기';
      }
      return;
    }
    var ss = e.target.closest('[data-setstate]');
    if (ss) { e.preventDefault(); setState(S.detailId, ss.getAttribute('data-setstate')); return; }
    var qb = e.target.closest('[data-qual]');
    if (qb) { e.preventDefault(); toggleQual(S.detailId, qb.getAttribute('data-qual')); return; }
    var sc = e.target.closest('[data-stcancel]');
    if (sc) { e.preventDefault(); applyState(S.detailId, 'cancel'); return; }
    var na = e.target.closest('[data-noteadd]');
    if (na) { e.preventDefault(); addNote(S.detailId); return; }
    var nd = e.target.closest('[data-ndel]');
    if (nd) { e.preventDefault(); delNote(S.detailId, Number(nd.getAttribute('data-ndel'))); return; }
    var ed = e.target.closest('[data-fedit]');
    if (ed) {
      e.preventDefault();
      var key = S.detailId + ':' + ed.getAttribute('data-fedit');
      EDIT.key = (EDIT.key === key) ? '' : key;
      openDetail(S.detailId);
      return;
    }
    var sv = e.target.closest('[data-fsave]');
    if (sv) {
      e.preventDefault();
      var form = sv.closest('.feditform');
      if (form) { saveFileEdit(S.detailId, form.getAttribute('data-fidx')); }
      return;
    }
    var cx = e.target.closest('[data-fcancel]');
    if (cx) { e.preventDefault(); EDIT.key = ''; openDetail(S.detailId); return; }

    var fv = e.target.closest('[data-fview]');
    if (fv) { e.preventDefault(); openView(S.detailId, Number(fv.getAttribute('data-fview'))); return; }
    var uh = e.target.closest('[data-uphealth]');
    if (uh) {
      e.preventDefault();
      var hi = $('#upHealthIn');
      if (hi) { hi.value = ''; hi.click(); }
      return;
    }
    var uo = e.target.closest('[data-upother]');
    if (uo) {
      e.preventDefault();
      var f0 = $('#upOtherForm');
      if (f0) { f0.classList.toggle('hide'); }
      return;
    }
    var up = e.target.closest('[data-uppick]');
    if (up) {
      e.preventDefault();
      var oi = $('#upOtherIn');
      if (oi) { oi.value = ''; oi.click(); }
      return;
    }
    var ud = e.target.closest('[data-updel]');
    if (ud) {
      e.preventDefault();
      var di = Number(ud.getAttribute('data-updel'));
      UP.items.splice(di, 1);
      renderUpList();
      return;
    }
    if (e.target.closest('[data-upgo]')) { e.preventDefault(); uploadPending(); return; }

    var a = e.target.closest('[data-dl]');
    if (a) {
      e.preventDefault();
      var it = [{ id: a.getAttribute('data-id'), path: a.getAttribute('data-dl'), name: a.getAttribute('data-dlname') }];
      downloadSigned(it, a.getAttribute('data-dlname')).catch(function (err) { toast(err.message || '내려받지 못했습니다.', 3200); });
      return;
    }
    var all = e.target.closest('[data-dlall]');
    if (all) {
      var r = rowById(all.getAttribute('data-dlall'));
      if (r) { exportZip([r], 'person').catch(function (err) { toast(err.message || '실패', 3200); }); }
      return;
    }
    var st = e.target.closest('[data-status]');
    if (st) { toggleStatus(st.getAttribute('data-status')); }
  });

  $$('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target.classList.contains('bg')) { closeModal(m.id); }
    });
  });

  // 특이사항 입력칸에서 Enter → 바로 추가
  $('#detailBody').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'noteInput') {
      e.preventDefault();
      addNote(S.detailId);
    }
  });

  /* 비상연락망 번호 — 상세에서 숫자만 적어도 010-1234-5678 로 자동 (v25) */
  $('#detailBody').addEventListener('input', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-meta') === 'emergency_phone') {
      var v = fmtPhone(t.value);
      if (t.value !== v) { t.value = v; }
    }
  });

  /* 서류 추가 — 파일 선택 · 검진일자/종류 수정 */
  $('#detailBody').addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) { return; }
    if (t.id === 'upHealthIn') {
      var hf = Array.prototype.slice.call(t.files || []);
      if (hf.length) { addPending('health', hf); }
      t.value = '';
      return;
    }
    if (t.id === 'upOtherIn') {
      var of = Array.prototype.slice.call(t.files || []);
      var sel = $('#upType');
      if (of.length) { addPending((sel && sel.value) || 'idcard', of); }
      t.value = '';
      return;
    }
    var fld = t.getAttribute('data-upfield');
    var uk = t.getAttribute('data-upkind');
    if (uk) {
      var ui = Number(uk);
      var ci = UP.items[ui];
      if (ci) { ci.docKind = String(t.value || ''); renderUpList(); }
      return;
    }
    if (fld) {
      var i = Number(t.getAttribute('data-i'));
      var item = UP.items[i];
      if (!item) { return; }
      if (fld === 'date') { item.date = String(t.value || ''); }
      if (fld === 'type') { item.typeSel = String(t.value || ''); }
      renderUpList();
    }
  });

  /* 👁️ 보기 모달 — 닫을 때 PDF 캔버스 비우기 */
  (function () {
    var vm = document.getElementById('viewModal');
    if (!vm) { return; }
    var clear = function () {
      var b = document.getElementById('viewBody');
      if (b) { b.innerHTML = ''; }
    };
    vm.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target.classList.contains('bg')) { clear(); }
    });
  })();

  /* ---------------- 시작 ----------------
     v21: localStorage 의 24시간 토큰이 살아 있으면 암호를 묻지 않고 바로 목록을 연다.
       · 토큰이 없거나 24시간이 지났으면 로그인 화면 그대로
       · 서버가 거절(401/403)하면 저장소를 비우고 로그인 화면으로 돌아간다 */
  (function boot() {
    try { sessionStorage.removeItem(LEGACY_KEY); } catch (e) {}   // v20 이하가 남긴 암호 원문 청소
    setInterval(function () { if (S.auth && !S.busy && !document.hidden) { refresh(true); } }, 60000);

    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || !saved.token) { return; }
    if (!tokenAlive(saved)) { clearSession(); return; }          // 24시간 지났다 → 로그인 화면

    S.auth = {
      token: String(saved.token),
      exp: Number(saved.exp) || 0,
      name: saved.name || '',
      phone: saved.phone || ''
    };
    if (saved.name) { $('#an').value = saved.name; }
    if (saved.phone) { $('#ap').value = fmtPhone(saved.phone); }
    var btn = $('#loginBtn');
    btn.disabled = true; btn.textContent = '자동 로그인 확인 중…';

    call('list').then(function (d) {
      S.rows = d.rows || [];
      S.vendors = Array.isArray(d.vendors) ? d.vendors : [];
      S.irisMiss = Array.isArray(d.unregistered_iris) ? d.unregistered_iris : [];
      showAdmin();
    }).catch(function (e) {
      clearSession();
      $('#an').value = ''; $('#ap').value = '';
      if (e && e.auth) {
        toast('로그인이 만료되었습니다. 다시 로그인해 주세요.', 3200);
      } else {
        toast((e && e.message) || '목록을 불러오지 못했습니다.', 3200);
      }
    }).then(function () {
      btn.disabled = false; btn.textContent = '들어가기';
    });
  })();
})();
