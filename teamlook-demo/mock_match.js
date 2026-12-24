// TEAMLOOK SPORTS — 경기방 데모용 가상 시나리오
// 인천 유나이티드 vs FC서울 (K리그1 · 28라운드, 인천축구전용경기장) 90분.
// 엔진(engine.js)에 그대로 넣을 수 있게 API-Sports events 규격과 같은 모양으로 적었다.
// (라인업은 데모 시나리오용 예시다.)

export const MATCH = {
  fixtureId: 900128,
  league: 'K리그1 · 28라운드',
  leagueName: 'K리그1',
  venue: '인천축구전용경기장',
  kickoff: '2026-12-26 16:30',
  home: {
    id: 276,
    name: '인천 유나이티드',
    short: '인천',
    color: '#1B3B6F',
    formation: '4-4-2',
    lineup: [
      { no: 1, name: '이태희', pos: 'GK' },
      { no: 2, name: '정동윤', pos: 'DF' },
      { no: 4, name: '오반석', pos: 'DF' },
      { no: 20, name: '최우진', pos: 'DF' },
      { no: 13, name: '김연수', pos: 'DF' },
      { no: 7, name: '김도혁', pos: 'MF' },
      { no: 8, name: '신진호', pos: 'MF' },
      { no: 14, name: '이명주', pos: 'MF' },
      { no: 11, name: '제르소', pos: 'MF' },
      { no: 9, name: '무고사', pos: 'FW' },
      { no: 99, name: '박승호', pos: 'FW' },
    ],
  },
  away: {
    id: 275,
    name: 'FC서울',
    short: 'FC서울',
    color: '#C8102E',
    formation: '4-2-3-1',
    lineup: [
      { no: 1, name: '강현무', pos: 'GK' },
      { no: 16, name: '최준', pos: 'DF' },
      { no: 30, name: '김주성', pos: 'DF' },
      { no: 4, name: '야잔', pos: 'DF' },
      { no: 66, name: '이태석', pos: 'DF' },
      { no: 6, name: '기성용', pos: 'MF' },
      { no: 8, name: '류재문', pos: 'MF' },
      { no: 11, name: '조영욱', pos: 'MF' },
      { no: 10, name: '린가드', pos: 'MF' },
      { no: 7, name: '임상협', pos: 'MF' },
      { no: 9, name: '일류첸코', pos: 'FW' },
    ],
  },
};

// 통계 체크포인트: 시간이 흐르면 앱이 두 지점 사이를 선형 보간한다.
export const STATS_CHECKPOINTS = [
  { minute: 0, possession: { home: 50, away: 50 }, shots: { home: 0, away: 0 }, shotsOnGoal: { home: 0, away: 0 }, corners: { home: 0, away: 0 }, fouls: { home: 0, away: 0 } },
  { minute: 12, possession: { home: 53, away: 47 }, shots: { home: 2, away: 1 }, shotsOnGoal: { home: 1, away: 0 }, corners: { home: 1, away: 0 }, fouls: { home: 2, away: 1 } },
  { minute: 34, possession: { home: 51, away: 49 }, shots: { home: 6, away: 4 }, shotsOnGoal: { home: 3, away: 2 }, corners: { home: 2, away: 2 }, fouls: { home: 5, away: 4 } },
  { minute: 57, possession: { home: 52, away: 48 }, shots: { home: 8, away: 6 }, shotsOnGoal: { home: 4, away: 3 }, corners: { home: 3, away: 2 }, fouls: { home: 7, away: 8 } },
  { minute: 74, possession: { home: 55, away: 45 }, shots: { home: 11, away: 7 }, shotsOnGoal: { home: 5, away: 3 }, corners: { home: 4, away: 3 }, fouls: { home: 9, away: 11 } },
  { minute: 90, possession: { home: 54, away: 46 }, shots: { home: 14, away: 10 }, shotsOnGoal: { home: 6, away: 4 }, corners: { home: 5, away: 3 }, fouls: { home: 11, away: 14 } },
];

