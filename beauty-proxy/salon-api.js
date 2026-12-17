'use strict';
/* ============================================================================
   밤순이 샵 · 살롱 예약 API  v3.3  (/api/salon/*)
   - v3.0: 원장님 PIN(X-Salon-Pin) 서버 강제 · 응답에 PIN 절대 미노출 ·
           새 매장 만들기(POST /create) · 미리보기(X-Salon-Preview, 개인정보 가림) ·
           X-Salon-Demo 우회 제거.
   - v3.3: PIN 5회 연속 실패 → 같은 매장·IP 5분 잠금(429 + 남은 초) · 성공 시 초기화.
           고객 통계는 실제 완료(completed) 건만 방문·최근 방문으로 집계하고
           예정(confirmed) 건은 다음 예약(nextVisit)으로 따로 내려 준다.
   - damoajob Replit 서버(영수증톡톡)에 독립 모듈로 붙는다. 기존 화면/라우트는 건드리지 않는다.
   - 저장소: Replit Postgres(DATABASE_URL + pg) 우선, 실패하면 워크스페이스 JSON 파일.
   - 매장(shopId)별로 데이터가 완전히 격리되고, 처음 요청이 오면 기본 스타일을 자동 시드한다.
   ========================================================================== */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const MOUNT = '/api/salon';
const ORIGINS = [
  'https://mememt77-afk.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:8000',
  'http://127.0.0.1:8000'
];
const MAX_BODY = 4 * 1024 * 1024;
const MAX_STYLES = 20;
const IMG_BASE = 'https://mememt77-afk.github.io/';

/* ------------------------------------------------------------------ seed */
function seedStyles(kind) {
  if (kind === 'nail') {
    return [
      { name: '누드 시럽', cat: '시럽', minutes: 60, price: 45000, img: IMG_BASE + 'nail-studio/img/syrup.jpg' },
      { name: '누드 프렌치', cat: '프렌치', minutes: 70, price: 55000, img: IMG_BASE + 'nail-studio/img/french.jpg' },
      { name: '실버 마그네틱', cat: '자석젤', minutes: 80, price: 65000, img: IMG_BASE + 'nail-studio/img/magnetic.jpg' },
      { name: '글리터 프렌치', cat: '글리터', minutes: 75, price: 60000, img: IMG_BASE + 'nail-studio/img/glitter.jpg' },
      { name: '딥 네이비', cat: '글리터', minutes: 70, price: 55000, img: IMG_BASE + 'nail-studio/img/navy.jpg' },
      { name: '크리스탈 아트', cat: '아트', minutes: 100, price: 85000, img: IMG_BASE + 'nail-studio/img/crystal.jpg' },
      { name: '웨딩 펄', cat: '웨딩', minutes: 90, price: 80000, img: IMG_BASE + 'nail-studio/img/wedding.jpg' }
    ];
  }
  return [
    { name: '히메컷', cat: '커트', minutes: 150, price: 180000, img: IMG_BASE + 'hair-studio/img/f-hime.jpg' },
    { name: '레이어드컷', cat: '커트', minutes: 60, price: 45000, img: IMG_BASE + 'hair-studio/img/f-layer.jpg' },
    { name: '젤리펌', cat: '펌', minutes: 120, price: 150000, img: IMG_BASE + 'hair-studio/img/f-jelly.jpg' },
    { name: '단발 C컬', cat: '단발', minutes: 70, price: 55000, img: IMG_BASE + 'hair-studio/img/f-bobc.jpg' },
    { name: '빌드펌', cat: '펌', minutes: 110, price: 130000, img: IMG_BASE + 'hair-studio/img/f-build.jpg' },
    { name: '애쉬브라운', cat: '컬러', minutes: 100, price: 120000, img: IMG_BASE + 'hair-studio/img/f-ash.jpg' }
  ];
}

