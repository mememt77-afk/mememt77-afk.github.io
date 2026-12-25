/* 쇼핑룩 v2 — 화면 코드 (app.js)
 * 컨슈머리포트 매거진 톤: 특집 카드 · 기관 발표 알림 · 증거 미디어(불만 카드 · 유튜브 영상 · 사진)
 */
(function () {
  "use strict";

  var E = window.JikguEngine;
  var D = window.JIKGU_DATA;
  var APP_VERSION = "2.0";

  var UI = {
    tab: "scan",
    radarFilter: "all",
    report: null,          // { id, mode: "scan"|"feed"|"saved", charged }
    pendingChargeAfter: null,
    pickUrl: null,
    deferredPrompt: null,
    toastTimer: null
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtDate(d) {
    if (!d) return "";
    return String(d).replace(/-/g, ".");
  }
  function verdictCls(v) { return v === "danger" ? "v-danger" : v === "caution" ? "v-caution" : "v-safe"; }
  function dotCls(v) { return v === "danger" ? "dot-danger" : v === "caution" ? "dot-caution" : "dot-safe"; }
  function videoThumb(v) { return "https://i.ytimg.com/vi/" + encodeURIComponent(v.videoId) + "/hqdefault.jpg"; }

  /* ── 토스트 ─────────────────────────────── */
  function showToast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("is-show");
    clearTimeout(UI.toastTimer);
    UI.toastTimer = setTimeout(function () { t.classList.remove("is-show"); }, 2800);
  }

  /* ── 탭 이동 ─────────────────────────────── */
  function switchTab(tab) {
    UI.tab = tab;
    ["scan", "report", "radar", "vault"].forEach(function (name) {
      var sec = $("tab-" + name);
      if (sec) sec.hidden = name !== tab;
    });
    var btns = document.querySelectorAll(".tab-btn");
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-tab") === tab;
      btns[i].classList.toggle("is-active", on);
      if (on) btns[i].setAttribute("aria-current", "page");
      else btns[i].removeAttribute("aria-current");
    }
    if (tab === "report") renderReport();
    if (tab === "radar") renderRadar();
    if (tab === "vault") renderVault();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* ── 지갑 표시 ─────────────────────────────── */
  function updateWalletChip() {
    var w = E.getWallet();
    var chip = $("walletChip");
    if (w.monthlyActive) chip.textContent = "무제한 · 포인트 " + w.points + "회";
    else chip.textContent = "무료 " + w.free + "회 · 포인트 " + w.points + "회";
  }

  /* ── 판독 홈: 빠른 샘플 목록 ─────────────────────────────── */
  function renderSamples() {
    var grid = $("sampleGrid");
    var html = "";
    D.products.forEach(function (p) {
      html += '<button type="button" class="sample-btn" data-action="sample" data-id="' + esc(p.id) + '">' +
        (p.image ? '<img class="sample-thumb" src="' + esc(p.image) + '" alt="" loading="lazy">' : '') +
        '<span class="sample-text">' +
          '<span class="sample-top"><span class="dot ' + dotCls(p.verdict) + '"></span> ' + esc(p.verdictLabel) + ' · ' + esc(p.category) + '</span>' +
          '<span class="sample-name">' + esc(p.shortTitle) + '</span>' +
        '</span>' +
        '<span class="sample-arrow" aria-hidden="true">↗</span>' +
        '</button>';
    });
    grid.innerHTML = html;
  }

  /* ── 판독 홈: 기관 발표 위험 알림 ─────────────────────────────── */
  function renderAlerts() {
    // 판독 홈에는 대표 기관 발표 2건만 (나머지는 전체 보기 → 위험 경보)
    var feed = D.products.filter(function (p) { return p.verdict === "danger"; }).slice(0, 2);
    var box = $("alertsList");
    box.innerHTML = feed.map(function (p) {
      return '<button type="button" class="alert-row" data-action="open-feed" data-id="' + esc(p.id) + '">' +
        (p.image ? '<img class="alert-thumb" src="' + esc(p.image) + '" alt="' + esc(p.imageAlt || p.title) + '" loading="lazy">' : '') +
        '<span class="alert-body">' +
          '<span class="alert-tag">위험 · 기관 발표</span>' +
          '<span class="alert-title">' + esc(p.alertTitle || p.title) + '</span>' +
          '<span class="alert-sub">' + esc(p.alertSub || p.feedStat) + '</span>' +
        '</span>' +
        '</button>';
    }).join("");
  }

  function showSearchMessage(title, sub) {
    var box = $("searchResult");
    box.hidden = false;
    box.innerHTML = '<strong>' + esc(title) + '</strong><span>' + esc(sub) + '</span>';
  }
  function hideSearchMessage() { $("searchResult").hidden = true; $("searchResult").innerHTML = ""; }

  function doSearch() {
    var input = $("searchInput");
    var q = input.value.trim();
    if (!q) { showSearchMessage("검색어를 입력해 주세요", "예: SZUK, 헤드폰, AS-228"); return; }
    var r = E.searchDb(q);
    if (r.status === "match") {
      hideSearchMessage();
      runScanById(r.product.id, { via: "text" });
    } else if (r.status === "pick") {
      hideSearchMessage();
      openPickSheet(r.candidates, null, null);
    } else {
      showSearchMessage("아직 판독 목록에 없는 상품이에요", "지금은 실제로 확인한 6개 해외직구 사례만 판독할 수 있어요. 이렇게 찾아보세요: SZUK, 헤드폰, 키링, 물안경, 샌들, AS-228");
    }
  }

  /* ── 사진 파일 ─────────────────────────────── */
  function handleFile(file) {
    if (!file) return;
    var url = null;
    try { url = URL.createObjectURL(file); } catch (e) { url = null; }
    var r = E.identifyProduct({ type: "file", name: file.name });
    if (r.status === "match") {
      if (url) URL.revokeObjectURL(url);
      runScanById(r.product.id, { via: "file" });
      return;
    }
    if (r.status === "pick") {
      openPickSheet(r.candidates, url, file.name);
      return;
    }
    // 파일 이름에서 단서를 못 찾음 → 6개 중 골라 주세요
    openPickSheet(D.products, url, file.name);
  }

  /* ── 리포트 열기 / 판독 실행 ─────────────────────────────── */
  function runScanById(id, opts) {
    opts = opts || {};
    if (opts.free) {
      showReport(id, { mode: opts.mode || "feed", charged: "none" });
      return;
    }
    var res = E.consumePoint(id);
    if (!res.ok && res.needCharge) {
      UI.pendingChargeAfter = id;
      openChargeSheet("무료 체험 5회와 포인트를 다 썼어요. 충전하면 바로 이어서 판독할게요.");
      return;
    }
    E.setLastReport({ id: id, mode: "scan", charged: res.charged });
    showReport(id, { mode: "scan", charged: res.charged });
    if (res.charged === "cache") showToast("이미 판독한 상품이에요 · 캐시로 열었어요 (0회 차감)");
    else if (res.charged === "free") showToast("무료 체험 1회를 썼어요 (남은 무료 " + res.wallet.free + "회)");
    else if (res.charged === "point") showToast("포인트 1회를 썼어요 (남은 포인트 " + res.wallet.points + "회)");
    else if (res.charged === "monthly") showToast("월 무제한으로 열었어요 (차감 없음)");
    updateWalletChip();
  }

  function showReport(id, meta) {
    UI.report = { id: id, mode: meta.mode, charged: meta.charged };
    renderReport();
    switchTab("report");
  }

  function chargeChip(mode, charged) {
    if (mode === "feed") return { text: "위험 경보 공개 정보 · 차감 없음", cls: "" };
    if (mode === "saved") return { text: "보관함에서 열기 · 차감 없음", cls: "" };
    if (charged === "cache") return { text: "캐시 판독 · 0회 차감", cls: "is-cache" };
    if (charged === "free") return { text: "무료 체험 1회 사용", cls: "" };
    if (charged === "point") return { text: "포인트 1회 사용", cls: "" };
    if (charged === "monthly") return { text: "월 무제한 · 차감 없음", cls: "is-cache" };
    return null;
  }

  function renderReport() {
    var body = $("reportBody");
    var rep = UI.report;
    if (!rep) {
      body.innerHTML =
        '<div class="empty-state">' +
        '<strong>아직 판독한 상품이 없어요</strong>' +
        '<p>판독 홈에서 사진을 올리거나 특집 카드를 눌러 보세요.</p>' +
        '<button type="button" class="btn btn-primary" data-action="go-tab" data-tab="scan">판독 홈으로 가기</button>' +
        '</div>';
      return;
    }
    var p = E.findProduct(rep.id);
    if (!p) {
      body.innerHTML = '<div class="empty-state"><strong>리포트를 찾을 수 없어요</strong><p>다시 스캔해 주세요.</p>' +
        '<button type="button" class="btn btn-primary" data-action="go-tab" data-tab="scan">판독 홈으로 가기</button></div>';
      return;
    }
    var hz = E.checkPublicHazards(p);
    var cm = E.summarizeComplaints(p);
    var videos = E.listVideos(p);
    var saved = E.isSaved(p.id);
    var chip = chargeChip(rep.mode, rep.charged);
    var vc = verdictCls(p.verdict);

    var html = "";

    // ── 판정 카드 ──
    html += '<div class="verdict-card ' + vc + '">' +
      '<div class="verdict-line ' + vc + '"><span class="verdict-dot dot ' + dotCls(p.verdict) + '"></span><span class="verdict-word">' + esc(p.verdictLabel) + '</span></div>' +
      '<h2 class="verdict-product">' + esc(p.title) + '</h2>' +
      '<p class="verdict-sum">' + esc(p.verdictLine) + '</p>' +
      '<div class="verdict-meta">' +
        (chip ? '<span class="meta-chip ' + chip.cls + '">' + esc(chip.text) + '</span>' : '') +
        '<span class="meta-chip">확인 ' + esc(fmtDate(D.updatedAt)) + '</span>' +
        '<span class="meta-chip">' + esc(p.category) + '</span>' +
        '<span class="meta-chip">' + esc(p.scope || "해외직구 사례") + '</span>' +
      '</div>' +
      '<div class="signal-row" aria-label="신호등 판정 ' + esc(p.verdictLabel) + '">' +
        '<div class="signal-cell ' + (p.verdict === "danger" ? "on-danger" : "") + '"><span class="dot"></span>위험</div>' +
        '<div class="signal-cell ' + (p.verdict === "caution" ? "on-caution" : "") + '"><span class="dot"></span>주의</div>' +
        '<div class="signal-cell ' + (p.verdict === "safe" ? "on-safe" : "") + '"><span class="dot"></span>안전</div>' +
      '</div>' +
    '</div>';

    // ── 대표 사진 ──
    if (p.image) {
      html += '<figure class="report-photo">' +
        '<img src="' + esc(p.image) + '" alt="' + esc(p.imageAlt || p.title) + '" width="900" height="675">' +
        '<figcaption>' + esc(D.photoNote || "대표 이미지") + '</figcaption>' +
      '</figure>';
    }

    // ── ① 공공 유해성·KC·과장 스펙 ──
    html += '<div class="block">' +
      '<h3>' + esc(hz.title) + '</h3>' +
      (hz.note ? '<p class="block-note">' + esc(hz.note) + '</p>' : '') +
      '<ul class="block-list">' +
      hz.items.map(function (it) {
        return '<li class="block-item">' +
          (it.tag ? '<span class="tag">' + esc(it.tag) + '</span>' : '') +
          '<p class="item-text">' + esc(it.text) + '</p>' +
          '<a class="src-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">출처: ' + esc(it.src) + (it.date ? ' (' + esc(it.date) + ')' : '') + ' ↗</a>' +
          '</li>';
      }).join("") +
      '</ul></div>';

    // ── ② 실제 구매자 불만 + 증거 미디어 ──
    html += '<div class="block">' +
      '<h3>' + esc(cm.title) + '</h3>' +
      (cm.note ? '<p class="block-note">' + esc(cm.note) + '</p>' : '') +
      '<ul class="block-list">' +
      cm.items.map(function (it) {
        return '<li class="quote-card">' +
          '<span class="quote-kind">' + esc(it.kind || "출처 유형 미상") + '</span>' +
          '<p class="quote-text">' + esc(it.text) + '</p>' +
          '<div class="quote-foot">' +
            '<a class="src-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">원문 보기 ↗</a>' +
            (it.date ? '<span class="quote-date">' + esc(fmtDate(it.date)) + '</span>' : '') +
          '</div>' +
          '</li>';
      }).join("") +
      '</ul>' +
      '<p class="privacy-note">개인 아이디·닉네임은 가리고, 출처 유형과 핵심 불만만 요약했어요.</p>' +
      (videos.length ?
        '<h4 class="media-head">관련 영상 <span>· 유튜브에서 실제로 확인된 영상</span></h4>' +
        '<div class="video-list">' +
        videos.map(function (v) {
          return '<a class="video-card" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer" data-video="' + esc(v.videoId) + '">' +
            '<span class="video-thumb">' +
              '<img src="' + videoThumb(v) + '" alt="유튜브 영상 썸네일: ' + esc(v.title) + '" loading="lazy">' +
              '<span class="video-play" aria-hidden="true">▶</span>' +
            '</span>' +
            '<span class="video-body">' +
              '<span class="video-kind">유튜브 · ' + esc(v.kind || "영상") + '</span>' +
              '<span class="video-title">' + esc(v.title) + '</span>' +
              '<span class="video-meta">' + esc(v.channel) + ' · 영상 보기 ↗</span>' +
            '</span>' +
          '</a>';
        }).join("") +
        '</div>'
      : '') +
      '</div>';

    // ── ③ 중립 구매 전 체크 기준 ──
    html += '<div class="block">' +
      '<h3>③ 구매 전 체크 기준</h3>' +
      '<p class="block-note">특정 상품을 권하지 않는 중립 기준이에요. 제휴 링크는 없어요.</p>' +
      '<ul class="check-list">' +
      (p.checklist || []).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join("") +
      '</ul></div>';

    // ── 출처 ──
    html += '<div class="sources-box">' +
      '<h3>참고한 출처 (' + (p.sources || []).length + ')</h3>' +
      '<ul>' +
      (p.sources || []).map(function (s) {
        return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.name) + ' ↗</a> <span class="src-date">' + esc(fmtDate(s.date)) + '</span></li>';
      }).join("") +
      '</ul></div>';

    html += '<p class="disclaimer">이 리포트는 공개된 공식 조사 결과와 공개 후기를 정리한 참고 자료예요. 특정 판매자나 제품의 법적 책임을 단정하지 않아요. 쇼핑룩은 어떤 쇼핑몰과도 제휴·협찬·광고 관계가 없어요.</p>';

    // ── 버튼 ──
    html += '<div class="report-actions">' +
      '<button type="button" class="btn ' + (saved ? "btn-ghost" : "btn-primary") + '" data-action="toggle-save" data-id="' + esc(p.id) + '" aria-pressed="' + (saved ? "true" : "false") + '">' + (saved ? "보관함에 저장됨 ✓" : "보관함 저장") + '</button>' +
      '<button type="button" class="btn btn-ghost" data-action="new-scan">새로 스캔하기</button>' +
      '</div>';

    body.innerHTML = html;
  }

  /* ── 위험 경보 ─────────────────────────────── */
  var RADAR_FILTERS = [
    { id: "all", label: "전체" },
    { id: "danger", label: "위험" },
    { id: "caution", label: "주의" }
  ];

  function renderRadar() {
    var feed = E.getRadarFeed();
    var chips = $("radarChips");
    chips.innerHTML = RADAR_FILTERS.map(function (f) {
      var n = f.id === "all" ? feed.length : feed.filter(function (p) { return p.verdict === f.id; }).length;
      return '<button type="button" class="chip' + (UI.radarFilter === f.id ? " is-on" : "") + '" data-action="radar-filter" data-filter="' + f.id + '" aria-pressed="' + (UI.radarFilter === f.id ? "true" : "false") + '">' + f.label + ' ' + n + '</button>';
    }).join("");

    var list = UI.radarFilter === "all" ? feed : feed.filter(function (p) { return p.verdict === UI.radarFilter; });
    var box = $("radarList");
    if (!list.length) {
      box.innerHTML = '<div class="saved-empty">이 조건의 사례가 없어요.</div>';
      return;
    }
    box.innerHTML = list.map(function (p) {
      return '<button type="button" class="feed-card" data-action="open-feed" data-id="' + esc(p.id) + '">' +
        (p.image ? '<img class="feed-thumb" src="' + esc(p.image) + '" alt="" loading="lazy">' : '') +
        '<span class="feed-body">' +
          '<span class="feed-top">' +
            '<span>' + esc(fmtDate(p.feedDate)) + '</span>' +
            '<span>· ' + esc(p.feedOrg) + '</span>' +
            '<span>· ' + esc(p.scope || "해외직구 사례") + '</span>' +
            '<span class="feed-verdict ' + verdictCls(p.verdict) + '">' + esc(p.verdictLabel) + '</span>' +
          '</span>' +
          '<span class="feed-title" style="display:block">' + esc(p.title) + '</span>' +
          '<span class="feed-stat" style="display:block">' + esc(p.feedStat) + '</span>' +
          '<span class="feed-more">리포트 보기 →</span>' +
        '</span>' +
        '</button>';
    }).join("");
  }

  /* ── 내 보관함 ─────────────────────────────── */
  function renderVault() {
    var w = E.getWallet();
    $("walletCard").innerHTML =
      '<div class="wallet-grid">' +
        '<div class="wallet-cell"><div class="wallet-label">무료 체험</div><div class="wallet-num" id="walletFree">' + w.free + '<small>회 남음</small></div></div>' +
        '<div class="wallet-cell"><div class="wallet-label">포인트</div><div class="wallet-num" id="walletPoints">' + w.points + '<small>회</small></div>' +
          (w.monthlyActive ? '<div class="wallet-monthly">월 무제한 · ' + esc(w.monthlyLabel) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="wallet-actions">' +
        '<button type="button" class="btn btn-on-navy" data-action="open-charge">충전하기</button>' +
        '<button type="button" class="btn btn-outline-navy" data-action="go-tab" data-tab="scan">상품 스캔</button>' +
      '</div>';

    var saved = E.getSaved();
    $("savedCount").textContent = saved.length ? saved.length + "개" : "";
    var area = $("savedArea");
    if (!saved.length) {
      area.innerHTML = '<div class="saved-empty">리포트 화면에서 <b>보관함 저장</b>을 누르면 여기에 모여요.<br>저장한 상품은 나란히 비교할 수 있어요.</div>';
      return;
    }
    area.innerHTML = '<div class="saved-strip">' + saved.map(function (p) {
      var hz = p.hazards || [];
      var cm = p.complaints || [];
      return '<article class="saved-card ' + verdictCls(p.verdict) + '">' +
        '<button type="button" class="saved-del" data-action="unsave" data-id="' + esc(p.id) + '" aria-label="' + esc(p.shortTitle) + ' 삭제">×</button>' +
        (p.image ? '<img class="saved-thumb" src="' + esc(p.image) + '" alt="" loading="lazy">' : '') +
        '<span class="saved-verdict ' + verdictCls(p.verdict) + '">' + esc(p.verdictLabel) + '</span>' +
        '<h3 class="saved-title">' + esc(p.shortTitle) + '</h3>' +
        '<p class="saved-line">' + esc(p.verdictLine) + '</p>' +
        '<p class="saved-meta">경고 ' + hz.length + '건 · 불만 ' + cm.length + '건</p>' +
        '<button type="button" class="btn btn-ghost saved-open" data-action="open-saved" data-id="' + esc(p.id) + '">리포트 열기</button>' +
        '</article>';
    }).join("") + '</div>';

    var n = E.getNotify();
    var tg = $("notifyToggle");
    tg.setAttribute("aria-checked", n ? "true" : "false");
  }

  function renderNotify() {
    var tg = $("notifyToggle");
    tg.setAttribute("aria-checked", E.getNotify() ? "true" : "false");
  }

  /* ── 설치 배너 ─────────────────────────────── */
  function isStandalone() {
    try {
      return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    } catch (e) { return false; }
  }
  function renderInstallBanner() {
    var show = !E.isInstallDismissed() && !isStandalone();
    $("installBanner").hidden = !show;
  }

  /* ── 바텀 시트 ─────────────────────────────── */
  function openSheet(id) {
    ["sheetCharge", "sheetPick", "sheetInstall"].forEach(function (s) {
      $(s).hidden = s !== id;
    });
    $("sheetBackdrop").hidden = false;
  }
  function closeSheets() {
    ["sheetCharge", "sheetPick", "sheetInstall"].forEach(function (s) { $(s).hidden = true; });
    $("sheetBackdrop").hidden = true;
    UI.pendingChargeAfter = null;
    if (UI.pickUrl) {
      try { URL.revokeObjectURL(UI.pickUrl); } catch (e) {}
      UI.pickUrl = null;
    }
  }

  function openChargeSheet(message) {
    var w = E.getWallet();
    $("chargeWallet").innerHTML = '지금 지갑 · 무료 체험 <b>' + w.free + '회</b> · 포인트 <b>' + w.points + '회</b>' +
      (w.monthlyActive ? ' · 월 무제한 <b>' + esc(w.monthlyLabel) + '</b>' : '');
    if (message) $("chargeWallet").innerHTML += '<br><span style="font-weight:600;color:#6E6B63">' + esc(message) + '</span>';
    $("planList").innerHTML = D.plans.map(function (pl) {
      return '<button type="button" class="plan-btn" data-action="buy-plan" data-plan="' + esc(pl.id) + '">' +
        '<span class="plan-left"><span class="plan-name" style="display:block">' + esc(pl.name) + '</span>' +
        '<span class="plan-unit">' + esc(pl.unit) + '</span></span>' +
        '<span class="plan-right">' + (pl.tag ? '<span class="plan-tag">' + esc(pl.tag) + '</span>' : '') +
        '<span class="plan-price">' + esc(pl.priceText) + '</span></span>' +
        '</button>';
    }).join("");
    openSheet("sheetCharge");
  }

  function buyPlan(planId) {
    var r = E.grantPoints(planId);
    if (!r.ok) return;
    updateWalletChip();
    var pending = UI.pendingChargeAfter;
    closeSheets();
    if (r.plan.monthly) showToast("데모 충전 완료 · 30일 무제한이 열렸어요 (결제 없음)");
    else showToast("데모 충전 완료 · " + r.plan.points + "회가 들어왔어요 (결제 없음)");
    if (UI.tab === "vault") renderVault();
    if (pending) runScanById(pending, { via: "after-charge" });
  }

  function openPickSheet(candidates, previewUrl, fileName) {
    UI.pickUrl = previewUrl || null;
    var prev = $("pickPreview");
    if (previewUrl) {
      prev.hidden = false;
      prev.innerHTML = '<img src="' + previewUrl + '" alt="올린 사진 미리보기"><span>' + esc(fileName || "올린 사진") + '</span>';
    } else {
      prev.hidden = true;
      prev.innerHTML = "";
    }
    $("pickSub").textContent = "데모에서는 사진 글자를 자동으로 읽지 못해요. 아래에서 제품을 고르면 바로 판독해요. (실제 출시 버전에서는 사진 인식 AI가 제품을 찾아줘요)";
    $("pickList").innerHTML = candidates.map(function (p) {
      return '<button type="button" class="pick-btn" data-action="pick-product" data-id="' + esc(p.id) + '">' +
        '<span class="dot ' + dotCls(p.verdict) + '"></span><span>' + esc(p.shortTitle) + ' · ' + esc(p.verdictLabel) + '</span></button>';
    }).join("");
    openSheet("sheetPick");
  }

  /* ── 클릭 처리 (이벤트 위임) ─────────────────────────────── */
  function onClick(ev) {
    var el = ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!el) return;
    var action = el.getAttribute("data-action");

    switch (action) {
      case "go-tab":
        if (UI.tab === "report" && el.getAttribute("data-tab") !== "report") renderReport();
        switchTab(el.getAttribute("data-tab"));
        break;

      case "pick-file":
        $("fileInput").click();
        break;

      case "search":
        doSearch();
        break;

      case "sample":
        runScanById(el.getAttribute("data-id"), { via: "sample" });
        break;

      case "pick-product": {
        var id = el.getAttribute("data-id");
        closeSheets();
        runScanById(id, { via: "pick" });
        break;
      }

      case "open-feed":
        runScanById(el.getAttribute("data-id"), { free: true, mode: "feed" });
        break;

      case "open-saved":
        runScanById(el.getAttribute("data-id"), { free: true, mode: "saved" });
        break;

      case "toggle-save": {
        var pid = el.getAttribute("data-id");
        var nowSaved = E.toggleSaved(pid);
        showToast(nowSaved ? "보관함에 저장했어요" : "보관함에서 삭제했어요");
        renderReport();
        break;
      }

      case "new-scan":
        switchTab("scan");
        break;

      case "unsave": {
        var uid = el.getAttribute("data-id");
        E.removeSaved(uid);
        showToast("보관함에서 삭제했어요");
        renderVault();
        break;
      }

      case "open-charge":
        UI.pendingChargeAfter = null;
        openChargeSheet("");
        break;

      case "buy-plan":
        buyPlan(el.getAttribute("data-plan"));
        break;

      case "close-sheet":
        closeSheets();
        break;

      case "radar-filter":
        UI.radarFilter = el.getAttribute("data-filter");
        renderRadar();
        break;

      case "toggle-notify": {
        var next = !E.getNotify();
        E.setNotify(next);
        renderNotify();
        showToast(next ? "알림은 출시 예정이에요. 켜 둔 것으로 데모에만 저장할게요." : "알림 설정을 껐어요.");
        break;
      }

      case "install-app":
        if (UI.deferredPrompt) {
          UI.deferredPrompt.prompt();
          UI.deferredPrompt.userChoice.then(function () { UI.deferredPrompt = null; }).catch(function () {});
        } else {
          openSheet("sheetInstall");
        }
        break;

      case "dismiss-install":
        E.dismissInstall();
        renderInstallBanner();
        break;
    }
  }

  /* ── 시작 ─────────────────────────────── */
  function bindEvents() {
    document.addEventListener("click", onClick);

    $("sheetBackdrop").addEventListener("click", closeSheets);
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !$("sheetBackdrop").hidden) closeSheets();
      if (ev.key === "Enter" && ev.target && ev.target.id === "searchInput") doSearch();
    });

    $("fileInput").addEventListener("change", function () {
      var f = this.files && this.files[0];
      this.value = "";
      handleFile(f);
    });
    $("uploadBtn").addEventListener("dragover", function (ev) { ev.preventDefault(); });
    $("uploadBtn").addEventListener("drop", function (ev) {
      ev.preventDefault();
      var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      handleFile(f);
    });
    $("searchInput").addEventListener("input", function () {
      if (!$("searchResult").hidden) hideSearchMessage();
    });

    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      UI.deferredPrompt = ev;
      renderInstallBanner();
    });
    window.addEventListener("appinstalled", function () {
      E.dismissInstall();
      renderInstallBanner();
      showToast("홈 화면에 설치했어요");
    });
  }

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    if (!/^https?:$/.test(window.location.protocol)) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }

  function init() {
    var lr = E.getLastReport();
    if (lr) UI.report = { id: lr.product.id, mode: lr.mode, charged: lr.charged };
    var issue = $("issueLine");
    if (issue && D.issue) issue.textContent = D.issue + " · " + (D.issueSub || "실시간 위험 판독");
    var db = $("dbNote");
    if (db) db.textContent = "쇼핑룩 v" + APP_VERSION + " · 판독 데이터 " + D.dbCount + "개 해외직구 사례 · 최종 확인 " + fmtDate(D.updatedAt) + " · 공개 자료 기준";
    renderSamples();
    renderAlerts();
    renderRadar();
    renderVault();
    renderReport();
    renderNotify();
    updateWalletChip();
    renderInstallBanner();
    bindEvents();
    switchTab("scan");
    registerSW();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
