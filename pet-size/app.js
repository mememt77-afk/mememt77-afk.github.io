/* 반려동물 옷·하네스 사이즈 계산 — 정적 웹툴 (2026-12) */

const PETS = {
  dog: {
    label: '강아지',
    note: '국내 강아지 의류에서 흔히 쓰는 기준',
    rows: [
      { n: 'XS',  neck: [16, 20], chest: [28, 34], back: [18, 22], kg: [1, 2.5] },
      { n: 'S',   neck: [20, 24], chest: [34, 40], back: [22, 26], kg: [2, 3.5] },
      { n: 'M',   neck: [24, 28], chest: [40, 46], back: [26, 31], kg: [3, 5] },
      { n: 'L',   neck: [28, 33], chest: [46, 53], back: [31, 36], kg: [5, 7] },
      { n: 'XL',  neck: [33, 38], chest: [53, 61], back: [36, 41], kg: [7, 10] },
      { n: '2XL', neck: [38, 44], chest: [61, 70], back: [41, 47], kg: [10, 14] }
    ],
    estChest(w) {
      if (w <= 7) return 23 + 3.5 * w;
      if (w <= 15) return 32 + 2.214 * w;
      return 42.5 + 1.5 * w;
    }
  },
  cat: {
    label: '고양이',
    note: '고양이는 같은 무게라도 가슴 차이가 커요',
    rows: [
      { n: 'XS',  neck: [15, 18], chest: [24, 29], back: [18, 22], kg: [1.2, 2.5] },
      { n: 'S',   neck: [18, 21], chest: [29, 33], back: [22, 26], kg: [2.5, 4] },
      { n: 'M',   neck: [21, 24], chest: [33, 37], back: [26, 30], kg: [4, 5.5] },
      { n: 'L',   neck: [24, 27], chest: [37, 42], back: [30, 34], kg: [5.5, 7.5] },
      { n: 'XL',  neck: [27, 30], chest: [42, 47], back: [34, 38], kg: [7.5, 9] },
      { n: '2XL', neck: [30, 34], chest: [47, 53], back: [38, 42], kg: [9, 11] }
    ],
    estChest(w) {
      return 22.9 + 2.44 * w;
    }
  }
};

const AFFILIATE = {
  dog: 'https://link.coupang.com/a/i6WoAX2bU4',
  cat: 'https://link.coupang.com/a/i6WoFYLbj2'
};

const els = {
  seg: [...document.querySelectorAll('.seg-btn')],
  w: document.getElementById('w'),
  neck: document.getElementById('neck'),
  chest: document.getElementById('chest'),
  back: document.getElementById('back'),
  result: document.getElementById('result'),
  table: document.querySelector('#sizeTable tbody'),
  tblPet: document.getElementById('tblPet'),
  offerDog: document.getElementById('offerDog'),
  offerCat: document.getElementById('offerCat'),
  toast: document.getElementById('toast')
};

let pet = 'dog';
let last = null;

const num = (v) => {
  const n = parseFloat(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const track = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params); };
const round1 = (v) => Math.round(v * 10) / 10;

function sizeFor(species, target) {
  const rows = PETS[species].rows;
  const i = rows.findIndex((r) => target <= r.chest[1] + 0.001);
  if (i === -1) return { i: rows.length - 1, row: rows[rows.length - 1], over: true };
  return { i, row: rows[i], under: target < rows[0].chest[0] - 4 };
}

function sizeForBack(species, back) {
  const rows = PETS[species].rows;
  const i = rows.findIndex((r) => back <= r.back[1] + 0.001);
  if (i === -1) return { i: rows.length - 1, over: true };
  return { i };
}

function readInputs() {
  const w = num(els.w.value);
  const neck = num(els.neck.value);
  const chest = num(els.chest.value);
  const back = num(els.back.value);
  return {
    w: w && w > 0 && w <= 80 ? w : null,
    neck: neck && neck >= 10 && neck <= 120 ? neck : null,
    chest: chest && chest >= 15 && chest <= 120 ? chest : null,
    back: back && back >= 10 && back <= 100 ? back : null
  };
}

function fitText(s) {
  return s.over ? `${s.row.n}<span class="plus">+</span>` : s.row.n;
}