function hashPin(pin) {
  return crypto.createHash('sha256').update('bamsoon-salon|' + String(pin)).digest('hex');
}
/* 예전 매장(pin 평문)과 새 매장(pinHash)을 함께 다룬다. 응답에는 절대 내보내지 않는다. */
function pinMatches(shop, pin) {
  pin = String(pin || '');
  if (!/^\d{4,8}$/.test(pin)) return false;
  if (shop.pinHash) {
    const a = Buffer.from(hashPin(pin));
    const b = Buffer.from(String(shop.pinHash));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return !!shop.pin && shop.pin === pin;
}
function isDefaultPin(shop) {
  if (shop.pinHash) return shop.pinHash === hashPin('0000');
  return String(shop.pin || '') === '0000';
}
/* 클라이언트로 나가는 매장 정보 — pin/pinHash 제외 */
function shopOut(shop) {
  return {
    id: shop.id,
    name: shop.name,
    kind: shop.kind,
    open: shop.open,
    close: shop.close,
    step: shop.step,
    hasPin: !!(shop.pinHash || shop.pin),
    pinDefault: isDefaultPin(shop),
    demoOpen: !!shop.demoOpen,
    createdAt: shop.createdAt
  };
}
function maskName(n) {
  const v = String(n || '').trim();
  if (!v) return '';
  return v.slice(0, 1) + '*'.repeat(Math.max(1, Math.min(2, v.length - 1)));
}

function newShop(id, kind, opts) {
  const now = new Date().toISOString();
  const o = opts || {};
  const shop = {
    id: id,
    name: cleanName(o.name) || '밤순이 샵',
    kind: kind || 'hair',
    demoOpen: false,
    open: '10:00',
    close: '20:00',
    step: 30,
    createdAt: now
  };
  if (o.keepDemo) shop.demoOpen = true;
  if (o.pin && validPin(String(o.pin))) shop.pinHash = hashPin(String(o.pin));
  else if (o.legacyPin) shop.pin = String(o.legacyPin);
  return {
    shop: shop,
    styles: seedStyles(kind).map((s, i) => Object.assign({ id: 'st' + (i + 1), hidden: false, sort: i + 1, createdAt: now }, s)),
    bookings: [],
    customers: [],
    previews: [],
    seq: seedStyles(kind).length
  };
}

/* ------------------------------------------------------------- utilities */
function uid(prefix) { return prefix + '_' + crypto.randomBytes(6).toString('hex'); }
function nowISO() { return new Date().toISOString(); }
function validDate(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); }
function validTime(t) { return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
function cleanPhone(p) { return String(p || '').replace(/[^0-9]/g, '').slice(0, 11); }
function cleanName(n) { return String(n || '').replace(/[<>\r\n\t]/g, ' ').trim().slice(0, 24); }
function str(v, max) { return String(v == null ? '' : v).slice(0, max || 200); }
function num(v, def) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : def; }
function validShopId(s) { return typeof s === 'string' && /^[a-z0-9][a-z0-9-]{2,30}$/.test(s); }
function validPin(p) { return typeof p === 'string' && /^\d{4,8}$/.test(p); }

function toMin(hhmm) { const p = String(hhmm || '10:00').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
function fromMin(m) { const h = Math.floor(m / 60), mi = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi; }
function slotsOf(shop, date) {
  const step = shop.step || 30, out = [];
  for (let m = toMin(shop.open); m + 0 < toMin(shop.close); m += step) out.push(fromMin(m));
  return out;
}

/* ------------------------------------------------------------- storage */
let pg = null;
let pool = null;
let mode = 'file';
const FILE_DIR = process.env.SALON_DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(FILE_DIR, 'salon.json');
let memFile = null;

function loadFile() {
  if (memFile) return memFile;
  try {
    memFile = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (e) { memFile = {}; }
  return memFile;
}
function saveFile() {
  try {
    fs.mkdirSync(FILE_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(memFile));
    fs.renameSync(tmp, FILE);
  } catch (e) { /* disk full / read-only: keep memory only */ }
}

async function connectPG() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return false;
  try { pg = require('pg'); } catch (e) { return false; }
  try {
    pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000, ssl: /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
    await pool.query('SELECT 1');
    await pool.query('CREATE TABLE IF NOT EXISTS salon_state (shop text PRIMARY KEY, kind text, doc jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
    await pool.query('CREATE TABLE IF NOT EXISTS salon_owner (ip text NOT NULL, kind text NOT NULL, shop text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (ip, kind))');
    return true;
  } catch (e) {
    pool = null;
    return false;
  }
}

async function readShop(id) {
  if (mode === 'pg') {
    const r = await pool.query('SELECT doc FROM salon_state WHERE shop=$1', [id]);
    return r.rows.length ? r.rows[0].doc : null;
  }
  const db = loadFile();
  return db[id] || null;
}
async function writeShop(id, doc) {
  doc.shop.id = id;
  if (mode === 'pg') {
    await pool.query(
      'INSERT INTO salon_state (shop, kind, doc, updated_at) VALUES ($1,$2,$3,now()) ' +
      'ON CONFLICT (shop) DO UPDATE SET doc=$3, kind=$2, updated_at=now()',
      [id, doc.shop.kind || 'hair', JSON.stringify(doc)]
    );
    return;
  }
  const db = loadFile();
  db[id] = doc;
  saveFile();
}

/* read-modify-write with a row lock in PG so two bookings at once cannot both pass the conflict check */
async function withShop(id, kind, fn) {
  if (mode === 'pg') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const r = await client.query('SELECT doc FROM salon_state WHERE shop=$1 FOR UPDATE', [id]);
      let doc = r.rows.length ? r.rows[0].doc : null;
      const created = !doc;
      if (!doc) doc = newShop(id, kind);
      const out = await fn(doc, created);
      doc.shop.id = id;
      await client.query(
        'INSERT INTO salon_state (shop, kind, doc, updated_at) VALUES ($1,$2,$3,now()) ' +
        'ON CONFLICT (shop) DO UPDATE SET doc=$3, kind=$2, updated_at=now()',
        [id, doc.shop.kind || kind || 'hair', JSON.stringify(doc)]
      );
      await client.query('COMMIT');
      return out;
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch (x) {}
      throw e;
    } finally { client.release(); }
  }
  const db = loadFile();
  let doc = db[id];
  if (!doc) doc = newShop(id, kind);
  const out = await fn(doc, !db[id]);
  doc.shop.id = id;
  db[id] = doc;
  saveFile();
  return out;
}

async function getShop(id, kind) {
  let doc = await readShop(id);
  if (doc) return doc;
  return withShop(id, kind, (d) => d);
}

