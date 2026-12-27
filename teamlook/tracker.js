// TEAMLOOK SPORTS — 이벤트 반응형 경기판 (tracker.js)
// 원칙: 없는 실시간 공 좌표를 지어내지 않는다. 실제 중계 이벤트(골·슈팅·코너·카드·VAR,
// 3점슛·2점·자유투, 서브·퀵오픈·스파이크·블로킹, 안타·홈런·볼넷·삼진)가 발생할 때만
// 그 위치·궤적 애니메이션이 반응한다. 대기 상태에서는 현재 스코어/세트/베이스/카운트만 유지.

export const TRACKER_SPORT_LABEL = { football: '축구', basketball: '농구', volleyball: '배구', baseball: '야구' };
// v3.0.1 — 접힌 경기판 1줄 바 앞 아이콘
const TRACKER_SPORT_EMOJI = { football: '⚽', basketball: '🏀', volleyball: '🏐', baseball: '⚾' };

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function hashStr(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rnd(seed, i) {
  return ((hashStr(`${seed}:${i}`) % 10000) / 10000);
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
const FONT = "Pretendard, 'Noto Sans KR', sans-serif";

function setText(el, txt) {
  if (el && el.textContent !== txt) el.textContent = txt;
}

// ---------------------------------------------------------------------------
// 1. 종목별 정적 SVG (필드 · 코트 · 다이아몬드)
//    viewBox 0 0 360 154 — 상단 0~16 은 HUD, 경기면은 y 18~148 (v2.1 확대)
// ---------------------------------------------------------------------------
function defsFootball(id) {
  let stripes = '';
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 1) stripes += `<rect x="${8 + i * 43}" y="18" width="43" height="130" fill="#FFFFFF" fill-opacity="0.04"/>`;
  }
  return `<defs>
    <linearGradient id="trG-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F7A4D"/><stop offset="1" stop-color="#1E5534"/></linearGradient>
    <clipPath id="trC-${id}"><rect x="8" y="18" width="344" height="130" rx="7"/></clipPath>
  </defs>
  <rect x="8" y="18" width="344" height="130" rx="7" fill="url(#trG-${id})"/>
  <g clip-path="url(#trC-${id})">${stripes}</g>
  <g fill="none" stroke="#FFFFFF" stroke-opacity="0.46" stroke-width="1.3">
    <rect x="8" y="18" width="344" height="130" rx="7"/>
    <line x1="180" y1="18" x2="180" y2="148"/>
    <circle cx="180" cy="83" r="21"/>
    <rect x="8" y="46" width="44" height="74"/>
    <rect x="8" y="64" width="17" height="38"/>
    <rect x="308" y="46" width="44" height="74"/>
    <rect x="335" y="64" width="17" height="38"/>
    <path d="M 52 76 A 11.5 11.5 0 0 1 52 90"/>
    <path d="M 308 76 A 11.5 11.5 0 0 0 308 90"/>
  </g>
  <g fill="#FFFFFF" fill-opacity="0.8">
    <circle cx="180" cy="83" r="1.8"/><circle cx="34" cy="83" r="1.8"/><circle cx="326" cy="83" r="1.8"/>
  </g>
  <g fill="none" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="1.8">
    <rect x="2" y="68" width="6" height="30" rx="1"/><rect x="352" y="68" width="6" height="30" rx="1"/>
  </g>
  <circle class="tr-idle" cx="180" cy="83" r="3.4" fill="#FFFFFF"/>
  <rect x="8" y="0" width="344" height="16" rx="7" fill="#0F2346"/>
  <text class="tr-hud" data-role="hud" x="180" y="11.3" text-anchor="middle" font-family="${FONT}"></text>
  <g data-role="fx"></g>`;
}

function defsBasketball(id) {
  return `<defs>
    <linearGradient id="trG-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D2AA7E"/><stop offset="1" stop-color="#BE9364"/></linearGradient>
    <pattern id="trP-${id}" width="27" height="12" patternUnits="userSpaceOnUse">
      <path d="M0 11.6 H27" stroke="#6E4B28" stroke-opacity="0.17" stroke-width="0.7"/>
      <path d="M13.5 0 V11.6" stroke="#6E4B28" stroke-opacity="0.10" stroke-width="0.6"/>
    </pattern>
    <clipPath id="trC-${id}"><rect x="8" y="18" width="344" height="130" rx="6"/></clipPath>
  </defs>
  <rect x="8" y="18" width="344" height="130" rx="6" fill="url(#trG-${id})"/>
  <rect x="8" y="18" width="344" height="130" rx="6" fill="url(#trP-${id})"/>
  <g fill="none" stroke="#FFF8EE" stroke-opacity="0.82" stroke-width="1.3">
    <rect x="8" y="18" width="344" height="130"/>
    <line x1="180" y1="18" x2="180" y2="148"/>
    <circle cx="180" cy="83" r="18"/>
    <rect x="8" y="52" width="44" height="62"/>
    <rect x="308" y="52" width="44" height="62"/>
    <circle cx="52" cy="83" r="13"/>
    <circle cx="308" cy="83" r="13"/>
    <path d="M 8 30 C 102 42, 102 124, 8 136"/>
    <path d="M 352 30 C 250 42, 250 124, 352 136"/>
  </g>
  <g stroke="#FFF8EE" stroke-opacity="0.95" stroke-width="1.8" stroke-linecap="round">
    <line x1="20" y1="64" x2="20" y2="102"/><line x1="340" y1="64" x2="340" y2="102"/>
  </g>
  <g fill="none" stroke="#E2552B" stroke-width="2.4">
    <circle cx="27" cy="83" r="6.2"/><circle cx="333" cy="83" r="6.2"/>
  </g>
  <circle class="tr-idle" cx="180" cy="83" r="3.4" fill="#FFF8EE"/>
  <rect x="8" y="0" width="344" height="16" rx="7" fill="#0E2244"/>
  <text class="tr-hud" data-role="hud" x="180" y="11.3" text-anchor="middle" font-family="${FONT}"></text>
  <g data-role="fx"></g>`;
}

function defsVolleyball(id) {
  return `<defs>
    <linearGradient id="trG-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E62AE"/><stop offset="1" stop-color="#1F4A8B"/></linearGradient>
    <linearGradient id="trA-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DD6A52"/><stop offset="1" stop-color="#C2513D"/></linearGradient>
  </defs>
  <rect x="8" y="18" width="172" height="130" fill="url(#trG-${id})"/>
  <rect x="180" y="18" width="172" height="130" fill="url(#trA-${id})"/>
  <g fill="#FFFFFF" fill-opacity="0.05">
    <rect x="8" y="18" width="172" height="26"/><rect x="180" y="122" width="172" height="26"/>
  </g>
  <g fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="1.3">
    <rect x="8" y="18" width="344" height="130"/>
  </g>
  <g stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="1.1" stroke-dasharray="2.4 3.6">
    <line x1="112" y1="18" x2="112" y2="148"/><line x1="248" y1="18" x2="248" y2="148"/>
  </g>
  <g stroke="#FFFFFF" stroke-opacity="0.92">
    <line x1="180" y1="7" x2="180" y2="151" stroke-width="2.6"/>
    <line x1="180" y1="8" x2="180" y2="150" stroke-width="0.8" stroke-dasharray="1.4 2.6" stroke-opacity="0.6"/>
  </g>
  <g fill="#FFFFFF"><circle cx="180" cy="7.5" r="2.4" fill-opacity="0.85"/><circle cx="180" cy="150.5" r="2.4" fill-opacity="0.85"/></g>
  <circle class="tr-idle" cx="180" cy="83" r="3.4" fill="#FFFFFF"/>
  <rect x="8" y="0" width="344" height="16" rx="7" fill="#0F2346"/>
  <circle cx="16" cy="8" r="3.2" fill="#4F8BE0"/>
  <circle cx="344" cy="8" r="3.2" fill="#E06A53"/>
  <text class="tr-hud" data-role="hud-home" x="23" y="11.3" text-anchor="start" font-family="${FONT}"></text>
  <text class="tr-hud tr-hud-set" data-role="hud-set" x="180" y="11.3" text-anchor="middle" font-family="${FONT}"></text>
  <text class="tr-hud" data-role="hud-away" x="338" y="11.3" text-anchor="end" font-family="${FONT}"></text>
  <g data-role="fx"></g>`;
}

