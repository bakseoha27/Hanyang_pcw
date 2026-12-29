/* =========================================================
   중원 P4 PH2 신규자 서류 제출 — 폼 · 사진 편집 · 업로드 · 저장
   · v5 (2026-12-29): 사진 첨부가 안 된다는 제보로 보강 (중원)
     · file.type 이 비어 오거나 application/octet-stream 으로 오는 사진(카카오톡·안드로이드 인앱 등)도 확장자로 알아본다
     · 아이폰 HEIC/HEIF 사진: 브라우저가 못 열면 vendor/heic2any.min.js 로 JPG 변환 (증명사진 칸 포함)
     · 증명사진 칸도 HEIC 변환·오류 안내를 다른 칸과 같게 맞춘다
   · 문자 인증(otp.js)을 마친 뒤에만 제출할 수 있다 (window.JW_OTP)
   · 사진(신분증·건설기초이수증)은 여백 자동 자르기 · 흐릿함 확인 · 회전/자르기
   · 건강검진 PDF 는 PDF.js(exam.js)로 검진일자·종류 자동 인식
   ========================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    id: '', edit: null, hseq: 0,
    files: {},          // key -> { file, blob, ext, mime, existing, path, name, kind }
    health: [],
    uploaded: {},
    busy: false, submitted: false
  };

  /* ---------------- 공통 ---------------- */
  function toast(msg, ms) {
    var el = $('#toast');
    if (!el) { return; }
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
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(b.closest('.modal').id); });
  });

  function digitsOnly(s, max) {
    var v = String(s || '').replace(/\D/g, '');
    return max ? v.slice(0, max) : v;
  }
  function fmtRRN(v) {
    var d = digitsOnly(v, 13);
    return d.length > 6 ? d.slice(0, 6) + '-' + d.slice(6) : d;
  }
  function fmtPhone(v) {
    var d = digitsOnly(v, 11);
    if (d.length < 4) { return d; }
    if (d.length < 8) { return d.slice(0, 3) + '-' + d.slice(3); }
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(d.length - 4);
  }
  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\r\n\t]/g, '').replace(/\s+/g, ' ').trim();
  }
  function shortFile(n) {
    var s = String(n || '');
    return s.length > 24 ? s.slice(0, 22) + '…' : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function yyOf(date) { return String(date || '').replace(/-/g, '').slice(2, 8); }

  function val(sel) { var el = $(sel); return el ? String(el.value || '').trim() : ''; }
  function radio(name) { var el = $('input[name=' + name + ']:checked'); return el ? el.value : ''; }

  /* ---------------- 직종 · 용접사 ---------------- */
  function welderOn() {
    return radio('is_welder') === 'Y' || radio('job_role') === '용접공';
  }
  function syncWelder() {
    var on = welderOn();
    var sec = $('#welderSection');
    if (sec) { sec.classList.toggle('hide', !on); }
  }

  /* ---------------- TBM리더 · TL증 ---------------- */
  function syncDates() {
    var tbm = radio('tbm') === 'Y';
    var box = $('#tbmDateBox');
    if (box) { box.classList.toggle('hide', !tbm); }
  }
  function dateOrX(name, sel) {
    if (radio(name) === 'X') { return 'X'; }
    return val(sel) || '';
  }

  /* ---------------- 파일 행 ---------------- */
  var ALLOWED_IMG = /^image\//;
  var PDF = /\.pdf$/i;
  var SHEET = /\.(xlsx|xls)$/i;

  /* 2026-12-29 — 사진 첨부 보강 (v5)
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

  function setFileRow(key, file) {
    var row = $('[data-file="' + key + '"]');
    if (!row) { return; }
    var nameEl = row.querySelector('[data-name]');
    var thumb = row.querySelector('[data-thumb]');
    var st = state.files[key] || {};
    row.classList.add('done');
    row.classList.toggle('blurry', !!st.blur);
    var orig = String((file && file.name) || '');
    if (orig.length > 24) { orig = orig.slice(0, 22) + '…'; }
    nameEl.textContent = (st.blur ? '⚠️ 흐릿함 의심 · ' : '') + (orig ? '첨부 완료 ✓ ' + orig : '첨부 완료 ✓');
    var pick = row.querySelector('[data-pick]');
    if (pick) { pick.textContent = '변경'; }
    if (thumb) {
      // 작은 사진 미리보기만 남기고, 고르기 전에는 보이지 않게 한다
      // 이미 제출한 서류를 불러올 때는 Blob 이 아니라 이름만 있는 객체라 썸네일을 만들지 않는다
      // 미리보기 — 변환·편집한 JPG(blob)가 있으면 그것으로, 아니면 원본 사진으로 (HEIC 원본은 브라우저가 못 그려서 blob 사용)
      var tsrc = (st && st.blob && /^image\//.test(String(st.mime || ''))) ? st.blob : null;
      if (!tsrc && file && isImgFile(file) && !isHeicFile(file) && typeof Blob !== 'undefined' && file instanceof Blob) { tsrc = file; }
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
  $$('[data-default]').forEach(function (el) { el.setAttribute('data-default', el.textContent); });

  /* 사진 → JPG */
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
    if (window.__jwHeicLib) { return window.__jwHeicLib; }
    window.__jwHeicLib = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = HEIC_LIB_SRC;
      s.async = true;
      s.onload = function () {
        if (window.heic2any) { resolve(window.heic2any); }
        else { window.__jwHeicLib = null; reject(new Error('HEIC 변환 도구를 불러오지 못했어요.')); }
      };
      s.onerror = function () { window.__jwHeicLib = null; reject(new Error('HEIC 변환 도구를 불러오지 못했어요.')); };
      document.head.appendChild(s);
    });
    return window.__jwHeicLib;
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
  function isPdf(file) { return file.type === 'application/pdf' || PDF.test(file.name || ''); }
  function checkSize(file) {
    if (file.size > CFG.maxFileMB * 1048576) {
      alert('파일 용량이 너무 큽니다.\n한 파일은 ' + CFG.maxFileMB + 'MB까지 올릴 수 있어요.\n(' + file.name + ' · ' + (file.size / 1048576).toFixed(1) + 'MB)');
      return false;
    }
    return true;
  }

  var EDIT_KEYS = { idcard: '신분증', edu: '건설기초이수증' };
  var PDF_KEYS = { opinion: '소견서' };
  var PHOTO_OR_PDF_KEYS = { insurance: '건강보험자격득실확인서', career: '건설경력증명서' };

  /* 자격득실확인서 · 건설경력증명서 — [선택]을 누를 때 안내창을 겁니다 */
  var DOC_NOTICE = {
    insurance: {
      title: '건강보험자격득실확인서',
      html: '<div class="dnline">정부24에서 <b>출력용</b>으로 발급한 <b>1개월 이내</b> 파일만 됩니다. (<b>열람용은 사용할 수 없습니다</b>)</div>'
        + '<div class="dnline"><b>PDF 또는 사진</b> 모두 올릴 수 있습니다. 사진은 글자가 선명하게 찍어 주세요.</div>'
    },
    career: {
      title: '건설경력증명서',
      html: '<div class="dnline">건설근로자공제회 등에서 발급받은 서류를 <b>PDF 또는 선명한 사진</b>으로 올려 주세요.</div>'
        + '<div class="dnline">사진으로 올리면 관리자가 그대로 확인합니다.</div>'
    }
  };
  var noticeInput = null;
  function openDocNotice(key, input) {
    var n = DOC_NOTICE[key];
    if (!n) { return; }
    noticeInput = input;
    var t = $('#dnTitle');
    var b = $('#dnBody');
    if (t) { t.textContent = n.title; }
    if (b) { b.innerHTML = n.html; }
    openModal('docNoticeModal');
  }
  var dnPick = $('#dnPick');
  if (dnPick) {
    dnPick.addEventListener('click', function () {
      closeModal('docNoticeModal');
      var inp = noticeInput;
      noticeInput = null;
      if (inp) { inp.click(); }
    });
  }

  $$('[data-file]').forEach(function (row) {
    var key = row.getAttribute('data-file');
    var input = row.querySelector('input[type=file]');
    var pick = row.querySelector('[data-pick]');
    pick.addEventListener('click', function () {
      if (DOC_NOTICE[key]) { openDocNotice(key, input); return; }
      input.click();
    });

    input.addEventListener('change', async function () {
      var file = input.files && input.files[0];
      if (!file) { return; }
      input.value = '';

      if (key === 'photo') {
        if (!isImgFile(file)) { alert('증명사진은 사진 파일만 올릴 수 있어요.'); return; }
        if (!checkSize(file)) { return; }
        try {
          var blob = isHeicFile(file) ? await heicToJpeg(file, 1400, 0.92) : await imageToJpeg(file, 1400, 0.92);
          state.files[key] = { file: file, blob: blob, ext: 'jpg', mime: 'image/jpeg' };
          setFileRow(key, file);
          updateProgress();
        } catch (e) { alert(isHeicFile(file) ? heicFailMsg() : (e.message || '사진 변환에 실패했어요.')); }
        return;
      }

      if (key === 'resume') {
        if (!SHEET.test(file.name || '')) {
          alert('이력서는 엑셀 파일(.xlsx / .xls)만 올릴 수 있어요.\n엑셀 파일로 저장한 뒤 올려 주세요.');
          return;
        }
        if (!checkSize(file)) { return; }
        state.files[key] = { file: file, blob: file, ext: extOf(file), mime: file.type || 'application/vnd.ms-excel' };
        setFileRow(key, file);
        updateProgress();
        return;
      }

      if (PDF_KEYS[key]) {
        if (!isPdf(file)) {
          alert(PDF_KEYS[key] + '는 PDF 파일만 올릴 수 있어요.\n사진으로 올리셔야 하면 담당자에게 문의해 주세요.');
          return;
        }
        if (!checkSize(file)) { return; }
        state.files[key] = { file: file, blob: file, ext: 'pdf', mime: 'application/pdf' };
        setFileRow(key, file);
        updateProgress();
        return;
      }

      /* 자격득실확인서 · 건설경력증명서 — PDF 또는 사진 */
      if (PHOTO_OR_PDF_KEYS[key]) {
        if (!isPdf(file) && !isImgFile(file)) {
          alert(PHOTO_OR_PDF_KEYS[key] + '는 PDF 또는 사진 파일을 올려 주세요.');
          return;
        }
        if (!checkSize(file)) { return; }
        if (isPdf(file)) {
          state.files[key] = { file: file, blob: file, ext: 'pdf', mime: 'application/pdf' };
          setFileRow(key, file);
          updateProgress();
          return;
        }
        var pext = extOf(file);
        if (isHeicFile(file) || pext === 'heic' || pext === 'heif') {
          try {
            var pjpg = await heicToJpeg(file, 2400, 0.95);
            state.files[key] = { file: file, blob: pjpg, ext: 'jpg', mime: 'image/jpeg' };
            setFileRow(key, file);
            updateProgress();
          } catch (e) { alert(heicFailMsg()); }
          return;
        }
        var nExt = (pext === 'jpeg' ? 'jpg' : pext);
        state.files[key] = { file: file, blob: file, ext: nExt, mime: fileMime(file, nExt) };
        setFileRow(key, file);
        updateProgress();
        return;
      }

      // 신분증 / 건설기초이수증 / 이관서류 / SIL 캡쳐 / 처방전 — 사진 또는 PDF
      if (!isImgFile(file) && !isPdf(file) && key !== 'transfer') {
        alert('사진 또는 PDF 파일만 올릴 수 있어요.');
        return;
      }
      if (!checkSize(file)) { return; }
      var ext = extOf(file);
      if (isImgFile(file)) {
        if (isHeicFile(file) || ext === 'heic' || ext === 'heif') {
          try {
            var jpg = await heicToJpeg(file, 2000, 0.95);
            state.files[key] = { file: file, blob: jpg, ext: 'jpg', mime: 'image/jpeg' };
            setFileRow(key, file);
            updateProgress();
          } catch (e) { alert(heicFailMsg()); }
          return;
        }
        if (EDIT_KEYS[key]) { peOpen(key, file); return; }
        // 처방전·약봉투 · SIL 캡쳐 — 편집 없이 그대로 (용량만 줄인다)
        try {
          var jb = await imageToJpeg(file, 1800, 0.9);
          state.files[key] = { file: file, blob: jb, ext: 'jpg', mime: 'image/jpeg' };
          setFileRow(key, file);
          updateProgress();
        } catch (e) { alert(e.message || '사진을 읽지 못했어요.'); }
        return;
      }
      state.files[key] = { file: file, blob: file, ext: ext, mime: fileMime(file, ext) };
      setFileRow(key, file);
      updateProgress();
    });
  });

  /* =========================================================
     사진 편집 — 여백 자동 자르기 · 흐릿함 감지 · 90° 회전 · 직접 자르기
     ========================================================= */
  var TRIM_ANALYZE = 800;
  var TRIM_LINE_RANGE = 14;
  var TRIM_LINE_DIFF = 10;
  var TRIM_MAX_SIDE = 0.45;
  var TRIM_MIN_KEEP = 0.25;
  var BLUR_SCALE = 640;
  var BLUR_VAR_MIN = 12;
  var BLUR_STD_MIN = 4;
  var WORK_MAX = 2200;
  var CROP_MIN = 0.06;
  var PE = null;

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
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('사진을 열지 못했어요. 다른 사진으로 다시 시도해 주세요.')); };
      img.src = url;
    });
  }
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
  function blankLines(G, vertical, fromStart, lo, hi) {
    var w = G.w, h = G.h, g = G.g;
    var n = vertical ? h : w;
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
    var k = PE.full.width / PE.oriW;
    var pw = Math.round(PE.work.width / k), ph = Math.round(PE.work.height / k);
    el.textContent = '원본 ' + PE.oriW + '×' + PE.oriH
      + (PE.trimmed ? ' → 여백 자동 정리 ' + pw + '×' + ph : ' · 여백 자동 정리 없음')
      + (PE.rot ? ' · 90° 회전 ' + PE.rot + '회' : '')
      + (PE.blurry && !PE.ackBlur ? ' · 흐릿함 감지' : '');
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
        state.files[key] = { file: f, blob: blob, ext: 'jpg', mime: 'image/jpeg', blur: blur };
        setFileRow(key, f);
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
      var src = cropCanvas(PE.work, peCropPx());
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

  /* ---------------- 건강검진 PDF ---------------- */
  var healthInput = $('#healthInput');
  var healthList = $('#healthList');
  var HEALTH_TYPES = ['일반', '배치전', '특수'];

  function findByUid(uid) {
    for (var i = 0; i < state.health.length; i++) { if (state.health[i].uid === uid) { return state.health[i]; } }
    return null;
  }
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
  function d2needed() { return state.health.some(function (h) { return !!h.d2; }); }
  function d2declared() { var el = $('#d2Declare'); return !!(el && el.checked); }
  function d2required() { return d2needed() || d2declared(); }

  function updateD2(announce) {
    var auto = d2needed();
    var decl = d2declared();
    var need = auto || decl;
    var box = $('#d2Box');
    var fields = $('#d2Fields');
    var fo = $('#field-opinion');
    var fp = $('#field-prescription');
    var req = $('#opinionReq');
    var opt = $('#opinionOpt');
    var hint = $('#d2AskHint');
    var hasOpinion = !!state.files.opinion;

    if (fields) { fields.classList.toggle('hide', !decl); }
    if (fo) { fo.classList.toggle('d2need', need && !hasOpinion); }
    if (fp) { fp.classList.toggle('d2need', need && decl); }
    if (req) { req.classList.toggle('hide', !need); }
    if (opt) { opt.textContent = need ? 'D2 판정 — 필수' : 'D2 판정을 받은 경우 필수'; }
    if (hint) {
      hint.innerHTML = auto
        ? '검진 결과지(PDF)에서 <b>D2 판정</b>이 확인되어 자동으로 체크했습니다. 소견서는 필수입니다.'
        : (decl
          ? '소견서(<b>필수</b>) · 처방전/약봉투(선택) 올리는 칸이 열렸습니다.'
          : 'D2 판정을 받으셨다면 체크해 주세요. 소견서(필수) · 처방전/약봉투(선택) 올리는 칸이 열립니다.');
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
      if (p) { p.textContent = '처방전이나 약봉투 사진이 있으면 함께 올려 주세요. 없으면 넘어가셔도 됩니다.'; }
    } else {
      if (b) { b.textContent = '⚠️ D2 판정이 확인되었습니다'; }
      if (p) { p.textContent = '소견서(필수)와 처방전 또는 약봉투(없으면 패스)를 첨부해 주세요!'; }
    }
    if (announce) {
      toast('D2 판정입니다 — 소견서(필수)와 처방전/약봉투를 첨부해 주세요.', 4600);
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
        alert('건강검진 결과지는 PDF 파일만 올릴 수 있어요.\n카카오톡·병원 앱에서 PDF로 받아 올려 주세요.');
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

  /* ---------------- 진행률 ---------------- */
  var agrees = [];
  ['#agree_privacy', '#agree_unique', '#agree_sensitive'].forEach(function (sel) {
    var el = $(sel);
    if (el) { agrees.push(el); }
  });
  var agreeAll = $('#agreeAll');
  if (agreeAll) {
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
  }

  function requiredState() {
    return [
      !!val('#name'), digitsOnly(val('#rrn')).length === 13, !!val('#address'),
      !!radio('phone_os'), digitsOnly(val('#phone')).length >= 10,
      !!radio('job_role'), !!radio('is_welder'),
      !!val('#shoe_size'), !!radio('shoe_owned'), !!radio('vest_size'), !!val('#blood_type'),
      digitsOnly(val('#emergency_phone')).length >= 10, !!val('#emergency_relation'),
      !!val('#total_career'), !!val('#construction_career'),
      !!radio('tbm'), !!radio('tl'),
      !!state.files.idcard, !!state.files.edu, !!state.files.photo,
      !!state.files.insurance, !!state.files.career,
      state.health.every(function (h) { return h.state === 'reading' || (h.date && h.type && !expired(h)); }),
      (!d2required() || !!state.files.opinion),
      (!welderOn() || (!!state.files.resume && !!state.files.sil && !!val('#portal_id') && !!val('#portal_pw'))),
      agrees.every(function (a) { return a.checked; })
    ];
  }
  function updateProgress() {
    var s = requiredState();
    var done = s.filter(Boolean).length;
    var bar = $('#prog');
    if (bar) { bar.style.width = Math.round((done / s.length) * 100) + '%'; }
    updateD2(false);
    if (state.submitted) { return; }
    var btn = $('#submitBtn');
    if (btn) { btn.disabled = false; }
  }

  /* ---------------- 제출 데이터 ---------------- */
  function genderFromRrn(rrnv) {
    var d = digitsOnly(rrnv);
    if (d.length < 7) { return ''; }
    var g = d.charAt(6);
    if ('13579'.indexOf(g) >= 0) { return '남'; }
    if ('24680'.indexOf(g) >= 0) { return '여'; }
    return '';
  }

  function buildRow() {
    var name = safeName(val('#name'));
    var rrnv = fmtRRN(val('#rrn'));
    var birth6 = digitsOnly(rrnv).slice(0, 6);
    var now = new Date().toISOString();
    var welder = welderOn();
    return {
      id: state.id,
      name: name,
      rrn: rrnv,
      birth6: birth6,
      gender: genderFromRrn(rrnv),
      address: val('#address'),
      phone_os: radio('phone_os'),
      phone: fmtPhone(val('#phone')),
      job_role: radio('job_role'),
      is_welder: welder,
      shoe_size: digitsOnly(val('#shoe_size'), 3),
      shoe_owned: radio('shoe_owned'),
      vest_size: radio('vest_size'),
      blood_type: val('#blood_type'),
      emergency_phone: fmtPhone(val('#emergency_phone')),
      emergency_relation: val('#emergency_relation'),
      total_career: val('#total_career'),
      construction_career: val('#construction_career'),
      tbm_leader: dateOrX('tbm', '#tbm_leader_date'),
      tl_cert: radio('tl'),
      portal_id: welder ? val('#portal_id') : '',
      portal_pw: welder ? val('#portal_pw') : '',
      files_json: [],
      otp_token: (window.JW_OTP && window.JW_OTP.token()) || null,
      agreed_privacy_at: now,
      agreed_unique_id_at: now,
      agreed_sensitive_at: now,
      status: 'submitted'
    };
  }

  function displayName(key, row) {
    var n = row.name;
    var b6 = row.birth6;
    var f = state.files[key] || {};
    switch (key) {
      case 'idcard': return '신분증(' + n + ').' + (f.ext || 'jpg');
      case 'edu': return '건설기초이수증(' + n + ').' + (f.ext || 'jpg');
      case 'photo': return n + '_' + b6 + '.jpg';
      case 'insurance': return '자격득실확인서_' + n + '(' + b6 + ').' + (f.ext || 'pdf');
      case 'career': return '경력증명서_' + n + '(' + b6 + ').' + (f.ext || 'pdf');
      case 'bank': return '통장사본_' + n + '(' + b6 + ').' + (f.ext || 'jpg');
      case 'opinion': return '소견서_' + n + '.pdf';
      case 'prescription': return '처방전 또는 약봉투_' + n + '.' + (f.ext || 'jpg');
      case 'resume': return '이력서_' + n + '.' + (f.ext || 'xlsx');
      case 'transfer': return '이관서류_' + n + '.' + (f.ext || 'pdf');
      case 'sil': return 'SIL No 캡쳐본_' + n + '.' + (f.ext || 'jpg');
      default: return n + '_' + key;
    }
  }

  function validate() {
    var problems = [];
    if (!val('#name')) { problems.push(['#name', '성명을 적어 주세요.']); }
    else if (digitsOnly(val('#rrn')).length !== 13) { problems.push(['#rrn', '주민등록번호 13자리를 정확히 적어 주세요.']); }
    else if (!val('#address')) { problems.push(['#address', '주소를 적어 주세요.']); }
    else if (!radio('phone_os')) { problems.push(['#seg-os', '휴대폰 기종(삼성/애플)을 골라 주세요.']); }
    else if (digitsOnly(val('#phone')).length < 10) { problems.push(['#phone', '휴대폰번호를 정확히 적어 주세요.']); }
    else if (!radio('job_role')) { problems.push(['#jobChips', '직종을 골라 주세요.']); }
    else if (!radio('is_welder')) { problems.push(['#seg-welder', '용접사인지 골라 주세요.']); }
    else if (!val('#shoe_size')) { problems.push(['#shoe_size', '안전화 사이즈를 적어 주세요.']); }
    else if (!radio('shoe_owned')) { problems.push(['#seg-shoeowned', '안전화 보유여부(O/X)를 골라 주세요.']); }
    else if (!radio('vest_size')) { problems.push(['#seg-vest', '조끼 사이즈를 골라 주세요.']); }
    else if (!val('#blood_type')) { problems.push(['#blood_type', '혈액형을 골라 주세요.']); }
    else if (digitsOnly(val('#emergency_phone')).length < 10) { problems.push(['#emergency_phone', '비상연락망 번호를 정확히 적어 주세요.']); }
    else if (!val('#emergency_relation')) { problems.push(['#emergency_relation', '비상연락망 관계를 적어 주세요.']); }
    else if (!val('#total_career')) { problems.push(['#total_career', '총 경력을 적어 주세요.']); }
    else if (!val('#construction_career')) { problems.push(['#construction_career', '건설경력(하이테크)을 적어 주세요. 없으면 “없음”이라고 적어 주세요.']); }
    else if (!radio('tbm')) { problems.push(['#seg-tbm', 'TBM리더 — 없으면 X, 있으면 이수일을 골라 주세요.']); }
    else if (radio('tbm') === 'Y' && !val('#tbm_leader_date')) { problems.push(['#tbm_leader_date', 'TBM리더 이수일을 골라 주세요.']); }
    else if (!radio('tl')) { problems.push(['#seg-tl', 'TL증 — 없으면 X, 있으면 O를 골라 주세요.']); }
    else if (!state.files.idcard) { problems.push(['[data-file=idcard]', '신분증 사진을 올려 주세요.']); }
    else if (!state.files.edu) { problems.push(['[data-file=edu]', '건설기초이수증을 올려 주세요.']); }
    else if (!state.files.photo) { problems.push(['[data-file=photo]', '증명사진을 올려 주세요.']); }
    else if (!state.files.insurance) { problems.push(['[data-file=insurance]', '건강보험자격득실확인서(PDF 또는 사진)를 올려 주세요.']); }
    else if (!state.files.career) { problems.push(['[data-file=career]', '건설경력증명서(PDF 또는 사진)를 올려 주세요.']); }
    else if (!state.files.bank) { problems.push(['[data-file=bank]', '통장사본(사진 또는 PDF)을 올려 주세요. 입금자명이 본인 이름이어야 합니다.']); }
    else if (state.health.some(function (h) { return h.state === 'reading'; })) { problems.push(['#healthList', '검진 PDF를 읽는 중입니다. 잠시 뒤 다시 눌러 주세요.']); }
    else if (state.health.some(function (h) { return !h.date || !h.type; })) { problems.push(['#healthList', '검진일자·종류를 읽지 못한 파일이 있어요. 날짜와 종류를 골라 주세요.']); }
    else if (state.health.some(expired)) { problems.push(['#healthList', '❌ 검진일로부터 1년이 지난 서류는 사용할 수 없습니다. 최근 1년 이내 검진 결과지(PDF)를 올려 주세요.']); }
    else if (d2required() && !state.files.opinion) { problems.push(['#field-opinion', 'D2 판정입니다. 소견서 PDF를 올려 주세요.']); }
    else if (welderOn() && !state.files.resume) { problems.push(['[data-file=resume]', '용접사는 이력서(엑셀)를 올려 주세요.']); }
    else if (welderOn() && !state.files.sil) { problems.push(['[data-file=sil]', '용접사는 SIL No 캡쳐본을 올려 주세요.']); }
    else if (welderOn() && !val('#portal_id')) { problems.push(['#portal_id', '상생협력 포탈 아이디를 적어 주세요.']); }
    else if (welderOn() && !val('#portal_pw')) { problems.push(['#portal_pw', '상생협력 포탈 비밀번호를 적어 주세요.']); }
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
      var f = state.files[d.key];
      if (!f) { return; }
      if (d.welderOnly && !row.is_welder) { return; }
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

  async function uploadOne(row, it) {
    if (it.existing) {
      var kept = { type: it.type, path: it.path, name: it.name, size: it.size || 0, mime: it.mime };
      if (it.type === 'health') { kept.exam_date = it.exam_date; kept.exam_type = it.exam_type; kept.d2 = !!it.d2; }
      return kept;
    }
    var path = state.id + '/' + it.pathKey + '.' + it.ext;
    var info = { type: it.type, path: path, name: it.name, size: it.blob.size, mime: it.mime };
    if (it.type === 'health') { info.exam_date = it.exam_date; info.exam_type = it.exam_type; info.d2 = !!it.d2; }
    if (state.uploaded[it.pathKey]) { return info; }

    var res = await fetch(CFG.url + '/storage/v1/object/' + CFG.bucket + '/' + encodeURIComponent(path).replace(/%2F/g, '/'), {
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
      if (!(res.status === 409 || /Duplicate|already exists/i.test(txt))) {
        throw new Error(it.name + ' 업로드 실패 (' + res.status + ')');
      }
    }
    state.uploaded[it.pathKey] = true;
    return info;
  }

  async function submit() {
    if (state.busy || state.submitted) { return; }
    if (window.GUEST_MODE) {
      toast('게스트 미리보기 모드에서는 실제 제출되지 않습니다.', 4200);
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      return;
    }
    if (!window.JW_OTP || !window.JW_OTP.isVerified()) {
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
      toast(first[1], 3400);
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

      if (state.edit && state.edit.id) {
        var rs = await fetch(CFG.url + CFG.otpFn, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: CFG.anon,
            Authorization: 'Bearer ' + CFG.anon
          },
          body: JSON.stringify({
            action: 'resubmit',
            token: (window.JW_OTP && window.JW_OTP.token && window.JW_OTP.token()) || '',
            id: state.edit.id,
            row: row,
            files: files
          })
        });
        var rd = null;
        try { rd = await rs.json(); } catch (e) { rd = null; }
        if (!rs.ok || !rd || rd.ok !== true) {
          throw new Error((rd && rd.error) || ('저장에 실패했어요. (' + rs.status + ') 잠시 뒤 다시 시도해 주세요.'));
        }
        if (!rd.changed) {
          toast('바뀐 내용이 없습니다.', 3200);
          btn.textContent = label;
          btn.disabled = false;
          state.busy = false;
          return;
        }
        if (window.JW_OTP && window.JW_OTP.forget) { window.JW_OTP.forget(); }
        state.submitted = true;
        showDone(row, files, rd.changes);
        return;
      }

      var res = await fetch(CFG.url + '/rest/v1/' + CFG.table, {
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
        if (!(res.status === 409 || /duplicate key/i.test(msg))) {
          throw new Error((data && data.message) || ('저장에 실패했어요. (' + res.status + ') 잠시 뒤 다시 시도해 주세요.'));
        }
      }

      state.submitted = true;
      showDone(row, files);
    } catch (e) {
      toast((e && e.message) || '제출 중 문제가 생겼어요. 다시 시도해 주세요.', 4200);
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

  /* ---------------- 기존 제출 불러오기 (본인 수정) ---------------- */
  function setInputValue(sel, v) {
    var el = $(sel);
    if (!el) { return; }
    if (el.type === 'date') {
      el.value = /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
      return;
    }
    el.value = v == null ? '' : String(v);
  }
  function checkRadio(name, v) {
    $$('input[name="' + name + '"]').forEach(function (el) {
      el.checked = String(el.value) === String(v);
      el.dispatchEvent(new Event('change', { bubbles: false }));
    });
  }

  function applyExisting(ex) {
    if (!ex || !ex.fields) { return; }
    var f = ex.fields;
    state.edit = { id: ex.id, stamp: Date.now() };

    setInputValue('#name', ex.name || f.name);
    setInputValue('#rrn', f.rrn);
    setInputValue('#address', f.address);
    setInputValue('#phone', ex.phone || '');
    setInputValue('#shoe_size', f.shoe_size);
    setInputValue('#blood_type', f.blood_type);
    setInputValue('#emergency_phone', f.emergency_phone);
    setInputValue('#emergency_relation', f.emergency_relation);
    setInputValue('#total_career', f.total_career);
    setInputValue('#construction_career', f.construction_career);
    setInputValue('#portal_id', f.portal_id);
    setInputValue('#portal_pw', f.portal_pw);
    checkRadio('phone_os', f.phone_os);
    checkRadio('job_role', f.job_role);
    checkRadio('is_welder', f.is_welder ? 'Y' : 'N');
    checkRadio('shoe_owned', f.shoe_owned);
    checkRadio('vest_size', f.vest_size);

    var tbm = String(f.tbm_leader || '');
    const tl = String(f.tl_cert || '');
    if (tbm && tbm !== 'X') { checkRadio('tbm', 'Y'); setInputValue('#tbm_leader_date', tbm); }
    else { checkRadio('tbm', 'X'); }
    // TL증은 O/X — 예전에 날짜로 저장된 값은 '있음'으로 본다
    if (tl === 'X') { checkRadio('tl', 'X'); }
    else if (tl) { checkRadio('tl', 'O'); }

    // 파일
    (ex.files || []).forEach(function (x) {
      var t = String(x.type || '');
      if (t === 'health') {
        state.hseq += 1;
        state.health.push({
          uid: 'h' + state.hseq, existing: true, path: x.path, name: x.name, size: x.size,
          file: { name: x.name || '검진.pdf' }, mime: x.mime, date: x.exam_date || '', type: x.exam_type || '',
          d2: !!x.d2, state: 'done', edit: false, auto: false, url: x.url || ''
        });
        return;
      }
      state.files[t] = {
        existing: true, path: x.path, name: x.name, size: x.size, mime: x.mime,
        ext: (/\.([a-z0-9]+)$/i.exec(x.path || '') || [])[1] || 'pdf',
        file: { name: x.name || t, type: x.mime }
      };
      setFileRow(t, { name: x.name, type: x.mime });
    });
    renderHealth();
    syncWelder();
    syncDates();
    updateD2(false);
    updateProgress();
    toast('이미 제출한 서류를 불러왔습니다. 바꿀 항목만 고쳐 주세요.', 3600);
  }

  document.addEventListener('jw:existing', function (e) {
    var d = (e && e.detail) || {};
    if (d.existing) { applyExisting(d.existing); }
  });
  (function bootExisting() {
    var ex = window.JW_OTP && window.JW_OTP.existing ? window.JW_OTP.existing() : null;
    if (ex) { applyExisting(ex); }
  })();

  /* ---------------- 연결 ---------------- */
  $('#submitBtn').addEventListener('click', submit);
  $('#doneClose').addEventListener('click', function () {
    closeModal('doneModal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  ['#rrn', '#phone', '#emergency_phone'].forEach(function (sel) {
    var el = $(sel);
    if (!el) { return; }
    el.addEventListener('input', function () {
      this.value = sel === '#rrn' ? fmtRRN(this.value) : fmtPhone(this.value);
    });
  });
  var shoeEl = $('#shoe_size');
  if (shoeEl) {
    shoeEl.addEventListener('input', function () { this.value = digitsOnly(this.value, 3); });
  }
  $$('input[name="job_role"]').forEach(function (el) {
    el.addEventListener('change', function () { syncWelder(); updateProgress(); });
  });
  $$('input[name="is_welder"]').forEach(function (el) {
    el.addEventListener('change', function () { syncWelder(); updateProgress(); });
  });
  $$('input[name="tbm"]').forEach(function (el) {
    el.addEventListener('change', function () { syncDates(); updateProgress(); });
  });
  $$('input[name="tl"]').forEach(function (el) {
    el.addEventListener('change', function () { syncDates(); updateProgress(); });
  });
  $$('input, select, textarea').forEach(function (el) {
    if (el.type === 'file') { return; }
    el.addEventListener('change', updateProgress);
  });

  var nameInput = $('#name');
  if (nameInput) { nameInput.addEventListener('input', renderHealth); }

  $$('[data-jump]').forEach(function (b) {
    b.addEventListener('click', function () {
      var dEl = $('#d2Declare');
      if (dEl && !dEl.checked) { dEl.checked = true; updateD2(false); }
      var row = $('[data-file="' + b.getAttribute('data-jump') + '"]');
      var inp = row && row.querySelector('input[type=file]');
      if (inp) { inp.click(); }
    });
  });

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

  renderHealth();
  syncWelder();
  syncDates();
  updateD2(false);
  updateProgress();
})();
