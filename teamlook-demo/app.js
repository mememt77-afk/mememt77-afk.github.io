// TEAMLOOK SPORTS — 경기방 데모 앱 (mock_match 데이터를 engine.js 로 중계)
import {
  EVENT,
  normalizeApiEvent,
  EventDeduplicator,
  createScore,
  applyGoalToScore,
  createCommentator,
  goalNotice,
  goalTicker,
  timelineLabel,
  filterChatMessage,
  minuteLabel,
} from './engine.js';
import { MATCH, MATCH_EVENTS, FAN_CHAT, FULL_TIME_SECONDS, statsAt, eventAtSeconds } from './mock_match.js';

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const feedEl = $('feed');
const timelineEl = $('timelineList');
const statsEl = $('statsBody');
const lineupEl = $('lineupBody');
const scoreEl = $('scoreDisplay');
const clockEl = $('clockDisplay');
const tickerEl = $('goalTicker');
const chatCountEl = $('chatCount');
const liveBadge = $('liveBadge');
const playBtn = $('playBtn');
const nextBtn = $('nextBtn');
const resetBtn = $('resetBtn');
const composer = $('composer');
const chatInput = $('chatInput');
const nickBtn = $('nickBtn');
const shieldBtn = $('shieldBtn');
const backBtn = $('backBtn');
const toastEl = $('toast');
const backdrop = $('modalBackdrop');
const modalCard = $('modalCard');

// ---------------------------------------------------------------------------
// 정적 텍스트
// ---------------------------------------------------------------------------
$('leagueName').textContent = MATCH.league;
const INITIAL_TICKER = `${MATCH.venue} · ${MATCH.league}`;
const BASE_CHAT_COUNT = 236;

// ---------------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------------
// 시나리오 이벤트를 API-Sports 규격 → 표준 이벤트로 정규화하고 시계(at 초)를 붙인다.
const schedule = MATCH_EVENTS.map((raw) => {
  const ev = normalizeApiEvent(raw, MATCH);
  return { ...ev, at: eventAtSeconds(ev) };
}).sort((a, b) => a.at - b.at);

const commentator = createCommentator(); // 기본: 무료 규칙 기반. 실전에서 { aiFormatter } 만 끼우면 LLM.
const dedupe = new EventDeduplicator();

const state = {
  clock: 0,
  playing: true,
  speed: 1,
  nextIdx: 0,
  nextChatIdx: 0,
  score: createScore(),
  events: [],
  feed: [],
  chatCount: BASE_CHAT_COUNT,
  stats: statsAt(0),
  nickname: '나',
  blocked: new Set(),
  tab: 'chat',
  finished: false,
  duplicateDropped: 0,
};

let lastScoreKey = '';
let lastStatsKey = '';
let toastTimer = null;
let modalReturnFocus = null;

