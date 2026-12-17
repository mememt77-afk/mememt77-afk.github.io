'use strict';
/*
 * 무료 체험용 프록시 · /api/beauty-tryon  (다모아잡 Replit 앱에 붙는 독립 라우터)
 *
 *  GET  /api/beauty-tryon/status?product=nail|hair  -> { ok, product, limit, used, remaining, date, dayLimit, dayUsed, dayRemaining }
 *  POST /api/beauty-tryon  { product: 'nail'|'hair', photo, ref, prompt }  -> { ok, product, image, limit, used, remaining }
 *
 *  - 영수증톡톡 쪽 화면/라우트는 건드리지 않는다. 이 파일만 require 해서 붙인다.
 *  - GEMINI_API_KEY 는 Replit Secrets(환경변수)에서만 읽는다. 코드/저장소에 값 없음.
 *  - IP + 제품별 하루 5회(LIMIT), 한국 시간(Asia/Seoul) 자정에 리셋.
 *    product 없음 → default. 카운터 키 = `${ip}:${product}` (네일 5회 / 헤어 5회 따로).
 *  - 서버 전체 하루 50회(DAY_LIMIT) 상한 — 과금 폭탄 원천 차단. 넘으면 429 DAY_LIMIT.
 *  - 사용량은 data/ 파일 + 메모리에 저장. 실패한 요청은 차감하지 않는다(성공했을 때만 +1).
 *
 *  v3.5 (2026-12-18): 무료 시연 5회 카운터를 제품별(네일·헤어)로 분리.
 *  v3.4 (2026-12-18): 서버 전체 일일 상한 추가 · status 에 전체 잔여 노출.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');

const LIMIT = 5;
const DAY_LIMIT = 50;                       /* 서버 전체 · 하루 최대 시연 횟수 (약 4,500원 상당) */
const ALLOWED_ORIGINS = ['https://mememt77-afk.github.io'];
const MODELS = ['gemini-3.1-flash-image', 'gemini-2.5-flash-image'];
const MAX_BODY = '15mb';
const MAX_B64 = 9 * 1024 * 1024;
const DATA_DIR = path.join(__dirname, 'data');
const USAGE_FILE = path.join(DATA_DIR, 'beauty-tryon-usage.json');

const DEFAULT_PROMPT =
  'You are retouching a salon try-on preview. Image 1 is the customer\'s photo and must stay the base. ' +
  'Image 2 is only a reference for the style. Apply a clearly visible, complete style change matching Image 2. ' +
  'Keep the face, identity, expression, skin, clothing, pose, background, framing and lighting of Image 1 100% identical. ' +
  'Change only the requested hair or nails, rendered naturally with realistic detail and matching light direction. ' +
  'Do not add text, logos or watermarks. Output one photorealistic image with the same framing as Image 1.';

const DAY_MSG = '오늘 무료 체험 한도가 마감되었습니다. 내일 다시 이용하시거나 내 매장의 Gemini API 키를 연결하면 지금 바로 쓰실 수 있어요.';
const PRODUCTS = ['nail', 'hair'];
const PRODUCT_LABEL = { nail: '네일', hair: '헤어' };
function ipMsg(product) {
  var l = PRODUCT_LABEL[product];
  return '오늘 ' + (l ? l + ' ' : '') + '무료 시연 5회를 모두 사용했어요. 내일 다시 이용하거나 ⚙️ 설정에서 매장 API 키를 넣으면 무제한으로 쓸 수 있어요.';
}

function productOf(v) {
  var p = String(v == null ? '' : v).trim().toLowerCase();
  return PRODUCTS.indexOf(p) > -1 ? p : 'default';
}

/* ---------- 저장소 (파일 + 메모리) ---------- */
let store = { days: {}, total: {} };
try {
  const raw = fs.readFileSync(USAGE_FILE, 'utf8');
  const j = JSON.parse(raw);
  if (j && j.days && typeof j.days === 'object') store.days = j.days;
  if (j && j.total && typeof j.total === 'object') store.total = j.total;
} catch (e) { /* 첫 실행이면 빈 저장소로 시작 */ }

