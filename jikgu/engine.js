/* 쇼핑룩 — 판독 엔진 (engine.js)
 * ─────────────────────────────────────────────────────────────────────
 * 지금은 브라우저 안에서 도는 "뼈대 엔진"이다.
 * 나중에 서버(백엔드)를 붙일 때 바꿔 끼우는 자리는 세 곳뿐이다:
 *   1) identifyProduct(input)  →  [교체 지점 A] 사진 인식(Gemini Vision API 등) 어댑터
 *   2) checkPublicHazards()    →  [교체 지점 B] 소비자24·서울시전자상거래센터·한국소비자원 DB 조회 어댑터
 *   3) summarizeComplaints()   →  [교체 지점 C] 공개 후기 요약 API 어댑터
 * 함수 이름·반환 모양은 그대로 두고, 내부만 서버 호출로 바꾸면 화면(app.js)은 손대지 않아도 된다.
 * ─────────────────────────────────────────────────────────────────────
 */
window.JikguEngine = (function () {
  "use strict";

  var STORE_KEY = "jikgu_v1_state";
  var FREE_TRIAL = 5;
  var MONTH_MS = 30 * 24 * 60 * 60 * 1000;

  var memoryStore = null; // localStorage를 못 쓸 때(사생활 보호 모드 등) 대신 쓰는 임시 저장소

  function data() {
    return (window.JIKGU_DATA && window.JIKGU_DATA.products) || [];
  }
  function plans() {
    return (window.JIKGU_DATA && window.JIKGU_DATA.plans) || [];
  }
  function findProduct(id) {
    var list = data();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ── 저장소 ─────────────────────────────────────────── */
  function defaultState() {
    return {
      free: FREE_TRIAL,
      points: 0,
      monthlyUntil: 0,
      seen: {},            // id -> { at, mode }  (한 번 판독한 상품 = 캐시)
      saved: [],           // 보관함에 저장한 상품 id
      notify: false,       // 알림 설정 (출시 예정 · 데모)
      installDismissed: false,
      lastReport: null     // { id, mode: "scan" | "feed", charged }
    };
  }
  function readState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORE_KEY); } catch (e) { raw = memoryStore; }
    if (!raw) return defaultState();
    try {
      var parsed = JSON.parse(raw);
      var base = defaultState();
      for (var k in base) if (parsed[k] === undefined) parsed[k] = base[k];
      return parsed;
    } catch (e) {
      return defaultState();
    }
  }
  function writeState(st) {
    var raw = JSON.stringify(st);
    memoryStore = raw;
    try { window.localStorage.setItem(STORE_KEY, raw); } catch (e) { /* 저장소를 못 써도 동작은 계속 */ }
    return st;
  }

  /* ── 글자 정리 (매칭용) ──────────────────────────────── */
  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[\s\-_.·/\\()\[\]{}'",]+/g, "");
  }

  /* ── [교체 지점 A] 제품 알아보기 ──────────────────────────
   * input:
   *   { type: "text",   value: "SZUK SZ-C001" }
   *   { type: "file",   name: "szuk_c001.png" }   ← 파일 이름에서 단서를 읽는다
   *   { type: "sample", id: "szuk-szc001" }       ← 화면의 빠른 샘플 버튼
   * 실제 배포에서는 type:"file" 일 때 Gemini Vision API로 사진 속 제품명·모델명·스펙 글자를
   * 읽어 그 결과 문자열을 아래 scoreProducts() 에 넘기면 된다. (지금은 파일 이름을 단서로 쓴다)
   */
  function identifyProduct(input) {
    input = input || {};
    if (input.type === "sample") {
      var byId = findProduct(input.id);
      if (byId) return { status: "match", product: byId, via: "sample", query: byId.shortTitle, matched: ["샘플"] };
      return { status: "none", query: "", reason: "unknown" };
    }
    var text = input.type === "file" ? String(input.name || "") : String(input.value || "");
    var q = normalize(text);
    if (!q) return { status: "none", query: text, reason: "empty", via: input.type };

    var tokens = String(text || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    var scored = [];
    data().forEach(function (p) {
      var hits = [];
      var score = 0;
      (p.keywords || []).forEach(function (kw) {
        var n = normalize(kw);
        if (!n) return;
        var hit;
        if (/^[a-z0-9]+$/.test(n)) {
          // 영문·숫자 키워드: 짧은 단어(hat, swim 등)가 다른 영단어 속에 우연히 들어가는 것을 막는다
          hit = tokens.indexOf(n) !== -1 || (n.length >= 5 && q.indexOf(n) !== -1);
        } else {
          hit = q.indexOf(n) !== -1;
        }
        if (hit) {
          hits.push(kw);
          score += n.length; // 긴 키워드가 맞을수록 더 확실한 단서
        }
      });
      if (score > 0) scored.push({ product: p, score: score, hits: hits });
    });
    scored.sort(function (a, b) { return b.score - a.score; });

    if (scored.length === 1) {
      return { status: "match", product: scored[0].product, via: input.type, query: text, matched: scored[0].hits };
    }
    if (scored.length > 1) {
      var best = scored[0], second = scored[1];
      // 첫 번째가 다른 후보를 뚜렷하게 앞서면 그 상품으로
      if (best.score >= second.score * 1.8) {
        return { status: "match", product: best.product, via: input.type, query: text, matched: best.hits };
      }
      return {
        status: "pick", via: input.type, query: text, reason: "ambiguous",
        candidates: scored.map(function (s) { return s.product; })
      };
    }

    // 특정 키워드가 없을 때: 흔한 단어("청소기", "어린이" 등)로 후보를 좁혀 보여 준다
    var generic = genericCandidates(q);
    if (generic.length) {
      return { status: "pick", via: input.type, query: text, reason: "generic", candidates: generic };
    }
    return { status: "none", via: input.type, query: text, reason: "unknown" };
  }

  var GENERIC_HINTS = [
    { words: ["청소기", "진공청소기", "vacuum"], ids: ["szuk-szc001", "temu-as228"] },
    { words: ["신발", "운동화", "여름신발"], ids: ["kids-water-play", "kids-summer"] },
    { words: ["어린이", "키즈", "유아", "아동", "kids", "children"], ids: ["kids-headphones", "kids-school-supplies", "kids-water-play", "kids-summer"] },
    { words: ["알리", "테무", "쉬인", "직구", "해외직구", "알리익스프레스", "temu", "aliexpress", "taobao"], ids: null }
  ];
  function genericCandidates(q) {
    var ids = [];
    GENERIC_HINTS.forEach(function (g) {
      for (var i = 0; i < g.words.length; i++) {
        if (q.indexOf(normalize(g.words[i])) !== -1) {
          if (g.ids === null) { data().forEach(function (p) { if (ids.indexOf(p.id) === -1) ids.push(p.id); }); }
          else g.ids.forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
          break;
        }
      }
    });
    return ids.map(findProduct).filter(Boolean);
  }

  /* ── [교체 지점 B] 공공 유해성·KC·과장 스펙 대조 ─────────────
   * 실제 배포에서는 소비자24·서울시전자상거래센터·한국소비자원 공개 데이터를 조회한 결과로 바꾼다.
   */
  function checkPublicHazards(product) {
    if (!product) return { verdict: "unknown", label: "확인 불가", items: [] };
    return {
      verdict: product.verdict,
      label: product.verdictLabel,
      title: product.hazardTitle || "공공 유해성·KC·과장 스펙",
      note: product.hazardNote || "",
      items: (product.hazards || []).map(function (h) {
        return { tag: h.tag, text: h.text, src: h.src, date: h.date, url: h.url };
      })
    };
  }

  /* ── [교체 지점 C] 실제 구매자 불만 요약 ───────────────────
   * 명예훼손 단정 금지: 항상 "사용자 후기 기반 요약" 표기와 출처 원문 링크를 함께 돌려준다.
   */
  function summarizeComplaints(product) {
    if (!product) return { note: "", title: "② 실제 구매자 불만", items: [] };
    return {
      title: product.complaintTitle || "실제 구매자 불만",
      note: product.complaintNote || "사용자 후기 기반 요약이에요. 출처 원문에서 직접 확인하세요.",
      items: (product.complaints || []).map(function (c) {
        return { text: c.text, kind: c.kind, src: c.src, date: c.date, url: c.url };
      })
    };
  }

  /* ── [교체 지점 C-3] 리뷰 분석 통계 (v2.1 6블록 리포트) ─────
   * data.js의 report.stats 에 있는 "실제로 확인된 수치"만 그대로 돌려준다.
   * 없는 값(별점·표본 등)은 비워 두고, 화면에서 '집계 중 / 별점 미확보'로 정직하게 표시한다.
   */
  function getReviewStats(product) {
    if (!product) return null;
    var rep = product.report || {};
    var st = rep.stats || {};
    return {
      channels: rep.channels || [],
      topLead: rep.topLead || "직접 써 본 분들이 가장 많이 짚은 건 이거예요.",
      surveyCount: (product.sources || []).length + (product.complaints || []).length + (product.videos || []).length,
      rating: st.rating || { kind: "none", label: "별점 미확보", detail: "" },
      sentiment: st.sentiment || null,
      channelBars: st.channelBars || [],
      tags: st.tags || [],
      safety: st.safety || [],
      summary: st.summary || product.verdictLine || ""
    };
  }

  /* ── [교체 지점 C-2] 증거 영상 안내 ────────────────────────
   * 유튜브 oEmbed로 실제 존재(Http 200)를 확인한 영상만 data.js에 넣는다.
   * 썸네일은 https://i.ytimg.com/vi/{videoId}/hqdefault.jpg 규격을 쓴다.
   */
  function listVideos(product) {
    if (!product || !product.videos) return [];
    return product.videos.map(function (v) {
      return { videoId: v.videoId, title: v.title, channel: v.channel, kind: v.kind, url: v.url };
    });
  }

  /* ── 캐시: 이미 판독한 상품은 0포인트로 다시 열린다 ───────── */
  function getCachedReport(key) {
    if (!key) return null;
    var st = readState();
    var p = findProduct(key);
    if (!p || !st.seen[key]) return null;
    return {
      product: p,
      cached: true,
      cachedAt: st.seen[key].at,
      hazards: checkPublicHazards(p),
      complaints: summarizeComplaints(p)
    };
  }
  function isCached(key) {
    var st = readState();
    return !!(key && st.seen[key]);
  }

  /* ── 지갑: 무료 체험 5회 → 포인트 → 월 무제한 ───────────── */
  function getWallet() {
    var st = readState();
    var now = Date.now();
    var monthlyActive = st.monthlyUntil > now;
    var d = new Date(st.monthlyUntil);
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    return {
      free: st.free,
      points: st.points,
      monthlyActive: monthlyActive,
      monthlyUntil: st.monthlyUntil,
      monthlyLabel: monthlyActive ? (d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "까지") : ""
    };
  }

  /* 판독 1회 차감. 반환: { ok, cached?, charged: "cache"|"free"|"point"|"monthly"|null, needCharge?, wallet } */
  function consumePoint(key) {
    var st = readState();
    var now = Date.now();
    if (!key) return { ok: false, needCharge: true, wallet: getWallet() };

    // 1) 캐시 적중 → 0회 차감
    if (st.seen[key]) {
      return { ok: true, cached: true, charged: "cache", wallet: getWallet() };
    }
    // 2) 월 무제한
    if (st.monthlyUntil > now) {
      st.seen[key] = { at: now, mode: "monthly" };
      writeState(st);
      return { ok: true, cached: false, charged: "monthly", wallet: getWallet() };
    }
    // 3) 무료 체험
    if (st.free > 0) {
      st.free -= 1;
      st.seen[key] = { at: now, mode: "free" };
      writeState(st);
      return { ok: true, cached: false, charged: "free", wallet: getWallet() };
    }
    // 4) 포인트
    if (st.points > 0) {
      st.points -= 1;
      st.seen[key] = { at: now, mode: "point" };
      writeState(st);
      return { ok: true, cached: false, charged: "point", wallet: getWallet() };
    }
    // 5) 없음 → 충전 필요
    return { ok: false, needCharge: true, wallet: getWallet() };
  }

  /* 충전(데모). planId: "p10" | "p30" | "p100" | "monthly" */
  function grantPoints(planId) {
    var plan = null;
    plans().forEach(function (p) { if (p.id === planId) plan = p; });
    if (!plan) return { ok: false, wallet: getWallet() };
    var st = readState();
    if (plan.monthly) {
      var base = st.monthlyUntil > Date.now() ? st.monthlyUntil : Date.now();
      st.monthlyUntil = base + MONTH_MS;
    } else {
      st.points += plan.points;
    }
    writeState(st);
    return { ok: true, plan: plan, wallet: getWallet() };
  }

  /* ── 보관함 ─────────────────────────────────────────── */
  function getSaved() {
    var st = readState();
    return st.saved.map(findProduct).filter(Boolean);
  }
  function isSaved(id) {
    return readState().saved.indexOf(id) !== -1;
  }
  function addSaved(id) {
    var st = readState();
    if (!findProduct(id)) return false;
    if (st.saved.indexOf(id) === -1) st.saved.unshift(id);
    writeState(st);
    return true;
  }
  function removeSaved(id) {
    var st = readState();
    st.saved = st.saved.filter(function (x) { return x !== id; });
    writeState(st);
    return true;
  }
  function toggleSaved(id) {
    if (isSaved(id)) { removeSaved(id); return false; }
    addSaved(id);
    return true;
  }

  /* ── 화면 상태 저장 ─────────────────────────────────── */
  function setLastReport(meta) { // { id, mode, charged } | null
    var st = readState();
    st.lastReport = meta;
    writeState(st);
  }
  function getLastReport() {
    var st = readState();
    if (!st.lastReport) return null;
    var p = findProduct(st.lastReport.id);
    if (!p) return null;
    return { product: p, mode: st.lastReport.mode || "scan", charged: st.lastReport.charged || null };
  }
  function setNotify(on) {
    var st = readState();
    st.notify = !!on;
    writeState(st);
  }
  function getNotify() { return !!readState().notify; }
  function dismissInstall() {
    var st = readState();
    st.installDismissed = true;
    writeState(st);
  }
  function isInstallDismissed() { return !!readState().installDismissed; }

  /* 개발·시험용 초기화 (화면에는 노출하지 않는다) */
  function resetState() {
    try { window.localStorage.removeItem(STORE_KEY); } catch (e) {}
    memoryStore = null;
  }

  /* 위험 레이더 피드: 날짜 내림차순 */
  function getRadarFeed() {
    return data().slice().sort(function (a, b) {
      return String(b.feedDate).localeCompare(String(a.feedDate));
    });
  }

  return {
    FREE_TRIAL: FREE_TRIAL,
    identifyProduct: identifyProduct,
    searchDb: function (text) { return identifyProduct({ type: "text", value: text }); },
    checkPublicHazards: checkPublicHazards,
    summarizeComplaints: summarizeComplaints,
    listVideos: listVideos,
    getReviewStats: getReviewStats,
    getCachedReport: getCachedReport,
    isCached: isCached,
    consumePoint: consumePoint,
    grantPoints: grantPoints,
    getWallet: getWallet,
    getSaved: getSaved,
    isSaved: isSaved,
    addSaved: addSaved,
    removeSaved: removeSaved,
    toggleSaved: toggleSaved,
    setLastReport: setLastReport,
    getLastReport: getLastReport,
    setNotify: setNotify,
    getNotify: getNotify,
    dismissInstall: dismissInstall,
    isInstallDismissed: isInstallDismissed,
    getRadarFeed: getRadarFeed,
    findProduct: findProduct,
    resetState: resetState
  };
})();