function render() {
  const v = readInputs();
  const data = PETS[pet];

  if (!v.chest && !v.w) {
    els.result.innerHTML = '<p class="r-empty">체중이나 가슴둘레를 넣으면<br><b>바로 추천 사이즈</b>가 나와요.</p>';
    highlight(null);
    return;
  }

  let baseChest, basisHtml, badge, badgeClass = '', rangeNote = '';
  if (v.chest) {
    baseChest = v.chest;
    basisHtml = `가슴 <b>${v.chest}cm</b> 기준<br>여유 2.5cm 넣어 계산`;
  } else {
    const est = data.estChest(v.w);
    baseChest = est;
    basisHtml = `체중 <b>${v.w}kg</b>으로 추정<br>가슴 약 ${Math.round(est)}cm (±4cm)`;
  }

  const loose = sizeFor(pet, baseChest + 2.5);
  const snug = sizeFor(pet, baseChest + 1);

  if (!v.chest) {
    const est = data.estChest(v.w);
    const lo = sizeFor(pet, est - 4 + 2.5);
    const hi = sizeFor(pet, est + 4 + 2.5);
    badge = fitText(loose);
    if (lo.row.n !== hi.row.n) {
      rangeNote = '체중만으로는 한 치수 차이날 수 있어요. 가슴둘레를 재면 정확해져요.';
    }
  } else {
    badge = fitText(loose);
  }

  // fit checks
  const checks = [];
  const row = loose.row;

  if (v.chest) {
    const slack = row.chest[1] - v.chest;
    const tight = v.chest > row.chest[1] - 1;
    checks.push({
      cls: tight ? 'warn' : '',
      t: `가슴 ${v.chest}cm → ${row.n} 옷 가슴 ${row.chest[0]}~${row.chest[1]}cm`,
      d: slack >= 0 ? `여유 약 ${Math.round(slack)}cm` : '여유 없음'
    });
  }

  if (v.neck) {
    const big = v.neck > row.neck[1];
    const small = v.neck < row.neck[0] - 3;
    checks.push({
      cls: big ? 'warn' : (small ? 'info' : ''),
      t: `목 ${v.neck}cm → ${row.n} 목 ${row.neck[0]}~${row.neck[1]}cm`,
      d: big ? '목이 커요 · 하네스는 조절형으로' : (small ? '목이 헐렁해요' : '잘 맞아요')
    });
  }

  if (v.back) {
    const short = v.back > row.back[1];
    const long = v.back < row.back[0] - 4;
    checks.push({
      cls: short ? 'warn' : (long ? 'info' : ''),
      t: `등 ${v.back}cm → ${row.n} 등 ${row.back[0]}~${row.back[1]}cm`,
      d: short ? '등이 짧아요 · 한 치수 위와 비교' : (long ? '등이 길어 배가 가려질 수 있어요' : '잘 맞아요')
    });
  }

  if (!v.chest) {
    checks.push({
      cls: 'info',
      t: `추정 가슴 ${Math.round(baseChest)}cm (±4cm)`,
      d: '가슴둘레를 재면 정확해져요'
    });
  }

  if (v.back && v.chest) {
    const byBack = sizeForBack(pet, v.back);
    const gap = byBack.i - loose.i;
    if (gap === 1 && !byBack.over) {
      checks.push({
        cls: 'info',
        t: `등길이만 보면 ${PETS[pet].rows[byBack.i].n}`,
        d: '옷이라면 한 치수 위도 함께 비교해 보세요'
      });
    } else if (gap >= 2) {
      checks.push({
        cls: 'info',
        t: '등이 긴 체형이에요',
        d: '가슴에 맞춘 사이즈로는 등이 짧을 수 있어요'
      });
    }
  }

  const chip = (k, s, on) => `
    <div class="fit${on ? ' is-on' : ''}">
      <div class="k">${k}</div>
      <div class="v">${fitText(s)}</div>
      <div class="s">가슴 ${s.row.chest[0]}~${s.row.chest[1]}cm</div>
    </div>`;

  els.result.innerHTML = `
    <div class="r-top">
      <div>
        <div class="r-label">추천 사이즈 · ${data.label}</div>
        <div class="r-size${badgeClass}">${badge}</div>
      </div>
      <div class="r-basis">${basisHtml}</div>
    </div>
    <div class="r-line"></div>
    <div class="fits">
      ${chip('여유핏 · 옷', loose, true)}
      ${chip('딱맞는핏 · 하네스', snug, false)}
    </div>
    <ul class="checks">
      ${checks.map((c) => `<li class="${c.cls}"><span class="ic">${c.cls === 'warn' ? '!' : (c.cls === 'info' ? '·' : '✓')}</span><span><b>${c.t}</b><br>${c.d}</span></li>`).join('')}
    </ul>
    <div class="r-cta">
      <button type="button" class="share" id="shareBtn">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.2c0 .9.7 1.6 1.6 1.6h10.8c.9 0 1.6-.7 1.6-1.6V14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        결과 공유
      </button>
    </div>
    <p class="r-tip">${rangeNote || '옷은 가슴 여유 2~3cm, 하네스는 1cm가 기준이에요. 경계면 옷은 한 치수 크게.'}</p>
  `;

  last = { badge, loose, snug, v, data };
  document.getElementById('shareBtn').addEventListener('click', share);
  highlight(loose.row.n);
}

