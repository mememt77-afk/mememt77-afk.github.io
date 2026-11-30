/* 상장 만들기 — canvas 상장 렌더러 + UI */
(function () {
  "use strict";

  var AW = 2480, AH = 3508;      // A4 300dpi
  var PREV_W = 1240;             // preview backing store (150dpi)
  var TAU = Math.PI * 2;
  var SERIF = '"Noto Serif KR", "Nanum Myeongjo", serif';
  var SANS = '"Noto Sans KR", system-ui, sans-serif';
  var BATANG = '"Gowun Batang", "Noto Serif KR", serif';
  var JUA = '"Jua", "Noto Sans KR", sans-serif';
  var PEN = '"Nanum Pen Script", "Gowun Batang", cursive';
  var GAEGU = '"Gaegu", "Nanum Pen Script", cursive';

  /* ------------------------------------------------------------------ *
   *  작은 도구들
   * ------------------------------------------------------------------ */
  function font(ctx, size, family, weight) {
    ctx.font = (weight || 400) + " " + size + "px " + family;
  }
  function rnd(seed) {
    var s = seed || 1;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }
  function chars(t) { return Array.prototype.slice.call(t || ""); }

  function spacedWidth(ctx, text, sp) {
    var ch = chars(text), w = 0, i;
    for (i = 0; i < ch.length; i++) {
      w += ctx.measureText(ch[i]).width;
      if (i < ch.length - 1) w += sp;
    }
    return w;
  }
  function drawSpaced(ctx, text, cx, base, sp) {
    var ch = chars(text), w = spacedWidth(ctx, text, sp);
    var x = cx - w / 2, old = ctx.textAlign;
    ctx.textAlign = "left";
    for (var i = 0; i < ch.length; i++) {
      ctx.fillText(ch[i], x, base);
      x += ctx.measureText(ch[i]).width + sp;
    }
    ctx.textAlign = old;
    return w;
  }
  function fitFont(ctx, text, maxW, size, family, weight, minSize) {
    var s = size;
    font(ctx, s, family, weight);
    while (ctx.measureText(text).width > maxW && s > (minSize || 40)) {
      s -= 4;
      font(ctx, s, family, weight);
    }
    return s;
  }
  /* 현재 설정된 폰트 크기(px) 읽기 */
  function fontPx(ctx) {
    var m = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
    return m ? parseFloat(m[1]) : 0;
  }
  function splitLong(ctx, word, maxW) {
    var parts = [], rest = word;
    while (rest.length) {
      var k = rest.length;
      while (k > 1 && ctx.measureText(rest.slice(0, k)).width > maxW) k--;
      parts.push(rest.slice(0, k));
      rest = rest.slice(k);
    }
    return parts;
  }
  /* 띄어쓰기 단위로 줄을 바꾼다 (단어가 통째로 잘리지 않게) */
  function wrapLines(ctx, text, maxW) {
    var out = [], paras = String(text || "").split("\n");
    for (var p = 0; p < paras.length; p++) {
      var words = paras[p].split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(""); continue; }
      var cur = "";
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (ctx.measureText(w).width > maxW) {
          if (cur) { out.push(cur); cur = ""; }
          var parts = splitLong(ctx, w, maxW);
          for (var j = 0; j < parts.length - 1; j++) out.push(parts[j]);
          cur = parts[parts.length - 1];
          continue;
        }
        var test = cur ? cur + " " + w : w;
        if (ctx.measureText(test).width <= maxW) cur = test;
        else { out.push(cur); cur = w; }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : [""];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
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

  /* ------------------------------------------------------------------ *
   *  종이 · 장식
   * ------------------------------------------------------------------ */
  var paperCache = [];
  function paperSheet(color, W2, H2) {
    var key = color + "|" + W2;
    for (var i = 0; i < paperCache.length; i++) {
      if (paperCache[i].key === key) return paperCache[i].canvas;
    }
    var c = document.createElement("canvas");
    c.width = W2; c.height = H2;
    var g = c.getContext("2d");
    var k = W2 / AW;
    g.save();
    g.scale(k, k);
    g.fillStyle = color;
    g.fillRect(0, 0, AW, AH);
    var lin = g.createLinearGradient(0, 0, AW * 0.6, AH);
    lin.addColorStop(0, "rgba(255,255,255,.5)");
    lin.addColorStop(0.5, "rgba(255,255,255,0)");
    lin.addColorStop(1, "rgba(150,125,85,.07)");
    g.fillStyle = lin;
    g.fillRect(0, 0, AW, AH);
    var v = g.createRadialGradient(AW * 0.5, AH * 0.42, AH * 0.24, AW * 0.5, AH * 0.5, AH * 0.82);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(95,75,45,.075)");
    g.fillStyle = v;
    g.fillRect(0, 0, AW, AH);
    var r = rnd(20261201);
    g.strokeStyle = "rgba(115,90,55,.05)";
    g.lineWidth = 2;
    g.beginPath();
    for (var i2 = 0; i2 < 300; i2++) {
      var x = r() * AW, y = r() * AH, len = 30 + r() * 80;
      g.moveTo(x, y);
      g.lineTo(x + len, y + (r() - 0.5) * 7);
    }
    g.stroke();
    g.restore();
    paperCache.unshift({ key: key, canvas: c });
    if (paperCache.length > 2) paperCache.pop();
    return c;
  }

  function paper(ctx, p) {
    var sheet = paperSheet(p.paper, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(sheet, 0, 0, AW, AH);
  }

  function cornerMarks(ctx, x0, y0, x1, y1, color, len, lw) {
    var pts = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]];
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "square";
    for (var i = 0; i < pts.length; i++) {
      var x = pts[i][0], y = pts[i][1], dx = pts[i][2], dy = pts[i][3];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dx, dy);
      ctx.beginPath();
      ctx.moveTo(0, len);
      ctx.lineTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(len * 0.34, len * 0.34);
      ctx.lineTo(len * 0.62, len * 0.34);
      ctx.lineTo(len * 0.62, len * 0.62);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function star(ctx, cx, cy, r, color, points, inner) {
    var n = points || 5, k = inner || 0.42;
    ctx.save();
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / n;
      var rr = i % 2 ? r * k : r;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function divider(ctx, cx, y, w, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y);
    ctx.lineTo(cx - 26, y);
    ctx.moveTo(cx + 26, y);
    ctx.lineTo(cx + w / 2, y);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, y - 13);
    ctx.lineTo(cx + 13, y);
    ctx.lineTo(cx, y + 13);
    ctx.lineTo(cx - 13, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* 월계관 — 아래에서 위로 감기는 두 갈래 */
  function laurel(ctx, cx, cy, R, color) {
    ctx.save();
    ctx.translate(cx, cy);
    for (var m = 0; m < 2; m++) {
      ctx.save();
      if (m) ctx.scale(-1, 1);
      var a0 = Math.PI * 0.52, a1 = Math.PI * 1.02;
      ctx.strokeStyle = color;
      ctx.lineWidth = R * 0.026;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.78, a0, a1);
      ctx.stroke();
      for (var i = 0; i <= 7; i++) {
        var t = i / 7;
        var a = a0 + (a1 - a0) * t;
        var len = R * (0.31 - 0.12 * t);
        var bx = Math.cos(a) * R * 0.80, by = Math.sin(a) * R * 0.80;
        ctx.save();
        ctx.translate(bx + Math.cos(a) * len * 0.34, by + Math.sin(a) * len * 0.34);
        ctx.rotate(a + Math.PI / 2 - 0.62);
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.5, len * 0.165, 0, 0, TAU);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
      }
      /* 맨 끝 잎 */
      var ea = a1 + 0.06;
      ctx.save();
      ctx.translate(Math.cos(ea) * R * 0.82, Math.sin(ea) * R * 0.82);
      ctx.rotate(ea + Math.PI / 2 - 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 0.13, R * 0.055, 0, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  /* 잔가지 (감사장) */
  function sprig(ctx, cx, cy, w, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-w / 2, 12);
    ctx.quadraticCurveTo(0, -w * 0.30, w / 2, 12);
    ctx.stroke();
    for (var i = 0; i < 5; i++) {
      var t = (i + 0.6) / 6;
      var x = -w / 2 + w * t;
      var y = quad(-w / 2, 0, w / 2, t, 12, -w * 0.30, 12);
      var up = i % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(up * 0.72);
      ctx.beginPath();
      ctx.ellipse(up * w * 0.055, up * 22, w * 0.055, 22, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(w / 2, 12, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-w / 2, 12, 9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function quad(a, b, c, t, y0, y1, y2) {
    return (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
  }

  function star(ctx, cx, cy, r, color, points, inner) {
    var n = points || 5, k = inner || 0.42;
    ctx.save();
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / n;
      var rr = i % 2 ? r * k : r;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function divider(ctx, cx, y, w, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y);
    ctx.lineTo(cx - 26, y);
    ctx.moveTo(cx + 26, y);
    ctx.lineTo(cx + w / 2, y);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, y - 13);
    ctx.lineTo(cx + 13, y);
    ctx.lineTo(cx, y + 13);
    ctx.lineTo(cx - 13, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function trophy(ctx, cx, cy, w, color) {
    var h = w * 1.0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = w * 0.07;
    ctx.lineCap = "round";
    [-1, 1].forEach(function (d) {
      ctx.beginPath();
      ctx.arc(d * w * 0.46, -h * 0.16, w * 0.17, d > 0 ? -1.25 : Math.PI - 1.25, d > 0 ? 1.25 : Math.PI + 1.25);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, -h * 0.46);
    ctx.bezierCurveTo(-w * 0.44, h * 0.06, -w * 0.2, h * 0.22, 0, h * 0.24);
    ctx.bezierCurveTo(w * 0.2, h * 0.22, w * 0.44, h * 0.06, w * 0.4, -h * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-w * 0.05, h * 0.22, w * 0.1, h * 0.18);
    ctx.beginPath();
    ctx.moveTo(-w * 0.19, h * 0.39);
    ctx.lineTo(w * 0.19, h * 0.39);
    ctx.lineTo(w * 0.25, h * 0.5);
    ctx.lineTo(-w * 0.25, h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function mortarboard(ctx, cx, cy, w, color) {
    var h = w * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.58);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(0, h * 0.58);
    ctx.lineTo(-w * 0.62, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, h * 0.1);
    ctx.lineTo(w * 0.3, h * 0.1);
    ctx.lineTo(w * 0.27, h * 0.6);
    ctx.quadraticCurveTo(0, h * 0.86, -w * 0.27, h * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = w * 0.026;
    ctx.beginPath();
    ctx.moveTo(w * 0.46, -h * 0.06);
    ctx.lineTo(w * 0.5, h * 0.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.05, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function bunting(ctx, x0, y0, x1, y1, colors, n) {
    var sag = Math.abs(x1 - x0) * 0.10 + 40;
    var midX = (x0 + x1) / 2, midY = (y0 + y1) / 2 + sag;
    ctx.save();
    ctx.strokeStyle = "rgba(90,70,50,.35)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX, midY, x1, y1);
    ctx.stroke();
    for (var i = 0; i < n; i++) {
      var t0 = (i + 0.12) / n, t1 = (i + 0.88) / n;
      var p0 = qpt(x0, midX, x1, t0), q0 = qpt(y0, midY, y1, t0);
      var p1 = qpt(x0, midX, x1, t1), q1 = qpt(y0, midY, y1, t1);
      ctx.beginPath();
      ctx.moveTo(p0, q0);
      ctx.lineTo(p1, q1);
      ctx.lineTo((p0 + p1) / 2, Math.max(q0, q1) + 78);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
    }
    ctx.restore();
  }
  function qpt(a, b, c, t) { return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c; }

  function dotsAlongRect(ctx, x, y, w, h, step, colors) {
    var i = 0, t;
    function put(px, py) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, TAU);
      ctx.fill();
      i++;
    }
    for (t = 0; t <= w; t += step) put(x + t, y);
    for (t = 0; t <= h; t += step) put(x + w, y + t);
    for (t = w; t >= 0; t -= step) put(x + t, y + h);
    for (t = h; t >= 0; t -= step) put(x, y + t);
  }

  /* ------------------------------------------------------------------ *
   *  도장(직인)
   * ------------------------------------------------------------------ */
  var sealCache = {};

  function sealTexture(g, S) {
    var r = rnd(4242);
    g.save();
    g.globalCompositeOperation = "destination-out";
    for (var i = 0; i < 150; i++) {
      var a = 0.10 + r() * 0.55;
      g.fillStyle = "rgba(0,0,0," + a.toFixed(3) + ")";
      g.beginPath();
      g.arc(r() * S, r() * S, 1 + r() * 5, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function sealCanvas(text, kind, color) {
    var key = kind + "|" + text + "|" + color;
    if (sealCache[key]) return sealCache[key];
    var S = 760;
    var c = document.createElement("canvas");
    c.width = c.height = S;
    var g = c.getContext("2d");
    var cx = S / 2, cy = S / 2;
    var ch = chars(text);
    g.strokeStyle = color;
    g.fillStyle = color;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";

    if (kind === "square") {
      var pad = S * 0.08, w = S - pad * 2, rr = S * 0.06;
      g.lineWidth = S * 0.05;
      roundRectPath(g, pad, pad, w, w, rr);
      g.stroke();
      g.lineWidth = S * 0.012;
      roundRectPath(g, pad + S * 0.095, pad + S * 0.095, w - S * 0.19, w - S * 0.19, rr * 0.7);
      g.stroke();
      var list;
      if (!ch.length) list = [["인"]];
      else if (ch.length <= 3) list = [ch];
      else {
        var half = Math.ceil(ch.length / 2);
        list = [ch.slice(0, half), ch.slice(half)];
      }
      var fs = Math.min(S * 0.27, (S * 0.60) / Math.max(1, list[0].length));
      for (var col = 0; col < list.length; col++) {
        var arr = list[col];
        var colX = cx + (col - (list.length - 1) / 2) * fs * 1.0;
        g.font = "700 " + Math.round(fs) + "px " + SERIF;
        for (var k = 0; k < arr.length; k++) {
          g.fillText(arr[k], colX, cy + (k - (arr.length - 1) / 2) * fs * 1.0);
        }
      }
    } else if (kind === "oval") {
      var rx = S * 0.43, ry = S * 0.35;
      g.lineWidth = S * 0.042;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      g.stroke();
      g.lineWidth = S * 0.011;
      g.beginPath();
      g.ellipse(cx, cy, rx * 0.86, ry * 0.82, 0, 0, TAU);
      g.stroke();
      var label = ch.length ? ch.join("") : "인";
      var rows = label.length > 5
        ? [label.slice(0, Math.ceil(label.length / 2)), label.slice(Math.ceil(label.length / 2))]
        : [label];
      var fsO = Math.min(S * 0.15, (rx * 1.5) / Math.max(2.4, rows[0].length));
      g.font = "700 " + Math.round(fsO) + "px " + SERIF;
      for (var r2 = 0; r2 < rows.length; r2++) {
        g.fillText(rows[r2], cx, cy + (r2 - (rows.length - 1) / 2) * fsO * 1.15);
      }
    } else {
      var R = S / 2 - 14;
      if (kind === "pen") {
        var pr = rnd(9);
        g.lineWidth = S * 0.045;
        g.lineCap = "round";
        g.beginPath();
        for (var q = 0; q <= 72; q++) {
          var a2 = (q / 72) * TAU;
          var rad = R * (1 + 0.018 * Math.sin(a2 * 3 + 1) + (pr() - 0.5) * 0.012);
          var px = cx + Math.cos(a2) * rad, py = cy + Math.sin(a2) * rad;
          if (q) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath();
        g.stroke();
      } else {
        g.lineWidth = S * 0.044;
        g.beginPath();
        g.arc(cx, cy, R - S * 0.022, 0, TAU);
        g.stroke();
        g.lineWidth = S * 0.011;
        g.beginPath();
        g.arc(cx, cy, R * 0.845, 0, TAU);
        g.stroke();
      }
      var arcText = ch.join("");
      if (arcText) {
        var RF = R * 0.635;
        var n = ch.length;
        var span = Math.min(Math.PI * 1.55, n * 0.42);
        var fsArc = Math.min(S * 0.145, ((RF * span) / Math.max(1.2, n)) * 0.80);
        g.font = "700 " + Math.round(fsArc) + "px " + SERIF;
        for (var i2 = 0; i2 < n; i2++) {
          var an = -Math.PI / 2 - span / 2 + (span * (i2 + 0.5)) / n;
          g.save();
          g.translate(cx + Math.cos(an) * RF, cy + Math.sin(an) * RF);
          g.rotate(an + Math.PI / 2);
          g.fillText(ch[i2], 0, 0);
          g.restore();
        }
      }
      if (kind === "round-star") {
        star(g, cx, cy, S * 0.155, color, 5, 0.45);
      } else {
        g.font = "700 " + Math.round(S * 0.30) + "px " + SERIF;
        g.fillText("인", cx, cy + S * 0.012);
      }
    }
    sealTexture(g, S);
    sealCache[key] = c;
    return c;
  }

  function stampSeal(ctx, x, y, size, text, kind, color, rot, alpha) {
    var c = sealCanvas(text, kind, color);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.9 : alpha;
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.drawImage(c, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   *  텍스트 블록
   * ------------------------------------------------------------------ */
  /* 줄 길이를 고르게 나누는 줄바꿈 (마지막 줄이 한두 글자로 남지 않게) */
  function wrapBalanced(ctx, text, maxW) {
    var first = wrapLines(ctx, text, maxW);
    if (first.length < 2) return first;
    var n = first.length, lo = maxW * 0.40, hi = maxW, best = first;
    for (var k = 0; k < 16; k++) {
      var mid = (lo + hi) / 2;
      var t = wrapLines(ctx, text, mid);
      if (t.length <= n) { best = t; hi = mid; } else { lo = mid; }
    }
    return best;
  }

  function bodyBlock(ctx, text, cx, top, bottom, o) {
    var size = o.size, lines, guard = 0, w = o.maxW;
    do {
      font(ctx, size, o.fam, o.weight || 400);
      lines = wrapBalanced(ctx, text || "", w);
      if (lines.length <= (o.maxLines || 5) || size <= (o.minSize || 46)) break;
      size -= 4;
    } while (++guard < 40);

    var lh = size * (o.lh || 1.9);
    var h = (lines.length - 1) * lh;
    var y = top;
    if (o.center && bottom) y = top + Math.min(o.maxShift == null ? 140 : o.maxShift, Math.max(0, (bottom - top - h) / 2));
    ctx.fillStyle = o.color;
    ctx.textAlign = "center";
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], cx, y + i * lh);
    if (ctx.letterSpacing) ctx.letterSpacing = "0px";
    return y + h;
  }

  /* 이름 + 귀하 */
  function nameBlock(ctx, s, cx, base, o) {
    var nameSize = fitFont(ctx, s.name || "", o.maxW || 1300, o.size, o.fam, o.weight || 900, 40);
    var nw = ctx.measureText(s.name || "").width;
    var gw = 0, gs = Math.round(nameSize * 0.34);
    if (o.guiha) {
      font(ctx, gs, o.fam, 500);
      gw = ctx.measureText("귀하").width + nameSize * 0.14;
    }
    var total = nw + gw;
    var x = cx - total / 2;
    ctx.textAlign = "left";
    font(ctx, nameSize, o.fam, o.weight || 900);
    ctx.fillStyle = o.color;
    ctx.fillText(s.name || "", x, base);
    if (o.guiha) {
      font(ctx, gs, o.fam, 500);
      ctx.fillStyle = o.color2 || o.color;
      ctx.fillText("귀하", x + nw + nameSize * 0.14, base - nameSize * 0.03);
    }
    ctx.textAlign = "center";
    return total;
  }

  /* 제목: 자간·크기를 폭에 맞춰 줄여 그린다 */
  function titleText(ctx, text, cx, base, o) {
    var size = o.size, sp = o.sp, maxW = o.maxW || 1600;
    var minSize = Math.min(o.minSize || 60, 46);
    font(ctx, size, o.fam, o.weight || 900);
    var w = spacedWidth(ctx, text, sp);
    while (w > maxW && sp > 3) { sp *= 0.72; w = spacedWidth(ctx, text, sp); }
    while (w > maxW && size > minSize) {
      size = Math.max(minSize, size - 4);
      font(ctx, size, o.fam, o.weight || 900);
      w = spacedWidth(ctx, text, sp);
    }
    if (o.color) ctx.fillStyle = o.color;
    ctx.save();
    ctx.textAlign = "left";
    var x = cx - w / 2;
    for (var i = 0; i < chars(text).length; i++) {
      var ch = chars(text)[i];
      if (o.strokeColor) {
        ctx.strokeStyle = o.strokeColor;
        ctx.lineWidth = o.strokeW || 2.5;
        ctx.strokeText(ch, x, base);
        if (o.color) ctx.fillStyle = o.color;
        ctx.fillText(ch, x, base);
      } else {
        ctx.fillText(ch, x, base);
      }
      x += ctx.measureText(ch).width + sp;
    }
    ctx.restore();
    return w;
  }

  /* 오른쪽 정렬 텍스트, 왼쪽 끝 x 반환 */
  function textRight(ctx, text, right, base, o) {
    if (!text) return right;
    var size = fitFont(ctx, text, o.maxW || 1100, o.size, o.fam, o.weight || 400, o.minSize || 36);
    ctx.textAlign = "right";
    ctx.fillStyle = o.color;
    ctx.fillText(text, right, base);
    ctx.textAlign = "center";
    return right - ctx.measureText(text).width;
  }

  /* 글자 오른쪽에 도장을 살짝 겹쳐 찍기 */
  function sealAt(ctx, right, base, size, s, kind, color, rot, gap) {
    if (!s.showSeal) return;
    var cx = right + size * (gap == null ? 0.34 : gap);
    var cy = base - size * 0.30;
    stampSeal(ctx, cx, cy, size, s.sealText || s.issuer, kind, color, rot, 0.9);
  }

  var TPL = {};

  /* ================================================================== *
   *  1. 표창장 — 금장 이중 테두리 · 월계관 · 원형 직인
   * ================================================================== */
  TPL.classic = {
    label: "표창장",
    tag: "모범·표창",
    desc: "금빛 이중 테두리에 월계관, 붉은 원형 직인. 가장 격식 있는 표창장.",
    art: { bg: "#fdf8ec", line: "#b38f43", r: "0px" },
    def: {
      title: "표창장", affil: "3학년 2반",
      body: "위 사람은 맡은 바 책임을 다하고 남다른 성실함으로 주위의 귀감이 되었기에 이 표창장을 드립니다.",
      issuer: "행복초등학교", signer: "교장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#fdf8ec", ink: "#22202d", soft: "#5d5847", gold: "#b38f43", goldL: "#d9c690", seal: "#bf3a2b" };
      paper(ctx, p);
      ctx.strokeStyle = p.gold; ctx.lineWidth = 14; ctx.strokeRect(120, 120, AW - 240, AH - 240);
      ctx.strokeStyle = p.goldL; ctx.lineWidth = 3; ctx.strokeRect(166, 166, AW - 332, AH - 332);
      cornerMarks(ctx, 166, 166, AW - 166, AH - 166, p.gold, 92, 5);

      laurel(ctx, AW / 2, 468, 208, p.gold);
      star(ctx, AW / 2, 452, 60, p.gold, 5, 0.44);

      titleText(ctx, s.title, AW / 2, 992, { size: 182, fam: SERIF, weight: 900, sp: 42, maxW: 1620, minSize: 96, color: p.ink });
      divider(ctx, AW / 2, 1076, 430, p.gold);

      if (s.affil) {
        font(ctx, 58, SERIF, 500);
        ctx.fillStyle = p.soft;
        drawSpaced(ctx, s.affil, AW / 2, 1196, 10);
      }
      nameBlock(ctx, s, AW / 2, 1412, { size: 174, fam: SERIF, weight: 900, color: p.ink, color2: p.soft, guiha: true, maxW: 1320 });

      bodyBlock(ctx, s.body, AW / 2, 1590, 2560, {
        size: 94, fam: SERIF, weight: 400, lh: 2.02, maxW: 1700, color: "#39362c", maxLines: 5, minSize: 60, center: true
      });

      var sealSize = 300;
      var sealCx = AW - 292 - sealSize / 2;
      var tRight = sealCx - sealSize / 2 - 18;
      textRight(ctx, s.date, tRight, 2880, { size: 62, fam: SERIF, color: p.soft });
      var line = (s.issuer + " " + s.signer).trim();
      textRight(ctx, line, tRight, 3022, { size: 64, fam: SERIF, weight: 600, color: p.ink, maxW: 1160 });
      if (s.showSeal) {
        stampSeal(ctx, sealCx, 2936, sealSize, s.sealText || s.issuer, "circle", p.seal, -0.04, 0.9);
      }
    }
  };

  /* ================================================================== *
   *  2. 개근상 — 리본 배지 · 민트 한 줄 테두리 · 사각 직인
   * ================================================================== */
  TPL.perfect = {
    label: "개근상",
    tag: "성실·개근",
    desc: "민트빛 리본 배지와 깔끔한 테두리. 학교·회사 개근상에.",
    art: { bg: "#ffffff", line: "#1f7a6b", r: "0px" },
    def: {
      title: "개근상", affil: "2학년 1반",
      body: "위 사람은 한 해 동안 한 번도 빠지지 않고 성실히 학교 생활에 임하였기에 이 상을 드립니다.",
      issuer: "행복초등학교", signer: "교장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#ffffff", ink: "#122b28", teal: "#1f7a6b", tealL: "#8dc3b7", soft: "#4c625e", seal: "#c23a2b", pale: "#eaf5f1" };
      paper(ctx, p);
      ctx.strokeStyle = p.teal; ctx.lineWidth = 3; ctx.strokeRect(150, 150, AW - 300, AH - 300);
      ctx.strokeStyle = p.tealL; ctx.lineWidth = 2; ctx.strokeRect(184, 184, AW - 368, AH - 368);
      ctx.fillStyle = p.teal;
      ctx.fillRect(150, 150, AW - 300, 24);

      /* 리본 배지 */
      var bx = AW / 2, by = 574, R = 134;
      [-1, 1].forEach(function (d) {
        ctx.beginPath();
        ctx.moveTo(bx + d * 24, by + R * 0.62);
        ctx.lineTo(bx + d * 112, by + R * 2.02);
        ctx.lineTo(bx + d * 46, by + R * 1.80);
        ctx.lineTo(bx + d * 40, by + R * 2.26);
        ctx.closePath();
        ctx.fillStyle = p.tealL;
        ctx.fill();
      });
      ctx.beginPath();
      ctx.arc(bx, by, R, 0, TAU);
      ctx.fillStyle = p.teal;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, R * 0.855, 0, TAU);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      font(ctx, 100, SANS, 900);
      ctx.fillText("개근", bx, by + 2);
      font(ctx, 30, SANS, 700);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      drawSpaced(ctx, "PERFECT", bx, by + 78, 3);

      titleText(ctx, s.title, AW / 2, 1272, { size: 160, fam: SANS, weight: 900, sp: 26, maxW: 1500, minSize: 86, color: p.ink });

      ctx.strokeStyle = p.teal;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(AW / 2 - 80, 1332);
      ctx.lineTo(AW / 2 + 80, 1332);
      ctx.stroke();

      if (s.affil) {
        font(ctx, 54, SANS, 700);
        ctx.fillStyle = p.teal;
        drawSpaced(ctx, s.affil, AW / 2, 1452, 8);
      }
      nameBlock(ctx, s, AW / 2, 1650, { size: 170, fam: SANS, weight: 900, color: p.ink, color2: p.soft, guiha: true, maxW: 1300 });

      bodyBlock(ctx, s.body, AW / 2, 1820, 2720, {
        size: 86, fam: SANS, weight: 400, lh: 1.98, maxW: 1620, color: p.soft, maxLines: 5, minSize: 54, center: true
      });

      var sealSize = 250;
      var sealCx = AW - 300 - sealSize / 2;
      var tRight = sealCx - sealSize / 2 - 16;
      ctx.textAlign = "left";
      font(ctx, 56, SANS, 500);
      ctx.fillStyle = p.soft;
      ctx.fillText(s.date, 300, 3000);
      ctx.textAlign = "center";

      var line = (s.issuer + " " + s.signer).trim();
      textRight(ctx, line, tRight, 3000, { size: 62, fam: SANS, weight: 700, color: p.ink, maxW: 1040 });
      if (s.showSeal) {
        stampSeal(ctx, sealCx, 2925, sealSize, s.sealText || s.issuer, "square", p.seal, 0.02, 0.88);
      }

      ctx.strokeStyle = "#dfeae6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(300, 3080);
      ctx.lineTo(AW - 300, 3080);
      ctx.stroke();
    }
  };

  /* ================================================================== *
   *  3. 최우수상 — 버건디·금장 · 트로피 · 금 리본
   * ================================================================== */
  TPL.best = {
    label: "최우수상",
    tag: "성과·수상",
    desc: "버건디와 금색, 트로피 엠블럼. 성과를 크게 세우는 최우수상.",
    art: { bg: "#fffdf7", line: "#6d1f2c", r: "0px" },
    def: {
      title: "최우수상", affil: "5학년 3반",
      body: "위 사람은 뛰어난 재능과 꾸준한 노력으로 가장 빛나는 성과를 이루었기에 이 상을 드립니다.",
      issuer: "행복초등학교", signer: "교장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#fffdf7", ink: "#3a1a20", wine: "#6d1f2c", gold: "#c19a4b", goldL: "#e3cf9c", soft: "#6b5148", seal: "#b8302a" };
      paper(ctx, p);
      ctx.strokeStyle = p.wine; ctx.lineWidth = 30; ctx.strokeRect(104, 104, AW - 208, AH - 208);
      ctx.strokeStyle = p.gold; ctx.lineWidth = 4; ctx.strokeRect(176, 176, AW - 352, AH - 352);
      ctx.strokeStyle = p.goldL; ctx.lineWidth = 2; ctx.strokeRect(198, 198, AW - 396, AH - 396);
      cornerMarks(ctx, 198, 198, AW - 198, AH - 198, p.gold, 96, 4);

      laurel(ctx, AW / 2, 502, 194, p.goldL);
      trophy(ctx, AW / 2, 492, 210, p.gold);

      titleText(ctx, s.title, AW / 2, 1030, { size: 188, fam: SERIF, weight: 900, sp: 40, maxW: 1660, minSize: 96, color: p.wine, strokeColor: p.gold, strokeW: 2.5 });

      ctx.strokeStyle = p.gold;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(AW / 2 - 330, 1132);
      ctx.lineTo(AW / 2 - 34, 1132);
      ctx.moveTo(AW / 2 + 34, 1132);
      ctx.lineTo(AW / 2 + 330, 1132);
      ctx.stroke();
      [0, -62, 62].forEach(function (dx, i) {
        var r = i === 0 ? 17 : 10;
        ctx.fillStyle = i === 0 ? p.gold : p.goldL;
        ctx.beginPath();
        ctx.moveTo(AW / 2 + dx, 1132 - r);
        ctx.lineTo(AW / 2 + dx + r, 1132);
        ctx.lineTo(AW / 2 + dx, 1132 + r);
        ctx.lineTo(AW / 2 + dx - r, 1132);
        ctx.closePath();
        ctx.fill();
      });

      if (s.affil) {
        font(ctx, 58, SERIF, 600);
        ctx.fillStyle = p.soft;
        drawSpaced(ctx, s.affil, AW / 2, 1274, 10);
      }
      nameBlock(ctx, s, AW / 2, 1486, { size: 176, fam: SERIF, weight: 900, color: p.ink, color2: p.soft, guiha: true, maxW: 1300 });

      bodyBlock(ctx, s.body, AW / 2, 1660, 2600, {
        size: 92, fam: SERIF, weight: 400, lh: 2.02, maxW: 1660, color: "#4c3430", maxLines: 5, minSize: 58, center: true
      });

      var sealSize = 300;
      var sealCx = AW - 300 - sealSize / 2;
      var tRight = sealCx - sealSize / 2 - 18;
      textRight(ctx, s.date, tRight, 2890, { size: 62, fam: SERIF, color: p.soft });
      var line = (s.issuer + " " + s.signer).trim();
      textRight(ctx, line, tRight, 3032, { size: 64, fam: SERIF, weight: 700, color: p.ink, maxW: 1120 });
      if (s.showSeal) {
        stampSeal(ctx, sealCx, 2952, sealSize, s.sealText || s.issuer, "round-star", p.seal, 0.05, 0.9);
      }
    }
  };

  function drawSpacedStroke(ctx, text, cx, base, sp) {
    var ch = chars(text), w = spacedWidth(ctx, text, sp), x = cx - w / 2;
    var keep = ctx.strokeStyle, fill = ctx.fillStyle;
    ctx.save();
    ctx.textAlign = "left";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = keep;
    for (var i = 0; i < ch.length; i++) {
      ctx.strokeText(ch[i], x, base);
      x += ctx.measureText(ch[i]).width + sp;
    }
    ctx.restore();
    ctx.fillStyle = fill;
  }

  /* ================================================================== *
   *  4. 수료증 — 남색 학사모 · 괘선 · 서명란 · 타원 직인
   * ================================================================== */
  TPL.course = {
    label: "수료증",
    tag: "교육·수료",
    desc: "남색 학사모와 이중 괘선, 서명란. 교육 과정 수료증에.",
    art: { bg: "#fffdf6", line: "#1d2a44", r: "0px" },
    def: {
      title: "수료증", affil: "직업능력개발 과정",
      body: "위 사람은 소정의 교육 과정을 성실히 이수하고 그 자격을 갖추었으므로 이 수료증을 드립니다.",
      issuer: "행복교육원", signer: "원장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#fffdf6", ink: "#1d2a44", navy: "#1d2a44", gold: "#b08b47", soft: "#5d6373", seal: "#b8302a", line: "#cfd4dd" };
      paper(ctx, p);
      ctx.strokeStyle = p.navy; ctx.lineWidth = 4; ctx.strokeRect(196, 196, AW - 392, AH - 392);
      ctx.strokeStyle = p.line; ctx.lineWidth = 1.5; ctx.strokeRect(224, 224, AW - 448, AH - 448);
      filigree(ctx, 250, 250, 1, 1, p.gold);
      filigree(ctx, AW - 250, 250, -1, 1, p.gold);
      filigree(ctx, 250, AH - 250, 1, -1, p.gold);
      filigree(ctx, AW - 250, AH - 250, -1, -1, p.gold);

      mortarboard(ctx, AW / 2, 456, 214, p.navy);

      font(ctx, 32, SANS, 700);
      ctx.fillStyle = p.gold;
      drawSpaced(ctx, "CERTIFICATE", AW / 2, 672, 16);

      titleText(ctx, s.title, AW / 2, 924, { size: 198, fam: SERIF, weight: 900, sp: 56, maxW: 1500, minSize: 96, color: p.navy });

      ctx.strokeStyle = p.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(AW / 2 - 300, 978);
      ctx.lineTo(AW / 2 + 300, 978);
      ctx.stroke();

      if (s.affil) {
        font(ctx, 54, SANS, 500);
        ctx.fillStyle = p.soft;
        drawSpaced(ctx, s.affil, AW / 2, 1100, 6);
      }
      nameBlock(ctx, s, AW / 2, 1330, { size: 170, fam: SERIF, weight: 900, color: p.ink, color2: p.soft, guiha: true, maxW: 1320 });

      ctx.strokeStyle = p.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(AW / 2 - 620, 1382);
      ctx.lineTo(AW / 2 + 620, 1382);
      ctx.stroke();

      bodyBlock(ctx, s.body, AW / 2, 1560, 2660, {
        size: 88, fam: SERIF, weight: 400, lh: 2.02, maxW: 1620, color: "#3d4354", maxLines: 5, minSize: 56, center: true
      });

      /* 하단: 날짜 · 기관+도장 · 서명 */
      var rowY = 2960;
      ctx.strokeStyle = p.line;
      ctx.lineWidth = 1.5;
      [AW * 0.24, AW * 0.76].forEach(function (x) {
        ctx.beginPath();
        ctx.moveTo(x - 250, rowY);
        ctx.lineTo(x + 250, rowY);
        ctx.stroke();
      });
      font(ctx, 34, SANS, 700);
      ctx.fillStyle = p.gold;
      ctx.textAlign = "left";
      ctx.fillText("DATE", AW * 0.24 - 250, rowY + 52);
      ctx.fillText("SIGNATURE", AW * 0.76 - 250, rowY + 52);
      ctx.textAlign = "center";

      font(ctx, 54, SERIF, 500);
      ctx.fillStyle = p.ink;
      ctx.fillText(s.date, AW * 0.24, rowY - 30);
      ctx.fillText(s.signer || "", AW * 0.76, rowY - 30);

      fitFont(ctx, s.issuer, 620, 60, SERIF, 700, 36);
      var instW = ctx.measureText(s.issuer).width;
      var instCx = AW / 2 - 130;
      ctx.fillStyle = p.ink;
      ctx.fillText(s.issuer, instCx, 2800);
      if (s.showSeal) {
        var ovalW = 226;
        stampSeal(ctx, instCx + instW / 2 + 40 + ovalW / 2, 2756, ovalW, s.sealText || s.issuer, "oval", p.seal, -0.03, 0.9);
      }
    }
  };

  function filigree(ctx, x, y, dx, dy, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dx, dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 150);
    ctx.lineTo(0, 40);
    ctx.quadraticCurveTo(0, 0, 40, 0);
    ctx.lineTo(150, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 96);
    ctx.quadraticCurveTo(0, 60, 40, 60);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(74, 34, 16, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(22, 22, 6, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  /* ================================================================== *
   *  5. 감사장 — 세이지 잔가지 · 부드러운 괘선 · 왼쪽 도장
   * ================================================================== */
  TPL.thanks = {
    label: "감사장",
    tag: "감사·격려",
    desc: "세이지색 잔가지와 부드러운 괘선. 봉사·후원 감사장에.",
    art: { bg: "#fdfaf1", line: "#6f7f63", r: "0px" },
    def: {
      title: "감사장", affil: "행복 나눔 봉사단",
      body: "따뜻한 마음과 아낌없는 도움으로 우리에게 큰 힘이 되어 주셨기에 깊은 감사의 마음을 전합니다.",
      issuer: "행복복지재단", signer: "이사장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#fdfaf1", ink: "#2f382b", sage: "#6f7f63", sageL: "#b9c4ac", warm: "#b98a55", soft: "#5f6a57", seal: "#b8302a" };
      paper(ctx, p);
      ctx.strokeStyle = p.sage; ctx.lineWidth = 3; ctx.strokeRect(180, 180, AW - 360, AH - 360);
      ctx.strokeStyle = p.sageL; ctx.lineWidth = 2; ctx.strokeRect(212, 212, AW - 424, AH - 424);
      sprig(ctx, AW / 2, 408, 210, p.sageL);

      titleText(ctx, s.title, AW / 2, 900, { size: 172, fam: BATANG, weight: 700, sp: 46, maxW: 1500, minSize: 92, color: p.ink });

      ctx.strokeStyle = p.warm;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(AW / 2 - 200, 954);
      ctx.lineTo(AW / 2 + 200, 954);
      ctx.stroke();

      if (s.affil) {
        font(ctx, 56, BATANG, 400);
        ctx.fillStyle = p.soft;
        drawSpaced(ctx, s.affil, AW / 2, 1082, 8);
      }
      nameBlock(ctx, s, AW / 2, 1330, { size: 180, fam: BATANG, weight: 700, color: p.ink, color2: p.soft, guiha: true, maxW: 1320 });

      bodyBlock(ctx, s.body, AW / 2, 1520, 2600, {
        size: 96, fam: BATANG, weight: 400, lh: 2.1, maxW: 1680, color: "#414a3c", maxLines: 5, minSize: 62, center: true
      });

      var rightEdge = AW - 340;
      textRight(ctx, s.date, rightEdge, 2890, { size: 62, fam: BATANG, color: p.soft });
      var line = (s.issuer + " " + s.signer).trim();
      textRight(ctx, line, rightEdge, 3032, { size: 64, fam: BATANG, weight: 700, color: p.ink, maxW: 1080 });
      if (s.showSeal) {
        stampSeal(ctx, AW * 0.235, 2920, 270, s.sealText || s.issuer, "circle", p.seal, -0.07, 0.88);
      }
    }
  };

  /* ================================================================== *
   *  6. 가족·유머 상장 — 코랄 가랜드 · 리본 제목 · 손글씨 도장
   * ================================================================== */
  TPL.family = {
    label: "가족 상장",
    tag: "가족·유머",
    desc: "색색 가랜드와 손글씨. 생일·집안 행사·장난 상장에 딱.",
    art: { bg: "#fff7ea", line: "#e2574c", r: "10px" },
    def: {
      title: "가족 표창장", affil: "우리 가족",
      body: "위 사람은 늘 가족을 먼저 생각하고 웃음으로 집을 밝혀 주었으므로 온 가족의 마음을 담아 이 상을 드립니다.",
      issuer: "우리 가족 일동", signer: "가족 대표 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#fff7ea", ink: "#3a2b23", coral: "#e2574c", mustard: "#e9a13b", teal: "#3f9c8c", soft: "#6d5546", seal: "#cf3f34" };
      paper(ctx, p);
      ctx.save();
      ctx.strokeStyle = p.coral;
      ctx.lineWidth = 8;
      ctx.setLineDash([46, 26]);
      roundRectPath(ctx, 128, 128, AW - 256, AH - 256, 96);
      ctx.stroke();
      ctx.restore();

      bunting(ctx, 200, 250, 860, 330, [p.coral, p.mustard, p.teal, "#8d7ad1"], 5);
      bunting(ctx, AW - 200, 250, AW - 860, 330, [p.mustard, p.teal, p.coral, "#8d7ad1"], 5);

      var ty = 720;
      var tSize = fitFont(ctx, s.title, 1320, 150, JUA, 400, 58);
      var tw = Math.min(1640, Math.max(700, ctx.measureText(s.title).width + 250));
      ribbonBanner(ctx, AW / 2, ty, tw, 208 * Math.min(1, 0.72 + tSize / 420), p.coral, "#c8433a");
      ctx.fillStyle = "#fff8ec";
      ctx.fillText(s.title, AW / 2, ty + 50 * Math.min(1, 0.72 + tSize / 420));

      if (s.affil) {
        font(ctx, 62, JUA, 400);
        ctx.fillStyle = p.teal;
        drawSpaced(ctx, s.affil, AW / 2, 1032, 8);
      }
      font(ctx, 192, JUA, 400);
      fitFont(ctx, s.name, 1340, 192, JUA, 400, 80);
      ctx.fillStyle = p.ink;
      ctx.fillText(s.name, AW / 2, 1268);
      var nw = ctx.measureText(s.name).width;
      ctx.strokeStyle = p.mustard;
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(AW / 2 - nw / 2 - 24, 1318);
      ctx.quadraticCurveTo(AW / 2, 1352, AW / 2 + nw / 2 + 24, 1316);
      ctx.stroke();

      bodyBlock(ctx, s.body, AW / 2, 1490, 2620, {
        size: 112, fam: PEN, weight: 400, lh: 1.86, maxW: 1660, color: "#4a382c", maxLines: 5, minSize: 68, center: true
      });

      var rightEdge = AW - 330;
      textRight(ctx, s.date, rightEdge, 2870, { size: 78, fam: PEN, color: p.soft });
      textRight(ctx, s.issuer, rightEdge, 2980, { size: 82, fam: JUA, color: p.ink, maxW: 940 });
      textRight(ctx, s.signer, rightEdge, 3086, { size: 70, fam: PEN, color: p.soft, maxW: 940 });
      if (s.showSeal) {
        stampSeal(ctx, AW * 0.30, 2965, 250, s.sealText || s.issuer, "pen", p.seal, -0.12, 0.85);
      }
      star(ctx, 296, 300, 32, p.mustard, 5, 0.45);
      star(ctx, AW - 316, 296, 24, p.teal, 5, 0.45);
      star(ctx, 340, AH - 320, 26, p.coral, 5, 0.45);
    }
  };

  function ribbonBanner(ctx, cx, cy, w, h, color, dark) {
    var x0 = cx - w / 2, x1 = cx + w / 2;
    ctx.fillStyle = dark;
    [[x0, -1], [x1, 1]].forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(v[0], cy - h / 2);
      ctx.lineTo(v[0] + v[1] * 118, cy - h / 2 - 14);
      ctx.lineTo(v[0] + v[1] * 118, cy + h / 2 + 14);
      ctx.lineTo(v[0], cy + h / 2);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = color;
    roundRectPath(ctx, x0, cy - h / 2, w, h, 16);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.18)";
    roundRectPath(ctx, x0 + 18, cy - h / 2 + 16, w - 36, 18, 9);
    ctx.fill();
  }

  /* ================================================================== *
   *  7. 어린이 칭찬장 — 파스텔 물방울 테두리 · 별 배지
   * ================================================================== */
  TPL.kids = {
    label: "칭찬장",
    tag: "어린이·칭찬",
    desc: "파스텔 물방울 테두리와 별 배지. 어린이집·유치원 칭찬장.",
    art: { bg: "#ffffff", line: "#3f9ce0", r: "14px" },
    def: {
      title: "칭찬장", affil: "해님반",
      body: "위 어린이는 오늘도 스스로 씩씩하게 해내고 친구에게 다정했으므로 이 칭찬장을 드립니다.",
      issuer: "행복어린이집", signer: "원장 ○○○"
    },
    draw: function (ctx, s) {
      var p = { paper: "#f7fcff", ink: "#26324c", sky: "#3f9ce0", lav: "#9b8ce8", mint: "#5fc9b5", soft: "#5b6a86", seal: "#c93f5c" };
      paper(ctx, p);
      dotsAlongRect(ctx, 132, 132, AW - 264, AH - 264, 74, [p.sky, p.lav, p.mint, "#f2b950"]);
      ctx.strokeStyle = p.sky;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 186, 186, AW - 372, AH - 372, 46);
      ctx.stroke();

      var bx = AW / 2, by = 580, R = 158;
      [-1, 1].forEach(function (d) {
        ctx.beginPath();
        ctx.moveTo(bx + d * 26, by + R * 0.55);
        ctx.lineTo(bx + d * 126, by + R * 1.86);
        ctx.lineTo(bx + d * 54, by + R * 1.70);
        ctx.lineTo(bx + d * 46, by + R * 2.14);
        ctx.closePath();
        ctx.fillStyle = p.lav;
        ctx.fill();
      });
      star(ctx, bx, by, R, p.sky, 12, 0.79);
      ctx.fillStyle = "#ffffff";
      font(ctx, 84, JUA, 400);
      ctx.fillText("칭찬", bx, by + 25);

      titleText(ctx, s.title, AW / 2, 1170, { size: 162, fam: JUA, weight: 400, sp: 26, maxW: 1450, minSize: 84, color: p.sky });

      if (s.affil) {
        font(ctx, 62, JUA, 400);
        ctx.fillStyle = p.lav;
        drawSpaced(ctx, s.affil, AW / 2, 1284, 8);
      }
      font(ctx, 196, JUA, 400);
      fitFont(ctx, s.name, 1340, 196, JUA, 400, 80);
      ctx.fillStyle = p.ink;
      ctx.fillText(s.name, AW / 2, 1520);

      bodyBlock(ctx, s.body, AW / 2, 1730, 2660, {
        size: 118, fam: GAEGU, weight: 400, lh: 1.86, maxW: 1580, color: "#41506e", maxLines: 5, minSize: 62, center: true
      });

      ctx.textAlign = "center";
      font(ctx, 52, JUA, 400);
      ctx.fillStyle = p.soft;
      ctx.fillText(s.date, AW / 2, 2790);
      font(ctx, 76, JUA, 400);
      ctx.fillStyle = p.ink;
      ctx.fillText(s.issuer, AW / 2, 2896);
      font(ctx, 52, JUA, 400);
      ctx.fillStyle = p.soft;
      ctx.fillText(s.signer, AW / 2, 2980);

      if (s.showSeal) {
        stampSeal(ctx, AW * 0.76, 2850, 240, s.sealText || s.issuer, "round-star", p.seal, 0.1, 0.86);
      }

      var r = rnd(77);
      for (var i = 0; i < 22; i++) {
        var px = 260 + r() * (AW - 520), py = 230 + r() * 230;
        if (Math.abs(px - AW / 2) < 320) continue;
        ctx.fillStyle = [p.sky, p.lav, p.mint, "#f2b950"][i % 4];
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(px, py, 6 + r() * 6, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  };


  var ORDER = ["classic", "perfect", "best", "course", "thanks", "family", "kids"];

  /* ------------------------------------------------------------------ *
   *  상태 · 렌더
   * ------------------------------------------------------------------ */
  var state = { tpl: "classic", title: "", name: "홍길동", affil: "", body: "", date: "", issuer: "", signer: "", seal: "", showSeal: true };
  var dirty = {};

  function today() {
    var d = new Date();
    return d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일";
  }

  function applyTemplate(id, resetText) {
    var t = TPL[id];
    state.tpl = id;
    var d = t.def;
    if (resetText) {
      state.title = d.title; state.affil = d.affil; state.body = d.body;
      state.issuer = d.issuer; state.signer = d.signer;
      dirty = {};
    } else {
      if (!dirty.title) state.title = d.title;
      if (!dirty.affil) state.affil = d.affil;
      if (!dirty.body) state.body = d.body;
      if (!dirty.issuer) state.issuer = d.issuer;
      if (!dirty.signer) state.signer = d.signer;
    }
    if (!state.date) state.date = today();
    syncInputs();
    render();
  }

  function resolved() {
    return {
      title: state.title || "표창장",
      name: state.name || "",
      affil: state.affil || "",
      body: state.body || "",
      date: state.date || today(),
      issuer: state.issuer || "",
      signer: state.signer || "",
      sealText: (state.seal || state.issuer || "").replace(/\s+/g, ""),
      showSeal: state.showSeal
    };
  }

  function paint(ctx, s) {
    ctx.save();
    ctx.clearRect(0, 0, AW, AH);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    TPL[s.tpl].draw(ctx, s);
    ctx.restore();
  }

  var previewCanvas = document.getElementById("paper");
  var pctx = previewCanvas.getContext("2d");

  function renderPreview() {
    var s = resolved();
    s.tpl = state.tpl;
    pctx.save();
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    pctx.scale(previewCanvas.width / AW, previewCanvas.width / AW);
    paint(pctx, s);
    pctx.restore();
  }

  function renderFull() {
    var c = document.createElement("canvas");
    c.width = AW; c.height = AH;
    var g = c.getContext("2d");
    paint(g, Object.assign({ tpl: state.tpl }, resolved()));
    return c;
  }

  var raf = 0;
  function render() {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      raf = 0;
      renderPreview();
    });
  }

  /* ------------------------------------------------------------------ *
   *  UI
   * ------------------------------------------------------------------ */
  var $ = function (id) { return document.getElementById(id); };

  function buildChips() {
    var box = $("tpls");
    var html = "";
    ORDER.forEach(function (id) {
      var t = TPL[id];
      html += '<button type="button" class="tpl" role="radio" aria-checked="false" data-tpl="' + id + '"' +
        ' style="--t-bg:' + t.art.bg + ';--t-line:' + t.art.line + ';--t-r:' + t.art.r + '">' +
        '<span class="tpl-art"><i></i></span><span class="tpl-name">' + t.label + "</span></button>";
    });
    box.innerHTML = html;
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tpl]");
      if (!b) return;
      selectTemplate(b.getAttribute("data-tpl"));
      if (window.gtag) gtag("event", "award_template", { template: state.tpl });
    });
  }

  function buildInfo() {
    var ul = $("tplList");
    var html = "";
    ORDER.forEach(function (id) {
      var t = TPL[id];
      html += "<li><b>" + t.label + "</b><span>" + t.desc + "</span></li>";
    });
    ul.innerHTML = html;
  }

  function markChips() {
    var nodes = document.querySelectorAll(".tpl");
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute("data-tpl") === state.tpl;
      nodes[i].classList.toggle("is-on", on);
      nodes[i].setAttribute("aria-checked", on ? "true" : "false");
    }
    $("tplNote").textContent = TPL[state.tpl].desc;
  }

  function selectTemplate(id) {
    if (!TPL[id] || state.tpl === id) { markChips(); return; }
    applyTemplate(id);
    markChips();
  }

  function syncInputs() {
    $("fTitle").value = state.title;
    $("fName").value = state.name;
    $("fAffil").value = state.affil;
    $("fBody").value = state.body;
    $("fDate").value = state.date;
    $("fIssuer").value = state.issuer;
    $("fSigner").value = state.signer;
    $("fSeal").value = state.seal;
    $("fSealOn").checked = !!state.showSeal;
  }

  function bindField(id, key, flag) {
    var el = $(id);
    el.addEventListener("input", function () {
      state[key] = el.value;
      if (flag) dirty[flag] = true;
      render();
    });
  }

  /* ----- 탭 ----- */
  function setView(view) {
    var isEdit = view === "edit";
    $("tabEdit").classList.toggle("is-on", isEdit);
    $("tabView").classList.toggle("is-on", !isEdit);
    $("tabEdit").setAttribute("aria-selected", isEdit ? "true" : "false");
    $("tabView").setAttribute("aria-selected", !isEdit ? "true" : "false");
    $("panelEdit").classList.toggle("is-hidden", !isEdit);
    $("panelView").classList.toggle("is-hidden", isEdit);
    if (!isEdit) {
      renderPreview();
      var bar = document.getElementById("tabs");
      if (window.innerWidth <= 860 && bar) {
        var top = bar.getBoundingClientRect().top + window.scrollY - 8;
        window.scrollTo({ top: top, behavior: "smooth" });
      }
      if (window.gtag) gtag("event", "award_view_preview", { template: state.tpl });
    }
  }

  /* ----- 토스트 ----- */
  var toastTimer = 0;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("on"); }, 2600);
  }

  /* ----- 저장 ----- */
  function safeName(s) {
    return (s || "상장").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "_").slice(0, 24);
  }

  function savePng() {
    var c = renderFull();
    var fname = safeName(state.title) + "_" + safeName(state.name) + "_A4.png";
    var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    function done(blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      if (isIOS) toast("이미지를 꾹 눌러 ‘사진에 저장’을 선택하세요");
      else toast("A4 300dpi PNG로 저장했어요");
      if (window.gtag) gtag("event", "award_save_png", { template: state.tpl });
    }
    if (c.toBlob) {
      c.toBlob(function (b) { b ? done(b) : fallback(); }, "image/png");
    } else fallback();

    function fallback() {
      var url = c.toDataURL("image/png");
      var a = document.createElement("a");
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      toast("A4 300dpi PNG로 저장했어요");
      if (window.gtag) gtag("event", "award_save_png", { template: state.tpl });
    }
  }

  /* ----- 인쇄 ----- */
  function printA4() {
    var c = renderFull();
    var data = c.toDataURL("image/png");
    var title = safeName(state.title);
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + title + '</title>' +
      '<style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff}' +
      'img{display:block;width:210mm;height:297mm;object-fit:contain}' +
      '@media screen{body{padding:10px;background:#eee}img{margin:0 auto;box-shadow:0 2px 12px rgba(0,0,0,.2)}}</style>' +
      '</head><body><img id="p" src="' + data + '"></body></html>';

    var old = document.getElementById("printFrame");
    if (old) old.remove();
    var ifr = document.createElement("iframe");
    ifr.id = "printFrame";
    ifr.setAttribute("aria-hidden", "true");
    ifr.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
    document.body.appendChild(ifr);
    var doc = ifr.contentWindow.document;
    doc.open(); doc.write(html); doc.close();
    var img = doc.getElementById("p");
    var go = function () {
      try {
        ifr.contentWindow.focus();
        ifr.contentWindow.print();
      } catch (e) {
        window.open("", "_blank");
        toast("인쇄 창을 직접 열어 주세요");
      }
      if (window.gtag) gtag("event", "award_print", { template: state.tpl });
    };
    if (img && !img.complete) img.onload = function () { setTimeout(go, 120); };
    else setTimeout(go, 220);
    setTimeout(function () { if (ifr.parentNode) ifr.remove(); }, 60000);
  }

  /* ----- 링크 ----- */
  function encodeState() {
    var o = {
      t: state.tpl, i: state.title, n: state.name, a: state.affil,
      b: state.body, d: state.date, s: state.issuer, g: state.signer,
      e: state.seal, v: state.showSeal ? 1 : 0
    };
    var json = JSON.stringify(o);
    var bytes = new TextEncoder().encode(json);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeState(hash) {
    try {
      var b64 = hash.replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var o = JSON.parse(new TextDecoder().decode(bytes));
      if (o && TPL[o.t]) return o;
    } catch (e) { }
    return null;
  }

  function shareLink() {
    var url = location.origin + location.pathname + "#s=" + encodeState();
    if (window.gtag) gtag("event", "award_share", { template: state.tpl });
    if (navigator.share && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
      navigator.share({ title: "상장 만들기", text: "내가 만든 상장을 열어 볼 수 있어요", url: url })
        .catch(function () { copy(url); });
      return;
    }
    copy(url);
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("링크를 복사했어요"); },
        function () { legacyCopy(text); });
    } else legacyCopy(text);
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast("링크를 복사했어요"); }
    catch (e) { toast("주소창의 링크를 복사해 주세요"); }
    ta.remove();
  }

  /* ----- 초기화 ----- */
  function readHash() {
    var m = /#s=([A-Za-z0-9\-_]+)/.exec(location.hash || "");
    if (!m) return false;
    var o = decodeState(m[1]);
    if (!o) return false;
    state.tpl = o.t;
    state.title = o.i || "";
    state.name = o.n || "";
    state.affil = o.a || "";
    state.body = o.b || "";
    state.date = o.d || today();
    state.issuer = o.s || "";
    state.signer = o.g || "";
    state.seal = o.e || "";
    state.showSeal = o.v !== 0;
    dirty = { title: true, affil: true, body: true, issuer: true, signer: true };
    return true;
  }

  function init() {
    if (!readHash()) {
      applyTemplate("classic", true);
      state.date = today();
      syncInputs();
      markChips();
    } else {
      syncInputs();
      markChips();
      render();
    }
    buildChips();
    markChips();

    bindField("fTitle", "title", "title");
    bindField("fName", "name", "name");
    bindField("fAffil", "affil", "affil");
    bindField("fBody", "body", "body");
    bindField("fDate", "date", "date");
    bindField("fIssuer", "issuer", "issuer");
    bindField("fSigner", "signer", "signer");
    bindField("fSeal", "seal", "seal");
    $("fSealOn").addEventListener("change", function () {
      state.showSeal = this.checked;
      render();
    });
    $("btnReset").addEventListener("click", function () {
      applyTemplate(state.tpl, true);
      markChips();
      toast("기본값으로 되돌렸어요");
    });

    $("tabEdit").addEventListener("click", function () { setView("edit"); });
    $("tabView").addEventListener("click", function () { setView("view"); });
    $("btnGoView").addEventListener("click", function () { setView("view"); });

    $("btnPng").addEventListener("click", savePng);
    $("btnPrint").addEventListener("click", printA4);
    $("btnShare").addEventListener("click", shareLink);

    document.querySelectorAll("[data-offer]").forEach(function (a) {
      a.addEventListener("click", function () {
        if (window.gtag) gtag("event", "award_offer_click", { offer: a.getAttribute("data-offer") });
      });
    });

    buildInfo();
    render();
    /* 폰트 준비되면 다시 그린다 */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { sealCache = {}; renderPreview(); });
    }
    window.addEventListener("resize", function () {
      if (window.innerWidth <= 860) return;
      renderPreview();
    });
    window.addEventListener("hashchange", function () {
      if (readHash()) { syncInputs(); markChips(); renderPreview(); }
    });
  }

  /* 폰트 선반입 */
  function preloadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var specs = [
      '400 100px "Noto Serif KR"', '600 100px "Noto Serif KR"', '700 100px "Noto Serif KR"', '900 100px "Noto Serif KR"',
      '400 100px "Noto Sans KR"', '700 100px "Noto Sans KR"', '900 100px "Noto Sans KR"',
      '400 100px "Gowun Batang"', '700 100px "Gowun Batang"',
      '400 100px "Jua"', '400 100px "Nanum Pen Script"', '400 100px "Gaegu"'
    ];
    return Promise.all(specs.map(function (sp) {
      return document.fonts.load(sp).catch(function () { });
    }));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else start();

  function start() {
    preloadFonts().then(function () {
      init();
      setTimeout(function () { renderPreview(); }, 240);
    });
  }
})();