/* --------------------------------------------------------- shape helpers */
function publicDoc(doc, date) {
  const shop = doc.shop;
  const taken = doc.bookings
    .filter((b) => b.date === date && (b.status === 'confirmed' || b.status === 'completed'))
    .map((b) => b.time);
  const slots = slotsOf(shop, date);
  return {
    ok: true,
    shop: { id: shop.id, name: shop.name, kind: shop.kind, open: shop.open, close: shop.close, step: shop.step },
    date: date,
    styles: doc.styles.filter((s) => !s.hidden).slice(0, MAX_STYLES),
    bookedTimes: taken,
    freeSlots: slots.filter((t) => taken.indexOf(t) === -1),
    updatedAt: nowISO()
  };
}

/* v3.3: 방문·최근 방문은 실제 완료된 시술만. 예정 예약은 다음 예약(nextVisit)으로 분리.
   (예전에는 취소만 아니면 다 쳐서 '방문 0회 · 최근 2026.12.19' 같은 모순이 났다) */
function customerStats(doc, phone) {
  const mine = doc.bookings.filter((b) => b.phone === phone);
  const byWhen = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
  const done = mine.filter((b) => b.status === 'completed').sort(byWhen);
  const total = done.reduce((n, b) => n + (b.price || 0), 0);
  const last = done[done.length - 1] || null;
  const today = kstToday();
  const next = mine.filter((b) => b.status === 'confirmed' && b.date >= today).sort(byWhen)[0] || null;
  return {
    visits: done.length,
    totalSpent: total,
    lastVisit: last ? last.date : '',
    nextVisit: next ? next.date : '',
    nextTime: next ? next.time : ''
  };
}

function adminDoc(doc, date) {
  const shop = doc.shop;
  const day = doc.bookings.filter((b) => b.date === date).sort((a, b) => a.time.localeCompare(b.time));
  const slots = slotsOf(shop, date);
  const taken = day.filter((b) => b.status === 'confirmed' || b.status === 'completed').map((b) => b.time);
  const customers = doc.customers.map((c) => {
    const st = customerStats(doc, c.phone);
    const prevs = doc.previews.filter((p) => p.phone === c.phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
    const hist = doc.bookings.filter((b) => b.phone === c.phone).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 12);
    return Object.assign({}, c, st, { previews: prevs, history: hist });
  }).sort((a, b) => ((b.lastVisit || '') + (b.date || '')).localeCompare((a.lastVisit || '') + (a.date || '')));
  return {
    ok: true,
    shop: shopOut(shop),
    date: date,
    bookings: day,
    summary: {
      total: day.filter((b) => b.status !== 'canceled').length,
      completed: day.filter((b) => b.status === 'completed').length,
      upcoming: day.filter((b) => b.status === 'confirmed').length,
      noshow: day.filter((b) => b.status === 'noshow').length,
      freeSlots: slots.filter((t) => taken.indexOf(t) === -1).length,
      revenue: day.filter((b) => b.status === 'completed').reduce((n, b) => n + (b.price || 0), 0)
    },
    styles: doc.styles.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).slice(0, MAX_STYLES),
    styleCount: doc.styles.length,
    customers: customers,
    serverTime: nowISO()
  };
}

/* 미리보기 체험 — 데모 매장을 PIN 없이 둘러볼 때 개인정보를 가린다 */
function previewDoc(doc, date) {
  const d = adminDoc(doc, date);
  d.preview = true;
  d.bookings = d.bookings.map((b) => Object.assign({}, b, {
    name: maskName(b.name), phone: '010-****-****', memo: '', aiPreviewImg: ''
  }));
  d.customers = d.customers.map((c) => Object.assign({}, c, {
    name: maskName(c.name), phone: '010-****-****', memo: '', previews: [],
    history: (c.history || []).map((h) => Object.assign({}, h, { name: maskName(h.name), phone: '', memo: '', aiPreviewImg: '' }))
  }));
  d.styles = (d.styles || []).map((s) => (s.imgLocal ? Object.assign({}, s, { imgLocal: '' }) : s));
  return d;
}

/* PIN 5회 연속 실패 → 같은 매장·IP 5분 잠금 (v3.3)
   무차별 대입을 막는다. 성공하면 카운트를 지운다. 서버 메모리에만 두므로
   재게시(재시작)하면 잠금도 함께 풀린다. */
const PIN_LOCK = new Map();
const PIN_MAX_FAILS = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;
function pinKey(req, shopId) { return String(shopId) + '|' + clientIp(req); }
function pinLockLeft(key) {
  const rec = PIN_LOCK.get(key);
  if (!rec || !rec.until) return 0;
  const left = rec.until - Date.now();
  if (left <= 0) { PIN_LOCK.delete(key); return 0; }
  return left;
}
/* 실패 1회 기록. 이번 실패로 잠겼으면 남은 시간(ms)을, 아니면 0을 돌려준다. */
function pinFail(key) {
  const rec = PIN_LOCK.get(key) || { fails: 0, until: 0 };
  rec.fails += 1;
  if (rec.fails >= PIN_MAX_FAILS) {
    rec.fails = 0;
    rec.until = Date.now() + PIN_LOCK_MS;
    PIN_LOCK.set(key, rec);
    return PIN_LOCK_MS;
  }
  PIN_LOCK.set(key, rec);
  return 0;
}
function pinClear(key) { PIN_LOCK.delete(key); }
function lockMsg(sec) {
  const s = Math.max(1, Math.ceil(sec));
  const m = Math.floor(s / 60), r = s % 60;
  const t = m ? (m + '분' + (r ? ' ' + r + '초' : '')) : (r + '초');
  return 'PIN을 ' + PIN_MAX_FAILS + '회 틀렸습니다. ' + t + ' 뒤에 다시 시도해 주세요';
}
function sendLocked(res, leftMs) {
  const sec = Math.ceil(leftMs / 1000);
  return send(res, 429, {
    ok: false, error: 'PIN_LOCKED', retryAfter: sec, message: lockMsg(sec)
  });
}

