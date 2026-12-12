/* 다모아잡 · 글씨스튜디오 — 캔버스 제작 엔진 + UI
   서버 없이 단일 폴더로 동작합니다. (index.html + styles.css + fonts.js + app.js)
*/
(function () {
  "use strict";

  const FS = window.FONT_STUDIO_FONTS;
  if (!FS) { console.error("fonts.js 를 먼저 불러와야 합니다."); return; }
  FS.init();

  /* ───────────────────────── 상수 ───────────────────────── */
  const LOGO_VIEW = { w: 960, h: 600 };
  const RATIOS = {
    "16:9": { w: 1280, h: 720, label: "유튜브 1280 × 720" },
    "9:16": { w: 1080, h: 1920, label: "쇼츠 1080 × 1920" },
    "1:1": { w: 1000, h: 1000, label: "스토어 1000 × 1000" },
    "3:1": { w: 1200, h: 400, label: "가로 배너 1200 × 400" }
  };
  const STORE_KEY = "damoajob.fontstudio.works.v1";

  const DEFAULT = {
    mode: "logo",
    logo: {
      text: "카페 밤순이",
      sub: "ROASTERY & BAKERY",
      font: "pretendard",
      weight: 700,
      size: 96,
      tracking: 0,
      leading: 1.12,
      color: "#14533E",
      strokeW: 0,
      strokeColor: "#1A1D1F",
      shadow: 0,
      shadowColor: "#000000"
    },
    stamp: {
      style: "circle-double",
      top: "다모아잡 · 수제과일청",
      center: "인증",
      bottom: "2026",
      font: "nanum-myeongjo",
      weight: 800,
      size: 100,
      color: "#B43E30",
      vintage: true,
      borderW: 100,
      tilt: 0,
      symbol: "bean",
      signFirst: true
    },
    banner: {
      ratio: "16:9",
      bg: "#F6F4EF",
      fg: "#1A1D1F",
      badgeOn: true,
      badgeText: "글씨스튜디오",
      line1: "로고부터",
      line2: "썸네일까지",
      sub: "상업용 무료 폰트 24종 내장",
      font: "black-han-sans",
      weight: 400,
      scale: 100
    }
  };

  const state = JSON.parse(JSON.stringify(DEFAULT));

  /* ───────────────────────── DOM ───────────────────────── */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const cv = $("#cv");
  const ctx = cv.getContext("2d");
  const canvasWrap = $("#canvasWrap");
  const toastEl = $("#toast");

  /* ───────────────────────── 유틸 ───────────────────────── */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function fontStack(id) { return FS.family(id); }
  function fontOf(id) { return FS.byId[id] || FS.list[0]; }

  function fstr(weight, px, familyId) {
    return weight + " " + px + "px " + fontStack(familyId);
  }

  function trackedWidth(c, text, tracking) {
    const chars = Array.from(text || "");
    let w = 0;
    for (let i = 0; i < chars.length; i++) w += c.measureText(chars[i]).width;
    return w + tracking * Math.max(0, chars.length - 1);
  }

  function paint(c, text, cx, cy, o) {
    const chars = Array.from(text || "");
    if (!chars.length) return 0;
    const widths = chars.map((ch) => c.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + o.tracking * Math.max(0, chars.length - 1);
    let x = o.align === "left" ? cx : (o.align === "right" ? cx - total : cx - total / 2);

    c.textAlign = "left";
    c.textBaseline = o.baseline || "middle";
    c.lineJoin = "round";
    c.miterLimit = 2;

    if (o.strokeW > 0) {
      c.lineWidth = o.strokeW * 2;
      c.strokeStyle = o.strokeColor || "#000";
      let sx = x;
      for (let i = 0; i < chars.length; i++) {
        c.strokeText(chars[i], sx, cy);
        sx += widths[i] + o.tracking;
      }
    }

    c.fillStyle = o.color;
    if (o.shadow && o.shadow.blur > 0) {
      c.shadowColor = o.shadow.color;
      c.shadowBlur = o.shadow.blur;
      c.shadowOffsetY = o.shadow.offsetY;
    }
    for (let i = 0; i < chars.length; i++) {
      c.fillText(chars[i], x, cy);
      x += widths[i] + o.tracking;
    }
    c.shadowColor = "transparent";
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    return total;
  }

  function hexToRgba(hex, a) {
    const h = (hex || "#000000").replace("#", "");
    const v = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
    const n = parseInt(v, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function isDark(hex) {
    const h = (hex || "#ffffff").replace("#", "");
    const v = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
    const n = parseInt(v, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.55;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  /* ───────────────────────── 그리기: 로고 ───────────────────────── */
  function logoShadow(S) {
    if (!S.shadow) return null;
    return {
      blur: S.shadow * 0.5,
      offsetY: S.shadow * 0.14,
      color: hexToRgba(S.shadowColor, Math.min(0.62, 0.12 + (S.shadow / 100) * 0.55))
    };
  }

  function drawLogo(c, S) {
    const W = LOGO_VIEW.w, H = LOGO_VIEW.h;
    const raw = String(S.text || "").split("\n").slice(0, 3);
    const lines = raw.length ? raw : [""];
    if (!lines.some((l) => l.trim())) return;

    let size = S.size;
    const maxW = W * 0.9;

    for (let guard = 0; guard < 24; guard++) {
      c.font = fstr(S.weight, size, S.font);
      const widest = Math.max.apply(null, lines.map((l) => trackedWidth(c, l, S.tracking)));
      if (widest <= maxW || size <= 14) break;
      size = Math.max(14, size * Math.max(0.82, maxW / widest));
    }
    c.font = fstr(S.weight, size, S.font);

    const lead = size * S.leading;
    const subSize = Math.max(10, size * 0.245);
    const hasSub = !!(S.sub && S.sub.trim());
    const gap = hasSub ? size * 0.3 : 0;
    const blockH = lines.length * lead + gap + (hasSub ? subSize * 1.25 : 0);

    const shadow = logoShadow(S);
    let y = H / 2 - blockH / 2;

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim()) {
        c.font = fstr(S.weight, size, S.font);
        paint(c, lines[i], W / 2, y + lead / 2, {
          tracking: S.tracking,
          color: S.color,
          strokeW: S.strokeW,
          strokeColor: S.strokeColor,
          shadow: shadow
        });
      }
      y += lead;
    }

    if (hasSub) {
      const w = fontOf(S.font).weights[0];
      c.font = fstr(w, subSize, S.font);
      paint(c, S.sub, W / 2, y + gap + subSize * 0.62, {
        tracking: S.tracking * 0.55,
        color: S.color,
        strokeW: Math.min(S.strokeW, S.strokeW * 0.4),
        strokeColor: S.strokeColor,
        shadow: shadow
      });
    }
  }

  /* ───────────────────────── 그리기: 도장 ───────────────────────── */
  const VINTAGE_SEED = 20261212;

  function applyVintage(c, w, h) {
    const rnd = mulberry32(VINTAGE_SEED);
    c.save();
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 1100; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 0.5 + rnd() * 2.1;
      c.globalAlpha = 0.08 + rnd() * 0.5;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    // 넓게 옅게 번진 자국
    for (let i = 0; i < 9; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 26 + rnd() * 62;
      c.globalAlpha = 0.05 + rnd() * 0.07;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    c.globalAlpha = 1;
  }

  /* ── 글자·도형 헬퍼 ─────────────────────────── */
  function T(c, K, text, x, y, size, o) {
    o = o || {};
    text = String(text == null ? "" : text);
    if (!text.trim()) return 0;
    const font = o.font || K.S.font, weight = o.weight || K.S.weight;
    const track = (o.track || 0) * K.u;
    let px = size * K.u;
    c.font = fstr(weight, px, font);
    if (o.maxW) {
      for (let g = 0; g < 16 && px > 5; g++) {
        if (trackedWidth(c, text, track) <= o.maxW * K.u) break;
        px *= 0.88;
        c.font = fstr(weight, px, font);
      }
    }
    return paint(c, text, x, y, {
      tracking: track, color: o.color || K.color, strokeW: 0,
      align: o.align || "center", baseline: o.baseline || "middle"
    });
  }

  /* 음각 — 도장 잉크를 글자 모양으로 비워 낸다 (붉은 바탕 + 흰 글씨) */
  function TO(c, K, text, x, y, size, o) {
    o = o || {};
    text = String(text == null ? "" : text);
    if (!text.trim()) return;
    const font = o.font || K.S.font, weight = o.weight || K.S.weight;
    const track = (o.track || 0) * K.u;
    let px = size * K.u;
    c.font = fstr(weight, px, font);
    if (o.maxW) {
      for (let g = 0; g < 16 && px > 5; g++) {
        if (trackedWidth(c, text, track) <= o.maxW * K.u) break;
        px *= 0.88;
        c.font = fstr(weight, px, font);
      }
    }
    c.save();
    c.globalCompositeOperation = "destination-out";
    paint(c, text, x, y, { tracking: track, color: "#000000", strokeW: 0,
      align: o.align || "center", baseline: "middle" });
    c.restore();
  }

  function vtext(c, K, text, x, y, size, o) {
    o = o || {};
    const chars = Array.from(String(text == null ? "" : text).trim()).slice(0, 5);
    if (!chars.length) return 0;
    const px = size * K.u;
    const step = px * 1.045;
    const startY = y - ((chars.length - 1) * step) / 2;
    const font = o.font || K.S.font, weight = o.weight || K.S.weight;
    if (o.knockout) { c.save(); c.globalCompositeOperation = "destination-out"; }
    c.font = fstr(weight, px, font);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = o.knockout ? "#000000" : (o.color || K.color);
    chars.forEach(function (ch, i) { c.fillText(ch, x, startY + i * step); });
    if (o.knockout) c.restore();
    return chars.length * step;
  }

  function arcText(c, K, text, radius, size, o) {
    o = o || {};
    text = String(text == null ? "" : text).trim();
    if (!text) return;
    const chars = Array.from(text);
    const font = o.font || K.S.font, weight = o.weight || K.S.weight;
    const gap = (o.gap == null ? 3 : o.gap) * K.u;
    const rad = radius * K.u;
    let px = size * K.u;
    for (let g = 0; g < 20 && px > 5; g++) {
      c.font = fstr(weight, px, font);
      let w = 0;
      chars.forEach(function (ch) { w += c.measureText(ch).width + gap; });
      if (w / rad <= (o.span || 3.5)) break;
      px *= 0.9;
    }
    c.font = fstr(weight, px, font);
    const widths = chars.map(function (ch) { return c.measureText(ch).width; });
    const totalArc = (widths.reduce(function (a, b) { return a + b; }, 0) + gap * Math.max(0, chars.length - 1)) / rad;
    let acc = -totalArc / 2;
    const base = o.center == null ? -Math.PI / 2 : o.center;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = o.color || K.color;
    for (let i = 0; i < chars.length; i++) {
      const a = base + acc + widths[i] / rad / 2;
      c.save();
      c.translate(K.cx + rad * Math.cos(a), K.cy + rad * Math.sin(a));
      c.rotate(a + Math.PI / 2);
      c.fillText(chars[i], 0, 0);
      c.restore();
      acc += (widths[i] + gap) / rad;
    }
  }

  function starPath(c, cx, cy, R, r, n) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rad = i % 2 ? r : R;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  function polyPath(c, cx, cy, R, n, rot) {
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i * Math.PI * 2) / n;
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  function gearPath(c, cx, cy, R, teeth, depth) {
    const rootR = R - depth;
    const seg = (Math.PI * 2) / teeth;
    c.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a = i * seg;
      const pts = [
        [a + seg * 0.03, rootR], [a + seg * 0.21, rootR],
        [a + seg * 0.31, R], [a + seg * 0.69, R],
        [a + seg * 0.79, rootR], [a + seg * 0.97, rootR]
      ];
      pts.forEach(function (p, k) {
        const x = cx + Math.cos(p[0]) * p[1], y = cy + Math.sin(p[0]) * p[1];
        if (i === 0 && k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
    }
    c.closePath();
  }

  function symbolDraw(c, kind, cx, cy, r) {
    const prevCap = c.lineCap;
    if (kind === "bean") {
      c.save();
      c.translate(cx, cy); c.rotate(-0.42);
      c.beginPath(); c.ellipse(0, 0, r, r * 0.73, 0, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = "destination-out";
      c.lineWidth = Math.max(2, r * 0.15); c.strokeStyle = "#000";
      c.beginPath();
      c.moveTo(-r * 0.6, -r * 0.06);
      c.bezierCurveTo(-r * 0.18, r * 0.36, r * 0.18, -r * 0.36, r * 0.6, r * 0.06);
      c.stroke();
      c.restore();
    } else if (kind === "leaf") {
      c.save();
      c.beginPath();
      c.moveTo(cx, cy - r);
      c.bezierCurveTo(cx + r * 1.02, cy - r * 0.18, cx + r * 0.52, cy + r * 0.96, cx, cy + r);
      c.bezierCurveTo(cx - r * 0.52, cy + r * 0.96, cx - r * 1.02, cy - r * 0.18, cx, cy - r);
      c.fill();
      c.globalCompositeOperation = "destination-out";
      c.lineWidth = Math.max(1.6, r * 0.12);
      c.beginPath(); c.moveTo(cx, cy - r * 0.7); c.lineTo(cx, cy + r * 0.72); c.stroke();
      c.restore();
    } else if (kind === "heart") {
      c.beginPath();
      c.moveTo(cx, cy + r * 0.86);
      c.bezierCurveTo(cx - r * 1.48, cy - r * 0.16, cx - r * 0.6, cy - r * 1.04, cx, cy - r * 0.36);
      c.bezierCurveTo(cx + r * 0.6, cy - r * 1.04, cx + r * 1.48, cy - r * 0.16, cx, cy + r * 0.86);
      c.fill();
    } else if (kind === "check") {
      c.lineCap = "round"; c.lineJoin = "round";
      c.lineWidth = Math.max(3, r * 0.32);
      c.beginPath();
      c.moveTo(cx - r * 0.8, cy + r * 0.04);
      c.lineTo(cx - r * 0.18, cy + r * 0.62);
      c.lineTo(cx + r * 0.86, cy - r * 0.62);
      c.stroke();
      c.lineCap = prevCap;
    } else {
      starPath(c, cx, cy, r, r * 0.42, 5);
      c.fill();
    }
  }

  function waveLine(c, x0, x1, y, amp, wavelen, lw) {
    c.lineWidth = lw;
    c.beginPath();
    for (let x = x0; x <= x1; x += 2) {
      const yy = y + Math.sin(((x - x0) / wavelen) * Math.PI * 2) * amp;
      if (x === x0) c.moveTo(x, yy); else c.lineTo(x, yy);
    }
    c.stroke();
  }

  /* ── 도장 스타일 20종 정의 ───────────────────── */
  const STAMP_CATS = [
    { id: "all", label: "전체 20" },
    { id: "auth", label: "인증" },
    { id: "biz", label: "기업·결재" },
    { id: "seal", label: "낙관·전통" },
    { id: "brand", label: "브랜드" }
  ];

  const STAMP_STYLES = [
    { id: "circle-single", name: "원형 단선", cat: "auth", w: 720, h: 720,
      sample: { top: "다모아잡 · 수제과일청", center: "인증", bottom: "2026" },
      fields: { top: { label: "상단 아치 문구" }, center: { label: "중앙 문구", hint: "2~4자 권장" }, bottom: { label: "하단 · 연도/날짜" } },
      draw: drawCircleSingle },
    { id: "circle-double", name: "원형 이중선", cat: "auth", w: 720, h: 720,
      sample: { top: "다모아잡 · 수제과일청", center: "인증", bottom: "2026" },
      fields: { top: { label: "상단 아치 문구" }, center: { label: "중앙 문구", hint: "2~4자 권장" }, bottom: { label: "하단 · 연도/날짜" } },
      draw: drawCircleDouble },
    { id: "corporate", name: "법인 직인", cat: "biz", w: 720, h: 720, font: "nanum-myeongjo",
      sample: { top: "주식회사 다모아잡", center: "", bottom: "대표 김정기" },
      fields: { top: { label: "회사명 · 아치 문구" }, center: null, bottom: { label: "하단 · 대표/업종" } },
      draw: drawCorporate },
    { id: "date-approval", name: "날짜 결재인", cat: "biz", w: 720, h: 720,
      sample: { top: "다모아잡", center: "2026. 12. 12", bottom: "대표이사" },
      fields: { top: { label: "상단 · 부서/회사" }, center: { label: "중앙 · 날짜" }, bottom: { label: "하단 · 직책" } },
      draw: drawDateApproval },
    { id: "seal-yang", name: "낙관 양각", cat: "seal", w: 720, h: 720, font: "nanum-myeongjo",
      sample: { top: "다모아잡", center: "인증", bottom: "2026" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 글자", hint: "세로 2~4자" }, bottom: { label: "하단 문구" } },
      draw: drawSealYang },
    { id: "seal-eum", name: "낙관 음각", cat: "seal", w: 720, h: 720, font: "nanum-myeongjo",
      sample: { top: "다모아잡", center: "인증", bottom: "2026" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 글자", hint: "세로 2~4자" }, bottom: { label: "하단 문구" } },
      draw: drawSealEum },
    { id: "oval-signature", name: "타원 서명", cat: "biz", w: 780, h: 460,
      sample: { top: "다모아잡", center: "직인", bottom: "2026. 12" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 문구" }, bottom: { label: "하단 · 날짜" } },
      draw: drawOvalSignature },
    { id: "craft-symbol", name: "공방 심볼", cat: "brand", w: 720, h: 720, symbol: "bean",
      sample: { top: "밤순이 공방", center: "HANDMADE", bottom: "SINCE 2021" },
      fields: { top: { label: "아치 · 공방명" }, center: { label: "중앙 문구" }, bottom: { label: "하단 문구" } },
      draw: drawCraftSymbol },
    { id: "tilted-inspect", name: "검수 완료", cat: "brand", w: 720, h: 720, tilt: -12,
      sample: { top: "QUALITY CHECK", center: "검수완료", bottom: "2026. 12. 12" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 문구" }, bottom: { label: "하단 · 날짜" } },
      draw: drawTiltedInspect },
    { id: "approval-3col", name: "3칸 결재판", cat: "biz", w: 800, h: 340,
      sample: { top: "결재", center: "김정기", bottom: "2026. 12. 12" },
      fields: { top: { label: "제목", hint: "선택" }, center: { label: "1번 칸 도장 문구" }, bottom: { label: "하단 · 날짜" } },
      draw: drawApprovalGrid },
    { id: "circle-dotted", name: "점선 쿠폰", cat: "auth", w: 720, h: 720,
      sample: { top: "쿠폰 · 1+1", center: "무료", bottom: "2026. 12. 31" },
      fields: { top: { label: "아치 문구" }, center: { label: "중앙 문구" }, bottom: { label: "하단 · 기한" } },
      draw: drawCircleDotted },
    { id: "gear-seal", name: "톱니 씰", cat: "auth", w: 720, h: 720,
      sample: { top: "다모아잡", center: "정품보증", bottom: "SINCE 2021" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 문구", hint: "2~4자 권장" }, bottom: { label: "하단 문구" } },
      draw: drawGearSeal },
    { id: "hexagon", name: "육각", cat: "brand", w: 720, h: 720,
      sample: { top: "밤순이 베이커리", center: "수제", bottom: "EST. 2021" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 문구" }, bottom: { label: "하단 문구" } },
      draw: drawHexagon },
    { id: "octagon", name: "팔각 직인", cat: "seal", w: 720, h: 720, font: "nanum-myeongjo",
      sample: { top: "다모아잡", center: "인장", bottom: "2026" },
      fields: { top: { label: "상단 문구" }, center: { label: "중앙 글자", hint: "세로 2~4자" }, bottom: { label: "하단 문구" } },
      draw: drawOctagon },
    { id: "vertical-name", name: "세로 인감", cat: "seal", w: 380, h: 720, font: "nanum-myeongjo",
      sample: { top: "", center: "김정기", bottom: "인감" },
      fields: { top: { label: "상단 문구", hint: "선택" }, center: { label: "이름", hint: "세로 2~4자" }, bottom: { label: "하단 문구", hint: "선택" } },
      draw: drawVerticalName },
    { id: "received-box", name: "수령 확인", cat: "biz", w: 800, h: 300,
      sample: { top: "RECEIVED", center: "수령확인", bottom: "2026. 12. 12" },
      fields: { top: { label: "첫째 줄" }, center: { label: "둘째 줄" }, bottom: { label: "하단 · 날짜" } },
      draw: drawReceivedBox },
    { id: "postmark", name: "우편 소인", cat: "auth", w: 800, h: 400,
      sample: { top: "서울 다모아", center: "2026. 12. 12", bottom: "우편" },
      fields: { top: { label: "상단 · 지역/우체국" }, center: { label: "중앙 · 날짜" }, bottom: { label: "하단 문구" } },
      draw: drawPostmark },
    { id: "star-best", name: "별 3개", cat: "brand", w: 720, h: 720,
      sample: { top: "", center: "BEST", bottom: "2026" },
      fields: { top: { label: "상단 문구", hint: "선택" }, center: { label: "중앙 문구" }, bottom: { label: "하단 문구" } },
      draw: drawStarBest },
    { id: "ribbon-banner", name: "리본", cat: "brand", w: 720, h: 720,
      sample: { top: "밤순이 베이커리", center: "수제", bottom: "SINCE 2021" },
      fields: { top: { label: "아치 문구" }, center: { label: "중앙 문구" }, bottom: { label: "리본 문구" } },
      draw: drawRibbonBanner },
    { id: "sign-confirm", name: "서명 확인", cat: "biz", w: 800, h: 320,
      sample: { top: "서명", center: "확인", bottom: "2026. 12. 12" },
      fields: { top: { label: "서명란 라벨" }, center: { label: "인장 문구" }, bottom: { label: "하단 · 날짜" } },
      draw: drawSignConfirm }
  ];

  const STAMP_BY = {};
  STAMP_STYLES.forEach(function (s) { STAMP_BY[s.id] = s; });

  function stampStyle(id) { return STAMP_BY[id] || STAMP_STYLES[1]; }

  /* ── 스타일별 렌더러 ─────────────────────────── */
  function drawCircleSingle(c, K) {
    const S = K.S, u = K.u, R = 286 * u;
    c.lineWidth = 11 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    arcText(c, K, S.top, R - 34 * u, 50, { span: 3.3 });
    T(c, K, S.center, K.cx, K.cy, 118, { maxW: 320, track: 6 });
    T(c, K, S.bottom, K.cx, K.cy + 154 * u, 46, { maxW: 300, track: 5, weight: fontOf(S.font).weights[0] });
  }

  function drawCircleDouble(c, K) {
    const S = K.S, u = K.u, R = 286 * u;
    c.lineWidth = 11 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 4.5 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R - 20 * u, 0, Math.PI * 2); c.stroke();
    arcText(c, K, S.top, R - 36 * u, 50, { span: 3.3 });
    T(c, K, S.center, K.cx, K.cy - 2 * u, 118, { maxW: 320, track: 6 });
    T(c, K, S.bottom, K.cx, K.cy + 154 * u, 46, { maxW: 300, track: 5, weight: fontOf(S.font).weights[0] });
  }

  function drawCorporate(c, K) {
    const S = K.S, u = K.u, R = 288 * u;
    c.lineWidth = 24 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 5 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R - 28 * u, 0, Math.PI * 2); c.stroke();
    starPath(c, K.cx, K.cy - 8 * u, 82 * u, 34 * u, 5);
    c.fill();
    arcText(c, K, S.top, R - 64 * u, 50, { span: 3.1 });
    c.lineWidth = 3 * u * K.bf;
    c.beginPath();
    c.moveTo(K.cx - 118 * u, K.cy + 138 * u);
    c.lineTo(K.cx + 118 * u, K.cy + 138 * u);
    c.stroke();
    T(c, K, S.bottom, K.cx, K.cy + 176 * u, 38, { maxW: 300, track: 4, weight: fontOf(S.font).weights[0] });
  }

  function drawDateApproval(c, K) {
    const S = K.S, u = K.u, half = 268 * u;
    c.lineWidth = 12 * u * K.bf;
    roundRect(c, K.cx - half, K.cy - half, half * 2, half * 2, 10 * u); c.stroke();
    c.lineWidth = 3 * u * K.bf;
    roundRect(c, K.cx - half + 18 * u, K.cy - half + 18 * u, (half - 18 * u) * 2, (half - 18 * u) * 2, 4 * u); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    [-96, 78].forEach(function (dy) {
      c.beginPath();
      c.moveTo(K.cx - half + 18 * u, K.cy + dy * u);
      c.lineTo(K.cx + half - 18 * u, K.cy + dy * u);
      c.stroke();
    });
    T(c, K, S.top, K.cx, K.cy - 152 * u, 44, { maxW: half * 1.5, track: 2 });
    T(c, K, S.center, K.cx, K.cy - 12 * u, 74, { maxW: half * 1.42, track: 1 });
    T(c, K, S.bottom, K.cx, K.cy + 150 * u, 42, { maxW: half * 1.5, track: 2 });
  }

  function drawSealYang(c, K) {
    const S = K.S, u = K.u, half = 236 * u;
    c.lineWidth = 14 * u * K.bf;
    roundRect(c, K.cx - half, K.cy - half, half * 2, half * 2, 8 * u); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    roundRect(c, K.cx - half + 20 * u, K.cy - half + 20 * u, (half - 20 * u) * 2, (half - 20 * u) * 2, 3 * u); c.stroke();
    const top = String(S.top || "").trim(), center = String(S.center || "").trim(), bottom = String(S.bottom || "").trim();
    if (top) T(c, K, top, K.cx, K.cy - half + 52 * u, 30, { maxW: half * 1.5, track: 1.5, weight: fontOf(S.font).weights[0] });
    const n = Math.min(4, Math.max(1, Array.from(center).length));
    if (center) {
      const avail = half * 2 - (top ? 96 : 24) * u - (bottom ? 92 : 24) * u;
      const cs = Math.min(100, avail / (n * 1.045));
      vtext(c, K, center, K.cx, K.cy + (top ? 14 : 0) * u, cs, {});
    }
    if (bottom) T(c, K, bottom, K.cx, K.cy + half - 54 * u, 30, { maxW: half * 1.5, track: 1.5, weight: fontOf(S.font).weights[0] });
  }

  function drawSealEum(c, K) {
    const S = K.S, u = K.u, half = 236 * u;
    roundRect(c, K.cx - half, K.cy - half, half * 2, half * 2, 8 * u);
    c.fill();
    c.save();
    c.globalCompositeOperation = "destination-out";
    c.lineWidth = 3 * u * K.bf;
    roundRect(c, K.cx - half + 20 * u, K.cy - half + 20 * u, (half - 20 * u) * 2, (half - 20 * u) * 2, 3 * u);
    c.stroke();
    c.restore();
    const top = String(S.top || "").trim(), center = String(S.center || "").trim(), bottom = String(S.bottom || "").trim();
    if (top) TO(c, K, top, K.cx, K.cy - half + 52 * u, 30, { maxW: half * 1.5, track: 1.5, weight: fontOf(S.font).weights[0] });
    const n = Math.min(4, Math.max(1, Array.from(center).length));
    if (center) {
      const avail = half * 2 - (top ? 96 : 24) * u - (bottom ? 92 : 24) * u;
      const cs = Math.min(100, avail / (n * 1.045));
      vtext(c, K, center, K.cx, K.cy + (top ? 14 : 0) * u, cs, { knockout: true });
    }
    if (bottom) TO(c, K, bottom, K.cx, K.cy + half - 54 * u, 30, { maxW: half * 1.5, track: 1.5, weight: fontOf(S.font).weights[0] });
  }

  function drawOvalSignature(c, K) {
    const S = K.S, u = K.u, rx = 336 * u, ry = 190 * u;
    c.lineWidth = 12 * u * K.bf;
    c.beginPath(); c.ellipse(K.cx, K.cy, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    c.beginPath(); c.ellipse(K.cx, K.cy, rx - 24 * u, ry - 24 * u, 0, 0, Math.PI * 2); c.stroke();
    T(c, K, S.top, K.cx, K.cy - 92 * u, 40, { maxW: rx * 1.2, track: 3 });
    T(c, K, S.center, K.cx, K.cy + 6 * u, 86, { maxW: rx * 1.05, track: 8 });
    T(c, K, S.bottom, K.cx, K.cy + 98 * u, 36, { maxW: rx * 1.2, track: 4, weight: fontOf(S.font).weights[0] });
  }

  function drawCraftSymbol(c, K) {
    const S = K.S, u = K.u, R = 286 * u;
    c.lineWidth = 7 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2.5 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R - 16 * u, 0, Math.PI * 2); c.stroke();
    symbolDraw(c, S.symbol || "bean", K.cx, K.cy - 44 * u, 56 * u);
    arcText(c, K, S.top, R - 52 * u, 44, { span: 3.0 });
    T(c, K, S.center, K.cx, K.cy + 84 * u, 52, { maxW: 300, track: 4, weight: fontOf(S.font).weights[0] });
    T(c, K, S.bottom, K.cx, K.cy + 150 * u, 30, { maxW: 262, track: 3, weight: fontOf(S.font).weights[0] });
  }

  function drawTiltedInspect(c, K) {
    const S = K.S, u = K.u, half = 226 * u;
    c.lineWidth = 16 * u * K.bf;
    roundRect(c, K.cx - half, K.cy - half, half * 2, half * 2, 14 * u); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    roundRect(c, K.cx - half + 22 * u, K.cy - half + 22 * u, (half - 22 * u) * 2, (half - 22 * u) * 2, 6 * u); c.stroke();
    T(c, K, S.top, K.cx, K.cy - 132 * u, 38, { maxW: 300, track: 6, weight: fontOf(S.font).weights[0] });
    T(c, K, S.center, K.cx, K.cy - 6 * u, 96, { maxW: 340, track: 2 });
    T(c, K, S.bottom, K.cx, K.cy + 118 * u, 34, { maxW: 296, track: 5, weight: fontOf(S.font).weights[0] });
    starPath(c, K.cx - 136 * u, K.cy + 46 * u, 13 * u, 5.6 * u, 5); c.fill();
    starPath(c, K.cx + 136 * u, K.cy + 46 * u, 13 * u, 5.6 * u, 5); c.fill();
  }

  function drawApprovalGrid(c, K) {
    const S = K.S, u = K.u;
    const w = 720 * u, h = 230 * u;
    const x0 = K.cx - w / 2, y0 = K.cy - h / 2 + 12 * u;
    c.lineWidth = 9 * u * K.bf;
    c.strokeRect(x0, y0, w, h);
    c.lineWidth = 3 * u * K.bf;
    c.strokeRect(x0 + 10 * u, y0 + 10 * u, w - 20 * u, h - 20 * u);
    const headH = 58 * u;
    c.lineWidth = 5 * u * K.bf;
    c.beginPath(); c.moveTo(x0 + 10 * u, y0 + headH); c.lineTo(x0 + w - 10 * u, y0 + headH); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    [1, 2].forEach(function (i) {
      const x = x0 + (w / 3) * i;
      c.beginPath(); c.moveTo(x, y0 + 10 * u); c.lineTo(x, y0 + h - 10 * u); c.stroke();
    });
    const labels = ["담당", "팀장", "대표"];
    labels.forEach(function (t, i) {
      const cx = x0 + (w / 6) + (w / 3) * i;
      T(c, K, t, cx, y0 + headH / 2 + 2 * u, 30, { track: 2, weight: fontOf(S.font).weights[0] });
    });
    if (S.signFirst !== false) {
      const scx = x0 + w / 6, scy = y0 + headH + (h - headH) / 2;
      const R = 52 * u;
      c.lineWidth = 7 * u * K.bf;
      c.beginPath(); c.arc(scx, scy, R, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2.5 * u * K.bf;
      c.beginPath(); c.arc(scx, scy, R - 9 * u, 0, Math.PI * 2); c.stroke();
      T(c, K, S.center, scx, scy + 1 * u, 34, { maxW: R * 1.3, track: 1 });
    }
    T(c, K, S.top, K.cx, y0 - 28 * u, 28, { maxW: 300, track: 3 });
    T(c, K, S.bottom, x0 + w, y0 + h + 26 * u, 24, { align: "right", track: 2, weight: fontOf(S.font).weights[0] });
  }

  function drawCircleDotted(c, K) {
    const S = K.S, u = K.u, R = 286 * u;
    c.lineWidth = 8 * u * K.bf;
    c.setLineDash([18 * u, 14 * u]);
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 3.5 * u * K.bf;
    c.setLineDash([5 * u, 11 * u]);
    c.beginPath(); c.arc(K.cx, K.cy, R - 24 * u, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    arcText(c, K, S.top, R - 58 * u, 46, { span: 3.2 });
    T(c, K, S.center, K.cx, K.cy - 2 * u, 122, { maxW: 300, track: 4 });
    T(c, K, S.bottom, K.cx, K.cy + 136 * u, 38, { maxW: 280, track: 3, weight: fontOf(S.font).weights[0] });
  }

  function drawGearSeal(c, K) {
    const S = K.S, u = K.u;
    gearPath(c, K.cx, K.cy, 300 * u, 26, 22 * u);
    c.lineWidth = 6 * u * K.bf;
    c.stroke();
    c.lineWidth = 6 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, 248 * u, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2.5 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, 234 * u, 0, Math.PI * 2); c.stroke();
    T(c, K, S.top, K.cx, K.cy - 86 * u, 40, { maxW: 330, track: 3 });
    T(c, K, S.center, K.cx, K.cy + 8 * u, 84, { maxW: 380, track: 2 });
    T(c, K, S.bottom, K.cx, K.cy + 100 * u, 32, { maxW: 300, track: 3, weight: fontOf(S.font).weights[0] });
  }

  function drawHexagon(c, K) {
    const S = K.S, u = K.u;
    polyPath(c, K.cx, K.cy, 316 * u, 6, 0);
    c.lineWidth = 13 * u * K.bf;
    c.stroke();
    polyPath(c, K.cx, K.cy, 290 * u, 6, 0);
    c.lineWidth = 4 * u * K.bf;
    c.stroke();
    T(c, K, S.top, K.cx, K.cy - 132 * u, 40, { maxW: 330, track: 2 });
    T(c, K, S.center, K.cx, K.cy - 4 * u, 78, { maxW: 320, track: 4 });
    T(c, K, S.bottom, K.cx, K.cy + 124 * u, 32, { maxW: 300, track: 4, weight: fontOf(S.font).weights[0] });
  }

  function drawOctagon(c, K) {
    const S = K.S, u = K.u;
    polyPath(c, K.cx, K.cy, 318 * u, 8, Math.PI / 8);
    c.lineWidth = 13 * u * K.bf;
    c.stroke();
    polyPath(c, K.cx, K.cy, 292 * u, 8, Math.PI / 8);
    c.lineWidth = 4 * u * K.bf;
    c.stroke();
    const top = String(S.top || "").trim(), center = String(S.center || "").trim(), bottom = String(S.bottom || "").trim();
    if (top) T(c, K, top, K.cx, K.cy - 206 * u, 32, { maxW: 300, track: 2, weight: fontOf(S.font).weights[0] });
    if (center) {
      const n = Math.min(4, Math.max(1, Array.from(center).length));
      const cs = Math.min(96, 360 / (n * 1.045));
      vtext(c, K, center, K.cx, K.cy, cs, {});
    }
    if (bottom) T(c, K, bottom, K.cx, K.cy + 206 * u, 32, { maxW: 300, track: 2, weight: fontOf(S.font).weights[0] });
  }

  function drawVerticalName(c, K) {
    const S = K.S, u = K.u;
    const w = 196 * u, h = 556 * u;
    c.lineWidth = 12 * u * K.bf;
    roundRect(c, K.cx - w / 2, K.cy - h / 2, w, h, w / 2); c.stroke();
    c.lineWidth = 4 * u * K.bf;
    roundRect(c, K.cx - w / 2 + 16 * u, K.cy - h / 2 + 16 * u, w - 32 * u, h - 32 * u, (w - 32 * u) / 2); c.stroke();
    const top = String(S.top || "").trim(), center = String(S.center || "").trim(), bottom = String(S.bottom || "").trim();
    if (top) T(c, K, top, K.cx, K.cy - h / 2 + 60 * u, 26, { maxW: w - 46, track: 1, weight: fontOf(S.font).weights[0] });
    if (center) {
      const n = Math.min(4, Math.max(1, Array.from(center).length));
      const cs = Math.min(88, 392 / (n * 1.045));
      vtext(c, K, center, K.cx, K.cy + 6 * u, cs, {});
    }
    if (bottom) T(c, K, bottom, K.cx, K.cy + h / 2 - 60 * u, 26, { maxW: w - 46, track: 1, weight: fontOf(S.font).weights[0] });
  }

  function drawReceivedBox(c, K) {
    const S = K.S, u = K.u;
    const x0 = 40 * u, y0 = 40 * u, w = 720 * u, h = 220 * u;
    c.lineWidth = 9 * u * K.bf;
    c.strokeRect(x0, y0, w, h);
    c.lineWidth = 2.5 * u * K.bf;
    c.strokeRect(x0 + 11 * u, y0 + 11 * u, w - 22 * u, h - 22 * u);
    T(c, K, S.top, x0 + 36 * u, y0 + 74 * u, 62, { align: "left", track: 6, maxW: 520 });
    T(c, K, S.center, x0 + 36 * u, y0 + 154 * u, 42, { align: "left", track: 3, maxW: 340 });
    T(c, K, S.bottom, x0 + w - 40 * u, y0 + 154 * u, 28, { align: "right", track: 2, weight: fontOf(S.font).weights[0] });
  }

  function drawPostmark(c, K) {
    const S = K.S, u = K.u;
    const cx = 190 * u, cy = K.cy, R = 168 * u;
    c.lineWidth = 8 * u * K.bf;
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 3 * u * K.bf;
    c.beginPath(); c.arc(cx, cy, R - 13 * u, 0, Math.PI * 2); c.stroke();
    c.save();
    const K2 = { cx: cx, cy: cy, u: K.u, bf: K.bf, S: S, color: K.color };
    arcText(c, K2, S.top, R - 40 * u, 30, { span: 2.6 });
    T(c, K2, S.center, cx, cy + 4 * u, 38, { maxW: R * 1.3, track: 1 });
    T(c, K2, S.bottom, cx, cy + 68 * u, 22, { maxW: R * 1.2, track: 3, weight: fontOf(S.font).weights[0] });
    c.restore();
    [0, 1, 2].forEach(function (i) {
      waveLine(c, 392 * u, 770 * u, 120 * u + i * 80 * u, 11 * u, 78 * u, 8 * u * K.bf);
    });
  }

  function drawStarBest(c, K) {
    const S = K.S, u = K.u, R = 286 * u;
    c.lineWidth = 9 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2.5 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R - 16 * u, 0, Math.PI * 2); c.stroke();
    if (String(S.top || "").trim()) T(c, K, S.top, K.cx, K.cy - 196 * u, 28, { maxW: 300, track: 4, weight: fontOf(S.font).weights[0] });
    [-108, 0, 108].forEach(function (dx, i) {
      const lift = i === 1 ? 22 * u : 0;
      starPath(c, K.cx + dx * u, K.cy - 116 * u - lift, 32 * u, 13.4 * u, 5);
      c.fill();
    });
    T(c, K, S.center, K.cx, K.cy + 14 * u, 104, { maxW: 330, track: 4 });
    T(c, K, S.bottom, K.cx, K.cy + 150 * u, 36, { maxW: 300, track: 5, weight: fontOf(S.font).weights[0] });
  }

  function drawRibbonBanner(c, K) {
    const S = K.S, u = K.u, R = 282 * u;
    c.lineWidth = 8 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 3 * u * K.bf;
    c.beginPath(); c.arc(K.cx, K.cy, R - 16 * u, 0, Math.PI * 2); c.stroke();
    arcText(c, K, S.top, R - 44 * u, 46, { span: 3.0 });
    T(c, K, S.center, K.cx, K.cy - 58 * u, 100, { maxW: 300, track: 4 });
    const bx0 = K.cx - 300 * u, bx1 = K.cx + 300 * u;
    const by0 = K.cy + 92 * u, by1 = K.cy + 172 * u;
    const notch = 26 * u;
    c.beginPath();
    c.moveTo(bx0 + notch, by0);
    c.lineTo(bx1 - notch, by0);
    c.lineTo(bx1, (by0 + by1) / 2);
    c.lineTo(bx1 - notch, by1);
    c.lineTo(bx0 + notch, by1);
    c.lineTo(bx0, (by0 + by1) / 2);
    c.closePath();
    c.fill();
    TO(c, K, S.bottom, K.cx, (by0 + by1) / 2 + 1 * u, 40, { maxW: 500, track: 5 });
  }

  function drawSignConfirm(c, K) {
    const S = K.S, u = K.u;
    const x0 = 66 * u, x1 = 520 * u, ly = K.cy + 58 * u;
    c.lineWidth = 4 * u * K.bf;
    c.beginPath(); c.moveTo(x0, ly); c.lineTo(x1, ly); c.stroke();
    c.lineWidth = 2 * u * K.bf;
    c.beginPath(); c.moveTo(x0, ly + 8 * u); c.lineTo(x1, ly + 8 * u); c.stroke();
    T(c, K, S.top, x0 + 2 * u, K.cy + 6 * u, 34, { align: "left", track: 4 });
    T(c, K, S.bottom, x0 + 2 * u, ly + 44 * u, 26, { align: "left", track: 2, weight: fontOf(S.font).weights[0] });
    const scx = 646 * u, scy = K.cy - 4 * u, R = 92 * u;
    c.lineWidth = 7 * u * K.bf;
    c.beginPath(); c.arc(scx, scy, R, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2.5 * u * K.bf;
    c.beginPath(); c.arc(scx, scy, R - 10 * u, 0, Math.PI * 2); c.stroke();
    T(c, K, S.center, scx, scy + 1 * u, 42, { maxW: R * 1.5, track: 2 });
  }

  /* 스타일 본체 → 회전 → 빈티지 질감 */
  function drawStampCore(c, S, st) {
    const u = (S.size || 100) / 100;
    const K = {
      w: st.w, h: st.h, cx: st.w / 2, cy: st.h / 2,
      u: u, color: S.color, S: S, st: st,
      bf: Math.max(0.3, Math.min(2.4, (S.borderW || 100) / 100))
    };
    c.strokeStyle = S.color;
    c.fillStyle = S.color;
    c.lineCap = "butt";
    c.lineJoin = "miter";
    const tilt = Number(S.tilt || 0);
    if (tilt) {
      c.save();
      c.translate(K.cx, K.cy);
      c.rotate((tilt * Math.PI) / 180);
      c.translate(-K.cx, -K.cy);
      st.draw(c, K);
      c.restore();
    } else {
      st.draw(c, K);
    }
    c.lineCap = "butt";
    c.lineJoin = "miter";
    c.setLineDash([]);
  }

  function drawStamp(c, S) {
    const st = stampStyle(S.style);
    drawStampCore(c, S, st);
    if (S.vintage) applyVintage(c, st.w, st.h);
  }

  /* ───────────────────────── 그리기: 배너 ───────────────────────── */
  function drawBanner(c, S) {
    const R = RATIOS[S.ratio] || RATIOS["16:9"];
    const W = R.w, H = R.h;

    if (S.bg !== "transparent") {
      c.fillStyle = S.bg;
      c.fillRect(0, 0, W, H);
    }

    const lines = [S.line1, S.line2].map((t) => String(t || "")).filter((t) => t.trim());
    const sub = String(S.sub || "").trim();
    const badge = S.badgeOn ? String(S.badgeText || "").trim() : "";

    const padX = W * 0.08;
    const maxW = W - padX * 2;
    let base = S.ratio === "16:9" ? H * 0.158
      : S.ratio === "9:16" ? W * 0.128
      : S.ratio === "1:1" ? W * 0.138
      : H * 0.265;
    base *= (S.scale || 100) / 100;

    let size = base;
    for (let g = 0; g < 20; g++) {
      c.font = fstr(S.weight, size, S.font);
      const widest = Math.max(1, ...lines.map((l) => trackedWidth(c, l, 0)));
      if (widest <= maxW || size <= 16) break;
      size = Math.max(16, size * Math.max(0.84, maxW / widest));
    }
    c.font = fstr(S.weight, size, S.font);

    const lead = size * 1.16;
    const subSize = Math.max(13, size * 0.3);
    const badgeSize = Math.max(12, size * 0.27);
    const badgeH = badge ? badgeSize * 1.78 : 0;
    const gapBadge = badge ? size * 0.42 : 0;
    const gapSub = sub ? size * 0.36 : 0;
    const blockH = badgeH + gapBadge + lines.length * lead + gapSub + (sub ? subSize * 1.3 : 0);

    let y = H / 2 - blockH / 2;
    const fg = S.fg;

    if (badge) {
      c.font = fstr(700, badgeSize, S.font);
      const tw = trackedWidth(c, badge, badgeSize * 0.12) + badgeSize * 1.6;
      const bh = badgeSize * 1.78;
      const bx = W / 2 - tw / 2;
      const dark = S.bg === "transparent" ? false : isDark(S.bg);
      const pillBg = dark ? "#F6F4EF" : "#14533E";
      const pillFg = dark ? "#1A1D1F" : "#FFFFFF";
      c.fillStyle = pillBg;
      roundRect(c, bx, y, tw, bh, 3);
      c.fill();
      paint(c, badge, W / 2, y + bh / 2 + badgeSize * 0.02, {
        tracking: badgeSize * 0.12, color: pillFg, strokeW: 0, align: "center"
      });
      y += bh + gapBadge;
    }

    if (lines.length) {
      c.font = fstr(S.weight, size, S.font);
      for (let i = 0; i < lines.length; i++) {
        paint(c, lines[i], W / 2, y + lead / 2, {
          tracking: 0, color: fg, strokeW: 0, align: "center"
        });
        y += lead;
      }
    }

    if (sub) {
      c.font = fstr(fontOf(S.font).weights[0], subSize, S.font);
      paint(c, sub, W / 2, y + gapSub + subSize * 0.62, {
        tracking: subSize * 0.02, color: hexToRgba(fg, 0.72), strokeW: 0, align: "center"
      });
    }
  }

  /* ───────────────────────── 뷰 · 렌더 ───────────────────────── */
  function viewInfo() {
    if (state.mode === "stamp") {
      const st = stampStyle(state.stamp.style);
      return { w: st.w, h: st.h, draw: drawStamp, state: state.stamp };
    }
    if (state.mode === "banner") {
      const R = RATIOS[state.banner.ratio] || RATIOS["16:9"];
      return { w: R.w, h: R.h, draw: drawBanner, state: state.banner };
    }
    return { w: LOGO_VIEW.w, h: LOGO_VIEW.h, draw: drawLogo, state: state.logo };
  }

  let lastDpr = 0;

  function render() {
    const v = viewInfo();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cs = getComputedStyle(canvasWrap);
    const availW = canvasWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = canvasWrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (availW <= 0 || availH <= 0) return;

    const fit = Math.min(availW / v.w, availH / v.h);
    const cssW = Math.max(24, Math.floor(v.w * fit));
    const cssH = Math.max(24, Math.floor(v.h * fit));

    cv.style.width = cssW + "px";
    cv.style.height = cssH + "px";
    const iw = Math.round(cssW * dpr), ih = Math.round(cssH * dpr);
    if (cv.width !== iw || cv.height !== ih) { cv.width = iw; cv.height = ih; }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform((iw / v.w), 0, 0, (ih / v.h), 0, 0);
    v.draw(ctx, v.state);

    lastDpr = dpr;
    updateMeta();
    ensureFonts();
  }

  /* 실제로 그리는 문구 기준으로 서체 파일을 확실히 불러온 뒤 다시 그린다.
     (Google Fonts 는 유니코드 서브셋이라, 문구가 바뀌면 새 조각을 받아야 한다) */
  const asked = new Set();
  function ensureFonts() {
    const S = viewInfo().state;
    let text = "";
    if (state.mode === "logo") text = (S.text || "") + (S.sub || "");
    else if (state.mode === "stamp") text = (S.top || "") + (S.center || "") + (S.bottom || "");
    else text = (S.line1 || "") + (S.line2 || "") + (S.sub || "") + (S.badgeOn ? (S.badgeText || "") : "") + "0123456789";
    text = text.replace(/\s+/g, "");
    if (!text) return;
    const f = fontOf(S.font);
    [S.weight, f.weights[0]].forEach(function (w) {
      const key = S.font + "|" + w + "|" + text;
      if (asked.has(key)) return;
      asked.add(key);
      if (!document.fonts || !document.fonts.load) return;
      document.fonts.load(w + " 48px \"" + f.name + "\"", text)
        .then(function () { render(); })
        .catch(function () {});
    });
  }

  function updateMeta() {
    const meta = $("#stageMeta");
    if (state.mode === "stamp") {
      const st = stampStyle(state.stamp.style);
      const sc = 1440 / Math.max(st.w, st.h);
      meta.textContent = Math.round(st.w * sc) + " × " + Math.round(st.h * sc) + " · 투명 PNG";
    } else if (state.mode === "banner") {
      const R = RATIOS[state.banner.ratio];
      meta.textContent = R.w + " × " + R.h + " · 실제 크기";
    } else meta.textContent = "투명 PNG · 2배 고해상도";

    $("#stageTitle").textContent = state.mode === "stamp"
      ? stampStyle(state.stamp.style).name + " · 투명 배경"
      : state.mode === "banner" ? (RATIOS[state.banner.ratio].label + " 미리보기")
      : "투명 배경 격자";
    $("#canvasBadge").textContent = (state.mode === "banner" && state.banner.bg !== "transparent") ? "PNG" : "PNG · ALPHA";
    canvasWrap.classList.toggle("is-solid", state.mode === "banner" && state.banner.bg !== "transparent");
  }

  /* ───────────────────────── 내보내기 ───────────────────────── */
  function alphaBounds(c, w, h) {
    const d = c.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (d[row + x * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    return { x0: x0, y0: y0, x1: x1 + 1, y1: y1 + 1 };
  }

  function renderOffscreen(drawFn, S, w, h, scale) {
    const cw = Math.round(w * scale), chh = Math.round(h * scale);
    const off = document.createElement("canvas");
    off.width = cw; off.height = chh;
    const c = off.getContext("2d");
    c.setTransform(scale, 0, 0, scale, 0, 0);
    drawFn(c, S);
    return off;
  }

  function hasContent() {
    if (state.mode === "logo") return !!(state.logo.text || "").trim();
    if (state.mode === "stamp") {
      const S = state.stamp;
      return !!(String(S.center || "").trim() || String(S.top || "").trim() || String(S.bottom || "").trim());
    }
    return !!(state.banner.line1 || state.banner.line2 || "").trim();
  }

  function slug(s) {
    return String(s || "").replace(/[\s/\\:*?"<>|\n]+/g, "").slice(0, 14) || "작업";
  }

  function savePng() {
    if (!hasContent()) { toast("문구를 먼저 입력해 주세요."); return; }
    let canvas, name, label;

    if (state.mode === "logo") {
      const S = state.logo;
      const scale = 2;
      const off = renderOffscreen(drawLogo, S, LOGO_VIEW.w, LOGO_VIEW.h, scale);
      const c2 = off.getContext("2d");
      const box = alphaBounds(c2, off.width, off.height) || { x0: 0, y0: 0, x1: off.width, y1: off.height };
      const pad = 26 * scale;
      const x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad);
      const x1 = Math.min(off.width, box.x1 + pad), y1 = Math.min(off.height, box.y1 + pad);
      const bw = x1 - x0, bh = y1 - y0;
      canvas = document.createElement("canvas");
      canvas.width = bw; canvas.height = bh;
      canvas.getContext("2d").drawImage(off, x0, y0, bw, bh, 0, 0, bw, bh);
      name = "글씨스튜디오_로고_" + slug(S.text.split("\n")[0]) + ".png";
      label = "투명 PNG · " + bw + " × " + bh;
    } else if (state.mode === "stamp") {
      const S = state.stamp;
      const st = stampStyle(S.style);
      const scale = 1440 / Math.max(st.w, st.h);
      canvas = renderOffscreen(drawStamp, S, st.w, st.h, scale);
      name = "글씨스튜디오_도장_" + slug(st.name) + "_" + slug(S.center || S.top || S.bottom) + ".png";
      label = "투명 PNG · " + canvas.width + " × " + canvas.height;
    } else {
      const S = state.banner;
      const R = RATIOS[S.ratio];
      canvas = renderOffscreen(drawBanner, S, R.w, R.h, 1);
      name = "글씨스튜디오_썸네일_" + R.w + "x" + R.h + "_" + slug(S.line1) + ".png";
      label = "PNG · " + R.w + " × " + R.h;
    }

    canvas.toBlob(function (blob) {
      if (!blob) { toast("이미지 저장에 실패했습니다. 다시 시도해 주세요."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast("저장했습니다 · " + label);
      window.__lastExport = { name: name, w: canvas.width, h: canvas.height, bytes: blob.size };
    }, "image/png");
  }

  /* ───────────────────────── 토스트 ───────────────────────── */
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2600);
  }

  /* ───────────────────────── 폰트 선택 UI ───────────────────────── */
  function fillFontSelect(sel) {
    const groups = {};
    FS.list.forEach(function (f) {
      (groups[f.cat] = groups[f.cat] || []).push(f);
    });
    sel.innerHTML = "";
    Object.keys(groups).forEach(function (cat) {
      const og = document.createElement("optgroup");
      og.label = cat;
      groups[cat].forEach(function (f) {
        const o = document.createElement("option");
        o.value = f.id;
        o.textContent = f.label + " · " + f.name;
        o.style.fontFamily = "'" + f.name + "'";
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
  }

  function pickWeight(fontId, w) {
    const f = fontOf(fontId);
    if (f.weights.indexOf(w) >= 0) return w;
    return f.weights.reduce(function (a, b) { return Math.abs(b - w) < Math.abs(a - w) ? b : a; }, f.weights[0]);
  }

  function fillWeightSelect(sel, fontId, current) {
    const f = fontOf(fontId);
    sel.innerHTML = "";
    f.weights.forEach(function (w) {
      const o = document.createElement("option");
      o.value = String(w);
      o.textContent = String(w);
      sel.appendChild(o);
    });
    const pick = f.weights.indexOf(current) >= 0 ? current : f.default;
    sel.value = String(pick);
    return pick;
  }

  /* ───────────────────────── 상태 → UI ───────────────────────── */
  function applyMode(mode) {
    state.mode = mode;
    $$(".tab").forEach(function (t) {
      const on = t.dataset.mode === mode;
      t.classList.toggle("is-on", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    $("#panelLogo").hidden = mode !== "logo";
    $("#panelStamp").hidden = mode !== "stamp";
    $("#panelBanner").hidden = mode !== "banner";
    $("#panelLogo").classList.toggle("is-on", mode === "logo");

    $("#modeHint").textContent = mode === "logo" ? "투명 배경 · 2배 고해상도 PNG"
      : mode === "stamp" ? "도장 20종 · 투명 PNG 1440"
      : "실제 픽셀 크기로 저장";
    render();
  }

  function syncUI() {
    const L = state.logo, T = state.stamp, B = state.banner;

    $("#logoText").value = L.text;
    $("#logoSub").value = L.sub;
    $("#logoFont").value = L.font;
    // 프리셋이 서체를 바꾸면 굵기 목록도 그 서체 것으로 다시 깔아야 한다
    L.weight = fillWeightSelect($("#logoWeight"), L.font, L.weight);
    $("#logoSize").value = L.size;
    $("#logoTrack").value = L.tracking;
    $("#logoLead").value = L.leading;
    $("#logoColor").value = L.color;
    $("#logoStrokeW").value = L.strokeW;
    $("#logoStrokeColor").value = L.strokeColor;
    $("#logoShadow").value = L.shadow;
    $("#logoShadowColor").value = L.shadowColor;

    $("#stampTop").value = T.top;
    $("#stampCenter").value = T.center;
    $("#stampBottom").value = T.bottom;
    $("#stampFont").value = T.font;
    T.weight = fillWeightSelect($("#stampWeight"), T.font, T.weight);
    $("#stampSize").value = T.size;
    $("#stampBorderW").value = T.borderW == null ? 100 : T.borderW;
    $("#stampTilt").value = T.tilt == null ? 0 : T.tilt;
    $("#stampColor").value = T.color;
    $("#stampVintage").checked = !!T.vintage;
    $("#stampSignFirst").checked = T.signFirst !== false;

    $("#banLine1").value = B.line1;
    $("#banLine2").value = B.line2;
    $("#banSub").value = B.sub;
    $("#badgeOn").checked = !!B.badgeOn;
    $("#badgeText").value = B.badgeText;
    $("#banFont").value = B.font;
    B.weight = fillWeightSelect($("#banWeight"), B.font, B.weight);
    $("#banScale").value = B.scale;
    $("#bannerBg").value = B.bg === "transparent" ? "#F6F4EF" : B.bg;
    $("#bannerFg").value = B.fg;
    $$("#ratioGrid .ratio").forEach(function (b) { b.classList.toggle("is-on", b.dataset.ratio === B.ratio); });

    markSwatch("logoColor", L.color);
    markSwatch("stampColor", T.color);
    markSwatch("bannerBg", B.bg);
    markSwatch("bannerFg", B.fg);

    syncStampUI();
    updateOutputs();
  }

  function markSwatch(target, color) {
    $$('.swatches[data-target="' + target + '"] .sw').forEach(function (b) {
      if (b.classList.contains("sw-pick")) return;
      b.classList.toggle("is-on", (b.dataset.color || "").toLowerCase() === String(color).toLowerCase());
    });
  }

  function updateOutputs() {
    const out = (k, v) => { const el = $('[data-out="' + k + '"]'); if (el) el.textContent = v; };
    out("logoSize", state.logo.size + " px");
    out("logoTrack", (state.logo.tracking > 0 ? "+" : "") + Number(state.logo.tracking).toFixed(1) + " px");
    out("logoLead", Number(state.logo.leading).toFixed(2) + " 배");
    out("logoStrokeW", state.logo.strokeW > 0 ? state.logo.strokeW + " px" : "없음");
    out("logoShadow", state.logo.shadow > 0 ? state.logo.shadow + " %" : "없음");
    out("stampSize", state.stamp.size + " %");
    out("stampBorder", (state.stamp.borderW == null ? 100 : state.stamp.borderW) + " %");
    out("stampTilt", (state.stamp.tilt > 0 ? "+" : "") + Number(state.stamp.tilt || 0) + " 도");
    out("banScale", state.banner.scale + " %");
  }

  /* ───────────────────────── 도장 스타일 그리드 ───────────────────────── */
  let stampCat = "all";

  function buildStampGrid() {
    const cats = $("#stampCats");
    cats.innerHTML = "";
    STAMP_CATS.forEach(function (c) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (c.id === stampCat ? " is-on" : "");
      b.dataset.cat = c.id;
      b.textContent = c.label;
      b.addEventListener("click", function () { stampCat = c.id; filterStampGrid(); });
      cats.appendChild(b);
    });

    const grid = $("#stampGrid");
    grid.innerHTML = "";
    STAMP_STYLES.forEach(function (st) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "stamp-card";
      b.dataset.style = st.id;
      b.title = st.name;
      const cv2 = document.createElement("canvas");
      const lb = document.createElement("b");
      lb.textContent = st.name;
      b.appendChild(cv2);
      b.appendChild(lb);
      b.addEventListener("click", function () { pickStyle(st.id); });
      grid.appendChild(b);
    });
    filterStampGrid();
  }

  function filterStampGrid() {
    $$("#stampCats .chip").forEach(function (b) { b.classList.toggle("is-on", b.dataset.cat === stampCat); });
    $$("#stampGrid .stamp-card").forEach(function (card) {
      const st = stampStyle(card.dataset.style);
      card.hidden = !(stampCat === "all" || st.cat === stampCat);
    });
    renderStampThumbs();
  }

  /* 카드마다 그 스타일의 기본 문구로 작은 미리보기를 그린다 (지금 고른 잉크색 반영) */
  function renderStampThumbs() {
    const S = state.stamp;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    $$("#stampGrid .stamp-card").forEach(function (card) {
      if (card.hidden) return;
      const st = stampStyle(card.dataset.style);
      const cv2 = card.querySelector("canvas");
      const cw = 62, chh = 42;
      const iw = Math.round(cw * dpr), ih = Math.round(chh * dpr);
      if (cv2.width !== iw || cv2.height !== ih) { cv2.width = iw; cv2.height = ih; }
      const c = cv2.getContext("2d");
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv2.width, cv2.height);
      const k = Math.min((cw - 8) / st.w, (chh - 8) / st.h) * dpr;
      c.setTransform(k, 0, 0, k, (iw - st.w * k) / 2, (ih - st.h * k) / 2);
      drawStampCore(c, {
        style: st.id,
        top: st.sample.top, center: st.sample.center, bottom: st.sample.bottom,
        font: st.font || S.font, weight: S.weight, size: 100, color: S.color,
        borderW: S.borderW == null ? 100 : S.borderW, tilt: st.tilt || 0,
        symbol: st.symbol || S.symbol, signFirst: S.signFirst, vintage: false
      }, st);
    });
  }

  function warmStampThumbFonts() {
    if (!document.fonts || !document.fonts.load) return;
    const f = fontOf(state.stamp.font);
    const sample = STAMP_STYLES.map(function (s) { return s.sample.top + s.sample.center + s.sample.bottom; }).join("");
    Promise.all([state.stamp.weight, f.weights[0]].map(function (w) {
      return document.fonts.load(w + " 32px \"" + f.name + "\"", sample).catch(function () {});
    })).then(renderStampThumbs).catch(function () {});
  }

  function pickStyle(id) {
    const S = state.stamp;
    const prev = stampStyle(S.style);
    const pristine = S.top === prev.sample.top && S.center === prev.sample.center &&
      S.bottom === prev.sample.bottom && (!prev.font || S.font === prev.font) &&
      Number(S.tilt || 0) === Number(prev.tilt || 0);
    S.style = id;
    const st = stampStyle(id);
    if (pristine) {
      S.top = st.sample.top;
      S.center = st.sample.center;
      S.bottom = st.sample.bottom;
      if (st.font) S.font = st.font;
      S.tilt = st.tilt || 0;
      if (st.symbol) S.symbol = st.symbol;
    }
    syncUI();
    render();
    renderStampThumbs();
    warmStampThumbFonts();
    toast(st.name + " 스타일로 바꿨습니다.");
  }

  /* 스타일마다 입력칸 이름이 다르므로 라벨·표시를 바꾸고 선택 카드를 표시한다 */
  function syncStampUI() {
    const S = state.stamp;
    const st = stampStyle(S.style);
    ["Top", "Center", "Bottom"].forEach(function (Nm) {
      const k = Nm.toLowerCase();
      const f = st.fields[k];
      const wrap = $("#fStamp" + Nm);
      const inp = $("#stamp" + Nm);
      const lab = $("#labStamp" + Nm);
      if (wrap) wrap.hidden = !f;
      if (!f) return;
      if (lab) lab.innerHTML = f.label + (f.hint ? ' <span class="lab-hint">' + f.hint + "</span>" : "");
      if (inp) inp.value = S[k];
    });
    $("#fStampSymbol").hidden = st.id !== "craft-symbol";
    $("#fStampSignFirst").hidden = st.id !== "approval-3col";
    $$("#stampSymbol .seg-btn").forEach(function (b) { b.classList.toggle("is-on", b.dataset.symbol === (S.symbol || "bean")); });
    $$("#stampGrid .stamp-card").forEach(function (card) { card.classList.toggle("is-on", card.dataset.style === S.style); });
    const nm = $("#stampStyleName");
    if (nm) nm.textContent = st.name;
  }

  /* ───────────────────────── 이벤트 ───────────────────────── */
  function bindRange(id, path, after) {
    const el = $("#" + id);
    el.addEventListener("input", function () {
      setPath(path, parseFloat(el.value));
      updateOutputs();
      render();
      if (after) after();
    });
  }

  function setPath(path, val) {
    const [a, b] = path.split(".");
    state[a][b] = val;
  }

  function onInput(id, path, transform) {
    const el = $("#" + id);
    el.addEventListener("input", function () {
      setPath(path, transform ? transform(el.value) : el.value);
      render();
    });
  }

  /* 프리셋을 불러오면 state 하위 객체가 새로 만들어지므로, 참조를 잡아 두지 않고
     매번 state[group] 을 통해 읽고 쓴다. */
  function bindFontPair(fontSel, weightSel, group) {
    fontSel.addEventListener("change", function () {
      const o = state[group];
      o.font = fontSel.value;
      o.weight = fillWeightSelect(weightSel, o.font, o.weight);
      FS.loadFont(fontOf(o.font), o.weight).then(render);
      render();
    });
    weightSel.addEventListener("change", function () {
      const o = state[group];
      o.weight = parseInt(weightSel.value, 10);
      FS.loadFont(fontOf(o.font), o.weight).then(render);
      render();
    });
  }

  function bindSwatches(target, group, key, onPick) {
    $$('.swatches[data-target="' + target + '"] .sw').forEach(function (b) {
      if (b.classList.contains("sw-pick")) return;
      b.addEventListener("click", function () {
        const o = state[group];
        o[key] = b.dataset.color;
        markSwatch(target, o[key]);
        const pick = $("#" + target);
        if (pick && o[key] !== "transparent") pick.value = o[key];
        if (onPick) onPick(o[key]);
        render();
      });
    });
  }

  function init() {
    $("#fontCount").textContent = FS.list.length;
    $("#licCount").textContent = FS.list.length;

    ["#logoFont", "#stampFont", "#banFont"].forEach(function (id) { fillFontSelect($(id)); });

    fillWeightSelect($("#logoWeight"), state.logo.font, state.logo.weight);
    fillWeightSelect($("#stampWeight"), state.stamp.font, state.stamp.weight);
    fillWeightSelect($("#banWeight"), state.banner.font, state.banner.weight);
    state.logo.weight = parseInt($("#logoWeight").value, 10);
    state.stamp.weight = parseInt($("#stampWeight").value, 10);
    state.banner.weight = parseInt($("#banWeight").value, 10);

    // 모드
    $$(".tab").forEach(function (t) {
      t.addEventListener("click", function () { applyMode(t.dataset.mode); });
    });

    // 로고 입력
    onInput("logoText", "logo.text");
    onInput("logoSub", "logo.sub");
    bindRange("logoSize", "logo.size");
    bindRange("logoTrack", "logo.tracking");
    bindRange("logoLead", "logo.leading");
    bindRange("logoStrokeW", "logo.strokeW");
    bindRange("logoShadow", "logo.shadow");
    bindFontPair($("#logoFont"), $("#logoWeight"), "logo");

    bindSwatches("logoColor", "logo", "color");
    $("#logoColor").addEventListener("input", function () {
      state.logo.color = $("#logoColor").value; markSwatch("logoColor", state.logo.color); render();
    });
    $("#logoStrokeColor").addEventListener("input", function () {
      state.logo.strokeColor = $("#logoStrokeColor").value; render();
    });
    $("#logoShadowColor").addEventListener("input", function () {
      state.logo.shadowColor = $("#logoShadowColor").value; render();
    });

    // 도장 입력
    onInput("stampTop", "stamp.top");
    onInput("stampCenter", "stamp.center");
    onInput("stampBottom", "stamp.bottom");
    bindRange("stampSize", "stamp.size");
    bindRange("stampBorderW", "stamp.borderW", renderStampThumbs);
    bindRange("stampTilt", "stamp.tilt");
    bindFontPair($("#stampFont"), $("#stampWeight"), "stamp");
    bindSwatches("stampColor", "stamp", "color");
    $("#stampColor").addEventListener("input", function () {
      state.stamp.color = $("#stampColor").value; markSwatch("stampColor", state.stamp.color); render(); renderStampThumbs();
    });
    $$("#stampSymbol .seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        state.stamp.symbol = b.dataset.symbol;
        syncStampUI(); render();
      });
    });
    $("#stampSignFirst").addEventListener("change", function () {
      state.stamp.signFirst = $("#stampSignFirst").checked;
      render();
    });
    $("#stampFont").addEventListener("change", warmStampThumbFonts);
    $("#stampWeight").addEventListener("change", renderStampThumbs);
    $("#stampVintage").addEventListener("change", function () {
      state.stamp.vintage = $("#stampVintage").checked; render();
    });
    buildStampGrid();
    warmStampThumbFonts();

    // 배너 입력
    onInput("banLine1", "banner.line1");
    onInput("banLine2", "banner.line2");
    onInput("banSub", "banner.sub");
    onInput("badgeText", "banner.badgeText");
    bindRange("banScale", "banner.scale");
    bindFontPair($("#banFont"), $("#banWeight"), "banner");
    $("#badgeOn").addEventListener("change", function () {
      state.banner.badgeOn = $("#badgeOn").checked; render();
    });
    $$("#ratioGrid .ratio").forEach(function (b) {
      b.addEventListener("click", function () {
        state.banner.ratio = b.dataset.ratio;
        $$("#ratioGrid .ratio").forEach(function (x) { x.classList.toggle("is-on", x === b); });
        render();
      });
    });
    bindSwatches("bannerBg", "banner", "bg", function (bg) {
      if (bg === "transparent") return;
      const fg = state.banner.fg;
      if (isDark(bg) && fg.toLowerCase() === "#1a1d1f") {
        state.banner.fg = "#FFFFFF"; markSwatch("bannerFg", "#FFFFFF"); $("#bannerFg").value = "#FFFFFF";
      } else if (!isDark(bg) && fg.toLowerCase() === "#ffffff") {
        state.banner.fg = "#1A1D1F"; markSwatch("bannerFg", "#1A1D1F"); $("#bannerFg").value = "#1A1D1F";
      }
    });
    bindSwatches("bannerFg", "banner", "fg");
    $("#bannerBg").addEventListener("input", function () {
      state.banner.bg = $("#bannerBg").value; markSwatch("bannerBg", state.banner.bg); render();
    });
    $("#bannerFg").addEventListener("input", function () {
      state.banner.fg = $("#bannerFg").value; markSwatch("bannerFg", state.banner.fg); render();
    });

    // 저장
    $("#btnSave").addEventListener("click", savePng);

    // 프리셋
    $$(".preset").forEach(function (b) {
      b.addEventListener("click", function () { applyPreset(b.dataset.preset); });
    });

    // 다이얼로그
    $$("[data-close]").forEach(function (b) {
      b.addEventListener("click", function () { b.closest("dialog").close(); });
    });
    $$("dialog").forEach(function (d) {
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    });

    $("#btnLicense").addEventListener("click", openLicense);
    $("#btnStoreList").addEventListener("click", function () { renderStore(); $("#dlgStore").showModal(); });
    $("#btnStoreSave").addEventListener("click", openSave);
    $("#btnStoreConfirm").addEventListener("click", confirmSave);

    // 크기
    if (window.ResizeObserver) new ResizeObserver(function () { render(); }).observe(canvasWrap);
    window.addEventListener("resize", render);
    window.addEventListener("orientationchange", function () { setTimeout(render, 120); });

    syncUI();
    applyMode(state.mode);
    renderStore();
    FS.loadAll().then(function () {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
      render();
    });
    FS.onReady(render);
  }

  /* ───────────────────────── 프리셋 ───────────────────────── */
  function applyPreset(key) {
    if (key === "logo") {
      state.logo = Object.assign(clone(DEFAULT.logo), {
        text: "카페 밤순이", sub: "ROASTERY & BAKERY", font: "pretendard", weight: 800,
        size: 104, tracking: 1, color: "#14533E"
      });
      applyMode("logo"); syncUI(); toast("모던 매장 로고 예시를 불러왔습니다.");
    } else if (key === "stamp") {
      state.stamp = Object.assign(clone(DEFAULT.stamp), {
        style: "circle-double", top: "다모아잡 · 수제과일청", center: "인증", bottom: "2026", color: "#B43E30"
      });
      applyMode("stamp"); syncUI(); renderStampThumbs(); toast("원형 인증 도장 예시를 불러왔습니다.");
    } else if (key === "stamp-corp") {
      state.stamp = Object.assign(clone(DEFAULT.stamp), {
        style: "corporate", top: "주식회사 다모아잡", center: "", bottom: "대표 김정기",
        font: "nanum-myeongjo", weight: 800, color: "#B43E30", borderW: 112, tilt: 0
      });
      applyMode("stamp"); syncUI(); renderStampThumbs(); toast("법인 직인 예시를 불러왔습니다.");
    } else if (key === "stamp-inspect") {
      state.stamp = Object.assign(clone(DEFAULT.stamp), {
        style: "tilted-inspect", top: "QUALITY CHECK", center: "검수완료", bottom: "2026. 12. 12",
        font: "pretendard", weight: 900, color: "#1F3A5F", borderW: 100, tilt: -12
      });
      applyMode("stamp"); syncUI(); renderStampThumbs(); toast("검수 완료 스탬프 예시를 불러왔습니다.");
    } else {
      state.banner = Object.assign(clone(DEFAULT.banner), {
        ratio: "9:16", bg: "#14533E", fg: "#F6F4EF", badgeOn: true, badgeText: "글씨스튜디오",
        line1: "노란 칸만", line2: "채우면 끝", sub: "실무 엑셀 5종 세트"
      });
      applyMode("banner"); syncUI(); toast("쇼츠 썸네일 예시를 불러왔습니다.");
    }
    render();
  }

  /* ───────────────────────── 라이선스 ───────────────────────── */
  function openLicense() {
    const t = $("#licTable");
    if (!t.dataset.built) {
      let html = "<thead><tr><th>서체</th><th>분류</th><th>라이선스</th></tr></thead><tbody>";
      FS.list.forEach(function (f) {
        const lic = f.google ? "Google Fonts · OFL" : "무료 배포 · 상업용";
        html += "<tr><td>" + f.label + "</td><td>" + f.cat + "</td><td>" + lic + "</td></tr>";
      });
      t.innerHTML = html + "</tbody>";
      t.dataset.built = "1";
    }
    $("#dlgLicense").showModal();
  }

  /* ───────────────────────── 보관함 ───────────────────────── */
  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function writeStore(arr) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(arr)); return true; }
    catch (e) { toast("브라우저 저장 공간이 가득 찼습니다. 오래된 작업을 지워 주세요."); return false; }
  }

  function whenText(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, "0");
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function renderStore() {
    const arr = readStore();
    $("#storeCount").textContent = arr.length;

    [["#storeList", "#storeEmpty"], ["#storeListDlg", "#storeEmptyDlg"]].forEach(function (pair) {
      const list = $(pair[0]), empty = $(pair[1]);
      list.innerHTML = "";
      empty.style.display = arr.length ? "none" : "block";
      arr.forEach(function (item) {
        const li = document.createElement("li");
        li.className = "store-item";
        const nm = document.createElement("span");
        nm.className = "s-name";
        nm.textContent = item.name;
        const mt = document.createElement("span");
        mt.className = "s-meta";
        mt.textContent = (item.mode === "logo" ? "로고" : item.mode === "stamp" ? "도장" : "배너") + " · " + whenText(item.ts);
        const load = document.createElement("button");
        load.className = "s-btn";
        load.type = "button";
        load.textContent = "불러오기";
        load.dataset.load = item.id;
        const del = document.createElement("button");
        del.className = "s-btn del";
        del.type = "button";
        del.textContent = "삭제";
        del.dataset.del = item.id;
        li.appendChild(nm); li.appendChild(mt); li.appendChild(load); li.appendChild(del);
        list.appendChild(li);
      });
    });
  }

  function openSave() {
    const base = state.mode === "logo" ? state.logo.text.split("\n")[0]
      : state.mode === "stamp" ? (state.stamp.center || state.stamp.top)
      : (state.banner.line1 + " " + state.banner.line2);
    $("#saveName").value = (base || "내 작업").trim().slice(0, 40);
    $("#dlgSave").showModal();
    setTimeout(function () { $("#saveName").focus(); $("#saveName").select(); }, 60);
  }

  function confirmSave() {
    const name = ($("#saveName").value || "").trim() || "내 작업";
    const arr = readStore();
    arr.unshift({ id: "w" + Date.now().toString(36), name: name, ts: Date.now(), mode: state.mode, state: clone(state) });
    if (writeStore(arr.slice(0, 60))) {
      $("#dlgSave").close();
      renderStore();
      toast("보관함에 저장했습니다 · " + name);
    }
  }

  function loadWork(id) {
    const arr = readStore();
    const item = arr.find(function (x) { return x.id === id; });
    if (!item) return;
    Object.keys(DEFAULT).forEach(function (k) {
      if (k === "mode") return;
      state[k] = Object.assign(clone(DEFAULT[k]), item.state[k] || {});
    });
    applyMode(item.state.mode || "logo");
    syncUI();
    if ($("#dlgStore").open) $("#dlgStore").close();
    toast("불러왔습니다 · " + item.name);
  }

  function askDelete(id) {
    const arr = readStore();
    const item = arr.find(function (x) { return x.id === id; });
    if (!item) return;
    $("#confirmText").textContent = '"' + item.name + '" 작업을 보관함에서 삭제합니다. 되돌릴 수 없습니다.';
    const dlg = $("#dlgConfirm");
    $("#btnConfirmYes").onclick = function () {
      writeStore(readStore().filter(function (x) { return x.id !== id; }));
      dlg.close();
      renderStore();
      toast("삭제했습니다.");
    };
    dlg.showModal();
  }

  document.addEventListener("click", function (e) {
    const load = e.target.closest("[data-load]");
    if (load) { loadWork(load.dataset.load); return; }
    const del = e.target.closest("[data-del]");
    if (del) { askDelete(del.dataset.del); }
  });

  /* ───────────────────────── 시작 ───────────────────────── */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();

  // 테스트·검수용 훅
  window.__fontStudio = {
    state: state,
    render: render,
    savePng: savePng,
    applyPreset: applyPreset,
    applyMode: applyMode,
    loadWork: loadWork,
    styles: STAMP_STYLES,
    pickStyle: pickStyle,
    stampStyle: stampStyle
  };
})();
