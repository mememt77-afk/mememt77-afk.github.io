/* 다모아잡 쇼룸 — 유튜브 채널 현황
   수치 원본: assets/data/youtube_stats.json (유튜브 공식 Data API 집계,
   work/myhub_sync.py 가 수익허브와 같은 값을 이 파일로도 내려준다).
   파일을 못 읽는 환경(오프라인·file://)에서는 아래 FALLBACK 값을 쓴다. */
(function () {
  "use strict";

  var DATA_URL = "assets/data/youtube_stats.json";

  /* JSON을 못 읽었을 때만 쓰는 사본 — 2026-12-15 13:30 기준 */
  var FALLBACK = {
    updatedAtKst: "2026-12-15 13:30",
    totals: { subscribers: 184, views: 66591, videos: 103, channels: 4 },
    channels: [
      { name: "고철 할아버지", handle: "@gocheol_grandpa", badge: "1일 1편", desc: "매일 05:00 · 한국사 정사 팩트 쇼츠", url: "https://www.youtube.com/channel/UCLczf15gFx8ciM8iS2BdsjA", subscribers: 56, views: 15871, videos: 26 },
      { name: "메디컬 아카이브", handle: "@medicalarchives_kr", badge: "주말 롱폼", desc: "매일 05:20 · 의학·건강 쇼츠 (주말 5분 롱폼)", url: "https://www.youtube.com/channel/UC1r339NrYUE6bkoYbiu3A-Q", subscribers: 18, views: 10279, videos: 27 },
      { name: "오늘의 이슈 1분", handle: "@dailyissue_1min", badge: "1일 1편", desc: "매일 05:40 · 시사 핫이슈 1분 정리", url: "https://www.youtube.com/channel/UC5sX4jeo09lFO_c4K9gEFRw", subscribers: 43, views: 17123, videos: 16 },
      { name: "크림월드", handle: "@크림월드1", badge: "1일 1편", desc: "매일 08:00 · 건강·생활 쇼츠", url: "https://www.youtube.com/channel/UCpCSdsBVsYgCDeK2xvdfOPA", subscribers: 67, views: 23318, videos: 34 }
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

  function sum(list, key) {
    return list.reduce(function (acc, c) {
      var v = c[key];
      return acc + (typeof v === "number" && isFinite(v) ? v : 0);
    }, 0);
  }

  function totalsOf(d) {
    var t = d.totals || {};
    var subs = typeof t.subscribers === "number" ? t.subscribers : sum(d.channels, "subscribers");
    return {
      subscribers: subs,
      views: typeof t.views === "number" ? t.views : sum(d.channels, "views"),
      videos: typeof t.videos === "number" ? t.videos : sum(d.channels, "videos"),
      channels: d.channels.length
    };
  }

  function sumCellHTML(k, v, unit) {
    return (
      '<div class="yt-sum-cell">' +
      '<span class="yt-sum-k">' + esc(k) + "</span>" +
      '<span class="yt-sum-v">' + esc(num(v)) + (unit ? '<span class="yt-sum-u">' + esc(unit) + "</span>" : "") + "</span>" +
      "</div>"
    );
  }

  function cardHTML(c) {
    var sub = typeof c.subscribers === "number" ? num(c.subscribers) : "비공개";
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
      '<span class="yt-stat"><span class="yt-stat-k">구독자</span><span class="yt-stat-v">' + esc(sub) + "</span></span>" +
      '<span class="yt-stat"><span class="yt-stat-k">누적 조회수</span><span class="yt-stat-v">' + esc(num(c.views)) + "</span></span>" +
      '<span class="yt-stat"><span class="yt-stat-k">영상 수</span><span class="yt-stat-v">' + esc(num(c.videos)) + "</span></span>" +
      "</span>" +
      '<span class="yt-card-go">채널 열기 <span class="yt-go-arrow" aria-hidden="true">→</span></span>' +
      "</a>"
    );
  }

  function render(d) {
    var t = totalsOf(d);
    var sumEl = document.getElementById("ytSummary");
    var listEl = document.getElementById("ytChannels");
    var stampEl = document.getElementById("ytStamp");
    var metaEl = document.querySelector("[data-yt-meta]");

    if (sumEl) {
      sumEl.innerHTML =
        sumCellHTML("총 구독자", t.subscribers, "명") +
        sumCellHTML("총 누적 조회수", t.views, "회") +
        sumCellHTML("총 영상 수", t.videos, "편");
      sumEl.setAttribute("data-ready", "1");
    }
    if (listEl) {
      listEl.innerHTML = d.channels.map(cardHTML).join("");
      listEl.setAttribute("data-ready", "1");
    }
    if (stampEl && d.updatedAtKst) {
      stampEl.textContent = "기준 " + d.updatedAtKst + " · 유튜브 공식 집계 · " + t.channels + "개 채널 합산";
    }
    if (metaEl) {
      metaEl.textContent = "구독자 " + num(t.subscribers) + " · 누적 조회 " + num(t.views) + " · 영상 " + num(t.videos);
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
