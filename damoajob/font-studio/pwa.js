/* 다모아잡 — 바탕화면 앱 설치 공통 스크립트
   · 헤더 바로 아래에 큰 설치 배너(아이콘 + 문구 + 📲 앱 설치)를 넣는다
   · Android/데스크톱 Chrome: beforeinstallprompt를 잡아 네이티브 설치창을 띄운다
   · iOS Safari·기타 브라우저: 공유 시트/메뉴 순서를 모달로 안내한다
   · 이미 앱으로 열려 있으면(standalone) 배너·버튼을 감춘다 */
(function () {
  "use strict";

  var d = document;
  var deferred = null;
  var installEventFired = false;
  var DISMISS_KEY = "damoajob-pwa-banner-dismissed";

  /* ── 큰 설치 배너 ──────────────────────────────────────────────
     index.html의 헤더에 data-pwa-banner 를 달아두면 그 바로 뒤에
     배너를 끼워 넣는다. 배너 스타일도 여기서 주입하므로 앱 CSS는
     건드리지 않는다(1벌로 1·3·4호·쇼룸 전부 같은 모양). */
  var BANNER_HTML =
    '<div class="pwa-banner" id="pwaBanner" role="region" aria-label="바탕화면에 앱 설치">' +
      '<div class="pwa-b-inner">' +
        '<img class="pwa-b-ico" src="icon-192.png" width="38" height="38" alt="">' +
        '<div class="pwa-b-txt">' +
          '<p class="pwa-b-eye">Install app</p>' +
          '<p class="pwa-b-title">바탕화면에 앱으로 설치</p>' +
          '<p class="pwa-b-sub">주소창 없이 전체 화면으로 열립니다 · 아래 버튼 한 번이면 끝</p>' +
        '</div>' +
        '<button type="button" class="pwa-b-btn" data-pwa-install>📲 앱 설치</button>' +
        '<button type="button" class="pwa-b-x" data-pwa-dismiss aria-label="설치 안내 닫기">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</div>' +
    '</div>';

  var BANNER_CSS = [
    '.pwa-banner{position:relative;z-index:1;flex:0 0 auto;background:#12161A;color:#fff;',
    'border-bottom:1px solid rgba(255,255,255,.11);font-family:inherit;text-align:left;',
    '-webkit-tap-highlight-color:transparent;}',
    '.pwa-banner[hidden]{display:none!important;}',
    '.pwa-b-inner{display:flex;align-items:center;gap:14px;max-width:1240px;margin:0 auto;padding:11px 16px;}',
    '.pwa-b-ico{width:38px;height:38px;border-radius:9px;flex:0 0 auto;display:block;',
    'box-shadow:0 0 0 1px rgba(255,255,255,.22);}',
    '.pwa-b-txt{flex:1 1 auto;min-width:0;}',
    '.pwa-b-eye{margin:0 0 3px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9px;',
    'font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:#8B9490;}',
    '.pwa-b-title{margin:0;font-size:15px;font-weight:800;letter-spacing:-.02em;line-height:1.25;color:#fff;}',
    '.pwa-b-sub{margin:3px 0 0;font-size:11.5px;line-height:1.45;color:#9AA3A0;}',
    '.pwa-b-btn{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:7px;',
    'min-height:46px;padding:0 20px;border:0;border-radius:7px;background:#fff;color:#101417;',
    'font-family:inherit;font-size:14.5px;font-weight:800;letter-spacing:-.01em;cursor:pointer;',
    'box-shadow:0 2px 10px rgba(0,0,0,.3);transition:background .15s,transform .08s;}',
    '.pwa-b-btn:hover{background:#E9EBE5;}',
    '.pwa-b-btn:active{transform:translateY(1px);}',
    '.pwa-b-x{flex:0 0 auto;width:34px;height:34px;padding:0;display:inline-flex;align-items:center;',
    'justify-content:center;border:0;border-radius:50%;background:transparent;color:#7B8481;cursor:pointer;}',
    '.pwa-b-x:hover{color:#fff;background:rgba(255,255,255,.09);}',
    '.pwa-banner.pwa-b-narrow .pwa-b-inner{flex-wrap:wrap;gap:10px;padding:12px 14px 13px;}',
    '.pwa-banner.pwa-b-narrow .pwa-b-ico{width:34px;height:34px;border-radius:8px;}',
    '.pwa-banner.pwa-b-narrow .pwa-b-title{font-size:14.5px;}',
    '.pwa-banner.pwa-b-narrow .pwa-b-sub{font-size:11px;}',
    '.pwa-banner.pwa-b-narrow .pwa-b-x{order:3;margin-left:auto;}',
    '.pwa-banner.pwa-b-narrow .pwa-b-btn{order:4;flex:1 1 100%;min-height:48px;font-size:15px;}'
  ].join("");

  function all(sel) { return Array.prototype.slice.call(d.querySelectorAll(sel)); }
  function q(sel) { return d.querySelector(sel); }
  function ua() { return navigator.userAgent || ""; }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(ua()) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function isAndroid() { return /Android/i.test(ua()); }
  function isSamsung() { return /SamsungBrowser/i.test(ua()); }
  function isInApp() {
    return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytime/i.test(ua());
  }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches) ||
      navigator.standalone === true;
  }

  function steps() {
    if (isInApp()) return [];
    if (isIOS()) return [
      "Safari 아래쪽 <b>공유</b> 버튼(□↑)을 누릅니다.",
      "목록을 내려 <b>홈 화면에 추가</b>를 고릅니다.",
      "오른쪽 위 <b>추가</b>를 누르면 바탕화면에 아이콘이 생깁니다."
    ];
    if (isSamsung()) return [
      "오른쪽 아래 <b>≡ 메뉴</b>를 누릅니다.",
      "<b>페이지 추가</b> → <b>홈 화면</b>을 고릅니다.",
      "<b>추가</b>를 누르면 아이콘이 생깁니다."
    ];
    if (isAndroid()) return [
      "오른쪽 위 <b>⋮ 메뉴</b>를 누릅니다.",
      "<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고릅니다.",
      "안내에 따라 <b>설치</b>를 누릅니다."
    ];
    return [
      "주소창 오른쪽의 <b>설치</b> 아이콘(모니터↓)을 누릅니다.",
      "없으면 <b>⋮ 메뉴 → 앱 설치</b>(또는 <b>저장 및 공유 → 바로가기 만들기</b>)를 씁니다.",
      "<b>설치</b>를 누르면 바탕화면·시작 메뉴에 앱이 생깁니다."
    ];
  }

  function dismissed() {
    try { return sessionStorage.getItem(DISMISS_KEY) === "1"; } catch (e) { return false; }
  }

  function dismissBanner() {
    try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch (e) { /* 사생활 보호 모드 등 */ }
    var b = q("#pwaBanner");
    if (b) b.hidden = true;
  }

  function sizeBanner() {
    var b = q("#pwaBanner");
    if (!b) return;
    b.classList.toggle("pwa-b-narrow", b.clientWidth > 0 && b.clientWidth < 580);
  }

  function mountBanner() {
    if (q("#pwaBanner")) return;
    var anchor = q("[data-pwa-banner]");
    if (!anchor || !anchor.parentNode) return;
    if (!q("#pwaBannerStyle")) {
      var st = d.createElement("style");
      st.id = "pwaBannerStyle";
      st.textContent = BANNER_CSS;
      (d.head || d.documentElement).appendChild(st);
    }
    var holder = d.createElement("div");
    holder.innerHTML = BANNER_HTML;
    var node = holder.firstChild;
    anchor.parentNode.insertBefore(node, anchor.nextSibling);
    var ico = q(".pwa-b-ico");
    if (ico) ico.addEventListener("error", function () { ico.style.display = "none"; });
    sizeBanner();
  }

  function boot() { mountBanner(); sizeBanner(); paint(); }

  function paint() {
    var stand = isStandalone();
    var banner = q("#pwaBanner");
    if (banner) banner.hidden = stand || dismissed();
    var bannerUp = !!banner && !banner.hidden;
    all("[data-pwa-install]").forEach(function (btn) {
      /* 배너가 떠 있는 동안에는 헤더의 작은 버튼을 겸치지 않게 감춘다.
         배너를 닫으면 헤더 버튼이 다시 나온다. */
      var inBanner = !!banner && banner.contains(btn);
      btn.hidden = stand || (bannerUp && !inBanner);
      btn.classList.toggle("pwa-ready", !stand && (installEventFired || isIOS() || isSamsung()));
    });
    var modal = q("#pwaModal");
    if (!modal) return;
    var list = q("[data-pwa-steps]");
    if (list) {
      list.innerHTML = steps().map(function (t) { return "<li>" + t + "</li>"; }).join("");
    }
    var inapp = q("[data-pwa-inapp]");
    if (inapp) inapp.hidden = !isInApp();
    var canPrompt = !!deferred && !isInApp() && !stand;
    var promptBtn = q("[data-pwa-prompt]");
    if (promptBtn) promptBtn.hidden = !canPrompt;
    if (list) list.hidden = canPrompt || stand;
    var done = q("[data-pwa-done]");
    if (done) done.hidden = !stand;
    var lead = q("[data-pwa-lead]");
    if (lead) {
      lead.hidden = stand || isInApp();
      lead.textContent = canPrompt
        ? "설치 창이 뜨면 ‘설치’를 누르면 끝납니다."
        : "아래 순서대로 하면 홈 화면에 아이콘이 생깁니다.";
    }
  }

  function openModal() {
    var modal = q("#pwaModal");
    if (!modal) return;
    paint();
    if (modal.tagName === "DIALOG" && modal.showModal) {
      if (!modal.open) modal.showModal();
    } else {
      modal.hidden = false;
    }
    d.documentElement.classList.add("pwa-lock");
    var close = q(".pwa-close");
    if (close) close.focus({ preventScroll: true });
  }

  function closeModal() {
    var modal = q("#pwaModal");
    if (!modal) return;
    if (modal.tagName === "DIALOG" && modal.close) {
      if (modal.open) modal.close();
    } else {
      modal.hidden = true;
    }
    d.documentElement.classList.remove("pwa-lock");
  }

  function doInstall() {
    if (!deferred) { openModal(); return; }
    var ev = deferred;
    deferred = null;
    try {
      ev.prompt();
      ev.userChoice.then(function (choice) {
        if (choice && choice.outcome === "accepted") closeModal();
        paint();
      }).catch(function () { paint(); });
    } catch (err) {
      openModal();
    }
  }

  d.addEventListener("click", function (e) {
    var trigger = e.target.closest ? e.target.closest("[data-pwa-install]") : null;
    if (trigger) {
      e.preventDefault();
      doInstall();
      return;
    }
    if (e.target.closest && e.target.closest("[data-pwa-dismiss]")) {
      e.preventDefault();
      dismissBanner();
      return;
    }
    if (e.target.closest && e.target.closest("[data-pwa-close]")) {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.target.closest && e.target.closest("[data-pwa-prompt]")) {
      e.preventDefault();
      doInstall();
    }
  });

  d.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var modal = q("#pwaModal");
    if (modal && !modal.hidden && modal.tagName !== "DIALOG") closeModal();
  });

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    installEventFired = true;
    paint();
  });

  window.addEventListener("appinstalled", function () {
    deferred = null;
    installEventFired = false;
    closeModal();
    paint();
  });

  if (window.matchMedia) {
    var mq = window.matchMedia("(display-mode: standalone)");
    if (mq.addEventListener) mq.addEventListener("change", paint);
  }

  if ("serviceWorker" in navigator &&
      (location.protocol === "https:" || location.hostname === "localhost" ||
       location.hostname === "127.0.0.1")) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {});
    });
  }

  window.addEventListener("resize", sizeBanner);
  window.addEventListener("orientationchange", sizeBanner);

  if (d.readyState === "loading") {
    d.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  window.DAMOAJOB_PWA = { open: openModal, close: closeModal, paint: paint, banner: mountBanner };
})();
