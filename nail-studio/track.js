/* ============================================================
   track.js · v2.5 — 카메라 실시간 AI 추적 (MediaPipe Tasks Vision)
   ------------------------------------------------------------
   리플릿 CHECKPICK(independent-creator.replit.app/nail)과 같은 방식입니다.
     · @mediapipe/tasks-vision 의 HandLandmarker / FaceLandmarker
     · runningMode 'VIDEO' · GPU delegate 우선 → 실패하면 CPU
     · requestAnimationFrame 루프에서 40ms(≈25fps) 간격으로 detectForVideo()
     · 손: 21개 관절 뼈대 + 손톱 5곳(랜드마크 4·8·12·16·20) 가이드
     · 얼굴: 468개 윤곽 중 얼굴 테두리 + 이마 헤어라인을 따라가는 얇은 프레임
   ------------------------------------------------------------
   안전장치
     · 카메라를 닫거나 촬영하면 루프를 즉시 멈추고 캔버스를 지운다.
     · 로컬 vendor/mediapipe 를 먼저 쓰고, 실패하면 CDN으로 넘어간다.
     · 둘 다 실패하거나 저사양이면 조용히 꺼지고, v2.4 정적 가이드로
       촬영은 그대로 된다. (추적 때문에 카메라가 막히지 않는다)
   ============================================================ */