let writeTimer = null;
function persist() {
  if (writeTimer) return;
  writeTimer = setTimeout(function () {
    writeTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(USAGE_FILE, JSON.stringify(store));
    } catch (e) { /* 디스크가 읽기 전용이어도 메모리 카운트로 동작한다 */ }
  }, 800);
  if (writeTimer.unref) writeTimer.unref();
}

function kstDay(d) {
  const t = new Date((d || new Date()).getTime() + 9 * 3600 * 1000);
  return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
}

function ipOf(req) {
  let ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || '').trim();
  if (!ip) ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  ip = ip.replace(/^::ffff:/, '');
  if (ip.indexOf(':') > -1) ip = ip.split(':').slice(0, 4).join(':') + '::/64';
  return ip.slice(0, 64);
}

function dayBucket(day) {
  if (!store.days[day]) store.days[day] = {};
  /* 3일치만 남긴다 */
  const keys = Object.keys(store.days).sort();
  while (keys.length > 3) { delete store.days[keys.shift()]; }
  const tkeys = Object.keys(store.total || {}).sort();
  while (tkeys.length > 3) { delete store.total[tkeys.shift()]; }
  return store.days[day];
}

function dayTotal(day) {
  if (!store.total) store.total = {};
  if (typeof store.total[day] !== 'number') store.total[day] = 0;
  const keys = Object.keys(store.total).sort();
  while (keys.length > 3) { delete store.total[keys.shift()]; }
  return store.total[day];
}

function dataUrlParts(s) {
  if (typeof s !== 'string' || s.indexOf('data:') !== 0) return null;
  const m = /^data:([^;,]+)?(;base64)?,/.exec(s);
  if (!m) return null;
  return { mime: m[1] || 'image/jpeg', data: s.slice(m[0].length) };
}

/* ---------- Gemini 호출 ---------- */
function callGemini(model, prompt, photo, photoMime, ref, refMime) {
  const parts = [{ text: prompt }, { inlineData: { mimeType: photoMime, data: photo } }];
  if (ref) parts.push({ inlineData: { mimeType: refMime || 'image/jpeg', data: ref } });
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, 120000);
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: parts }],
      generationConfig: { responseModalities: ['IMAGE'] }
    }),
    signal: ctrl.signal
  }).then(function (r) {
    return r.text().then(function (txt) {
      let d = null;
      try { d = txt ? JSON.parse(txt) : null; } catch (e) {}
      if (!r.ok) {
        const msg = (d && d.error && d.error.message) || ('HTTP ' + r.status);
        const err = new Error(msg);
        err.status = r.status;
        throw err;
      }
      const cand = (d && d.candidates && d.candidates[0]) || null;
      const cparts = (cand && cand.content && cand.content.parts) || [];
      let img = null;
      cparts.forEach(function (p) { if (p && p.inlineData && p.inlineData.data) img = p.inlineData; });
      if (!img) {
        const err = new Error('NO_IMAGE');
        err.status = 502;
        err.finish = cand && cand.finishReason;
        throw err;
      }
      return 'data:' + (img.mimeType || 'image/png') + ';base64,' + img.data;
    });
  }).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
}

function generate(prompt, photo, photoMime, ref, refMime) {
  let i = 0;
  function next(last) {
    if (i >= MODELS.length) throw last || new Error('MODEL_FAILED');
    const model = MODELS[i++];
    return callGemini(model, prompt, photo, photoMime, ref, refMime).catch(function (e) {
      if (e && e.status === 404) return next(e);
      throw e;
    });
  }
  return Promise.resolve().then(function () { return next(null); });
}

/* ---------- 라우터 ---------- */
const router = express.Router();

router.use(function (req, res, next) {
  const origin = req.headers.origin || '';
  const ok = ALLOWED_ORIGINS.indexOf(origin) > -1 || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  next();
});

router.use(express.json({ limit: MAX_BODY }));

router.get('/status', function (req, res) {
  const product = productOf(req.query.product);
  const key = ipOf(req) + ':' + product;
  const day = kstDay();
  const used = dayBucket(day)[key] || 0;
  const total = dayTotal(day);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    product: product,
    limit: LIMIT,
    used: used,
    remaining: Math.max(0, LIMIT - used),
    date: day,
    dayLimit: DAY_LIMIT,
    dayUsed: total,
    dayRemaining: Math.max(0, DAY_LIMIT - total)
  });
});

