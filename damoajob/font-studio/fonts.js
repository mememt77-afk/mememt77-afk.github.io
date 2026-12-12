/* 다모아잡 · 글씨스튜디오 — 내장 폰트 카탈로그
   모든 서체는 상업용 무료 배포 라이선스(OFL / 무료 배포)입니다.
   - google: Google Fonts CSS2 로 로드 (family=..., wght=...)
   - local : jsDelivr CDN 의 배포용 woff/woff2 를 @font-face 로 등록
*/
(function () {
  "use strict";

  const FONTS = [
    // ── 고딕 (본문·로고) ─────────────────────────────
    { id: "pretendard", name: "Pretendard", label: "프리텐다드", cat: "고딕", weights: [400, 700, 900], default: 800,
      local: [
        { weight: 400, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Regular.woff2" },
        { weight: 700, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Bold.woff2" },
        { weight: 900, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Black.woff2" }
      ] },
    { id: "noto-sans-kr", name: "Noto Sans KR", label: "노토 산스", cat: "고딕", google: "Noto+Sans+KR", weights: [400, 700, 900], default: 700 },
    { id: "nanum-gothic", name: "Nanum Gothic", label: "나눔고딕", cat: "고딕", google: "Nanum+Gothic", weights: [400, 700, 800], default: 800 },
    { id: "ibm-plex-kr", name: "IBM Plex Sans KR", label: "IBM 플렉스", cat: "고딕", google: "IBM+Plex+Sans+KR", weights: [400, 600, 700], default: 600 },
    { id: "gowun-dodum", name: "Gowun Dodum", label: "고운돋움", cat: "고딕", google: "Gowun+Dodum", weights: [400], default: 400 },
    { id: "dongle", name: "Dongle", label: "동글", cat: "고딕", google: "Dongle", weights: [400, 700], default: 700 },
    { id: "sunflower", name: "Sunflower", label: "해바라기", cat: "고딕", google: "Sunflower", weights: [500, 700], default: 700 },
    { id: "gmarket", name: "Gmarket Sans", label: "G마켓 산스", cat: "고딕", weights: [500, 700], default: 700,
      local: [
        { weight: 500, url: "https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_2001@1.1/GmarketSansMedium.woff" },
        { weight: 700, url: "https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_2001@1.1/GmarketSansBold.woff" }
      ] },

    // ── 명조 (전통·고급) ─────────────────────────────
    { id: "noto-serif-kr", name: "Noto Serif KR", label: "노토 명조", cat: "명조", google: "Noto+Serif+KR", weights: [400, 700, 900], default: 700 },
    { id: "nanum-myeongjo", name: "Nanum Myeongjo", label: "나눔명조", cat: "명조", google: "Nanum+Myeongjo", weights: [400, 700, 800], default: 800 },
    { id: "gowun-batang", name: "Gowun Batang", label: "고운바탕", cat: "명조", google: "Gowun+Batang", weights: [400, 700], default: 700 },
    { id: "song-myung", name: "Song Myung", label: "송명", cat: "명조", google: "Song+Myung", weights: [400], default: 400 },

    // ── 디스플레이 (간판·썸네일) ──────────────────────
    { id: "black-han-sans", name: "Black Han Sans", label: "검은고딕", cat: "디스플레이", google: "Black+Han+Sans", weights: [400], default: 400 },
    { id: "do-hyeon", name: "Do Hyeon", label: "도현", cat: "디스플레이", google: "Do+Hyeon", weights: [400], default: 400 },
    { id: "jua", name: "Jua", label: "주아", cat: "디스플레이", google: "Jua", weights: [400], default: 400 },
    { id: "bagel-fat-one", name: "Bagel Fat One", label: "베이글", cat: "디스플레이", google: "Bagel+Fat+One", weights: [400], default: 400 },
    { id: "gasoek-one", name: "Gasoek One", label: "가석", cat: "디스플레이", google: "Gasoek+One", weights: [400], default: 400 },
    { id: "gugi", name: "Gugi", label: "구기", cat: "디스플레이", google: "Gugi", weights: [400], default: 400 },
    { id: "orbit", name: "Orbit", label: "오르빗", cat: "디스플레이", google: "Orbit", weights: [400], default: 400 },
    { id: "stylish", name: "Stylish", label: "스타일리시", cat: "디스플레이", google: "Stylish", weights: [400, 900], default: 900 },

    // ── 손글씨 (카페·공방) ───────────────────────────
    { id: "nanum-pen", name: "Nanum Pen Script", label: "나눔손글씨 펜", cat: "손글씨", google: "Nanum+Pen+Script", weights: [400], default: 400 },
    { id: "nanum-brush", name: "Nanum Brush Script", label: "나눔손글씨 붓", cat: "손글씨", google: "Nanum+Brush+Script", weights: [400], default: 400 },
    { id: "gaegu", name: "Gaegu", label: "개구", cat: "손글씨", google: "Gaegu", weights: [400, 700], default: 700 },
    { id: "poor-story", name: "Poor Story", label: "푸어스토리", cat: "손글씨", google: "Poor+Story", weights: [400], default: 400 },
    { id: "cute-font", name: "Cute Font", label: "큐트폰트", cat: "손글씨", google: "Cute+Font", weights: [400], default: 400 },
    { id: "hi-melody", name: "Hi Melody", label: "하이멜로디", cat: "손글씨", google: "Hi+Melody", weights: [400], default: 400 },
    { id: "east-sea-dokdo", name: "East Sea Dokdo", label: "동해독도", cat: "손글씨", google: "East+Sea+Dokdo", weights: [400], default: 400 },
    { id: "yeon-sung", name: "Yeon Sung", label: "연성", cat: "손글씨", google: "Yeon+Sung", weights: [400], default: 400 },
    { id: "single-day", name: "Single Day", label: "싱글데이", cat: "손글씨", google: "Single+Day", weights: [400], default: 400 },

    // ── 영문 (로고·배너 영문 병기) ────────────────────
    { id: "playfair", name: "Playfair Display", label: "플레이페어", cat: "영문", google: "Playfair+Display", weights: [400, 700, 900], default: 700 },
    { id: "montserrat", name: "Montserrat", label: "몽세라", cat: "영문", google: "Montserrat", weights: [400, 600, 800], default: 800 },
    { id: "bebas-neue", name: "Bebas Neue", label: "베바스", cat: "영문", google: "Bebas+Neue", weights: [400], default: 400 },
    { id: "cormorant", name: "Cormorant Garamond", label: "코모란트", cat: "영문", google: "Cormorant+Garamond", weights: [400, 600, 700], default: 600 }
  ];

  const byId = {};
  FONTS.forEach((f) => { byId[f.id] = f; });

  // ── @font-face (CDN 배포본) ─────────────────────────
  function buildLocalFaces() {
    const css = [];
    FONTS.forEach((f) => {
      (f.local || []).forEach((l) => {
        var fmt = /\.woff2$/.test(l.url) ? "woff2" : "woff";
        css.push(
          "@font-face{font-family:'" + f.name + "';font-style:normal;font-weight:" + l.weight +
          ";font-display:swap;src:url('" + l.url + "') format('" + fmt + "');}"
        );
      });
    });
    if (!css.length) return;
    const st = document.createElement("style");
    st.id = "fs-local-faces";
    st.textContent = css.join("\n");
    document.head.appendChild(st);
  }

  // ── Google Fonts <link> ─────────────────────────────
  function buildGoogleLinks() {
    FONTS.filter((f) => f.google).forEach((f) => {
      const fam = f.google + ":wght@" + f.weights.join(";");
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=" + fam + "&display=swap";
      link.dataset.font = f.id;
      document.head.appendChild(link);
    });
  }

  // ── 로딩 상태 추적 ─────────────────────────────────
  const loaded = new Set();
  const listeners = [];

  function loadFont(f, weight) {
    if (!f || !window.FontFace || !document.fonts) return Promise.resolve(false);
    const w = weight || f.default || f.weights[0];
    const key = f.id + "@" + w;
    if (loaded.has(key)) return Promise.resolve(true);
    return document.fonts
      .load(w + " 48px '" + f.name + "'", "다모아잡 글씨 스튜디오 Aa 0123 인증 2026")
      .then(function () { loaded.add(key); return true; })
      .catch(function () { return false; });
  }

  function loadAll() {
    const jobs = [];
    FONTS.forEach((f) => jobs.push(loadFont(f, f.default)));
    return Promise.all(jobs);
  }

  function onReady(cb) {
    listeners.push(cb);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { cb(); });
    } else {
      window.addEventListener("load", function () { cb(); });
    }
  }

  function family(id) {
    const f = byId[id] || FONTS[0];
    return "'" + f.name + "', 'Pretendard', 'Malgun Gothic', sans-serif";
  }

  window.FONT_STUDIO_FONTS = {
    list: FONTS,
    byId: byId,
    family: family,
    loadFont: loadFont,
    loadAll: loadAll,
    onReady: onReady,
    init: function () { buildLocalFaces(); buildGoogleLinks(); }
  };
})();
