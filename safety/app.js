/* 세이프티 리포트 — 앱 로직 */
(function () {
  "use strict";

  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  var storeKey = "safety-report-v1";

  var state = {
    site: "",
    date: todayISO(),
    people: 12,
    trade: "height",
    sits: [],
    len: "mid",
    tab: "1"
  };

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    var p = iso.split("-");
    if (p.length !== 3) return iso;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return iso + " (" + WEEK[d.getDay()] + ")";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function tradeOf(key) {
    for (var i = 0; i < TRADES.length; i++) if (TRADES[i].key === key) return TRADES[i];
    return TRADES[0];
  }
  function sitOf(key) {
    for (var i = 0; i < SITUATIONS.length; i++) if (SITUATIONS[i].key === key) return SITUATIONS[i];
    return null;
  }
  function activeSits() {
    return state.sits.map(sitOf).filter(Boolean);
  }

  /* ── 입력 UI ── */
  function buildChips() {
    var tg = document.getElementById("tradeGrid");
    tg.innerHTML = TRADES.map(function (t) {
      return '<button type="button" class="chip" role="radio" aria-pressed="false" data-trade="' + t.key + '">' + esc(t.name) + "</button>";
    }).join("");

    var sg = document.getElementById("sitGrid");
    sg.innerHTML = SITUATIONS.map(function (s) {
      return '<button type="button" class="chip sit" aria-pressed="false" data-sit="' + s.key + '">' + esc(s.name) + '<span class="tick" hidden>✓</span></button>';
    }).join("");
  }

  function syncInputs() {
    document.getElementById("site").value = state.site;
    document.getElementById("workdate").value = state.date;
    document.getElementById("people").value = state.people;

    Array.prototype.forEach.call(document.querySelectorAll("[data-trade]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-trade") === state.trade));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-sit]"), function (b) {
      var on = state.sits.indexOf(b.getAttribute("data-sit")) > -1;
      b.setAttribute("aria-pressed", String(on));
      var tick = b.querySelector(".tick");
      if (tick) tick.hidden = !on;
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-len]"), function (b) {
      b.classList.toggle("is-on", b.getAttribute("data-len") === state.len);
    });
  }

  function saveState() {
    try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {}
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(storeKey);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && typeof o === "object") {
        if (typeof o.site === "string") state.site = o.site;
        if (typeof o.date === "string" && o.date) state.date = o.date;
        if (o.people) state.people = o.people;
        if (tradeOf(o.trade).key === o.trade) state.trade = o.trade;
        if (Array.isArray(o.sits)) state.sits = o.sits.filter(function (k) { return !!sitOf(k); });
        if (["short", "mid", "long"].indexOf(o.len) > -1) state.len = o.len;
      }
    } catch (e) {}
  }

  /* ── 리포트 모델 ── */
  function buildReport() {
    var trade = tradeOf(state.trade);
    var sits = activeSits();
    var len = state.len;
    var isShort = len === "short";

    var lawLine = trade.laws.map(function (l) { return l.no + "(" + l.t + ")"; }).join("·");
    var sitLawLine = [];
    var seen = {};
    trade.laws.forEach(function (l) { seen[l.no.replace(/[^0-9의]/g, "")] = 1; });
    sits.forEach(function (s) {
      s.rules.forEach(function (r) {
        var k = r.no.replace(/[^0-9의]/g, "");
        if (seen[k]) return;
        seen[k] = 1;
        sitLawLine.push(r.no + "(" + r.t + ")");
      });
    });

    var blocks = [];
    blocks.push({
      type: "ol", h: "작업 전 안전점검",
      items: trade.pre.slice(0, isShort ? 3 : trade.pre.length)
    });
    blocks.push({
      type: "ol", h: "작업 중 안전수칙",
      items: trade.during.slice(0, isShort ? 4 : trade.during.length)
    });
    if (!isShort) {
      blocks.push({ type: "ol", h: "작업 후 확인", items: trade.after });
    }

    var FAM = [["방한", "넥워머"], ["쿨링", "아이스"], ["절연"], ["안전모"], ["안전대"],
               ["안전화", "작업화"], ["보안경", "보안면"], ["방진", "방독", "송기", "공기호흡기", "마스크"],
               ["조끼"], ["장갑"], ["보호대"]];
    function famOf(t) {
      for (var i = 0; i < FAM.length; i++) {
        for (var j = 0; j < FAM[i].length; j++) if (t.indexOf(FAM[i][j]) > -1) return FAM[i][0];
      }
      return t;
    }
    var ppe = trade.ppe.slice();
    var fams = ppe.map(famOf);
    sits.forEach(function (s) {
      s.ppe.forEach(function (p) {
        var f = famOf(p);
        if (fams.indexOf(f) > -1) return;
        fams.push(f); ppe.push(p);
      });
    });
    blocks.push({ type: "ppe", h: "필수 보호구 및 착용 확인", ppe: ppe });

    blocks.push({ type: "slogan", h: "오늘의 안전 구호", slogan: trade.slogan });

    if (sits.length) {
      var lines = [];
      sits.forEach(function (s) {
        if (isShort) {
          if (!lines.length) { lines.push("[" + s.name + "] " + s.pre[0]); }
          return;
        }
        lines.push("[" + s.name + "] " + s.pre[0]);
        lines.push("[" + s.name + "] " + s.during[0]);
        if (sits.length === 1) {
          lines.push("[" + s.name + "] " + s.pre[1]);
          lines.push("[" + s.name + "] " + s.during[1]);
        }
      });
      blocks.push({
        type: "ol", h: "현장 상황 반영 — " + sits.map(function (s) { return s.name; }).join(" · "),
        items: lines
      });
    }

    if (!isShort) {
      blocks.push({ type: "emerg", h: "비상조치 요령", items: trade.emergency });
    }

    if (len === "long") {
      blocks.push({ type: "risks", h: "동종 재해 사례와 예방 포인트", risks: trade.risks });
      blocks.push({ type: "ol", h: "TBM 교육 확인 질문", items: trade.check });
    }

    var people = Number(state.people) || 0;
    var maxRows = len === "long" ? 7 : 8;
    var rows = Math.max(5, Math.min(maxRows, people || 6));

    return {
      h1: isShort ? "TBM 안전교육 기록" : "일일 안전보건교육 및 TBM 점검 일지",
      site: state.site || "현장명 미입력",
      dateText: fmtDate(state.date),
      tradeName: trade.name,
      people: Number(state.people) || 0,
      laws: "산업안전보건기준에 관한 규칙 " + lawLine + (sitLawLine.length ? " / " + sitLawLine.join("·") : ""),
      sitNames: sits.map(function (s) { return s.name; }).join(" · "),
      blocks: blocks,
      table: !isShort,
      rows: rows,
      signRows: rows,
      tail: (people > rows ? "인원 " + people + "명 중 " + rows + "명 표기 — 추가 인원은 서명란을 이어서 받으세요. " : "") +
            "본 일지는 「산업안전보건기준에 관한 규칙」을 참고해 작성되었습니다. 현장 조건에 맞게 보완해 사용하세요."
    };
  }

  /* ── HTML 렌더 ── */
  function renderHTML(r) {
    var h = "";
    h += "<h1>" + esc(r.h1) + "</h1>";
    h += '<p class="meta">' +
         "<span><b>현장</b> " + esc(r.site) + "</span>" +
         "<span><b>일자</b> " + esc(r.dateText) + "</span>" +
         "<span><b>공종</b> " + esc(r.tradeName) + "</span>" +
         "<span><b>인원</b> " + esc(r.people) + "명</span></p>";

    h += '<div class="rulebox"><span class="rb-t">적용 법령</span>' + esc(r.laws) +
         (r.sitNames ? '<br><span class="rb-t" style="display:inline">적용 상황</span> ' + esc(r.sitNames) : "") +
         "</div>";

    r.blocks.forEach(function (b) {
      if (b.type === "ol") {
        h += "<h3>" + esc(b.h) + "</h3><ol>" + b.items.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>";
      } else if (b.type === "ppe") {
        h += "<h3>" + esc(b.h) + '</h3><div class="pbox"><span class="lbl">보호구</span> ' +
             esc(b.ppe.join(" · ")) + "</div>";
      } else if (b.type === "slogan") {
        h += "<h3>" + esc(b.h) + '</h3><div class="slogan">“<span>' + esc(b.slogan) + "</span>”</div>";
      } else if (b.type === "emerg") {
        h += "<h3>" + esc(b.h) + '</h3><ol class="emerg">' + b.items.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>";
      } else if (b.type === "risks") {
        h += "<h3>" + esc(b.h) + "</h3>" + b.risks.map(function (x) {
          return '<div class="risk"><b>' + esc(x.t) + "</b>" + esc(x.d) + "</div>";
        }).join("");
      }
    });

    if (r.table) {
      var cells = "";
      for (var i = 0; i < r.rows; i++) {
        cells += "<tr><td></td><td></td><td></td><td></td></tr>";
      }
      h += '<h3>참석자 서명란</h3><table class="sign"><thead><tr>' +
           "<th>성명</th><th>공종 / 직책</th><th>보호구 착용</th><th>서명</th>" +
           "</tr></thead><tbody>" + cells + "</tbody></table>";
      h += '<div class="tail">작성자(안전관리 담당) __________________ (서명) &nbsp;·&nbsp; ' + esc(r.tail) + "</div>";
    }
    return h;
  }

  /* ── 텍스트 렌더(카톡 복사) ── */
  function renderText(r) {
    var L = [];
    L.push("[" + r.h1 + "]");
    L.push("현장: " + r.site);
    L.push("일자: " + r.dateText);
    L.push("공종: " + r.tradeName + " / 인원: " + r.people + "명");
    L.push("적용 법령: " + r.laws);
    if (r.sitNames) L.push("현장 상황: " + r.sitNames);
    L.push("");

    r.blocks.forEach(function (b) {
      if (b.type === "ol") {
        L.push("■ " + b.h);
        b.items.forEach(function (t, i) { L.push((i + 1) + ". " + t); });
        L.push("");
      } else if (b.type === "ppe") {
        L.push("■ " + b.h);
        L.push(b.ppe.join(", "));
        L.push("");
      } else if (b.type === "slogan") {
        L.push("■ " + b.h);
        L.push('"' + b.slogan + '"');
        L.push("");
      } else if (b.type === "emerg") {
        L.push("■ " + b.h);
        b.items.forEach(function (t, i) { L.push((i + 1) + ". " + t); });
        L.push("");
      } else if (b.type === "risks") {
        L.push("■ " + b.h);
        b.risks.forEach(function (x, i) {
          L.push((i + 1) + ". " + x.t);
          L.push("   - " + x.d);
        });
        L.push("");
      }
    });

    if (r.table) L.push("※ 참석자 서명은 인쇄본에 받습니다.");
    return L.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* ── 쿠팡 추천(가격 없이) ── */
  function renderPromo() {
    var trade = tradeOf(state.trade);
    var ids = [];
    trade.products.forEach(function (g) { g.forEach(function (id) { ids.push(id); }); });

    var wrap = document.getElementById("promoList");
    wrap.innerHTML = ids.map(function (id) {
      var p = PRODUCTS[id];
      if (!p) return "";
      return '<a class="item" href="' + esc(p.link) + '" target="_blank" rel="noopener noreferrer sponsored">' +
        '<img src="' + esc(p.img) + '" alt="" loading="lazy">' +
        '<span class="nm">' + esc(p.name) + "<small>" + esc(p.tag) + "</small></span>" +
        '<span class="more">규격·후기 보기 →</span></a>';
    }).join("");

    document.getElementById("promoTrade").textContent = trade.name;
    document.getElementById("promo").hidden = ids.length === 0;
  }

  /* ── 화면 반영 ── */
  function render() {
    var r = buildReport();
    var el = document.getElementById("report");
    el.innerHTML = renderHTML(r);
    el.classList.toggle("compact", state.len === "long" && state.sits.length >= 4);
    renderPromo();
    renderTextCache = renderText(r);
  }
  var renderTextCache = "";

  function setTab(tab) {
    state.tab = tab;
    var t1 = document.getElementById("tab1");
    var t2 = document.getElementById("tab2");
    var p1 = document.getElementById("panel-form");
    var p2 = document.getElementById("panel-result");
    var isResult = tab === "2";

    t1.classList.toggle("is-on", !isResult);
    t2.classList.toggle("is-on", isResult);
    t1.setAttribute("aria-selected", String(!isResult));
    t2.setAttribute("aria-selected", String(isResult));
    p1.hidden = isResult;
    p2.hidden = !isResult;

    document.body.classList.toggle("is-result", isResult);
    document.getElementById("bottombar").style.display = isResult || window.innerWidth >= 960 ? "" : "none";

    if (isResult) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("on"); }, 1900);
  }

  function copyText() {
    var text = renderTextCache || "";
    function done() { toast("복사 완료 — 카톡에 붙여넣기 하세요"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();

    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("복사가 막혔습니다. 길게 눌러 복사하세요"); }
      document.body.removeChild(ta);
    }
  }

  function printReport() {
    if (state.tab !== "2" && window.innerWidth < 960) setTab("2");
    setTimeout(function () { window.print(); }, 120);
  }

  /* ── 이벤트 ── */
  function bind() {
    document.getElementById("site").addEventListener("input", function (e) {
      state.site = e.target.value;
      saveState(); render();
    });
    document.getElementById("workdate").addEventListener("change", function (e) {
      state.date = e.target.value || todayISO();
      saveState(); render();
    });
    document.getElementById("people").addEventListener("input", function (e) {
      var v = parseInt(e.target.value, 10);
      state.people = isNaN(v) ? 0 : Math.max(0, Math.min(99, v));
      saveState(); render();
    });

    document.getElementById("tradeGrid").addEventListener("click", function (e) {
      var b = e.target.closest("[data-trade]");
      if (!b) return;
      state.trade = b.getAttribute("data-trade");
      saveState(); syncInputs(); render();
    });

    document.getElementById("sitGrid").addEventListener("click", function (e) {
      var b = e.target.closest("[data-sit]");
      if (!b) return;
      var k = b.getAttribute("data-sit");
      var i = state.sits.indexOf(k);
      if (i > -1) state.sits.splice(i, 1); else state.sits.push(k);
      saveState(); syncInputs(); render();
    });

    document.getElementById("lenGrid").addEventListener("click", function (e) {
      var b = e.target.closest("[data-len]");
      if (!b) return;
      state.len = b.getAttribute("data-len");
      saveState(); syncInputs(); render();
    });

    document.getElementById("tab1").addEventListener("click", function () { setTab("1"); });
    document.getElementById("tab2").addEventListener("click", function () { setTab("2"); });

    document.getElementById("btn-gen").addEventListener("click", function () {
      render();
      if (window.innerWidth < 960) setTab("2");
      else {
        document.getElementById("panel-result").scrollIntoView({ behavior: "smooth", block: "start" });
        toast("리포트를 생성했습니다");
      }
    });
    document.getElementById("btn-back").addEventListener("click", function () { setTab("1"); });

    ["btn-copy", "btn-copy-top"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", copyText);
    });
    ["btn-print", "btn-print-top"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", printReport);
    });

    window.addEventListener("resize", function () {
      var bar = document.getElementById("bottombar");
      if (window.innerWidth >= 960) bar.style.display = "";
      else bar.style.display = state.tab === "2" ? "" : "none";
    });
  }

  function init() {
    buildChips();
    loadState();
    syncInputs();
    bind();
    render();
    setTab("1");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