// 경기 이벤트(API-Sports events 규격 그대로). minute/extra 로 경기 시계를 따라간다.
export const MATCH_EVENTS = [
  { id: 'evt-kickoff', time: { elapsed: 0, extra: null }, team: null, player: null, type: 'KickOff', detail: 'First Half' },

  { id: 'evt-flow-1', type: 'FlowSummary', minute: 12, fromMinute: 0, toMinute: 12, stats: { possession: { home: 53, away: 47 }, shots: { home: 3, away: 1 }, shotsOnGoal: { home: 1, away: 0 } } },

  { id: 'evt-goal-1', time: { elapsed: 18, extra: null }, team: { id: 276, name: '인천 유나이티드' }, player: { id: 1101, name: '제르소' }, assist: { id: 1102, name: '무고사' }, type: 'Goal', detail: 'Normal Goal' },
  { id: 'evt-card-1', time: { elapsed: 26, extra: null }, team: { id: 275, name: 'FC서울' }, player: { id: 2101, name: '오스마르' }, assist: { id: null, name: null }, type: 'Card', detail: 'Yellow Card' },

  { id: 'evt-flow-2', type: 'FlowSummary', minute: 34, fromMinute: 24, toMinute: 34, stats: { possession: { home: 50, away: 50 }, shots: { home: 6, away: 4 }, shotsOnGoal: { home: 3, away: 2 } } },

  { id: 'evt-goal-2', time: { elapsed: 41, extra: null }, team: { id: 275, name: 'FC서울' }, player: { id: 2102, name: '린가드' }, assist: { id: 2103, name: '기성용' }, type: 'Goal', detail: 'Normal Goal' },

  { id: 'evt-half', time: { elapsed: 45, extra: 2 }, team: null, player: null, type: 'HalfTime', detail: 'Half Time' },
  { id: 'evt-second-half', time: { elapsed: 46, extra: null }, team: null, player: null, type: 'KickOff', detail: 'Second Half' },

  { id: 'evt-sub-1', time: { elapsed: 52, extra: null }, team: { id: 276, name: '인천 유나이티드' }, player: { id: 1103, name: '문지환' }, assist: { id: 1104, name: '이명주' }, type: 'subst', detail: 'Substitution 1' },

  { id: 'evt-var-1', time: { elapsed: 57, extra: null }, team: { id: 275, name: 'FC서울' }, player: { id: 2104, name: '일류첸코' }, assist: { id: null, name: null }, type: 'Var', detail: 'Goal cancelled' },

  { id: 'evt-goal-3', time: { elapsed: 64, extra: null }, team: { id: 276, name: '인천 유나이티드' }, player: { id: 1102, name: '무고사' }, assist: { id: 1101, name: '제르소' }, type: 'Goal', detail: 'Normal Goal' },
  { id: 'evt-card-2', time: { elapsed: 69, extra: null }, team: { id: 276, name: '인천 유나이티드' }, player: { id: 1105, name: '김도혁' }, assist: { id: null, name: null }, type: 'Card', detail: 'Yellow Card' },

  { id: 'evt-flow-3', type: 'FlowSummary', minute: 74, fromMinute: 66, toMinute: 74, stats: { possession: { home: 55, away: 45 }, shots: { home: 11, away: 7 }, shotsOnGoal: { home: 5, away: 3 } } },

  { id: 'evt-sub-2', time: { elapsed: 79, extra: null }, team: { id: 275, name: 'FC서울' }, player: { id: 2105, name: '조영욱' }, assist: { id: 2104, name: '일류첸코' }, type: 'subst', detail: 'Substitution 1' },

  { id: 'evt-card-3', time: { elapsed: 83, extra: null }, team: { id: 275, name: 'FC서울' }, player: { id: 2101, name: '오스마르' }, assist: { id: null, name: null }, type: 'Card', detail: 'Second Yellow card' },

  { id: 'evt-flow-4', type: 'FlowSummary', minute: 88, fromMinute: 84, toMinute: 88, stats: { possession: { home: 54, away: 46 }, shots: { home: 13, away: 9 }, shotsOnGoal: { home: 6, away: 4 } } },

  { id: 'evt-full', time: { elapsed: 90, extra: 3 }, team: null, player: null, type: 'FullTime', detail: 'Match Finished' },
];