// ---------------------------------------------------------------------------
// 유틸
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function clockText(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${pad2(mm)}:${pad2(ss)}`;
}

function showToast(text) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

function commentaryCtx() {
  return {
    home: MATCH.home.name,
    away: MATCH.away.name,
    homeShort: MATCH.home.short,
    awayShort: MATCH.away.short,
    league: MATCH.league,
    scoreText: `${MATCH.home.short} ${state.score.home} : ${state.score.away} ${MATCH.away.short}`,
  };
}

function sideShort(side) {
  if (side === 'home') return MATCH.home.short;
  if (side === 'away') return MATCH.away.short;
  return '';
}

// ---------------------------------------------------------------------------
// 응원톡 렌더링
// ---------------------------------------------------------------------------
function feedItemHtml(item) {
  if (item.kind === 'ai') {
    return `<article class="msg ai" data-kind="ai" data-event-id="${esc(item.eventId || '')}">
      <div class="ai-head"><span class="ai-badge">AI 중계</span>${item.min ? `<span class="ai-time">${esc(item.min)}</span>` : ''}</div>
      <p class="ai-text">${esc(item.text)}</p>
    </article>`;
  }
  if (item.kind === 'system') {
    return `<div class="system-pill" data-kind="system" data-event-id="${esc(item.eventId || '')}"><span aria-hidden="true">⚽</span>&nbsp;${esc(item.text)}</div>`;
  }
  // fan / me
  const initial = item.user.trim().charAt(0) || '?';
  const likeBtn = item.kind === 'fan' ? '<button type="button" class="like-btn" aria-label="좋아요" aria-pressed="false">♡</button>' : '';
  return `<div class="msg ${item.kind === 'me' ? 'me' : 'fan'}" data-kind="${item.kind}" data-user="${esc(item.user)}">
    <div class="avatar ${item.side === 'away' ? 'away' : ''}" aria-hidden="true">${esc(initial)}</div>
    <div class="msg-body">
      <div class="nick">${esc(item.user)}</div>
      <div class="bubble-row"><div class="bubble">${esc(item.text)}</div>${likeBtn}</div>
    </div>
  </div>`;
}

function appendFeedItem(item, opts = {}) {
  if (item.kind === 'fan' && state.blocked.has(item.user)) return;
  const nearBottom = feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 180;
  const tpl = document.createElement('template');
  tpl.innerHTML = feedItemHtml(item).trim();
  const node = tpl.content.firstElementChild;
  feedEl.appendChild(node);
  state.feed.push(item);
  if (opts.forceScroll || nearBottom || item.kind === 'me' || item.kind === 'system') {
    feedEl.scrollTop = feedEl.scrollHeight;
  }
}

function pushFanChat(chat) {
  state.chatCount += 1;
  chatCountEl.textContent = String(state.chatCount);
  appendFeedItem({
    kind: 'fan',
    user: chat.user,
    side: chat.side,
    text: chat.text,
    minute: chat.minute,
    liked: false,
  });
}

function addMyMessage(text) {
  state.chatCount += 1;
  chatCountEl.textContent = String(state.chatCount);
  appendFeedItem(
    {
      kind: 'me',
      user: state.nickname,
      side: null,
      text,
      minute: state.clock / 60,
    },
    { forceScroll: true }
  );
}

// 좋아요 토글 (위임)
feedEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.like-btn');
  if (!btn) return;
  const liked = btn.classList.toggle('liked');
  btn.textContent = liked ? '♥' : '♡';
  btn.setAttribute('aria-pressed', liked ? 'true' : 'false');
});

// ---------------------------------------------------------------------------
// 이벤트 처리 (중복 제거 → 스코어 → [AI 중계] → 시스템 필/티커)
// ---------------------------------------------------------------------------
function fireEvent(ev) {
  if (!dedupe.isNew(ev)) {
    state.duplicateDropped += 1;
    return;
  }
  state.events.push(ev);
  const isGoal = applyGoalToScore(ev, state.score);

  const ctx = commentaryCtx();
  if (ev.type === EVENT.FULL) {
    if (state.score.home > state.score.away) ctx.winnerName = MATCH.home.name;
    else if (state.score.away > state.score.home) ctx.winnerName = MATCH.away.name;
    else ctx.isDraw = true;
  }

  const min = minuteLabel(ev);
  const ai = commentator.format(ev, ctx); // 규칙 기반이면 { text, source:'rules' } 즉시 반환
  const aiText = ai && typeof ai.then === 'function' ? '' : ai.text;
  if (ai && typeof ai.then === 'function') {
    // 실전 LLM(aiFormatter)을 끼웠을 때의 비동기 경로
    ai.then((res) => appendFeedItem({ kind: 'ai', text: res.text, min: min || null, eventId: ev.id }));
  } else {
    appendFeedItem({ kind: 'ai', text: aiText, min: min || null, eventId: ev.id });
  }

  if (isGoal && ev.type === EVENT.GOAL && ev.detail !== 'missed_penalty') {
    const pill = goalNotice(ev, state.score, { homeShort: MATCH.home.short, awayShort: MATCH.away.short });
    appendFeedItem({ kind: 'system', text: pill, eventId: `${ev.id}:notice` }, { forceScroll: true });
    tickerEl.textContent = `⚽ ${goalTicker(ev)}`;
    tickerEl.classList.add('latest-goal');
  }

  renderTimeline();
  updateScore(true);
}

function processDue() {
  const curMin = state.clock / 60;
  while (state.nextChatIdx < FAN_CHAT.length && FAN_CHAT[state.nextChatIdx].minute <= curMin) {
    pushFanChat(FAN_CHAT[state.nextChatIdx]);
    state.nextChatIdx += 1;
  }
  while (state.nextIdx < schedule.length && schedule[state.nextIdx].at <= state.clock) {
    fireEvent(schedule[state.nextIdx]);
    state.nextIdx += 1;
  }
}

function finishGame() {
  if (state.finished) return;
  state.finished = true;
  state.playing = false;
  clockEl.classList.add('ended');
  liveBadge.classList.add('ended');
  liveBadge.innerHTML = '<span class="live-dot" aria-hidden="true"></span>종료';
  updateControls();
}

// ---------------------------------------------------------------------------
// 스코어보드 · 시계
// ---------------------------------------------------------------------------
function updateScore(bump = false) {
  const key = `${state.score.home}:${state.score.away}`;
  if (key !== lastScoreKey) {
    lastScoreKey = key;
    scoreEl.textContent = `${state.score.home} : ${state.score.away}`;
    if (bump) {
      scoreEl.classList.remove('bump');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('bump');
    }
  }
}

function updateClock() {
  clockEl.textContent = clockText(state.clock);
}

// ---------------------------------------------------------------------------
// 타임라인
// ---------------------------------------------------------------------------
function renderTimeline() {
  if (state.events.length === 0) {
    timelineEl.innerHTML = '<li class="tl-empty">아직 기록된 이벤트가 없어요. 경기가 시작되면 여기에 표시됩니다.</li>';
    return;
  }
  const items = state.events
    .slice()
    .reverse()
    .map((ev) => {
      const t = timelineLabel(ev);
      const side = sideShort(ev.side);
      return `<li class="tl-item ${esc(t.kind)}" data-event-id="${esc(ev.id)}">
        <span class="tl-min">${esc(t.minute)}</span>
        <span class="tl-icon" aria-hidden="true">${esc(t.icon)}</span>
        <div class="tl-body">
          <div class="tl-text">${esc(t.text)}</div>
          ${side ? `<div class="tl-side">${esc(side)}</div>` : ''}
        </div>
      </li>`;
    })
    .join('');
  timelineEl.innerHTML = items;
}

// ---------------------------------------------------------------------------
// 통계
// ---------------------------------------------------------------------------
function statRow(name, home, away, opts = {}) {
  const h = Math.max(0, Math.round(home));
  const a = Math.max(0, Math.round(away));
  let hw;
  let aw;
  if (opts.direct) {
    hw = Math.min(100, h);
    aw = Math.min(100, a);
  } else {
    const max = Math.max(h, a, 1);
    hw = Math.round((h / max) * 100);
    aw = Math.round((a / max) * 100);
  }
  const unit = opts.unit || '';
  return `<div class="stat-row">
    <div class="stat-head">
      <span class="stat-val home">${h}${unit}</span>
      <span class="stat-name">${esc(name)}</span>
      <span class="stat-val away">${a}${unit}</span>
    </div>
    <div class="bars">
      <div class="bar-half home"><div class="bar-fill" style="width:${hw}%"></div></div>
      <div class="bar-half away"><div class="bar-fill" style="width:${aw}%"></div></div>
    </div>
  </div>`;
}

function cardCounts() {
  let homeY = 0;
  let awayY = 0;
  let homeR = 0;
  let awayR = 0;
  for (const ev of state.events) {
    if (ev.type !== EVENT.CARD) continue;
    if (ev.detail === 'yellow') {
      if (ev.side === 'home') homeY += 1;
      else awayY += 1;
    } else if (ev.detail === 'second_yellow') {
      if (ev.side === 'home') { homeY += 1; homeR += 1; } else { awayY += 1; awayR += 1; }
    } else if (ev.detail === 'red') {
      if (ev.side === 'home') homeR += 1;
      else awayR += 1;
    }
  }
  return { homeY, awayY, homeR, awayR };
}

function renderStats(force = false) {
  const s = state.stats;
  const key = `${state.events.length}:${Math.floor(state.clock / 15)}`;
  if (!force && key === lastStatsKey) return;
  lastStatsKey = key;
  const cards = cardCounts();
  const minuteNow = Math.min(93, Math.floor(state.clock / 60));
  statsEl.innerHTML = `
    <div class="stats-meta">
      <span><b>${esc(MATCH.venue)}</b></span>
      <span>진행 <b>${minuteNow}분</b></span>
    </div>
    ${statRow('점유율', s.possession.home, s.possession.away, { unit: '%', direct: true })}
    ${statRow('슈팅', s.shots.home, s.shots.away)}
    ${statRow('유효슈팅', s.shotsOnGoal.home, s.shotsOnGoal.away)}
    ${statRow('코너킥', s.corners.home, s.corners.away)}
    ${statRow('파울', s.fouls.home, s.fouls.away)}
    ${statRow('경고', cards.homeY, cards.awayY)}
    ${statRow('퇴장', cards.homeR, cards.awayR)}
    <div class="stats-cards">
      <div class="stat-card">${esc(MATCH.home.short)} 점유율<b>${s.possession.home}%</b></div>
      <div class="stat-card">${esc(MATCH.away.short)} 점유율<b>${s.possession.away}%</b></div>
      <div class="stat-card">${esc(MATCH.home.short)} 유효슈팅<b>${s.shotsOnGoal.home}개</b></div>
      <div class="stat-card">${esc(MATCH.away.short)} 유효슈팅<b>${s.shotsOnGoal.away}개</b></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 라인업
// ---------------------------------------------------------------------------
function lineupTeamHtml(team) {
  const rows = team.lineup
    .map(
      (p) => `<div class="lineup-player">
        <span class="lineup-no">${p.no}</span>
        <span class="lineup-name">${esc(p.name)}</span>
        <span class="lineup-pos">${esc(p.pos)}</span>
      </div>`
    )
    .join('');
  return `<section class="lineup-team">
    <div class="lineup-head">
      <span class="lineup-dot" style="background:${esc(team.color)}"></span>
      ${esc(team.name)}
      <span class="lineup-formation">${esc(team.formation)}</span>
    </div>
    <div class="lineup-grid">${rows}</div>
  </section>`;
}

function renderLineup() {
  lineupEl.innerHTML = `${lineupTeamHtml(MATCH.home)}${lineupTeamHtml(MATCH.away)}
    <p class="lineup-note">* 데모 시나리오 기준 예시 라인업입니다.</p>`;
}

// ---------------------------------------------------------------------------
// 탭 전환
// ---------------------------------------------------------------------------
const tabButtons = Array.from(document.querySelectorAll('.tab'));
const panels = Array.from(document.querySelectorAll('.panel'));

function switchTab(tab) {
  state.tab = tab;
  document.body.dataset.tab = tab;
  tabButtons.forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  panels.forEach((p) => p.classList.toggle('active', p.id === `panel-${tab}`));
  if (tab === 'stats') renderStats(true);
  if (tab === 'lineup') renderLineup();
  if (tab === 'timeline') renderTimeline();
  if (tab === 'chat') feedEl.scrollTop = feedEl.scrollHeight;
}
tabButtons.forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

// ---------------------------------------------------------------------------
// 하단 제어 칩
// ---------------------------------------------------------------------------
function updateControls() {
  if (state.finished) {
    playBtn.textContent = '↻ 다시 보기';
  } else if (state.playing) {
    playBtn.textContent = '⏸ 일시정지';
  } else {
    playBtn.textContent = '▶ 재생';
  }
  document.querySelectorAll('.speed').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.speed) === state.speed);
  });
  nextBtn.disabled = state.nextIdx >= schedule.length;
}

