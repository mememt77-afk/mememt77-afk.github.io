// TEAMLOOK SPORTS — v3.0.0 데이터 엔진 (팬 100 · 팬클럽 TOP 100 · AI 경기 분석 · 승부 예상 데모 데이터)
// 순수 데이터·계산만 담당한다 (DOM·localStorage 접근 없음).
// 모든 값은 경기 ID·회원 이름 해시 시드(mulberry32)로 결정적으로 만들어진다.
import { TEAMS } from './data_source.js';

export const V3_VERSION = '3.1.4';

// 받침 유무 판별 (조사 '이/가' 등) — 숫자·영문 약자 포함
function hasBatchim(word) {
  const w = String(word || '').trim();
  if (!w) return false;
  const code = w.charCodeAt(w.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (code >= 48 && code <= 57) return [1, 1, 0, 1, 0, 0, 1, 1, 1, 0][code - 48] === 1;
  if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return 'LMNR'.includes(String.fromCharCode(code).toUpperCase());
  return false;
}
export function withJosa(word, pair) {
  const w = String(word || '').trim();
  if (!w) return w;
  return w + (hasBatchim(w) ? pair[0] : pair[1]);
}

export function v3Hash(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a) {
  let t = a >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// -----------------------------------------------------------------------------
// 1. 스팸 / 외부 링크 자동 차단 (응원톡 · 예상 이유 공통)
//    http · www · kakao · open.kakao · t.me · 텔레그램 · 전화번호 · 픽판매 · 리딩방 · 유료픽
// -----------------------------------------------------------------------------
const SPAM_RULES = [
  { reason: 'link', re: /https?:\/\//i },
  { reason: 'link', re: /www\./i },
  { reason: 'link', re: /open\.kakao/i },
  { reason: 'link', re: /kakao|카카오|카톡/i },
  { reason: 'link', re: /(?:^|[^a-z0-9])t\.me(?:\/|\b)/i },
  { reason: 'link', re: /텔레그램|telegram/i },
  { reason: 'phone', re: /(?:^|[^\d])(?:\+?82[-\s]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?:[^\d]|$)/ },
  { reason: 'phone', re: /(?:^|[^\d])0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4}(?:[^\d]|$)/ },
  { reason: 'ad', re: /픽\s*판매|픽판매|유료\s*픽|유료픽|리딩\s*방|리딩방|수익\s*보장|현금\s*지급|상품권/i },
  { reason: 'link', re: /[a-z0-9-]+\.(?:com|net|co\.kr|kr|io|me|xyz|shop)(?:[\/\s]|$)/i },
];
export const SPAM_REASON_TEXT = {
  link: '링크·광고성 문구는 올릴 수 없어요',
  phone: '전화번호가 포함된 글은 올릴 수 없어요',
  ad: '픽 판매·리딩방 홍보 문구는 올릴 수 없어요',
};
export function spamCheck(text) {
  const t = String(text ?? '').trim();
  for (const rule of SPAM_RULES) {
    if (rule.re.test(t)) return { ok: false, reason: rule.reason, message: SPAM_REASON_TEXT[rule.reason] };
  }
  return { ok: true, reason: null, message: '' };
}

// -----------------------------------------------------------------------------
// 2. 리그 필터 칩 (전체 · K리그1 · EPL · KBL · NBA · KBO · V리그)
// -----------------------------------------------------------------------------
export const LEAGUE_CHIPS = [
  { id: 'all', label: '전체' },
  { id: 'kleague1', label: 'K리그1' },
  { id: 'epl', label: 'EPL' },
  { id: 'kbl', label: 'KBL' },
  { id: 'nba', label: 'NBA' },
  { id: 'kbo', label: 'KBO' },
  { id: 'vleague', label: 'V리그' },
];
export function chipLeague(leagueId) {
  const l = String(leagueId || '');
  if (l === 'kleague1') return 'kleague1';
  if (l === 'epl') return 'epl';
  if (l === 'kbl' || l === 'wkbl') return 'kbl';
  if (l === 'nba') return 'nba';
  if (l === 'kbo') return 'kbo';
  if (l === 'vleague_m' || l === 'vleague_w') return 'vleague';
  return 'other';
}
const CHIP_LABEL = { kleague1: 'K리그1', epl: 'EPL', kbl: 'KBL', nba: 'NBA', kbo: 'KBO', vleague: 'V리그', other: '스포츠' };

// -----------------------------------------------------------------------------
// 3. 팬 100명 (디자인 시안의 대표 팬 + 경기방 응원톡에 실제 등장하는 회원 93명)
// -----------------------------------------------------------------------------
const PALETTE = ['#1B3B6F', '#C8102E', '#0B7A4B', '#B7791F', '#5B4B8A', '#1E5AA8', '#C99500', '#B23A48', '#2E7BB5', '#8A1E2D'];
const TOP_FANS = [
  { name: '인천직관러', fans: 1284, hitRate: 74, streak: 4, games: 42, recent10: ['w', 'w', 'w', 'w', 'l', 'w', 'w', 'l', 'w', 'l'], leagueId: 'kleague1', teamId: 'incheon', title: 'K리그1 전문 팬' },
  { name: '전술분석김', fans: 1042, hitRate: 68, streak: 2, games: 55, recent10: ['w', 'w', 'w', 'w', 'l', 'w', 'w', 'l', 'w', 'l'], leagueId: 'kleague1', teamId: 'fcseoul', title: 'K리그1 · 전술 분석' },
  { name: '잠실야구왕', fans: 918, hitRate: 71, streak: 3, games: 48, recent10: ['w', 'w', 'l', 'w', 'w', 'w', 'l', 'w', 'l', 'w'], leagueId: 'kbo', teamId: 'lg', title: 'KBO 전문 팬' },
  { name: '농구천재', fans: 812, hitRate: 66, streak: 3, games: 36, recent10: ['w', 'w', 'w', 'l', 'w', 'l', 'w', 'w', 'l', 'w'], leagueId: 'kbl', teamId: 'seoul-sk', title: 'KBL 전문 팬' },
  { name: '유럽축덕', fans: 756, hitRate: 69, streak: 1, games: 44, recent10: ['w', 'w', 'l', 'w', 'l', 'w', 'w', 'l', 'w', 'w'], leagueId: 'epl', teamId: 'arsenal', title: 'EPL 전문 팬' },
  { name: '배구여신', fans: 690, hitRate: 70, streak: 4, games: 30, recent10: ['w', 'w', 'w', 'w', 'l', 'w', 'w', 'w', 'l', 'w'], leagueId: 'vleague_w', teamId: 'heungkuk', title: 'V리그 전문 팬' },
  { name: 'NBA행성', fans: 640, hitRate: 67, streak: 2, games: 38, recent10: ['w', 'l', 'w', 'w', 'l', 'w', 'w', 'l', 'w', 'w'], leagueId: 'nba', teamId: 'nba-lal', title: 'NBA 전문 팬' },
];
// 응원톡 회원이 93명보다 적게 잡힐 때 100명을 채우는 보충 이름
const FAN_PAD = ['원정대장', '퇴근후직관', '주말스포츠', '골대앞청춘', '전술노트', '응원봉장인', '직관러버', '하프타임커피', '막판역전', '승부사기질', '벤치워머', '스코어보드', '라인업덕후', '경기장간식', '응원가장인', '체육관앞줄', '홈코트직관', '원정버스', '새벽축구', '주말야구', '불금배구', '마지막타석', '연장전의밤', '그라운드의시'];

function makeRecent10(rng, hitRate, allowDraw) {
  const out = [];
  let wins = 0;
  for (let i = 0; i < 10; i++) {
    const r = rng();
    if (r < hitRate / 100) {
      out.push('w');
      wins += 1;
    } else if (allowDraw && rng() < 0.18) {
      out.push('d');
    } else {
      out.push('l');
    }
  }
  // 최소 3승·3패 보정 (적중률 구간에 맞게)
  if (wins < 3) { for (let i = 0; i < 10 && wins < 3; i++) if (out[i] !== 'w') { out[i] = 'w'; wins += 1; } }
  if (wins > 8) { let ex = wins - 8; for (let i = 0; i < 10 && ex > 0; i++) if (out[i] === 'w') { out[i] = 'l'; ex -= 1; } }
  return out;
}

export function recentRecord(fan) {
  const arr = (fan && fan.recent10) || [];
  const w = arr.filter((x) => x === 'w').length;
  const d = arr.filter((x) => x === 'd').length;
  const l = arr.length - w - d;
  return { w, d, l };
}
export function recentRecordText(fan) {
  const r = recentRecord(fan);
  return `${r.w}승${r.d ? ` ${r.d}무` : ''} ${r.l}패`;
}

export function buildFans(matches = []) {
  const seen = new Map();
  for (const m of matches) {
    const add = (name, side) => {
      if (!name || seen.has(name)) return;
      seen.set(name, { matchId: m.id, sport: m.sport, leagueId: m.leagueId, side: side || null, homeId: m.homeId, awayId: m.awayId });
    };
    if (m.live && Array.isArray(m.live.fans)) m.live.fans.forEach((f) => add(f.user, f.side));
    const chat = (m.preview && m.preview.chat) || (m.result && m.result.chat) || [];
    chat.forEach((c) => add(c[0], c[1]));
  }
  const fans = [];
  TOP_FANS.forEach((t, i) => {
    fans.push({
      id: `fan-${String(i + 1).padStart(3, '0')}`,
      name: t.name,
      initial: t.name.charAt(0),
      color: t.color || PALETTE[i % PALETTE.length],
      fans: t.fans,
      hitRate: t.hitRate,
      games: t.games,
      wins: Math.round((t.games * t.hitRate) / 100),
      streak: t.streak,
      recent10: t.recent10.slice(),
      leagueId: t.leagueId,
      chip: chipLeague(t.leagueId),
      teamId: t.teamId,
      title: t.title,
      top: true,
    });
  });
  for (const [name, ctx] of seen.entries()) {
    if (fans.length >= 100) break;
    if (fans.some((f) => f.name === name)) continue;
    const rng = mulberry32(v3Hash('fan|' + name));
    const fansN = 40 + Math.floor(rng() * 560);
    const hitRate = 46 + Math.floor(rng() * 26);
    const games = 18 + Math.floor(rng() * 40);
    const streak = Math.floor(rng() * 7);
    const recent10 = makeRecent10(rng, hitRate, ctx.sport === 'football');
    const teamId = ctx.side === 'away' ? ctx.awayId : ctx.homeId;
    const team = TEAMS[teamId];
    const chip = chipLeague(ctx.leagueId);
    fans.push({
      id: `fan-${String(fans.length + 1).padStart(3, '0')}`,
      name,
      initial: name.charAt(0),
      color: PALETTE[v3Hash(name) % PALETTE.length],
      fans: fansN,
      hitRate,
      games,
      wins: Math.round((games * hitRate) / 100),
      streak,
      recent10,
      leagueId: ctx.leagueId,
      chip,
      teamId,
      title: `${CHIP_LABEL[chip] || '종목'} · ${team ? team.short : '스포츠'} 팬`,
    });
  }
  for (const name of FAN_PAD) {
    if (fans.length >= 100) break;
    if (fans.some((f) => f.name === name)) continue;
    const rng = mulberry32(v3Hash('fan|' + name));
    const hitRate = 48 + Math.floor(rng() * 22);
    fans.push({
      id: `fan-${String(fans.length + 1).padStart(3, '0')}`,
      name,
      initial: name.charAt(0),
      color: PALETTE[v3Hash(name) % PALETTE.length],
      fans: 35 + Math.floor(rng() * 300),
      hitRate,
      games: 16 + Math.floor(rng() * 30),
      wins: 0,
      streak: Math.floor(rng() * 5),
      recent10: makeRecent10(rng, hitRate, false),
      leagueId: 'kleague1',
      chip: 'kleague1',
      teamId: 'incheon',
      title: 'K리그1 팬',
    });
  }
  return fans.slice(0, 100).map((f) => ({ ...f, wins: f.wins || Math.round((f.games * f.hitRate) / 100) }));
}

export function fanByName(fans, name) {
  return fans.find((f) => f.name === name) || null;
}
export function fanById(fans, id) {
  return fans.find((f) => f.id === id) || null;
}
// 응원톡 작성자 이름 → 팬 프로필 (100명 안에 없으면 이름 해시로 고정 프로필 생성)
export function fanForUser(fans, name) {
  const found = fanByName(fans, name);
  if (found) return found;
  const rng = mulberry32(v3Hash('user|' + name));
  const hitRate = 46 + Math.floor(rng() * 24);
  return {
    id: `u-${v3Hash(name).toString(36)}`,
    name,
    initial: String(name || '?').charAt(0),
    color: PALETTE[v3Hash(name) % PALETTE.length],
    fans: 25 + Math.floor(rng() * 200),
    hitRate,
    games: 15 + Math.floor(rng() * 30),
    wins: 0,
    streak: Math.floor(rng() * 5),
    recent10: makeRecent10(rng, hitRate, false),
    leagueId: 'kleague1',
    chip: 'kleague1',
    teamId: '',
    title: '스포츠 팬',
  };
}

// -----------------------------------------------------------------------------
// 4. 회원 팬클럽 TOP 100 (v3.0.1 — 팀 팬클럽 → 분석률·적중률 높은 '회원' 개인 팬클럽)
//    기존 100명 회원(buildFans)을 그대로 재사용한다: 회원 1명 = 개인 팬클럽 1개(이름 중복 0)
// -----------------------------------------------------------------------------
export function buildClubs(matches = []) {
  const fans = buildFans(matches);
  return fans.slice(0, 100).map((f, i) => {
    const rng = mulberry32(v3Hash('club|' + f.id));
    const weeklyScore = Math.floor((f.fans || 0) * (0.35 + rng() * 0.75)) + f.hitRate * 3 + f.streak * 12;
    return {
      id: `club-${String(i + 1).padStart(3, '0')}`,
      fanId: f.id,
      fanName: f.name,
      name: `${f.name} 팬클럽`,
      initial: f.initial,
      color: f.color,
      chip: f.chip,
      leagueId: f.leagueId,
      teamId: f.teamId,
      hitRate: f.hitRate,
      streak: f.streak,
      games: f.games,
      members: f.fans, // 팬 N명
      weeklyScore,
    };
  });
}

// -----------------------------------------------------------------------------
// 5. 승부 예상 (점수 · 선택지 · 이유 문구 · 채점)
// -----------------------------------------------------------------------------
export function outcomeOfScore(sport, h, a) {
  if (h === a) return sport === 'football' ? 'draw' : 'home';
  return h > a ? 'home' : 'away';
}
export function gradePick(sport, pick, h, a) {
  if (h == null || a == null) return null;
  return outcomeOfScore(sport, h, a) === pick ? 'hit' : 'miss';
}
export function pickLabel(pick, homeShort, awayShort) {
  return pick === 'home' ? `${homeShort} 승` : pick === 'away' ? `${awayShort} 승` : '무승부';
}
export function makeScore(sport, pick, rng) {
  if (sport === 'football') {
    if (pick === 'draw') {
      const v = Math.floor(rng() * 3);
      return { h: v, a: v };
    }
    const w = 1 + Math.floor(rng() * 3);
    const l = Math.floor(rng() * w);
    return pick === 'home' ? { h: w, a: l } : { h: l, a: w };
  }
  if (sport === 'basketball') {
    const w = 82 + Math.floor(rng() * 40);
    const l = w - (2 + Math.floor(rng() * 12));
    return pick === 'home' ? { h: w, a: l } : { h: l, a: w };
  }
  if (sport === 'volleyball') {
    const l = Math.floor(rng() * 3);
    return pick === 'home' ? { h: 3, a: l } : { h: l, a: 3 };
  }
  const w = 3 + Math.floor(rng() * 8);
  const l = Math.floor(rng() * w);
  return pick === 'home' ? { h: w, a: l } : { h: l, a: w };
}
export function predictionReason(sport, pick, homeShort, awayShort, rng) {
  const H = homeShort;
  const A = awayShort;
  const bank = {
    football: {
      home: [`홈 이점 살아난 ${H}, 측면 공격이 살아나면 충분히 이긴다`, `최근 흐름은 ${withJosa(H, '이가')} 앞선다. 후반 체력에서도 우위`, `${A} 원정 득점력이 떨어져 ${H} 쪽이 앞선다`, `중원 싸움에서 ${withJosa(H, '이가')} 밀리지 않으면 주도권 가져간다`, `${H} 세트피스 집중력이 한 골을 만든다`],
      draw: [`전력이 비슷해 한 골 승부, 무승부 가능성 높다`, `서로 수비가 단단해 팽팽한 경기 예상`, `홈·원정 차이가 크지 않아 무승부 쪽으로 본다`],
      away: [`${A} 수비 조직력이 단단해 원정에서도 해볼 만하다`, `${H} 수비 불안이 겹치면 ${withJosa(A, '이가')} 잡는다`, `${A} 역습 속도가 좋아 원정 승 쪽으로 본다`, `${A} 중원 패스 전개가 ${H}보다 낫다`],
    },
    basketball: {
      home: [`${H} 리바운드 우위와 홈 코트 이점을 봤다`, `${H} 외곽슛이 터지면 주도권을 잡는다`, `${H} 골밑 득점력이 꾸준하다`],
      draw: [`접전 끝 한 골 차 승부`],
      away: [`${A} 속공 전개가 빠르다`, `${A} 수비 로테이션이 ${H} 공격을 막는다`, `${A} 3점슛 성공률이 높아 원정 승 가능`],
    },
    volleyball: {
      home: [`${H} 홈 코트 서브·블로킹 우위`, `${H} 리시브 안정감이 세트를 가져온다`, `${H} 공격 성공률이 앞선다`],
      draw: [`풀세트 접전 예상`],
      away: [`${A} 블로킹 높이가 ${H} 공격을 막는다`, `${A} 서브 에이스로 흐름을 바꾼다`, `${A} 세트 운영이 노련하다`],
    },
    baseball: {
      home: [`${H} 홈 선발과 불펜 안정감`, `${H} 중심 타선 흐름이 좋다`, `${H} 홈 경기 득점권 타율이 높다`],
      draw: [`연장 승부 가능성`],
      away: [`${A} 선발 투수 구위가 좋다`, `${A} 장타력이 ${H} 마운드를 공략한다`, `${A} 불펜이 최근 안정적이다`],
    },
  };
  const arr = (bank[sport] && bank[sport][pick]) || bank.football[pick];
  return arr[Math.floor(rng() * arr.length)];
}

export function buildPredictions(m, fans) {
  const rng = mulberry32(v3Hash('pred|' + m.id));
  const hShort = (TEAMS[m.homeId] && TEAMS[m.homeId].short) || m.homeId || '홈';
  const aShort = (TEAMS[m.awayId] && TEAMS[m.awayId].short) || m.awayId || '원정';
  const pool = fans.slice();
  const out = [];
  const take = (wantName) => {
    const i = pool.findIndex((f) => f.name === wantName);
    return i >= 0 ? pool.splice(i, 1)[0] : null;
  };
  if (m.homeId === 'incheon' || m.awayId === 'incheon') {
    const f = take('인천직관러');
    if (f) out.push(f);
  }
  if (m.homeId === 'fcseoul' || m.awayId === 'fcseoul') {
    const f = take('전술분석김');
    if (f) out.push(f);
  }
  while (out.length < 10 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  const hasDraw = m.sport === 'football';
  return out.map((fan, i) => {
    let pick;
    if (i === 0) pick = 'home';
    else if (i === 1) pick = hasDraw ? 'draw' : 'away';
    else {
      const r = rng();
      if (hasDraw && r > 0.8) pick = 'draw';
      else if (r < 0.56) pick = 'home';
      else pick = 'away';
    }
    const sc = makeScore(m.sport, pick, rng);
    return {
      id: `pred-${m.id}-${fan.id}`,
      fanId: fan.id,
      pick,
      h: sc.h,
      a: sc.a,
      reason: predictionReason(m.sport, pick, hShort, aShort, rng),
      likes: 8 + Math.floor(rng() * 110),
      minutesAgo: 4 + i * 9 + Math.floor(rng() * 20),
    };
  });
}

// 팬 프로필 최근 예상 기록 (진행중 1건 + 적중/빗나감 1건씩) — 실제 종료 경기 결과와 대조
export function buildFanHistory(fan, matches) {
  const rng = mulberry32(v3Hash('hist|' + fan.id));
  const lives = matches.filter((m) => m.status === 'live');
  const fins = matches.filter((m) => m.status === 'finished' && m.score && m.score.home != null && m.score.away != null);
  const out = [];
  const used = new Set();
  const fanPick = (sport, allowDraw) => {
    const r = rng();
    if (allowDraw && r > 0.78) return 'draw';
    return r < 0.55 ? 'home' : 'away';
  };
  if (lives.length) {
    const m = lives[Math.floor(rng() * lives.length)];
    const pick = fanPick(m.sport, m.sport === 'football');
    const sc = makeScore(m.sport, pick, rng);
    used.add(m.id);
    out.push({
      matchId: m.id,
      leagueName: m.leagueName,
      sport: m.sport,
      matchLabel: `${m.homeShort} vs ${m.awayShort}`,
      pick,
      h: sc.h,
      a: sc.a,
      pickText: `${pickLabel(pick, m.homeShort, m.awayShort)} (${sc.h}:${sc.a}) 예상`,
      status: 'live',
      statusLabel: '진행중',
      actualText: '',
      cheers: 20 + Math.floor(rng() * 120),
    });
  }
  const pickFinished = (wantHit) => {
    for (let tries = 0; tries < 16; tries++) {
      const m = fins[Math.floor(rng() * fins.length)];
      if (!m || used.has(m.id)) continue;
      const actual = outcomeOfScore(m.sport, m.score.home, m.score.away);
      let pick;
      if (wantHit) pick = actual;
      else {
        pick = fanPick(m.sport, false);
        if (pick === actual) pick = actual === 'home' ? 'away' : 'home';
        if (pick === actual) pick = 'draw';
      }
      used.add(m.id);
      const sc = makeScore(m.sport, pick, rng);
      out.push({
        matchId: m.id,
        leagueName: m.leagueName,
        sport: m.sport,
        matchLabel: `${m.homeShort} vs ${m.awayShort}`,
        pick,
        h: sc.h,
        a: sc.a,
        pickText: wantHit ? `${pickLabel(pick, m.homeShort, m.awayShort)} 예상` : `${pickLabel(pick, m.homeShort, m.awayShort)} (${sc.h}:${sc.a}) 예상`,
        status: wantHit ? 'hit' : 'miss',
        statusLabel: wantHit ? '적중 ✓' : '빗나감',
        actualText: `실제 ${m.score.home}:${m.score.away}`,
        cheers: 15 + Math.floor(rng() * 110),
      });
      return true;
    }
    return false;
  };
  pickFinished(true);
  pickFinished(false);
  return out;
}

// -----------------------------------------------------------------------------
// 6-b. v3.0.8 — 랭킹 TOP 회원 픽 (예정 경기방 승부 예상 탭)
//    랭킹(적중률순) 상위 회원의 이 경기 예상 — 닉네임·적중률·연승은 buildFans() 랭킹과 똑같이 재사용
// -----------------------------------------------------------------------------
export function rankingOrder(fans = []) {
  return fans.slice().sort((a, b) => b.hitRate - a.hitRate || b.streak - a.streak || b.fans - a.fans);
}

// -----------------------------------------------------------------------------
// 6-c. v3.0.9 — 승리 폭 · 총 득점 흐름 (예정 경기 승부 예상 선택 칩 + TOP 회원 픽 태그)
//    종목별 자체 평균 기준: 축구 2골 · 농구 165점 · 배구 4세트 · 야구 7점
//    (기존 승부 예상 용어를 쓰지 않고 '승리 폭 · 총 득점 흐름'이라는 관전 분석 표현만 사용)
// -----------------------------------------------------------------------------
const MARGIN_BANK = {
  football: [
    { value: 'close', label: '접전 (1골 차)', tag: '1골 차' },
    { value: 'wide', label: '완승 (2골 차+)', tag: '2골 차+' },
  ],
  basketball: [
    { value: 'close', label: '접전 (5점 차 이내)', tag: '5점 차 이내' },
    { value: 'wide', label: '완승 (6점 차+)', tag: '6점 차+' },
  ],
  volleyball: [
    { value: 'close', label: '풀세트 접전', tag: '풀세트 접전' },
    { value: 'wide', label: '1세트+ 차 완승', tag: '1세트 차+' },
  ],
  baseball: [
    { value: 'close', label: '접전 (1~2점 차)', tag: '1~2점 차' },
    { value: 'wide', label: '완승 (3점 차+)', tag: '3점 차+' },
  ],
};
const FLOW_BANK = {
  football: [
    { value: 'low', label: '저득점 (2골 이하)', tag: '저득점' },
    { value: 'high', label: '다득점 (3골 이상)', tag: '다득점' },
  ],
  basketball: [
    { value: 'low', label: '수비전 (저득점)', tag: '수비전' },
    { value: 'high', label: '난타전 (다득점)', tag: '난타전' },
  ],
  volleyball: [
    { value: 'low', label: '빠른 종료 (저득점)', tag: '빠른 종료' },
    { value: 'high', label: '장기전 (다득점)', tag: '장기전' },
  ],
  baseball: [
    { value: 'low', label: '투수전 (저득점)', tag: '투수전' },
    { value: 'high', label: '타격전 (다득점)', tag: '타격전' },
  ],
};
export function marginOptionsOf(sport) {
  return (MARGIN_BANK[sport] || MARGIN_BANK.football).map((o) => ({ ...o }));
}
export function flowOptionsOf(sport) {
  return (FLOW_BANK[sport] || FLOW_BANK.football).map((o) => ({ ...o }));
}
export function marginTagOf(sport, value) {
  if (value === 'draw') return '무승부';
  const o = (MARGIN_BANK[sport] || MARGIN_BANK.football).find((x) => x.value === value);
  return o ? o.tag : '';
}
export function flowTagOf(sport, value) {
  const o = (FLOW_BANK[sport] || FLOW_BANK.football).find((x) => x.value === value);
  return o ? o.tag : '';
}
// 예상 스코어 → 종목 평균 기준으로 승리 폭·총 득점 흐름 판정 (TOP 회원 픽 태그)
export function marginOfScore(sport, pick, h, a) {
  if (sport === 'football' && pick === 'draw') return 'draw';
  const d = Math.abs(h - a);
  if (sport === 'basketball') return d <= 5 ? 'close' : 'wide';
  if (sport === 'volleyball') return d === 1 ? 'close' : 'wide';
  if (sport === 'baseball') return d <= 2 ? 'close' : 'wide';
  return d <= 1 ? 'close' : 'wide';
}
export function flowOfScore(sport, h, a) {
  const t = h + a;
  if (sport === 'basketball') return t <= 165 ? 'low' : 'high';
  if (sport === 'volleyball') return t <= 4 ? 'low' : 'high';
  if (sport === 'baseball') return t <= 7 ? 'low' : 'high';
  return t <= 2 ? 'low' : 'high';
}

export function buildTopFanPicks(m, fans = [], limit = 5) {
  const ranked = rankingOrder(fans).slice(0, limit);
  const hShort = (TEAMS[m.homeId] && TEAMS[m.homeId].short) || m.homeId || '홈';
  const aShort = (TEAMS[m.awayId] && TEAMS[m.awayId].short) || m.awayId || '원정';
  const hasDraw = m.sport === 'football';
  return ranked.map((fan, i) => {
    const rng = mulberry32(v3Hash('topick|' + m.id + '|' + fan.id));
    const r = rng();
    let pick;
    if (hasDraw && r > 0.82) pick = 'draw';
    else if (r < 0.55) pick = 'home';
    else pick = 'away';
    const sc = makeScore(m.sport, pick, rng);
    return {
      id: `topick-${m.id}-${fan.id}`,
      rank: i + 1,
      fanId: fan.id,
      pick,
      h: sc.h,
      a: sc.a,
      margin: marginOfScore(m.sport, pick, sc.h, sc.a),
      flow: flowOfScore(m.sport, sc.h, sc.a),
      reason: predictionReason(m.sport, pick, hShort, aShort, rng),
    };
  });
}

// -----------------------------------------------------------------------------
// 6. 하루 1회 AI 경기 분석 (3줄 요약 + 종목별 5지표 비교)
// -----------------------------------------------------------------------------
export function buildAnalysis(m, ctx, dateKey) {
  const rng = mulberry32(v3Hash(m.id + '|' + dateKey));
  const sport = m.sport;
  const H = ctx.homeShort;
  const A = ctx.awayShort;
  const hr = ctx.homeRank || 0;
  const ar = ctx.awayRank || 0;
  const hs = ctx.homeStat || {};
  const as = ctx.awayStat || {};
  const hp = hs.p || 1;
  const ap = as.p || 1;
  const liveRow = (name) => (ctx.liveRows || []).find((r) => r.name === name) || null;
  const livePair = (name) => {
    const r = liveRow(name);
    return r ? [Number(r.home) || 0, Number(r.away) || 0] : null;
  };
  const metrics = [];
  const add = (key, label, homeVal, awayVal, opt = {}) => {
    metrics.push({
      key,
      label,
      home: { value: homeVal, text: opt.homeText != null ? opt.homeText : String(homeVal), bar: opt.barHome != null ? opt.barHome : homeVal },
      away: { value: awayVal, text: opt.awayText != null ? opt.awayText : String(awayVal), bar: opt.barAway != null ? opt.barAway : awayVal },
    });
  };

  // 상대 전적(최근 5): 예정 경기 프리뷰 h2h가 있으면 실제 표에서, 없으면 해시 시드로 결정적 생성
  let hw = 0;
  let dr = 0;
  let aw = 0;
  if (Array.isArray(ctx.h2h) && ctx.h2h.length) {
    for (const row of ctx.h2h) {
      const hid = row[1];
      const hscore = Number(row[3]);
      const ascore = Number(row[4]);
      const homeIsHome = hid === m.homeId;
      if (hscore === ascore) dr += 1;
      else if (hscore > ascore) {
        if (homeIsHome) hw += 1;
        else aw += 1;
      } else if (homeIsHome) aw += 1;
      else hw += 1;
    }
  } else {
    hw = Math.floor(rng() * 4); // 0..3
    dr = Math.floor(rng() * Math.max(1, 5 - hw));
    aw = 5 - hw - dr;
    if (aw < 0) {
      dr = Math.max(0, dr + aw);
      aw = 0;
    }
  }
  const h2hHomeTxt = `${hw}승${dr ? ` ${dr}무` : ''}${aw ? ` ${aw}패` : ''}`;
  const h2hAwayTxt = `${aw}승${dr ? ` ${dr}무` : ''}${hw ? ` ${hw}패` : ''}`;

  if (sport === 'football') {
    add('pts5', '최근 5경기 승점', Math.round(((hs.pts || 0) / hp) * 5), Math.round(((as.pts || 0) / ap) * 5));
    const hAvg = +(((hs.gf || 0) / hp).toFixed(1));
    const aAvg = +(((as.gf || 0) / ap).toFixed(1));
    add('avg', '평균 득점', hAvg, aAvg, { homeText: hAvg.toFixed(1), awayText: aAvg.toFixed(1) });
    add('h2h', '상대 전적(최근 5)', hw * 3 + dr, aw * 3 + dr, { homeText: h2hHomeTxt, awayText: h2hAwayTxt });
    const sog = livePair('유효슈팅') || [Math.max(1, Math.round(hAvg * 2.2 + rng() * 2)), Math.max(1, Math.round(aAvg * 2.2 + rng() * 2))];
    add('sog', '유효슈팅', sog[0], sog[1]);
    const rest = [2 + Math.floor(rng() * 5), 2 + Math.floor(rng() * 5)];
    add('rest', '휴식일', rest[0], rest[1], { homeText: `${rest[0]}일`, awayText: `${rest[1]}일` });
  } else if (sport === 'basketball') {
    add('pts', '승점', (hs.w || 0) * 2 + (hs.l || 0), (as.w || 0) * 2 + (as.l || 0));
    const hAvg = +(((hs.gf || 0) / hp).toFixed(1));
    const aAvg = +(((as.gf || 0) / ap).toFixed(1));
    add('avg', '평균 득점', hAvg, aAvg, { homeText: hAvg.toFixed(1), awayText: aAvg.toFixed(1) });
    add('h2h', '상대 전적(최근 5)', hw * 3 + dr, aw * 3 + dr, { homeText: h2hHomeTxt, awayText: h2hAwayTxt });
    const reb = livePair('리바운드') || [32 + Math.floor(rng() * 14), 32 + Math.floor(rng() * 14)];
    add('reb', '리바운드', reb[0], reb[1]);
    const three = livePair('3점슛 성공') || [7 + Math.floor(rng() * 8), 7 + Math.floor(rng() * 8)];
    add('three', '3점 성공', three[0], three[1]);
  } else if (sport === 'volleyball') {
    const srH = +Number(hs.sr != null ? hs.sr : 1).toFixed(2);
    const srA = +Number(as.sr != null ? as.sr : 1).toFixed(2);
    add('sr', '세트 득실', srH, srA, { homeText: srH.toFixed(2), awayText: srA.toFixed(2) });
    const atk = livePair('공격 성공') || [40 + Math.floor(rng() * 14), 40 + Math.floor(rng() * 14)];
    add('atk', '공격 성공', atk[0], atk[1]);
    add('h2h', '상대 전적(최근 5)', hw * 3 + dr, aw * 3 + dr, { homeText: h2hHomeTxt, awayText: h2hAwayTxt });
    const blk = livePair('블로킹') || [5 + Math.floor(rng() * 8), 5 + Math.floor(rng() * 8)];
    add('blk', '블로킹', blk[0], blk[1]);
    const err = livePair('범실') || [12 + Math.floor(rng() * 9), 12 + Math.floor(rng() * 9)];
    add('err', '범실', err[0], err[1], { barHome: 30 - err[0], barAway: 30 - err[1] });
  } else {
    const pH = +Number(hs.pct != null ? hs.pct : 0.5).toFixed(3);
    const pA = +Number(as.pct != null ? as.pct : 0.5).toFixed(3);
    add('pct', '최근 승률', pH, pA, { homeText: pH.toFixed(3), awayText: pA.toFixed(3), barHome: pH * 1000, barAway: pA * 1000 });
    const rH = +(((hs.gf || 0) / hp).toFixed(1));
    const rA = +(((as.gf || 0) / ap).toFixed(1));
    add('runs', '팀 득점', rH, rA, { homeText: rH.toFixed(1), awayText: rA.toFixed(1) });
    add('h2h', '상대 전적(최근 5)', hw * 3 + dr, aw * 3 + dr, { homeText: h2hHomeTxt, awayText: h2hAwayTxt });
    const hits = livePair('안타') || [7 + Math.floor(rng() * 6), 7 + Math.floor(rng() * 6)];
    add('hits', '안타', hits[0], hits[1]);
    const rest = [1 + Math.floor(rng() * 4), 1 + Math.floor(rng() * 4)];
    add('rest', '휴식일', rest[0], rest[1], { homeText: `${rest[0]}일`, awayText: `${rest[1]}일` });
  }

  const leader = hr && ar ? (hr <= ar ? H : A) : H;
  const sc = ctx.score ? `${ctx.score.home} : ${ctx.score.away}` : '';
  const scH = ctx.score ? ctx.score.home : 0;
  const scA = ctx.score ? ctx.score.away : 0;
  const rankTxt = hr && ar ? `${H} ${hr}위 · ${A} ${ar}위` : '';
  const lines = [];
  if (sport === 'football') {
    lines.push({ label: '핵심 흐름', text: `${leader} 측면 압박 우세, 후반 역습 기회 증가${rankTxt ? ` — ${rankTxt}` : ''}${sc ? ` · 현재 ${sc}` : ''}` });
    lines.push({ label: '승부처', text: `70분 이후 교체 카드와 세트피스 집중력, ${H} 홈 관중의 후반 푸시` });
    lines.push({ label: '시나리오', text: `${H} 추가골이 나오면 ${sc ? `${scH + 1} : ${scA}` : '2점 차'} 흐름, ${withJosa(A, '이가')} 동점을 만들면 다시 한 골 승부` });
  } else if (sport === 'basketball') {
    lines.push({ label: '핵심 흐름', text: `${leader} 리바운드·속공 우위, 3쿼터 흐름이 승부처${rankTxt ? ` — ${rankTxt}` : ''}${sc ? ` · 현재 ${sc}` : ''}` });
    lines.push({ label: '승부처', text: `4쿼터 마지막 5분, 리바운드와 자유투 성공률` });
    lines.push({ label: '시나리오', text: `${H}가 외곽슛을 앞세워 달아나면 ${sc ? `${scH + 6} : ${scA}` : '10점 차'} 흐름, 접전이면 마지막 2분 승부` });
  } else if (sport === 'volleyball') {
    lines.push({ label: '핵심 흐름', text: `${leader} 서브·블로킹 우위, 세트 중반 흐름을 가져갈 가능성${rankTxt ? ` — ${rankTxt}` : ''}` });
    lines.push({ label: '승부처', text: `세트 중반 서브 리시브와 블로킹 라인` });
    lines.push({ label: '시나리오', text: `세트 스코어 3-1 또는 3-2 승부, 풀세트 가면 ${leader} 체력 우위` });
  } else {
    lines.push({ label: '핵심 흐름', text: `${leader} 득점권 집중력 우세, 7~8회 불펜 싸움 주목${rankTxt ? ` — ${rankTxt}` : ''}${sc ? ` · 현재 ${sc}` : ''}` });
    lines.push({ label: '승부처', text: `7~8회 불펜 운영과 득점권 타율` });
    lines.push({ label: '시나리오', text: `선취점 팀이 유리${sc ? ` · 현재 ${sc} 점수차` : ''}, 1~2점 차 접전 예상` });
  }

  return {
    updatedLabel: '오늘 06:00 업데이트',
    lines,
    metrics,
  };
}