// 가상 팬 채팅 (경기 시계 minute 기준). side: 'home' | 'away' | null
export const FAN_CHAT = [
  { minute: 3.2, user: '송도맨', side: 'home', text: '첫 킥부터 분위기 좋다' },
  { minute: 6.5, user: 'K리그러버', side: null, text: '오늘 인천 관중 꽉 찼네요' },
  { minute: 10.8, user: '인천토박이', side: 'home', text: '슬슬 골 나올 때 됐는데' },
  { minute: 18.5, user: '송도맨', side: 'home', text: '제르소 미쳤다 진짜' },
  { minute: 19.0, user: '부평직관', side: 'home', text: '방금 슛 각도 예술이네' },
  { minute: 19.6, user: '인천토박이', side: 'home', text: '경기장 난리 났음!!' },
  { minute: 21.2, user: '서울맨', side: 'away', text: '아 이거 너무 쉽게 뚫렸다' },
  { minute: 24.0, user: '꾸럴동', side: 'home', text: '수비 집중하자 제발' },
  { minute: 27.1, user: '서울맨', side: 'away', text: '오스마르 카드 받으면 힘든데' },
  { minute: 32.5, user: '축구덕후', side: null, text: '서울 점유는 올라오는데 슈팅이 없네' },
  { minute: 41.5, user: '서울맨', side: 'away', text: '린가드!!!!' },
  { minute: 42.0, user: '부평직관', side: 'home', text: '린가드 이게 왜 여기 있는 거야' },
  { minute: 42.6, user: 'K리그러버', side: null, text: '기성용 패스 진짜 시야 미쳤다' },
  { minute: 43.4, user: '인천토박이', side: 'home', text: '전반 끝나기 전에 따라잡혔다...' },
  { minute: 46.6, user: '축구덕후', side: null, text: '후반 시작, 인천은 교체 카드를 언제 쓸까요' },
  { minute: 53.0, user: '인천토박이', side: 'home', text: '문지환 들어오면 중원 살아난다' },
  { minute: 57.4, user: '인천토박이', side: 'home', text: 'VAR 취소 ㅋㅋ 살았다' },
  { minute: 58.2, user: '서울맨', side: 'away', text: '발끝 오프사이드였대' },
  { minute: 64.4, user: '송도맨', side: 'home', text: '무고사!!!!! 제르소 크로스 미쳤다' },
  { minute: 64.9, user: '부평직관', side: 'home', text: '경기장 난리 났음!!' },
  { minute: 65.4, user: '인천토박이', side: 'home', text: '후반 20분만 버티자' },
  { minute: 66.2, user: '꾸럴동', side: 'home', text: '제르소 오늘 미쳤다 진짜' },
  { minute: 67.0, user: '서울맨', side: 'away', text: '린가드 교체 왜 안 하지' },
  { minute: 68.0, user: 'K리그러버', side: null, text: '오늘 직관 간 사람 부럽다' },
  { minute: 79.6, user: '서울맨', side: 'away', text: '조영욱 들어온다, 동점 가자' },
  { minute: 83.4, user: '꾸럴동', side: 'home', text: '오스마르 퇴장 ㅋㅋㅋ 수적 우위!' },
  { minute: 87.0, user: '인천토박이', side: 'home', text: '버티자 제발' },
  { minute: 88.6, user: '축구덕후', side: null, text: '인천이 오늘은 달라 보이네요' },
  { minute: 90.5, user: '송도맨', side: 'home', text: '이겼다!!!!' },
];

// 이벤트가 몇 분에 울려야 하는지 (초 단위). 45+2 → 45분 2초 뒤(=47:00).
export function eventAtSeconds(ev) {
  const minute = ev.minute != null ? ev.minute : ev.time?.elapsed ?? 0;
  const extra = ev.extra != null ? ev.extra : ev.time?.extra ?? 0;
  return minute * 60 + (extra ? extra * 60 : 0);
}

export const FULL_TIME_SECONDS = eventAtSeconds(MATCH_EVENTS[MATCH_EVENTS.length - 1]);

// 통계 보간
export function statsAt(minute) {
  const pts = STATS_CHECKPOINTS;
  if (minute <= pts[0].minute) return JSON.parse(JSON.stringify(pts[0]));
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (minute >= a.minute && minute <= b.minute) {
      const t = (minute - a.minute) / (b.minute - a.minute || 1);
      const lerp = (x, y) => Math.round(x + (y - x) * t);
      return {
        possession: { home: lerp(a.possession.home, b.possession.home), away: 100 - lerp(a.possession.home, b.possession.home) },
        shots: { home: lerp(a.shots.home, b.shots.home), away: lerp(a.shots.away, b.shots.away) },
        shotsOnGoal: { home: lerp(a.shotsOnGoal.home, b.shotsOnGoal.home), away: lerp(a.shotsOnGoal.away, b.shotsOnGoal.away) },
        corners: { home: lerp(a.corners.home, b.corners.home), away: lerp(a.corners.away, b.corners.away) },
        fouls: { home: lerp(a.fouls.home, b.fouls.home), away: lerp(a.fouls.away, b.fouls.away) },
      };
    }
  }
  return JSON.parse(JSON.stringify(pts[pts.length - 1]));
}

export default { MATCH, MATCH_EVENTS, FAN_CHAT, STATS_CHECKPOINTS, eventAtSeconds, FULL_TIME_SECONDS, statsAt };