// v2.1 — 다이아몬드 확대(세로 52~140 · 가로 74~286), 1루 [286,96] · 2루 [180,52] · 3루 [74,96] · 홈 [180,140]
const BB_BASE = {
  1: [286, 96],
  2: [180, 52],
  3: [74, 96],
  H: [180, 140],
};

function defsBaseball(id) {
  // v2.6.0 — 베이스·주자·B/S/O 도트를 키우고 베이스 번호(1·2·3)를 넣어 루상황을 선명하게
  const base = (n, x, y) =>
    `<g class="tr-base" data-role="base" data-base="${n}" transform="translate(${x} ${y}) rotate(45)"><rect x="-8.4" y="-8.4" width="16.8" height="16.8" rx="2"/><text class="tr-base-num" x="0" y="1.6" text-anchor="middle" dominant-baseline="central" transform="rotate(-45)" font-family="${FONT}">${n}</text></g>`;
  const bso = (key, label, count, x, color) => {
    let dots = '';
    for (let i = 0; i < count; i++) dots += `<circle class="tr-bso-dot" data-bso="${key}${i}" cx="${x + 14 + i * 11.4}" cy="8.2" r="4" stroke="${color}" stroke-width="1.5" fill="none"/>`;
    return `<text class="tr-bso-label" x="${x}" y="11.6" font-family="${FONT}">${label}</text>${dots}`;
  };
  return `<defs>
    <radialGradient id="trG-${id}" cx="50%" cy="92%" r="95%"><stop offset="0" stop-color="#2E7449"/><stop offset="1" stop-color="#1B4E31"/></radialGradient>
    <clipPath id="trC-${id}"><rect x="8" y="18" width="344" height="130" rx="7"/></clipPath>
  </defs>
  <rect x="8" y="18" width="344" height="130" rx="7" fill="url(#trG-${id})"/>
  <g clip-path="url(#trC-${id})">
    <g fill="#FFFFFF" fill-opacity="0.03">
      <path d="M 8 18 H 78 L 34 148 H 8 Z"/><path d="M 132 18 H 200 L 156 148 H 88 Z"/><path d="M 260 18 H 328 L 284 148 H 216 Z"/>
    </g>
    <path d="M 8 148 L 8 74 Q 180 -19 352 74 L 352 148" fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="1.2"/>
    <line x1="180" y1="140" x2="8" y2="32" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="1"/>
    <line x1="180" y1="140" x2="352" y2="32" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="1"/>
    <path d="M 180 140 L 286 96 L 180 52 L 74 96 Z" fill="#C99C6D" stroke="#C99C6D" stroke-width="15" stroke-linejoin="round"/>
    <path d="M 180 119 L 244 96 L 180 73 L 116 96 Z" fill="#2A6B44" stroke="#2A6B44" stroke-width="5" stroke-linejoin="round"/>
    <path d="M 180 140 L 286 96 L 180 52 L 74 96 Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="1" stroke-dasharray="2.4 3.2"/>
  </g>
  <path d="M 172 138 L 177 133 H 183 L 188 138 L 180 143 Z" fill="#FFF8EE" stroke="#8A5A2B" stroke-width="0.7"/>
  ${base(1, ...BB_BASE[1])}${base(2, ...BB_BASE[2])}${base(3, ...BB_BASE[3])}
  <g data-role="runners" fill="#FFC83D" stroke="#17251B" stroke-width="1.3">
    <circle class="tr-runner" data-role="runner" data-base="1" cx="${BB_BASE[1][0]}" cy="${BB_BASE[1][1]}" r="6.2" opacity="0"/>
    <circle class="tr-runner" data-role="runner" data-base="2" cx="${BB_BASE[2][0]}" cy="${BB_BASE[2][1]}" r="6.2" opacity="0"/>
    <circle class="tr-runner" data-role="runner" data-base="3" cx="${BB_BASE[3][0]}" cy="${BB_BASE[3][1]}" r="6.2" opacity="0"/>
  </g>
  <rect x="8" y="0" width="344" height="16" rx="7" fill="#0F2346"/>
  <text class="tr-hud" data-role="hud" x="180" y="11.3" text-anchor="middle" font-family="${FONT}"></text>
  <text class="tr-hud" data-role="inning" x="344" y="11.3" text-anchor="end" font-family="${FONT}"></text>
  <g data-role="bso">
    ${bso('b', 'B', 3, 12, '#7BD69A')}
    ${bso('s', 'S', 2, 62, '#FFD35C')}
    ${bso('o', 'O', 2, 104, '#FF8674')}
  </g>
  <circle class="tr-idle" cx="180" cy="96" r="3.4" fill="#FFFFFF"/>
  <g data-role="fx"></g>`;
}

// ---------------------------------------------------------------------------
// 2. 이벤트 문구 (직전 이벤트 · 배너)
// ---------------------------------------------------------------------------
function minLabel(ev) {
  if (ev.minute == null) return '';
  return `${ev.minute}${ev.extra ? '+' + ev.extra : ''}'`;
}