/* 아주 단순한 메모리 레이트리밋 (매장 만들기·PIN 시도 남용 방지) */
const RATE = new Map();
function rateBump(key) { RATE.set(key, (RATE.get(key) || 0) + 1); }
function rateOk(key, max, windowMs) {
  const now = Date.now();
  const rec = RATE.get('t:' + key);
  if (!rec || now - rec.at > windowMs) { RATE.set('t:' + key, { at: now, n: 1 }); return true; }
  rec.n += 1;
  return rec.n <= max;
}

/* ------------------------------------------------------------- http glue */
function cors(req, res) {
  const origin = req.headers.origin || '';
  const allow = ORIGINS.indexOf(origin) > -1 || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
  if (allow) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Salon-Pin, X-Salon-Preview');
  res.setHeader('Access-Control-Max-Age', '86400');
  return allow;
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return resolve(req.body);
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('PAYLOAD_TOO_LARGE'), { code: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(Object.assign(new Error('BAD_JSON'), { code: 400 })); }
    });
    req.on('error', reject);
  });
}
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = xf || (req.socket && (req.socket.remoteAddress || '')) || '';
  return crypto.createHash('sha256').update(ip + '|bamsoon').digest('hex').slice(0, 24);
}
function isOwner(req, shop) {
  const pin = String(req.headers['x-salon-pin'] || '');
  return pinMatches(shop, pin);
}
function wantsPreview(req) {
  const v = String(req.headers['x-salon-preview'] || '');
  return v === '1' || v === 'true';
}

