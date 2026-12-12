/* 다모아잡 · 사인스튜디오 30 — 앱 로직
 * 순수 정적(HTML/CSS/JS). 서버 없이 index.html 을 열어도 동작합니다.
 */
(function () {
  "use strict";

  const TPL = window.SIGN_TEMPLATES;
  const FONTS = window.SIGN_FONTS;
  FONTS.init();

  const $ = (id) => document.getElementById(id);
  const ITEMS = TPL.items;
  const byId = {};
  ITEMS.forEach((t) => { byId[t.no] = t; });

  const state = {
    tplId: "01",
    name: "아틀리에 누아",
    sub: "WINE & VINYL BAR",
    contact: "02-794-1128 · @atelier_noir",
    hours: "18:00 – 02:00",
    fontId: "noto-serif-kr",
    subFontId: "montserrat",
    weight: 500,
    subWeight: 400,
    track: 6,          // 100분의 1 em
    subTrack: 26,      // 서브 문구 자간 (영문 병기는 넓게)
    finish: null,      // null = 템플릿 질감
    divider: null,     // null = 템플릿 구분선
    color: null,       // null = 템플릿 자동 색
    shadow: true,
    glow: false
  };

  /* ── 템플릿 이미지 캐시 ───────────────────────────── */
  const baseCache = {};
  function loadBase(id) {
    if (baseCache[id]) return baseCache[id];
    baseCache[id] = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("이미지 로드 실패: " + id));
      img.src = (window.SIGN_IMAGES && window.SIGN_IMAGES[id]) || byId[id].src;
    });
    return baseCache[id];
  }

  /* ── 색 유틸 ─────────────────────────────────────── */
  function hexToRgb(h) {
    const s = h.replace("#", "");
    const v = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /* ── 원근 매핑 (단위 사각형 → quad) ───────────────── */
  function quadMapper(q) {
    const [p0, p1, p2, p3] = q;
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9 || Math.abs(den) < 1e-9) {
      return (u, v) => ({
        x: p0.x + (p1.x - p0.x) * u + (p3.x - p0.x) * v,
        y: p0.y + (p1.y - p0.y) * u + (p3.y - p0.y) * v
      });
    }
    const g = (dx3 * dy2 - dx2 * dy3) / den;
    const h = (dx1 * dy3 - dx3 * dy1) / den;
    const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x;
    const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y;
    return (u, v) => {
      const w = g * u + h * v + 1;
      return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
    };
  }

  function warpInto(ctx, layer, q, slices) {
    const map = quadMapper(q);
    const N = slices || 72;
    const W = layer.width, H = layer.height;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      const p00 = map(u0, 0), p10 = map(u1, 0), p01 = map(u0, 1);
      const sw = (u1 - u0) * W;
      const xv = { x: (p10.x - p00.x) / sw, y: (p10.y - p00.y) / sw };
      const yv = { x: (p01.x - p00.x) / H, y: (p01.y - p00.y) / H };
      const sx = u0 * W;
      const w = Math.min(sw + (i < N - 1 ? 1 : 0), W - sx);   // 이음새 방지 1px 겹침
      ctx.save();
      ctx.setTransform(xv.x, xv.y, yv.x, yv.y, p00.x, p00.y);
      ctx.drawImage(layer, sx, 0, w, H, 0, 0, w, H);
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ── 글자 폭 측정 / 그리기 (자간 직접 계산) ────────── */
  function fontString(size, weight, fam) { return weight + " " + size + "px " + fam; }

  function measureLine(ctx, text, size, trackEm, weight, fam) {
    ctx.font = fontString(size, weight, fam);
    const chars = Array.from(text);
    let w = 0;
    for (const ch of chars) w += ctx.measureText(ch).width;
    return w + trackEm * size * Math.max(0, chars.length - 1);
  }

  function drawLine(ctx, text, cx, cy, size, trackEm, color, weight, fam) {
    ctx.font = fontString(size, weight, fam);
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const chars = Array.from(text);
    const adv = trackEm * size;
    let w = 0;
    for (const ch of chars) w += ctx.measureText(ch).width;
    const total = w + adv * Math.max(0, chars.length - 1);
    let x = cx - total / 2;
    for (const ch of chars) {
      ctx.fillText(ch, x, cy);
      x += ctx.measureText(ch).width + adv;
    }
    return total;
  }

  function fitSize(ctx, text, maxW, maxH, trackEm, weight, fam) {
    let size = Math.max(6, maxH);
    const w = measureLine(ctx, text, size, trackEm, weight, fam);
    if (w > maxW) size = Math.max(6, size * (maxW / w));
    // 한 번 더 보정 (힌팅·자간 영향)
    for (let i = 0; i < 6; i++) {
      const ww = measureLine(ctx, text, size, trackEm, weight, fam);
      if (ww <= maxW || size <= 6) break;
      size *= (maxW / ww) * 0.995;
    }
    return size;
  }

  /* ── 색 · 질감 유틸 ──────────────────────────────── */
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255;
    const p = Math.min(1, Math.abs(amt));
    const m = (c) => Math.round(c + (t - c) * p);
    return "#" + [m(r), m(g), m(b)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }

  const FINISH_LABEL = {
    print: "인쇄 · 무광", gloss: "광택 · 에나멜", metal: "메탈 하이라이트",
    brass: "브라스 골드", chrome: "실버 메탈", engrave: "각인 · 음각",
    emboss: "양각 · 입체", neon: "조명 · 네온", etch: "에칭 · 프로스트"
  };
  const DIVIDER_LABEL = { none: "없음", hair: "헤어라인", star: "스타", dot: "도트" };

  /* ── 구분선 ─────────────────────────────────────── */
  function drawDivider(ctx, cx, cy, width, size, color, kind) {
    if (kind === "none" || !width) return;
    const lw = Math.max(0.9, size * 0.012);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    const half = width / 2;
    if (kind === "star") {
      const r = Math.max(size * 0.11, 2);
      const gap = r * 2.1;
      ctx.beginPath(); ctx.moveTo(cx - half, cy); ctx.lineTo(cx - gap, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + half, cy); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx + r * 0.14, cy - r * 0.14, cx + r, cy);
      ctx.quadraticCurveTo(cx + r * 0.14, cy + r * 0.14, cx, cy + r);
      ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.14, cx - r, cy);
      ctx.quadraticCurveTo(cx - r * 0.14, cy - r * 0.14, cx, cy - r);
      ctx.fill();
    } else if (kind === "dot") {
      const r = Math.max(size * 0.045, 1.2);
      const gap = r * 2.6;
      ctx.beginPath(); ctx.moveTo(cx - half, cy); ctx.lineTo(cx - gap, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + half, cy); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(cx - half, cy); ctx.lineTo(cx + half, cy); ctx.stroke();
      // 양 끝에 짧은 세로 틱 — 조판된 느낌
      ctx.beginPath(); ctx.moveTo(cx - half, cy - lw * 1.6); ctx.lineTo(cx - half, cy + lw * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + half, cy - lw * 1.6); ctx.lineTo(cx + half, cy + lw * 1.6); ctx.stroke();
    }
    ctx.restore();
  }

  /* ── 텍스트 레이어 생성 ───────────────────────────── */
  function buildLayer(tpl, scale, st, baseW, baseH) {
    const q = tpl.quad.map(([x, y]) => ({ x: x * baseW * scale, y: y * baseH * scale }));
    const quadW = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
    const quadH = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
    const bw = quadW, bh = quadH;

    const padX = Math.max(6, quadW * 0.10);
    const padY = Math.max(6, quadH * 0.14);
    const W = Math.max(8, Math.round(quadW + padX * 2));
    const H = Math.max(8, Math.round(quadH + padY * 2));

    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");

    const finish = st.finish || tpl.finish || "print";
    const divider = (st.divider !== undefined && st.divider !== null && st.divider !== "")
      ? st.divider : (tpl.divider || "none");
    const famT = FONTS.family(st.fontId || tpl.font);
    const famS = FONTS.family(st.subFontId || tpl.subFont || st.fontId || tpl.font);
    const weight = String(st.weight || tpl.weight || 500);
    const subWeight = String(st.subWeight || tpl.subWeight || weight);
    const main = st.color || tpl.main;
    const customColor = !!st.color;
    const subColor = rgba(main, tpl.subA == null ? 0.72 : tpl.subA);
    const conColor = rgba(main, tpl.contactA == null ? 0.56 : tpl.contactA);
    const divColor = rgba(main, 0.46);

    const title = (st.name || "").trim();
    const sub = (st.sub || "").trim();
    const contactLine = [st.contact, st.hours].map((s) => (s || "").trim()).filter(Boolean).join("  ·  ");
    const titleTrack = (st.track != null ? st.track : (tpl.track || 0)) / 100;
    const subTrackEm = (st.subTrack != null ? st.subTrack : (tpl.subTrack || 18)) / 100;

    const inlineMode = tpl.layout === "inline";
    const subLineText = inlineMode ? [sub, contactLine].filter(Boolean).join("  ·  ") : sub;
    const hasSub = !!subLineText;
    const hasCon = !inlineMode && !!contactLine;
    const nLines = (title ? 1 : 0) + (hasSub ? 1 : 0) + (hasCon ? 1 : 0);
    const divOn = hasSub && divider !== "none";

    // ── 크기 계산 ──────────────────────────────────
    const titleCap = bh * (nLines >= 3 ? 0.40 : nLines === 2 ? 0.48 : 0.56);
    let tSize = title ? fitSize(ctx, title, bw * 0.94, titleCap, titleTrack, weight, famT) : 0;
    let sSize = 0;
    let cSize = 0;
    if (hasSub) {
      const cap = tSize ? tSize * 0.34 : bh * 0.20;
      sSize = Math.min(tSize ? tSize * 0.30 : bh * 0.16,
                       fitSize(ctx, subLineText, bw * 0.88, cap, subTrackEm, subWeight, famS));
      sSize = Math.max(sSize, 5);
    }
    if (hasCon) {
      const cap = tSize ? tSize * 0.24 : bh * 0.14;
      cSize = Math.min(tSize ? tSize * 0.21 : bh * 0.11,
                       fitSize(ctx, contactLine, bw * 0.86, cap, Math.max(0.04, subTrackEm * 0.8), subWeight, famS));
      cSize = Math.max(cSize, 4.5);
    }

    const layout = (ts, ss, cs) => {
      const gap1 = divOn ? ts * 0.28 : ts * 0.26;
      const divH = divOn ? ts * 0.16 : 0;
      const gap2 = divOn ? ts * 0.26 : 0;
      const titleH = ts * 0.94;
      const subH = hasSub ? ss * 1.20 : 0;
      const gap3 = (hasSub && hasCon) ? Math.max(ts * 0.14, ss * 0.38) : 0;
      const conH = hasCon ? cs * 1.20 : 0;
      return { gap1, divH, gap2, titleH, subH, gap3, conH,
               total: titleH + gap1 + divH + gap2 + subH + gap3 + conH };
    };
    const BLOCK_FILL = 0.86;   // 판면 안에서 글자 블록이 차지할 최대 높이 (사방 여백 확보)
    let L = layout(tSize, sSize, cSize);
    for (let i = 0; i < 4 && L.total > bh * BLOCK_FILL; i++) {
      const k = (bh * BLOCK_FILL) / L.total;
      tSize *= k; sSize *= k; cSize *= k;
      L = layout(tSize, sSize, cSize);
    }

    const cx = W / 2;
    let yy = (H - L.total) / 2;
    const titleCy = yy + L.titleH / 2;
    yy += L.titleH + L.gap1;
    const divCy = yy + L.divH / 2;
    yy += L.divH + L.gap2;
    const subCy = yy + L.subH / 2;
    yy += L.subH + L.gap3;
    const conCy = yy + L.conH / 2;

    const tTop = titleCy - tSize * 0.62;
    const tBot = titleCy + tSize * 0.62;
    const grad = (stops) => {
      const g = ctx.createLinearGradient(0, tTop, 0, tBot);
      stops.forEach(([p, c]) => g.addColorStop(p, c));
      return g;
    };

    function paintTitle(fill, dx, dy, alpha) {
      if (!title) return;
      ctx.save();
      if (alpha != null) ctx.globalAlpha = alpha;
      drawLine(ctx, title, cx + (dx || 0), titleCy + (dy || 0), tSize, titleTrack, fill, weight, famT);
      ctx.restore();
    }
    function paintSubs(alpha) {
      ctx.save();
      if (alpha != null) ctx.globalAlpha = alpha;
      if (hasSub) drawLine(ctx, subLineText, cx, subCy, sSize, subTrackEm, subColor, subWeight, famS);
      if (hasCon) drawLine(ctx, contactLine, cx, conCy, cSize, Math.max(0.04, subTrackEm * 0.8), conColor, subWeight, famS);
      ctx.restore();
    }
    function shadowPass(fill, dy, blur, alpha) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0," + Math.min(0.85, alpha).toFixed(3) + ")";
      ctx.shadowBlur = blur;
      ctx.shadowOffsetX = blur * 0.10;
      ctx.shadowOffsetY = dy;
      paintTitle(fill, 0, 0);
      ctx.restore();
    }
    function glowPass(fill, blur, alpha) {
      ctx.save();
      ctx.filter = "blur(" + Math.max(1.2, blur).toFixed(2) + "px)";
      ctx.globalAlpha = Math.min(0.95, alpha);
      paintTitle(fill);
      ctx.restore();
      ctx.filter = "none";
      ctx.globalAlpha = 1;
    }

    const sh = st.shadow ? (tpl.shadow == null ? 0.2 : tpl.shadow) : 0;
    const glowAmt = finish === "neon"
      ? Math.max(0.55, st.glow ? (tpl.glow || 0.6) : (tpl.glow || 0.45) * 0.9)
      : (st.glow ? (tpl.glow || 0.55) : 0);

    // ── 발광 (간접조명 · 네온 · 백라이트) ──────────
    if (glowAmt > 0 && title) {
      const glowCol = finish === "neon" ? "#FFC37C" : rgba(shade(main, 0.25), 1);
      glowPass(glowCol, tSize * 0.34, 0.16 + glowAmt * 0.22);
      glowPass(glowCol, tSize * 0.14, 0.24 + glowAmt * 0.30);
      if (hasSub) {
        ctx.save();
        ctx.filter = "blur(" + Math.max(1.2, sSize * 0.30).toFixed(2) + "px)";
        ctx.globalAlpha = 0.18 + glowAmt * 0.18;
        ctx.fillStyle = glowCol;
        drawLine(ctx, subLineText, cx, subCy, sSize, subTrackEm, glowCol, subWeight, famS);
        ctx.restore();
        ctx.filter = "none";
        ctx.globalAlpha = 1;
      }
    }

    // ── 글자 질감 ──────────────────────────────────
    if (finish === "neon") {
      paintTitle(grad([[0, "#FFFDF4"], [0.55, shade(main, 0.16)], [1, shade(main, -0.02)]]));
    } else if (finish === "metal") {
      shadowPass(shade(main, -0.45), tSize * 0.07, tSize * 0.14, 0.55 * Math.max(sh, 0.3));
      paintTitle(rgba(shade(main, 0.92), 0.55), 0, -tSize * 0.024);
      paintTitle(grad([[0, shade(main, 0.55)], [0.18, shade(main, 0.30)], [0.46, main],
                       [0.74, shade(main, -0.32)], [1, shade(main, -0.46)]]));
    } else if (finish === "brass") {
      // 사용자가 글자색을 직접 고르면 금속 팔레트 대신 그 색으로 명암을 만든다
      shadowPass(customColor ? shade(main, -0.6) : "#3A250C", tSize * 0.07, tSize * 0.14, 0.6 * Math.max(sh, 0.32));
      paintTitle(rgba(shade(main, 0.92), 0.55), 0, -tSize * 0.024);
      paintTitle(customColor
        ? grad([[0, shade(main, 0.58)], [0.18, shade(main, 0.30)], [0.48, main],
                [0.74, shade(main, -0.34)], [1, shade(main, 0.24)]])
        : grad([[0, "#FCF3D4"], [0.16, "#F2DCA6"], [0.42, "#DFBE7C"], [0.62, "#C79E5B"],
                [0.84, "#A87B3C"], [1, "#E6C88F"]]));
    } else if (finish === "chrome") {
      shadowPass(customColor ? shade(main, -0.6) : "#20242A", tSize * 0.06, tSize * 0.13, 0.5 * Math.max(sh, 0.28));
      paintTitle("rgba(255,255,255,0.65)", 0, -tSize * 0.022);
      paintTitle(customColor
        ? grad([[0, shade(main, 0.62)], [0.22, shade(main, 0.32)], [0.48, main],
                [0.74, shade(main, -0.32)], [1, shade(main, 0.3)]])
        : grad([[0, "#FFFFFF"], [0.22, "#E4E9ED"], [0.48, "#B4BDC5"], [0.72, "#7D868E"], [1, "#DDE3E8"]]));
    } else if (finish === "gloss") {
      shadowPass(shade(main, -0.55), tSize * 0.06, tSize * 0.12, 0.5 * Math.max(sh, 0.22));
      paintTitle(rgba(shade(main, 0.9), 0.4), 0, -tSize * 0.016);
      paintTitle(grad([[0, shade(main, 0.34)], [0.45, main], [1, shade(main, -0.18)]]));
    } else if (finish === "engrave") {
      // 판에 파인 글자 — 아래 모서리에 빛이 걸린다
      paintTitle(rgba(shade(main, 0.66), 0.42), 0, tSize * 0.046);
      paintTitle(rgba(shade(main, 0.34), 0.22), 0, -tSize * 0.014);
      paintTitle(shade(main, -0.12));
    } else if (finish === "emboss") {
      paintTitle(rgba(shade(main, 0.78), 0.55), 0, -tSize * 0.036);
      shadowPass(shade(main, -0.55), tSize * 0.055, tSize * 0.10, 0.5 * Math.max(sh, 0.25));
      paintTitle(grad([[0, shade(main, 0.16)], [0.6, main], [1, shade(main, -0.10)]]));
    } else if (finish === "etch") {
      ctx.save();
      ctx.shadowColor = "rgba(255,255,255,0.55)";
      ctx.shadowBlur = Math.max(1.5, tSize * 0.03);
      paintTitle(main);
      ctx.restore();
      paintTitle(rgba(main, 0.94));
    } else {
      if (sh > 0) shadowPass(shade(main, -0.5), tSize * 0.05, tSize * 0.10, 0.42 * sh);
      paintTitle(main);
    }

    // ── 서브 · 연락처 ──────────────────────────────
    if (sh > 0.05 && finish !== "neon") {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0," + (0.32 * Math.min(1, sh * 1.5)).toFixed(3) + ")";
      ctx.shadowBlur = Math.max(1, tSize * 0.035);
      ctx.shadowOffsetY = Math.max(0.6, tSize * 0.014);
      paintSubs();
      ctx.restore();
    }
    paintSubs();

    // ── 구분선 ────────────────────────────────────
    if (divOn) drawDivider(ctx, cx, divCy, Math.min(bw * 0.36, tSize * 3.6), tSize, divColor, divider);

    const titleWidth = title ? measureLine(ctx, title, tSize, titleTrack, weight, famT) : 0;
    const metrics = {
      titleSize: tSize, titleWidth, subSize: sSize, boxW: Math.round(bw), boxH: Math.round(bh),
      lines: nLines, finish, divider,
      blockTop: Math.round(((H - L.total) / 2 - padY) / bh * 1000) / 1000,
      blockBottom: Math.round((1 - ((H - L.total) / 2 - padY) / bh) * 1000) / 1000
    };

    const spans = [];
    if (title) spans.push({ y: titleCy, size: tSize, w: titleWidth });
    if (hasSub) spans.push({ y: subCy, size: sSize, w: measureLine(ctx, subLineText, sSize, subTrackEm, subWeight, famS) });
    if (hasCon) spans.push({ y: conCy, size: cSize, w: measureLine(ctx, contactLine, cSize, Math.max(0.04, subTrackEm * 0.8), subWeight, famS) });

    return { canvas: cv, W, H, quad: q, quadW, quadH,
             expandX: W / quadW, expandY: H / quadH, metrics, spans,
             box: { x: padX, y: padY, w: bw, h: bh } };
  }

  /* ── 렌더 ────────────────────────────────────────── */
  function renderCanvas(canvas, outW, st, tplId) {
    const tpl = byId[tplId || st.tplId];
    return loadBase(tpl.no).then((img) => {
      const baseW = img.naturalWidth, baseH = img.naturalHeight;
      const scale = outW / baseW;
      canvas.width = Math.round(baseW * scale);
      canvas.height = Math.round(baseH * scale);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const layer = buildLayer(tpl, scale, st, baseW, baseH);
      // 레이어 사각형은 quad 를 중심 기준으로 확장한 사각형에 대응한다
      const cx = (layer.quad[0].x + layer.quad[1].x + layer.quad[2].x + layer.quad[3].x) / 4;
      const cy = (layer.quad[0].y + layer.quad[1].y + layer.quad[2].y + layer.quad[3].y) / 4;
      const eq = layer.quad.map((p) => ({
        x: cx + (p.x - cx) * layer.expandX,
        y: cy + (p.y - cy) * layer.expandY
      }));
      warpInto(ctx, layer.canvas, eq, outW > 1600 ? 96 : 72);

      if (window.__SIGN_DEBUG) {
        const dc = document.createElement("canvas");
        dc.width = layer.W; dc.height = layer.H;
        const d2 = dc.getContext("2d");
        d2.strokeStyle = "#FF0000"; d2.lineWidth = Math.max(2, layer.W * 0.003);
        d2.strokeRect(layer.box.x, layer.box.y, layer.box.w, layer.box.h);
        d2.strokeStyle = "#00C2FF";
        layer.spans.forEach((sp) => {
          d2.strokeRect(layer.W / 2 - sp.w / 2, sp.y - sp.size / 2, sp.w, sp.size);
        });
        warpInto(ctx, dc, eq, 72);
        // 5% 자 눈금
        const cw = canvas.width, ch = canvas.height;
        ctx.save();
        ctx.font = Math.round(ch * 0.018) + "px monospace";
        ctx.textBaseline = "top";
        for (let i = 0; i <= 20; i++) {
          const p = i / 20;
          ctx.strokeStyle = i % 2 === 0 ? "rgba(255,0,0,.85)" : "rgba(255,120,0,.5)";
          ctx.lineWidth = i % 2 === 0 ? 2 : 1;
          ctx.beginPath(); ctx.moveTo(cw * p, 0); ctx.lineTo(cw * p, ch * (i % 2 === 0 ? 0.05 : 0.025)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, ch * p); ctx.lineTo(cw * (i % 2 === 0 ? 0.03 : 0.015), ch * p); ctx.stroke();
          if (i % 2 === 0) {
            ctx.fillStyle = "rgba(255,0,0,.95)";
            ctx.fillText(String(i * 5), cw * p + 3, ch * 0.05 + 2);
            if (i > 0) ctx.fillText(String(i * 5), 3, ch * p + 2);
          }
        }
        ctx.restore();
      }
      return layer.metrics;
    });
  }

  /* ── 화면 갱신 ───────────────────────────────────── */
  const stage = $("stage");
  let renderToken = 0;
  let lastMetrics = null;

  function stageWidth() {
    const wrap = $("canvasWrap");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, wrap.clientWidth - 38);
    return Math.round(Math.min(2200, w * dpr));
  }

  function refresh() {
    const token = ++renderToken;
    const tpl = byId[state.tplId];
    $("canvasLoading").classList.add("on");
    const subId = state.subFontId || tpl.subFont || state.fontId;
    return Promise.all([
      FONTS.loadFont(FONTS.byId[state.fontId], state.weight),
      FONTS.loadFont(FONTS.byId[subId], state.subWeight || tpl.subWeight)
    ])
      .then(() => document.fonts.ready)
      .then(() => renderCanvas(stage, stageWidth(), state, state.tplId))
      .then((m) => {
        if (token !== renderToken) return;
        lastMetrics = m;
        window.__SIGN_METRICS = JSON.parse(JSON.stringify({
          tpl: state.tplId, font: state.fontId, weight: state.weight,
          titleSize: Math.round(m.titleSize * 100) / 100,
          titleWidth: Math.round(m.titleWidth * 100) / 100,
          boxW: m.boxW, boxH: m.boxH, lines: m.lines,
          finish: m.finish, divider: m.divider,
          blockTop: m.blockTop, blockBottom: m.blockBottom,
          name: state.name
        }));
        $("canvasLoading").classList.remove("on");
      })
      .catch((e) => {
        $("canvasLoading").classList.remove("on");
        console.error(e);
      });
  }

  function paintTemplateInfo() {
    const tpl = byId[state.tplId];
    const c = TPL.concepts.find((x) => x.id === tpl.c);
    $("tplNo").textContent = tpl.no;
    $("tplName").textContent = tpl.name;
    $("tplConcept").textContent = c ? c.label : "";
    $("tplSize").textContent = tpl.size;
    $("tplMat").textContent = tpl.mat;
    document.querySelectorAll(".card").forEach((b) => {
      b.classList.toggle("on", b.dataset.id === state.tplId);
    });
  }

  function selectTemplate(id, opts) {
    if (!byId[id]) return;
    state.tplId = id;
    const tpl = byId[id];
    if (opts && opts.applyStyle) {
      state.fontId = tpl.font;
      state.subFontId = tpl.subFont || tpl.font;
      state.weight = tpl.weight;
      state.subWeight = tpl.subWeight || tpl.weight;
      state.track = tpl.track != null ? tpl.track : 4;
      state.subTrack = tpl.subTrack != null ? tpl.subTrack : 18;
      state.finish = null;
      state.divider = null;
      state.color = null;
      $("fontSelect").value = state.fontId;
      setWeight(state.weight);
      $("trackSlider").value = state.track;
      $("trackVal").textContent = (state.track > 0 ? "+" : "") + state.track;
      if ($("finishSelect")) $("finishSelect").value = "";
      if ($("dividerSelect")) $("dividerSelect").value = "";
      paintSwatches();
    }
    paintTemplateInfo();
    refresh();
    try { localStorage.setItem("damoajob.signstudio.last", id); } catch (e) {}
  }

  function setWeight(w) {
    state.weight = w;
    document.querySelectorAll("#weightSeg button").forEach((b) => {
      b.classList.toggle("on", Number(b.dataset.w) === w);
    });
  }

  /* ── 입력 바인딩 ─────────────────────────────────── */
  let deb;
  function onInput() {
    clearTimeout(deb);
    deb = setTimeout(refresh, 110);
  }

  $("nameInput").addEventListener("input", (e) => {
    state.name = e.target.value;
    $("nameCount").textContent = Array.from(e.target.value).length;
    onInput();
  });
  $("subInput").addEventListener("input", (e) => { state.sub = e.target.value; onInput(); });
  $("contactInput").addEventListener("input", (e) => { state.contact = e.target.value; onInput(); });
  $("hoursInput").addEventListener("input", (e) => { state.hours = e.target.value; onInput(); });

  const fsel = $("fontSelect");
  FONTS.list.forEach((f) => {
    const og = document.createElement("optgroup");
    og.label = f.cat;
    FONTS.list.filter((x) => x.cat === f.cat).forEach((x) => {
      if (og.querySelector('[value="' + x.id + '"]')) return;
      const o = document.createElement("option");
      o.value = x.id;
      o.textContent = x.label + " · " + x.name;
      og.appendChild(o);
    });
    if (og.children.length) fsel.appendChild(og);
  });
  fsel.value = state.fontId;
  fsel.addEventListener("change", (e) => { state.fontId = e.target.value; refresh(); });

  document.querySelectorAll("#weightSeg button").forEach((b) => {
    b.addEventListener("click", () => { setWeight(Number(b.dataset.w)); refresh(); });
  });

  $("trackSlider").addEventListener("input", (e) => {
    state.track = Number(e.target.value);
    $("trackVal").textContent = (state.track > 0 ? "+" : "") + state.track;
    onInput();
  });

  if ($("finishSelect")) {
    $("finishSelect").value = state.finish || "";
    $("finishSelect").addEventListener("change", (e) => { state.finish = e.target.value || null; refresh(); });
  }
  if ($("dividerSelect")) {
    $("dividerSelect").value = state.divider || "";
    $("dividerSelect").addEventListener("change", (e) => { state.divider = e.target.value || null; refresh(); });
  }

  const SWATCHES = ["#F3E6CB", "#EFE3C8", "#F1E4C6", "#FFFFFF", "#1A1A18", "#2A211A", "#1F4E3D", "#7B241C", "#1B3A5C"];
  function paintSwatches() {
    const box = $("swatches");
    box.innerHTML = "";
    const auto = document.createElement("button");
    auto.type = "button";
    auto.className = "sw auto" + (state.color ? "" : " on");
    auto.textContent = "자동";
    auto.addEventListener("click", () => { state.color = null; paintSwatches(); refresh(); });
    box.appendChild(auto);
    SWATCHES.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sw" + (state.color === c ? " on" : "");
      b.style.background = c;
      b.title = c;
      b.dataset.color = c;
      b.addEventListener("click", () => { state.color = c; paintSwatches(); refresh(); });
      box.appendChild(b);
    });
    const pick = document.createElement("label");
    pick.className = "sw pick";
    pick.title = "직접 선택";
    const inp = document.createElement("input");
    inp.type = "color";
    inp.value = state.color || byId[state.tplId].main;
    inp.id = "customColor";
    inp.style.opacity = "0";
    inp.style.width = "100%";
    inp.style.height = "100%";
    inp.style.cursor = "pointer";
    inp.addEventListener("input", (e) => { state.color = e.target.value; paintSwatches(); refresh(); });
    pick.appendChild(inp);
    box.appendChild(pick);
    $("colorVal").textContent = state.color ? state.color.toUpperCase() : "자동";
  }

  $("shadowToggle").addEventListener("change", (e) => { state.shadow = e.target.checked; refresh(); });
  $("glowToggle").addEventListener("change", (e) => { state.glow = e.target.checked; refresh(); });

  /* ── 라이브러리 ──────────────────────────────────── */
  const tabs = $("tabs");
  TPL.concepts.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.cid = c.id;
    b.textContent = c.label;
    if (c.id === "all") b.classList.add("on");
    b.addEventListener("click", () => {
      tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      paintGrid(c.id);
    });
    tabs.appendChild(b);
  });

  const grid = $("tplGrid");
  function paintGrid(cid) {
    grid.innerHTML = "";
    const list = ITEMS.filter((t) => cid === "all" || t.c === cid);
    $("libNote").textContent = "전체 " + list.length;
    list.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "card" + (t.no === state.tplId ? " on" : "");
      b.dataset.id = t.no;
      b.innerHTML =
        '<span class="thumb"><img loading="lazy" src="' + (t.thumb || t.src) + '" alt="' + t.name + '"><span class="sel"></span></span>' +
        '<span class="cap"><b>' + t.no + '</b><span>' + t.name + '</span></span>';
      b.addEventListener("click", () => selectTemplate(t.no));
      grid.appendChild(b);
    });
  }

  $("btnPrev").addEventListener("click", () => {
    const i = ITEMS.findIndex((t) => t.no === state.tplId);
    selectTemplate(ITEMS[(i - 1 + ITEMS.length) % ITEMS.length].no);
  });
  $("btnNext").addEventListener("click", () => {
    const i = ITEMS.findIndex((t) => t.no === state.tplId);
    selectTemplate(ITEMS[(i + 1) % ITEMS.length].no);
  });

  /* ── 다운로드 ────────────────────────────────────── */
  function saveBlob(blob, name) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  function exportName(tpl, ext, size) {
    const nm = (state.name || "간판").replace(/[\\/:*?"<>|]/g, "").slice(0, 20);
    return "사인스튜디오_" + tpl.no + "_" + nm + (size ? "_" + size : "") + "." + ext;
  }

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(t.__h);
    t.__h = setTimeout(() => t.classList.remove("on"), 2200);
  }

  function exportPng() {
    const tpl = byId[state.tplId];
    const img0 = baseCache[state.tplId];
    return (img0 || loadBase(state.tplId)).then((img) => {
      const long = 3000;
      const scale = long / Math.max(img.naturalWidth, img.naturalHeight);
      const outW = Math.round(img.naturalWidth * scale);
      const cv = document.createElement("canvas");
      return renderCanvas(cv, outW, state, state.tplId).then(() => new Promise((res) => {
        cv.toBlob((b) => {
          saveBlob(b, exportName(tpl, "png", cv.width + "x" + cv.height));
          toast("고해상도 PNG 저장 · " + cv.width + " × " + cv.height);
          res(b);
        }, "image/png");
      }));
    });
  }

  /* ── A4 시안서 PDF ───────────────────────────────── */
  const PAPER = "#F6F4EF", INK = "#141414", MUT = "#76736A", LINE = "#D8D4CA", GREEN = "#1F4E3D";

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function signCrop(srcCanvas) {
    // quad 바깥 2% 여유로 잘라 '간판 판'만 남긴다
    const tpl = byId[state.tplId];
    const xs = tpl.quad.map((p) => p[0] * srcCanvas.width);
    const ys = tpl.quad.map((p) => p[1] * srcCanvas.height);
    const x0 = Math.max(0, Math.min(...xs) - srcCanvas.width * 0.012);
    const x1 = Math.min(srcCanvas.width, Math.max(...xs) + srcCanvas.width * 0.012);
    const y0 = Math.max(0, Math.min(...ys) - srcCanvas.height * 0.012);
    const y1 = Math.min(srcCanvas.height, Math.max(...ys) + srcCanvas.height * 0.012);
    const cv = document.createElement("canvas");
    cv.width = Math.round(x1 - x0);
    cv.height = Math.round(y1 - y0);
    cv.getContext("2d").drawImage(srcCanvas, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    return cv;
  }

  function pdfPage1(signCanvas, tpl, dateStr) {
    const W = 1240, H = 1754;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);

    const M = 84;
    // 헤더
    c.fillStyle = INK;
    c.font = "600 26px 'Noto Serif KR', serif";
    c.fillText("다모아잡", M, 96);
    const wm = c.measureText("다모아잡").width;
    c.font = "400 15px 'Pretendard', sans-serif";
    c.fillStyle = MUT;
    c.fillText("/  SIGN STUDIO 30", M + wm + 14, 96);
    c.textAlign = "right";
    c.fillText("간판 시안서 · " + dateStr, W - M, 96);
    c.textAlign = "left";
    c.strokeStyle = LINE; c.lineWidth = 1;
    c.beginPath(); c.moveTo(M, 120); c.lineTo(W - M, 120); c.stroke();

    // 상호
    c.fillStyle = INK;
    c.font = "600 60px 'Noto Serif KR', serif";
    c.fillText(state.name || "상호명", M, 205);
    c.font = "400 17px 'Pretendard', sans-serif";
    c.fillStyle = MUT;
    const subLine = [state.sub, state.contact, state.hours].filter(Boolean).join("   ·   ");
    c.fillText(subLine, M + 4, 242);

    // 간판 이미지
    const boxW = W - M * 2, boxH = 600;
    const k = Math.min(boxW / signCanvas.width, boxH / signCanvas.height);
    const dw = signCanvas.width * k, dh = signCanvas.height * k;
    const dx = M + (boxW - dw) / 2, dy = 288 + (boxH - dh) / 2;
    c.fillStyle = "#EAE6DD";
    c.fillRect(M, 288, boxW, boxH);
    c.drawImage(signCanvas, dx, dy, dw, dh);

    // 표
    const rows = [
      ["템플릿", "NO." + tpl.no + "  " + tpl.name],
      ["소재 · 마감", tpl.mat],
      ["권장 규격", tpl.size],
      ["적용 서체", (FONTS.byId[state.fontId] || {}).name + " " + state.weight + "  +  " +
                    (FONTS.byId[state.subFontId || tpl.subFont] || {}).name + "  ·  자간 " + state.track],
      ["글자 질감", (FINISH_LABEL[state.finish || tpl.finish] || "인쇄") +
                    "  ·  구분선 " + (DIVIDER_LABEL[state.divider || tpl.divider] || "없음")],
      ["글자색", state.color ? state.color.toUpperCase() + " (지정)" : tpl.main.toUpperCase() + " (템플릿 자동)"],
      ["출력 규격", "PNG 긴 변 3000px  ·  이 PDF 는 A4 인쇄용"],
      ["작성일", dateStr]
    ];
    let y = 930;
    c.font = "400 15px 'Pretendard', sans-serif";
    rows.forEach((r, i) => {
      c.fillStyle = i % 2 === 0 ? "#FFFFFF" : "#FBFAF6";
      c.fillRect(M, y, boxW, 44);
      c.fillStyle = MUT;
      c.fillText(r[0], M + 18, y + 29);
      c.fillStyle = INK;
      c.fillText(r[1], M + 200, y + 29);
      y += 44;
    });

    // 하단: 색 · 서체 견본
    const by0 = y + 22;
    const mainCol = state.color || tpl.main;
    const fontMeta = FONTS.byId[state.fontId] || {};
    c.fillStyle = "#FFFFFF";
    c.fillRect(M, by0, boxW, 168);
    c.strokeStyle = "#EDE9E0";
    c.strokeRect(M + 0.5, by0 + 0.5, boxW - 1, 167);

    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("글자색", M + 26, by0 + 30);
    c.fillStyle = mainCol;
    c.fillRect(M + 26, by0 + 44, 66, 66);
    c.strokeStyle = "#DAD6CC";
    c.strokeRect(M + 26.5, by0 + 44.5, 65, 65);
    c.fillStyle = INK;
    c.font = "500 17px 'Pretendard', sans-serif";
    c.fillText(mainCol.toUpperCase(), M + 108, by0 + 66);
    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("배경 소재 색은 템플릿 아트워크에 포함", M + 108, by0 + 90);
    c.fillText("되어 있어 별도 인쇄가 필요 없습니다.", M + 108, by0 + 110);

    c.strokeStyle = "#EDE9E0";
    c.beginPath(); c.moveTo(M + 388, by0 + 22); c.lineTo(M + 388, by0 + 146); c.stroke();

    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("서체 견본", M + 418, by0 + 30);
    c.fillStyle = INK;
    c.font = "500 30px '" + (fontMeta.name || "Noto Serif KR") + "', 'Noto Serif KR', serif";
    c.fillText(state.name || "상호명", M + 418, by0 + 80);
    c.fillStyle = MUT;
    c.font = "400 14px 'Pretendard', sans-serif";
    c.fillText((fontMeta.name || "") + "  " + state.weight + "  ·  자간 " + state.track, M + 418, by0 + 116);
    c.fillStyle = "#1F4E3D";
    c.fillText("상업용 사용 가능 서체 (Google Fonts)", M + 418, by0 + 140);

    c.fillStyle = GREEN;
    c.fillRect(M, by0 + 192, 4, 4);
    c.fillStyle = MUT;
    c.font = "400 14px 'Pretendard', sans-serif";
    c.fillText("이 시안서를 인쇄해 시공업체에 전달하면, 자재 · 조명 · 글자 크기 협의가 빨라집니다.", M + 16, by0 + 198);

    c.strokeStyle = LINE;
    c.beginPath(); c.moveTo(M, H - 96); c.lineTo(W - M, H - 96); c.stroke();
    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("다모아잡 · 사인스튜디오 30", M, H - 68);
    c.textAlign = "right";
    c.fillText("1 / 2", W - M, H - 68);
    c.textAlign = "left";
    return cv;
  }

  const thumbCache = {};
  function loadThumb(t) {
    const src = (window.SIGN_THUMBS && window.SIGN_THUMBS[t.no]) || t.thumb;
    if (thumbCache[src]) return thumbCache[src];
    thumbCache[src] = new Promise((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = src;
    });
    return thumbCache[src];
  }

  function loadImg(src) {
    if (thumbCache[src]) return thumbCache[src];
    thumbCache[src] = new Promise((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = src;
    });
    return thumbCache[src];
  }

  function pdfPage2(tpl, dateStr, thumbs) {
    const W = 1240, H = 1754;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    const M = 84;

    c.fillStyle = INK;
    c.font = "600 26px 'Noto Serif KR', serif";
    c.fillText("시공 전달 체크리스트", M, 110);
    c.font = "400 15px 'Pretendard', sans-serif";
    c.fillStyle = MUT;
    c.fillText("NO." + tpl.no + "  " + tpl.name + "  ·  " + tpl.size, M, 142);
    c.strokeStyle = LINE;
    c.beginPath(); c.moveTo(M, 166); c.lineTo(W - M, 166); c.stroke();

    const checks = [
      ["간판 규격", "가로 " + tpl.size + " 기준으로 제작 · 설치 벽면 실측 후 5mm 여유"],
      ["자재", tpl.mat],
      ["조명", tpl.glow ? "엣지 · 후면 발광(백라이트). 전원 위치와 타이머 확인" : "하향 조명 또는 별도 외부 조명으로 글자 대비 확보"],
      ["글자", "출력 글자색 " + (state.color || tpl.main).toUpperCase() + " · 야간 가시성 확인"],
      ["마감", "모서리 라운딩 2mm · 방수 실리콘 마감 · 앵커 4점 고정"],
      ["표기", "상호 / 서브 / 연락처 3단 구성 유지. 임의 축약 금지"]
    ];
    let y = 206;
    checks.forEach((r) => {
      c.fillStyle = "#FFFFFF";
      c.fillRect(M, y, W - M * 2, 88);
      c.strokeStyle = "#EDE9E0";
      c.strokeRect(M + 0.5, y + 0.5, W - M * 2 - 1, 87);
      c.strokeStyle = LINE;
      c.strokeRect(M + 24.5, y + 32.5, 22, 22);
      c.fillStyle = GREEN;
      c.font = "600 17px 'Pretendard', sans-serif";
      c.fillText(r[0], M + 66, y + 37);
      c.fillStyle = MUT;
      c.font = "400 15px 'Pretendard', sans-serif";
      c.fillText(r[1], M + 66, y + 66);
      y += 96;
    });

    // 안내
    c.fillStyle = INK;
    c.font = "600 20px 'Noto Serif KR', serif";
    c.fillText("사용 안내", M, y + 42);
    c.fillStyle = MUT;
    c.font = "400 15px 'Pretendard', sans-serif";
    const notes = [
      "1. 같은 시안을 다른 소재로 보고 싶다면, 앱에서 사인물 30종을 바꿔 같은 문구로 다시 저장하세요.",
      "2. 글자가 길면 앱이 폰트 크기와 자간을 자동으로 줄입니다. 14자를 넘기면 두 줄 구성을 권합니다.",
      "3. 외벽 사진을 올려 가상 합성을 하면, 실제 설치 위치와 크기를 미리 확인할 수 있습니다.",
      "4. 인쇄용으로 넘길 때는 PNG(긴 변 3000px)와 이 PDF를 함께 전달하세요."
    ];
    notes.forEach((n, i) => c.fillText(n, M, y + 78 + i * 28));

    // 30종 한눈에
    const gy = y + 206;
    c.fillStyle = INK;
    c.font = "600 20px 'Noto Serif KR', serif";
    c.fillText("사인물 30종 한눈에", M, gy);
    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("같은 문구로 30종을 바꾸면, 소재별 인상을 바로 비교할 수 있습니다.", M + 200, gy);
    const cols = 6, gap = 8;
    const cw = (W - M * 2 - gap * (cols - 1)) / cols;
    const chh = cw * 2 / 3;
    const rh = chh + 16;
    (thumbs || []).forEach((img, i) => {
      const gx = M + (i % cols) * (cw + gap);
      const gyy = gy + 16 + Math.floor(i / cols) * rh;
      if (img) c.drawImage(img, gx, gyy, cw, chh);
      c.fillStyle = MUT;
      c.font = "400 11px monospace";
      c.fillText(ITEMS[i].no + " " + ITEMS[i].name, gx, gyy + chh + 12);
    });

    c.strokeStyle = LINE;
    c.beginPath(); c.moveTo(M, H - 96); c.lineTo(W - M, H - 96); c.stroke();
    c.fillStyle = MUT;
    c.font = "400 13px 'Pretendard', sans-serif";
    c.fillText("다모아잡 · 사인스튜디오 30  ·  " + dateStr, M, H - 68);
    c.textAlign = "right";
    c.fillText("2 / 2", W - M, H - 68);
    c.textAlign = "left";
    return cv;
  }

  function exportPdf() {
    const tpl = byId[state.tplId];
    const now = new Date();
    const dateStr = now.getFullYear() + ". " + String(now.getMonth() + 1).padStart(2, "0") + ". " + String(now.getDate()).padStart(2, "0");
    const img0 = baseCache[state.tplId];
    return (img0 || loadBase(state.tplId)).then((img) => {
      const outW = Math.min(2600, Math.round(img.naturalWidth * (3000 / Math.max(img.naturalWidth, img.naturalHeight))));
      const cv = document.createElement("canvas");
      return renderCanvas(cv, outW, state, state.tplId)
        .then(() => document.fonts.ready)
        .then(() => Promise.all(ITEMS.map((t) => loadThumb(t))))
        .then((thumbs) => {
          const p1 = pdfPage1(cv, tpl, dateStr);
          const p2 = pdfPage2(tpl, dateStr, thumbs);
          const { jsPDF } = window.jspdf;
          const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true, orientation: "portrait" });
          pdf.addImage(p1.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, 297);
          pdf.addPage();
          pdf.addImage(p2.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, 297);
          pdf.save(exportName(tpl, "pdf"));
          toast("A4 시안서 2장 저장");
        });
    });
  }

  $("btnPng").addEventListener("click", exportPng);
  $("btnPng2").addEventListener("click", exportPng);
  $("btnPdf").addEventListener("click", exportPdf);
  $("btnPdf2").addEventListener("click", exportPdf);

  /* ── 외벽 합성 ───────────────────────────────────── */
  const mock = { photo: null, plate: null, x: 0.5, y: 0.48, scale: 0.6, rot: 0, shadow: true, drag: false };
  const mcv = $("mockCanvas");

  function renderMock() {
    const W = mcv.width, H = mcv.height;
    const c = mcv.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    if (!mock.photo) return;
    const k = Math.max(W / mock.photo.naturalWidth, H / mock.photo.naturalHeight);
    const pw = mock.photo.naturalWidth * k, ph = mock.photo.naturalHeight * k;
    c.drawImage(mock.photo, (W - pw) / 2, (H - ph) / 2, pw, ph);

    if (mock.plate) {
      const plate = mock.plate;
      const targetW = W * mock.scale;
      const targetH = targetW * (plate.height / plate.width);
      c.save();
      c.translate(mock.x * W, mock.y * H);
      c.rotate((mock.rot * Math.PI) / 180);
      if (mock.shadow) {
        c.shadowColor = "rgba(0,0,0,0.38)";
        c.shadowBlur = 26;
        c.shadowOffsetY = 14;
      }
      c.drawImage(plate, -targetW / 2, -targetH / 2, targetW, targetH);
      c.restore();
    }
  }

  function openMockup() {
    $("mockupModal").classList.add("on");
    $("mockEmpty").classList.toggle("hide", !!mock.photo);
    const tpl = byId[state.tplId];
    const img0 = baseCache[state.tplId];
    (img0 || loadBase(state.tplId)).then((img) => {
      const outW = 1400;
      const cv = document.createElement("canvas");
      return renderCanvas(cv, outW, state, state.tplId).then(() => {
        mock.plate = signCrop(cv);
        if (!mock.photo) {
          // 사진이 없으면 안내 화면. 합성 미리보기용 기본 배경은 두지 않는다.
          renderMock();
        } else {
          renderMock();
        }
      });
    });
  }

  $("btnMockup").addEventListener("click", openMockup);
  $("mockClose").addEventListener("click", () => $("mockupModal").classList.remove("on"));
  $("mockChange").addEventListener("click", () => $("mockFile").click());
  $("mockFile").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      mock.photo = img;
      $("mockEmpty").classList.add("hide");
      renderMock();
      toast("외벽 사진을 불러왔습니다");
    };
    img.src = URL.createObjectURL(f);
  });
  $("mockScale").addEventListener("input", (e) => { mock.scale = Number(e.target.value) / 100; $("mockScaleVal").textContent = e.target.value; renderMock(); });
  $("mockRot").addEventListener("input", (e) => { mock.rot = Number(e.target.value); $("mockRotVal").textContent = e.target.value; renderMock(); });
  $("mockShadow").addEventListener("change", (e) => { mock.shadow = e.target.checked; renderMock(); });

  function mockPos(e) {
    const r = mcv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }
  mcv.addEventListener("pointerdown", (e) => {
    if (!mock.photo || !mock.plate) return;
    const p = mockPos(e);
    mock.drag = true;
    mcv.setPointerCapture(e.pointerId);
    mock.offX = mock.x - p.x; mock.offY = mock.y - p.y;
  });
  mcv.addEventListener("pointermove", (e) => {
    if (!mock.drag) return;
    const p = mockPos(e);
    mock.x = Math.min(1.2, Math.max(-0.2, p.x + mock.offX));
    mock.y = Math.min(1.2, Math.max(-0.2, p.y + mock.offY));
    renderMock();
  });
  mcv.addEventListener("pointerup", () => { mock.drag = false; });

  $("mockSave").addEventListener("click", () => {
    if (!mock.photo) { toast("먼저 외벽 사진을 올려 주세요"); return; }
    mcv.toBlob((b) => {
      saveBlob(b, "사인스튜디오_외벽합성_" + byId[state.tplId].no + ".png");
      toast("외벽 합성 이미지 저장");
    }, "image/png");
  });

  /* ── 시안 보관함 ─────────────────────────────────── */
  const ARCH_KEY = "damoajob.signstudio.works.v1";
  function readArch() {
    try { return JSON.parse(localStorage.getItem(ARCH_KEY) || "[]"); } catch (e) { return []; }
  }
  function writeArch(list) {
    try { localStorage.setItem(ARCH_KEY, JSON.stringify(list)); } catch (e) { toast("저장 공간이 부족합니다"); }
    $("archCount").textContent = list.length;
  }

  function saveWork() {
    const tpl = byId[state.tplId];
    const img0 = baseCache[state.tplId];
    (img0 || loadBase(state.tplId)).then((img) => {
      const outW = 420;
      const cv = document.createElement("canvas");
      return renderCanvas(cv, outW, state, state.tplId).then(() => {
        const list = readArch();
        list.unshift({
          id: Date.now(),
          tpl: 0,
          tplId: state.tplId,
          tplNo: tpl.no,
          tplName: tpl.name,
          state: Object.assign({}, state),
          thumb: cv.toDataURL("image/jpeg", 0.72),
          at: new Date().toISOString()
        });
        writeArch(list.slice(0, 40));
        toast("시안 보관함에 저장했습니다");
      });
    });
  }
  $("btnSave").addEventListener("click", saveWork);

  function paintArch() {
    const list = readArch();
    const box = $("archList");
    box.innerHTML = "";
    if (!list.length) {
      box.innerHTML = '<div class="arch-empty">저장된 시안이 없습니다. 상단 [시안 보관]으로 현재 시안을 저장해 보세요.</div>';
      return;
    }
    list.forEach((w) => {
      const d = document.createElement("div");
      d.className = "arch-item";
      d.dataset.id = w.id;
      const t = w.at ? new Date(w.at) : null;
      const when = t ? (t.getMonth() + 1) + "/" + t.getDate() + " " + String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") : "";
      d.innerHTML =
        '<img src="' + w.thumb + '" alt="">' +
        '<div class="meta"><div><b>' + (w.state.name || "시안") + '</b>' +
        '<small>NO.' + w.tplNo + ' ' + w.tplName + ' · ' + when + '</small></div>' +
        '<div class="acts"><button class="link" data-act="load">불러오기</button><button class="link" data-act="del">삭제</button></div></div>';
      d.querySelector('[data-act="load"]').addEventListener("click", () => {
        const s = w.state;
        Object.assign(state, s);
        $("nameInput").value = state.name; $("nameCount").textContent = Array.from(state.name).length;
        $("subInput").value = state.sub; $("contactInput").value = state.contact; $("hoursInput").value = state.hours;
        $("fontSelect").value = state.fontId; setWeight(state.weight);
        $("trackSlider").value = state.track; $("trackVal").textContent = (state.track > 0 ? "+" : "") + state.track;
        $("shadowToggle").checked = state.shadow; $("glowToggle").checked = state.glow;
        paintSwatches();
        selectTemplate(w.tplId);
        $("archModal").classList.remove("on");
        toast("시안을 불러왔습니다");
      });
      d.querySelector('[data-act="del"]').addEventListener("click", () => {
        writeArch(readArch().filter((x) => x.id !== w.id));
        paintArch();
      });
      box.appendChild(d);
    });
  }

  $("btnArchive").addEventListener("click", () => {
    paintArch();
    $("archModal").classList.add("on");
  });
  $("archClose").addEventListener("click", () => $("archModal").classList.remove("on"));
  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => { if (e.target === m) m.classList.remove("on"); });
  });

  /* ── 시작 ────────────────────────────────────────── */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll(".modal.on").forEach((m) => m.classList.remove("on"));
  });

  let rsz;
  window.addEventListener("resize", () => {
    clearTimeout(rsz);
    rsz = setTimeout(refresh, 180);
  });

  paintSwatches();
  setWeight(state.weight);
  paintTemplateInfo();
  paintGrid("all");
  writeArch(readArch());
  $("nameCount").textContent = Array.from(state.name).length;

  const savedTpl = (function () { try { return localStorage.getItem("damoajob.signstudio.last"); } catch (e) { return null; } })();
  if (savedTpl && byId[savedTpl]) {
    state.tplId = savedTpl;
    const t = byId[savedTpl];
    state.fontId = t.font; state.weight = t.weight;
    $("fontSelect").value = t.font; setWeight(t.weight);
    paintTemplateInfo();
  }

  const ready = FONTS.loadAll()
    .then(() => document.fonts.ready)
    .then(() => { paintTemplateInfo(); return refresh(); })
    .then(() => { window.__SIGN_READY = true; });

  window.SIGNAPP = {
    ready,
    state,
    items: ITEMS,
    select: (id, o) => selectTemplate(id, o),
    setState: (patch) => {
      Object.assign(state, patch);
      if (patch.name != null) { $("nameInput").value = state.name; $("nameCount").textContent = Array.from(state.name).length; }
      if (patch.sub != null) $("subInput").value = state.sub;
      if (patch.contact != null) $("contactInput").value = state.contact;
      if (patch.hours != null) $("hoursInput").value = state.hours;
      if (patch.fontId != null) { $("fontSelect").value = state.fontId; }
      if (patch.weight != null) setWeight(state.weight);
      if (patch.finish !== undefined && $("finishSelect")) $("finishSelect").value = state.finish || "";
      if (patch.divider !== undefined && $("dividerSelect")) $("dividerSelect").value = state.divider || "";
      if (patch.color !== undefined) paintSwatches();
      return refresh();
    },
    applySample: (no) => {
      const t = byId[no];
      selectTemplate(no, { applyStyle: true });
      return window.SIGNAPP.setState({
        name: t.sample[0], sub: t.sample[1],
        contact: t.sample[2] || "", hours: "",
        fontId: t.font, subFontId: t.subFont || t.font,
        weight: t.weight, subWeight: t.subWeight || t.weight,
        color: null, track: t.track != null ? t.track : 4,
        subTrack: t.subTrack != null ? t.subTrack : 18,
        finish: null, divider: null
      });
    },
    metrics: () => window.__SIGN_METRICS,
    // A4 시안서 2장을 이미지로 뽑는다 (설명서·시연영상용)
    pdfPages: () => {
      const tpl = byId[state.tplId];
      const now = new Date();
      const dateStr = now.getFullYear() + ". " + String(now.getMonth() + 1).padStart(2, "0") + ". " +
                      String(now.getDate()).padStart(2, "0");
      const img0 = baseCache[state.tplId];
      return (img0 || loadBase(state.tplId)).then((img) => {
        const outW = Math.min(2600, Math.round(img.naturalWidth * (3000 / Math.max(img.naturalWidth, img.naturalHeight))));
        const cv = document.createElement("canvas");
        return renderCanvas(cv, outW, state, state.tplId)
          .then(() => document.fonts.ready)
          .then(() => Promise.all(ITEMS.map((t) => loadThumb(t))))
          .then((thumbs) => [pdfPage1(cv, tpl, dateStr).toDataURL("image/jpeg", 0.92),
                             pdfPage2(tpl, dateStr, thumbs).toDataURL("image/jpeg", 0.92)]);
      });
    },
    exportPng, exportPdf, saveWork,
    signCrop, renderMock,
    openMockup
  };
})();
