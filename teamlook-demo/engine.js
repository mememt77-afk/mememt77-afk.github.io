// TEAMLOOK SPORTS — 실시간 문자중계 엔진 (순수 ES 모듈 · 브라우저/Node 공용)
// -----------------------------------------------------------------------------
// API-Sports Football v3 의 `fixtures?live=all` / `fixtures/events` 응답을 그대로
// 넣으면 ① 표준 이벤트로 정규화 → ② seenEventIds 로 중복 제거 → ③ 한국어
// `[AI 중계]` 문장을 만들고 → ④ 골/카드 누적 스코어를 갱신한다.
//
// 12월 30일 본 앱 이식 시 갈아끼울 곳은 두 군데뿐:
//   1) 폴링 어댑터  : API-Sports `fixtures?live=all` 응답을 normalizeFixture /
//                     parseApiEvents 로 넘기면 끝 (mock_match.js 를 대체).
//   2) aiFormatter  : createCommentator({ aiFormatter }) 에 Gemini Flash 호출
//                     함수 하나만 끼우면 규칙 기반 문장이 LLM 문장으로 바뀐다.
//                     예) aiFormatter: async (ev, ctx, fallback) => {
//                           const r = await geminiFlash(`축구 캐스터처럼 한 문장: ${fallback}`);
//                           return r; }
// -----------------------------------------------------------------------------

export const ENGINE_VERSION = '1.0.0';

export const EVENT = Object.freeze({
  GOAL: 'Goal',
  CARD: 'Card',
  SUBST: 'Subst',
  VAR: 'Var',
  FLOW: 'FlowSummary',
  START: 'KickOff',
  HALF: 'HalfTime',
  FULL: 'FullTime',
});