/* ------------------------------------------------------------- handlers */
async function handle(req, res) {
  const allowed = cors(req, res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  const u = new URL(req.url, 'http://x');
  let p = u.pathname;
  if (p.indexOf(MOUNT) === 0) p = p.slice(MOUNT.length);
  const seg = p.split('/').filter(Boolean);
  const qs = u.searchParams;

  if (!seg.length) return send(res, 200, { ok: true, service: 'salon-api', version: '3.3', storage: mode, auth: 'pin' , preview: 'masked', pinLock: { fails: PIN_MAX_FAILS, seconds: PIN_LOCK_MS / 1000 } });

  /* POST /api/salon/create  { kind, shopId, name, pin }
     구매자 첫 실행: 자기 상호와 PIN 4자리로 새 매장을 만든다.
     같은 IP에서 짧은 시간에 여러 번 만들면 막는다(남용 방지). */
  if (seg[0] === 'create') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'METHOD' });
    const body = await readBody(req);
    const kind = body.kind === 'nail' ? 'nail' : 'hair';
    const name = cleanName(body.name);
    const pin = String(body.pin || '');
    if (name.length < 1) return send(res, 400, { ok: false, error: 'NEED_NAME', message: '매장 상호를 적어 주세요' });
    if (!validPin(pin)) return send(res, 400, { ok: false, error: 'BAD_PIN', message: 'PIN은 숫자 4자리로 정해 주세요' });
    const ip = clientIp(req);
    if (!rateOk('create:' + ip, 5, 60 * 60 * 1000)) {
      return send(res, 429, { ok: false, error: 'TOO_MANY', message: '잠시 뒤에 다시 시도해 주세요' });
    }
    let id = String(body.shopId || '').toLowerCase();
    if (!validShopId(id)) id = kind + '-' + crypto.randomBytes(3).toString('hex');
    if (id.indexOf(kind) !== 0) id = kind + '-' + id.replace(/^[a-z]+-/, '');
    if (!validShopId(id)) return send(res, 400, { ok: false, error: 'BAD_SHOP_ID', message: '매장 코드를 확인해 주세요' });
    for (let i = 0; i < 4 && (await readShop(id)); i++) id = kind + '-' + crypto.randomBytes(3).toString('hex');
    if (await readShop(id)) return send(res, 409, { ok: false, error: 'SHOP_EXISTS', message: '잠시 뒤 다시 시도해 주세요' });
    const doc = newShop(id, kind, { name: name, pin: pin });
    doc.styles = doc.styles.map((st) => st);
    await writeShop(id, doc);
    if (mode === 'pg') {
      await pool.query('INSERT INTO salon_owner (ip, kind, shop) VALUES ($1,$2,$3) ON CONFLICT (ip, kind) DO NOTHING', [ip, kind, id]).catch(() => {});
    }
    return send(res, 200, { ok: true, shopId: id, shop: shopOut(doc.shop) });
  }

  /* POST /api/salon/claim  { kind:'hair'|'nail' }  — v3.0 부터 쓰지 않음 */
  if (seg[0] === 'claim') {
    return send(res, 410, { ok: false, error: 'GONE', message: '이제 [새 코드 발급]으로 매장 코드를 바꿉니다' });
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'METHOD' });
    const body = await readBody(req);
    const kind = body.kind === 'nail' ? 'nail' : 'hair';
    const ip = clientIp(req);
    if (mode === 'pg') {
      const ex = await pool.query('SELECT shop FROM salon_owner WHERE ip=$1 AND kind=$2', [ip, kind]);
      if (ex.rows.length) {
        const doc = await getShop(ex.rows[0].shop, kind);
        return send(res, 200, { ok: true, created: false, shopId: ex.rows[0].shop, shop: doc.shop, message: '이 기기에는 이미 발급된 매장 코드가 있어요' });
      }
      let id = kind + '-' + crypto.randomBytes(3).toString('hex');
      while (await readShop(id)) id = kind + '-' + crypto.randomBytes(3).toString('hex');
      await getShop(id, kind);
      await pool.query('INSERT INTO salon_owner (ip, kind, shop) VALUES ($1,$2,$3) ON CONFLICT (ip, kind) DO NOTHING', [ip, kind, id]);
      const chk = await pool.query('SELECT shop FROM salon_owner WHERE ip=$1 AND kind=$2', [ip, kind]);
      const finalId = chk.rows[0].shop;
      const doc = await getShop(finalId, kind);
      return send(res, 200, { ok: true, created: finalId === id, shopId: finalId, shop: doc.shop, message: finalId === id ? '새 매장 코드를 만들었어요' : '이 기기에는 이미 발급된 매장 코드가 있어요' });
    }
    const db = loadFile();
    db.__owner = db.__owner || {};
    const key = ip + '|' + kind;
    if (db.__owner[key]) {
      const doc = await getShop(db.__owner[key], kind);
      return send(res, 200, { ok: true, created: false, shopId: db.__owner[key], shop: doc.shop, message: '이 기기에는 이미 발급된 매장 코드가 있어요' });
    }
    let id = kind + '-' + crypto.randomBytes(3).toString('hex');
    while (await readShop(id)) id = kind + '-' + crypto.randomBytes(3).toString('hex');
    await getShop(id, kind);
    db.__owner[key] = id;
    saveFile();
    const doc = await getShop(id, kind);
    return send(res, 200, { ok: true, created: true, shopId: id, shop: doc.shop, message: '새 매장 코드를 만들었어요' });
  }

  const shopId = String(seg[0] || '').toLowerCase();
  if (!validShopId(shopId)) return send(res, 400, { ok: false, error: 'BAD_SHOP_ID', message: '매장 코드는 영문 소문자·숫자·- 로 3~31자여야 해요' });
  const kindHint = shopId.indexOf('nail') === 0 ? 'nail' : 'hair';
  const action = seg[1] || '';

  /* ---------------- PIN 확인 ---------------- */
  if (action === 'auth') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'METHOD' });
    const lockK = pinKey(req, shopId);
    const left0 = pinLockLeft(lockK);
    if (left0) return sendLocked(res, left0);
    const body = await readBody(req);
    const docA = await getShop(shopId, kindHint);
    if (!pinMatches(docA.shop, body.pin)) {
      rateBump('pin:' + clientIp(req));
      const wait = String(body.pin || '') ? pinFail(lockK) : 0;
      if (wait) return sendLocked(res, wait);
      return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: 'PIN이 맞지 않습니다' });
    }
    pinClear(lockK);
    /* 예전 평문 PIN 을 처음 통과시키면 해시로 바꿔 저장한다 */
    if (!docA.shop.pinHash && docA.shop.pin) {
      await withShop(shopId, kindHint, (d) => {
        d.shop.pinHash = hashPin(String(body.pin));
        delete d.shop.pin;
        return d;
      });
    }
    return send(res, 200, { ok: true, shop: shopOut((await getShop(shopId, kindHint)).shop) });
  }

  /* ---------------- public ---------------- */
  if (action === 'public' && req.method === 'GET') {
    const date = validDate(qs.get('date')) ? qs.get('date') : kstToday();
    const doc = await getShop(shopId, kindHint);
    return send(res, 200, publicDoc(doc, date));
  }

  /* ---------------- customer signup (v3.0: 원장님만) ---------------- */
  if (action === 'customers' && seg.length === 2 && req.method === 'POST') {
    const docG = await getShop(shopId, kindHint);
    if (!isOwner(req, docG.shop)) return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: '원장님 PIN이 필요해요' });
    const body = await readBody(req);
    const name = cleanName(body.name);
    const phone = cleanPhone(body.phone);
    if (name.length < 1) return send(res, 400, { ok: false, error: 'NEED_NAME', message: '이름을 입력해 주세요' });
    if (phone.length < 9) return send(res, 400, { ok: false, error: 'NEED_PHONE', message: '휴대폰 번호를 정확히 입력해 주세요' });
    if (body.consent === false) return send(res, 400, { ok: false, error: 'NEED_CONSENT', message: '연락처 수집에 동의해 주세요' });
    const out = await withShop(shopId, kindHint, (doc) => {
      let c = doc.customers.filter((x) => x.phone === phone)[0];
      if (c) {
        if (name) c.name = name;
        c.updatedAt = nowISO();
      } else {
        c = { id: uid('cu'), name: name, phone: phone, joinedAt: nowISO(), memo: '', updatedAt: nowISO() };
        doc.customers.push(c);
      }
      return { ok: true, customer: c, returning: doc.bookings.some((b) => b.phone === phone) };
    });
    return send(res, 200, out);
  }

  /* ---------------- customer AI preview record (v3.0: 원장님만) ---------------- */
  if (action === 'customers' && seg[2] === 'previews' && req.method === 'POST') {
    const docG2 = await getShop(shopId, kindHint);
    if (!isOwner(req, docG2.shop)) return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: '원장님 PIN이 필요해요' });
    const body = await readBody(req);
    const phone = cleanPhone(body.phone);
    if (phone.length < 9) return send(res, 400, { ok: false, error: 'NEED_PHONE' });
    const img = typeof body.img === 'string' && body.img.indexOf('data:image/') === 0 ? body.img.slice(0, 300000) : '';
    const out = await withShop(shopId, kindHint, (doc) => {
      let c = doc.customers.filter((x) => x.phone === phone)[0];
      if (!c) {
        c = { id: uid('cu'), name: cleanName(body.name) || '손님', phone: phone, joinedAt: nowISO(), memo: '', updatedAt: nowISO() };
        doc.customers.push(c);
      }
      const pv = {
        id: uid('pv'), phone: phone, name: c.name,
        styleId: str(body.styleId, 40), styleName: str(body.styleName, 40),
        img: img, createdAt: nowISO()
      };
      doc.previews.push(pv);
      doc.previews = doc.previews.slice(-400);
      return { ok: true, preview: { id: pv.id, styleName: pv.styleName, createdAt: pv.createdAt } };
    });
    return send(res, 200, out);
  }

  /* ---------------- customer's own bookings (v3.0: 원장님만) ---------------- */
  if (action === 'my' && req.method === 'GET') {
    const docM = await getShop(shopId, kindHint);
    if (!isOwner(req, docM.shop)) return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: '원장님 PIN이 필요해요' });
    const phone = cleanPhone(qs.get('phone'));
    if (phone.length < 9) return send(res, 400, { ok: false, error: 'NEED_PHONE' });
    const doc = docM;
    const c = doc.customers.filter((x) => x.phone === phone)[0] || null;
    const bookings = doc.bookings.filter((b) => b.phone === phone && b.status !== 'canceled')
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const previews = doc.previews.filter((p) => p.phone === phone)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
    return send(res, 200, { ok: true, shop: doc.shop, customer: c, bookings: bookings, previews: previews });
  }

  /* ---------------- create booking (v3.0: 원장님만 · 손님용 화면은 v2.1에서 제거) ---------------- */
  if (action === 'bookings' && seg.length === 2 && req.method === 'POST') {
    const docB = await getShop(shopId, kindHint);
    if (!isOwner(req, docB.shop)) return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: '원장님 PIN이 필요해요' });
    const body = await readBody(req);
    const date = str(body.date, 10), time = str(body.time, 5);
    const name = cleanName(body.name), phone = cleanPhone(body.phone);
    if (!validDate(date)) return send(res, 400, { ok: false, error: 'BAD_DATE', message: '날짜를 확인해 주세요' });
    if (!validTime(time)) return send(res, 400, { ok: false, error: 'BAD_TIME', message: '시간을 확인해 주세요' });
    if (!name) return send(res, 400, { ok: false, error: 'NEED_NAME', message: '예약자 이름을 입력해 주세요' });
    if (phone.length < 9) return send(res, 400, { ok: false, error: 'NEED_PHONE', message: '연락처를 정확히 입력해 주세요' });
    let out;
    try {
      out = await withShop(shopId, kindHint, (doc) => {
        const clash = doc.bookings.filter((b) => b.date === date && b.time === time && (b.status === 'confirmed' || b.status === 'completed'))[0];
        if (clash) return { conflict: true };
        const style = doc.styles.filter((s) => s.id === str(body.styleId, 40))[0] || null;
        const img = typeof body.aiPreviewImg === 'string' && body.aiPreviewImg.indexOf('data:image/') === 0 ? body.aiPreviewImg.slice(0, 300000) : '';
        const bk = {
          id: uid('bk'), date: date, time: time,
          name: name, phone: phone, memo: str(body.memo, 120),
          styleId: style ? style.id : str(body.styleId, 40),
          styleName: style ? style.name : str(body.styleName, 40),
          price: style ? style.price : num(body.price, 0),
          minutes: style ? style.minutes : num(body.minutes, 0),
          status: 'confirmed', aiPreviewImg: img,
          source: body.source === 'owner' ? 'owner' : 'customer',
          createdAt: nowISO(), updatedAt: nowISO()
        };
        doc.bookings.push(bk);
        let c = doc.customers.filter((x) => x.phone === phone)[0];
        if (!c) {
          c = { id: uid('cu'), name: name, phone: phone, joinedAt: nowISO(), memo: '', updatedAt: nowISO() };
          doc.customers.push(c);
        } else { c.name = name; c.updatedAt = nowISO(); }
        return { ok: true, booking: bk };
      });
    } catch (e) {
      return send(res, 500, { ok: false, error: 'SERVER', message: '저장하지 못했어요. 잠시 후 다시 시도해 주세요' });
    }
    if (out.conflict) return send(res, 409, { ok: false, error: 'SLOT_TAKEN', message: '이미 예약된 시간이에요. 다른 시간을 골라 주세요' });
    return send(res, 200, out);
  }

  const doc = await getShop(shopId, kindHint);

  /* --------- owner-only from here --------- */
  const ownerOk = isOwner(req, doc.shop);
  const ownerNeeded = (action === 'admin') ||
    (action === 'bookings' && seg.length === 3) ||
    (action === 'styles') || (action === 'settings') || (action === 'rename') || (action === 'reset');

  if (action === 'admin' && req.method === 'GET' && !ownerOk && wantsPreview(req) && doc.shop.demoOpen) {
    const date = validDate(qs.get('date')) ? qs.get('date') : kstToday();
    return send(res, 200, previewDoc(doc, date));
  }

  if (ownerNeeded && !ownerOk) {
    /* PIN을 실어 보냈는데 틀린 경우만 실패로 센다. 헤더 없는 단순 조회까지 세면
       잠금 화면을 열어 둔 사이 스스로 잠기므로 세지 않는다. */
    const sentPin = String(req.headers['x-salon-pin'] || '');
    if (sentPin) {
      const lockK = pinKey(req, shopId);
      const left0 = pinLockLeft(lockK);
      if (left0) return sendLocked(res, left0);
      const wait = pinFail(lockK);
      if (wait) return sendLocked(res, wait);
    }
    return send(res, 401, { ok: false, error: 'PIN_REQUIRED', message: '원장님 PIN이 필요해요' });
  }
  if (ownerNeeded) pinClear(pinKey(req, shopId));

  if (action === 'admin' && req.method === 'GET') {
    const date = validDate(qs.get('date')) ? qs.get('date') : kstToday();
    return send(res, 200, adminDoc(doc, date));
  }

  /* ---------------- booking status / move ---------------- */
  if (action === 'bookings' && seg.length === 3) {
    const id = seg[2];
    if (req.method === 'PATCH') {
      const body = await readBody(req);
      const out = await withShop(shopId, kindHint, (d) => {
        const b = d.bookings.filter((x) => x.id === id)[0];
        if (!b) return { missing: true };
        if (body.date || body.time) {
          const nd = validDate(body.date) ? body.date : b.date;
          const nt = validTime(body.time) ? body.time : b.time;
          const clash = d.bookings.filter((x) => x.id !== id && x.date === nd && x.time === nt && (x.status === 'confirmed' || x.status === 'completed'))[0];
          if (clash) return { conflict: true };
          b.date = nd; b.time = nt;
        }
        if (body.status) {
          const st = ['confirmed', 'completed', 'noshow', 'canceled'].indexOf(body.status) > -1 ? body.status : null;
          if (st) b.status = st;
        }
        if (typeof body.memo === 'string') b.memo = str(body.memo, 120);
        b.updatedAt = nowISO();
        return { ok: true, booking: b };
      });
      if (out.missing) return send(res, 404, { ok: false, error: 'NOT_FOUND' });
      if (out.conflict) return send(res, 409, { ok: false, error: 'SLOT_TAKEN', message: '그 시간에 이미 예약이 있어요' });
      return send(res, 200, out);
    }
    if (req.method === 'DELETE') {
      const out = await withShop(shopId, kindHint, (d) => {
        const i = d.bookings.findIndex((x) => x.id === id);
        if (i < 0) return { missing: true };
        d.bookings.splice(i, 1);
        return { ok: true };
      });
      if (out.missing) return send(res, 404, { ok: false, error: 'NOT_FOUND' });
      return send(res, 200, out);
    }
  }

  /* ---------------- styles ---------------- */
  if (action === 'styles' && seg.length === 2 && req.method === 'POST') {
    const body = await readBody(req);
    const out = await withShop(shopId, kindHint, (d) => {
      if (d.styles.length >= MAX_STYLES) return { full: true };
      const st = {
        id: 'st' + (++d.seq), name: cleanName(body.name) || '새 스타일',
        cat: cleanName(body.cat) || '기타',
        minutes: num(body.minutes, 60), price: num(body.price, 0),
        img: /^https?:\/\//.test(String(body.img || '')) ? str(body.img, 300) : '',
        hidden: false, sort: d.styles.length + 1, createdAt: nowISO()
      };
      d.styles.push(st);
      return { ok: true, style: st, count: d.styles.length };
    });
    if (out.full) return send(res, 400, { ok: false, error: 'STYLE_LIMIT', message: '추천 스타일은 20개까지 등록할 수 있어요' });
    return send(res, 200, out);
  }
  if (action === 'styles' && seg.length === 3) {
    const id = seg[2];
    if (req.method === 'PATCH') {
      const body = await readBody(req);
      const out = await withShop(shopId, kindHint, (d) => {
        const st = d.styles.filter((s) => s.id === id)[0];
        if (!st) return { missing: true };
        if (typeof body.name === 'string' && cleanName(body.name)) st.name = cleanName(body.name);
        if (typeof body.cat === 'string') st.cat = cleanName(body.cat) || st.cat;
        if (body.minutes != null) st.minutes = num(body.minutes, st.minutes);
        if (body.price != null) st.price = num(body.price, st.price);
        if (typeof body.img === 'string' && /^https?:\/\//.test(body.img)) st.img = str(body.img, 300);
        if (typeof body.hidden === 'boolean') st.hidden = body.hidden;
        st.updatedAt = nowISO();
        return { ok: true, style: st };
      });
      if (out.missing) return send(res, 404, { ok: false, error: 'NOT_FOUND' });
      return send(res, 200, out);
    }
    if (req.method === 'DELETE') {
      const out = await withShop(shopId, kindHint, (d) => {
        const i = d.styles.findIndex((s) => s.id === id);
        if (i < 0) return { missing: true };
        d.styles.splice(i, 1);
        return { ok: true, count: d.styles.length };
      });
      if (out.missing) return send(res, 404, { ok: false, error: 'NOT_FOUND' });
      return send(res, 200, out);
    }
  }

  /* ---------------- settings ---------------- */
  if (action === 'settings' && req.method === 'PATCH') {
    const body = await readBody(req);
    let badPin = false;
    const out = await withShop(shopId, kindHint, (d) => {
      const s = d.shop;
      if (typeof body.name === 'string' && cleanName(body.name)) s.name = cleanName(body.name);
      if (validTime(body.open)) s.open = body.open;
      if (validTime(body.close)) s.close = body.close;
      if (body.step != null) s.step = [15, 30, 45, 60].indexOf(+body.step) > -1 ? +body.step : s.step;
      if (body.pin != null) {
        const np = String(body.pin || '');
        if (!validPin(np)) { badPin = true; return { ok: false }; }
        s.pinHash = hashPin(np);
        delete s.pin;
      }
      if (typeof body.demoOpen === 'boolean') s.demoOpen = body.demoOpen;
      s.updatedAt = nowISO();
      return { ok: true, shop: shopOut(s) };
    });
    if (badPin) return send(res, 400, { ok: false, error: 'BAD_PIN', message: 'PIN은 숫자 4자리로 정해 주세요' });
    return send(res, 200, out);
  }

  /* ---------------- rename (고유 코드 변경) ---------------- */
  if (action === 'rename' && req.method === 'POST') {
    const body = await readBody(req);
    const to = String(body.to || '').toLowerCase();
    if (!validShopId(to)) return send(res, 400, { ok: false, error: 'BAD_SHOP_ID', message: '영문 소문자·숫자·- 로 3~31자까지 쓸 수 있어요' });
    if (to === shopId) return send(res, 200, { ok: true, shopId: to, unchanged: true });
    const existing = await readShop(to);
    const pristine = existing && !existing.bookings.length && !existing.customers.length && !existing.previews.length;
    if (existing && !pristine) return send(res, 409, { ok: false, error: 'SHOP_EXISTS', message: '이미 쓰고 있는 코드예요. 다른 코드를 골라 주세요' });
    const src = await getShop(shopId, kindHint);
    src.shop.id = to;
    src.shop.renamedFrom = shopId;
    await writeShop(to, src);
    if (mode === 'pg') await pool.query('DELETE FROM salon_state WHERE shop=$1', [shopId]);
    else { const db = loadFile(); delete db[shopId]; saveFile(); }
    if (mode === 'pg') await pool.query('UPDATE salon_owner SET shop=$1 WHERE shop=$2', [to, shopId]);
    return send(res, 200, { ok: true, shopId: to, shop: shopOut(src.shop) });
  }

  /* ---------------- reset (데모 초기화: 스타일은 두고 예약·고객만 비움) ---------------- */
  if (action === 'reset' && req.method === 'POST') {
    const out = await withShop(shopId, kindHint, (d) => {
      const n = { bookings: d.bookings.length, customers: d.customers.length, previews: d.previews.length };
      d.bookings = []; d.customers = []; d.previews = [];
      return { ok: true, cleared: n };
    });
    return send(res, 200, out);
  }

  return send(res, 404, { ok: false, error: 'NOT_FOUND', path: p });
}

function kstToday() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

module.exports = async function salonApi(req, res) {
  if (mode === 'file' && !salonApi._booted) {
    salonApi._booted = true;
    const ok = await connectPG();
    mode = ok ? 'pg' : 'file';
    salonApi.storage = mode;
  } else if (!salonApi._booted) {
    salonApi._booted = true;
  }
  try {
    await handle(req, res);
  } catch (e) {
    const code = (e && e.code) === 413 ? 413 : (e && e.code) === 400 ? 400 : 500;
    if (!res.headersSent) send(res, code, { ok: false, error: (e && e.message) || 'SERVER_ERROR' });
    else try { res.end(); } catch (x) {}
  }
};

module.exports.boot = async function () {
  if (!module.exports._booted) {
    module.exports._booted = true;
    mode = (await connectPG()) ? 'pg' : 'file';
    module.exports.storage = mode;
  }
  return mode;
};
module.exports.kstToday = kstToday;
module.exports.newShop = newShop;