export function describeEvent(sport, ev, match) {
  const p = ev.player || '선수';
  const min = minLabel(ev);
  if (sport === 'football') {
    switch (ev.type) {
      case 'Goal': {
        if (ev.detail === 'own') return { text: `${min} 자책골 · ${p}`.trim(), banner: '자책골', tone: 'goal' };
        if (ev.detail === 'missed_penalty') return { text: `${min} 페널티킥 실축 · ${p}`.trim(), banner: '페널티킥 실축', tone: 'info' };
        if (ev.detail === 'penalty') return { text: `${min} 페널티킥 골 · ${p}`.trim(), banner: '골! 페널티킥', tone: 'goal' };
        return { text: `${min} 골! ${p}`.trim(), banner: '골!', tone: 'goal' };
      }
      case 'Shot':
        return { text: `${min} 슈팅 · ${p}`.trim(), banner: '슈팅', tone: 'info' };
      case 'Corner':
        return { text: `${min} 코너킥`, banner: '코너킥', tone: 'info' };
      case 'Card': {
        if (ev.detail === 'second_yellow') return { text: `${min} 경고 누적 퇴장 · ${p}`.trim(), banner: '경고 누적 퇴장', tone: 'warn' };
        if (ev.detail === 'red') return { text: `${min} 퇴장 · ${p}`.trim(), banner: '레드카드', tone: 'warn' };
        return { text: `${min} 경고 · ${p}`.trim(), banner: '옐로카드', tone: 'warn' };
      }
      case 'Var': {
        const map = { goal_cancelled: '득점 취소', goal_confirmed: '득점 인정', penalty_confirmed: '페널티킥 선언', penalty_cancelled: '페널티킥 취소' };
        const label = map[ev.detail] || '체크';
        return { text: `${min} VAR · ${label}`.trim(), banner: `VAR · ${label}`, tone: 'var' };
      }
      case 'Subst':
        return { text: `${min} 교체 · ${p}${ev.assist ? ' ↔ ' + ev.assist : ''}`.trim(), banner: '교체', tone: 'info' };
      case 'KickOff':
        return { text: ev.detail === 'second_half' ? '후반 시작' : '경기 시작', banner: ev.detail === 'second_half' ? '후반 시작' : '킥오프', tone: 'info' };
      case 'HalfTime':
        return { text: '전반 종료', banner: '전반 종료', tone: 'info' };
      case 'FullTime':
        return { text: '경기 종료', banner: '경기 종료', tone: 'info' };
      case 'FlowSummary': {
        const s = ev.stats || {};
        const shots = s.shots ? `슈팅 ${s.shots.home}-${s.shots.away}` : '';
        return { text: `${ev.minute != null ? ev.minute + "'" : ''} 흐름 요약${shots ? ' · ' + shots : ''}`.trim(), banner: '', tone: 'idle' };
      }
      default:
        return { text: `${min} ${ev.type}`.trim(), banner: '', tone: 'idle' };
    }
  }
  if (sport === 'basketball') {
    const kind = ev.type === 'Basket3' ? '3점슛' : ev.type === 'Basket2' ? '2점슛' : ev.type === 'FreeThrow' ? '자유투' : '';
    if (kind) return { text: `${ev.player ? kind + ' · ' + p : kind}`, banner: ev.type === 'Basket3' ? '+3 3점슛' : ev.type === 'Basket2' ? '+2 2점슛' : '+1 자유투', tone: 'goal' };
    if (ev.type === 'Foul') return { text: `파울 · ${p}`, banner: '파울', tone: 'warn' };
    if (ev.type === 'Timeout') return { text: `작전 타임아웃 · ${ev.teamName || p}`, banner: '작전 타임아웃', tone: 'info' };
    if (ev.type === 'Subst') return { text: `교체 · ${p}`, banner: '교체', tone: 'info' };
    if (ev.type === 'Rebound') return { text: `리바운드 · ${p}`, banner: '리바운드', tone: 'info' };
    if (ev.type === 'QuarterEnd') return { text: `${ev.quarter}쿼터 종료`, banner: `${ev.quarter}쿼터 종료`, tone: 'info' };
    if (ev.type === 'FullTime') return { text: '경기 종료', banner: '경기 종료', tone: 'info' };
    if (ev.type === 'Start') return { text: '경기 시작', banner: '경기 시작', tone: 'info' };
    return { text: ev.type, banner: '', tone: 'idle' };
  }
  if (sport === 'volleyball') {
    const sp = ev.setPoints ? `${ev.setPoints.home}-${ev.setPoints.away}` : '';
    if (ev.type === 'Rally') {
      const what = ev.detail === 'ace' ? '서브 에이스' : ev.detail === 'block' ? '블로킹' : ev.detail === 'quick' || ev.detail === 'quickopen' ? '퀵오픈' : ev.detail === 'serve' ? '서브' : '스파이크';
      return { text: `${ev.setNo || ''}세트 ${sp} · ${p} ${what}`.trim(), banner: '', tone: 'goal' };
    }
    if (ev.type === 'SetEnd') return { text: `${ev.setNo}세트 종료 · ${ev.teamName || ''} ${sp}`.trim(), banner: `${ev.setNo}세트 종료`, tone: 'goal' };
    if (ev.type === 'Resume') return { text: `${ev.setNo}세트 재개`, banner: `${ev.setNo}세트 재개`, tone: 'info' };
    if (ev.type === 'FullTime') return { text: '경기 종료', banner: '경기 종료', tone: 'info' };
    return { text: `${ev.setNo || ''}세트 ${ev.type}`.trim(), banner: '', tone: 'idle' };
  }
  if (sport === 'baseball') {
    const inn = ev.inningLabel || '';
    const pts = Number(ev.points) || 0;
    switch (ev.type) {
      case 'InningStart':
        return { text: `${inn} 시작`, banner: `${inn} 시작`, tone: 'info' };
      case 'InningEnd':
        return { text: `${inn} 종료`, banner: `${inn} 종료`, tone: 'info' };
      case 'Hit': {
        if (ev.detail === 'double') return { text: `${inn} 2루타 · ${p}${pts ? ' · ' + pts + '타점' : ''}`, banner: pts ? `2루타 · ${pts}타점` : '2루타', tone: 'goal' };
        if (ev.detail === 'triple') return { text: `${inn} 3루타 · ${p}${pts ? ' · ' + pts + '타점' : ''}`, banner: '3루타', tone: 'goal' };
        return { text: `${inn} 안타 · ${p}${pts ? ' · ' + pts + '타점' : ''}`, banner: pts ? `적시타 · ${pts}타점` : '안타', tone: 'goal' };
      }
      case 'Homerun':
        return { text: `${inn} 홈런! ${p} · ${pts || 1}점`, banner: `${pts || 1}점 홈런!`, tone: 'goal' };
      case 'Walk':
        return { text: `${inn} 볼넷 · ${p}`, banner: '볼넷', tone: 'info' };
      case 'Strikeout':
        return { text: `${inn} 삼진 · ${p}`, banner: '삼진', tone: 'warn' };
      case 'Out':
        return { text: `${inn} ${ev.detail === 'bunt' ? '희생번트' : '땅볼 아웃'} · ${p}`, banner: ev.detail === 'bunt' ? '희생번트' : '아웃', tone: 'info' };
      case 'DoublePlay':
        return { text: `${inn} 병살타 · ${p}`, banner: '병살타', tone: 'warn' };
      case 'Steal':
        return { text: `${inn} 도루 성공 · ${p}`, banner: '도루', tone: 'info' };
      case 'PitchingChange':
        return { text: `${inn} 투수 교체 · ${p}`, banner: '투수 교체', tone: 'info' };
      case 'FullTime':
        return { text: '경기 종료', banner: '경기 종료', tone: 'info' };
      default:
        return { text: `${inn} ${ev.type}`.trim(), banner: '', tone: 'idle' };
    }
  }
  return { text: ev.type || '', banner: '', tone: 'idle' };
}

// ---------------------------------------------------------------------------
// 3. 야구 베이스·카운트 상태 (이벤트에서만 산출)
// ---------------------------------------------------------------------------
function emptyBaseball() {
  return { bases: [false, false, false], balls: 0, strikes: 0, outs: 0, inning: '' };
}

function baseballAdvance(st, from, to, scored) {
  // from/to: 1,2,3 or 'H' for home→1B / 3B→H. runs: batter run program
  const occupied = st.bases.slice();
  const runs = [];
  if (from === 'H') {
    // batter-runner: advance existing runners first (highest base first)
    const steps = to; // 1-based destination for batter
    for (let b = 3; b >= 1; b--) {
      if (occupied[b - 1]) {
        const dest = b + steps;
        if (dest >= 4) runs.push(b);
      }
    }
    // rebuild
    const next = [false, false, false];
    for (let b = 3; b >= 1; b--) {
      if (occupied[b - 1]) {
        const dest = b + steps;
        if (dest >= 4) continue;
        next[dest - 1] = true;
      }
    }
    next[steps - 1] = true;
    st.bases = next;
  } else {
    // steal: runner from base `from` moves to `to`
    st.bases[from - 1] = false;
    if (to >= 4) runs.push(from);
    else st.bases[to - 1] = true;
  }
  return runs;
}

