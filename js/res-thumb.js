/* =========================================================
   자료실 카드 미리보기 썸네일 (v42 · 2026-12-02)
   · 이미지(jpg · png · webp …)는 <img> 로 바로 보여 준다 (views.js)
   · PDF 는 pdf.js 로 첫 페이지를 그려 JPEG 썸네일로 만들어 캐시한다
     - 카드 크기(폭 × 높이)에 맞춰 2배 해상도로 그린 뒤 위에서부터 잘라 보여 준다
     - 한 번 만든 썸네일은 localStorage 에 넣어 다음에 열 때 바로 뜬다 (깜빡임 없음)
     - pdf.js 는 필요할 때만 내려받는다 (js/pdf.min.js · js/pdf.worker.min.js)
   ========================================================= */
var RES_THUMB_KEY = 'pcw_rthumb_v1:';
var RES_THUMB_MEM = {};          /* url → dataURL (이번 화면) */
var RES_THUMB_LIMIT = 30;        /* 저장해 두는 썸네일 개수 */
var resPdfLibPromise = null;
var resThumbQueue = [];
var resThumbBusy = false;

function resThumbKey(url) { return RES_THUMB_KEY + url; }

function resThumbCached(url) {
  if (!url) { return ''; }
  if (RES_THUMB_MEM[url]) { return RES_THUMB_MEM[url]; }
  try {
    var v = localStorage.getItem(resThumbKey(url));
    if (v) { RES_THUMB_MEM[url] = v; return v; }
  } catch (e) { /* 저장 불가 */ }
  return '';
}

function resThumbKeys() {
  var keys = [];
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(RES_THUMB_KEY) === 0) { keys.push(k); }
    }
  } catch (e) { /* noop */ }
  return keys;
}

function resThumbPut(url, dataUrl) {
  RES_THUMB_MEM[url] = dataUrl;
  try {
    localStorage.setItem(resThumbKey(url), dataUrl);
    var keys = resThumbKeys();
    if (keys.length > RES_THUMB_LIMIT) {
      keys.slice(0, keys.length - RES_THUMB_LIMIT).forEach(function (k) { localStorage.removeItem(k); });
    }
  } catch (e) {
    /* 저장 공간이 꽉 찼으면 절반을 비우고 다시 저장 (이번 화면에는 어쨌든 보인다) */
    try {
      var ks = resThumbKeys();
      ks.slice(0, Math.max(1, Math.ceil(ks.length / 2))).forEach(function (k) { localStorage.removeItem(k); });
      localStorage.setItem(resThumbKey(url), dataUrl);
    } catch (e2) { /* noop */ }
  }
}

/* pdf.js — 처음 필요할 때만 script 를 붙인다 */
function resLoadPdf() {
  if (resPdfLibPromise) { return resPdfLibPromise; }
  resPdfLibPromise = new Promise(function (resolve, reject) {
    if (window.pdfjsLib) { resolve(window.pdfjsLib); return; }
    var s = document.createElement('script');
    s.src = 'js/pdf.min.js';
    s.async = true;
    s.onload = function () {
      if (!window.pdfjsLib) { reject(new Error('pdf.js 없음')); return; }
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/pdf.worker.min.js'; } catch (e) { /* noop */ }
      resolve(window.pdfjsLib);
    };
    s.onerror = function () { reject(new Error('pdf.js 불러오기 실패')); };
    document.head.appendChild(s);
  });
  return resPdfLibPromise;
}

/* PDF 첫 페이지 → 카드 크기(2배 해상도) JPEG dataURL */
function resPdfThumb(url, boxW, boxH) {
  var doc = null;
  return resLoadPdf().then(function (pdfjs) {
    return pdfjs.getDocument({ url: url, isEvalSupported: false }).promise;
  }).then(function (d) {
    doc = d;
    return doc.getPage(1);
  }).then(function (page) {
    var base = page.getViewport({ scale: 1 });
    var w = Math.max(1, Math.round((boxW || 300) * 2));
    var vp = page.getViewport({ scale: w / base.width });
    var full = document.createElement('canvas');
    full.width = Math.max(1, Math.round(vp.width));
    full.height = Math.max(1, Math.round(vp.height));
    var fctx = full.getContext('2d');
    fctx.fillStyle = '#fff';
    fctx.fillRect(0, 0, full.width, full.height);
    return page.render({ canvasContext: fctx, viewport: vp }).promise.then(function () {
      var th = Math.max(1, Math.round((boxH || 120) * 2));
      var out = document.createElement('canvas');
      out.width = full.width;
      out.height = Math.min(full.height, th);
      var octx = out.getContext('2d');
      octx.fillStyle = '#fff';
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(full, 0, 0, out.width, out.height, 0, 0, out.width, out.height);
      try { doc.destroy(); } catch (e) { /* noop */ }
      try { return out.toDataURL('image/jpeg', 0.78); } catch (e) { return ''; }
    });
  }).catch(function (err) {
    try { if (doc) { doc.destroy(); } } catch (e) { /* noop */ }
    throw err;
  });
}

/* 화면에 그려진 카드 중 아직 썸네일이 없는 PDF 를 찾아 하나씩 그린다 */
function resThumbHydrate() {
  var nodes = document.querySelectorAll('.rc-prev[data-pdfthumb]');
  Array.prototype.forEach.call(nodes, function (el) {
    var url = el.getAttribute('data-pdfthumb');
    if (!url) { return; }
    if (resThumbQueue.some(function (j) { return j.url === url; })) { return; }
    var box = el.getBoundingClientRect();
    resThumbQueue.push({ url: url, w: box.width || 300, h: box.height || 120 });
  });
  resThumbRun();
}

function resThumbRun() {
  if (resThumbBusy) { return; }
  var job = resThumbQueue.shift();
  if (!job) { return; }
  resThumbBusy = true;
  resPdfThumb(job.url, job.w, job.h).then(function (dataUrl) {
    if (dataUrl) {
      resThumbPut(job.url, dataUrl);
      resThumbFill(job.url, dataUrl);
    } else {
      resThumbFail(job.url);
    }
  }).catch(function () {
    resThumbFail(job.url);
  }).then(function () {
    resThumbBusy = false;
    resThumbRun();
  });
}

function resThumbEach(url, fn) {
  var nodes = document.querySelectorAll('.rc-prev[data-pdfthumb]');
  Array.prototype.forEach.call(nodes, function (el) {
    if (el.getAttribute('data-pdfthumb') === url) { fn(el); }
  });
}

function resThumbFill(url, dataUrl) {
  resThumbEach(url, function (el) {
    el.classList.remove('wait');
    el.classList.add('cut');
    el.removeAttribute('data-pdfthumb');
    var tag = el.querySelector('.rc-tag');
    var img = document.createElement('img');
    img.alt = '';
    img.src = dataUrl;
    el.innerHTML = '';            /* 불러오는 중 표시(스피너 · PDF 글자)는 지운다 */
    el.appendChild(img);
    if (tag) { el.appendChild(tag); }
  });
}

function resThumbFail(url) {
  resThumbEach(url, function (el) {
    el.classList.remove('wait');
    el.classList.add('fail');
    el.removeAttribute('data-pdfthumb');
    var tag = el.querySelector('.rc-tag');
    if (tag) { tag.remove(); }   /* 가운데 PDF 글자와 겹치지 않게 */
  });
}
