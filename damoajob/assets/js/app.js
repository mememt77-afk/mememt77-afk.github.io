/* 다모아잡 쇼룸 — 카드 렌더 · 카테고리/검색 필터 · 상세 모달 */
(function () {
  "use strict";

  var CATEGORY_LABEL = {
    office: "오피스 웹",
    business: "비즈니스 웹",
    life: "생활 웹"
  };

  var PRODUCTS = window.DAMOAJOB_PRODUCTS || [];
  var state = { category: "all", query: "" };
  var modalStack = [];

  var grid = document.getElementById("productGrid");
  var emptyState = document.getElementById("emptyState");
  var searchInput = document.getElementById("q");
  var detailModal = document.getElementById("detailModal");
  var detailContent = document.getElementById("detailContent");
  var kmongModal = document.getElementById("kmongModal");
  var kmongTitle = document.getElementById("kmongTitle");
  var kmongBody = document.getElementById("kmongBody");

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function productById(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (PRODUCTS[i].id === id) return PRODUCTS[i];
    }
    return null;
  }

  function metaLine(p) {
    return "NO." + p.no + " · " + (CATEGORY_LABEL[p.category] || p.category);
  }

  function matches(p, q) {
    if (!q) return true;
    var hay = [p.no, p.title, p.summary, p.keywords, CATEGORY_LABEL[p.category], "no" + p.no]
      .join(" ")
      .toLowerCase()
      .replace(/\s+/g, "");
    var needle = q.toLowerCase().replace(/\s+/g, "");
    return hay.indexOf(needle) !== -1;
  }

  /* ---------- 카드 ---------- */
  function cardHTML(p) {
    var live = p.status === "live";
    var head =
      '<div class="card-head">' +
      '<p class="card-no">' + esc(metaLine(p)) + "</p>" +
      (live
        ? '<div class="card-head-right"><p class="card-price">' + esc(p.price) + "</p>" +
          (p.kmongStatus
            ? '<p class="card-status card-kmong-status">크몽 승인 대기 중</p>'
            : "") +
          "</div>"
        : '<p class="card-status">' + esc(p.price) + "</p>") +
      "</div>";

    var title = live
      ? '<h3><button class="card-title-btn" type="button" data-open="' + esc(p.id) + '">' +
        esc(p.title) + ' <span aria-hidden="true">→</span></button></h3>'
      : "<h3>" + esc(p.title) + "</h3>";

    var actions = "";
    if (live) {
      var demo = p.links && p.links.demo
        ? '<a class="btn btn-sm btn-open" href="' + esc(p.links.demo) + '" target="_blank" rel="noopener">앱 바로 열기 <span aria-hidden="true">↗</span></a>'
        : "";
      var sample = !demo && p.links && p.links.sample
        ? '<a class="btn btn-sm btn-open" href="' + esc(p.links.sample) + '" target="_blank" rel="noopener">' +
          esc(p.links.sampleLabel || "시트·샘플 바로 열기") + ' <span aria-hidden="true">↗</span></a>'
        : "";
      var pdf = p.links && p.links.pdf
        ? '<a class="btn btn-sm" href="' + esc(p.links.pdf) + '" target="_blank" rel="noopener">설명서 PDF</a>'
        : "";
      var kmongBuy = p.links && p.links.kmong
        ? '<a class="btn btn-primary btn-sm btn-wide" href="' + esc(p.links.kmong) + '" target="_blank" rel="noopener">크몽 페이지에서 결제 · 의뢰 ↗</a>'
        : '<button class="btn btn-primary btn-sm btn-wide" type="button" data-kmong="' + esc(p.id) + '">크몽에서 안전결제 · 의뢰</button>';
      actions = '<div class="card-actions">' + demo + sample + pdf + kmongBuy + "</div>";
    } else {
      actions =
        '<div class="card-soon-note"><span>상세 설명 · 라이브 시연 · 1분 PDF 설명서 순차 오픈 예정</span>' +
        '<span class="arrow" aria-hidden="true">→</span></div>';
    }

    return (
      '<article class="card ' + (live ? "is-live" : "is-soon") + '" data-id="' + esc(p.id) + '"' +
      (live ? "" : ' role="button" tabindex="0" aria-label="' + esc(p.title + " 준비 중 상세 보기") + '"') +
      ">" +
      head +
      title +
      "<p>" + esc(p.summary) + "</p>" +
      actions +
      "</article>"
    );
  }

  function render() {
    var list = PRODUCTS.filter(function (p) {
      var catOk = state.category === "all" || p.category === state.category;
      return catOk && matches(p, state.query);
    });

    grid.innerHTML = list.map(cardHTML).join("");
    emptyState.hidden = list.length !== 0;
  }

  /* ---------- 탭 ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      state.category = tab.getAttribute("data-cat");
      tabs.forEach(function (t) {
        t.setAttribute("aria-selected", t === tab ? "true" : "false");
      });
      render();
    });
  });

  searchInput.addEventListener("input", function () {
    state.query = searchInput.value.trim();
    render();
  });

  /* ---------- 모달 공통 ---------- */
  function lockBody() {
    document.body.classList.add("is-locked");
  }
  function unlockBody() {
    if (!modalStack.length) document.body.classList.remove("is-locked");
  }
  function openModal(el) {
    if (modalStack.indexOf(el) !== -1) return;
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
    modalStack.push(el);
    lockBody();
    var panel = el.querySelector(".modal-panel");
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }
  }
  function closeModal(el) {
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
    modalStack = modalStack.filter(function (m) { return m !== el; });
    unlockBody();
  }
  function closeAll() {
    modalStack.slice().forEach(closeModal);
  }

  /* ---------- 상세 모달 내용 ---------- */
  function headHTML(p, priceLine) {
    var links = p.links || {};
    var actions = "";
    if (p.status === "live") {
      if (links.demo) {
        actions += '<a class="btn btn-sm btn-open" href="' + esc(links.demo) + '" target="_blank" rel="noopener">앱 바로 열기 ↗</a>';
      } else if (links.sample) {
        actions += '<a class="btn btn-sm btn-open" href="' + esc(links.sample) + '" target="_blank" rel="noopener">' +
          esc(links.sampleLabel || "시트·샘플 바로 열기") + ' ↗</a>';
      }
      if (links.pdf) {
        actions += '<a class="btn btn-sm" href="' + esc(links.pdf) + '" target="_blank" rel="noopener">1분 PDF 설명서</a>';
      }
      actions += links.kmong
        ? '<a class="btn btn-primary btn-sm" href="' + esc(links.kmong) + '" target="_blank" rel="noopener">크몽 페이지 ↗</a>'
        : '<button class="btn btn-primary btn-sm" type="button" data-kmong="' + esc(p.id) + '">크몽에서 안전결제</button>';
    }
    return (
      '<div class="modal-head">' +
      '<div class="modal-head-main">' +
      '<p class="eyebrow eyebrow-sm">' + esc(metaLine(p)) + "</p>" +
      '<h2 class="modal-title" id="detailTitle">' + esc(p.title) + "</h2>" +
      '<p class="modal-price">' + esc(priceLine) + "</p>" +
      "</div>" +
      (actions ? '<div class="modal-head-actions">' + actions + "</div>" : "") +
      '<button class="modal-close" type="button" data-close aria-label="상세 닫기">닫기 ✕</button>' +
      "</div>"
    );
  }

  function liveBodyHTML(p) {
    var out = '<div class="modal-body">';

    if (p.links && p.links.video) {
      out +=
        '<section class="m-block">' +
        '<h3 class="m-block-title" id="vidTitle"><span>00</span> 실사용 시연 영상</h3>' +
        '<div style="border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#0b1120;">' +
        '<video id="detailVideo" controls playsinline preload="metadata" poster="' +
        esc((p.links && p.links.poster) || (p.featured && p.featured.shots && p.featured.shots[0]) || (p.screens && p.screens[0] && p.screens[0].src) || '') +
        '" style="display:block;width:100%;max-height:460px;background:#0b1120;">' +
        '<source src="' + esc(p.links.video) + '" type="video/mp4" />' +
        "</video></div></section>";
    }

    /* 01 기능 요약 */
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>01</span> 기능 요약</h3>' +
      '<div class="feature-list">' +
      p.features.map(function (f) {
        return '<div class="feature"><h4>' + esc(f.t) + "</h4><p>" + esc(f.d) + "</p></div>";
      }).join("") +
      "</div></section>";

    /* 02 실제 화면 */
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>02</span> 실제 화면 4종</h3>' +
      '<div class="screen-grid">' +
      p.screens.map(function (s) {
        return (
          '<figure class="screen">' +
          '<img src="' + esc(s.src) + '" alt="' + esc(s.alt) + '" loading="lazy" />' +
          "<figcaption><b>" + esc(s.title) + "</b><span>" + esc(s.desc) + "</span></figcaption>" +
          "</figure>"
        );
      }).join("") +
      "</div></section>";

    /* 03 패키지 가격 */
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>03</span> 패키지 가격</h3>' +
      '<div class="pkgs">' +
      p.packages.map(function (pk, i) {
        return (
          '<div class="pkg' + (i === 0 ? " is-featured" : "") + '">' +
          '<span class="pkg-name">' + esc(pk.name) + "</span>" +
          '<span class="pkg-price">' + esc(pk.price) + "</span>" +
          '<span class="pkg-scope">' + esc(pk.scope) + "</span>" +
          "</div>"
        );
      }).join("") +
      "</div>" +
      (p.packageNote ? '<p class="fine">' + esc(p.packageNote) + "</p>" : "") +
      "</section>";

    /* 04 데이터 저장 안내 */
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>04</span> 데이터 저장 안내</h3>' +
      '<div class="split">' +
      p.storage.map(function (s) {
        return (
          '<div class="note-box' + (s.accent ? " is-accent" : "") + '">' +
          "<h4>" + esc(s.t) + "</h4><p>" + esc(s.d) + "</p></div>"
        );
      }).join("") +
      "</div></section>";

    /* 05 A/S · 납품물 */
    var as = p.aftersales || {};
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>05</span> A/S · 납품물</h3>' +
      '<div class="as-block">' +
      "<h4>" + esc(as.title || "A/S 안내") + "</h4>" +
      "<p>" + esc(as.d || "") + "</p>" +
      (as.bullets && as.bullets.length
        ? '<ul class="as-list">' + as.bullets.map(function (b) {
            return "<li>" + esc(b) + "</li>";
          }).join("") + "</ul>"
        : "") +
      "</div></section>";

    /* CTA */
    var links = p.links || {};
    out += '<div class="modal-cta">';
    if (links.demo) {
      out += '<a class="btn btn-open" href="' + esc(links.demo) + '" target="_blank" rel="noopener">앱 바로 열기 ↗</a>';
    } else if (links.sample) {
      out += '<a class="btn btn-open" href="' + esc(links.sample) + '" target="_blank" rel="noopener">' +
        esc(links.sampleLabel || "시트·샘플 바로 열기") + ' ↗</a>';
    }
    if (links.pdf) {
      out += '<a class="btn" href="' + esc(links.pdf) + '" target="_blank" rel="noopener">1분 PDF 설명서</a>';
    }
    out += links.kmong
      ? '<a class="btn btn-primary" href="' + esc(links.kmong) + '" target="_blank" rel="noopener">크몽 페이지에서 결제 · 의뢰 ↗</a>'
      : '<button class="btn btn-primary" type="button" data-kmong="' + esc(p.id) + '">크몽에서 안전결제 · 의뢰</button>';
    out += "</div></div>";
    return out;
  }

  function soonBodyHTML(p) {
    var out = '<div class="modal-body">';
    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>01</span> 무엇을 해결하나</h3>' +
      '<p class="modal-p">' + esc(p.summary) + "</p></section>";

    if (p.plan && p.plan.length) {
      out +=
        '<section class="m-block">' +
        '<h3 class="m-block-title"><span>02</span> 예정 기능</h3>' +
        '<ul class="plan-list">' + p.plan.map(function (t) {
          return "<li>" + esc(t) + "</li>";
        }).join("") + "</ul></section>";
    }

    out +=
      '<section class="m-block">' +
      '<h3 class="m-block-title"><span>03</span> 오픈 안내</h3>' +
      '<p class="modal-p">완성되는 순서대로 이 쇼룸에 상세 설명 · 라이브 시연 · 1분 PDF 설명서가 올라갑니다. ' +
      "지금 바로 쓰실 수 있는 솔루션은 NO.001 영수증톡톡입니다.</p>" +
      '<div class="modal-cta"><button class="btn btn-primary" type="button" data-open="receipt-talk">NO.001 영수증톡톡 보기</button></div>' +
      "</section>";

    out += "</div>";
    return out;
  }

  function openDetail(id) {
    var p = productById(id);
    if (!p) return;
    if (p.status === "live") {
      detailContent.innerHTML =
        headHTML(p, p.price + " · 패키지 3종") + liveBodyHTML(p);
      (function () {
        var v = document.getElementById("detailVideo");
        var ttl = document.getElementById("vidTitle");
        if (!v || !ttl) return;
        var setDur = function () {
          if (isFinite(v.duration) && v.duration > 0) {
            ttl.innerHTML = '<span>00</span> 실사용 시연 영상 (' + Math.round(v.duration) + '초)';
          }
        };
        v.addEventListener("loadedmetadata", setDur);
        setDur();
      })();
    } else {
      detailContent.innerHTML = headHTML(p, "준비 중 · 가격은 오픈 시 공개") + soonBodyHTML(p);
    }
    openModal(detailModal);
  }

  function kmongNoticeHTML(p) {
    var links = (p && p.links) || {};
    var out = "";

    if (p) {
      var shortTitle = String(p.title).split(" — ")[0];
      var kmongMeta = p.kmongNo
        ? " (서비스 번호 #" + p.kmongNo + (p.kmongStatus ? " · " + p.kmongStatus : "") + ")"
        : "";
      out +=
        '<p class="modal-p"><strong>' +
        esc("NO." + p.no + " " + shortTitle) +
        "</strong><br />아직 크몽 심사 중입니다" + esc(kmongMeta) +
        ". 승인이 끝나면 이 버튼이 크몽 안전결제(에스크로) 페이지로 바로 연결됩니다.</p>";
      out +=
        '<p class="modal-p">그동안 <strong>라이브 시연</strong>과 <strong>PDF 설명서</strong>로 실제 동작과 설치 방식을 먼저 확인하실 수 있습니다.</p>';
      out += '<div class="modal-actions">';
      out +=
        '<button class="btn btn-primary" type="button" data-open="' + esc(p.id) + '">' +
        esc("NO." + p.no + " 상세 보기") +
        "</button>";
      if (links.demo) {
        out += '<a class="btn" href="' + esc(links.demo) + '" target="_blank" rel="noopener">라이브 시연 열기</a>';
      }
      out += "</div>";
      return out;
    }

    out +=
      '<p class="modal-p">크몽에서 <strong>판매 중</strong>인 상품은 쇼룸 카드의 <strong>크몽에서 안전결제</strong> 버튼으로 바로 결제할 수 있고, 새로 만드는 웹앱은 크몽 메시지로 의뢰하실 수 있습니다.</p>';
    out += '<div class="modal-actions">';
    out +=
      '<a class="btn btn-primary" href="https://kmong.com/@%EB%8B%A4%EB%AA%A8%EC%95%84%EC%9E%A1" target="_blank" rel="noopener">크몽 다모아잡 열기</a>';
    out += "</div>";
    return out;
  }

  function openKmong(id) {
    var p = id ? productById(id) : null;
    if (p && p.links && p.links.kmong) {
      window.open(p.links.kmong, "_blank", "noopener");
      return;
    }
    if (kmongTitle) {
      kmongTitle.textContent = p ? "크몽 심사 중인 상품입니다" : "크몽에서 의뢰·결제하기";
    }
    if (kmongBody) {
      kmongBody.innerHTML = kmongNoticeHTML(p);
    }
    openModal(kmongModal);
  }

  /* ---------- 화면(탭) 전환 — 홈 / 크몽 / 스토어 / 유튜브 / 쿠파SNS (+ 옛 #demo 링크 호환) ---------- */
  var VIEWS = ["home", "kmong", "store", "youtube", "sns", "demo"];
  var panels = {};
  VIEWS.forEach(function (v) { panels[v] = document.getElementById("view-" + v); });

  function viewFromHash() {
    var h = String(location.hash || "").replace(/^#/, "").split(/[?&]/)[0];
    return VIEWS.indexOf(h) !== -1 ? h : "home";
  }

  function showView(name, keepHash) {
    if (VIEWS.indexOf(name) === -1) name = "home";
    VIEWS.forEach(function (v) {
      if (panels[v]) panels[v].hidden = v !== name;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".sh-tab"), function (t) {
      if (t.getAttribute("data-go") === name) t.setAttribute("aria-current", "page");
      else t.removeAttribute("aria-current");
    });
    document.body.setAttribute("data-view", name);
    if (name !== "home") window.scrollTo(0, 0);
    if (!keepHash) {
      try { history.replaceState(null, "", "#" + name); } catch (e) { /* 사생활 보호 모드 */ }
    }
  }

  /* ---------- 스토어 진열 ---------- */
  var STORE = window.DAMOAJOB_STORE || [];
  var STORE_URL = "https://smartstore.naver.com/damoastudio";

  function storeCardHTML(s) {
    var chips = (s.items || []).map(function (t) {
      return '<span class="sh-chip">' + esc(t) + "</span>";
    }).join("");
    var status = s.status
      ? '<span class="sh-chip ' + (/심사|대기|준비/.test(s.status) ? "sh-chip-wait" : "sh-chip-live") + '">' + esc(s.status) + "</span>"
      : "";
    var buy = s.url
      ? '<a class="btn btn-primary" href="' + esc(s.url) + '" target="_blank" rel="noopener">스마트스토어에서 구매 ↗</a>'
      : '<a class="btn btn-primary" href="' + esc(STORE_URL) + '" target="_blank" rel="noopener">다모아 스토어에서 보기 ↗</a>';
    var demo = s.demo
      ? '<a class="btn btn-open" href="' + esc(s.demo) + '" target="_blank" rel="noopener">앱 바로 열기 ↗</a>'
      : "";
    var samples = (s.samples || []).map(function (sp) {
      return (
        '<a class="btn' + (sp.open ? " btn-open" : "") + '" href="' + esc(sp.url) +
        '" target="_blank" rel="noopener">' + esc(sp.label) + ' <span aria-hidden="true">↗</span></a>'
      );
    }).join("");
    var free = s.free
      ? '<a class="btn" href="' + esc(s.free.url) + '" target="_blank" rel="noopener">' + esc(s.free.label) + ' ↗</a>'
      : "";
    return (
      '<article class="sh-card">' +
      '<div class="sh-card-top"><span class="sh-card-no">' + esc(s.kind || "디지털 파일") + "</span>" +
      '<span class="sh-card-price">' + esc(s.price) + "</span></div>" +
      '<h3 class="sh-card-title">' + esc(s.title) + "</h3>" +
      '<p class="sh-card-desc">' + esc(s.desc) + "</p>" +
      (status || chips ? '<div class="sh-chips">' + status + chips + "</div>" : "") +
      (s.no ? '<div class="stp" data-store-code="' + esc(s.no) + '" hidden aria-live="polite"></div>' : "") +
      '<div class="sh-card-foot">' + buy + demo + samples + free + "</div>" +
      "</article>"
    );
  }

  function renderStore() {
    var el = document.getElementById("storeGrid");
    if (el) el.innerHTML = STORE.map(storeCardHTML).join("");
  }

  /* ---------- 데모 목록 (라이브 링크가 있는 상품만) ---------- */
  var DEMO_ORDER = ["receipt-talk", "font-studio", "sign-studio", "voice-plan"];

  function demoCardHTML(p) {
    var name = String(p.title).split(" — ")[0];
    return (
      '<a class="sh-demo" href="' + esc(p.links.demo) + '" target="_blank" rel="noopener">' +
      '<span class="sh-demo-ico" aria-hidden="true">' + esc(p.demoIcon || "▶") + "</span>" +
      '<span class="sh-demo-body">' +
      '<span class="sh-demo-no">NO.' + esc(p.no) + "</span>" +
      '<span class="sh-demo-name">' + esc(name) + "</span>" +
      (p.demoNote ? '<span class="sh-demo-desc">' + esc(p.demoNote) + "</span>" : "") +
      "</span>" +
      '<span class="sh-demo-go">바로 열기 ↗</span>' +
      "</a>"
    );
  }

  function renderDemos() {
    var el = document.getElementById("demoGrid");
    if (!el) return;
    var list = DEMO_ORDER.map(productById).filter(function (p) {
      return p && p.status === "live" && p.links && p.links.demo;
    });
    el.innerHTML = list.map(demoCardHTML).join("");
  }

  /* ---------- 전역 클릭 ---------- */
  document.addEventListener("click", function (e) {
    var goBtn = e.target.closest("[data-go]");
    if (goBtn) {
      e.preventDefault();
      showView(goBtn.getAttribute("data-go"));
      return;
    }

    var kmongBtn = e.target.closest("[data-kmong]");
    if (kmongBtn) {
      e.preventDefault();
      openKmong(kmongBtn.getAttribute("data-kmong"));
      return;
    }

    var openBtn = e.target.closest("[data-open]");
    if (openBtn) {
      e.preventDefault();
      var id = openBtn.getAttribute("data-open");
      closeAll();
      window.setTimeout(function () { openDetail(id); }, 0);
      return;
    }

    var closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      e.preventDefault();
      var modal = closeBtn.closest(".modal");
      if (modal) closeModal(modal);
      return;
    }

    var card = e.target.closest(".card.is-soon");
    if (card && !e.target.closest("a, button")) {
      openDetail(card.getAttribute("data-id"));
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modalStack.length) {
      closeModal(modalStack[modalStack.length - 1]);
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target.classList &&
        e.target.classList.contains("card") && e.target.classList.contains("is-soon")) {
      e.preventDefault();
      openDetail(e.target.getAttribute("data-id"));
    }
  });

  window.addEventListener("hashchange", function () {
    showView(viewFromHash(), true);
  });

  render();
  renderStore();
  renderDemos();
  showView(viewFromHash(), true);
})();
