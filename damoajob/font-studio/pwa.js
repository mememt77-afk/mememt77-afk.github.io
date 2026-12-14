/* 다모아잡 — 바탕화면 앱 설치 공통 스크립트
   · Android/데스크톱 Chrome: beforeinstallprompt를 잡아 네이티브 설치창을 띄운다
   · iOS Safari·기타 브라우저: 공유 시트/메뉴 순서를 모달로 안내한다
   · 이미 앱으로 열려 있으면(standalone) 설치 버튼을 감춘다 */
(function () {
  "use strict";

  var d = document;
  var deferred = null;
  var installEventFired = false;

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

  function paint() {
    var stand = isStandalone();
    all("[data-pwa-install]").forEach(function (btn) {
      btn.hidden = stand;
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

  if (d.readyState === "loading") {
    d.addEventListener("DOMContentLoaded", paint);
  } else {
    paint();
  }
  window.DAMOAJOB_PWA = { open: openModal, close: closeModal, paint: paint };
})();