playBtn.addEventListener('click', () => {
  if (state.finished) {
    resetMatch();
    return;
  }
  state.playing = !state.playing;
  updateControls();
});

document.querySelectorAll('.speed').forEach((b) => {
  b.addEventListener('click', () => {
    state.speed = Number(b.dataset.speed) || 1;
    updateControls();
  });
});

function nextEvent() {
  if (state.nextIdx >= schedule.length) {
    showToast('마지막 이벤트까지 봤어요');
    return;
  }
  const ev = schedule[state.nextIdx];
  state.clock = Math.max(state.clock, ev.at);
  const curMin = state.clock / 60;
  while (state.nextChatIdx < FAN_CHAT.length && FAN_CHAT[state.nextChatIdx].minute <= curMin) {
    pushFanChat(FAN_CHAT[state.nextChatIdx]);
    state.nextChatIdx += 1;
  }
  while (state.nextIdx < schedule.length && schedule[state.nextIdx].at <= state.clock) {
    fireEvent(schedule[state.nextIdx]);
    state.nextIdx += 1;
  }
  state.stats = statsAt(Math.min(90, state.clock / 60));
  updateClock();
  updateScore();
  updateControls();
  if (state.tab === 'stats') renderStats(true);
  if (state.clock >= FULL_TIME_SECONDS && state.nextIdx >= schedule.length) finishGame();
}
nextBtn.addEventListener('click', nextEvent);