(function () {
  'use strict';

  var VS = '1.4.0';
  var LOCAL = 'vendor/mediapipe/';
  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VS;
  var MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/';

  var SOURCES = [
    {
      tag: '로컬',
      mod: LOCAL + 'vision_bundle.js',
      wasm: LOCAL + 'wasm',
      hand: LOCAL + 'models/hand_landmarker.task',
      face: LOCAL + 'models/face_landmarker.task'
    },
    {
      tag: 'CDN',
      mod: CDN + '/vision_bundle.mjs',
      wasm: CDN + '/wasm',
      hand: MODEL_CDN + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
      face: MODEL_CDN + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task'
    }
  ];

  /* 21개 손 관절 뼈대 */
  var HAND_CONN = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17]
  ];
  /* 손톱이 붙는 손가락: DIP(손톱 뿌리) · TIP(손끝) · MCP(손가락 폭 기준) */
  var FINGERS = [
    { dip: 6, tip: 8, mcp: 5 },
    { dip: 10, tip: 12, mcp: 9 },
    { dip: 14, tip: 16, mcp: 13 },
    { dip: 18, tip: 20, mcp: 17 },
    { dip: 3, tip: 4, mcp: 2 }
  ];
  var TIPS = [4, 8, 12, 16, 20];

  /* 얼굴 테두리(윤곽)와 이마 헤어라인 — MediaPipe FaceMesh 표준 인덱스 */
  var FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
    400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  var HAIRLINE = [127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251];

  var PINK = 'rgba(255,42,122,';
  var cache = {};   /* kind → Promise<{landmarker}> (모델은 한 번만 올린다) */
  var state = null;

  function $(id) { return document.getElementById(id); }

  /* ---------- 모델 준비 ---------- */
  /* GPU delegate는 WebGL이 없는 기기에서 실패 응답 없이 멈춰 버리는 경우가 있어,
     6초 안에 안 끝나면 그대로 버리고 CPU로 간다. 늦게 성공한 쪽은 닫아 준다. */
  function limit(promise, ms, tag) {
    return new Promise(function (res, rej) {
      var done = false;
      var to = setTimeout(function () {
        if (done) return;
        done = true;
        rej(new Error(tag + ' 시간 초과'));
      }, ms);
      promise.then(function (v) {
        if (done) { try { v.close(); } catch (e) {} return; }
        done = true; clearTimeout(to); res(v);
      }, function (e) {
        if (done) return;
        done = true; clearTimeout(to); rej(e);
      });
    });
  }

  /* WebGL이 진짜 GPU인지 가볍게 확인 — 소프트웨어 렌더(SwiftShader)면 CPU로 바로 간다.
     GPU 초기화가 아무 응답 없이 메인 스레드를 막는 기기가 있어서 미리 거른다. */
  function gpuOk() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      var ex = gl.getExtension('WEBGL_debug_renderer_info');
      var name = ex ? String(gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) || '') : '';
      if (/swiftshader|software|llvmpipe|basic render|angle \(google, vulkan 1\.0 \(swiftshader/i.test(name)) return false;
      return true;
    } catch (e) { return false; }
  }

  function build(src, kind) {
    return import(src.mod).then(function (lib) {
      var FR = lib.FilesetResolver;
      var LM = kind === 'hair' ? lib.FaceLandmarker : lib.HandLandmarker;
      if (!FR || !LM) throw new Error('Landmarker를 찾지 못했어요');
      return FR.forVisionTasks(src.wasm).then(function (fileset) {
        var opt = kind === 'hair'
          ? { runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5 }
          : { runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 };
        var model = kind === 'hair' ? src.face : src.hand;
        function make(delegate) {
          var o = { baseOptions: { modelAssetPath: model, delegate: delegate } };
          for (var k in opt) o[k] = opt[k];
          return LM.createFromOptions(fileset, o);
        }
        return (gpuOk() ? limit(make('GPU'), 6000, 'GPU') : Promise.reject(new Error('GPU 없음')))
          .catch(function () { return make('CPU'); });
      });
    });
  }

  function trySource(i, kind) {
    if (i >= SOURCES.length) return Promise.reject(new Error('추적 모델을 불러오지 못했어요'));
    var src = source(i);
    return build(src, kind).then(function (lm) {
      if (window.console) console.info('[BSTrack] ' + kind + ' 실시간 추적 준비 완료 · ' + src.tag + ' 모델');
      return { landmarker: lm, tag: src.tag };
    }).catch(function (e) {
      if (window.console) console.warn('[BSTrack] ' + src.tag + ' 모델 실패:', e && e.message);
      return trySource(i + 1, kind);
    });
  }

  function load(kind) {
    if (!cache[kind]) {
      var p = trySource(0, kind);
      p.catch(function () { delete cache[kind]; });   /* 실패는 캐시하지 않는다 */
      cache[kind] = p;
    }
    return cache[kind];
  }

  /* 카메라를 열기 전에 미리 받아 두기 (사진 준비 화면에서 호출) */
  function warm(kind) {
    load(kind === 'hair' ? 'hair' : 'nail').catch(function () {});
  }

  /* 상대 경로는 문서 기준 절대 URL로 바꿔 둔다 (wasm 로더가 경로를 잘못 잡는 경우 방지) */
  function abs(p) {
    if (/^https?:/i.test(p)) return p;
    try { return new URL(p, document.baseURI).href; } catch (e) { return p; }
  }
  function source(i) {
    var s = SOURCES[i];
    if (s.tag !== '로컬') return s;
    return { tag: s.tag, mod: abs(s.mod), wasm: abs(s.wasm), hand: abs(s.hand), face: abs(s.face) };
  }

  /* ---------- 시작 / 정지 ---------- */
  function start(opt) {
    stop();
    var video = $('cam-video'), canvas = $('cam-track');
    if (!video || !canvas || !canvas.getContext) return;
    var kind = (opt && opt.kind) === 'hair' ? 'hair' : 'nail';
    state = {
      kind: kind,
      video: video,
      canvas: canvas,
      ctx: canvas.getContext('2d'),
      tip: $('cam-tip'),
      hud: $('cam-hud'),
      chip: $('cam-detect'),
      chipText: $('cam-detect-t'),
      baseTip: (opt && opt.baseTip) || '',
      ready: false,
      raf: 0,
      last: 0,
      lastSeen: -1e9,
      shown: false,
      errs: 0,
      w: 0, h: 0, dpr: 1, mx: 0, my: 0, scale: 1, vw: 0, vh: 0, mirror: false
    };
    chip('load');
    tipText('load');
    /* 20초 넘게 준비 중이면 배지를 조용히 숨긴다(카메라는 그대로). 늦게라도 준비되면 다시 켠다. */
    var slow = setTimeout(function () {
      if (state && !state.ready) chip('off');
    }, 20000);
    load(kind).then(function (r) {
      clearTimeout(slow);
      if (!state) return;
      state.landmarker = r.landmarker;
      state.ready = true;
      chip('ready');
      tipText('base');
      state.raf = requestAnimationFrame(loop);
    }).catch(function (e) {
      clearTimeout(slow);
      if (window.console) console.warn('[BSTrack] 추적을 켜지 못했어요 · 정적 가이드로 동작:', e && e.message);
      if (!state) return;
      chip('off');
      tipText('base');
    });
  }

  /* v2.7 · 하단 안내 문구 — 모델을 올리는 동안에는 준비 중임을 알린다 */
  function tipText(mode) {
    var st = state;
    if (!st || !st.tip) return;
    if (mode === 'load') {
      st.tip.textContent = st.kind === 'hair' ? '얼굴 인식 모델 준비 중…' : '손 인식 모델 준비 중…';
      return;
    }
    if (!st.shown) st.tip.textContent = st.baseTip;
  }

  function stop() {
    if (!state) return;
    if (state.raf) { cancelAnimationFrame(state.raf); state.raf = 0; }
    try { state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height); } catch (e) {}
    if (state.hud) state.hud.classList.remove('tracking');
    if (state.tip) {
      state.tip.classList.remove('live');
      state.tip.textContent = state.baseTip;
    }
    var c = state.chip;
    if (c) { c.hidden = true; c.classList.remove('on'); }
    state = null;
  }

  /* 추적 상태 배지 */
  function chip(mode) {
    var c = state && state.chip;
    if (!c) return;
    if (mode === 'off') { c.hidden = true; c.classList.remove('on'); return; }
    var kind = state.kind;
    c.hidden = false;
    c.classList.toggle('on', mode === 'live');
    if (state.chipText) {
      state.chipText.textContent =
        mode === 'live' ? (kind === 'hair' ? '얼굴 인식 중' : '손 인식 중')
          : mode === 'load' ? (kind === 'hair' ? '얼굴 인식 준비 중' : '손 인식 준비 중')
            : (kind === 'hair' ? '얼굴 찾는 중' : '손 찾는 중');
    }
  }

  /* ---------- 프레임 루프 ---------- */
  function loop(t) {
    var st = state;
    if (!st || !st.ready) return;
    st.raf = requestAnimationFrame(loop);
    var v = st.video;
    if (!v || v.readyState < 2 || !v.videoWidth) return;
    if (t - st.last < 40) return;          /* ≈25fps 상한 — 발열·배터리 부담 최소화 */
    st.last = t;
    var res;
    try {
      res = st.landmarker.detectForVideo(v, t);
      st.errs = 0;
    } catch (e) {
      if (++st.errs >= 4) {                /* 반복 실패 → 추적만 끄고 촬영은 유지 */
        if (window.console) console.warn('[BSTrack] 프레임 처리 중지:', e && e.message);
        st.ready = false;
        chip('off');
      }
      return;
    }
    var pts = st.kind === 'hair'
      ? (res && res.faceLandmarks && res.faceLandmarks[0]) || null
      : (res && res.landmarks && res.landmarks[0]) || null;
    draw(st, pts);
    seen(st, !!pts, t);
  }

  /* ---------- 좌표 매핑 (object-fit: cover + 거울상) ---------- */
  function fit(st) {
    var c = st.canvas, v = st.video;
    var cw = c.clientWidth, ch = c.clientHeight;
    if (!cw || !ch || !v.videoWidth || !v.videoHeight) return false;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.round(cw * dpr), h = Math.round(ch * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var sc = Math.max(cw / v.videoWidth, ch / v.videoHeight);
    st.w = cw; st.h = ch; st.dpr = dpr;
    st.vw = v.videoWidth; st.vh = v.videoHeight;
    st.scale = sc;
    st.mx = (cw - st.vw * sc) / 2;
    st.my = (ch - st.vh * sc) / 2;
    st.mirror = v.classList.contains('mirror');
    st.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
  function xy(st, p) {
    var x = st.mx + p.x * st.vw * st.scale;
    var y = st.my + p.y * st.vh * st.scale;
    if (st.mirror) x = st.w - x;
    return { x: x, y: y };
  }

  function draw(st, pts) {
    if (!fit(st)) return;
    st.ctx.clearRect(0, 0, st.w, st.h);
    if (!pts) return;
    if (st.kind === 'hair') drawFace(st, pts);
    else drawHand(st, pts);
  }

  /* ---------- 네일 · 손 ---------- */
  function drawHand(st, lm) {
    if (lm.length < 21) return;
    var ctx = st.ctx;
    var u = Math.max(0.8, st.w / 390);                 /* 390px 폭 기준 굵기 */
    var p = lm.map(function (q) { return xy(st, q); });

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    /* 뼈대 */
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = Math.max(1, 1.06 * u);
    ctx.beginPath();
    for (var i = 0; i < HAND_CONN.length; i++) {
      var a = p[HAND_CONN[i][0]], b = p[HAND_CONN[i][1]];
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();

    /* 손톱 5곳 — 손끝 방향으로 붙는 핑크 아몬드 가이드 */
    for (var f = 0; f < FINGERS.length; f++) {
      var F = FINGERS[f];
      var dip = p[F.dip], tip = p[F.tip], mcp = p[F.mcp];
      var dx = tip.x - dip.x, dy = tip.y - dip.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var wdt = Math.sqrt((tip.x - mcp.x) * (tip.x - mcp.x) + (tip.y - mcp.y) * (tip.y - mcp.y)) || len;
      var nh = Math.max(7 * u, len * 0.86);            /* 손톱 길이 */
      var nw = Math.max(5 * u, Math.min(nh * 0.58, wdt * 0.3));
      var cx = dip.x + dx * 0.53, cy = dip.y + dy * 0.53;
      var rot = Math.atan2(dx, -dy);                   /* 로컬 -y축이 손끝을 향하게 */
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -nh / 2);
      ctx.bezierCurveTo(nw * 0.34, -nh * 0.42, nw / 2, -nh * 0.16, nw / 2, nh * 0.1);
      ctx.bezierCurveTo(nw / 2, nh * 0.36, nw * 0.3, nh / 2, 0, nh / 2);
      ctx.bezierCurveTo(-nw * 0.3, nh / 2, -nw / 2, nh * 0.36, -nw / 2, nh * 0.1);
      ctx.bezierCurveTo(-nw / 2, -nh * 0.16, -nw * 0.34, -nh * 0.42, 0, -nh / 2);
      ctx.closePath();
      ctx.fillStyle = PINK + '.16)';
      ctx.fill();
      ctx.shadowColor = PINK + '.85)';
      ctx.shadowBlur = 7 * u;
      ctx.strokeStyle = PINK + '.95)';
      ctx.lineWidth = Math.max(1.2, 1.5 * u);
      ctx.stroke();
      ctx.restore();
    }

    /* 관절 점 — 손끝은 핑크로 크게 */
    for (var j = 0; j < p.length; j++) {
      var isTip = TIPS.indexOf(j) >= 0;
      var r = (isTip ? 2.7 : 1.5) * u;
      ctx.beginPath();
      ctx.arc(p[j].x, p[j].y, r, 0, Math.PI * 2);
      if (isTip) {
        ctx.fillStyle = PINK + '.95)';
        ctx.shadowColor = PINK + '.9)';
        ctx.shadowBlur = 8 * u;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.82)';
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  /* ---------- 헤어 · 얼굴 ---------- */
  function drawFace(st, lm) {
    if (lm.length < 400) return;
    var ctx = st.ctx;
    var u = Math.max(0.8, st.w / 390);
    var p = lm.map(function (q) { return xy(st, q); });

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    /* 얼굴 윤곽 — 얇은 실선 */
    ctx.beginPath();
    for (var i = 0; i < FACE_OVAL.length; i++) {
      var q = p[FACE_OVAL[i]];
      if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,.42)';
    ctx.lineWidth = Math.max(1, 1.05 * u);
    ctx.stroke();

    /* 이마 헤어라인 — 핑크 글로우 */
    ctx.beginPath();
    for (var h = 0; h < HAIRLINE.length; h++) {
      var s = p[HAIRLINE[h]];
      if (h === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = PINK + '.92)';
    ctx.lineWidth = Math.max(1.3, 1.8 * u);
    ctx.shadowColor = PINK + '.85)';
    ctx.shadowBlur = 8 * u;
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* 얼굴을 따라오는 얇은 트래킹 프레임 (박스 + 코너 브래킷) */
    var x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    for (var k = 0; k < FACE_OVAL.length; k++) {
      var o = p[FACE_OVAL[k]];
      if (o.x < x1) x1 = o.x;
      if (o.y < y1) y1 = o.y;
      if (o.x > x2) x2 = o.x;
      if (o.y > y2) y2 = o.y;
    }
    var pad = Math.max(x2 - x1, y2 - y1) * 0.07;
    x1 -= pad; y1 -= pad; x2 += pad; y2 += pad;
    var arm = Math.min(x2 - x1, y2 - y1) * 0.17;
    ctx.strokeStyle = 'rgba(255,255,255,.86)';
    ctx.lineWidth = Math.max(1.1, 1.4 * u);
    ctx.beginPath();
    ctx.moveTo(x1, y1 + arm); ctx.lineTo(x1, y1); ctx.lineTo(x1 + arm, y1);
    ctx.moveTo(x2 - arm, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + arm);
    ctx.moveTo(x2, y2 - arm); ctx.lineTo(x2, y2); ctx.lineTo(x2 - arm, y2);
    ctx.moveTo(x1 + arm, y2); ctx.lineTo(x1, y2); ctx.lineTo(x1, y2 - arm);
    ctx.stroke();

    /* 중앙 틱 */
    var cx = (x1 + x2) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = Math.max(1, 1.1 * u);
    var tick = 7 * u;
    ctx.beginPath();
    ctx.moveTo(cx, y1 - tick); ctx.lineTo(cx, y1 - tick * 2.4);
    ctx.moveTo(cx, y2 + tick); ctx.lineTo(cx, y2 + tick * 2.4);
    ctx.stroke();
  }

  /* ---------- 인식 상태 → 안내 문구 ---------- */
  function seen(st, found, t) {
    if (found) st.lastSeen = t;
    var on = (t - st.lastSeen) < 600;      /* 0.6초 여유 — 깜빡임 방지 */
    if (on === st.shown) return;
    st.shown = on;
    if (st.hud) st.hud.classList.toggle('tracking', on);
    if (st.tip) {
      st.tip.classList.toggle('live', on);
      st.tip.textContent = on
        ? (st.kind === 'hair' ? '얼굴 인식됨 · 지금 촬영하세요' : '손 인식됨 · 지금 촬영하세요')
        : st.baseTip;
    }
    chip(on ? 'live' : 'ready');
    if (!on) {
      try { st.ctx.clearRect(0, 0, st.canvas.width, st.canvas.height); } catch (e) {}
    }
  }

  window.BSTrack = { start: start, stop: stop, warm: warm };
})();