router.post('/', function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ ok: false, error: 'NO_KEY', message: '무료 체험 서버에 API 키가 아직 연결되지 않았어요. 잠시 후 다시 시도해 주세요.' });
    return;
  }
  const b = req.body || {};
  const product = productOf(b.product != null ? b.product : req.query.product);
  const photoUrl = dataUrlParts(b.photo || b.photoData);
  const refUrl = dataUrlParts(b.ref || b.refData);
  const photo = b.photoBase64 || (photoUrl && photoUrl.data);
  const photoMime = b.photoMime || (photoUrl && photoUrl.mime) || 'image/jpeg';
  const ref = b.refBase64 || (refUrl && refUrl.data);
  const refMime = b.refMime || (refUrl && refUrl.mime) || 'image/jpeg';
  const prompt = (typeof b.prompt === 'string' && b.prompt.trim() ? b.prompt : DEFAULT_PROMPT).slice(0, 8000);

  if (!photo || photo.length < 100) {
    res.status(400).json({ ok: false, error: 'NO_PHOTO', message: '사진이 전달되지 않았어요. 내 사진을 다시 올려 주세요.' });
    return;
  }
  if (photo.length > MAX_B64 || (ref && ref.length > MAX_B64)) {
    res.status(413).json({ ok: false, error: 'TOO_BIG', message: '사진 용량이 너무 커요. 조금 작은 사진으로 다시 시도해 주세요.' });
    return;
  }

  const key = ipOf(req) + ':' + product;
  const day = kstDay();
  const bucket = dayBucket(day);
  const used = bucket[key] || 0;
  const total = dayTotal(day);

  /* 서버 전체 일일 상한 먼저 — 50회를 넘으면 과금을 아예 만들지 않는다 */
  if (total >= DAY_LIMIT) {
    res.status(429).json({
      ok: false,
      error: 'DAY_LIMIT',
      product: product,
      limit: LIMIT,
      used: used,
      remaining: Math.max(0, LIMIT - used),
      dayLimit: DAY_LIMIT,
      dayUsed: total,
      message: DAY_MSG
    });
    return;
  }
  if (used >= LIMIT) {
    res.status(429).json({
      ok: false,
      error: 'LIMIT_EXCEEDED',
      product: product,
      limit: LIMIT,
      used: used,
      remaining: 0,
      dayLimit: DAY_LIMIT,
      dayUsed: total,
      message: ipMsg(product)
    });
    return;
  }

  /* 진행 중인 요청도 자리만 미리 잡아 동시 요청으로 한도를 넘기지 않게 한다. 실패하면 되돌린다. */
  bucket[key] = used + 1;
  store.total[day] = total + 1;
  persist();

  generate(prompt, photo, photoMime, ref || null, refMime).then(function (image) {
    const now = bucket[key] || used + 1;
    res.json({
      ok: true,
      product: product,
      image: image,
      limit: LIMIT,
      used: now,
      remaining: Math.max(0, LIMIT - now),
      dayLimit: DAY_LIMIT,
      dayUsed: store.total[day] || total + 1
    });
  }).catch(function (e) {
    bucket[key] = used;                    /* 실패는 차감하지 않음 */
    store.total[day] = total;
    persist();
    const st = (e && e.status) || 502;
    let message = 'AI 합성이 되지 않았어요. 사진을 바꿔 다시 시도해 주세요.';
    if (e && e.finish === 'IMAGE_SAFETY') message = '사진이 구글 안전 필터에 걸렸어요. 다른 사진으로 시도해 주세요.';
    else if (e && e.finish) message = 'AI가 이미지를 만들지 않았어요 (' + e.finish + '). 다른 사진이나 스타일로 다시 시도해 주세요.';
    else if (st === 429) message = '지금 무료 체험 요청이 몰렸어요. 잠시 후 다시 시도해 주세요.';
    else if (st === 400 || st === 403) message = 'AI 쪽에서 요청이 거절됐어요. 잠시 후 다시 시도해 주세요.';
    else if (st >= 500) message = 'AI 서버가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요.';
    res.status(st >= 400 && st < 600 ? st : 502).json({ ok: false, error: 'GENERATION_FAILED', message: message });
  });
});

module.exports = router;