resetBtn.addEventListener('click', resetMatch);
function resetMatch() {
  dedupe.reset();
  state.clock = 0;
  state.playing = true;
  state.nextIdx = 0;
  state.nextChatIdx = 0;
  state.score = createScore();
  state.events = [];
  state.feed = [];
  state.chatCount = BASE_CHAT_COUNT;
  state.stats = statsAt(0);
  state.blocked.clear();
  state.nickname = '나';
  nickBtn.textContent = '나';
  state.finished = false;
  state.duplicateDropped = 0;
  lastScoreKey = '';
  lastStatsKey = '';
  feedEl.innerHTML = '';
  chatCountEl.textContent = String(BASE_CHAT_COUNT);
  tickerEl.textContent = INITIAL_TICKER;
  tickerEl.classList.remove('latest-goal');
  clockEl.classList.remove('ended');
  liveBadge.classList.remove('ended');
  liveBadge.innerHTML = '<span class="live-dot" aria-hidden="true"></span>LIVE';
  updateScore();
  updateClock();
  renderTimeline();
  renderStats(true);
  updateControls();
  feedEl.scrollTop = 0;
}

backBtn.addEventListener('click', () => showToast('TEAMLOOK SPORTS 데모 · 12월 30일 본 앱에 연결됩니다'));

