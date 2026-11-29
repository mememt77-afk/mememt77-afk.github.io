/* =========================================================
   공용 결과 공유 바 (2차 유입용)
   1) 📤 친구에게 결과 공유하기 : Web Share API 우선, 미지원이면 클립보드 복사 폴백
   2) 💬 카톡용 결과 문구 복사   : 결과 한 줄 + 링크 복사, 2초간 라벨 변경
   GA4 : gtag('event', 'tool_share', { tool: '<slug>', method: 'native' | 'copy' })

   사용법
     <div class="ts" data-ts="saju" data-ts-title="오늘의 사주 & 행운템"></div>
     ToolShare.setText('사주 셀렉터', function () { return { text: '결과 한 줄', url: '...' }; });
   ========================================================= */
(function (window, document) {
  'use strict';

  var API = {};
  var TOAST_MS = 2400;
  var DONE_MS = 2000;

  var LABEL_NATIVE = '📤 친구에게 결과 공유하기';
  var LABEL_COPY = '💬 카톡용 결과 문구 복사';
  var LABEL_DONE = '✅ 복사 완료! 카톡에 붙여넣기';

  function byTarget(target) {
    if (!target) return null;
    if (typeof target === 'string') return document.querySelector(target);
    return target;
  }

  function pageUrl() {
    return location.origin + location.pathname;
  }

  function accentOf(el) {
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return ''; }
    var v = cs.getPropertyValue('--accent').trim() ||
            cs.getPropertyValue('--gold').trim() ||
            cs.getPropertyValue('--blue').trim();
    return v;
  }

  function track(tool, method) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'tool_share', { tool: tool, method: method });
    }
  }

  /* ---------------- 토스트 ---------------- */
  var toastEl = null;
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ts-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, TOAST_MS);
  }

  /* ---------------- 클립보드 ---------------- */
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  /* 모바일(터치)에서만 OS 공유창을 쓴다. PC 브라우저는 공유창이 떠도
     결과가 보이지 않는 경우가 많아, 복사 쪽이 확실하다. */
  function supportsNativeShare() {
    if (!navigator.share) return false;
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    } catch (e) {}
    return (navigator.maxTouchPoints || 0) > 0;
  }

  /* ---------------- 마크업 ---------------- */
  function build(el) {
    if (el.__tsBuilt) return;
    el.__tsBuilt = true;
    el.classList.add('ts');

    var accent = accentOf(el);
    if (accent) el.style.setProperty('--ts-accent', accent);

    var nativeBtn = document.createElement('button');
    nativeBtn.type = 'button';
    nativeBtn.className = 'ts-btn ts-btn--main';
    nativeBtn.setAttribute('data-ts-act', 'native');
    nativeBtn.textContent = LABEL_NATIVE;

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ts-btn ts-btn--sub';
    copyBtn.setAttribute('data-ts-act', 'copy');
    copyBtn.textContent = LABEL_COPY;

    var note = document.createElement('p');
    note.className = 'ts-note';
    note.textContent = el.getAttribute('data-ts-note') || '결과 요약과 링크가 함께 담겨요.';

    el.appendChild(nativeBtn);
    el.appendChild(copyBtn);
    el.appendChild(note);

    nativeBtn.addEventListener('click', function () { share(el, 'native', nativeBtn); });
    copyBtn.addEventListener('click', function () { share(el, 'copy', copyBtn); });
  }

  function contextOf(el) {
    var builder = el.__tsBuild;
    var ctx = null;
    try {
      ctx = typeof builder === 'function' ? builder() : (builder || null);
    } catch (e) { ctx = null; }
    return {
      text: (ctx && ctx.text) || el.getAttribute('data-ts-fallback') || document.title,
      url: (ctx && ctx.url) || pageUrl(),
      title: el.getAttribute('data-ts-title') || document.title
    };
  }

  function swapDone(btn) {
    if (!btn) return;
    if (!btn.__tsLabel) btn.__tsLabel = btn.textContent;
    btn.classList.add('is-done');
    btn.textContent = LABEL_DONE;
    clearTimeout(btn.__tsTimer);
    btn.__tsTimer = setTimeout(function () {
      btn.classList.remove('is-done');
      btn.textContent = btn.__tsLabel;
    }, DONE_MS);
  }

  function copyFlow(el, btn, fromNativeBtn) {
    var tool = el.getAttribute('data-ts') || '';
    var ctx = contextOf(el);
    var payload = ctx.text + '\n' + ctx.url;

    copyText(payload).then(function (ok) {
      if (!ok) {
        toast('복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요.');
        return;
      }
      track(tool, 'copy');
      swapDone(btn);
      toast(fromNativeBtn
        ? '이 브라우저에선 문구를 복사했어요. 카톡에 붙여넣기만 하면 돼요.'
        : '결과 문구와 링크를 복사했어요. 카톡에 붙여넣기만 하면 돼요.');
    });
  }

  function share(el, method, btn) {
    if (!el) return;
    var tool = el.getAttribute('data-ts') || '';

    if (method === 'copy') {
      copyFlow(el, btn || el.querySelector('[data-ts-act="copy"]'), false);
      return;
    }

    var ctx = contextOf(el);
    var copyBtn = btn || el.querySelector('[data-ts-act="native"]');

    if (supportsNativeShare()) {
      var p;
      try {
        p = navigator.share({ title: ctx.title, text: ctx.text, url: ctx.url });
      } catch (e) {
        copyFlow(el, copyBtn, true);
        return;
      }
      p.then(function () {
        track(tool, 'native');
        toast('공유창에서 카톡·문자를 골라 보내면 돼요.');
      }).catch(function (err) {
        // 사용자가 공유창을 그냥 닫은 경우만 조용히 끝냄
        if (err && err.name === 'AbortError') return;
        copyFlow(el, copyBtn, true);
      });
      return;
    }

    copyFlow(el, copyBtn, true);
  }

  /* ---------------- 공개 API ---------------- */
  API.setText = function (target, builder) {
    var el = byTarget(target);
    if (!el) return;
    el.__tsBuild = builder;
  };

  API.shareNative = function (target) {
    var el = byTarget(target);
    if (!el) return;
    if (!el.__tsBuilt) build(el);
    share(el, 'native');
  };

  API.shareCopy = function (target) {
    var el = byTarget(target);
    if (!el) return;
    if (!el.__tsBuilt) build(el);
    share(el, 'copy');
  };

  API.init = function () {
    var list = document.querySelectorAll('.ts[data-ts], [data-ts]');
    Array.prototype.forEach.call(list, function (el) {
      if (el.getAttribute('data-ts')) build(el);
    });
  };

  window.ToolShare = API;

  API.init();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', API.init);
  }
})(window, document);
