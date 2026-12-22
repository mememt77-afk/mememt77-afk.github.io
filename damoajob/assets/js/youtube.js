/* 다모아잡 쇼룸 — 유튜브 채널 현황
   수치 원본: assets/data/youtube_stats.json (유튜브 공식 Data API 집계,
   work/myhub_sync.py 가 수익허브와 같은 값을 이 파일로도 내려준다).
   delta 는 전일(KST) 스냅샷 대비 증감.
   파일을 못 읽는 환경(오프라인·file://)에서는 아래 FALLBACK 값을 쓴다. */
(function () {
  "use strict";

  var DATA_URL = "assets/data/youtube_stats.json";

  /* JSON을 못 읽을 때만 쓰는 사본 — 2026-12-22 16:17 기준 */
  var FALLBACK = {
    updatedAtKst: "2026-12-22 16:17",
    baselineDate: "2026-12-21",
    channels: [
    {"name": "고철 할아버지", "handle": "@gocheol_grandpa", "badge": "1일 1편", "desc": "매일 05:00 · 한국사 정사 팩트 쇼츠", "url": "https://www.youtube.com/channel/UCLczf15gFx8ciM8iS2BdsjA", "subscribers": 62, "views": 18799, "comments": 20, "videos": 33, "delta": {"subscribers": 0, "views": 489, "comments": 0, "videos": 1}},
    {"name": "메디컬 아카이브", "handle": "@medicalarchives_kr", "badge": "주말 롱폼", "desc": "매일 05:20 · 의학·건강 쇼츠 (주말 5분 롱폼)", "url": "https://www.youtube.com/channel/UC1r339NrYUE6bkoYbiu3A-Q", "subscribers": 21, "views": 16279, "comments": 8, "videos": 35, "delta": {"subscribers": -1, "views": 2637, "comments": 0, "videos": 1}},
    {"name": "오늘의 이슈 1분", "handle": "@dailyissue_1min", "badge": "1일 1편", "desc": "매일 05:40 · 시사 핫이슈 1분 정리", "url": "https://www.youtube.com/channel/UC5sX4jeo09lFO_c4K9gEFRw", "subscribers": 63, "views": 27958, "comments": 44, "videos": 23, "delta": {"subscribers": 7, "views": 6360, "comments": 4, "videos": 1}},
    {"name": "크림월드", "handle": "@크림월드1", "badge": "1일 1편", "desc": "매일 08:00 · 건강·생활 쇼츠", "url": "https://www.youtube.com/channel/UCpCSdsBVsYgCDeK2xvdfOPA", "subscribers": 74, "views": 26514, "comments": 3, "videos": 41, "delta": {"subscribers": 1, "views": 319, "comments": 0, "videos": 1}},
    ]
  };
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
      return '<span class="yt-delta is-na" title="전일 비교 기준 없음">—</span>';
    }
    var n = Math.round(d);
    if (n > 0) {
      return '<span class="yt-delta is-up" title="전일 대비 ' + esc(num(n)) + ' 증가">▲ +' + esc(num(n)) + "</span>";
    }
    if (n < 0) {
      return '<span class="yt-delta is-down" title="전일 대비 ' + esc(num(Math.abs(n))) + ' 감소">▼ -' + esc(num(Math.abs(n))) + "</span>";
    }
    return '<span class="yt-delta is-flat" title="전일 대비 변동 없음">— 0</span>';
  }

  function statHTML(label, value, delta) {
    return (
      '<span class="yt-stat">' +
      '<span class="yt-stat-k">' + esc(label) + "</span>" +
      '<span class="yt-stat-v">' + esc(value) + "</span>" +
      deltaHTML(delta) +
      "</span>"
    );
  }

  function cardHTML(c) {
    var sub = typeof c.subscribers === "number" ? num(c.subscribers) : "비공개";
    var com = typeof c.comments === "number" ? num(c.comments) : "—";
    var d = c.delta || {};
    return (
      '<a class="yt-card" href="' + esc(c.url) + '" target="_blank" rel="noopener">' +
      '<span class="yt-card-top">' +
      '<span class="yt-card-name">' + esc(c.name) + "</span>" +
      (c.badge ? '<span class="yt-badge">' + esc(c.badge) + "</span>" : "") +
      '<span class="yt-play" aria-hidden="true">▶</span>' +
      "</span>" +
      (c.handle ? '<span class="yt-handle">' + esc(c.handle) + "</span>" : "") +
      (c.desc ? '<span class="yt-card-desc">' + esc(c.desc) + "</span>" : "") +
      '<span class="yt-card-stats">' +
      statHTML("구독자", sub, d.subscribers) +
      statHTML("누적 조회수", num(c.views), d.views) +
      statHTML("댓글", com, d.comments) +
      statHTML("영상 수", num(c.videos), d.videos) +
      "</span>" +
      '<span class="yt-card-go">채널 열기 <span class="yt-go-arrow" aria-hidden="true">→</span></span>' +
      "</a>"
    );
  }

  function render(d) {
    var listEl = document.getElementById("ytChannels");
    var stampEl = document.getElementById("ytStamp");

    if (listEl) {
      listEl.innerHTML = d.channels.map(cardHTML).join("");
      listEl.setAttribute("data-ready", "1");
    }
    if (stampEl && d.updatedAtKst) {
      var base = d.baselineDate ? " · 증감 " + d.baselineDate.slice(5).replace("-", "/") + " 대비" : "";
      stampEl.textContent = "기준 " + d.updatedAtKst + " · 유튜브 공식 집계" + base;
    }
  }

  function load() {
    if (typeof fetch !== "function") {
      render(FALLBACK);
      return;
    }
    var url = DATA_URL + "?v=" + Date.now();
    fetch(url, { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.channels || !d.channels.length) throw new Error("empty");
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