function applyBaseballEvent(st, ev) {
  const info = { ev, runs: [], moves: [], clearBasesAfter: false, hitType: null };
  const type = ev.type;
  if (type === 'InningStart') {
    st.bases = [false, false, false];
    st.balls = 0;
    st.strikes = 0;
    st.outs = 0;
    st.inning = ev.inningLabel || st.inning;
  } else if (type === 'InningEnd') {
    st.balls = 0;
    st.strikes = 0;
    st.bases = [false, false, false];
    if (ev.inningLabel) st.inning = ev.inningLabel;
  } else if (type === 'Walk') {
    const before = st.bases.slice();
    if (before[0] && before[1] && before[2]) {
      info.runs.push(3);
      info.moves.push({ from: 3, to: 'H' });
    }
    if (before[0] && before[1]) info.moves.push({ from: 2, to: 3 });
    if (before[0]) info.moves.push({ from: 1, to: 2 });
    info.moves.push({ from: 'H', to: 1 });
    if (before[0]) {
      st.bases[2] = before[2] || before[1];
      st.bases[1] = true;
    }
    st.bases[0] = true;
    st.balls = 0;
    st.strikes = 0;
  } else if (type === 'Hit') {
    const steps = ev.detail === 'double' ? 2 : ev.detail === 'triple' ? 3 : 1;
    info.hitType = ev.detail || 'single';
    const before = st.bases.slice();
    const next = [false, false, false];
    for (let b = 3; b >= 1; b--) {
      if (!before[b - 1]) continue;
      const dest = b + steps;
      if (dest >= 4) info.runs.push(b);
      else next[dest - 1] = true;
      info.moves.push({ from: b, to: dest >= 4 ? 'H' : Math.min(3, dest) });
    }
    next[steps - 1] = true;
    info.moves.push({ from: 'H', to: steps });
    st.bases = next;
    st.balls = 0;
    st.strikes = 0;
  } else if (type === 'Homerun') {
    info.hitType = 'homerun';
    const n = st.bases.filter(Boolean).length + 1;
    for (let b = 1; b <= 3; b++) if (st.bases[b - 1]) info.moves.push({ from: b, to: 'H' });
    info.moves.push({ from: 'H', to: 'H', homer: true });
    st.bases = [false, false, false];
    st.balls = 0;
    st.strikes = 0;
    info.hrRuns = n;
  } else if (type === 'Strikeout') {
    st.strikes = 3;
    st.outs = Math.min(3, st.outs + 1);
    info.strikeout = true;
    info.resetCount = true;
  } else if (type === 'Out') {
    st.outs = Math.min(3, st.outs + 1);
    st.balls = 0;
    st.strikes = 0;
    if (ev.detail === 'bunt' && st.bases[0]) {
      const before = st.bases.slice();
      info.moves.push({ from: 1, to: 2 });
      if (before[1]) {
        info.moves.push({ from: 2, to: 3 });
        if (before[2]) {
          info.moves.push({ from: 3, to: 'H' });
          info.runs.push(3);
        }
      }
      st.bases = [false, true, before[1] ? true : before[2]];
    }
  } else if (type === 'DoublePlay') {
    st.outs = Math.min(3, st.outs + 2);
    if (st.bases[0]) info.moves.push({ from: 1, to: 'H', out: true });
    st.bases[0] = false;
    st.balls = 0;
    st.strikes = 0;
  } else if (type === 'Steal') {
    // rightmost runner advances one base
    for (let b = 3; b >= 1; b--) {
      if (st.bases[b - 1]) {
        st.bases[b - 1] = false;
        if (b === 3) info.runs.push(3);
        else st.bases[b] = true;
        info.moves.push({ from: b, to: b === 3 ? 'H' : b + 1 });
        break;
      }
    }
  } else if (type === 'FullTime') {
    st.bases = [false, false, false];
    st.balls = 0;
    st.strikes = 0;
  }
  if (ev.scoreAfter) st.score = { ...ev.scoreAfter };
  if (ev.inningLabel) st.inning = ev.inningLabel;
  return info;
}

// ---------------------------------------------------------------------------
// 4. 애니메이션 헬퍼 (Web Animations API + SVG)
// ---------------------------------------------------------------------------
function add(fx, html) {
  const tpl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  tpl.innerHTML = html;
  const el = tpl.firstElementChild;
  if (el) fx.appendChild(el);
  return el;
}

function anim(el, frames, options) {
  if (!el || typeof el.animate !== 'function') return null;
  try {
    return el.animate(frames, options);
  } catch (err) {
    return null;
  }
}

function fly(ball, d, duration, delay = 0, easing = 'linear') {
  if (!ball) return;
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  probe.setAttribute('d', d);
  probe.setAttribute('fill', 'none');
  probe.setAttribute('stroke', 'none');
  ball.parentNode.appendChild(probe);
  let len = 1;
  try {
    len = probe.getTotalLength() || 1;
  } catch (err) {
    len = 1;
  }
  const n = 22;
  const frames = [];
  for (let i = 0; i <= n; i++) {
    let p = { x: 0, y: 0 };
    try {
      p = probe.getPointAtLength((len * i) / n);
    } catch (err) {
      p = { x: 0, y: 0 };
    }
    frames.push({ transform: `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px)` });
  }
  probe.remove();
  ball.style.opacity = '0';
  anim(ball, [{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.94 }, { opacity: 0.85 }], { duration, delay, fill: 'both' });
  anim(ball, frames, { duration, delay, easing, fill: 'both' });
}

function trail(pathEl, d, duration, delay = 0, color = 'rgba(255,255,255,0.75)') {
  if (!pathEl) return;
  pathEl.setAttribute('d', d);
  let len = 1;
  try {
    len = pathEl.getTotalLength() || 1;
  } catch (err) {
    len = 1;
  }
  pathEl.style.strokeDasharray = `${len} ${len}`;
  pathEl.style.strokeDashoffset = `${len}`;
  anim(pathEl, [{ strokeDashoffset: len }, { strokeDashoffset: 0, offset: 0.92 }, { strokeDashoffset: 0, opacity: 0.55, offset: 1 }], { duration: duration + 350, delay, easing: 'cubic-bezier(.3,.1,.5,1)', fill: 'both' });
  anim(pathEl, [{ opacity: 0.95 }, { opacity: 0.95, offset: 0.55 }, { opacity: 0 }], { duration: duration + 1100, delay, fill: 'both' });
}

function rings(fx, x, y, opts = {}) {
  const { count = 3, color = '#FFFFFF', delay = 0, dur = 820, r = 5, spread = 3.2, width = 1.6 } = opts;
  for (let i = 0; i < count; i++) {
    const c = add(fx, `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" style="transform-box:fill-box;transform-origin:center;opacity:0"/>`);
    const d = delay + i * 130;
    anim(
      c,
      [
        { opacity: 0, transform: 'scale(0.35)', offset: 0 },
        { opacity: 0.95, transform: 'scale(1)', offset: 0.16 },
        { opacity: 0, transform: `scale(${spread})`, offset: 1 },
      ],
      { duration: dur, delay: d, easing: 'cubic-bezier(.2,.65,.25,1)', fill: 'both' }
    );
  }
}

function flash(fx, html, frames, opts) {
  const el = add(fx, html);
  anim(el, frames, opts);
  return el;
}

function runCircle(fx, from, to, delay, dur, color = '#FFC83D') {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const el = add(fx, `<circle cx="0" cy="0" r="3.2" fill="${color}" stroke="#17251B" stroke-width="0.8" style="opacity:0"/>`);
  const frames = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    frames.push({ transform: `translate(${(x0 + (x1 - x0) * t).toFixed(2)}px, ${(y0 + (y1 - y0) * t).toFixed(2)}px)` });
  }
  anim(el, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: dur, delay, fill: 'both' });
  anim(el, frames, { duration: dur, delay, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'both' });
}

function squiggle(x1, y1, x2, y2, bend) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 + (bend || 0);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

