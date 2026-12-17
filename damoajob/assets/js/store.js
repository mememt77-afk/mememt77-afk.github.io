/* 다모아잡 쇼룸 — 다모아 스튜디오 현황
   수치 원본: assets/data/store_stats.json
   - 방문·누적 방문: 스마트스토어 공개 페이지 상단 카운터(오늘/전체)
   - 유입·클릭·결제/주문·판매금액: 스마트스토어센터 데이터분석(요약·방문 리포트)
   증감은 history[] 의 마지막 행(현재)과 그 앞 행(전일 기준)을 비교해 자동 계산한다.
   행에 delta{} 가 있으면 그 값을 우선 쓴다.
   파일을 못 읽는 환경(오프라인·file://)에서는 아래 FALLBACK 값을 쓴다. */
(function () {
  "use strict";

  var DATA_URL = "assets/data/store_stats.json";

  /* JSON을 못 읽었을 때만 쓰는 사본 — 2026-12-17 09:14 기준 */
  var FALLBACK = {
    updatedAtKst: "2026-12-17 09:14",
    sourceLabel: "스마트스토어센터 데이터분석 · 공개 스토어 카운터",
    store: {
      name: "다모아 스튜디오",
      handle: "damoastudio",
      url: "https://smartstore.naver.com/damoastudio",
      sellerUrl: "https://sell.smartstore.naver.com/",
      products: 2,
      status: "입점·KYC 심사완료(정산 가능)"
    },
    sellerCenter: {
      date: "2026-12-16",
      visits: 0,
      orders: 0,
      revenue: 0,
      range30Visits: 0,
      note: "경로 유입 기준 · 30일 조회도 방문 0·결제 0"
    },
    history: [
      { date: "2026-12-16", visitors: null, cumulativeVisitors: 1, inflow: 0, clicks: null, orders: 0, revenue: 0 },
      { date: "2026-12-17", visitors: 2, cumulativeVisitors: 3, inflow: 0, clicks: null, orders: 0, revenue: 0, capturedAtKst: "2026-12-17 09:14" }
    ]
  };

  /* 화면 순서 — 오늘 방문 / 누적 방문 / 유입·클릭 / 결제·주문 (유튜브 카드와 같은 4칸) */
  var TILES = [
    { key: "visitors", label: "오늘 방문", unit: "명", note: "공개 스토어 카운터" },
    { key: "cumulativeVisitors", label: "누적 방문", unit: "명", note: "개점 이후 누적" },
    { key: "inflow", label: "유입 · 클릭", unit: "건", note: "경로 유입 기준" },    { key: "orders", label: "결제 · 주문", unit: "건", note: "" }
  ];

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function num(n) {
    if (n === null || n === undefined || n === "" || isNaN(n)) return "—";
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function deltaHTML(d) {
    if (d === null || d === undefined || d === "" || isNaN(d)) {
      return '<span class="st-delta is-na" title="전일 비교 기준 없음">—</span>';
    }
    var n = Math.round(d);
    if (n > 0) {
      return '<span class="st-delta is-up" title="전일 대비 ' + esc(num(n)) + ' 증가">▲ +' + esc(num(n)) + "</span>";
    }
    if (n < 0) {
      return '<span class="st-delta is-down" title="전일 대비 ' + esc(num(Math.abs(n))) + ' 감소">▼ -' + esc(num(Math.abs(n))) + "</span>";
    }
    return '<span class="st-delta is-flat" title="전일 대비 변동 없음">— 0</span>';
  }

  /* 현재 행 값 − 전일 행 값 (행에 delta 가 있으면 그 값 우선) */
  function deltaOf(cur, prev, key) {
    if (cur && cur.delta && typeof cur.delta[key] === "number") return cur.delta[key];
    if (!cur || !prev) return null;
    var a = cur[key], b = prev[key];
    if (typeof a !== "number" || typeof b !== "number") return null;
    return a - b;
  }

  function tileHTML(t, cur, prev) {
    var raw = cur ? cur[t.key] : null;
    var note = t.note;
    if (t.key === "orders") {
      note = "매출 " + num(cur ? cur.revenue : null) + "원";
    } else if (t.key === "inflow") {
      note = typeof (cur && cur.clicks) === "number"
        ? "경로 유입 · 클릭 " + num(cur.clicks) + "건"
        : "경로 유입 기준 · 클릭 미집계";
    }
    return (
      '<span class="st-tile">' +
      '<span class="st-k">' + esc(t.label) + "</span>" +
      '<span class="st-v">' + esc(num(raw)) +
      (typeof raw === "number" ? '<span class="st-u">' + esc(t.unit) + "</span>" : "") +
      "</span>" +
      deltaHTML(deltaOf(cur, prev, t.key)) +
      (note ? '<span class="st-tile-note">' + esc(note) + "</span>" : "") +
      "</span>"
    );
  }

  function render(d) {
    var box = document.getElementById("storeStats");
    if (!box) return;

    var hist = (d.history || []).slice().sort(function (a, b) {
      return String(a.date) < String(b.date) ? -1 : 1;
    });
    var cur = hist.length ? hist[hist.length - 1] : null;
    var prev = hist.length > 1 ? hist[hist.length - 2] : null;
    var store = d.store || {};

    var badge = store.products ? "상품 " + num(store.products) : "SMARTSTORE";
    var stampAt = (cur && cur.capturedAtKst) || d.updatedAtKst || "";
    var stamp = "기준 " + stampAt + " · " + (d.sourceLabel || "스마트스토어센터");
    if (prev && prev.date) stamp += " · 증감 " + String(prev.date).slice(5).replace("-", "/") + " 대비";

    var sc = d.sellerCenter || {};
    var foot = sc.date
      ? "판매자센터 방문 리포트 " + sc.date.slice(5).replace("-", "/") + " — 방문 " + num(sc.visits) +
        "건 · 결제 " + num(sc.orders) + "건 · 판매 " + num(sc.revenue) + "원" + (sc.note ? " (" + sc.note + ")" : "")
      : "공개 카운터 값은 스마트스토어 페이지 표시값 그대로입니다.";

    box.innerHTML =
      '<div class="st-head">' +
        '<div class="st-head-txt">' +
          '<span class="st-title">' + esc(store.name || "다모아 스튜디오") + " 현황</span>" +
          '<span class="st-sub" id="stStamp">' + esc(stamp) + "</span>" +
        "</div>" +
        '<span class="st-badge">' + esc(badge) + "</span>" +
      "</div>" +
      '<div class="st-grid" id="stTiles">' + TILES.map(function (t) { return tileHTML(t, cur, prev); }).join("") + "</div>" +
      '<p class="st-foot">' + esc(foot) + "</p>" +
      '<div class="st-links">' +
        '<a class="st-link" href="' + esc(store.url || "https://smartstore.naver.com/damoastudio") + '" target="_blank" rel="noopener">스토어 열기 <span aria-hidden="true">↗</span></a>' +
        '<a class="st-link st-link-quiet" href="' + esc(store.sellerUrl || "https://sell.smartstore.naver.com/") + '" target="_blank" rel="noopener">판매자센터 <span aria-hidden="true">↗</span></a>' +
      "</div>";

    box.setAttribute("data-ready", "1");
  }

  function load() {
    if (typeof fetch !== "function") {
      render(FALLBACK);
      return;
    }
    fetch(DATA_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.history || !d.history.length) throw new Error("empty");
        render(d);
      })
      .catch(function () {
        render(FALLBACK);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