// ---------------------------------------------------------------------------
// 응원톡 입력 · 금칙어/링크 필터
// ---------------------------------------------------------------------------
composer.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = filterChatMessage(chatInput.value);
  if (!res.ok) {
    if (res.reason === 'empty') showToast('메시지를 입력해 주세요.');
    else if (res.reason === 'url') showToast('링크가 포함된 메시지는 보낼 수 없어요.');
    else showToast('보낼 수 없는 메시지예요.');
    return;
  }
  chatInput.value = '';
  addMyMessage(res.clean);
  if (res.masked) showToast('금칙어는 *로 가려서 보냈어요.');
  chatInput.focus();
});

// ---------------------------------------------------------------------------
// 모달: 신고·차단 / 닉네임 변경
// ---------------------------------------------------------------------------
function openModal(html) {
  modalReturnFocus = document.activeElement;
  modalCard.innerHTML = html;
  backdrop.hidden = false;
}
function closeModal() {
  backdrop.hidden = true;
  modalCard.innerHTML = '';
  if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') modalReturnFocus.focus();
  modalReturnFocus = null;
}

function hideUserMessages(user) {
  feedEl.querySelectorAll('.msg.fan').forEach((n) => {
    if (n.dataset.user === user) n.remove();
  });
  state.feed = state.feed.filter((it) => !(it.kind === 'fan' && it.user === user));
}