function highlight(name) {
  [...els.table.querySelectorAll('tr')].forEach((tr) => {
    tr.classList.toggle('on', !!name && tr.dataset.size === name.replace(/[^A-Za-z0-9]/g, ''));
  });
}

function renderTable() {
  const data = PETS[pet];
  els.tblPet.textContent = data.label;
  els.table.innerHTML = data.rows.map((r) => `
    <tr data-size="${r.n}">
      <th>${r.n}</th>
      <td>${r.neck[0]}~${r.neck[1]}</td>
      <td>${r.chest[0]}~${r.chest[1]}</td>
      <td>${r.back[0]}~${r.back[1]}</td>
      <td>${r.kg[0]}~${r.kg[1]}kg</td>
    </tr>`).join('');
}

function setPet(next) {
  pet = next;
  els.seg.forEach((b) => {
    const on = b.dataset.pet === pet;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  els.offerDog.hidden = pet !== 'dog';
  els.offerCat.hidden = pet !== 'cat';
  renderTable();
  render();
  track('pet_change', { pet });
}

function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => els.toast.classList.remove('on'), 1900);
}

async function share() {
  const url = new URL(location.href);
  url.search = '';
  const p = new URLSearchParams({ p: pet });
  const v = readInputs();
  if (v.w) p.set('w', v.w);
  if (v.neck) p.set('n', v.neck);
  if (v.chest) p.set('c', v.chest);
  if (v.back) p.set('b', v.back);
  url.search = p.toString();

  const size = last ? last.badge.replace(/<[^>]+>/g, '') : '';
  const text = `우리 아이 ${PETS[pet].label} 옷은 ${size} 사이즈래요 · 체중·가슴둘레로 바로 찾기`;
  track('share', { pet, size });

  if (navigator.share) {
    try {
      await navigator.share({ title: '반려동물 옷 사이즈 찾기', text, url: url.toString() });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url.toString()}`);
    toast('링크를 복사했어요');
  } catch (e) {
    window.prompt('아래 링크를 복사해 주세요', url.toString());
  }
}

/* events */
els.seg.forEach((b) => b.addEventListener('click', () => setPet(b.dataset.pet)));

[els.w, els.neck, els.chest, els.back].forEach((el) => {
  el.addEventListener('input', () => {
    el.value = el.value.replace(/[^\d.,]/g, '');
    render();
  });
});

document.querySelectorAll('.step').forEach((btn) => {
  btn.addEventListener('click', () => {
    const el = document.getElementById(btn.dataset.target);
    const cur = num(el.value) ?? 0;
    const next = clamp(round1(cur + parseFloat(btn.dataset.step)), 0, 80);
    el.value = next ? String(round1(next)) : '';
    render();
    track('step', { field: btn.dataset.target });
  });
});

[['offerDog', 'dog'], ['offerCat', 'cat']].forEach(([id, kind]) => {
  const a = document.getElementById(id);
  a.href = AFFILIATE[kind];
  a.addEventListener('click', () => {
    track('cta_click', { item: `pet_size_tool_${kind}` });
  });
});

/* URL로 결과 재현: ?p=dog&w=5&c=42&b=30 */
(function loadParams() {
  const q = new URLSearchParams(location.search);
  const p = q.get('p');
  if (p === 'cat' || p === 'dog') pet = p;
  if (q.get('w')) els.w.value = q.get('w');
  if (q.get('n')) els.neck.value = q.get('n');
  if (q.get('c')) els.chest.value = q.get('c');
  if (q.get('b')) els.back.value = q.get('b');
})();

els.offerDog.hidden = pet !== 'dog';
els.offerCat.hidden = pet !== 'cat';
els.seg.forEach((b) => {
  const on = b.dataset.pet === pet;
  b.classList.toggle('is-on', on);
  b.setAttribute('aria-selected', on ? 'true' : 'false');
});
renderTable();
render();