// ---------------------------------------------------------------------------
// 5. 종목별 이벤트 FX
// ---------------------------------------------------------------------------
function fxFootball(fx, ev, seed) {
  const side = ev.side === 'home' ? 'home' : ev.side === 'away' ? 'away' : null;
  const type = ev.type;
  if (type === 'Goal' || type === 'Shot') {
    const attackRight = side === 'home';
    const missed = ev.detail === 'missed_penalty';
    const targetRight = ev.detail === 'own' ? !attackRight : attackRight;
    const gx = targetRight ? 351 : 9;
    const gy = missed ? (rnd(seed, 1) > 0.5 ? 31 : 135) : lerp(74, 92, rnd(seed, 2));
    const sx = targetRight ? lerp(258, 316, rnd(seed, 3)) : lerp(44, 102, rnd(seed, 3));
    const sy = lerp(37, 129, rnd(seed, 4));
    const cx = targetRight ? 326 : 34;
    const cy = lerp(sy, gy, 0.35) - lerp(11, 30, rnd(seed, 5));
    const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${gx} ${gy.toFixed(1)}`;
    const dur = type === 'Goal' ? 560 : 430;
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="1.8" stroke-linecap="round"/>`), d, dur);
    fly(add(fx, `<circle r="4.1" fill="#FFFFFF" stroke="#12331F" stroke-opacity="0.5" stroke-width="0.8"/>`), d, dur, 0, 'cubic-bezier(.35,.05,.55,1)');
    if (!missed) {
      rings(fx, gx, 83, { delay: dur - 40, count: 3, spread: 3.6, r: 7.5, dur: 900, width: 1.9 });
      flash(
        fx,
        `<rect x="${targetRight ? 347 : 5}" y="64" width="8" height="38" rx="1.5" fill="#FFFFFF" opacity="0"/>`,
        [{ opacity: 0 }, { opacity: 0.85, offset: 0.1 }, { opacity: 0, offset: 1 }],
        { duration: 700, delay: dur - 40, fill: 'both' }
      );
      if (ev.detail === 'own' || (ev.detail === 'penalty' && type === 'Goal')) {
        flash(fx, `<circle cx="${gx}" cy="83" r="27" fill="#FFE08A" opacity="0"/>`, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 0.35, transform: 'scale(1)', offset: 0.25 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 900, delay: dur, fill: 'both' });
      }
    } else {
      rings(fx, gx, gy, { delay: dur - 30, count: 1, spread: 2.2, r: 4.5, dur: 600, color: '#E8D9B0' });
    }
  } else if (type === 'Corner') {
    const right = side !== 'away';
    const cx0 = right ? 352 : 8;
    const cy0 = rnd(seed, 1) > 0.5 ? 20 : 146;
    const tx = right ? lerp(300, 322, rnd(seed, 2)) : lerp(38, 60, rnd(seed, 2));
    const ty = lerp(52, 114, rnd(seed, 3));
    const d = `M ${cx0} ${cy0} Q ${right ? cx0 - 22 : cx0 + 22} ${cy0 + (cy0 < 83 ? 12 : -12)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>`), d, 640);
    fly(add(fx, `<circle r="3.8" fill="#FFFFFF" stroke="#12331F" stroke-opacity="0.5" stroke-width="0.6"/>`), d, 640, 0, 'cubic-bezier(.3,.2,.5,1)');
    rings(fx, cx0, cy0, { count: 2, r: 4.4, spread: 2.8, dur: 620 });
    rings(fx, tx, ty, { delay: 640, count: 2, r: 4.2, spread: 2.6, dur: 640 });
  } else if (type === 'Card') {
    const red = ev.detail === 'red' || ev.detail === 'second_yellow';
    const cx = side === 'away' ? 268 : 92;
    const fill = red ? '#E25151' : '#F2C94C';
    const card = flash(
      fx,
      `<g style="transform-box:fill-box;transform-origin:center;opacity:0"><rect x="${cx - 11}" y="62" width="22" height="38" rx="3" fill="${fill}" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1"/></g>`,
      [
        { opacity: 0, transform: 'translateY(14px) scale(.85)' },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.22 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.74 },
        { opacity: 0, transform: 'translateY(-6px) scale(.98)' },
      ],
      { duration: 1700, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'both' }
    );
    if (card) rings(fx, cx, 83, { count: 1, r: 18, spread: 1.9, dur: 700, color: fill, width: 1.6 });
  } else if (type === 'Var') {
    flash(
      fx,
      `<g opacity="0" style="transform-box:fill-box;transform-origin:center">
        <rect x="146" y="50" width="68" height="66" rx="6" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-dasharray="4 3"/>
        <line x1="150" y1="57" x2="150" y2="109" stroke="#FFE08A" stroke-width="1.8"/>
      </g>`,
      [
        { opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 },
      ],
      { duration: 1900, fill: 'both' }
    );
    const scan = add(fx, `<line x1="0" y1="52" x2="0" y2="114" stroke="#FFE08A" stroke-width="1.7" opacity="0"/>`);
    anim(scan, [{ transform: 'translateX(148px)', opacity: 0 }, { transform: 'translateX(148px)', opacity: 0.9, offset: 0.1 }, { transform: 'translateX(208px)', opacity: 0.9, offset: 0.5 }, { transform: 'translateX(148px)', opacity: 0.9, offset: 0.9 }, { transform: 'translateX(148px)', opacity: 0 }], { duration: 1900, easing: 'ease-in-out', fill: 'both' });
  } else if (type === 'Subst') {
    const cx = side === 'away' ? 268 : 92;
    flash(
      fx,
      `<g stroke="#FFFFFF" stroke-width="1.9" fill="none" stroke-linecap="round" opacity="0">
        <path d="M ${cx - 14} 76 H ${cx + 14} M ${cx + 14} 76 l -6 -5 M ${cx + 14} 76 l -6 5"/>
        <path d="M ${cx + 14} 91 H ${cx - 14} M ${cx - 14} 91 l 6 -5 M ${cx - 14} 91 l 6 5"/>
      </g>`,
      [{ opacity: 0 }, { opacity: 0.95, offset: 0.18 }, { opacity: 0.95, offset: 0.75 }, { opacity: 0 }],
      { duration: 1500, fill: 'both' }
    );
  } else if (type === 'KickOff' || type === 'HalfTime' || type === 'FullTime') {
    rings(fx, 180, 83, { count: 2, r: 9, spread: 2.3, dur: 850, color: '#FFFFFF' });
  }
}