function openSafetyModal() {
  const users = Array.from(new Set(state.feed.filter((f) => f.kind === 'fan' && !state.blocked.has(f.user)).map((f) => f.user)));
  const list = users.length
    ? `<ul class="modal-list">${users
        .map(
          (u) => `<li><span class="m-name">${esc(u)}</span>
            <button type="button" class="mini-btn navy" data-action="report" data-user="${esc(u)}">신고</button>
            <button type="button" class="mini-btn danger" data-action="block" data-user="${esc(u)}">차단</button></li>`
        )
        .join('')}</ul>`
    : '<div class="modal-empty">아직 신고하거나 차단할 사용자가 없어요.</div>';
  openModal(`
    <h3 class="modal-title" id="modalTitle">신고 · 차단 안내</h3>
    <p class="modal-desc">응원톡은 모두가 함께 보는 공간이에요. 욕설·비방과 광고·외부 링크는 자동 필터로 가려지거나 전송이 막혀요. 불쾌한 메시지를 보낸 사용자는 신고하거나 차단할 수 있어요.</p>
    ${list}
    <div class="modal-actions"><button type="button" class="modal-btn primary" data-action="close">확인</button></div>
  `);
}

function openNickModal() {
  openModal(`
    <h3 class="modal-title" id="modalTitle">닉네임 변경</h3>
    <p class="modal-desc">응원톡에 표시될 이름이에요. 최대 12자까지 쓸 수 있어요.</p>
    <input class="modal-input" id="nickInput" type="text" maxlength="12" value="${esc(state.nickname)}" aria-label="닉네임 입력" autocomplete="off">
    <div class="modal-actions">
      <button type="button" class="modal-btn" data-action="close">취소</button>
      <button type="button" class="modal-btn primary" data-action="nick-save">저장</button>
    </div>
  `);
  const inp = modalCard.querySelector('#nickInput');
  if (inp) {
    inp.focus();
    inp.select();
  }
}

function saveNickname() {
  const inp = modalCard.querySelector('#nickInput');
  const next = (inp ? inp.value : '').replace(/\s+/g, ' ').trim().slice(0, 12) || '나';
  state.nickname = next;
  nickBtn.textContent = next;
  closeModal();
  showToast(`닉네임을 '${next}'(으)로 바꿨어요`);
}

shieldBtn.addEventListener('click', openSafetyModal);
nickBtn.addEventListener('click', openNickModal);

backdrop.addEventListener('click', (e) => {
  if (e.target === backdrop) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !backdrop.hidden) closeModal();
  if (e.key === 'Enter' && !backdrop.hidden && e.target && e.target.id === 'nickInput') {
    e.preventDefault();
    saveNickname();
  }
});

modalCard.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const user = btn.dataset.user || '';
  if (action === 'close') {
    closeModal();
  } else if (action === 'report') {
    closeModal();
    showToast(`${user} 님을 신고했어요. 운영팀이 확인합니다.`);
  } else if (action === 'block') {
    state.blocked.add(user);
    hideUserMessages(user);
    closeModal();
    showToast(`${user} 님을 차단했어요.`);
  } else if (action === 'nick-save') {
    saveNickname();
  }
});

// ---------------------------------------------------------------------------
// 메인 루프 (1× = 경기 1분 / 실제 1초 → 90분 경기가 93초)
// ---------------------------------------------------------------------------
let lastTs = 0;
function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.25, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;

  if (state.playing && !state.finished) {
    state.clock = Math.min(FULL_TIME_SECONDS, state.clock + dt * 60 * state.speed);
    processDue();
    if (state.clock >= FULL_TIME_SECONDS && state.nextIdx >= schedule.length) finishGame();
  }
  state.stats = statsAt(Math.min(90, state.clock / 60));
  updateClock();
  updateScore();
  if (state.tab === 'stats') renderStats();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------------
function init() {
  tickerEl.textContent = INITIAL_TICKER;
  chatCountEl.textContent = String(BASE_CHAT_COUNT);
  updateScore();
  updateClock();
  renderTimeline();
  renderStats(true);
  renderLineup();
  updateControls();
  requestAnimationFrame(loop);
}
init();

// QA · 디버그용 훅 (화면에는 영향 없음)
window.__teamlook = {
  getState: () => state,
  getSchedule: () => schedule,
  getDedupe: () => dedupe,
  nextEvent,
  reset: resetMatch,
  filterChatMessage,
  commentator,
  MATCH,
};
