/* =========================================================
   휴대폰 문자 본인인증 (OTP) — 첫 화면 게이트
   · 이름 + 전화번호 → [인증번호 받기] → 6자리 입력 → [인증 확인]
   · 인증되면 서류 작성 폼이 열리고, 성명·휴대폰번호는 잠긴다(readOnly)
   · 맨 아래 [관리자로 로그인하기] 는 문자 인증 없이 관리자 암호로 바로 이동
   · v13 (2026-11-30): 이미 제출한 서류가 있으면 인증 직후 불러와서 폼에 채운다(본인 수정).
     · 인증 확인 응답의 existing 을 submit.v15.js 에 넘긴다 (window.OB_OTP.existing() + ob:existing 이벤트)
     · 새로고침하면 token 으로 action 'load' 를 불러 다시 채운다 (sessionStorage 에 개인정보를 담지 않는다)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var AUTH_KEY = 'sebo_admin_session_v2';     // admin.html 과 같은 키 (v21: 24시간 토큰 · localStorage)
  var LEGACY_KEY = 'sebo_admin_auth_v1';      // v20 이하가 암호 원문을 담던 sessionStorage 자리
  var OTP_KEY = 'sebo_otp_v1';                // 새로고침해도 문자를 다시 받지 않도록(탭 세션 동안만)
  var CODE_SEC = 300;                       // 5분

  var S = {
    name: '', phone: '', token: '',
    verified: false, sending: false, verifying: false,
    existing: null, phoneTaken: false, loading: false,
    timer: null, left: 0, resendLeft: 0, resendTimer: null
  };

  function toast(msg, ms) {
    var el = $('#toast');
    if (!el) { return; }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }

  function digitsOnly(s, max) {
    var v = String(s || '').replace(/\D/g, '');
    return max ? v.slice(0, max) : v;
  }

  function fmtPhone(v) {
    var d = digitsOnly(v, 11);
    if (d.length < 4) { return d; }
    if (d.length < 8) { return d.slice(0, 3) + '-' + d.slice(3); }
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(d.length - 4);
  }

  function phoneOk(d) {
    if (!d) { return false; }
    if (d.indexOf('010') === 0) { return d.length === 11; }   // 010 은 11자리
    return d.length >= 10;
  }

  function showErr(el, msg) {
    if (!el) { return; }
    if (!msg) { el.textContent = ''; el.classList.add('hide'); return; }
    el.textContent = msg;
    el.classList.remove('hide');
  }

  function busy(btn, on, text) {
    if (!btn) { return; }
    if (on) {
      btn._label = btn._label || btn.textContent;
      btn.disabled = true;
      if (text) { btn.textContent = text; }
    } else {
      btn.disabled = false;
      btn.textContent = btn._label || btn.textContent;
    }
  }

  /* ---------------- 네트워크 오류 한글 안내 (2026-12-04) ----------------
     휴대폰이 잠깐 끊기면 브라우저는 "Failed to fetch" 같은 영어 문장을 던진다. 그대로
     보여 주면 신규자가 무슨 일인지 알 수 없어 한글 안내로 바꾼다.
     · 조회(load)는 그대로 다시 보내도 되므로 0.8초 간격으로 2번까지 재시도
     · 문자 발송·인증번호 확인은 두 번 보내면 안 되므로(문자 중복·코드 소모) 재시도하지 않는다 */
  function isNetErr(e) {
    if (!e) { return false; }
    if (e.net === true) { return true; }
    var name = String(e.name || '');
    if (name === 'TypeError' || name === 'AbortError' || name === 'TimeoutError') { return true; }
    return /failed to fetch|load failed|networkerror|network error|network request failed|fetch failed|internet connection|timed out|timeout|offline/i.test(String(e.message || e));
  }

  function netMsg(action) {
    if (action === 'send') { return '인터넷 연결이 불안정해 인증번호를 보내지 못했어요. 와이파이·데이터 확인 후 다시 눌러 주세요.'; }
    return '인터넷 연결이 불안정해 확인하지 못했어요. 와이파이·데이터 확인 후 다시 시도해 주세요.';
  }

  async function call(action, payload) {
    var tries = action === 'load' ? 2 : 0;
    var res = null;
    for (var i = 0; i <= tries; i++) {
      if (i > 0) { await new Promise(function (r) { setTimeout(r, 800); }); }
      try {
        res = await fetch(CFG.url + CFG.otpFn, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: CFG.anon,
            Authorization: 'Bearer ' + CFG.anon
          },
          body: JSON.stringify(Object.assign({ action: action }, payload || {}))
        });
        if (res.status >= 500 && i < tries) { res = null; continue; }
        break;
      } catch (e) {
        if (!isNetErr(e)) { throw e; }
        res = null;
        if (i === tries) { throw Object.assign(new Error(netMsg(action)), { net: true }); }
      }
    }
    if (!res) { throw Object.assign(new Error(netMsg(action)), { net: true }); }
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok || !data || data.ok !== true) {
      var why = (data && data.error) || (res.status >= 500
        ? '서버가 잠시 불안정해 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
        : ('요청에 실패했어요. (' + res.status + ')'));
      var err = new Error(why);
      err.data = data || {};
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- 이미 제출한 서류 전달 ----------
     verify / load 로 받은 existing 을 제출 폼(submit.v15.js)에 넘긴다.
     · 폼이 아직 준비 전이면 submit 쪽이 window.OB_OTP.existing() 으로 직접 읽는다. */
  function applyExisting(ex, phoneTaken) {
    S.existing = ex || null;
    S.phoneTaken = !!phoneTaken;
    var bar = $('#otpExistingNotice');
    if (bar) { bar.remove(); }
    if (S.phoneTaken) {
      showTakenNotice();
    }
    try {
      document.dispatchEvent(new CustomEvent('ob:existing', { detail: { existing: S.existing, phoneTaken: S.phoneTaken } }));
    } catch (e) { /* 무시 */ }
  }

  // 같은 번호로 다른 이름의 서류가 이미 있을 때 — 내용은 보여 주지 않고 안내만
  function showTakenNotice() {
    var host = $('#formArea');
    if (!host) { return; }
    var el = document.createElement('div');
    el.id = 'otpExistingNotice';
    el.style.cssText = 'margin:0 0 12px;padding:11px 13px;border-radius:12px;background:#FFF8E6;border:1.5px solid #F2D48A;color:#8A5A00;font-size:12.5px;line-height:1.6;font-weight:700';
    el.innerHTML = '⚠️ 인증한 번호로 <b>다른 이름</b>의 서류가 이미 접수되어 있습니다.<br>'
      + '불러오지 못했습니다. 이름을 확인하시거나 담당자(박서하 010-9886-2959)에게 연락해 주세요.';
    var first = host.querySelector('.card');
    if (first) { host.insertBefore(el, first); } else { host.appendChild(el); }
  }

  // 수정을 마쳤으면 이 탭의 인증 기록을 지운다 → 새로고침하면 본인인증 화면부터 (서버 401 왕복 없이)
  function forgetToken() {
    try { sessionStorage.removeItem(OTP_KEY); } catch (e) { /* 무시 */ }
  }

  async function loadExisting() {
    if (!S.token || S.loading) { return; }
    S.loading = true;
    try {
      var d = await call('load', { token: S.token });
      applyExisting(d.existing || null, false);   // 새로 제출하는 사람은 null 이 정상
    } catch (e) {
      // 토큰이 만료됐거나 이미 수정에 쓰였으면 → 다시 인증하게 첫 화면으로 돌린다
      if (e && e.status === 401) { resetToGate('본인인증 시간이 지났습니다. 문자 인증을 다시 해 주세요.'); }
    } finally {
      S.loading = false;
    }
  }

  // 인증이 풀렸을 때 — 폼을 닫고 첫 화면으로
  function resetToGate(msg) {
    try { sessionStorage.removeItem(OTP_KEY); } catch (e) { /* 무시 */ }
    S.verified = false;
    S.token = '';
    S.existing = null;
    var gate = $('#gateArea'), form = $('#formArea'), bar = $('#submitbar');
    if (gate) { gate.classList.remove('hide'); }
    if (form) { form.classList.add('hide'); }
    if (bar) { bar.classList.add('hide'); }
    showSendButton(true);
    if (msg) { showErr($('#otpErr'), msg); }
  }

  /* ---------- 인증번호 입력칸 타이머 ---------- */
  function stopTimer() {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
  }

  function paintTimer() {
    var el = $('#otpTimer');
    if (!el) { return; }
    var m = Math.floor(Math.max(0, S.left) / 60);
    var s = Math.max(0, S.left) % 60;
    el.textContent = m + ':' + (s < 10 ? '0' : '') + s;
    el.classList.toggle('out', S.left <= 0);
  }

  function startTimer(sec) {
    stopTimer();
    S.left = sec;
    paintTimer();
    S.timer = setInterval(function () {
      S.left -= 1;
      paintTimer();
      if (S.left <= 0) {
        stopTimer();
        var hint = $('#otpHint');
        if (hint) { hint.textContent = '입력 시간이 지났습니다. [다시 받기]를 눌러 새 인증번호를 받아 주세요.'; }
      }
    }, 1000);
  }

  function showSendButton(on) {
    var btn = $('#otpSendBtn');
    if (!btn) { return; }
    btn.classList.toggle('hide', !on);
    if (on) { btn.disabled = false; btn.textContent = '인증번호 받기'; }
  }

  /* 번호·이름을 고치면 이미 받은 인증번호는 무효 → 칸을 닫고 다시 받게 한다 */
  function resetCodeBox() {
    var box = $('#otpCodeBox');
    if (!box || box.classList.contains('hide')) { return; }
    box.classList.add('hide');
    var code = $('#otpCode');
    if (code) { code.value = ''; }
    stopTimer();
    showSendButton(true);
  }

  /* ---------- 재발송 대기(60초) ---------- */
  function startResendWait(sec) {
    var btn = $('#otpResendBtn');
    if (!btn || sec <= 0) { return; }
    S.resendLeft = sec;
    btn.disabled = true;
    btn.textContent = '다시 받기 (' + sec + '초)';
    clearInterval(S.resendTimer);
    S.resendTimer = setInterval(function () {
      S.resendLeft -= 1;
      if (S.resendLeft <= 0) {
        clearInterval(S.resendTimer);
        S.resendTimer = null;
        btn.disabled = false;
        btn.textContent = '다시 받기';
      } else {
        btn.textContent = '다시 받기 (' + S.resendLeft + '초)';
      }
    }, 1000);
  }

  /* ---------- 발송 ---------- */
  async function sendCode() {
    if (S.sending || S.verified) { return; }
    var nameEl = $('#vName'), phoneEl = $('#vPhone');
    var name = String(nameEl.value || '').replace(/\s+/g, ' ').trim();
    var phone = digitsOnly(phoneEl.value);
    showErr($('#otpErr'), '');

    if (!name) { showErr($('#otpErr'), '이름을 입력해 주세요.'); nameEl.focus(); return; }
    if (!phoneOk(phone)) { showErr($('#otpErr'), '전화번호를 정확히 입력해 주세요. (예: 010-1234-5678)'); phoneEl.focus(); return; }

    var btn = $('#otpSendBtn');
    S.sending = true;
    busy(btn, true, '보내는 중…');
    try {
      await call('send', { name: name, phone: phone });
      S.name = name;
      S.phone = phone;
      $('#otpCodeBox').classList.remove('hide');
      showSendButton(false);
      var hint = $('#otpHint');
      if (hint) { hint.textContent = fmtPhone(phone) + ' 로 인증번호를 보냈습니다. 문자로 받은 6자리 숫자를 입력해 주세요.'; }
      startTimer(CODE_SEC);
      startResendWait(60);
      var code = $('#otpCode');
      if (code) { code.focus(); }
      toast('인증번호를 보냈습니다. 문자를 확인해 주세요.');
    } catch (e) {
      showErr($('#otpErr'), e.message || '인증번호를 보내지 못했습니다.');
      if (e.data && e.data.retryAfter) { startResendWait(Number(e.data.retryAfter) || 0); }
    } finally {
      S.sending = false;
      busy(btn, false);
    }
  }

  /* ---------- 확인 ---------- */
  async function verifyCode() {
    if (S.verifying || S.verified) { return; }
    var codeEl = $('#otpCode');
    var code = digitsOnly(codeEl.value, 6);
    showErr($('#otpErr'), '');
    if (code.length !== 6) { showErr($('#otpErr'), '인증번호 6자리를 입력해 주세요.'); codeEl.focus(); return; }

    var btn = $('#otpVerifyBtn');
    S.verifying = true;
    busy(btn, true, '확인하는 중…');
    try {
      var d = await call('verify', { phone: S.phone || digitsOnly($('#vPhone').value), code: code });
      S.token = d.token;
      S.name = d.name || S.name;
      S.phone = digitsOnly(d.phone || S.phone);
      S.verified = true;
      stopTimer();
      try {
        sessionStorage.setItem(OTP_KEY, JSON.stringify({
          token: S.token, name: S.name, phone: S.phone,
          exp: Date.now() + 7200 * 1000
        }));
      } catch (e) { /* 무시 */ }
      openForm(true);
      applyExisting(d.existing || null, d.phone_taken);
      if (d.existing) {
        toast('이미 제출한 서류를 불러왔습니다. 바뀐 내용만 고쳐서 저장해 주세요.', 3600);
      } else {
        toast('본인인증이 완료되었습니다. 서류를 작성해 주세요.', 3200);
      }
    } catch (e) {
      showErr($('#otpErr'), e.message || '인증번호가 맞지 않습니다.');
      if (codeEl) { codeEl.focus(); codeEl.select && codeEl.select(); }
    } finally {
      S.verifying = false;
      busy(btn, false);
    }
  }

  /* ---------- 인증 완료 → 폼 열기 ---------- */
  function openForm(announce, guest) {
    var gate = $('#gateArea'), form = $('#formArea'), bar = $('#submitbar');
    if (gate) { gate.classList.add('hide'); }
    if (form) { form.classList.remove('hide'); }
    if (bar) { bar.classList.remove('hide'); }

    // 게스트 미리보기 — 필드를 잠그지 않고, 제출도 막는다 (submit.v12.js 가 window.GUEST_MODE 를 본다)
    if (guest) {
      window.GUEST_MODE = true;
      var badge = $('#guestBadge');
      if (badge) { badge.classList.remove('hide'); }
      document.body.classList.add('guest-mode');
      if (announce) { window.scrollTo({ top: 0, behavior: 'smooth' }); }
      return;
    }

    var nameEl = $('#name'), phoneEl = $('#phone');
    if (nameEl) {
      nameEl.value = S.name;
      nameEl.readOnly = true;
      nameEl.classList.add('locked');
      nameEl.setAttribute('title', '문자 인증으로 확인된 이름입니다.');
      try { nameEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 무시 */ }
    }
    if (phoneEl) {
      phoneEl.value = fmtPhone(S.phone);
      phoneEl.readOnly = true;
      phoneEl.classList.add('locked');
      phoneEl.setAttribute('title', '문자 인증으로 확인된 번호입니다.');
      try { phoneEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 무시 */ }
    }

    var bar2 = $('#verifiedBar');
    if (bar2) {
      bar2.classList.remove('hide');
      var who = $('#verifiedWho'), ph = $('#verifiedPhone');
      if (who) { who.textContent = S.name; }
      if (ph) { ph.textContent = fmtPhone(S.phone); }
    }
    if (announce) { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  /* ---------- 관리자 바로 로그인 ---------- */
  function openAdmin() {
    showErr($('#adminErr'), '');
    var m = $('#adminLoginModal');
    if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
    var n = $('#gAdminName');
    if (n) { setTimeout(function () { n.focus(); }, 80); }
  }

  function closeAdmin() {
    var m = $('#adminLoginModal');
    if (m) { m.classList.remove('open'); }
    if (!$('.modal.open')) { document.body.style.overflow = ''; }
  }

  async function adminLogin() {
    var name = String($('#gAdminName').value || '').trim();
    var phone = fmtPhone($('#gAdminPhone').value);
    var pass = $('#gAdminPass').value;
    var btn = $('#gAdminLogin');
    showErr($('#adminErr'), '');
    if (!name || !phone || !pass) {
      showErr($('#adminErr'), '이름·전화번호·관리자 암호를 모두 입력해 주세요.');
      return;
    }
    busy(btn, true, '확인하는 중…');
    try {
      var res = await fetch(CFG.url + CFG.adminFn, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: CFG.anon,
          Authorization: 'Bearer ' + CFG.anon
        },
        body: JSON.stringify({ action: 'login', name: name, phone: phone, passcode: pass })
      });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok || !data || data.ok !== true) {
        showErr($('#adminErr'), (data && data.error) || '관리자로 들어갈 수 없습니다.');
        return;
      }
      if (!data.admin_token) {
        showErr($('#adminErr'), '관리자 로그인 정보를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
        return;
      }
      // v21: 암호 원문 대신 서버가 서명한 24시간 토큰만 담는다
      try {
        localStorage.setItem(AUTH_KEY, JSON.stringify({
          token: String(data.admin_token),
          exp: Number(data.exp) || 0,
          name: data.admin_name || name,
          phone: data.admin_phone || phone
        }));
      } catch (e) { /* 무시 */ }
      try { sessionStorage.removeItem(LEGACY_KEY); } catch (e) { /* 무시 */ }
      location.href = 'admin.html';
    } catch (e) {
      showErr($('#adminErr'), '관리자 페이지에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      busy(btn, false);
    }
  }

  /* ---------- 게스트 모드 (암호 확인 후 전체 UI 미리보기) ---------- */
  function openGuest() {
    showErr($('#guestErr'), '');
    var inp = $('#gGuestPass');
    if (inp) { inp.value = ''; }
    var m = $('#guestModal');
    if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
    if (inp) { setTimeout(function () { inp.focus(); }, 80); }
  }

  function closeGuest() {
    var m = $('#guestModal');
    if (m) { m.classList.remove('open'); }
    if (!$('.modal.open')) { document.body.style.overflow = ''; }
  }

  async function guestEnter() {
    var inp = $('#gGuestPass');
    var pass = String((inp && inp.value) || '').trim();
    var btn = $('#gGuestEnter');
    showErr($('#guestErr'), '');
    if (!pass) { showErr($('#guestErr'), '암호를 입력해 주세요.'); if (inp) { inp.focus(); } return; }
    busy(btn, true, '확인하는 중…');
    try {
      var res = await fetch(CFG.url + CFG.otpFn, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: CFG.anon,
          Authorization: 'Bearer ' + CFG.anon
        },
        body: JSON.stringify({ action: 'guest', passcode: pass })
      });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok || !data || data.ok !== true) {
        showErr($('#guestErr'), (data && data.error) || '암호가 맞지 않습니다.');
        return;
      }
      closeGuest();
      openForm(true, true);
      toast('게스트 미리보기 모드입니다. 실제로 제출되지는 않습니다.', 3600);
    } catch (e) {
      showErr($('#guestErr'), '확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      busy(btn, false);
    }
  }

  /* ---------- 새로고침 복원 ---------- */
  function restore() {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(OTP_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || !saved.token || !saved.name || !saved.phone) { return false; }
    if (Number(saved.exp || 0) <= Date.now()) {
      try { sessionStorage.removeItem(OTP_KEY); } catch (e) { /* 무시 */ }
      return false;
    }
    S.token = saved.token;
    S.name = String(saved.name);
    S.phone = digitsOnly(saved.phone);
    S.verified = true;
    openForm(false);
    loadExisting();          // 새로고침해도 이미 제출한 서류를 다시 채운다 (v13)
    return true;
  }

  /* ---------- 연결 ---------- */
  var nameEl = $('#vName'), phoneEl = $('#vPhone');
  if (nameEl) {
    nameEl.addEventListener('input', function () { if (!S.verified) { resetCodeBox(); } });
    nameEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#vPhone').focus(); }
    });
  }
  if (phoneEl) {
    phoneEl.addEventListener('input', function () {
      this.value = fmtPhone(this.value);
      if (!S.verified) { resetCodeBox(); }
    });
    phoneEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); sendCode(); }
    });
  }
  var codeEl = $('#otpCode');
  if (codeEl) {
    codeEl.addEventListener('input', function () { this.value = digitsOnly(this.value, 6); });
    codeEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); verifyCode(); }
    });
  }
  var sendBtn = $('#otpSendBtn');
  if (sendBtn) { sendBtn.addEventListener('click', sendCode); }
  var resendBtn = $('#otpResendBtn');
  if (resendBtn) { resendBtn.addEventListener('click', sendCode); }
  var verifyBtn = $('#otpVerifyBtn');
  if (verifyBtn) { verifyBtn.addEventListener('click', verifyCode); }

  var adminBtn = $('#adminGateBtn');
  if (adminBtn) { adminBtn.addEventListener('click', openAdmin); }
  var guestBtn = $('#guestGateBtn');
  if (guestBtn) { guestBtn.addEventListener('click', openGuest); }
  ['#guestModal'].forEach(function (sel) {
    var m = $(sel);
    if (!m) { return; }
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target.classList.contains('bg')) { closeGuest(); }
    });
  });
  var guestEnterBtn = $('#gGuestEnter');
  if (guestEnterBtn) { guestEnterBtn.addEventListener('click', guestEnter); }
  var guestPass = $('#gGuestPass');
  if (guestPass) {
    guestPass.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guestEnter(); } });
  }
  ['#adminLoginModal'].forEach(function (sel) {
    var m = $(sel);
    if (!m) { return; }
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target.classList.contains('bg')) { closeAdmin(); }
    });
  });
  var adminLoginBtn = $('#gAdminLogin');
  if (adminLoginBtn) { adminLoginBtn.addEventListener('click', adminLogin); }
  var adminPass = $('#gAdminPass');
  if (adminPass) {
    adminPass.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); adminLogin(); } });
  }
  var adminPhone = $('#gAdminPhone');
  if (adminPhone) {
    adminPhone.addEventListener('input', function () { this.value = fmtPhone(this.value); });
  }

  /* 제출 쪽에서 토큰을 읽어 간다 */
  window.OB_OTP = {
    isVerified: function () { return S.verified; },
    token: function () { return S.token; },
    name: function () { return S.name; },
    phone: function () { return S.phone; },
    existing: function () { return S.existing; },
    phoneTaken: function () { return S.phoneTaken; },
    forget: forgetToken
  };

  restore();
})();