function fxBasketball(fx, ev, seed) {
  const side = ev.side === 'home' ? 'home' : ev.side === 'away' ? 'away' : null;
  const type = ev.type;
  const right = side !== 'away'; // home attacks right hoop
  const hoopX = right ? 333 : 27;
  const hoopY = 83;
  if (type === 'Basket3' || type === 'Basket2' || type === 'FreeThrow') {
    let sx, sy, cx, cy;
    if (type === 'Basket3') {
      sx = right ? lerp(228, 262, rnd(seed, 1)) : lerp(98, 132, rnd(seed, 1));
      sy = rnd(seed, 2) > 0.5 ? lerp(28, 40, rnd(seed, 3)) : lerp(126, 138, rnd(seed, 3));
      cx = right ? lerp(300, 318, rnd(seed, 4)) : lerp(42, 60, rnd(seed, 4));
      cy = 3;
    } else if (type === 'Basket2') {
      sx = right ? lerp(286, 308, rnd(seed, 1)) : lerp(52, 74, rnd(seed, 1));
      sy = rnd(seed, 2) > 0.5 ? lerp(40, 58, rnd(seed, 3)) : lerp(108, 126, rnd(seed, 3));
      cx = right ? 326 : 34;
      cy = sy > 83 ? 130 : 36;
    } else {
      sx = right ? 312 : 48;
      sy = hoopY;
      cx = right ? 330 : 30;
      cy = 48;
    }
    const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${hoopX} ${hoopY - 2}`;
    const dur = type === 'Basket3' ? 620 : type === 'Basket2' ? 480 : 460;
    trail(add(fx, `<path fill="none" stroke="#FFF8EE" stroke-opacity="0.8" stroke-width="1.7" stroke-linecap="round"/>`), d, dur);
    fly(add(fx, `<circle r="4.3" fill="#F07A3C" stroke="#5A2A0F" stroke-width="0.8"/>`), d, dur, 0, 'cubic-bezier(.3,.1,.6,1)');
    rings(fx, hoopX, hoopY, { delay: dur - 30, count: 3, r: 5.6, spread: 3.2, dur: 760, color: '#FFF1D6' });
  } else if (type === 'Rebound') {
    const bx = hoopX + (right ? -20 : 20);
    rings(fx, bx, hoopY, { count: 2, r: 4.2, spread: 2.6, dur: 600, color: '#FFF1D6' });
    const d = `M ${bx} ${hoopY} Q ${bx + (right ? 14 : -14)} 46 ${bx + (right ? 36 : -36)} ${lerp(40, 128, rnd(seed, 1)).toFixed(1)}`;
    fly(add(fx, `<circle r="4.1" fill="#F07A3C" stroke="#5A2A0F" stroke-width="0.8"/>`), d, 520);
  } else if (type === 'Foul') {
    const cx = right ? 268 : 92;
    flash(fx, `<rect x="${cx - 4}" y="42" width="8" height="40" rx="4" fill="#FFD35C" opacity="0"/>`, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0, offset: 1 }], { duration: 900, fill: 'both' });
  } else if (type === 'Timeout') {
    flash(fx, `<rect x="8" y="18" width="344" height="130" rx="6" fill="#FFFFFF" opacity="0"/>`, [{ opacity: 0 }, { opacity: 0.12, offset: 0.3 }, { opacity: 0 }], { duration: 900, fill: 'both' });
  } else if (type === 'Subst') {
    flash(fx, `<rect x="8" y="18" width="14" height="130" fill="#FFFFFF" opacity="0"/>`, [{ opacity: 0 }, { opacity: 0.3, offset: 0.3 }, { opacity: 0 }], { duration: 900, fill: 'both' });
  }
}

function fxVolleyball(fx, ev, seed) {
  const side = ev.side === 'home' ? 'home' : ev.side === 'away' ? 'away' : null;
  if (ev.type === 'Rally') {
    const scoringRight = side === 'away';
    // scoring side on left (home) → ball lands on right (away) court
    const landX = scoringRight ? lerp(60, 130, rnd(seed, 1)) : lerp(230, 302, rnd(seed, 1));
    const landY = lerp(40, 128, rnd(seed, 2));
    const detail = ev.detail || 'spike';
    let d;
    let dur = 520;
    if (detail === 'ace' || detail === 'serve') {
      const sx = scoringRight ? 350 : 10;
      d = `M ${sx} 83 Q 180 ${lerp(34, 58, rnd(seed, 3)).toFixed(1)} ${landX.toFixed(1)} ${landY.toFixed(1)}`;
      dur = 560;
    } else if (detail === 'block') {
      // ball driven from opponent court → stopped at the net → deflects back
      const ax = scoringRight ? 232 : 128;
      const ax2 = scoringRight ? 218 : 142;
      const ay = lerp(46, 120, rnd(seed, 3));
      d = `M ${ax} ${ay.toFixed(1)} Q 186 ${ay.toFixed(1)} 180 ${lerp(48, 116, rnd(seed, 4)).toFixed(1)} T ${ax2} ${landY.toFixed(1)}`;
      dur = 560;
      flash(fx, `<rect x="172" y="18" width="16" height="130" fill="#FFFFFF" opacity="0"/>`, [{ opacity: 0 }, { opacity: 0.42, offset: 0.12 }, { opacity: 0, offset: 1 }], { duration: 720, delay: 260, fill: 'both' });
    } else if (detail === 'quick' || detail === 'quickopen') {
      const sx = scoringRight ? 196 : 164;
      const sy = lerp(60, 106, rnd(seed, 3));
      d = `M ${sx} ${sy.toFixed(1)} Q 180 ${lerp(30, 48, rnd(seed, 4)).toFixed(1)} ${landX.toFixed(1)} ${landY.toFixed(1)}`;
      dur = 420;
    } else {
      const sx = scoringRight ? 244 : 116;
      const sy = lerp(30, 136, rnd(seed, 3));
      d = `M ${sx} ${sy.toFixed(1)} Q ${scoringRight ? 196 : 164} ${lerp(-2, 26, rnd(seed, 4)).toFixed(1)} ${landX.toFixed(1)} ${landY.toFixed(1)}`;
      dur = 480;
    }
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.72" stroke-width="1.7" stroke-linecap="round"/>`), d, dur);
    fly(add(fx, `<circle r="4.4" fill="#FFE27A" stroke="#23324F" stroke-width="0.8"/>`), d, dur, 0, 'cubic-bezier(.32,.05,.55,1)');
    // landing flash
    rings(fx, landX, landY, { delay: dur, count: 2, r: 5.8, spread: 3.1, dur: 640, color: '#FFE27A' });
    flash(
      fx,
      `<g style="transform-box:fill-box;transform-origin:center;opacity:0"><path d="M ${landX - 13} ${landY} H ${landX + 13} M ${landX} ${landY - 13} V ${landY + 13} M ${landX - 9} ${landY - 9} L ${landX + 9} ${landY + 9} M ${landX + 9} ${landY - 9} L ${landX - 9} ${landY + 9}" stroke="#FFE27A" stroke-width="1.8" stroke-linecap="round"/></g>`,
      [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 0, transform: 'scale(1.35)' }],
      { duration: 720, delay: dur, fill: 'both' }
    );
    flash(
      fx,
      `<circle cx="${scoringRight ? 345 : 15}" cy="8" r="2.6" fill="#FFE27A" opacity="0"/>`,
      [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }],
      { duration: 900, delay: dur - 80, fill: 'both' }
    );
  } else if (ev.type === 'SetEnd') {
    rings(fx, 180, 83, { count: 3, r: 11, spread: 3.4, dur: 1000, color: '#FFFFFF' });
    flash(fx, `<rect x="8" y="18" width="344" height="130" fill="#FFFFFF" opacity="0"/>`, [{ opacity: 0 }, { opacity: 0.16, offset: 0.25 }, { opacity: 0 }], { duration: 1100, fill: 'both' });
  } else if (ev.type === 'Resume' || ev.type === 'FullTime') {
    rings(fx, 180, 83, { count: 2, r: 8, spread: 2.4, dur: 820 });
  }
}

function baseRoute(from, to) {
  const order = ['H', 1, 2, 3, 'H', 1, 2, 3, 'H'];
  const i0 = order.indexOf(from);
  const seq = [from];
  if (from === 'H' && (to === 'H' || to === 1)) {
    // batter to 1B, or full homer loop
    if (to === 1) seq.push(1);
    else seq.push(1, 2, 3, 'H');
    return seq;
  }
  for (let i = i0 + 1; i < order.length; i++) {
    seq.push(order[i]);
    if (order[i] === to) break;
  }
  return seq;
}

function moveRunner(fx, from, to, delay, dur, color = '#FFC83D') {
  const seq = baseRoute(from, to);
  if (seq.length < 2) return;
  const P = BB_BASE;
  const d = seq.map((b, i) => `${i === 0 ? 'M' : 'L'} ${P[b][0]} ${P[b][1]}`).join(' ');
  const runner = add(fx, `<circle r="4.3" fill="${color}" stroke="#17251B" stroke-width="0.9" style="opacity:0"/>`);
  fly(runner, d, dur, delay, 'cubic-bezier(.3,.4,.4,1)');
}

