'use strict';

/**
 * JSON 파일 기반 영속 저장소.
 * - data/db.json 한 파일에 설정과 영수증을 함께 보관한다.
 * - 쓰기는 임시 파일 → rename 으로 처리해 중간에 깨지지 않게 한다.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(__dirname, '..', 'seed', 'db.seed.json');
const SEED_PHOTO_DIR = path.join(__dirname, '..', 'seed', 'photos');

const DEFAULT_SETTINGS = {
  companyName: '(주)한빛상사',
  teamName: '현장팀',
  categories: ['자재비', '식대', '유류비', '기타'],
  teamMembers: ['박반장', '김대리', '이과장'],
  customFields: { site: true, vehicle: false, payment: true },
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  taxRate: 10
};

let db = null;

function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function writeAtomic(target, text) {
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, target);
}

function defaultDb() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    receipts: []
  };
}

function kstToday() {
  const d = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * 새로 설치(또는 데모 초기화)할 때 샘플 영수증 날짜를 오늘 기준으로 옮긴다.
 * 데모를 언제 열어도 '오늘 올라온 영수증'과 '이번 달 장부'가 비어 보이지 않게 하려는 것.
 * 가장 마지막 샘플 날짜가 오늘이 되도록 통째로 밀고, 달을 넘어간 건은 1일로 당긴다.
 */
function seasonSeedReceipts(receipts) {
  if (!Array.isArray(receipts) || !receipts.length) return receipts || [];
  const dates = receipts.map((receipt) => receipt.date).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date))).sort();
  if (!dates.length) return receipts;
  const anchor = dates[dates.length - 1];
  const today = kstToday();
  const toUTC = (value) => new Date(`${value}T00:00:00Z`).getTime();
  const deltaDays = Math.round((toUTC(today) - toUTC(anchor)) / 86400000);
  const month = today.slice(0, 7);
  const monthStart = `${month}-01`;
  return receipts.map((receipt) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(receipt.date || ''))) return receipt;
    let date = new Date(toUTC(receipt.date) + deltaDays * 86400000).toISOString().slice(0, 10);
    if (date.slice(0, 7) !== month) date = monthStart;
    const next = { ...receipt, date };
    if (receipt.createdAt) next.createdAt = `${date}T${String(receipt.createdAt).slice(11)}`;
    if (receipt.confirmedAt) next.confirmedAt = `${date}T${String(receipt.confirmedAt).slice(11)}`;
    return next;
  });
}

function copySeedPhotos() {
  if (!fs.existsSync(SEED_PHOTO_DIR)) return;
  for (const name of fs.readdirSync(SEED_PHOTO_DIR)) {
    const from = path.join(SEED_PHOTO_DIR, name);
    const to = path.join(UPLOAD_DIR, name);
    if (!fs.existsSync(to)) fs.copyFileSync(from, to);
  }
}

function load() {
  if (db) return db;
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    if (fs.existsSync(SEED_FILE)) {
      const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
      db = {
        version: 1,
        createdAt: new Date().toISOString(),
        settings: { ...DEFAULT_SETTINGS, ...(seed.settings || {}) },
        receipts: seasonSeedReceipts(seed.receipts)
      };
      copySeedPhotos();
    } else {
      db = defaultDb();
    }
    save();
    return db;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    db = {
      version: 1,
      createdAt: parsed.createdAt || new Date().toISOString(),
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      receipts: Array.isArray(parsed.receipts) ? parsed.receipts : []
    };
  } catch (error) {
    const backup = `${DB_FILE}.broken-${Date.now()}`;
    try { fs.renameSync(DB_FILE, backup); } catch { /* ignore */ }
    db = defaultDb();
    save();
  }
  ensureDirs();
  return db;
}

function save() {
  ensureDirs();
  writeAtomic(DB_FILE, JSON.stringify(db, null, 2));
}

function getSettings() {
  return load().settings;
}

