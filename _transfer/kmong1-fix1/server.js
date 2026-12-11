'use strict';

/**
 * 영수증톡톡 — 팀·경리용 영수증 찰칵 → 세무사용 엑셀 자동 정리 웹앱
 * 서버: Express + multer + exceljs + JSON 영속 저장
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const store = require('./src/store');
const ocr = require('./src/ocr');
const { writeBuffer, monthLabel } = require('./src/excel');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_FILES = 10;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));

/* ------------------------------------------------------------------ */
/* KST 시간 유틸                                                       */
/* ------------------------------------------------------------------ */
function kstShifted() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}
function pad(n) {
  return String(n).padStart(2, '0');
}
function kstDate() {
  const d = kstShifted();
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function kstMonth() {
  return kstDate().slice(0, 7);
}
function kstDateTime() {
  const d = kstShifted();
  return `${kstDate()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/* ------------------------------------------------------------------ */
/* 파일 업로드                                                         */
/* ------------------------------------------------------------------ */
store.load();
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, store.UPLOAD_DIR),
    filename: (_req, file, cb) => cb(null, store.newUploadName(file.originalname))
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\//i.test(file.mimetype || '');
    cb(ok ? null : Object.assign(new Error('이미지 파일만 올릴 수 있습니다.'), { status: 400 }), ok);
  }
});

/* ------------------------------------------------------------------ */
/* 집계                                                                */
/* ------------------------------------------------------------------ */
function summarize(receipts, settings) {
  const confirmed = receipts.filter((r) => r.status === 'confirmed');
  const drafts = receipts.filter((r) => r.status !== 'confirmed');
  const sum = (list, key) => list.reduce((total, item) => total + (Number(item[key]) || 0), 0);

  const categories = settings.categories.length ? settings.categories : ['자재비', '식대', '유류비', '기타'];
  const byCategory = categories.map((category) => {
    const list = confirmed.filter((r) => r.category === category);
    return { category, count: list.length, total: sum(list, 'total'), vat: sum(list, 'vat'), supply: sum(list, 'supply') };
  });
  // 설정에 없는 분류로 저장된 영수증도 빠지지 않게 '기타'에 포함해 보여 준다.
  const extra = confirmed.filter((r) => !categories.includes(r.category));
  if (extra.length) {
    const etc = byCategory.find((entry) => entry.category === '기타');
    if (etc) {
      etc.count += extra.length;
      etc.total += sum(extra, 'total');
      etc.vat += sum(extra, 'vat');
      etc.supply += sum(extra, 'supply');
    } else {
      byCategory.push({ category: '기타', count: extra.length, total: sum(extra, 'total'), vat: sum(extra, 'vat'), supply: sum(extra, 'supply') });
    }
  }

  const workers = Array.from(new Set(confirmed.map((r) => r.worker).filter(Boolean)));
  const ordered = [...(settings.teamMembers || []).filter((w) => workers.includes(w)), ...workers.filter((w) => !(settings.teamMembers || []).includes(w))];
  const byWorker = ordered.map((worker) => {
    const list = confirmed.filter((r) => r.worker === worker);
    return { worker, count: list.length, total: sum(list, 'total'), vat: sum(list, 'vat') };
  });

  return {
    count: confirmed.length,
    draftCount: drafts.length,
    total: sum(confirmed, 'total'),
    vat: sum(confirmed, 'vat'),
    supply: sum(confirmed, 'supply'),
    byCategory,
    byWorker
  };
}

/* ------------------------------------------------------------------ */
/* 직렬화                                                              */
/* ------------------------------------------------------------------ */
function publicReceipt(receipt) {
  return {
    id: receipt.id,
    status: receipt.status,
    worker: receipt.worker,
    vendor: receipt.vendor,
    date: receipt.date,
    category: receipt.category,
    supply: receipt.supply,
    vat: receipt.vat,
    total: receipt.total,
    site: receipt.site || '',
    vehicle: receipt.vehicle || '',
    payment: receipt.payment || '',
    memo: receipt.memo || '',
    originalName: receipt.originalName || '',
    photoUrl: receipt.photoFile ? `/api/uploads/${encodeURIComponent(receipt.photoFile)}` : '',
    createdAt: receipt.createdAt,
    confirmedAt: receipt.confirmedAt || '',
    ocr: receipt.ocr || { engine: 'none', confidence: 0, note: '', text: '' }
  };
}

// multer 는 파일명을 latin1 로 넘겨 주기 때문에 한글 파일명이 깨진다. UTF-8 로 되돌린다.
function decodeOriginalName(name) {
  const raw = String(name || '');
  if (!raw) return '';
  try {
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    return decoded.includes('\uFFFD') ? raw : decoded;
  } catch {
    return raw;
  }
}

function sanitizePatch(body, settings) {
  const out = {};
  const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  if (body.vendor !== undefined) out.vendor = text(body.vendor, 80);
  if (body.date !== undefined) {
    const value = text(body.date, 10);
    out.date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : kstDate();
  }
  if (body.category !== undefined) {
    const value = text(body.category, 20);
    const categories = settings.categories || [];
    out.category = categories.includes(value) ? value : (categories.includes('기타') ? '기타' : categories[0] || '기타');
  }
  if (body.worker !== undefined) out.worker = text(body.worker, 20);
  if (body.site !== undefined) out.site = text(body.site, 60);
  if (body.vehicle !== undefined) out.vehicle = text(body.vehicle, 20);
  if (body.payment !== undefined) out.payment = text(body.payment, 40);
  if (body.memo !== undefined) out.memo = text(body.memo, 200);

  const num = (value) => {
    const n = Number(String(value ?? '').replace(/[^\d-]/g, ''));
    return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 1_000_000_000) : 0;
  };
  if (body.supply !== undefined) out.supply = num(body.supply);
  if (body.vat !== undefined) out.vat = num(body.vat);
  if (body.total !== undefined) out.total = num(body.total);

  if (out.total !== undefined && out.supply === undefined && out.vat === undefined) {
    const rate = (settings.taxRate ?? 10) / 100;
    out.supply = Math.round(out.total / (1 + rate));
    out.vat = out.total - out.supply;
  }
  if (out.supply !== undefined && out.vat !== undefined && out.total === undefined) {
    out.total = out.supply + out.vat;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, now: kstDateTime(), engine: store.publicSettings().engine, version: '1.0.0' });
});

app.get('/api/state', (req, res) => {
  const settings = store.getSettings();
  const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : kstMonth();
  const all = store.listReceipts({ month });
  const today = kstDate();
  const receipts = all.map(publicReceipt);
  res.json({
    ok: true,
    now: kstDateTime(),
    today,
    month,
    monthLabel: monthLabel(month),
    settings: store.publicSettings(),
    receipts,
    summary: summarize(all, settings),
    todayReceipts: receipts.filter((r) => r.date === today).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    months: Array.from(new Set(store.listReceipts({}).map((r) => String(r.date || '').slice(0, 7)).filter(Boolean))).sort().reverse()
  });
});

app.get('/api/settings', (_req, res) => {
  res.json({ ok: true, settings: store.publicSettings() });
});

app.put('/api/settings', (req, res) => {
  const patch = req.body && typeof req.body === 'object' ? req.body : {};
  const settings = store.updateSettings(patch);
  res.json({ ok: true, settings });
});

app.post('/api/receipts/upload', (req, res, next) => {
  upload.array('photos', MAX_FILES)(req, res, async (error) => {
    if (error) {
      const status = error.status || (error.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? `사진 한 장은 ${Math.round(MAX_FILE_BYTES / 1024 / 1024)}MB 까지 올릴 수 있습니다.`
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? `한 번에 최대 ${MAX_FILES}장까지 올릴 수 있습니다.`
          : error.message || '사진을 올리지 못했습니다.';
      res.status(status).json({ ok: false, error: message });
      return;
    }
    const files = req.files || [];
    if (!files.length) {
      res.status(400).json({ ok: false, error: '사진이 없습니다. 영수증 사진을 선택해 주세요.' });
      return;
    }
    const settings = store.getSettings();
    const worker = String(req.body.worker || '').trim().slice(0, 20)
      || (settings.teamMembers && settings.teamMembers[0]) || '팀원';
    const created = [];
    const failed = [];
    try {
      for (const file of files) {
        const originalName = decodeOriginalName(file.originalname);
        let fields;
        try {
          fields = await ocr.extract({ filePath: file.path, mimeType: file.mimetype, originalName });
        } catch (ocrError) {
          fields = {
            engine: 'none', vendor: '', date: kstDate(), category: settings.categories[0] || '기타',
            supply: 0, vat: 0, total: 0, site: '', payment: '', text: '', confidence: 0,
            ocrNote: `자동 인식에 실패했습니다(${ocrError.message}). 값을 직접 입력해 주세요.`
          };
        }
        const receipt = {
          id: store.newId(),
          status: 'draft',
          worker,
          vendor: fields.vendor || '',
          date: fields.date || kstDate(),
          category: fields.category || settings.categories[0] || '기타',
          supply: Number(fields.supply) || 0,
          vat: Number(fields.vat) || 0,
          total: Number(fields.total) || 0,
          site: fields.site || '',
          vehicle: '',
          payment: fields.payment || '',
          memo: '',
          photoFile: path.basename(file.path),
          originalName,
          mimeType: file.mimetype,
          createdAt: new Date().toISOString(),
          ocr: {
            engine: fields.engine || 'none',
            model: fields.engine === 'gemini' ? (settings.geminiModel || 'gemini-2.5-flash') : 'demo-parser',
            confidence: Number(fields.confidence) || 0,
            note: fields.ocrNote || fields.note || '',
            text: fields.text || ''
          }
        };
        store.insertReceipt(receipt);
        created.push(publicReceipt(receipt));
      }
    } catch (error) {
      next(error);
      return;
    }
    if (!created.length) failed.push('모든 사진을 저장하지 못했습니다.');
    res.json({ ok: true, receipts: created, failed, engine: store.publicSettings().engine });
  });
});

app.patch('/api/receipts/:id', (req, res) => {
  const existing = store.getReceipt(req.params.id);
  if (!existing) {
    res.status(404).json({ ok: false, error: '영수증을 찾을 수 없습니다.' });
    return;
  }
  const settings = store.getSettings();
  const patch = sanitizePatch(req.body || {}, settings);
  const updated = store.patchReceipt(existing.id, patch);
  res.json({ ok: true, receipt: publicReceipt(updated) });
});

app.post('/api/receipts/:id/confirm', (req, res) => {
  const existing = store.getReceipt(req.params.id);
  if (!existing) {
    res.status(404).json({ ok: false, error: '영수증을 찾을 수 없습니다.' });
    return;
  }
  const settings = store.getSettings();
  const patch = sanitizePatch(req.body || {}, settings);
  const merged = { ...existing, ...patch };
  if (!Number(merged.total)) {
    res.status(400).json({ ok: false, error: '합계금액을 입력해야 장부에 저장할 수 있습니다.' });
    return;
  }
  const updated = store.patchReceipt(existing.id, {
    ...patch,
    status: 'confirmed',
    confirmedAt: new Date().toISOString()
  });
  res.json({ ok: true, receipt: publicReceipt(updated) });
});

app.delete('/api/receipts/:id', (req, res) => {
  const removed = store.removeReceipt(req.params.id);
  if (!removed) {
    res.status(404).json({ ok: false, error: '영수증을 찾을 수 없습니다.' });
    return;
  }
  if (removed.photoFile) {
    const target = path.join(store.UPLOAD_DIR, path.basename(removed.photoFile));
    fs.promises.unlink(target).catch(() => {});
  }
  res.json({ ok: true });
});

app.get('/api/uploads/:name', (req, res) => {
  const name = path.basename(String(req.params.name || ''));
  const target = path.join(store.UPLOAD_DIR, name);
  if (!fs.existsSync(target)) {
    res.status(404).json({ ok: false, error: '사진을 찾을 수 없습니다.' });
    return;
  }
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(target);
});

app.get('/api/export.xlsx', async (req, res, next) => {
  try {
    const settings = store.getSettings();
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : kstMonth();
    const category = String(req.query.category || '전체');
    const worker = String(req.query.worker || '전체').slice(0, 20);
    const receipts = store.listReceipts({
      month,
      category: category === '전체' ? '' : category,
      status: 'confirmed'
    }).reverse().filter((receipt) => worker === '전체' || receipt.worker === worker);

    const buffer = await writeBuffer({
      receipts,
      settings,
      month,
      categoryLabel: category === '전체' ? '전체 계정과목' : category,
      workerLabel: worker === '전체' ? '전체 팀원' : `${worker} 팀원`
    });

    const safeCompany = String(settings.companyName || '회사').replace(/[\\/:*?"<>|]/g, '').slice(0, 20);
    const safeWorker = worker === '전체' ? '' : `_${worker.replace(/[\\/:*?"<>|\s]/g, '')}`;
    const fileName = `${safeCompany}_${month}${safeWorker}_영수증장부.xlsx`;
    const asciiName = `receipt-ledger-${month}${worker === '전체' ? '' : '-worker'}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Cache-Control', 'no-store');
    res.end(buffer);
  } catch (error) {
    next(error);
  }
});

app.post('/api/demo/reset', (_req, res) => {
  const seedFile = path.join(__dirname, 'seed', 'db.seed.json');
  if (!fs.existsSync(seedFile)) {
    res.status(400).json({ ok: false, error: '샘플 데이터가 없습니다.' });
    return;
  }
  const seed = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
  const data = store.load();
  data.receipts = store.seasonSeedReceipts(seed.receipts || []);
  data.settings = { ...store.DEFAULT_SETTINGS, ...(seed.settings || {}) };
  store.save();
  res.json({ ok: true, count: data.receipts.length });
});

/* ------------------------------------------------------------------ */
/* 정적 파일 + 오류                                                    */
/* ------------------------------------------------------------------ */
app.use(express.static(path.join(__dirname, 'public'), {
  extensions: ['html'],
  maxAge: '1h',
  // 화면(index.html)은 항상 최신을 확인하고, 스크립트·스타일은 5분만 캐시한다.
  // 앱을 고친 뒤 브라우저가 예전 화면을 한 시간씩 붙들고 있지 않게 하려는 것.
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    else if (/\.(js|css)$/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=300');
  }
}));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ ok: false, error: 'API 주소를 찾을 수 없습니다.' });
    return;
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  if (status >= 500) console.error('[error]', error);
  if (res.headersSent) return;
  res.status(status).json({ ok: false, error: error.message || '서버 오류가 발생했습니다.' });
});

const server = app.listen(PORT, HOST, () => {
  const settings = store.publicSettings();
  console.log(`영수증톡톡 실행 중: http://localhost:${PORT}`);
  console.log(`인식 엔진: ${settings.engine === 'gemini' ? `Gemini (${settings.geminiModel})` : '데모 파서 (GEMINI_API_KEY 없음)'}`);
});

function shutdown(signal) {
  console.log(`\n${signal} 수신 · 서버를 정리합니다.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;