// ---------------------------------------------------------------------------
// 1. 한국어 조사 헬퍼 (받침 유무)
// ---------------------------------------------------------------------------
export function hasBatchim(word) {
  const w = String(word || '').trim();
  if (!w) return false;
  const code = w.charCodeAt(w.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  // 숫자·영문으로 끝나면 받침 없음으로 처리 (예: FC서울 → 'ㄹ'은 한글이라 위에서 처리)
  return false;
}

// pair 예: '이가' → 받침 있으면 '이', 없으면 '가' / '을를' / '은는' / '과와'(받침 있으면 과)
export function withJosa(word, pair) {
  const w = String(word || '').trim();
  if (!w) return w;
  return w + (hasBatchim(w) ? pair[0] : pair[1]);
}

// ---------------------------------------------------------------------------
// 2. 이벤트 정규화 (API-Sports Football v3 events → 표준 이벤트)
// ---------------------------------------------------------------------------

// API-Sports detail 문자열을 내부 detail 코드로
const GOAL_DETAIL = {
  'normal goal': 'normal',
  'own goal': 'own',
  'penalty': 'penalty',
  'missed penalty': 'missed_penalty',
};
const CARD_DETAIL = {
  'yellow card': 'yellow',
  'second yellow card': 'second_yellow',
  'red card': 'red',
};
const VAR_DETAIL = {
  'goal cancelled': 'goal_cancelled',
  'goal confirmed': 'goal_confirmed',
  'penalty confirmed': 'penalty_confirmed',
  'penalty cancelled': 'penalty_cancelled',
};

function normalizeDetail(type, detail) {
  const d = String(detail || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (type === EVENT.GOAL) return GOAL_DETAIL[d] || 'normal';
  if (type === EVENT.CARD) return CARD_DETAIL[d] || 'yellow';
  if (type === EVENT.VAR) return VAR_DETAIL[d] || (d ? d.replace(/ /g, '_') : 'check');
  if (type === EVENT.SUBST) return 'substitution';
  return d || null;
}

function normalizeType(rawType) {
  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'goal') return EVENT.GOAL;
  if (t === 'card') return EVENT.CARD;
  if (t === 'subst' || t === 'substitution') return EVENT.SUBST;
  if (t === 'var') return EVENT.VAR;
  if (t === 'flowsummary' || t === 'flow') return EVENT.FLOW;
  if (t === 'kickoff' || t === 'start') return EVENT.START;
  if (t === 'halftime') return EVENT.HALF;
  if (t === 'fulltime') return EVENT.FULL;
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : EVENT.FLOW;
}

// 중복 판정 키: API-Sports events 에는 id 가 없을 수 있어 내용 기반으로 만든다.
export function eventKey(ev, fixtureId = '') {
  if (ev && ev.id) return String(ev.id);
  const time = ev && ev.time ? ev.time : {};
  const elapsed = ev && ev.minute != null ? ev.minute : time.elapsed;
  const extra = ev && ev.extra != null ? ev.extra : time.extra;
  const teamId = ev && ev.team && ev.team.id != null ? ev.team.id : ev.teamId;
  const player = ev && ev.player && typeof ev.player === 'object' ? ev.player.id || ev.player.name : ev && ev.player;
  const detail = ev && ev.detail ? ev.detail : '';
  return `${ev && ev.fixtureId ? ev.fixtureId : fixtureId}:${ev && ev.type}:${elapsed}${extra ? '+' + extra : ''}:${teamId || ''}:${player || ''}:${detail}`;
}

// API-Sports 원본 이벤트 객체 1개 → 표준 이벤트
export function normalizeApiEvent(raw, fixture = {}) {
  const fixtureId = fixture.fixtureId || fixture.fixture?.id || raw.fixtureId || '';
  const type = normalizeType(raw.type);
  const time = raw.time || {};
  const team = raw.team || {};
  const player = raw.player && typeof raw.player === 'object' ? raw.player.name : raw.player;
  const assist = raw.assist && typeof raw.assist === 'object' ? raw.assist.name : raw.assist;

  // 어느 팀인지 판정: 홈/원정 id 와 비교. 없으면 null.
  let side = raw.side || null;
  if (!side && team.id != null) {
    if (fixture.home?.id != null && String(team.id) === String(fixture.home.id)) side = 'home';
    else if (fixture.away?.id != null && String(team.id) === String(fixture.away.id)) side = 'away';
  }

  const ev = {
    id: raw.id ? String(raw.id) : '',
    fixtureId,
    type,
    detail: normalizeDetail(type, raw.detail),
    minute: raw.minute != null ? Number(raw.minute) : (time.elapsed != null ? Number(time.elapsed) : null),
    extra: raw.extra != null ? Number(raw.extra) : (time.extra != null ? Number(time.extra) : null),
    teamId: team.id != null ? team.id : (raw.teamId ?? null),
    teamName: raw.teamName || team.name || '',
    side,
    player: player || raw.playerName || '',
    assist: assist || raw.assistName || '',
    comments: raw.comments || null,
    // FlowSummary 확장 필드
    fromMinute: raw.fromMinute ?? null,
    toMinute: raw.toMinute ?? null,
    stats: raw.stats || null,
  };
  if (!ev.id) ev.id = eventKey(ev, fixtureId);
  return ev;
}

// fixtures/events 배열 전체 → 표준 이벤트 배열
export function parseApiEvents(rawEvents, fixture = {}) {
  if (!Array.isArray(rawEvents)) return [];
  return rawEvents.map((raw) => normalizeApiEvent(raw, fixture));
}

// API-Sports `fixtures?live=all` / `fixtures?id=` 응답의 한 경기 → 화면용 메타
export function normalizeFixture(rawFixture) {
  const f = rawFixture.fixture || rawFixture;
  const teams = rawFixture.teams || {};
  const goals = rawFixture.goals || {};
  const league = rawFixture.league || {};
  return {
    fixtureId: f.id,
    date: f.date || null,
    status: f.status?.short || (f.status?.elapsed != null ? 'L' : 'NS'),
    elapsed: f.status?.elapsed ?? null,
    league: league.name ? `${league.name}${league.round ? ' · ' + String(league.round).replace(/^Regular Season\s*-?\s*/i, '') : ''}` : '',
    venue: f.venue?.name || '',
    home: { id: teams.home?.id, name: teams.home?.name || '홈팀', logo: teams.home?.logo || '' },
    away: { id: teams.away?.id, name: teams.away?.name || '원정팀', logo: teams.away?.logo || '' },
    score: { home: goals.home ?? 0, away: goals.away ?? 0 },
  };
}

// ---------------------------------------------------------------------------
// 3. 중복 이벤트 제거 — 같은 골/카드가 폴링마다 다시 와도 한 번만 출력
// ---------------------------------------------------------------------------
export class EventDeduplicator {
  constructor(initial = []) {
    this.seenEventIds = new Set(initial);
  }
  has(ev) {
    return this.seenEventIds.has(typeof ev === 'string' ? ev : ev.id);
  }
  isNew(ev) {
    const key = typeof ev === 'string' ? ev : ev.id;
    if (!key || this.seenEventIds.has(key)) return false;
    this.seenEventIds.add(key);
    return true;
  }
  // 배열에서 처음 보는 것만 통과시킨다
  filter(events) {
    const out = [];
    for (const ev of events || []) if (this.isNew(ev)) out.push(ev);
    return out;
  }
  get size() {
    return this.seenEventIds.size;
  }
  reset() {
    this.seenEventIds.clear();
  }
}

// ---------------------------------------------------------------------------
// 4. 스코어 반영
// ---------------------------------------------------------------------------
export function createScore() {
  return { home: 0, away: 0 };
}

// 골 이벤트만 스코어에 반영한다 (VAR 취소·실축은 앱에서 별도 처리).
// 반환: 스코어가 바뀌었으면 true
export function applyGoalToScore(ev, score) {
  if (ev.type !== EVENT.GOAL) return false;
  if (ev.detail === 'missed_penalty') return false;
  if (ev.side !== 'home' && ev.side !== 'away') return false;
  if (ev.detail === 'own') {
    // 자책골은 반대 팀 득점
    score[ev.side === 'home' ? 'away' : 'home'] += 1;
  } else {
    score[ev.side] += 1;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 5. [AI 중계] 한국어 캐스터 문장 생성기 (무료 · 규칙 기반 기본 모드)
// ---------------------------------------------------------------------------
function hashString(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function pick(arr, seed) {
  return arr[hashString(seed) % arr.length];
}

export function minuteLabel(ev) {
  if (ev.minute == null) return '';
  return `${ev.minute}${ev.extra ? '+' + ev.extra : ''}'`;
}

/**
 * 규칙 기반 한국어 중계 문장. 모든 종류(골 일반/자책/PK/실축, 어시스트, 경고/퇴장,
 * 교체, VAR 취소/확정, 무득점 흐름 요약, 시작/전·후반 종료)를 문장으로 만든다.
 * @param {object} ev 정규화 이벤트
 * @param {object} ctx { scoreText, home, away, homeShort, awayShort, league }
 */
export function templateCommentary(ev, ctx = {}) {
  const min = minuteLabel(ev);
  const team = ev.teamName || (ev.side === 'home' ? ctx.home : ev.side === 'away' ? ctx.away : '') || '';
  const player = ev.player || '선수';
  const assist = ev.assist || '';
  const home = ctx.home || '홈팀';
  const away = ctx.away || '원정팀';
  const homeShort = ctx.homeShort || home;
  const awayShort = ctx.awayShort || away;
  const scoreText = ctx.scoreText || '';
  const seed = ev.id || `${ev.type}:${min}:${player}`;

  switch (ev.type) {
    case EVENT.GOAL: {
      if (ev.detail === 'own') {
        return `${min} 아쉬운 자책골입니다. ${team} ${player}의 몸에 맞고 공이 골문 안으로 들어갔습니다.${scoreText ? ` ${scoreText}.` : ''}`;
      }
      if (ev.detail === 'penalty') {
        return pick(
          [
            `${min} 페널티킥! ${player}, 골키퍼와 반대 방향으로 침착하게 밀어 넣습니다.${scoreText ? ` ${scoreText}.` : ''}`,
            `${min} 페널티킥 성공! ${player}의 왼발이 골망 구석을 정확히 찌릅니다.${scoreText ? ` ${scoreText}.` : ''}`,
          ],
          seed
        );
      }
      if (ev.detail === 'missed_penalty') {
        return pick(
          [
            `${min} 페널티킥 실축! ${player}의 슈팅이 골문을 벗어납니다. ${withJosa(team, '이가')} 아쉽게 기회를 놓칩니다.`,
            `${min} 페널티킥이 막혔습니다! ${player}, 키커의 선택이 읽혔습니다.`,
          ],
          seed
        );
      }
      if (assist) {
        return pick(
          [
            `골! ${min} ${player}, ${assist}의 패스를 받아 침착하게 골망을 흔듭니다.${scoreText ? ` ${scoreText}.` : ''}`,
            `골! ${min} ${assist}의 날카로운 전달, ${player}가 첫 터치로 마무리합니다.${scoreText ? ` ${scoreText}.` : ''}`,
            `골!! ${min} ${player}가 ${assist}와의 연결로 수비 사이를 갈랐습니다.${scoreText ? ` ${scoreText}.` : ''}`,
          ],
          seed
        );
      }
      return pick(
        [
          `골! ${min} ${player}, 단독 돌파 후 강한 슈팅이 골망을 흔듭니다.${scoreText ? ` ${scoreText}.` : ''}`,
          `골!! ${min} ${withJosa(team, '이가')} ${player}의 한 방으로 앞서갑니다.${scoreText ? ` ${scoreText}.` : ''}`,
          `골! ${min} ${player}가 페널티박스 안에서 각도 높은 슈팅을 꽂습니다.${scoreText ? ` ${scoreText}.` : ''}`,
        ],
        seed
      );
    }
    case EVENT.CARD: {
      if (ev.detail === 'second_yellow') {
        return `${min} 경고 누적! ${player}가 두 번째 옐로카드를 받고 퇴장입니다. ${withJosa(team, '이가')} 수적 열세에 놓입니다.`;
      }
      if (ev.detail === 'red') {
        return pick(
          [
            `${min} 다이렉트 레드카드! ${player}, 경기장을 떠납니다. ${withJosa(team, '이가')} 한 명이 줄었습니다.`,
            `${min} 퇴장! ${player}의 거친 태클에 주심이 바로 레드카드를 꺼냅니다.`,
          ],
          seed
        );
      }
      return pick(
        [
          `${min} 경고. ${withJosa(team, '이가')} ${player}에게 옐로카드가 나옵니다.`,
          `${min} 옐로카드! ${player}, 견제가 늦었습니다. 주심이 경고를 줍니다.`,
        ],
        seed
      );
    }
    case EVENT.SUBST: {
      return pick(
        [
          `${min} ${team} 교체 카드. ${player} 투입, ${assist} 아웃입니다.`,
          `${min} ${withJosa(team, '이가')} ${withJosa(player, '을를')} 넣으며 흐름 전환을 노립니다. ${assist}와 교대입니다.`,
        ],
        seed
      );
    }
    case EVENT.VAR: {
      if (ev.detail === 'goal_cancelled') {
        return `${min} VAR 판독 결과 득점이 취소됩니다. ${withJosa(team, '이가')} 골을 무효 처리했고, 경기는 그대로 이어집니다.`;
      }
      if (ev.detail === 'goal_confirmed') {
        return `${min} VAR 판독 끝에 득점이 인정됩니다. ${withJosa(team, '이가')} 골, 그대로 유효합니다.`;
      }
      if (ev.detail === 'penalty_confirmed') {
        return `${min} VAR 체크 후 페널티킥이 선언됩니다. ${withJosa(team, '이가')} 기회를 잡습니다.`;
      }
      if (ev.detail === 'penalty_cancelled') {
        return `${min} VAR 체크 결과 페널티킥 선언이 취소됩니다.`;
      }
      return `${min} VAR 체크가 진행 중입니다. 현장 주심과 영상 판독실이 소통하고 있습니다.`;
    }
    case EVENT.FLOW: {
      const s = ev.stats || {};
      const pos = s.possession || { home: 50, away: 50 };
      const shots = s.shots || { home: 0, away: 0 };
      const sot = s.shotsOnGoal || { home: 0, away: 0 };
      const from = ev.fromMinute != null ? ev.fromMinute : Math.max(0, (ev.minute || 0) - 8);
      const to = ev.toMinute != null ? ev.toMinute : ev.minute || 0;
      const diff = pos.home - pos.away;
      let lead = '';
      if (diff >= 5) lead = `${withJosa(homeShort, '이가')} 공을 더 오래 잡으며 주도권을 쥐고 있습니다.`;
      else if (diff <= -5) lead = `${withJosa(awayShort, '이가')} 점유율을 높이며 반격을 이어갑니다.`;
      else lead = '양 팀이 팽팽하게 맞서는 구간입니다.';
      const shotNote =
        sot.home + sot.away === 0
          ? '아직 유효슈팅은 나오지 않았습니다.'
          : `유효슈팅은 ${sot.home} 대 ${sot.away}입니다.`;
      return `${min} ${from}~${to}분 흐름을 정리합니다. 점유율 ${homeShort} ${pos.home}% 대 ${pos.away}% ${awayShort}, 슈팅 ${shots.home} 대 ${shots.away}. ${shotNote} ${lead}`;
    }
    case EVENT.START: {
      if (ev.detail === 'second_half') {
        return `후반 시작! ${withJosa(home, '과와')} ${away}, ${scoreText ? scoreText + '에서' : '같은 스코어에서'} 후반전이 시작됩니다.`;
      }
      return `킥오프! ${withJosa(home, '과와')} ${away}의 ${ctx.league || '경기'}가 시작됐습니다.`;
    }
    case EVENT.HALF:
      return `전반 종료! ${scoreText ? scoreText + '로 전반을 마칩니다.' : '전반을 마칩니다.'} 후반 시작까지 잠시 쉬어갑니다.`;
    case EVENT.FULL: {
      const base = `경기 종료! ${scoreText ? scoreText + '.' : ''}`;
      if (ctx.winnerName) return `${base} ${withJosa(ctx.winnerName, '이가')} 승리를 가져갑니다.`;
      if (ctx.isDraw) return `${base} 양 팀 승점 1점씩을 나눠 가집니다.`;
      return base;
    }
    default:
      return `${min} ${team ? team + ' ' : ''}${ev.type} 이벤트가 기록됐습니다.`;
  }
}

/**
 * 캐스터 생성기.
 * @param {object} options
 * @param {Function} [options.aiFormatter] (ev, ctx, fallback) => string | Promise<string>
 *   실전에서 Gemini Flash 등 LLM 으로 바꿀 때 끼우는 콜백. 실패하면 fallback 사용.
 * @returns {{ format: Function, templateCommentary: Function }}
 *   format() 은 { text, source } 또는 그 Promise 를 돌려준다. source: 'rules' | 'ai' | 'fallback'
 */
export function createCommentator(options = {}) {
  const aiFormatter = typeof options.aiFormatter === 'function' ? options.aiFormatter : null;

  function format(ev, ctx = {}) {
    const fallback = templateCommentary(ev, ctx);
    if (!aiFormatter) return { text: fallback, source: 'rules' };
    try {
      const result = aiFormatter(ev, ctx, fallback);
      if (result && typeof result.then === 'function') {
        return result.then(
          (text) => (typeof text === 'string' && text.trim() ? { text: text.trim(), source: 'ai' } : { text: fallback, source: 'fallback' }),
          () => ({ text: fallback, source: 'fallback' })
        );
      }
      if (typeof result === 'string' && result.trim()) return { text: result.trim(), source: 'ai' };
      return { text: fallback, source: 'fallback' };
    } catch (err) {
      return { text: fallback, source: 'fallback' };
    }
  }

  return { format, templateCommentary };
}

// 골 시스템 알림 문구: "64' 인천 골! 2 : 1"
export function goalNotice(ev, score, meta = {}) {
  const short = ev.side === 'home' ? meta.homeShort || '홈' : meta.awayShort || '원정';
  return `${minuteLabel(ev)} ${short} 골! ${score.home} : ${score.away}`;
}

// 최신 골 티커: "64' 무고사 (도움 제르소)"
export function goalTicker(ev) {
  const min = minuteLabel(ev);
  if (ev.detail === 'own') return `${min} ${ev.player || '선수'} (자책골)`;
  if (ev.detail === 'penalty') return `${min} ${ev.player || '선수'} (페널티킥)`;
  return ev.assist ? `${min} ${ev.player || '선수'} (도움 ${ev.assist})` : `${min} ${ev.player || '선수'}`;
}

// 타임라인 한 줄 라벨
export function timelineLabel(ev) {
  const min = minuteLabel(ev);
  const p = ev.player || '선수';
  const a = ev.assist || '';
  switch (ev.type) {
    case EVENT.GOAL:
      if (ev.detail === 'own') return { minute: min, icon: '⚽', text: `자책골 · ${p}`, kind: 'goal' };
      if (ev.detail === 'penalty') return { minute: min, icon: '⚽', text: `페널티킥 골 · ${p}`, kind: 'goal' };
      if (ev.detail === 'missed_penalty') return { minute: min, icon: '✕', text: `페널티킥 실축 · ${p}`, kind: 'goal' };
      return { minute: min, icon: '⚽', text: a ? `골 · ${p} (도움 ${a})` : `골 · ${p}`, kind: 'goal' };
    case EVENT.CARD:
      if (ev.detail === 'second_yellow') return { minute: min, icon: '▮', text: `경고 누적 퇴장 · ${p}`, kind: 'red' };
      if (ev.detail === 'red') return { minute: min, icon: '▮', text: `퇴장 · ${p}`, kind: 'red' };
      return { minute: min, icon: '▮', text: `경고 · ${p}`, kind: 'yellow' };
    case EVENT.SUBST:
      return { minute: min, icon: '⇄', text: a ? `교체 · ${p} IN / ${a} OUT` : `교체 · ${p}`, kind: 'subst' };
    case EVENT.VAR: {
      const map = {
        goal_cancelled: '득점 취소',
        goal_confirmed: '득점 인정',
        penalty_confirmed: '페널티킥 선언',
        penalty_cancelled: '페널티킥 취소',
      };
      return { minute: min, icon: 'VAR', text: `VAR · ${map[ev.detail] || '체크'}${p && ev.detail !== 'check' ? ' · ' + p : ''}`, kind: 'var' };
    }
    case EVENT.FLOW:
      return { minute: min, icon: '≋', text: '무득점 구간 흐름 요약', kind: 'flow' };
    case EVENT.START:
      return { minute: min, icon: '▶', text: ev.detail === 'second_half' ? '후반 시작' : '경기 시작', kind: 'system' };
    case EVENT.HALF:
      return { minute: min, icon: '■', text: '전반 종료', kind: 'system' };
    case EVENT.FULL:
      return { minute: min, icon: '■', text: '경기 종료', kind: 'system' };
    default:
      return { minute: min, icon: '•', text: ev.type, kind: 'system' };
  }
}

// ---------------------------------------------------------------------------
// 6. 응원톡 안전 필터 (금칙어 마스킹 + 링크 차단)
//    Google Play UGC 정책 대응: 채팅 입력 시 자동 필터, 신고/차단은 UI 담당.
// ---------------------------------------------------------------------------
export const DEFAULT_BANNED_WORDS = [
  '시발', '씨발', 'ㅅㅂ', 'ㅆㅂ', '병신', '개새끼', '좆', '지랄', '미친놈', '꺼져', '닥쳐', '죽어라',
  'fuck', 'shit', 'bitch', 'asshole',
];

const URL_PATTERN = /(https?:\/\/|www\.|(?:[a-z0-9-]+\.)+(?:com|net|org|kr|io|ly|me|app|xyz|cc|gg|link|shop)(?:\/|\b)|bit\.ly|t\.me\/|openkakao|open\.kakao)/i;

// 욕설은 같은 길이의 * 로 가리고, 링크가 있으면 전송 자체를 막는다.
export function filterChatMessage(raw, options = {}) {
  const banned = options.bannedWords || DEFAULT_BANNED_WORDS;
  let text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, reason: 'empty', clean: '', masked: false };
  const maxLen = options.maxLength || 200;
  if (text.length > maxLen) text = text.slice(0, maxLen);
  if (URL_PATTERN.test(text)) return { ok: false, reason: 'url', clean: text, masked: false };

  let masked = false;
  for (const word of banned) {
    if (!word) continue;
    const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (re.test(text)) {
      masked = true;
      text = text.replace(re, (m) => '*'.repeat(m.length));
    }
  }
  return { ok: true, reason: masked ? 'profanity_masked' : null, clean: text, masked };
}

export default {
  ENGINE_VERSION,
  EVENT,
  hasBatchim,
  withJosa,
  eventKey,
  normalizeApiEvent,
  parseApiEvents,
  normalizeFixture,
  EventDeduplicator,
  createScore,
  applyGoalToScore,
  minuteLabel,
  templateCommentary,
  createCommentator,
  goalNotice,
  goalTicker,
  timelineLabel,
  filterChatMessage,
  DEFAULT_BANNED_WORDS,
};