function publicSettings() {
  const s = getSettings();
  const key = String(process.env.GEMINI_API_KEY || s.geminiKey || '');
  return {
    companyName: s.companyName,
    teamName: s.teamName,
    categories: s.categories,
    teamMembers: s.teamMembers,
    customFields: s.customFields,
    taxRate: s.taxRate,
    geminiModel: s.geminiModel,
    geminiKeySet: key.length > 0,
    geminiKeyTail: key.length > 4 ? key.slice(-4) : '',
    engine: key.length > 0 ? 'gemini' : 'demo'
  };
}

function sanitizeSettings(patch) {
  const s = getSettings();
  const next = { ...s };
  const cleanText = (value, max) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  if (typeof patch.companyName === 'string') next.companyName = cleanText(patch.companyName, 60) || s.companyName;
  if (typeof patch.teamName === 'string') next.teamName = cleanText(patch.teamName, 40) || s.teamName;

  if (Array.isArray(patch.categories)) {
    const list = patch.categories
      .map((item) => cleanText(item, 20))
      .filter(Boolean)
      .filter((item, index, arr) => arr.indexOf(item) === index)
      .slice(0, 12);
    if (list.length) next.categories = list;
  }
  if (Array.isArray(patch.teamMembers)) {
    const list = patch.teamMembers
      .map((item) => cleanText(item, 20))
      .filter(Boolean)
      .filter((item, index, arr) => arr.indexOf(item) === index)
      .slice(0, 30);
    if (list.length) next.teamMembers = list;
  }
  if (patch.customFields && typeof patch.customFields === 'object') {
    next.customFields = {
      site: Boolean(patch.customFields.site),
      vehicle: Boolean(patch.customFields.vehicle),
      payment: Boolean(patch.customFields.payment)
    };
  }
  if (typeof patch.taxRate === 'number' && patch.taxRate >= 0 && patch.taxRate <= 30) {
    next.taxRate = Math.round(patch.taxRate);
  }
  if (typeof patch.geminiKey === 'string') {
    const value = patch.geminiKey.trim();
    if (value === '__CLEAR__') next.geminiKey = '';
    else if (value) next.geminiKey = value.replace(/\s+/g, '').slice(0, 200);
  }
  return next;
}

function updateSettings(patch) {
  const data = load();
  const currentCategories = data.settings.categories;
  const next = sanitizeSettings(patch);
  // 계정과목이 바뀌면 기존 영수증의 분류는 유지하고, 없는 분류는 '기타'로 남겨 둔다.
  data.settings = { ...next, categories: next.categories.length ? next.categories : currentCategories };
  save();
  return publicSettings();
}

function listReceipts(filter = {}) {
  const { month, category, worker, status } = filter;
  return load().receipts
    .filter((r) => (month && month !== 'all' ? String(r.date || '').startsWith(month) : true))
    .filter((r) => (category && category !== '전체' ? r.category === category : true))
    .filter((r) => (worker ? r.worker === worker : true))
    .filter((r) => (status ? r.status === status : true))
    .sort((a, b) => {
      const byDate = String(b.date || '').localeCompare(String(a.date || ''));
      if (byDate !== 0) return byDate;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
}

function getReceipt(id) {
  return load().receipts.find((r) => r.id === id) || null;
}

function insertReceipt(receipt) {
  const data = load();
  data.receipts.unshift(receipt);
  save();
  return receipt;
}

function patchReceipt(id, patch) {
  const data = load();
  const index = data.receipts.findIndex((r) => r.id === id);
  if (index < 0) return null;
  data.receipts[index] = { ...data.receipts[index], ...patch, updatedAt: new Date().toISOString() };
  save();
  return data.receipts[index];
}

function removeReceipt(id) {
  const data = load();
  const index = data.receipts.findIndex((r) => r.id === id);
  if (index < 0) return null;
  const [removed] = data.receipts.splice(index, 1);
  save();
  return removed;
}

function newId() {
  return crypto.randomUUID();
}

function newUploadName(originalName) {
  const ext = (path.extname(originalName || '') || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
  return `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`;
}

module.exports = {
  DATA_DIR,
  UPLOAD_DIR,
  DEFAULT_SETTINGS,
  load,
  save,
  seasonSeedReceipts,
  getSettings,
  publicSettings,
  updateSettings,
  listReceipts,
  getReceipt,
  insertReceipt,
  patchReceipt,
  removeReceipt,
  newId,
  newUploadName
};
