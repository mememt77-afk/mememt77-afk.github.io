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
  const STAMP_VIEW = { w: 720, h: 720 };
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
      shape: "circle",
      ring: "double",
      top: "다모아잡 · 수제과일청",
      center: "인증",
      bottom: "2026",
      font: "nanum-myeongjo",
      weight: 800,
      size: 100,
      color: "#B43E30",
      vintage: true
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
    let x = o.align === "left" ? cx : cx - total / 2;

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

  function drawStamp(c, S) {
    const W = STAMP_VIEW.w, H = STAMP_VIEW.h, cx = W / 2, cy = H / 2;
    const u = S.size / 100;
    const color = S.color;

    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineCap = "butt";

    if (S.shape === "circle") {
      const R = 286;
      c.lineWidth = 11;
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
      if (S.ring === "double") {
        c.lineWidth = 4.5;
        c.beginPath(); c.arc(cx, cy, R - 20, 0, Math.PI * 2); c.stroke();
      }

      // 상단 아치 문구
      const topText = String(S.top || "").trim();
      let arch = 50 * u;
      if (topText) {
        for (let g = 0; g < 18; g++) {
          c.font = fstr(S.weight, arch, S.font);
          const chars = Array.from(topText);
          let wsum = 0;
          chars.forEach((ch) => { wsum += c.measureText(ch).width + 3 * u; });
          const Rarc = R - 34 - arch * 0.52;
          if (wsum / Rarc <= 3.35 || arch <= 16) break;
          arch *= 0.9;
        }
        c.font = fstr(S.weight, arch, S.font);
        const Ra = R - 34 - arch * 0.52;
        const chars = Array.from(topText);
        const gapA = 3 * u;
        const widths = chars.map((ch) => c.measureText(ch).width);
        const totalArc = (widths.reduce((a, b) => a + b, 0) + gapA * Math.max(0, chars.length - 1)) / Ra;
        let acc = -totalArc / 2;
        c.textAlign = "center";
        c.textBaseline = "middle";
        for (let i = 0; i < chars.length; i++) {
          const a = -Math.PI / 2 + acc + widths[i] / Ra / 2;
          c.save();
          c.translate(cx + Ra * Math.cos(a), cy + Ra * Math.sin(a));
          c.rotate(a + Math.PI / 2);
          c.fillText(chars[i], 0, 0);
          c.restore();
          acc += (widths[i] + gapA) / Ra;
        }
      }

      // 중앙 문구
      const center = String(S.center || "").trim();
      if (center) {
        let cs = 118 * u;
        const maxW = 320;
        for (let g = 0; g < 12; g++) {
          c.font = fstr(S.weight, cs, S.font);
          if (trackedWidth(c, center, 6 * u) <= maxW || cs <= 20) break;
          cs *= 0.9;
        }
        c.font = fstr(S.weight, cs, S.font);
        paint(c, center, cx, cy + (S.ring === "double" ? -2 : 0), {
          tracking: 6 * u, color: color, strokeW: 0, align: "center"
        });
      }

      // 하단 연도 · 날짜
      const bottom = String(S.bottom || "").trim();
      if (bottom) {
        let bs = 46 * u;
        c.font = fstr(fontOf(S.font).weights[0], bs, S.font);
        if (trackedWidth(c, bottom, 3 * u) > 300) {
          bs *= 300 / trackedWidth(c, bottom, 3 * u);
          c.font = fstr(fontOf(S.font).weights[0], bs, S.font);
        }
        paint(c, bottom, cx, cy + 128 + 26 * u, {
          tracking: 5 * u, color: color, strokeW: 0, align: "center"
        });
      }
    } else {
      // 사각 낙관
      const half = 232;
      c.lineWidth = 13;
      roundRect(c, cx - half, cy - half, half * 2, half * 2, 12); c.stroke();
      c.lineWidth = 4;
      roundRect(c, cx - half + 20, cy - half + 20, (half - 20) * 2, (half - 20) * 2, 4); c.stroke();

      const topText = String(S.top || "").trim();
      if (topText) {
        let ts = 30 * u;
        c.font = fstr(fontOf(S.font).weights[0], ts, S.font);
        const avail = half * 2 - 76;
        let w = trackedWidth(c, topText, 1.5 * u);
        if (w > avail) {
          ts *= avail / w;
          c.font = fstr(fontOf(S.font).weights[0], ts, S.font);
        }
        paint(c, topText, cx, cy - half + 48, {
          tracking: 1.5 * u, color: color, strokeW: 0, align: "center"
        });
      }

      const center = String(S.center || "").trim();
      if (center) {
        const chars = Array.from(center).slice(0, 4);
        const cs = 100 * u;
        const step = cs * 1.06;
        const startY = cy - ((chars.length - 1) * step) / 2 + (topText ? step * 0.1 : 0);
        c.font = fstr(S.weight, cs, S.font);
        c.textAlign = "center";
        c.textBaseline = "middle";
        chars.forEach((ch, i) => c.fillText(ch, cx, startY + i * step));
      }

      const bottom = String(S.bottom || "").trim();
      if (bottom) {
        let bs = 30 * u;
        c.font = fstr(fontOf(S.font).weights[0], bs, S.font);
        const avail = half * 2 - 76;
        let w = trackedWidth(c, bottom, 1.5 * u);
        if (w > avail) {
          bs *= avail / w;
          c.font = fstr(fontOf(S.font).weights[0], bs, S.font);
        }
        paint(c, bottom, cx, cy + half - 54, {
          tracking: 1.5 * u, color: color, strokeW: 0, align: "center"
        });
      }
    }

    if (S.vintage) applyVintage(c, W, H);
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
    if (state.mode === "stamp") return { w: STAMP_VIEW.w, h: STAMP_VIEW.h, draw: drawStamp, state: state.stamp };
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
    if (state.mode === "stamp") meta.textContent = "1440 × 1440 · 2배";
    else if (state.mode === "banner") {
      const R = RATIOS[state.banner.ratio];
      meta.textContent = R.w + " × " + R.h + " · 실제 크기";
    } else meta.textContent = "투명 PNG · 2배 고해상도";

    $("#stageTitle").textContent = state.mode === "stamp" ? "도장 미리보기 · 투명 배경"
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
    if (state.mode === "stamp") return !!(state.stamp.center || state.stamp.top || "").trim();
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
      canvas = renderOffscreen(drawStamp, S, STAMP_VIEW.w, STAMP_VIEW.h, 2);
      name = "글씨스튜디오_도장_" + slug(S.center || S.top) + ".png";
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
      : mode === "stamp" ? "투명 배경 · 1440 × 1440 PNG"
      : "실제 픽셀 크기로 저장";
    render();
  }

  function syncUI() {
    const L = state.logo, T = state.stamp, B = state.banner;

    $("#logoText").value = L.text;
    $("#logoSub").value = L.sub;
    $("#logoFont").value = L.font;
    L.weight = pickWeight(L.font, L.weight);
    $("#logoWeight").value = String(L.weight);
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
    T.weight = pickWeight(T.font, T.weight);
    $("#stampWeight").value = String(T.weight);
    $("#stampSize").value = T.size;
    $("#stampColor").value = T.color;
    $("#stampVintage").checked = !!T.vintage;
    $$("#stampShape .seg-btn").forEach(function (b) { b.classList.toggle("is-on", b.dataset.shape === T.shape); });
    $$("#stampRing .seg-btn").forEach(function (b) { b.classList.toggle("is-on", b.dataset.ring === T.ring); });
    $$("#stampRing .seg-btn").forEach(function (b) { b.disabled = T.shape !== "circle"; });

    $("#banLine1").value = B.line1;
    $("#banLine2").value = B.line2;
    $("#banSub").value = B.sub;
    $("#badgeOn").checked = !!B.badgeOn;
    $("#badgeText").value = B.badgeText;
    $("#banFont").value = B.font;
    B.weight = pickWeight(B.font, B.weight);
    $("#banWeight").value = String(B.weight);
    $("#banScale").value = B.scale;
    $("#bannerBg").value = B.bg === "transparent" ? "#F6F4EF" : B.bg;
    $("#bannerFg").value = B.fg;
    $$("#ratioGrid .ratio").forEach(function (b) { b.classList.toggle("is-on", b.dataset.ratio === B.ratio); });

    markSwatch("logoColor", L.color);
    markSwatch("stampColor", T.color);
    markSwatch("bannerBg", B.bg);
    markSwatch("bannerFg", B.fg);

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
    out("banScale", state.banner.scale + " %");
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
    bindFontPair($("#stampFont"), $("#stampWeight"), "stamp");
    bindSwatches("stampColor", "stamp", "color");
    $("#stampColor").addEventListener("input", function () {
      state.stamp.color = $("#stampColor").value; markSwatch("stampColor", state.stamp.color); render();
    });
    $$("#stampShape .seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        state.stamp.shape = b.dataset.shape;
        syncUI(); render();
      });
    });
    $$("#stampRing .seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        state.stamp.ring = b.dataset.ring;
        syncUI(); render();
      });
    });
    $("#stampVintage").addEventListener("change", function () {
      state.stamp.vintage = $("#stampVintage").checked; render();
    });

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
      state.stamp = clone(DEFAULT.stamp);
      applyMode("stamp"); syncUI(); toast("원형 도장 스탬프 예시를 불러왔습니다.");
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
    loadWork: loadWork
  };
})();
