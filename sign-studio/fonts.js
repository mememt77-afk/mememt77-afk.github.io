/* 다모아잡 · 사인스튜디오 30 — 내장 서체 카탈로그
   모두 상업용 사용이 가능한 라이선스(OFL 등) 서체입니다.
   Google Fonts CDN 으로 불러오고, 실패하면 시스템 명조/고딕으로 대체됩니다.
*/
(function () {
  "use strict";

  const FONTS = [
    // ── 명조 (전통 · 고급) ────────────────────────────────
    { id: "noto-serif-kr", name: "Noto Serif KR", label: "노토 명조", cat: "명조", google: "Noto+Serif+KR", weights: [300, 400, 600, 700, 900], default: 500 },
    { id: "nanum-myeongjo", name: "Nanum Myeongjo", label: "나눔명조", cat: "명조", google: "Nanum+Myeongjo", weights: [400, 700, 800], default: 700 },
    { id: "gowun-batang", name: "Gowun Batang", label: "고운바탕", cat: "명조", google: "Gowun+Batang", weights: [400, 700], default: 700 },
    { id: "song-myung", name: "Song Myung", label: "송명", cat: "명조", google: "Song+Myung", weights: [400], default: 400 },

    // ── 고딕 (매장 · 클리닉) ──────────────────────────────
    { id: "pretendard", name: "Pretendard", label: "프리텐다드", cat: "고딕", weights: [400, 600, 700, 800, 900], default: 700,
      local: [
        { weight: 400, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Regular.woff2" },
        { weight: 600, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-SemiBold.woff2" },
        { weight: 700, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Bold.woff2" },
        { weight: 800, url: "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-ExtraBold.woff2" }
      ] },
    { id: "noto-sans-kr", name: "Noto Sans KR", label: "노토 산스", cat: "고딕", google: "Noto+Sans+KR", weights: [300, 400, 500, 700, 900], default: 700 },
    { id: "ibm-plex-kr", name: "IBM Plex Sans KR", label: "IBM 플렉스", cat: "고딕", google: "IBM+Plex+Sans+KR", weights: [300, 400, 600, 700], default: 600 },
    { id: "gowun-dodum", name: "Gowun Dodum", label: "고운돋움", cat: "고딕", google: "Gowun+Dodum", weights: [400], default: 400 },

    // ── 디스플레이 (강한 인상) ────────────────────────────
    { id: "black-han-sans", name: "Black Han Sans", label: "검은고딕", cat: "디스플레이", google: "Black+Han+Sans", weights: [400], default: 400 },
    { id: "do-hyeon", name: "Do Hyeon", label: "도현", cat: "디스플레이", google: "Do+Hyeon", weights: [400], default: 400 },
    { id: "gasoek-one", name: "Gasoek One", label: "가석", cat: "디스플레이", google: "Gasoek+One", weights: [400], default: 400 },
    { id: "gmarket", name: "Gmarket Sans", label: "G마켓 산스", cat: "디스플레이", weights: [500, 700], default: 700,
      local: [
        { weight: 500, url: "https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_2001@1.1/GmarketSansMedium.woff" },
        { weight: 700, url: "https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_2001@1.1/GmarketSansBold.woff" }
      ] },

    // ── 손글씨 (작은 매장 · POP) ──────────────────────────
    { id: "nanum-brush", name: "Nanum Brush Script", label: "나눔붓", cat: "손글씨", google: "Nanum+Brush+Script", weights: [400], default: 400 },
    { id: "nanum-pen", name: "Nanum Pen Script", label: "나눔펜", cat: "손글씨", google: "Nanum+Pen+Script", weights: [400], default: 400 },
    { id: "gaegu", name: "Gaegu", label: "개구", cat: "손글씨", google: "Gaegu", weights: [400, 700], default: 700 },

    // ── 영문 병기 ────────────────────────────────────────
    { id: "playfair", name: "Playfair Display", label: "플레이페어", cat: "영문", google: "Playfair+Display", weights: [400, 600, 700], default: 600 },
    { id: "cormorant", name: "Cormorant Garamond", label: "코모란트", cat: "영문", google: "Cormorant+Garamond", weights: [400, 500, 600], default: 500 },
    { id: "montserrat", name: "Montserrat", label: "몽세라", cat: "영문", google: "Montserrat", weights: [400, 600, 800], default: 600 },
    { id: "bebas-neue", name: "Bebas Neue", label: "베바스", cat: "영문", google: "Bebas+Neue", weights: [400], default: 400 }
  ];

  const byId = {};
  FONTS.forEach((f) => { byId[f.id] = f; });

  function buildLocalFaces() {
    const css = [];
    FONTS.forEach((f) => (f.local || []).forEach((l) => {
      const fmt = /\.woff2$/.test(l.url) ? "woff2" : "woff";
      css.push("@font-face{font-family:'" + f.name + "';font-style:normal;font-weight:" + l.weight +
               ";font-display:swap;src:url('" + l.url + "') format('" + fmt + "');}");
    }));
    if (!css.length) return;
    const st = document.createElement("style");
    st.id = "fs-local-faces";
    st.textContent = css.join("\n");
    document.head.appendChild(st);
  }

  function buildGoogleLinks() {
    FONTS.filter((f) => f.google).forEach((f) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=" + f.google + ":wght@" + f.weights.join(";") + "&display=swap";
      link.dataset.font = f.id;
      document.head.appendChild(link);
    });
  }

  const loaded = new Set();

  function loadFont(f, weight) {
    if (!f || !window.FontFace || !document.fonts) return Promise.resolve(false);
    const w = weight || f.default || f.weights[0];
    const key = f.id + "@" + w;
    if (loaded.has(key)) return Promise.resolve(true);
    return document.fonts.load(w + " 48px '" + f.name + "'", "다모아잡 사인 스튜디오 Aa 0123 가나다")
      .then(() => { loaded.add(key); return true; })
      .catch(() => false);
  }

  function loadAll() {
    return Promise.all(FONTS.map((f) => loadFont(f, f.default)));
  }

  function family(id) {
    const f = byId[id];
    if (!f) return "'Noto Sans KR', 'Malgun Gothic', sans-serif";
    const tail = f.cat === "명조" ? "'Batang', 'AppleMyungjo', serif" : "'Malgun Gothic', sans-serif";
    return "'" + f.name + "', '" + (f.cat === "명조" ? "Batang" : "Malgun Gothic") + "', " + tail;
  }

  window.SIGN_FONTS = { list: FONTS, byId, family, loadFont, loadAll,
    init: function () { buildLocalFaces(); buildGoogleLinks(); } };
})();