function fxBaseball(fx, ev, info) {
  const type = ev.type;
  const P = BB_BASE;
  const moves = (info && info.moves) || [];
  if (type === 'Homerun') {
    // 주자들 → 타자 순서로 베이스를 돈다
    let delay = 40;
    for (const mv of moves) {
      const to = mv.from === 'H' ? 'H' : 'H';
      moveRunner(fx, mv.from, to, delay, 900, mv.from === 'H' ? '#FFE27A' : '#FFC83D');
      delay += 110;
    }
    const arc = `M ${P.H[0]} ${P.H[1]} Q ${lerp(210, 280, rnd(ev.id, 1)).toFixed(1)} 20 ${lerp(300, 330, rnd(ev.id, 2)).toFixed(1)} 26`;
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="1.6" stroke-linecap="round"/>`), arc, 620);
    fly(add(fx, `<circle r="3.4" fill="#FFFFFF" stroke="#5A3A1A" stroke-width="0.7"/>`), arc, 620, 0, 'cubic-bezier(.25,.2,.5,1)');
    rings(fx, P.H[0], P.H[1], { delay: 980, count: 3, r: 8, spread: 3.3, dur: 900, color: '#FFE08A' });
    rings(fx, P.H[0], P.H[1], { delay: 120, count: 2, r: 7, spread: 3.6, dur: 900, color: '#FFFFFF' });
  } else if (type === 'Hit') {
    const steps = ev.detail === 'double' ? 2 : ev.detail === 'triple' ? 3 : 1;
    const dest = P[steps];
    // 기존 주자 이동 → 타자 이동
    let delay = 40;
    for (const mv of moves) {
      if (mv.from === 'H') continue;
      const to = mv.to === 'H' ? 'H' : mv.to;
      moveRunner(fx, mv.from, to, delay, 560);
      delay += 90;
    }
    moveRunner(fx, 'H', steps, delay + 20, 600, '#FFE27A');
    // 타구
    const gapRight = rnd(ev.id, 1) > 0.45;
    const ex = gapRight ? lerp(270, 336, rnd(ev.id, 2)) : lerp(24, 90, rnd(ev.id, 2));
    const ey = lerp(30, 74, rnd(ev.id, 3));
    const hitD = squiggle(P.H[0], P.H[1], ex, ey, steps === 1 ? 40 : -34);
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="1.5" stroke-linecap="round"/>`), hitD, 420);
    fly(add(fx, `<circle r="3.3" fill="#FFFFFF" stroke="#5A3A1A" stroke-width="0.7"/>`), hitD, 420, 0, 'cubic-bezier(.2,.3,.5,1)');
    rings(fx, ex, ey, { delay: 420, count: 2, r: 5.2, spread: 2.6, dur: 600, color: '#FFFFFF' });
    rings(fx, dest[0], dest[1], { delay: 620, count: 2, r: 6, spread: 2.6, dur: 600, color: '#FFC83D' });
    for (const mv of moves) if (mv.to === 'H') rings(fx, P.H[0], P.H[1], { delay: 560, count: 2, r: 7, spread: 3, dur: 700, color: '#FFE08A' });
  } else if (type === 'Walk') {
    let delay = 60;
    for (const mv of moves) {
      if (mv.from === 'H') continue;
      moveRunner(fx, mv.from, mv.to, delay, 500);
      delay += 120;
    }
    moveRunner(fx, 'H', 1, delay, 480, '#FFE27A');
    rings(fx, P[1][0], P[1][1], { delay: delay + 440, count: 2, r: 6, spread: 2.7, dur: 600, color: '#7BD69A' });
    for (let i = 0; i < 4; i++) {
      flash(fx, `<circle cx="${26.5 + i * 9.6}" cy="8.3" r="2.9" fill="#7BD69A" opacity="0"/>`, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0.2, offset: 0.8 }, { opacity: 0 }], { duration: 520, delay: 80 * i, fill: 'both' });
    }
  } else if (type === 'Strikeout') {
    const d = `M 180 110 L 180 141`;
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>`), `M 180 110 Q 176 126 180 141`, 260);
    fly(add(fx, `<circle r="3.8" fill="#FFFFFF" stroke="#5A3A1A" stroke-width="0.7"/>`), `M 180 110 Q 176 126 180 141`, 260);
    rings(fx, 180, 141, { delay: 240, count: 2, r: 5.4, spread: 2.6, dur: 520, color: '#FF8674' });
  } else if (type === 'Out' || type === 'DoublePlay') {
    const d = `M 180 140 L ${lerp(246, 272, rnd(ev.id, 1)).toFixed(1)} ${lerp(88, 104, rnd(ev.id, 2)).toFixed(1)}`;
    trail(add(fx, `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="1.6" stroke-linecap="round"/>`), d, 300);
    fly(add(fx, `<circle r="3.9" fill="#FFFFFF" stroke="#5A3A1A" stroke-width="0.7"/>`), d, 300);
    rings(fx, 286, 96, { delay: 280, count: 2, r: 6, spread: 2.5, dur: 560, color: '#FF8674' });
    if (type === 'DoublePlay') rings(fx, 74, 96, { delay: 460, count: 2, r: 6, spread: 2.5, dur: 560, color: '#FF8674' });
  } else if (type === 'Steal') {
    const mv = moves[0] || { from: 1, to: 2 };
    moveRunner(fx, mv.from, mv.to, 40, 520, '#7FE3FF');
    const tp = mv.to === 'H' ? P.H : P[mv.to];
    rings(fx, tp[0], tp[1], { delay: 520, count: 2, r: 6, spread: 2.6, dur: 560, color: '#7FE3FF' });
  } else if (type === 'InningStart' || type === 'InningEnd') {
    rings(fx, 180, 100, { count: 2, r: 8, spread: 2.4, dur: 760, color: '#FFFFFF' });
  }
}

// ---------------------------------------------------------------------------
// 6. EventTracker
// ---------------------------------------------------------------------------
let seq = 0;

export class EventTracker {
  constructor(match, opts = {}) {
    this.match = match;
    this.shortOf = typeof opts.shortOf === 'function' ? opts.shortOf : () => '';
    this.sport = match.live.clockType;
    this.id = `tr${++seq}`;
    this.collapsed = false;
    this.seen = 0;
    this.lastText = '';
    this.lastHud = '';
    this.baseState = emptyBaseball();
    this.root = null;
    this.el = {};
  }

  svgHtml() {
    switch (this.sport) {
      case 'football':
        return `<svg class="tracker-svg" viewBox="0 0 360 154" preserveAspectRatio="xMidYMid meet" role="img" aria-label="축구 이벤트 반응형 경기판">${defsFootball(this.id)}</svg>`;
      case 'basketball':
        return `<svg class="tracker-svg" viewBox="0 0 360 154" preserveAspectRatio="xMidYMid meet" role="img" aria-label="농구 이벤트 반응형 경기판">${defsBasketball(this.id)}</svg>`;
      case 'volleyball':
        return `<svg class="tracker-svg" viewBox="0 0 360 154" preserveAspectRatio="xMidYMid meet" role="img" aria-label="배구 이벤트 반응형 경기판">${defsVolleyball(this.id)}</svg>`;
      default:
        return `<svg class="tracker-svg" viewBox="0 0 360 154" preserveAspectRatio="xMidYMid meet" role="img" aria-label="야구 이벤트 반응형 경기판">${defsBaseball(this.id)}</svg>`;
    }
  }

  html(sim, extraFoot = '') {
    const label = TRACKER_SPORT_LABEL[this.sport] || '';
    const emoji = TRACKER_SPORT_EMOJI[this.sport] || '⚽';
    const collapsed = this.collapsed ? 'true' : 'false';
    // v3.0.1 — 기본은 접힌 1줄 바(⚽ 축구 경기판 열기 ▾ · 직전 83' 퇴장). 누르면 기존 애니메이션 경기판 + 시연 제어가 펼쳐진다.
    return `<section class="tracker" id="eventTracker" data-testid="event-tracker" data-sport="${this.sport}" data-collapsed="${collapsed}" data-state="idle" aria-label="${esc(label)} 이벤트 반응형 경기판">
      <button class="tracker-open-bar" type="button" data-act="tracker-toggle" data-testid="tracker-open-btn" aria-expanded="${collapsed === 'false' ? 'true' : 'false'}" aria-controls="trackerStage">
        <span class="tr-open-ico" aria-hidden="true">${emoji}</span>
        <span class="tr-open-label">${esc(label)} 경기판 열기</span>
        <span class="tr-open-caret" aria-hidden="true">▾</span>
        <span class="tracker-last tracker-last-mini" data-role="last-mini">이벤트 대기 중</span>
      </button>
      <div class="tracker-bar tracker-bar-top">
        <span class="tracker-kicker">${esc(label)} 경기판</span>
        <span class="tracker-badge" data-testid="tracker-badge" title="실제 중계 이벤트가 발생할 때만 반응합니다">이벤트 반응형</span>
        <button class="tracker-toggle" type="button" data-act="tracker-toggle" data-testid="tracker-toggle" aria-expanded="${collapsed === 'false' ? 'true' : 'false'}" aria-controls="trackerStage">${collapsed === 'true' ? '경기판 펼치기' : '경기판 접기'}</button>
      </div>
      <div class="tracker-stage" id="trackerStage" data-testid="tracker-stage">
        ${this.svgHtml()}
        <div class="tracker-banner-anchor"><div class="tracker-banner" data-role="banner" data-testid="tracker-banner" aria-live="polite"></div></div>
      </div>
      <div class="tracker-bar tracker-bar-foot">
        <span class="tracker-last" data-role="last" data-testid="tracker-last">이벤트 대기 중</span>
        ${extraFoot || ''}
      </div>
    </section>`;
  }

  mount() {
    this.root = document.getElementById('eventTracker');
    if (!this.root) return;
    this.el = {
      fx: this.root.querySelector('[data-role="fx"]'),
      banner: this.root.querySelector('[data-role="banner"]'),
      last: this.root.querySelector('[data-role="last"]'),
      hud: this.root.querySelector('[data-role="hud"]'),
      hudHome: this.root.querySelector('[data-role="hud-home"]'),
      hudAway: this.root.querySelector('[data-role="hud-away"]'),
      hudSet: this.root.querySelector('[data-role="hud-set"]'),
      inning: this.root.querySelector('[data-role="inning"]'),
      bases: {},
      runners: {},
      bso: {},
      toggle: this.root.querySelector('[data-testid="tracker-toggle"]'),
      openBar: this.root.querySelector('[data-testid="tracker-open-btn"]'),
      lastMini: this.root.querySelector('[data-role="last-mini"]'),
    };
    for (const n of [1, 2, 3]) {
      this.el.bases[n] = this.root.querySelector(`[data-role="base"][data-base="${n}"]`);
      this.el.runners[n] = this.root.querySelector(`[data-role="runner"][data-base="${n}"]`);
    }
    this.root.querySelectorAll('[data-bso]').forEach((d) => {
      this.el.bso[d.dataset.bso] = d;
    });
    this.seen = 0;
    this.lastText = '';
    this.lastHud = '';
    this.baseState = emptyBaseball();
    this.applyCollapsed();
  }

  applyCollapsed() {
    if (!this.root) return;
    this.root.dataset.collapsed = this.collapsed ? 'true' : 'false';
    const btn = this.el.toggle;
    if (btn) {
      btn.textContent = this.collapsed ? '경기판 펼치기' : '경기판 접기';
      btn.setAttribute('aria-expanded', this.collapsed ? 'false' : 'true');
    }
    if (this.el.openBar) this.el.openBar.setAttribute('aria-expanded', this.collapsed ? 'false' : 'true');
  }

  toggle() {
    this.collapsed = !this.collapsed;
    this.applyCollapsed();
  }

  derive(sim) {
    // 이벤트 이력으로부터 상태 재계산 (리셋·재진입·새로고침 시 조용히 반영)
    this.baseState = emptyBaseball();
    let last = null;
    for (const ev of sim.events) {
      if (this.sport === 'baseball') applyBaseballEvent(this.baseState, ev);
      last = ev;
    }
    if (last) {
      const d = describeEvent(this.sport, last, this.match);
      this.setLast(d.text ? `직전 · ${d.text}` : '이벤트 대기 중');
    } else {
      this.setLast('이벤트 대기 중');
    }
    this.applyBaseballDom();
    this.updateHud(sim);
  }

  setLast(text) {
    this.lastText = text;
    if (this.el.last) this.el.last.textContent = text;
    if (this.el.lastMini) this.el.lastMini.textContent = text;
  }

  setBanner(text, tone) {
    const b = this.el.banner;
    if (!b) return;
    if (!text) {
      anim(b, [{ opacity: 0 }, { opacity: 0 }], { duration: 10, fill: 'both' });
      return;
    }
    b.textContent = text;
    b.dataset.tone = tone || 'info';
    void b.offsetWidth;
    anim(
      b,
      [
        { opacity: 0, transform: 'translateY(4px) scale(0.94)' },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.12 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.76 },
        { opacity: 0, transform: 'translateY(-4px) scale(0.98)' },
      ],
      { duration: 2100, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'both' }
    );
  }

  updateHud(sim) {
    if (!this.root) return;
    let parts;
    let hudText = '';
    if (this.sport === 'football') {
      const h = this.match.homeId;
      const a = this.match.awayId;
      hudText = `${this.teamShort(h)} ${sim.score.home} : ${sim.score.away} ${this.teamShort(a)}`;
      setText(this.el.hud, hudText);
    } else if (this.sport === 'basketball') {
      const q = Math.min(4, Math.floor(Math.max(0, sim.clock) / 720) + 1);
      hudText = `${q}Q · ${sim.score.home} : ${sim.score.away}`;
      setText(this.el.hud, hudText);
    } else if (this.sport === 'volleyball') {
      const s = sim.setInfo || { setNo: 1, home: 0, away: 0 };
      hudText = `${this.teamShort(this.match.homeId)} ${s.home} · ${s.setNo}세트 · ${this.teamShort(this.match.awayId)} ${s.away}`;
      setText(this.el.hudHome, `${this.teamShort(this.match.homeId)} ${s.home}`);
      setText(this.el.hudAway, `${this.teamShort(this.match.awayId)} ${s.away}`);
      setText(this.el.hudSet, `${s.setNo}세트`);
    } else {
      const st = this.baseState;
      hudText = `${sim.score.home} : ${sim.score.away} · ${this.teamShort(this.match.homeId)} vs ${this.teamShort(this.match.awayId)} · B${st.balls} S${st.strikes} O${st.outs}`;
      setText(this.el.hud, `${sim.score.home} : ${sim.score.away}`);
      setText(this.el.inning, sim.inning || st.inning || '');
    }
    this.lastHud = hudText;
  }

  teamShort(teamId) {
    return this.shortOf(teamId) || '';
  }

  applyBaseballDom() {
    if (this.sport !== 'baseball' || !this.root) return;
    const st = this.baseState;
    for (const n of [1, 2, 3]) {
      const on = !!st.bases[n - 1];
      const base = this.el.bases[n];
      if (base) base.classList.toggle('on', on);
      const runner = this.el.runners[n];
      if (runner) {
        runner.style.opacity = on ? '1' : '0';
        const p = BB_BASE[n];
        runner.setAttribute('cx', p[0]);
        runner.setAttribute('cy', p[1]);
      }
    }
    const dots = { b: st.balls, s: st.strikes, o: st.outs };
    for (const key of ['b', 's', 'o']) {
      const max = key === 'b' ? 3 : 2;
      for (let i = 0; i < max; i++) {
        const el = this.el.bso[`${key}${i}`];
        if (!el) continue;
        const filled = i < Math.min(max, dots[key]);
        el.setAttribute('fill', filled ? el.getAttribute('stroke') : 'none');
        el.setAttribute('fill-opacity', filled ? '0.92' : '1');
      }
    }
  }

  animateEvent(sim, ev, info) {
    const fx = this.el.fx;
    if (!fx) return;
    fx.innerHTML = '';
    const d = describeEvent(this.sport, ev, this.match);
    if (d.banner) this.setBanner(d.banner, d.tone);
    const seed = ev.id || `${ev.type}:${ev.at || ev.minute || 0}:${ev.player || ''}`;
    if (this.sport === 'football') fxFootball(fx, ev, seed);
    else if (this.sport === 'basketball') fxBasketball(fx, ev, seed);
    else if (this.sport === 'volleyball') fxVolleyball(fx, ev, seed);
    else fxBaseball(fx, ev, info || {});
    this.root.dataset.state = 'live';
    clearTimeout(this._idleTimer);
    this._idleTimer = setTimeout(() => {
      if (this.root) this.root.dataset.state = 'idle';
    }, 2600);
  }

  sync(sim) {
    if (!this.root) return;
    if (!document.body.contains(this.root)) {
      this.root = null;
      return;
    }
    const n = sim.events.length;
    if (n < this.seen) {
      // 리셋됨 → 조용히 재계산
      this.seen = 0;
      this.derive(sim);
      if (this.el.fx) this.el.fx.innerHTML = '';
      this.seen = n;
      return;
    }
    if (n === this.seen) {
      // HUD(스코어·카운트)만 유지
      const before = this.lastHud;
      this.updateHud(sim);
      if (before !== this.lastHud && this.sport !== 'baseball') {
        // noop: 값 변화 시 이미 갱신됨
      }
      return;
    }
    let lastInfo = null;
    let lastEv = null;
    for (let i = this.seen; i < n; i++) {
      const ev = sim.events[i];
      lastInfo = null;
      if (this.sport === 'baseball') lastInfo = applyBaseballEvent(this.baseState, ev);
      lastEv = ev;
    }
    this.seen = n;
    if (lastEv) {
      const d = describeEvent(this.sport, lastEv, this.match);
      this.setLast(d.text ? `직전 · ${d.text}` : '이벤트 대기 중');
      this.applyBaseballDom();
      this.updateHud(sim);
      this.animateEvent(sim, lastEv, lastInfo);
    }
  }
}

export function createTracker(match, opts = {}) {
  return new EventTracker(match, opts);
}
