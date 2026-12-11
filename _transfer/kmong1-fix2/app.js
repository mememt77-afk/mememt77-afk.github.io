/* 영수증톡톡 프론트엔드 (바닐라 JS, 빌드 없음) */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const state = {
    settings: null,
    receipts: [],
    summary: null,
    todayReceipts: [],
    months: [],
    month: '',
    today: '',
    category: '전체',
    workerFilter: '전체',
    worker: localStorage.getItem('rt_worker') || '',
    reviewId: null,
    lastFilledId: null,
    uploading: false
  };

  const won = (value) => (Number(value) || 0).toLocaleString('ko-KR');
  const wonUnit = (value) => `${won(value)}원`;

  function kstParts(iso) {
    const date = iso ? new Date(iso) : new Date();
    if (Number.isNaN(date.getTime())) return { time: '', date: '' };
    const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return {
      time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
      date: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
    };
  }
  const shortDate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    return match ? `${Number(match[2])}/${Number(match[3])}` : String(value || '');
  };
  const monthTitle = (value) => {
    const match = /^(\d{4})-(\d{2})$/.exec(String(value || ''));
    return match ? `${Number(match[2])}월` : '이번 달';
  };

  /* ------------------------------------------------------------------ */
  /* API                                                                */
  /* ------------------------------------------------------------------ */
  async function api(path, options = {}) {
    const init = { ...options };
    if (init.body && !(init.body instanceof FormData)) {
      init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) };
      init.body = JSON.stringify(init.body);
    }
    let response;
    try {
      response = await fetch(path, init);
    } catch (error) {
      throw new Error('인터넷 연결을 확인해 주세요.');
    }
    let payload = {};
    try { payload = await response.json(); } catch { payload = {}; }
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || `요청을 처리하지 못했습니다 (${response.status})`);
    }
    return payload;
  }

  /* ------------------------------------------------------------------ */
  /* 토스트                                                              */
  /* ------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message, tone = 'ok') {
    const node = $('#toast');
    $('#toastText').textContent = message;
    $('#toastIcon').textContent = tone === 'error' ? '!' : '✓';
    node.classList.toggle('is-error', tone === 'error');
    node.hidden = false;
    requestAnimationFrame(() => node.classList.add('is-on'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.classList.remove('is-on');
      setTimeout(() => { node.hidden = true; }, 220);
    }, 3200);
  }

  /* ------------------------------------------------------------------ */
  /* 상태 새로고침                                                       */
  /* ------------------------------------------------------------------ */
  async function refresh(month) {
    const target = month || state.month;
    const query = target ? `?month=${encodeURIComponent(target)}` : '';
    const data = await api(`/api/state${query}`);
    state.settings = data.settings;
    state.receipts = data.receipts || [];
    state.summary = data.summary;
    state.todayReceipts = data.todayReceipts || [];
    state.months = data.months || [];
    state.month = data.month;
    state.today = data.today;
    if (!state.worker) {
      const members = state.settings.teamMembers || [];
      state.worker = members.includes('김대리') ? '김대리' : (members[0] || '팀원');
    }
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* 공통 렌더                                                           */
  /* ------------------------------------------------------------------ */
  function renderAll() {
    $('#workerName').textContent = state.worker || '팀원';
    renderEngineHint();
    renderToday();
    renderReview();
    renderLedger();
  }

  function renderEngineHint() {
    const hint = $('#engineHint');
    if (!state.settings) return;
    if (state.settings.engine === 'gemini') {
      hint.innerHTML = `<span>🔎 <b>Gemini ${esc(state.settings.geminiModel)}</b> 가 사진에서 항목·부가세를 읽습니다</span>`;
    } else {
      hint.innerHTML = '<span>🔎 <b>데모 파서</b> 모드 · 설정에서 Gemini 키를 넣으면 실제 사진 판독</span>';
    }
  }

  function categoryTag(category) {
    return `<span class="tag tag-cat-${esc(category)}">${esc(category)}</span>`;
  }

  function draftTag() {
    return '<span class="tag tag-warn">확인필요</span>';
  }

  /* ------------------------------------------------------------------ */
  /* ① 업로드 화면                                                       */
  /* ------------------------------------------------------------------ */
  function renderToday() {
    const list = $('#todayList');
    const items = state.todayReceipts || [];
    $('#todayCount').textContent = `${items.length}건`;
    $('#todayEmpty').hidden = items.length > 0;
    list.innerHTML = items.map((receipt) => {
      const time = kstParts(receipt.createdAt).time;
      const isDraft = receipt.status !== 'confirmed';
      return `<li>
        <button type="button" class="row-open" data-today="${esc(receipt.id)}" aria-label="${esc(receipt.vendor || '영수증')} ${isDraft ? '검수하기' : '세부내역 보기'}">
          <div class="row-main">
            <div class="row-title">${esc(receipt.vendor || '상호명 미인식')}</div>
            <div class="row-sub">
              <span>${esc(time)}</span><span>·</span><span>${esc(receipt.worker)}</span><span>·</span>
              ${isDraft ? draftTag() : categoryTag(receipt.category)}
            </div>
          </div>
          <div class="row-amount">${wonUnit(receipt.total)}</div>
          ${chevronIcon}
        </button>
      </li>`;
    }).join('');
  }

  function queueItem(file, url) {
    const li = document.createElement('li');
    li.className = 'queue-item';
    li.innerHTML = `<img src="${url}" alt="">
      <span class="q-name">${esc(file.name)}</span>
      <span class="q-state"><span class="spin"></span>AI 분석 중</span>`;
    return li;
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || state.uploading) return;
    const limited = files.slice(0, 10);
    if (files.length > 10) toast('한 번에 최대 10장까지 올릴 수 있습니다', 'error');

    state.uploading = true;
    const queueCard = $('#queueCard');
    const queueList = $('#queueList');
    queueList.innerHTML = '';
    const urls = [];
    limited.forEach((file) => {
      const url = URL.createObjectURL(file);
      urls.push(url);
      queueList.appendChild(queueItem(file, url));
    });
    $('#queueCount').textContent = `${limited.length}장`;
    queueCard.hidden = false;

    const form = new FormData();
    limited.forEach((file) => form.append('photos', file, file.name));
    form.append('worker', state.worker);

    try {
      const result = await api('/api/receipts/upload', { method: 'POST', body: form });
      const received = result.receipts || [];
      toast(`${received.length}장을 인식했어요 · 검수 화면으로 이동합니다`);
      await refresh();
      if (received.length) {
        state.reviewId = received[0].id;
        state.lastFilledId = null;
        switchTab('review');
        renderReview(true);
      }
    } catch (error) {
      toast(error.message || '사진을 올리지 못했습니다', 'error');
    } finally {
      state.uploading = false;
      queueCard.hidden = true;
      queueList.innerHTML = '';
      urls.forEach((url) => URL.revokeObjectURL(url));
    }
  }

  /* ------------------------------------------------------------------ */
  /* ② 검수 화면                                                         */
  /* ------------------------------------------------------------------ */
  function drafts() {
    return state.receipts.filter((receipt) => receipt.status !== 'confirmed');
  }

  function renderReview(force = false) {
    const pending = drafts();
    const empty = $('#reviewEmpty');
    const body = $('#reviewBody');

    $('#reviewBadge').hidden = pending.length === 0;
    $('#reviewBadge').textContent = String(pending.length);

    if (!pending.length) {
      empty.hidden = false;
      body.hidden = true;
      state.lastFilledId = null;
      state.reviewId = null;
      return;
    }
    empty.hidden = true;
    body.hidden = false;

    let current = pending.find((receipt) => receipt.id === state.reviewId);
    if (!current) {
      current = pending[0];
      state.reviewId = current.id;
      force = true;
    }

    const strip = $('#reviewStrip');
    strip.hidden = pending.length <= 1;
    strip.innerHTML = pending.map((receipt, index) => `
      <button type="button" class="strip-item${receipt.id === current.id ? ' is-active' : ''}" data-review="${esc(receipt.id)}" title="${esc(receipt.vendor || '영수증')}">
        ${receipt.photoUrl ? `<img src="${esc(receipt.photoUrl)}" alt="">` : ''}
        <span class="num">${index + 1}</span>
      </button>`).join('');

    const photo = $('#reviewPhoto');
    if (current.photoUrl) {
      photo.src = current.photoUrl;
      photo.style.visibility = 'visible';
      $('#openPhoto').dataset.photo = current.photoUrl;
    } else {
      photo.removeAttribute('src');
      photo.style.visibility = 'hidden';
      $('#openPhoto').dataset.photo = '';
    }

    const engineLabels = {
      gemini: `Gemini ${state.settings.geminiModel} 인식`,
      demo: '데모 파서 인식',
      none: '직접 입력 필요'
    };
    const engineChip = $('#ocrEngine');
    engineChip.textContent = engineLabels[current.ocr?.engine] || '자동 인식';
    engineChip.classList.toggle('is-demo', current.ocr?.engine !== 'gemini');
    const confidence = current.ocr?.confidence || 0;
    $('#ocrConf').textContent = confidence ? `확신도 ${Math.round(confidence * 100)}%` : '';

    if (force || state.lastFilledId !== current.id) {
      fillForm(current);
      state.lastFilledId = current.id;
    }
  }

  function fillForm(receipt) {
    const settings = state.settings;
    const categorySelect = $('#fCategory');
    categorySelect.innerHTML = (settings.categories || []).map((category) =>
      `<option value="${esc(category)}"${category === receipt.category ? ' selected' : ''}>${esc(category)}</option>`).join('');

    const workerSelect = $('#fWorker');
    const members = Array.from(new Set([...(settings.teamMembers || []), receipt.worker].filter(Boolean)));
    workerSelect.innerHTML = members.map((worker) =>
      `<option value="${esc(worker)}"${worker === receipt.worker ? ' selected' : ''}>${esc(worker)}</option>`).join('');

    $('#fVendor').value = receipt.vendor || '';
    $('#fDate').value = receipt.date || state.today;
    $('#fDatePicker').value = receipt.date || state.today;
    $('#fSupply').value = receipt.supply ? won(receipt.supply) : '';
    $('#fVat').value = receipt.vat ? won(receipt.vat) : '';
    $('#fTotal').value = receipt.total ? won(receipt.total) : '';
    $('#fSite').value = receipt.site || '';
    $('#fPayment').value = receipt.payment || '';
    $('#fVehicle').value = receipt.vehicle || '';
    $('#fMemo').value = receipt.memo || '';
    $('#vatRateLabel').textContent = `${settings.taxRate ?? 10}%`;

    const vendorBadge = $('#recVendor');
    const recognized = Boolean(receipt.vendor);
    vendorBadge.textContent = recognized ? '인식됨' : '직접 입력';
    vendorBadge.classList.toggle('is-warn', !recognized);

    const custom = settings.customFields || {};
    $('#siteField').hidden = !custom.site;
    $('#paymentField').hidden = !custom.payment;
    $('#vehicleField').hidden = !custom.vehicle;
    $('#customRow').hidden = !custom.site && !custom.payment;
    if ($('#customRow').hidden) $('#customRow').style.display = 'none';
    else $('#customRow').style.display = '';

    const note = receipt.ocr?.note || '';
    const text = receipt.ocr?.text || '';
    $('#ocrText').textContent = [note, text].filter(Boolean).join('\n\n') || '인식된 원문이 없습니다.';
    checkSum();
  }

  function normalizeDateInput(value) {
    const text = String(value || '').trim();
    const digits = text.replace(/[^\d]/g, '');
    if (digits.length === 8) {
      const year = digits.slice(0, 4);
      const month = digits.slice(4, 6);
      const day = digits.slice(6, 8);
      if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
        return `${year}-${month}-${day}`;
      }
    }
    const match = /^(\d{4})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/.exec(text);
    if (match) {
      const [year, month, day] = [match[1], Number(match[2]), Number(match[3])];
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    return '';
  }

  function parseNumber(value) {
    const digits = String(value || '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  }

  function setNumber(input, value) {
    input.value = value ? won(value) : '';
  }

  function checkSum() {
    const supply = parseNumber($('#fSupply').value);
    const vat = parseNumber($('#fVat').value);
    const total = parseNumber($('#fTotal').value);
    const warn = $('#sumWarn');
    warn.hidden = !(total > 0 && supply + vat !== total);
  }

  function collectForm() {
    return {
      vendor: $('#fVendor').value.trim(),
      date: normalizeDateInput($('#fDate').value) || $('#fDate').value.trim(),
      category: $('#fCategory').value,
      supply: parseNumber($('#fSupply').value),
      vat: parseNumber($('#fVat').value),
      total: parseNumber($('#fTotal').value),
      site: $('#fSite').value.trim(),
      payment: $('#fPayment').value.trim(),
      vehicle: $('#fVehicle').value.trim(),
      memo: $('#fMemo').value.trim(),
      worker: $('#fWorker').value
    };
  }

  async function confirmCurrent() {
    const id = state.reviewId;
    if (!id) return;
    const body = collectForm();
    if (!body.total) {
      toast('합계금액을 입력해야 장부에 저장할 수 있습니다', 'error');
      $('#fTotal').focus();
      return;
    }
    const button = $('#btnConfirm');
    button.disabled = true;
    try {
      await api(`/api/receipts/${id}/confirm`, { method: 'POST', body });
      const remaining = drafts().filter((receipt) => receipt.id !== id);
      state.reviewId = remaining[0]?.id || null;
      state.lastFilledId = null;
      await refresh();
      toast(remaining.length ? `장부에 저장했습니다 · 다음 ${remaining.length}건` : '모든 영수증을 장부에 정리했습니다');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function deleteCurrent() {
    const id = state.reviewId;
    if (!id) return;
    if (!window.confirm('이 사진을 목록에서 지울까요? 장부에 저장한 영수증은 지워지지 않습니다.')) return;
    try {
      await api(`/api/receipts/${id}`, { method: 'DELETE' });
      const remaining = drafts().filter((receipt) => receipt.id !== id);
      state.reviewId = remaining[0]?.id || null;
      state.lastFilledId = null;
      await refresh();
      toast('사진을 지웠습니다');
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function nextDraft() {
    const pending = drafts();
    if (pending.length < 2) {
      toast('검수할 영수증이 하나뿐입니다');
      return;
    }
    const index = pending.findIndex((receipt) => receipt.id === state.reviewId);
    const next = pending[(index + 1) % pending.length];
    state.reviewId = next.id;
    renderReview(true);
  }

  /* ------------------------------------------------------------------ */
  /* ③ 경리 화면                                                         */
  /* ------------------------------------------------------------------ */
  function renderLedger() {
    const summary = state.summary || { count: 0, draftCount: 0, total: 0, vat: 0, supply: 0, byCategory: [], byWorker: [] };
    const settings = state.settings || {};
    const confirmedAll = (state.receipts || []).filter((receipt) => receipt.status === 'confirmed');
    const memberOrder = settings.teamMembers || [];
    const sumOf = (list, key) => list.reduce((sum, receipt) => sum + (Number(receipt[key]) || 0), 0);

    // 팀원 필터 선택지: 설정 팀원 순서 + 장부에만 있는 이름
    const presentWorkers = Array.from(new Set(confirmedAll.map((receipt) => receipt.worker).filter(Boolean)));
    const workerChoices = ['전체', ...memberOrder.filter((name) => presentWorkers.includes(name)), ...presentWorkers.filter((name) => !memberOrder.includes(name))];
    if (state.workerFilter !== '전체' && !workerChoices.includes(state.workerFilter)) state.workerFilter = '전체';

    const categoryRows = confirmedAll.filter((receipt) => state.category === '전체' || receipt.category === state.category);
    const rows = categoryRows.filter((receipt) => state.workerFilter === '전체' || receipt.worker === state.workerFilter);
    const filterActive = state.category !== '전체' || state.workerFilter !== '전체';
    const scopeLabel = [state.category === '전체' ? '' : state.category, state.workerFilter === '전체' ? '' : state.workerFilter].filter(Boolean).join(' · ');

    // KPI: 필터를 고르면 그 범위의 합계·건수·부가세로 바꿔 보여 준다.
    const shown = filterActive
      ? { count: rows.length, total: sumOf(rows, 'total'), vat: sumOf(rows, 'vat'), supply: sumOf(rows, 'supply') }
      : summary;
    $('#kpiMonthLabel').textContent = filterActive ? `${monthTitle(state.month)} · ${scopeLabel} 지출` : `${monthTitle(state.month)} 누적 지출`;
    $('#kpiTotal').textContent = wonUnit(shown.total);
    $('#kpiCount').textContent = filterActive ? `검수 완료 ${shown.count}건 · 전체 ${summary.count}건` : `검수 완료 ${shown.count}건`;
    $('#kpiVat').textContent = wonUnit(shown.vat);
    $('#kpiSupply').textContent = `공급가액 ${wonUnit(shown.supply)}`;
    $('#monthPillText').textContent = `${monthTitle(state.month)} 마감`;
    $('#monthHint').textContent = (state.months || []).includes(state.month) ? '이 달 장부' : '새 달';

    const alert = $('#draftAlert');
    if (summary.draftCount > 0) {
      alert.hidden = false;
      $('#draftAlertText').textContent = `검수 대기 ${summary.draftCount}건이 아직 장부에 없습니다`;
    } else {
      alert.hidden = true;
    }

    // 계정과목 칩 건수는 지금 고른 팀원 기준으로 센다 (두 필터가 같이 움직이게).
    const categoryScoped = state.workerFilter === '전체' ? confirmedAll : confirmedAll.filter((receipt) => receipt.worker === state.workerFilter);
    const countIn = (list, category) => list.filter((receipt) => category === '전체' || receipt.category === category).length;
    const chips = [{ category: '전체', count: categoryScoped.length }].concat(
      (summary.byCategory || []).map((entry) => ({ category: entry.category, count: countIn(categoryScoped, entry.category) }))
    );
    $('#ledgerChips').innerHTML = chips.map((chip) => `
      <button type="button" class="chip${state.category === chip.category ? ' is-active' : ''}" data-category="${esc(chip.category)}" aria-pressed="${state.category === chip.category}">
        ${esc(chip.category)}<span class="n">${chip.count}</span>
      </button>`).join('');

    // 팀원 칩도 같은 규칙으로 건수를 센다. (예전 화면 캐시와 섞여도 앱이 멈추지 않게 방어)
    const workerChips = $('#workerChips');
    if (workerChips) workerChips.innerHTML = workerChoices.map((name) => {
      const count = name === '전체'
        ? categoryRows.length
        : categoryRows.filter((receipt) => receipt.worker === name).length;
      return `<button type="button" class="chip chip-worker${state.workerFilter === name ? ' is-active' : ''}" data-worker="${esc(name)}" aria-pressed="${state.workerFilter === name}">
        ${name === '전체' ? '팀원 전체' : esc(name)}<span class="n">${count}</span>
      </button>`;
    }).join('');

    // 팀원별 취합은 지금 고른 계정과목 기준으로 다시 계산한다 (필터와 표가 어긋나지 않게).
    const seen = Array.from(new Set(categoryRows.map((receipt) => receipt.worker).filter(Boolean)));
    const orderedWorkers = [...memberOrder.filter((name) => seen.includes(name)), ...seen.filter((name) => !memberOrder.includes(name))];
    const workers = orderedWorkers.map((worker) => {
      const list = categoryRows.filter((receipt) => receipt.worker === worker);
      return {
        worker,
        count: list.length,
        total: sumOf(list, 'total'),
        vat: sumOf(list, 'vat')
      };
    });
    $('#workerCount').textContent = `${workers.length}명`;
    const max = Math.max(1, ...workers.map((worker) => worker.total));
    $('#workerList').innerHTML = workers.map((worker) => `
      <li>
        <button type="button" class="worker-pick${state.workerFilter === worker.worker ? ' is-active' : ''}" data-worker="${esc(worker.worker)}" aria-pressed="${state.workerFilter === worker.worker}">
          <span class="avatar">${esc(worker.worker.slice(0, 1))}</span>
          <div class="worker-body">
            <div class="worker-top">
              <span class="worker-name">${esc(worker.worker)}</span>
              <span class="worker-amt">${wonUnit(worker.total)}</span>
            </div>
            <div class="worker-bar"><span style="width:${Math.round((worker.total / max) * 100)}%"></span></div>
            <div class="worker-cnt">${worker.count}건 · 부가세 ${wonUnit(worker.vat)}</div>
          </div>
        </button>
      </li>`).join('') || '<li class="empty-inline">검수 완료된 영수증이 없습니다</li>';

    $('#ledgerCount').textContent = `${rows.length}건`;
    $('#ledgerEmpty').hidden = rows.length > 0;
    $('#ledgerEmpty').textContent = filterActive ? '고른 조건(계정과목·팀원)에 맞는 영수증이 없습니다.' : '이 달에 정리된 영수증이 없습니다.';
    $('#ledgerList').innerHTML = rows.map((receipt) => `
      <li>
        <button type="button" class="row-open" data-receipt="${esc(receipt.id)}" aria-label="${esc(receipt.vendor || '영수증')} 세부내역 보기">
          <span class="row-thumb">${receipt.photoUrl
            ? `<img src="${esc(receipt.photoUrl)}" alt="" loading="lazy">`
            : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 3.5h7.5L19 8v12.5H7z"/><path d="M14 3.5V8h4.5"/><path d="M9.6 12.4h5.2M9.6 15.8h3.6"/></svg>'}</span>
          <div class="row-main">
            <div class="row-title">${esc(receipt.vendor || '상호명 없음')}</div>
            <div class="row-sub">
              <span>${esc(shortDate(receipt.date))}</span><span>·</span><span>${esc(receipt.worker)}</span>
              <span>·</span>${categoryTag(receipt.category)}
              <span>· 부가세 ${won(receipt.vat)}</span>
            </div>
          </div>
          <div class="row-amount">${wonUnit(receipt.total)}</div>
          ${chevronIcon}
        </button>
      </li>`).join('');

    $('#exportNote').textContent = `검수 완료 ${rows.length}건 · ${state.category === '전체' ? '전체 계정과목' : state.category} · ${state.workerFilter === '전체' ? '전체 팀원' : state.workerFilter} · 숫자 서식 그대로`;
  }

  function selectWorkerFilter(name) {
    state.workerFilter = (name === '전체' || state.workerFilter === name) ? '전체' : name;
    renderLedger();
  }

  function exportXlsx() {
    if (!state.summary || state.summary.count === 0) {
      toast('이 달에 검수 완료된 영수증이 없습니다', 'error');
      return;
    }
    const params = new URLSearchParams({ month: state.month, category: state.category });
    if (state.workerFilter && state.workerFilter !== '전체') params.set('worker', state.workerFilter);
    const link = document.createElement('a');
    link.href = `/api/export.xlsx?${params.toString()}`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    const scope = state.workerFilter === '전체' ? '' : ` · ${state.workerFilter}`;
    toast(`세무사용 엑셀(.xlsx)을 만들었습니다${scope}`);
  }

  /* ------------------------------------------------------------------ */
  /* ④ 영수증 세부내역 시트                                              */
  /* ------------------------------------------------------------------ */
  const chevronIcon = '<span class="row-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 6 6 6-6 6"/></svg></span>';

  function detailRows(receipt) {
    const settings = state.settings || {};
    const custom = settings.customFields || {};
    const rate = settings.taxRate ?? 10;
    const rows = [
      ['상호명', receipt.vendor || '미입력'],
      ['결제일자', receipt.date || '미입력'],
      ['계정과목', receipt.category || '미입력'],
      ['공급가액', wonUnit(receipt.supply)],
      [`부가세 (${rate}%)`, wonUnit(receipt.vat)],
      ['총 합계금액', wonUnit(receipt.total)]
    ];
    if (custom.site || receipt.site) rows.push(['현장명', receipt.site || '미입력']);
    if (custom.vehicle || receipt.vehicle) rows.push(['차량번호', receipt.vehicle || '미입력']);
    if (custom.payment || receipt.payment) rows.push(['결제수단', receipt.payment || '미입력']);
    rows.push(['팀원', receipt.worker || '미입력']);
    rows.push(['비고', receipt.memo || '없음']);
    return rows;
  }

  function openReceiptSheet(receipt) {
    if (!receipt) return;
    const wrap = document.createElement('div');
    wrap.className = 'detail-wrap';

    const badges = document.createElement('div');
    badges.className = 'detail-badges';
    badges.innerHTML = `${receipt.status === 'confirmed' ? '<span class="tag tag-done">장부 반영</span>' : '<span class="tag tag-warn">확인필요</span>'}${categoryTag(receipt.category)}`;

    const photo = document.createElement('button');
    photo.type = 'button';
    if (receipt.photoUrl) {
      photo.className = 'detail-photo';
      photo.innerHTML = `<img src="${esc(receipt.photoUrl)}" alt="원본 영수증 사진"><span class="detail-zoom">원본 크게 보기</span>`;
      photo.addEventListener('click', () => openLightbox(receipt.photoUrl, `${receipt.vendor || '영수증'} · ${receipt.date || ''}`));
    } else {
      photo.className = 'detail-photo is-empty';
      photo.disabled = true;
      photo.textContent = '원본 사진이 없는 영수증입니다';
    }

    const table = document.createElement('dl');
    table.className = 'detail-table';
    table.innerHTML = detailRows(receipt).map(([label, value]) => `
      <div class="detail-row${label === '총 합계금액' ? ' is-total' : ''}">
        <dt>${esc(label)}</dt>
        <dd>${esc(value)}</dd>
      </div>`).join('');

    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn btn-emerald';
    edit.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>수정하기';
    edit.addEventListener('click', () => openReceiptEdit(receipt));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-danger-ghost btn-sm';
    remove.textContent = '삭제하기';
    remove.addEventListener('click', () => deleteReceipt(receipt));
    actions.appendChild(edit);
    actions.appendChild(remove);

    const note = document.createElement('p');
    note.className = 'note-box';
    note.innerHTML = '수정하거나 삭제하면 <b>이 달 합계·부가세와 엑셀</b>에 바로 반영됩니다.';

    wrap.append(badges, photo, table, actions, note);
    openSheet('영수증 세부내역', wrap);
  }

  function openReceiptEdit(receipt) {
    const settings = state.settings || {};
    const custom = settings.customFields || {};
    const rate = settings.taxRate ?? 10;
    const wrap = document.createElement('div');
    wrap.className = 'detail-edit';

    const categoryOptions = (settings.categories || []).map((category) =>
      `<option value="${esc(category)}"${category === receipt.category ? ' selected' : ''}>${esc(category)}</option>`).join('');
    const members = Array.from(new Set([...(settings.teamMembers || []), receipt.worker].filter(Boolean)));
    const workerOptions = members.map((member) =>
      `<option value="${esc(member)}"${member === receipt.worker ? ' selected' : ''}>${esc(member)}</option>`).join('');

    let customFields = '';
    if (custom.site || custom.payment) {
      customFields += `<div class="field-row">
        ${custom.site ? `<label class="field"><span class="field-label">현장명</span><input class="input" id="e_site" maxlength="60" value="${esc(receipt.site || '')}" placeholder="선택 입력"></label>` : ''}
        ${custom.payment ? `<label class="field"><span class="field-label">결제수단</span><input class="input" id="e_payment" maxlength="40" value="${esc(receipt.payment || '')}" placeholder="법인카드"></label>` : ''}
      </div>`;
    }
    if (custom.vehicle) {
      customFields += `<label class="field"><span class="field-label">차량번호</span><input class="input" id="e_vehicle" maxlength="20" value="${esc(receipt.vehicle || '')}" placeholder="12가 3456"></label>`;
    }

    wrap.innerHTML = `
      <p class="note-box"><b>${esc(receipt.vendor || '이 영수증')}</b> 한 건만 고쳐집니다. 저장하면 장부에 바로 반영됩니다.</p>
      <label class="field"><span class="field-label">상호명</span><input class="input" id="e_vendor" maxlength="80" value="${esc(receipt.vendor || '')}" placeholder="상호명"></label>
      <div class="field-row">
        <label class="field"><span class="field-label">결제일자</span><input class="input" id="e_date" inputmode="numeric" maxlength="10" value="${esc(receipt.date || '')}" placeholder="YYYY-MM-DD"></label>
        <label class="field"><span class="field-label">계정과목</span><div class="select-wrap"><select class="input" id="e_category">${categoryOptions}</select><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></div></label>
      </div>
      <div class="field-row">
        <label class="field"><span class="field-label">공급가액</span><input class="input num" id="e_supply" inputmode="numeric" value="${receipt.supply ? won(receipt.supply) : ''}" placeholder="0"></label>
        <label class="field"><span class="field-label">부가세 <em class="rate">${esc(rate)}%</em></span><input class="input num" id="e_vat" inputmode="numeric" value="${receipt.vat ? won(receipt.vat) : ''}" placeholder="0"></label>
      </div>
      <label class="field"><span class="field-label">총 합계금액</span><input class="input num" id="e_total" inputmode="numeric" value="${receipt.total ? won(receipt.total) : ''}" placeholder="0"></label>
      ${customFields}
      <div class="field-row">
        <label class="field"><span class="field-label">팀원</span><div class="select-wrap"><select class="input" id="e_worker">${workerOptions}</select><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></div></label>
        <label class="field"><span class="field-label">비고</span><input class="input" id="e_memo" maxlength="200" value="${esc(receipt.memo || '')}" placeholder="선택 입력"></label>
      </div>
      <div class="sheet-actions">
        <button type="button" class="btn btn-emerald" id="e_save">저장</button>
        <button type="button" class="btn btn-ghost btn-sm" id="e_cancel">취소</button>
      </div>
    `;

    const supplyInput = $('#e_supply', wrap);
    const vatInput = $('#e_vat', wrap);
    const totalInput = $('#e_total', wrap);
    totalInput.addEventListener('input', () => {
      const total = parseNumber(totalInput.value);
      if (!total) return;
      const supply = Math.round(total / (1 + rate / 100));
      supplyInput.value = won(supply);
      vatInput.value = won(total - supply);
    });
    [supplyInput, vatInput].forEach((input) => input.addEventListener('input', () => {
      const supply = parseNumber(supplyInput.value);
      const vat = parseNumber(vatInput.value);
      if (supply || vat) totalInput.value = won(supply + vat);
    }));
    [supplyInput, vatInput, totalInput].forEach((input) => input.addEventListener('blur', () => {
      const value = parseNumber(input.value);
      input.value = value ? won(value) : '';
    }));
    const dateInput = $('#e_date', wrap);
    dateInput.addEventListener('blur', () => {
      const normalized = normalizeDateInput(dateInput.value);
      if (normalized) dateInput.value = normalized;
    });

    $('#e_cancel', wrap).addEventListener('click', () => openReceiptSheet(receipt));
    const saveButton = $('#e_save', wrap);
    saveButton.addEventListener('click', async () => {
      const total = parseNumber(totalInput.value);
      if (!total) {
        toast('총 합계금액을 입력해야 저장할 수 있습니다', 'error');
        totalInput.focus();
        return;
      }
      const body = {
        vendor: $('#e_vendor', wrap).value.trim(),
        date: normalizeDateInput(dateInput.value) || receipt.date,
        category: $('#e_category', wrap).value,
        supply: parseNumber(supplyInput.value),
        vat: parseNumber(vatInput.value),
        total,
        worker: $('#e_worker', wrap).value,
        memo: $('#e_memo', wrap).value.trim()
      };
      ['e_site', 'e_payment', 'e_vehicle'].forEach((id) => {
        const input = $(`#${id}`, wrap);
        if (!input) return;
        body[id.replace('e_', '')] = input.value.trim();
      });

      saveButton.disabled = true;
      try {
        await api(`/api/receipts/${receipt.id}`, { method: 'PATCH', body });
        closeSheet();
        await refresh();
        toast('세부내역을 수정했습니다');
      } catch (error) {
        toast(error.message, 'error');
        saveButton.disabled = false;
      }
    });

    openSheet('세부내역 수정', wrap);
  }

  async function deleteReceipt(receipt) {
    if (!receipt) return;
    const message = receipt.status === 'confirmed'
      ? `${receipt.vendor || '이 영수증'}을(를) 장부에서 삭제할까요?\n원본 사진도 함께 지워지고, 이 달 합계·엑셀에서 바로 빠집니다.`
      : `${receipt.vendor || '이 영수증'}을(를) 삭제할까요? 원본 사진도 함께 지워지며 되돌릴 수 없습니다.`;
    if (!window.confirm(message)) return;
    try {
      await api(`/api/receipts/${receipt.id}`, { method: 'DELETE' });
      closeSheet();
      await refresh();
      toast('영수증을 삭제했습니다');
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 탭                                                                 */
  /* ------------------------------------------------------------------ */
  function switchTab(name) {
    $$('.view').forEach((view) => { view.hidden = view.id !== `view-${name}`; });
    $$('.tab').forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('is-active', active);
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    $('#views').scrollTop = 0;
  }

  /* ------------------------------------------------------------------ */
  /* 시트                                                               */
  /* ------------------------------------------------------------------ */
  function openSheet(title, content) {
    $('#sheetTitle').textContent = title;
    const body = $('#sheetBody');
    body.replaceChildren(content);
    $('#sheetBackdrop').hidden = false;
  }

  function closeSheet() {
    $('#sheetBackdrop').hidden = true;
    $('#sheetBody').replaceChildren();
    const headAction = $('#sheetHeadAction');
    if (headAction) headAction.remove();
  }

  function openWorkerSheet() {
    const wrap = document.createElement('div');
    wrap.className = 'option-list';
    (state.settings.teamMembers || []).forEach((name) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `option-btn${name === state.worker ? ' is-active' : ''}`;
      button.innerHTML = `<span>${esc(name)}</span><small>${name === state.worker ? '현재 선택' : '선택'}</small>`;
      button.addEventListener('click', () => {
        state.worker = name;
        localStorage.setItem('rt_worker', name);
        $('#workerName').textContent = name;
        closeSheet();
        toast(`${name}(으)로 바꿨습니다`);
      });
      wrap.appendChild(button);
    });

    const add = document.createElement('div');
    add.className = 'add-row';
    add.style.marginTop = '4px';
    add.innerHTML = '<input class="input" id="newWorker" placeholder="이름 직접 입력" maxlength="20"><button type="button" class="btn btn-navy" id="addWorker">추가</button>';
    add.querySelector('#addWorker').addEventListener('click', async () => {
      const value = add.querySelector('#newWorker').value.trim();
      if (!value) return;
      const members = Array.from(new Set([...(state.settings.teamMembers || []), value]));
      try {
        await api('/api/settings', { method: 'PUT', body: { teamMembers: members } });
        state.worker = value;
        localStorage.setItem('rt_worker', value);
        await refresh();
        closeSheet();
        toast(`${value}(으)로 바꿨습니다`);
      } catch (error) {
        toast(error.message, 'error');
      }
    });

    const note = document.createElement('p');
    note.className = 'note-box';
    note.innerHTML = '팀원마다 자기 폰에서 이 화면을 열고 자기 이름을 고르면, <b>누가 올린 영수증인지</b> 그대로 장부에 남습니다.';

    wrap.appendChild(add);
    wrap.appendChild(note);
    openSheet('팀원 선택', wrap);
  }

  function openMonthSheet() {
    const wrap = document.createElement('div');
    const list = document.createElement('div');
    list.className = 'month-grid';
    const months = Array.from(new Set([state.month, ...(state.months || [])].filter(Boolean))).sort().reverse();
    months.forEach((month) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `month-btn${month === state.month ? ' is-active' : ''}`;
      button.textContent = monthTitle(month);
      button.addEventListener('click', async () => {
        state.category = '전체';
        state.workerFilter = '전체';
        closeSheet();
        try {
          await refresh(month);
          toast(`${monthTitle(month)} 장부로 바꿨습니다`);
        } catch (error) {
          toast(error.message, 'error');
        }
      });
      list.appendChild(button);
    });

    const note = document.createElement('p');
    note.className = 'note-box';
    note.innerHTML = '달을 바꾸면 그 달의 <b>누적 지출·부가세·팀원별 취합</b>이 다시 계산되고, 엑셀도 그 달 기준으로 만들어집니다.';

    wrap.appendChild(list);
    wrap.appendChild(note);
    openSheet('마감할 달 선택', wrap);
  }

  function openSettings() {
    const settings = state.settings;
    let categories = [...(settings.categories || [])];
    let members = [...(settings.teamMembers || [])];
    const custom = { ...(settings.customFields || {}) };

    const wrap = document.createElement('div');

    wrap.innerHTML = `
      <section class="set-section">
        <span class="set-title">회사 정보</span>
        <div class="set-grid">
          <label class="field"><span class="field-label">회사명</span><input class="input" id="setCompany" maxlength="60" value="${esc(settings.companyName)}"></label>
          <label class="field"><span class="field-label">팀명</span><input class="input" id="setTeam" maxlength="40" value="${esc(settings.teamName)}"></label>
        </div>
      </section>

      <section class="set-section">
        <span class="set-title">계정과목</span>
        <div class="tag-editor" id="catTags"></div>
        <div class="add-row">
          <input class="input" id="newCategory" placeholder="예: 복리후생비" maxlength="20">
          <button type="button" class="btn btn-ghost" id="addCategory">추가</button>
        </div>
      </section>

      <section class="set-section">
        <span class="set-title">팀원</span>
        <div class="tag-editor" id="memberTags"></div>
        <div class="add-row">
          <input class="input" id="newMember" placeholder="예: 최과장" maxlength="20">
          <button type="button" class="btn btn-ghost" id="addMember">추가</button>
        </div>
      </section>

      <section class="set-section">
        <span class="set-title">커스텀 항목</span>
        <div>
          <div class="toggle"><div>현장명<small>영수증마다 현장을 적어 두면 엑셀에 함께 들어갑니다</small></div><button type="button" class="switch" data-field="site" role="switch" aria-checked="${custom.site ? 'true' : 'false'}"></button></div>
          <div class="toggle"><div>차량번호<small>유류비·주차비를 차량별로 볼 때 씁니다</small></div><button type="button" class="switch" data-field="vehicle" role="switch" aria-checked="${custom.vehicle ? 'true' : 'false'}"></button></div>
          <div class="toggle"><div>결제수단<small>법인카드·현금영수증·세금계산서 구분</small></div><button type="button" class="switch" data-field="payment" role="switch" aria-checked="${custom.payment ? 'true' : 'false'}"></button></div>
        </div>
      </section>

      <section class="set-section">
        <span class="set-title">AI 인식 (Gemini Vision)</span>
        <div>
          <span class="demo-badge ${settings.engine === 'gemini' ? 'is-live' : ''}">${settings.engine === 'gemini' ? `Gemini ${esc(settings.geminiModel)} 연결됨` : '데모 파서로 동작 중'}</span>
        </div>
        <label class="field">
          <span class="field-label">Gemini API 키 ${settings.geminiKeySet ? `(저장됨 · 끝 4자리 ${esc(settings.geminiKeyTail)})` : ''}</span>
          <input class="input" id="setKey" type="password" placeholder="AIza... (없으면 데모 파서로 동작)" autocomplete="off">
        </label>
        <p class="note-box">키를 넣으면 사진에서 <b>상호명·결제일자·공급가액·부가세</b>를 실제로 읽습니다. 무료 등급으로도 월 수백 장은 충분합니다. 키는 서버에만 저장되고 화면에는 다시 표시되지 않습니다.</p>
        ${settings.geminiKeySet ? '<button type="button" class="danger-link" id="clearKey">저장된 Gemini 키 지우기</button>' : ''}
      </section>

      <div class="sheet-actions">
        <button type="button" class="btn btn-emerald" id="saveSettings">설정 저장</button>
        <button type="button" class="danger-link" id="resetDemo">데모 데이터 처음 상태로 되돌리기</button>
      </div>
    `;

    const renderTags = () => {
      const catTags = $('#catTags', wrap);
      catTags.innerHTML = categories.map((category, index) =>
        `<span class="tag-chip">${esc(category)}<button type="button" data-cat="${index}" aria-label="${esc(category)} 삭제">×</button></span>`).join('')
        || '<span class="note-box" style="padding:6px 10px">계정과목을 하나 이상 넣어 주세요</span>';
      const memberTags = $('#memberTags', wrap);
      memberTags.innerHTML = members.map((name, index) =>
        `<span class="tag-chip">${esc(name)}<button type="button" data-member="${index}" aria-label="${esc(name)} 삭제">×</button></span>`).join('');
    };
    renderTags();

    $('#catTags', wrap).addEventListener('click', (event) => {
      const button = event.target.closest('button[data-cat]');
      if (!button) return;
      if (categories.length <= 1) { toast('계정과목은 하나 이상 필요합니다', 'error'); return; }
      categories.splice(Number(button.dataset.cat), 1);
      renderTags();
    });
    $('#memberTags', wrap).addEventListener('click', (event) => {
      const button = event.target.closest('button[data-member]');
      if (!button) return;
      if (members.length <= 1) { toast('팀원은 한 명 이상 필요합니다', 'error'); return; }
      members.splice(Number(button.dataset.member), 1);
      renderTags();
    });

    const addCategory = () => {
      const input = $('#newCategory', wrap);
      const value = input.value.trim();
      if (!value) return;
      if (categories.includes(value)) { toast('이미 있는 계정과목입니다', 'error'); return; }
      categories.push(value);
      input.value = '';
      renderTags();
    };
    $('#addCategory', wrap).addEventListener('click', addCategory);
    $('#newCategory', wrap).addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); addCategory(); } });

    const addMember = () => {
      const input = $('#newMember', wrap);
      const value = input.value.trim();
      if (!value) return;
      if (members.includes(value)) { toast('이미 있는 팀원입니다', 'error'); return; }
      members.push(value);
      input.value = '';
      renderTags();
    };
    $('#addMember', wrap).addEventListener('click', addMember);
    $('#newMember', wrap).addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); addMember(); } });

    $$('.switch', wrap).forEach((button) => {
      button.addEventListener('click', () => {
        const field = button.dataset.field;
        const next = button.getAttribute('aria-checked') !== 'true';
        button.setAttribute('aria-checked', next ? 'true' : 'false');
        custom[field] = next;
      });
    });

    $('#saveSettings', wrap).addEventListener('click', async () => {
      const body = {
        companyName: $('#setCompany', wrap).value.trim(),
        teamName: $('#setTeam', wrap).value.trim(),
        categories,
        teamMembers: members,
        customFields: custom
      };
      const keyValue = $('#setKey', wrap).value.trim();
      if (keyValue) body.geminiKey = keyValue;
      try {
        await api('/api/settings', { method: 'PUT', body });
        await refresh();
        closeSheet();
        toast('설정을 저장했습니다');
      } catch (error) {
        toast(error.message, 'error');
      }
    });

    const clearKey = $('#clearKey', wrap);
    if (clearKey) {
      clearKey.addEventListener('click', async () => {
        if (!window.confirm('저장된 Gemini API 키를 지울까요? 다시 데모 파서로 동작합니다.')) return;
        try {
          await api('/api/settings', { method: 'PUT', body: { geminiKey: '__CLEAR__' } });
          await refresh();
          closeSheet();
          toast('Gemini 키를 지웠습니다');
        } catch (error) {
          toast(error.message, 'error');
        }
      });
    }

    $('#resetDemo', wrap).addEventListener('click', async () => {
      if (!window.confirm('데모 데이터를 처음 상태로 되돌릴까요? 새로 올린 영수증과 바꾼 설정은 사라집니다.')) return;
      try {
        await api('/api/demo/reset', { method: 'POST' });
        await refresh();
        closeSheet();
        toast('데모 데이터를 되돌렸습니다');
      } catch (error) {
        toast(error.message, 'error');
      }
    });

    openSheet('관리자 설정', wrap);

    // 시트 상단에도 저장 버튼을 둬서, 아래로 내리지 않아도 저장할 수 있게 한다.
    const headAction = document.createElement('button');
    headAction.type = 'button';
    headAction.id = 'sheetHeadAction';
    headAction.className = 'sheet-save';
    headAction.textContent = '저장';
    headAction.addEventListener('click', () => $('#saveSettings', wrap).click());
    $('.sheet-head').insertBefore(headAction, $('#sheetClose'));
  }

  /* ------------------------------------------------------------------ */
  /* 원본 크게 보기                                                      */
  /* ------------------------------------------------------------------ */
  function openLightbox(url, caption) {
    if (!url) { toast('원본 사진이 없는 영수증입니다', 'error'); return; }
    $('#lightboxImg').src = url;
    $('#lightboxCaption').textContent = caption || '원본 영수증';
    $('#lightbox').hidden = false;
  }
  function closeLightbox() {
    $('#lightbox').hidden = true;
    $('#lightboxImg').removeAttribute('src');
  }

  /* ------------------------------------------------------------------ */
  /* 이벤트 연결                                                         */
  /* ------------------------------------------------------------------ */
  function bind() {
    $$('.tab').forEach((tab) => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));
    $$('[data-goto]').forEach((button) => button.addEventListener('click', () => switchTab(button.dataset.goto)));

    $('#btnGallery').addEventListener('click', () => $('#fileGallery').click());
    $('#btnCamera').addEventListener('click', () => $('#fileCamera').click());
    $('#dropZone').addEventListener('click', () => $('#fileGallery').click());
    $('#fileGallery').addEventListener('change', (event) => {
      uploadFiles(event.target.files);
      event.target.value = '';
    });
    $('#fileCamera').addEventListener('change', (event) => {
      uploadFiles(event.target.files);
      event.target.value = '';
    });

    const drop = $('#dropZone');
    ['dragenter', 'dragover'].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.remove('is-over');
    }));
    drop.addEventListener('drop', (event) => {
      if (event.dataTransfer?.files?.length) uploadFiles(event.dataTransfer.files);
    });

    $('#reviewStrip').addEventListener('click', (event) => {
      const button = event.target.closest('[data-review]');
      if (!button) return;
      state.reviewId = button.dataset.review;
      renderReview(true);
    });

    $('#openPhoto').addEventListener('click', () => {
      const url = $('#openPhoto').dataset.photo;
      const receipt = state.receipts.find((item) => item.id === state.reviewId);
      openLightbox(url, receipt ? `${receipt.vendor || '영수증'} · ${receipt.date}` : '');
    });

    $('#fSupply').addEventListener('input', () => {
      const supply = parseNumber($('#fSupply').value);
      const vat = parseNumber($('#fVat').value);
      const total = parseNumber($('#fTotal').value);
      if (total && supply) {
        setNumber($('#fVat'), Math.max(0, total - supply));
      }
      checkSum();
    });
    $('#fVat').addEventListener('input', () => {
      const supply = parseNumber($('#fSupply').value);
      const vat = parseNumber($('#fVat').value);
      if (supply) setNumber($('#fTotal'), supply + vat);
      checkSum();
    });
    $('#fTotal').addEventListener('input', () => {
      const total = parseNumber($('#fTotal').value);
      if (total) {
        const rate = (state.settings?.taxRate ?? 10) / 100;
        const supply = Math.round(total / (1 + rate));
        setNumber($('#fSupply'), supply);
        setNumber($('#fVat'), total - supply);
      }
      checkSum();
    });
    ['#fSupply', '#fVat', '#fTotal'].forEach((selector) => {
      $(selector).addEventListener('blur', (event) => {
        setNumber(event.target, parseNumber(event.target.value));
      });
    });

    const picker = $('#fDatePicker');
    $('#dateBtn').addEventListener('click', () => {
      const current = normalizeDateInput($('#fDate').value);
      picker.value = current || state.today || '';
      if (typeof picker.showPicker === 'function') {
        try { picker.showPicker(); return; } catch { /* fall through */ }
      }
      picker.click();
    });
    picker.addEventListener('change', () => {
      if (picker.value) $('#fDate').value = picker.value;
    });
    $('#fDate').addEventListener('blur', () => {
      const normalized = normalizeDateInput($('#fDate').value);
      if (normalized) $('#fDate').value = normalized;
    });

    $('#btnConfirm').addEventListener('click', confirmCurrent);
    $('#btnDeleteDraft').addEventListener('click', deleteCurrent);
    $('#btnSkip').addEventListener('click', nextDraft);

    $('#ledgerChips').addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.category = button.dataset.category;
      renderLedger();
    });

    $('#ledgerList').addEventListener('click', (event) => {
      const button = event.target.closest('[data-receipt]');
      if (!button) return;
      const receipt = (state.receipts || []).find((item) => item.id === button.dataset.receipt);
      if (receipt) openReceiptSheet(receipt);
    });

    $('#workerChips')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-worker]');
      if (!button) return;
      selectWorkerFilter(button.dataset.worker);
    });

    $('#workerList')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-worker]');
      if (!button) return;
      selectWorkerFilter(button.dataset.worker);
    });

    $('#todayList').addEventListener('click', (event) => {
      const button = event.target.closest('[data-today]');
      if (!button) return;
      const receipt = (state.todayReceipts || []).find((item) => item.id === button.dataset.today);
      if (!receipt) return;
      if (receipt.status === 'confirmed') {
        openReceiptSheet(receipt);
        return;
      }
      state.reviewId = receipt.id;
      state.lastFilledId = null;
      switchTab('review');
      renderReview(true);
    });

    $('#draftAlert').addEventListener('click', () => {
      const pending = drafts();
      state.reviewId = pending[0]?.id || null;
      switchTab('review');
      renderReview(true);
    });

    $('#btnExport').addEventListener('click', exportXlsx);
    $('#workerPill').addEventListener('click', openWorkerSheet);
    $('#settingsBtn').addEventListener('click', openSettings);
    $('#monthPill').addEventListener('click', openMonthSheet);

    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetBackdrop').addEventListener('click', (event) => {
      if (event.target === $('#sheetBackdrop')) closeSheet();
    });
    $('#lightboxClose').addEventListener('click', closeLightbox);
    $('#lightboxAck').addEventListener('click', closeLightbox);
    $('#lightbox').addEventListener('click', (event) => {
      if (event.target === $('#lightbox')) closeLightbox();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!$('#lightbox').hidden) closeLightbox();
      else if (!$('#sheetBackdrop').hidden) closeSheet();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 시작                                                               */
  /* ------------------------------------------------------------------ */
  async function start() {
    bind();
    try {
      await refresh();
    } catch (error) {
      toast(error.message || '앱을 불러오지 못했습니다', 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', start);
})();
