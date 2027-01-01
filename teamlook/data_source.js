// TEAMLOOK SPORTS — 데이터 소스 (추상 어댑터 + 국내 4대 종목 목업 데이터)
// -----------------------------------------------------------------------------
// 12월 30일 실데이터 연결 시 이 파일의 export 시그니처만 유지하고 내부를 교체한다.
//   · MATCHES / STANDINGS / TEAMS / NEWS / HIGHLIGHTS / NOTICES
//   · API-Sports 4종목 폴링, thesportswave.net 순위표, Supabase 실시간 응원톡은
//     각각 fetchLiveSource(), fetchStandings(), subscribeChat() 자리에 꽂으면 된다.
// -----------------------------------------------------------------------------

// ═════════════════════════════════════════════════════════════════════════════
// v2.3 실사 로고 스위치 (1줄) — true: TheSportsDB 공개 로고 URL 표시 / false: 벡터 크레스트
// (Play 스토어 제출 시 false 로 1초 전환 → app.js emblem() 이 전부 emblemSvg() 로 폴백)
// ═════════════════════════════════════════════════════════════════════════════
export const USE_REAL_LOGOS = true;

export const SPORTS = [
  { id: 'football', name: '축구' },
  { id: 'basketball', name: '농구' },
  { id: 'volleyball', name: '배구' },
  { id: 'baseball', name: '야구' },
  { id: 'hockey', name: '하키' },
];

export const SPORT_NAME = {
  football: '축구',
  basketball: '농구',
  volleyball: '배구',
  baseball: '야구',
  hockey: '하키',
};

// -----------------------------------------------------------------------------
// 1. 팀
// -----------------------------------------------------------------------------
function team(id, sport, leagueId, name, short, badge, color, extra = {}) {
  return { id, sport, leagueId, name, short, badge, color, ...extra };
}

const TEAM_LIST = [
  // 축구 — K리그1
  team('incheon', 'football', 'kleague1', '인천 유나이티드', '인천', '인천', '#1B3B6F', { formation: '4-4-2' }),
  team('fcseoul', 'football', 'kleague1', 'FC서울', 'FC서울', '서울', '#C8102E', { formation: '4-2-3-1' }),
  team('ulsan', 'football', 'kleague1', '울산 HD', '울산', '울산', '#1E5AA8', { formation: '4-2-3-1' }),
  team('jeonbuk', 'football', 'kleague1', '전북 현대', '전북', '전북', '#0B7A4B', { formation: '4-4-2' }),
  team('pohang', 'football', 'kleague1', '포항 스틸러스', '포항', '포항', '#C92A2A', { formation: '4-4-2' }),
  team('suwonfc', 'football', 'kleague1', '수원 FC', '수원FC', '수원', '#1B4E9B', { formation: '4-1-4-1' }),
  team('daejeon', 'football', 'kleague1', '대전 하나시티즌', '대전', '대전', '#5B4B8A', { formation: '3-4-3' }),
  team('gwangju', 'football', 'kleague1', '광주 FC', '광주', '광주', '#C99500', { formation: '4-4-2' }),
  team('gangwon', 'football', 'kleague1', '강원 FC', '강원', '강원', '#D96B1B', { formation: '4-4-2' }),
  team('jeju', 'football', 'kleague1', '제주 SK', '제주', '제주', '#B23A48', { formation: '4-2-3-1' }),
  team('daegu', 'football', 'kleague1', '대구 FC', '대구', '대구', '#2E7BB5', { formation: '4-4-2' }),
  team('gimcheon', 'football', 'kleague1', '김천 상무', '김천', '김천', '#8A1E2D', { formation: '4-4-2' }),
  // 축구 — K리그2 (v2.4.0 — 2026 K리그2 17개 구단 중 K리그1 데모 구단 수원FC·대구 제외 + 부천 포함)
  team('suwonsamsung', 'football', 'kleague2', '수원 삼성', '수원삼성', '수삼', '#1B4E9B', { formation: '4-4-2' }),
  team('busan', 'football', 'kleague2', '부산 아이파크', '부산', '부산', '#B02A30', { formation: '4-4-2' }),
  team('seoul-eland', 'football', 'kleague2', '서울 이랜드', '서울E', '서울E', '#0F1B2D', { formation: '4-2-3-1' }),
  team('jeonnam', 'football', 'kleague2', '전남 드래곤즈', '전남', '전남', '#C41E3A', { formation: '4-4-2' }),
  team('bucheon', 'football', 'kleague2', '부천 FC 1995', '부천', '부천', '#D6001C', { formation: '3-4-3' }),
  team('chungnam-asan', 'football', 'kleague2', '충남 아산', '충남아산', '충남', '#0C4DA2', { formation: '4-4-2' }),
  team('gyeongnam', 'football', 'kleague2', '경남 FC', '경남', '경남', '#CF0A2C', { formation: '4-2-3-1' }),
  team('gimpo', 'football', 'kleague2', '김포 FC', '김포', '김포', '#F2A900', { formation: '4-4-2' }),
  team('cheongju', 'football', 'kleague2', '충북 청주', '충북청주', '청주', '#5E2CA5', { formation: '4-1-4-1' }),
  team('seongnam', 'football', 'kleague2', '성남 FC', '성남', '성남', '#1B1B1B', { formation: '4-4-2' }),
  team('cheonan', 'football', 'kleague2', '천안 시티', '천안', '천안', '#0A4DA6', { formation: '4-2-3-1' }),
  team('ansan', 'football', 'kleague2', '안산 그리너스', '안산', '안산', '#00834D', { formation: '4-4-2' }),
  team('hwaseong', 'football', 'kleague2', '화성 FC', '화성', '화성', '#0072CE', { formation: '4-2-3-1' }),
  team('gimhae', 'football', 'kleague2', '김해 FC 2008', '김해', '김해', '#12284C', { formation: '4-4-2' }),
  team('yongin', 'football', 'kleague2', '용인 FC', '용인', '용인', '#E5007D', { formation: '3-4-3' }),
  team('paju', 'football', 'kleague2', '파주 프런티어', '파주', '파주', '#F36C21', { formation: '4-4-2' }),
  // 축구 — 유럽 5대 리그 (v2.5.0 · EPL·라리가·분데스리가·세리에A·리그1 각 10팀)
  team('tottenham', 'football', 'epl', '토트넘 홋스퍼', '토트넘', '토트', '#132257', { formation: '4-2-3-1' }),
  team('arsenal', 'football', 'epl', '아스널', '아스널', '아스', '#C8102E', { formation: '4-3-3' }),
  team('bayern', 'football', 'bundesliga', '바이에른 뮌헨', '바이에른', '바이', '#DC052D', { formation: '4-2-3-1' }),
  team('dortmund', 'football', 'bundesliga', '도르트문트', '도르트문트', '도르', '#C9A200', { formation: '4-2-3-1' }),
  // EPL (v2.5.0)
  team('liverpool', 'football', 'epl', '리버풀', '리버풀', '리버', '#C8102E', { formation: '4-3-3' }),
  team('mancity', 'football', 'epl', '맨체스터 시티', '맨시티', '맨시', '#6CABDD', { formation: '4-2-3-1' }),
  team('chelsea', 'football', 'epl', '첼시', '첼시', '첼시', '#034694', { formation: '4-2-3-1' }),
  team('manutd', 'football', 'epl', '맨체스터 유나이티드', '맨유', '맨유', '#DA291C', { formation: '4-3-3' }),
  team('newcastle', 'football', 'epl', '뉴캐슬 유나이티드', '뉴캐슬', '뉴캐', '#241F20', { formation: '4-3-3' }),
  team('astonvilla', 'football', 'epl', '애스턴 빌라', '빌라', '빌라', '#670E36', { formation: '4-2-3-1' }),
  team('brighton', 'football', 'epl', '브라이턴', '브라이턴', '브라', '#0057B8', { formation: '4-2-3-1' }),
  team('westham', 'football', 'epl', '웨스트햄', '웨스트햄', '웨스', '#7A263A', { formation: '4-2-3-1' }),
  // 라리가 (v2.5.0)
  team('realmadrid', 'football', 'laliga', '레알 마드리드', '레알', '레알', '#FEBE10', { formation: '4-3-3' }),
  team('barcelona', 'football', 'laliga', '바르셀로나', '바르사', '바르', '#A50044', { formation: '4-3-3' }),
  team('atletico', 'football', 'laliga', '아틀레티코 마드리드', '아틀레티코', '아틀', '#CB3524', { formation: '4-4-2' }),
  team('athletic', 'football', 'laliga', '아틀레틱 빌바오', '빌바오', '빌바', '#EE2523', { formation: '4-2-3-1' }),
  team('sociedad', 'football', 'laliga', '레알 소시에다드', '소시에다드', '소시', '#0067B1', { formation: '4-3-3' }),
  team('villarreal', 'football', 'laliga', '비야레알', '비야레알', '비야', '#FFE667', { formation: '4-4-2' }),
  team('betis', 'football', 'laliga', '레알 베티스', '베티스', '베티', '#0BB363', { formation: '4-2-3-1' }),
  team('sevilla', 'football', 'laliga', '세비야', '세비야', '세비', '#D81E05', { formation: '4-2-3-1' }),
  team('valencia', 'football', 'laliga', '발렌시아', '발렌시아', '발렌', '#F18E00', { formation: '4-4-2' }),
  team('girona', 'football', 'laliga', '지로나', '지로나', '지로', '#CD2534', { formation: '4-2-3-1' }),
  // 분데스리가 (v2.5.0)
  team('leverkusen', 'football', 'bundesliga', '바이어 레버쿠젠', '레버쿠젠', '레버', '#E32221', { formation: '3-4-3' }),
  team('leipzig', 'football', 'bundesliga', 'RB 라이프치히', '라이프치히', '라이', '#DD0741', { formation: '4-2-2-2' }),
  team('stuttgart', 'football', 'bundesliga', 'VfB 슈투트가르트', '슈투트가르트', '슈투', '#E32219', { formation: '4-2-3-1' }),
  team('frankfurt', 'football', 'bundesliga', '아인트라흐트 프랑크푸르트', '프랑크푸르트', '프랑', '#E1000F', { formation: '4-2-3-1' }),
  team('freiburg', 'football', 'bundesliga', 'SC 프라이부르크', '프라이부르크', '프라', '#C4122F', { formation: '4-4-2' }),
  team('gladbach', 'football', 'bundesliga', '보루시아 묀헨글라드바흐', '글라드바흐', '글라', '#00A650', { formation: '4-2-3-1' }),
  team('wolfsburg', 'football', 'bundesliga', 'VfL 볼프스부르크', '볼프스부르크', '볼프', '#65B32E', { formation: '4-2-3-1' }),
  team('mainz', 'football', 'bundesliga', '마인츠 05', '마인츠', '마인', '#C3141E', { formation: '3-4-2-1' }),
  // 세리에A (v2.5.0)
  team('inter', 'football', 'seriea', '인터밀란', '인터밀란', '인터', '#0068A8', { formation: '3-5-2' }),
  team('acmilan', 'football', 'seriea', 'AC밀란', 'AC밀란', '밀란', '#FB090B', { formation: '4-2-3-1' }),
  team('juventus', 'football', 'seriea', '유벤투스', '유벤투스', '유벤', '#111827', { formation: '4-2-3-1' }),
  team('napoli', 'football', 'seriea', '나폴리', '나폴리', '나폴', '#12A0D7', { formation: '4-3-3' }),
  team('atalanta', 'football', 'seriea', '아탈란타', '아탈란타', '아탈', '#1E71B8', { formation: '3-4-2-1' }),
  team('roma', 'football', 'seriea', 'AS로마', '로마', '로마', '#8E1F2F', { formation: '3-4-2-1' }),
  team('lazio', 'football', 'seriea', '라치오', '라치오', '라치', '#6FB8E8', { formation: '4-3-3' }),
  team('fiorentina', 'football', 'seriea', '피오렌티나', '피오렌티나', '피오', '#5B2A86', { formation: '4-2-3-1' }),
  team('bologna', 'football', 'seriea', '볼로냐', '볼로냐', '볼로', '#A21C26', { formation: '4-2-3-1' }),
  team('torino', 'football', 'seriea', '토리노', '토리노', '토리', '#8B1A2B', { formation: '3-5-2' }),
  // 리그1 (v2.5.0)
  team('psg', 'football', 'ligue1', '파리 생제르맹', 'PSG', 'PSG', '#004170', { formation: '4-3-3' }),
  team('monaco', 'football', 'ligue1', 'AS 모나코', '모나코', '모나', '#E4002B', { formation: '4-2-3-1' }),
  team('marseille', 'football', 'ligue1', '마르세유', '마르세유', '마르', '#2FAEE0', { formation: '4-3-3' }),
  team('lille', 'football', 'ligue1', '릴', '릴', '릴', '#E01E2B', { formation: '4-2-3-1' }),
  team('lyon', 'football', 'ligue1', '리옹', '리옹', '리옹', '#1A2B6D', { formation: '4-2-3-1' }),
  team('nice', 'football', 'ligue1', '니스', '니스', '니스', '#C8102E', { formation: '4-3-3' }),
  team('lens', 'football', 'ligue1', '랑스', '랑스', '랑스', '#FFD100', { formation: '3-4-2-1' }),
  team('rennes', 'football', 'ligue1', '스타드 렌', '렌', '렌', '#E13327', { formation: '4-4-2' }),
  team('brest', 'football', 'ligue1', '브레스트', '브레스트', '브레', '#D71920', { formation: '4-4-2' }),
  team('strasbourg', 'football', 'ligue1', '스트라스부르', '스트라스부르', '스트', '#009FE3', { formation: '4-2-3-1' }),

  // 농구 — KBL
  team('seoul-sk', 'basketball', 'kbl', '서울 SK 나이츠', '서울 SK', 'SK', '#C8102E'),
  team('wonju-db', 'basketball', 'kbl', '원주 DB 프로미', '원주 DB', 'DB', '#0B7A4B'),
  team('changwon-lg', 'basketball', 'kbl', '창원 LG 세이커스', '창원 LG', 'LG', '#A50034'),
  team('suwon-kt', 'basketball', 'kbl', '수원 KT 소닉붐', '수원 KT', 'KT', '#1F1F1F'),
  team('ulsan-mobis', 'basketball', 'kbl', '울산 현대모비스', '현대모비스', '모비', '#1B3B6F'),
  team('anyang-kgc', 'basketball', 'kbl', '안양 정관장', '안양 정관장', '정관', '#A6192E'),
  team('goyang-sono', 'basketball', 'kbl', '고양 소노', '고양 소노', '소노', '#1F6FB2'),
  team('daegu-kogas', 'basketball', 'kbl', '대구 한국가스공사', '한국가스공사', '가스', '#0C7C8C'),
  team('seoul-samsung', 'basketball', 'kbl', '서울 삼성 썬더스', '서울 삼성', '삼성', '#1D428A'),
  team('busan-kcc', 'basketball', 'kbl', '부산 KCC 이지스', '부산 KCC', 'KCC', '#D97706'),
  // 농구 — WKBL
  team('kb-stars', 'basketball', 'wkbl', '청주 KB 스타즈', '청주 KB', 'KB', '#B5122B'),
  team('bnk', 'basketball', 'wkbl', '부산 BNK 썸', '부산 BNK', 'BNK', '#C2185B'),
  team('samsung-life', 'basketball', 'wkbl', '용인 삼성생명', '삼성생명', '생명', '#1D428A'),
  team('woori-won', 'basketball', 'wkbl', '아산 우리은행', '우리은행', '우리', '#1B4E9B'),
  team('shinhan', 'basketball', 'wkbl', '인천 신한은행', '신한은행', '신한', '#1B5FAA'),
  team('hana', 'basketball', 'wkbl', '부천 하나은행', '하나은행', '하나', '#0D8070'),
  // 농구 — NBA (v2.4.0 · 동부 8 + 서부 8)
  team('nba-bos', 'basketball', 'nba', '보스턴 셀틱스', '보스턴', 'BOS', '#007A33'),
  team('nba-nyk', 'basketball', 'nba', '뉴욕 닉스', '뉴욕', 'NYK', '#006BB6'),
  team('nba-mil', 'basketball', 'nba', '밀워키 벅스', '밀워키', 'MIL', '#00471B'),
  team('nba-cle', 'basketball', 'nba', '클리블랜드 캐벌리어스', '클리블랜드', 'CLE', '#860038'),
  team('nba-orl', 'basketball', 'nba', '올랜도 매직', '올랜도', 'ORL', '#0077C0'),
  team('nba-mia', 'basketball', 'nba', '마이애미 히트', '마이애미', 'MIA', '#98002E'),
  team('nba-phi', 'basketball', 'nba', '필라델피아 76ers', '필라델피아', 'PHI', '#0056A4'),
  team('nba-ind', 'basketball', 'nba', '인디애나 페이서스', '인디애나', 'IND', '#002D62'),
  team('nba-den', 'basketball', 'nba', '덴버 너기츠', '덴버', 'DEN', '#0E2240'),
  team('nba-okc', 'basketball', 'nba', '오클라호마시티 썬더', 'OKC', 'OKC', '#007AC1'),
  team('nba-min', 'basketball', 'nba', '미네소타 팀버울브스', '미네소타', 'MIN', '#0C2340'),
  team('nba-lal', 'basketball', 'nba', 'LA 레이커스', 'LAL', 'LAL', '#552583'),
  team('nba-gsw', 'basketball', 'nba', '골든스테이트 워리어스', 'GSW', 'GSW', '#0B3D91'),
  team('nba-dal', 'basketball', 'nba', '댈러스 매버릭스', '댈러스', 'DAL', '#00538C'),
  team('nba-lac', 'basketball', 'nba', 'LA 클리퍼스', 'LAC', 'LAC', '#D50032'),
  team('nba-phx', 'basketball', 'nba', '피닉스 선즈', '피닉스', 'PHX', '#1D1160'),

  // 배구 — V리그 남자부
  team('koreanair', 'volleyball', 'vleague_m', '인천 대한항공', '대한항공', '대한', '#1E3A8A'),
  team('hyundai-capital', 'volleyball', 'vleague_m', '천안 현대캐피탈', '현대캐피탈', '현대', '#1B3B6F'),
  team('okman', 'volleyball', 'vleague_m', '안산 OK저축은행', 'OK저축은행', 'OK', '#D22B2B'),
  team('kepco', 'volleyball', 'vleague_m', '수원 한국전력', '한국전력', '한전', '#E0691A'),
  team('samsung-fire', 'volleyball', 'vleague_m', '대전 삼성화재', '삼성화재', '화재', '#1D428A'),
  team('kb-ins', 'volleyball', 'vleague_m', '의정부 KB손해보험', 'KB손해보험', 'KB손', '#8A6D00'),
  team('woori-card', 'volleyball', 'vleague_m', '서울 우리카드', '우리카드', '우리', '#1B4E9B'),
  // 배구 — V리그 여자부
  team('heungkuk', 'volleyball', 'vleague_w', '인천 흥국생명', '흥국생명', '흥국', '#C2185B'),
  team('hyundai-e', 'volleyball', 'vleague_w', '수원 현대건설', '현대건설', '건설', '#1B3B6F'),
  team('red-sparks', 'volleyball', 'vleague_w', '대전 정관장', '정관장', '정관', '#A6192E'),
  team('gs-caltex', 'volleyball', 'vleague_w', '서울 GS칼텍스', 'GS칼텍스', 'GS', '#1E5AA8'),
  team('ibk', 'volleyball', 'vleague_w', '화성 IBK기업은행', 'IBK기업은행', 'IBK', '#0D6E8A'),
  team('dodram', 'volleyball', 'vleague_w', '김천 한국도로공사', '한국도로공사', '도로', '#2E7BB5'),
  team('pepper', 'volleyball', 'vleague_w', '광주 페퍼저축은행', '페퍼저축은행', '페퍼', '#D97706'),

  // 야구 — KBO
  team('kia', 'baseball', 'kbo', 'KIA 타이거즈', 'KIA', 'KIA', '#D0112B'),
  team('lg', 'baseball', 'kbo', 'LG 트윈스', 'LG', 'LG', '#B01E3C'),
  team('samsung-lions', 'baseball', 'kbo', '삼성 라이온즈', '삼성', '삼성', '#1D428A'),
  team('doosan', 'baseball', 'kbo', '두산 베어스', '두산', '두산', '#131230'),
  team('ssg', 'baseball', 'kbo', 'SSG 랜더스', 'SSG', 'SSG', '#CE0E2D'),
  team('lotte', 'baseball', 'kbo', '롯데 자이언츠', '롯데', '롯데', '#0B3B6F'),
  team('hanwha', 'baseball', 'kbo', '한화 이글스', '한화', '한화', '#E35205'),
  team('nc', 'baseball', 'kbo', 'NC 다이노스', 'NC', 'NC', '#315288'),
  team('kt', 'baseball', 'kbo', 'KT 위즈', 'KT', 'KT', '#231F20'),
  team('kiwoom', 'baseball', 'kbo', '키움 히어로즈', '키움', '키움', '#7A0E2E'),

  // 야구 — MLB (v2.4.0 · 한국인 선수 소속·인기 구단 16팀)
  team('lad', 'baseball', 'mlb', 'LA 다저스', 'LAD', 'LAD', '#005A9C'),
  team('sd', 'baseball', 'mlb', '샌디에이고 파드리스', 'SD', 'SD', '#2F241D'),
  team('sf', 'baseball', 'mlb', '샌프란시스코 자이언츠', 'SF', 'SF', '#FD5A1E'),
  team('nyy', 'baseball', 'mlb', '뉴욕 양키스', 'NYY', 'NYY', '#132448'),
  team('nym', 'baseball', 'mlb', '뉴욕 메츠', 'NYM', 'NYM', '#002D72'),
  team('bos', 'baseball', 'mlb', '보스턴 레드삭스', 'BOS', 'BOS', '#BD3039'),
  team('phi', 'baseball', 'mlb', '필라델피아 필리스', 'PHI', 'PHI', '#E81828'),
  team('atl', 'baseball', 'mlb', '애틀랜타 브레이브스', 'ATL', 'ATL', '#CE1141'),
  team('hou', 'baseball', 'mlb', '휴스턴 애스트로스', 'HOU', 'HOU', '#0B2A4A'),
  team('tex', 'baseball', 'mlb', '텍사스 레인저스', 'TEX', 'TEX', '#003278'),
  team('ari', 'baseball', 'mlb', '애리조나 다이아몬드백스', 'ARI', 'ARI', '#A71930'),
  team('tor', 'baseball', 'mlb', '토론토 블루제이스', 'TOR', 'TOR', '#134A8E'),
  team('chc', 'baseball', 'mlb', '시카고 컵스', 'CHC', 'CHC', '#0E3386'),
  team('sea', 'baseball', 'mlb', '시애틀 매리너스', 'SEA', 'SEA', '#0C2C56'),
  team('bal', 'baseball', 'mlb', '볼티모어 오리올스', 'BAL', 'BAL', '#DF4601'),
  team('cle', 'baseball', 'mlb', '클리블랜드 가디언스', 'CLE', 'CLE', '#E31937'),
];

// -----------------------------------------------------------------------------
// 1-b. 구단 크레스트 팔레트 (v2.1) — 공식 로고·마스코트·전용 서체는 쓰지 않고
//      구단을 연상시키는 색 조합 + 기하학 패턴(세로줄·밴드·사시·핀스트라이프·하프·셰브론·다이아·호프스)만
//      자체 디자인한 벡터 엠블럼용 값. app.js emblemSvg() 가 종목별 실루엣에 입힌다.
// -----------------------------------------------------------------------------
const TEAM_CREST = {
  // 축구 — K리그1
  incheon: { color: '#0052A5', color2: '#111827', pattern: 'stripes' },
  fcseoul: { color: '#C8102E', color2: '#111827', pattern: 'stripes' },
  ulsan: { color: '#003B95', color2: '#F4C300', pattern: 'band' },
  jeonbuk: { color: '#006B3F', color2: '#7FD36B', pattern: 'pinstripe' },
  pohang: { color: '#C92A2A', color2: '#111827', pattern: 'hoops' },
  suwonfc: { color: '#1B4E9B', color2: '#D71920', pattern: 'half' },
  daejeon: { color: '#7A1F3D', color2: '#C9A45C', pattern: 'chevron' },
  gwangju: { color: '#14245C', color2: '#F2C200', pattern: 'sash' },
  gangwon: { color: '#F36F21', color2: '#0E6B3F', pattern: 'sash' },
  jeju: { color: '#B23A48', color2: '#111827', pattern: 'hoops' },
  daegu: { color: '#009FE3', color2: '#11284F', pattern: 'band' },
  gimcheon: { color: '#8A1E2D', color2: '#D9C7A1', pattern: 'chevron' },
  // 축구 — K리그2 (v2.4.0 전 구단)
  suwonsamsung: { color: '#1B4E9B', color2: '#E23A3A', pattern: 'stripes' },
  busan: { color: '#B02A30', color2: '#111827', pattern: 'stripes' },
  'seoul-eland': { color: '#0F1B2D', color2: '#E11D2E', pattern: 'sash' },
  jeonnam: { color: '#C41E3A', color2: '#FFD100', pattern: 'chevron' },
  bucheon: { color: '#D6001C', color2: '#1A1A1A', pattern: 'half' },
  'chungnam-asan': { color: '#0C4DA2', color2: '#E63946', pattern: 'band' },
  gyeongnam: { color: '#CF0A2C', color2: '#FFFFFF', pattern: 'hoops' },
  gimpo: { color: '#F2A900', color2: '#1C2B4A', pattern: 'band' },
  cheongju: { color: '#5E2CA5', color2: '#F1C40F', pattern: 'chevron' },
  seongnam: { color: '#1B1B1B', color2: '#F2C200', pattern: 'half' },
  cheonan: { color: '#0A4DA6', color2: '#FFFFFF', pattern: 'sash' },
  ansan: { color: '#00834D', color2: '#FFFFFF', pattern: 'stripes' },
  hwaseong: { color: '#0072CE', color2: '#FFFFFF', pattern: 'chevron' },
  gimhae: { color: '#12284C', color2: '#E03A3E', pattern: 'band' },
  yongin: { color: '#E5007D', color2: '#FFFFFF', pattern: 'diamond' },
  paju: { color: '#F36C21', color2: '#12284C', pattern: 'sash' },
  // 축구 — 해외
  tottenham: { color: '#1A2A57', color2: '#FFFFFF', pattern: 'pinstripe' },
  arsenal: { color: '#C8102E', color2: '#FFFFFF', pattern: 'band' },
  bayern: { color: '#DC052D', color2: '#FFFFFF', pattern: 'diamond' },
  dortmund: { color: '#FDE100', color2: '#111827', pattern: 'stripes' },
  // 유럽 5대 리그 신규 46팀 (v2.5.0)
  liverpool: { color: '#C8102E', color2: '#00B2A9', pattern: 'stripes' },
  mancity: { color: '#6CABDD', color2: '#1C2C5B', pattern: 'band' },
  chelsea: { color: '#034694', color2: '#DBA111', pattern: 'band' },
  manutd: { color: '#DA291C', color2: '#FBE122', pattern: 'sash' },
  newcastle: { color: '#241F20', color2: '#FFFFFF', pattern: 'stripes' },
  astonvilla: { color: '#670E36', color2: '#95BFE5', pattern: 'half' },
  brighton: { color: '#0057B8', color2: '#FFFFFF', pattern: 'stripes' },
  westham: { color: '#7A263A', color2: '#1BB1E7', pattern: 'band' },
  realmadrid: { color: '#EDEDED', color2: '#FEBE10', pattern: 'sash' },
  barcelona: { color: '#A50044', color2: '#004D98', pattern: 'stripes' },
  atletico: { color: '#CB3524', color2: '#272E61', pattern: 'stripes' },
  athletic: { color: '#EE2523', color2: '#FFFFFF', pattern: 'stripes' },
  sociedad: { color: '#0067B1', color2: '#FFFFFF', pattern: 'stripes' },
  villarreal: { color: '#FFE667', color2: '#005187', pattern: 'band' },
  betis: { color: '#0BB363', color2: '#FFFFFF', pattern: 'stripes' },
  sevilla: { color: '#D81E05', color2: '#FFFFFF', pattern: 'half' },
  valencia: { color: '#F18E00', color2: '#111827', pattern: 'chevron' },
  girona: { color: '#CD2534', color2: '#FFFFFF', pattern: 'hoops' },
  leverkusen: { color: '#E32221', color2: '#111827', pattern: 'band' },
  leipzig: { color: '#DD0741', color2: '#FFFFFF', pattern: 'sash' },
  stuttgart: { color: '#E32219', color2: '#FFFFFF', pattern: 'hoops' },
  frankfurt: { color: '#E1000F', color2: '#111827', pattern: 'stripes' },
  freiburg: { color: '#C4122F', color2: '#111827', pattern: 'diamond' },
  gladbach: { color: '#00A650', color2: '#111827', pattern: 'chevron' },
  wolfsburg: { color: '#65B32E', color2: '#111827', pattern: 'hoops' },
  mainz: { color: '#C3141E', color2: '#FFFFFF', pattern: 'chevron' },
  inter: { color: '#0068A8', color2: '#111827', pattern: 'stripes' },
  acmilan: { color: '#FB090B', color2: '#111827', pattern: 'stripes' },
  juventus: { color: '#111827', color2: '#FFFFFF', pattern: 'stripes' },
  napoli: { color: '#12A0D7', color2: '#FFFFFF', pattern: 'band' },
  atalanta: { color: '#1E71B8', color2: '#111827', pattern: 'stripes' },
  roma: { color: '#8E1F2F', color2: '#F0BC42', pattern: 'chevron' },
  lazio: { color: '#6FB8E8', color2: '#FFFFFF', pattern: 'band' },
  fiorentina: { color: '#5B2A86', color2: '#FFFFFF', pattern: 'diamond' },
  bologna: { color: '#A21C26', color2: '#1A2E5A', pattern: 'half' },
  torino: { color: '#8B1A2B', color2: '#FFFFFF', pattern: 'hoops' },
  psg: { color: '#004170', color2: '#DA291C', pattern: 'band' },
  monaco: { color: '#E4002B', color2: '#FFFFFF', pattern: 'sash' },
  marseille: { color: '#2FAEE0', color2: '#FFFFFF', pattern: 'diamond' },
  lille: { color: '#E01E2B', color2: '#1D2B53', pattern: 'stripes' },
  lyon: { color: '#1A2B6D', color2: '#D71920', pattern: 'band' },
  nice: { color: '#C8102E', color2: '#111827', pattern: 'half' },
  lens: { color: '#FFD100', color2: '#D71920', pattern: 'stripes' },
  rennes: { color: '#E13327', color2: '#111827', pattern: 'sash' },
  brest: { color: '#D71920', color2: '#FFFFFF', pattern: 'band' },
  strasbourg: { color: '#009FE3', color2: '#FFFFFF', pattern: 'hoops' },

  // 농구 — KBL
  'seoul-sk': { color: '#D32F2F', color2: '#111827', pattern: 'stripes' },
  'wonju-db': { color: '#006A4E', color2: '#FFFFFF', pattern: 'band' },
  'changwon-lg': { color: '#C8102E', color2: '#F5B700', pattern: 'sash' },
  'suwon-kt': { color: '#1C1C1C', color2: '#D32F2F', pattern: 'stripes' },
  'ulsan-mobis': { color: '#1B3B6F', color2: '#E43D30', pattern: 'chevron' },
  'anyang-kgc': { color: '#A6192E', color2: '#E0B25C', pattern: 'pinstripe' },
  'goyang-sono': { color: '#1F6FB2', color2: '#10254A', pattern: 'band' },
  'daegu-kogas': { color: '#0C7C8C', color2: '#FFD23F', pattern: 'sash' },
  'seoul-samsung': { color: '#1D428A', color2: '#C8102E', pattern: 'half' },
  'busan-kcc': { color: '#002B5C', color2: '#B8C4D6', pattern: 'band' },
  // 농구 — WKBL
  'kb-stars': { color: '#B5122B', color2: '#F5B700', pattern: 'stripes' },
  bnk: { color: '#C2185B', color2: '#3B0A24', pattern: 'band' },
  'samsung-life': { color: '#1D428A', color2: '#FFFFFF', pattern: 'hoops' },
  'woori-won': { color: '#1B4E9B', color2: '#00A3E0', pattern: 'sash' },
  shinhan: { color: '#1B5FAA', color2: '#00A9E0', pattern: 'band' },
  hana: { color: '#0D8070', color2: '#F5B700', pattern: 'chevron' },
  // 농구 — NBA (v2.4.0)
  'nba-bos': { color: '#007A33', color2: '#BA9653', pattern: 'sash' },
  'nba-nyk': { color: '#006BB6', color2: '#F58426', pattern: 'band' },
  'nba-mil': { color: '#00471B', color2: '#EEE1C6', pattern: 'stripes' },
  'nba-cle': { color: '#860038', color2: '#FDBB30', pattern: 'diamond' },
  'nba-orl': { color: '#0077C0', color2: '#C4CED4', pattern: 'pinstripe' },
  'nba-mia': { color: '#98002E', color2: '#F9A01B', pattern: 'hoops' },
  'nba-phi': { color: '#0056A4', color2: '#ED174C', pattern: 'half' },
  'nba-ind': { color: '#002D62', color2: '#FDBB30', pattern: 'chevron' },
  'nba-den': { color: '#0E2240', color2: '#FEC524', pattern: 'band' },
  'nba-okc': { color: '#007AC1', color2: '#EF3B24', pattern: 'chevron' },
  'nba-min': { color: '#0C2340', color2: '#78BE20', pattern: 'sash' },
  'nba-lal': { color: '#552583', color2: '#FDB927', pattern: 'pinstripe' },
  'nba-gsw': { color: '#0B3D91', color2: '#FFC72C', pattern: 'stripes' },
  'nba-dal': { color: '#00538C', color2: '#B8C4D6', pattern: 'sash' },
  'nba-lac': { color: '#D50032', color2: '#1D428A', pattern: 'half' },
  'nba-phx': { color: '#1D1160', color2: '#E56020', pattern: 'diamond' },

  // 배구 — V리그 남자부
  koreanair: { color: '#009FE3', color2: '#0B2B5C', pattern: 'band' },
  'hyundai-capital': { color: '#1B3B6F', color2: '#E23A3A', pattern: 'chevron' },
  okman: { color: '#D22B2B', color2: '#111827', pattern: 'stripes' },
  kepco: { color: '#E0691A', color2: '#123B6D', pattern: 'sash' },
  'samsung-fire': { color: '#1D428A', color2: '#E23A3A', pattern: 'half' },
  'kb-ins': { color: '#F5B700', color2: '#111827', pattern: 'stripes' },
  'woori-card': { color: '#1B4E9B', color2: '#00A3E0', pattern: 'pinstripe' },
  // 배구 — V리그 여자부
  heungkuk: { color: '#D81B60', color2: '#7A0C35', pattern: 'hoops' },
  'hyundai-e': { color: '#00703C', color2: '#14305E', pattern: 'band' },
  'red-sparks': { color: '#A6192E', color2: '#E0B25C', pattern: 'diamond' },
  'gs-caltex': { color: '#1E5AA8', color2: '#E23A3A', pattern: 'sash' },
  ibk: { color: '#0D6E8A', color2: '#F5B700', pattern: 'chevron' },
  dodram: { color: '#2E7BB5', color2: '#0D2B52', pattern: 'band' },
  pepper: { color: '#D97706', color2: '#1C1C1C', pattern: 'stripes' },

  // 야구 — KBO
  kia: { color: '#EA0029', color2: '#111827', pattern: 'stripes' },
  lg: { color: '#C30452', color2: '#FFFFFF', pattern: 'pinstripe' },
  'samsung-lions': { color: '#074CA1', color2: '#C8102E', pattern: 'band' },
  doosan: { color: '#131230', color2: '#FFFFFF', pattern: 'pinstripe' },
  ssg: { color: '#CE0E2D', color2: '#F5B700', pattern: 'sash' },
  lotte: { color: '#041E42', color2: '#D71920', pattern: 'band' },
  hanwha: { color: '#FC4E00', color2: '#111827', pattern: 'stripes' },
  nc: { color: '#315288', color2: '#E0B25C', pattern: 'diamond' },
  kt: { color: '#1A1A1A', color2: '#D32F2F', pattern: 'pinstripe' },
  kiwoom: { color: '#570514', color2: '#C9A45C', pattern: 'chevron' },
  // 야구 — MLB (v2.4.0)
  lad: { color: '#005A9C', color2: '#EF3E42', pattern: 'stripes' },
  sd: { color: '#2F241D', color2: '#FFC425', pattern: 'band' },
  sf: { color: '#FD5A1E', color2: '#27251F', pattern: 'half' },
  nyy: { color: '#132448', color2: '#C4CED4', pattern: 'hoops' },
  nym: { color: '#002D72', color2: '#FF5910', pattern: 'pinstripe' },
  bos: { color: '#BD3039', color2: '#0C2340', pattern: 'chevron' },
  phi: { color: '#E81828', color2: '#002D72', pattern: 'sash' },
  atl: { color: '#CE1141', color2: '#13274F', pattern: 'diamond' },
  hou: { color: '#0B2A4A', color2: '#EB6E1F', pattern: 'band' },
  tex: { color: '#003278', color2: '#C0111F', pattern: 'half' },
  ari: { color: '#A71930', color2: '#E3D4AD', pattern: 'stripes' },
  tor: { color: '#134A8E', color2: '#E8291C', pattern: 'band' },
  chc: { color: '#0E3386', color2: '#CC3433', pattern: 'pinstripe' },
  sea: { color: '#0C2C56', color2: '#005C5C', pattern: 'chevron' },
  bal: { color: '#DF4601', color2: '#111827', pattern: 'diamond' },
  cle: { color: '#E31937', color2: '#0C2340', pattern: 'sash' },
};
for (const t of TEAM_LIST) {
  const c = TEAM_CREST[t.id];
  if (!c) continue;
  if (c.color) t.color = c.color;
  t.color2 = c.color2 || '#111827';
  t.pattern = c.pattern || 'stripes';
}

export const TEAMS = Object.fromEntries(TEAM_LIST.map((t) => [t.id, t]));

// -----------------------------------------------------------------------------
// 1-a-2. v2.6.0 — 팀 영문명·약자·별칭 (영문 검색용: EPL·NBA·MLB·KBO·K리그1 + 유럽 주요 구단)
//   team() 인자에 넣지 않고 한 곳에서 매핑한다. [영문명, 약자, ...별칭]
// -----------------------------------------------------------------------------
const TEAM_EN = {
  // K리그1
  incheon: ['Incheon United', 'INC'], fcseoul: ['FC Seoul', 'SEO', 'Seoul FC'], ulsan: ['Ulsan HD', 'ULS'],
  jeonbuk: ['Jeonbuk Hyundai Motors', 'JEO'], pohang: ['Pohang Steelers', 'POH'], suwonfc: ['Suwon FC', 'SUW'],
  daejeon: ['Daejeon Hana Citizen', 'DAE'], gwangju: ['Gwangju FC', 'GWA'], gangwon: ['Gangwon FC', 'GAN'],
  jeju: ['Jeju SK', 'JEJ'], daegu: ['Daegu FC', 'DAG'], gimcheon: ['Gimcheon Sangmu', 'GIM'],
  // EPL
  tottenham: ['Tottenham Hotspur', 'TOT', 'Spurs'], arsenal: ['Arsenal', 'ARS'], liverpool: ['Liverpool', 'LIV'],
  mancity: ['Manchester City', 'MCI', 'Man City'], chelsea: ['Chelsea', 'CHE'], manutd: ['Manchester United', 'MUN', 'Man Utd'],
  newcastle: ['Newcastle United', 'NEW'], astonvilla: ['Aston Villa', 'AVL'], brighton: ['Brighton & Hove Albion', 'BHA', 'Brighton'],
  westham: ['West Ham United', 'WHU', 'West Ham'],
  // 유럽 주요 구단
  bayern: ['Bayern Munich', 'FCB', 'Bayern'], dortmund: ['Borussia Dortmund', 'BVB', 'Dortmund'],
  realmadrid: ['Real Madrid', 'RMA'], barcelona: ['FC Barcelona', 'BAR', 'Barca'], atletico: ['Atletico Madrid', 'ATM'],
  inter: ['Inter Milan', 'INT', 'Inter'], acmilan: ['AC Milan', 'MIL'], juventus: ['Juventus', 'JUV'],
  napoli: ['Napoli', 'NAP'], psg: ['Paris Saint-Germain', 'PSG', 'Paris'], marseille: ['Olympique Marseille', 'OM'],
  lyon: ['Olympique Lyonnais', 'OL'], monaco: ['AS Monaco', 'ASM'], lille: ['LOSC Lille', 'LIL'],
  leverkusen: ['Bayer Leverkusen', 'B04'], leipzig: ['RB Leipzig', 'RBL'],
  // NBA
  'nba-bos': ['Boston Celtics', 'BOS'], 'nba-nyk': ['New York Knicks', 'NYK'], 'nba-mil': ['Milwaukee Bucks', 'MIL'],
  'nba-cle': ['Cleveland Cavaliers', 'CLE'], 'nba-orl': ['Orlando Magic', 'ORL'], 'nba-mia': ['Miami Heat', 'MIA'],
  'nba-phi': ['Philadelphia 76ers', 'PHI', 'Sixers'], 'nba-ind': ['Indiana Pacers', 'IND'], 'nba-den': ['Denver Nuggets', 'DEN'],
  'nba-okc': ['Oklahoma City Thunder', 'OKC'], 'nba-min': ['Minnesota Timberwolves', 'MIN'], 'nba-lal': ['Los Angeles Lakers', 'LAL', 'Lakers'],
  'nba-gsw': ['Golden State Warriors', 'GSW', 'Warriors'], 'nba-dal': ['Dallas Mavericks', 'DAL', 'Mavs'], 'nba-lac': ['LA Clippers', 'LAC', 'Clippers'],
  'nba-phx': ['Phoenix Suns', 'PHX', 'Suns'],
  // KBO
  kia: ['KIA Tigers', 'KIA'], lg: ['LG Twins', 'LG'], 'samsung-lions': ['Samsung Lions', 'SAM'], doosan: ['Doosan Bears', 'DOO'],
  ssg: ['SSG Landers', 'SSG'], lotte: ['Lotte Giants', 'LOT'], hanwha: ['Hanwha Eagles', 'HAN'], nc: ['NC Dinos', 'NC'],
  kt: ['KT Wiz', 'KT'], kiwoom: ['Kiwoom Heroes', 'KIW'],
  // MLB
  lad: ['Los Angeles Dodgers', 'LAD', 'Dodgers'], sd: ['San Diego Padres', 'SD', 'Padres'], sf: ['San Francisco Giants', 'SF', 'Giants'],
  nyy: ['New York Yankees', 'NYY', 'Yankees'], nym: ['New York Mets', 'NYM', 'Mets'], bos: ['Boston Red Sox', 'BOS', 'Red Sox'],
  phi: ['Philadelphia Phillies', 'PHI', 'Phillies'], atl: ['Atlanta Braves', 'ATL', 'Braves'], hou: ['Houston Astros', 'HOU', 'Astros'],
  tex: ['Texas Rangers', 'TEX', 'Rangers'], ari: ['Arizona Diamondbacks', 'ARI', 'Diamondbacks'], tor: ['Toronto Blue Jays', 'TOR', 'Blue Jays'],
  chc: ['Chicago Cubs', 'CHC', 'Cubs'], sea: ['Seattle Mariners', 'SEA', 'Mariners'], bal: ['Baltimore Orioles', 'BAL', 'Orioles'],
  cle: ['Cleveland Guardians', 'CLE', 'Guardians'],
};
for (const t of TEAM_LIST) {
  const e = TEAM_EN[t.id];
  if (!e) continue;
  t.en = e[0];
  t.abbr = e[1];
  t.aliases = e.slice(2);
}

// v2.6.0 — 코리안리거 전체보기 추가 선수 (정식 리그 편성은 12/30 실데이터 연결 때 맞춘다)
export const KOREAN_EXTRA = [
  { name: '이재성', teamId: 'mainz', sport: 'football', pos: 'MF', note: '마인츠 05 미드필더' },
  { name: '황희찬', teamId: '', teamName: '울버햄튼', sport: 'football', pos: 'FW', note: '울버햄튼 공격수 · 리그 준비 중' },
  { name: '김지수', teamId: '', teamName: '브렌트퍼드', sport: 'football', pos: 'DF', note: '브렌트퍼드 수비수 · 리그 준비 중' },
  { name: '정우영', teamId: '', teamName: '우니온 베를린', sport: 'football', pos: 'MF', note: '우니온 베를린 미드필더 · 리그 준비 중' },
];

// -----------------------------------------------------------------------------
// 1-c. 실사 팀 로고 URL 맵 (v2.3) — TheSportsDB 무료 공개 API(searchteams)가 반환한
//      공개 strBadge 이미지 URL 만 참조한다. 로고 파일을 우리 저장소에 복사·재배포하지 않음.
//      2026-12-25 조회·검증: HTTP 200 · image/* · strSport 일치 · strTeam 이름 일치 → 143 / 150
//      (v2.5.0 에서 유럽 5대 리그 신규 46팀 전부 매칭 · 기존 97 유지 · WKBL 5·배구 2 미매칭 7)
//      DB 에 없는 7개 구단(kb-stars·bnk·woori-won·shinhan·hana·red-sparks·pepper)은
//      맵에 넣지 않는다 → app.js 가 emblemSvg() 벡터 크레스트로 자동 폴백.
//      생성 스크립트: scripts/fetch_team_logos.py · 검증 상세: data/team_logos.json
// -----------------------------------------------------------------------------
export const TEAM_LOGOS = {
  'incheon': 'https://r2.thesportsdb.com/images/media/team/badge/2no9nq1579473100.png',
  'fcseoul': 'https://r2.thesportsdb.com/images/media/team/badge/31z1zf1579473186.png',
  'ulsan': 'https://r2.thesportsdb.com/images/media/team/badge/0wooic1706533767.png',
  'jeonbuk': 'https://r2.thesportsdb.com/images/media/team/badge/8jif3b1747853225.png',
  'pohang': 'https://r2.thesportsdb.com/images/media/team/badge/63jst01769097748.png',
  'suwonfc': 'https://r2.thesportsdb.com/images/media/team/badge/x39pm41589559443.png',
  'daejeon': 'https://r2.thesportsdb.com/images/media/team/badge/o9z6eq1589558557.png',
  'gwangju': 'https://r2.thesportsdb.com/images/media/team/badge/uuzr4x1579473084.png',
  'gangwon': 'https://r2.thesportsdb.com/images/media/team/badge/c4igx71579729617.png',
  'jeju': 'https://r2.thesportsdb.com/images/media/team/badge/hna7ae1736207131.png',
  'daegu': 'https://r2.thesportsdb.com/images/media/team/badge/xzjzn11579473073.png',
  'gimcheon': 'https://r2.thesportsdb.com/images/media/team/badge/g4cjyk1609536787.png',
  'suwonsamsung': 'https://r2.thesportsdb.com/images/media/team/badge/ym5u611579473171.png',
  'busan': 'https://r2.thesportsdb.com/images/media/team/badge/rc0vie1579473061.png',
  'seoul-eland': 'https://r2.thesportsdb.com/images/media/team/badge/arwcqk1589559335.png',
  'jeonnam': 'https://r2.thesportsdb.com/images/media/team/badge/fgmush1643552285.png',
  'bucheon': 'https://r2.thesportsdb.com/images/media/team/badge/mhcuwe1589557777.png',
  'chungnam-asan': 'https://r2.thesportsdb.com/images/media/team/badge/1tyyd81589558128.png',
  'gyeongnam': 'https://r2.thesportsdb.com/images/media/team/badge/nzy70n1581348710.png',
  'gimpo': 'https://r2.thesportsdb.com/images/media/team/badge/wz3j6u1643554653.png',
  'cheongju': 'https://r2.thesportsdb.com/images/media/team/badge/mfbqxb1675284633.png',
  'seongnam': 'https://r2.thesportsdb.com/images/media/team/badge/cjt4z31769097634.png',
  'cheonan': 'https://r2.thesportsdb.com/images/media/team/badge/k53cdm1675284630.png',
  'ansan': 'https://r2.thesportsdb.com/images/media/team/badge/gexjp81589557325.png',
  'hwaseong': 'https://r2.thesportsdb.com/images/media/team/badge/fej1mc1736208077.png',
  'gimhae': 'https://r2.thesportsdb.com/images/media/team/badge/hhi8821771815980.png',
  'yongin': 'https://r2.thesportsdb.com/images/media/team/badge/x832pl1769097491.png',
  'paju': 'https://r2.thesportsdb.com/images/media/team/badge/aveaki1769010784.png',
  'tottenham': 'https://r2.thesportsdb.com/images/media/team/badge/dfyfhl1604094109.png',
  'arsenal': 'https://r2.thesportsdb.com/images/media/team/badge/uyhbfe1612467038.png',
  'bayern': 'https://r2.thesportsdb.com/images/media/team/badge/01ogkh1716960412.png',
  'dortmund': 'https://r2.thesportsdb.com/images/media/team/badge/tqo8ge1716960353.png',
  'liverpool': 'https://r2.thesportsdb.com/images/media/team/badge/kfaher1737969724.png',
  'mancity': 'https://r2.thesportsdb.com/images/media/team/badge/vwpvry1467462651.png',
  'chelsea': 'https://r2.thesportsdb.com/images/media/team/badge/pbf4ul1782638263.png',
  'manutd': 'https://r2.thesportsdb.com/images/media/team/badge/xzqdr11517660252.png',
  'newcastle': 'https://r2.thesportsdb.com/images/media/team/badge/kwaz8w1793219401.png',
  'astonvilla': 'https://r2.thesportsdb.com/images/media/team/badge/uwzw561787679026.png',
  'brighton': 'https://r2.thesportsdb.com/images/media/team/badge/ywypts1448810904.png',
  'westham': 'https://r2.thesportsdb.com/images/media/team/badge/yutyxs1467459956.png',
  'realmadrid': 'https://r2.thesportsdb.com/images/media/team/badge/vwvwrw1473502969.png',
  'barcelona': 'https://r2.thesportsdb.com/images/media/team/badge/wq9sir1639406443.png',
  'atletico': 'https://r2.thesportsdb.com/images/media/team/badge/0ulh3q1719984315.png',
  'athletic': 'https://r2.thesportsdb.com/images/media/team/badge/68w7fe1639408210.png',
  'sociedad': 'https://r2.thesportsdb.com/images/media/team/badge/vptvpr1473502986.png',
  'villarreal': 'https://r2.thesportsdb.com/images/media/team/badge/vrypqy1473503073.png',
  'betis': 'https://r2.thesportsdb.com/images/media/team/badge/2oqulv1663245386.png',
  'sevilla': 'https://r2.thesportsdb.com/images/media/team/badge/vpsqqx1473502977.png',
  'valencia': 'https://r2.thesportsdb.com/images/media/team/badge/dm8l6o1655594864.png',
  'girona': 'https://r2.thesportsdb.com/images/media/team/badge/kfu7zu1659897499.png',
  'leverkusen': 'https://r2.thesportsdb.com/images/media/team/badge/3x9k851726760113.png',
  'leipzig': 'https://r2.thesportsdb.com/images/media/team/badge/zjgapo1594244951.png',
  'stuttgart': 'https://r2.thesportsdb.com/images/media/team/badge/yppyux1473454085.png',
  'frankfurt': 'https://r2.thesportsdb.com/images/media/team/badge/rurwpy1473453269.png',
  'freiburg': 'https://r2.thesportsdb.com/images/media/team/badge/urwtup1473453288.png',
  'gladbach': 'https://r2.thesportsdb.com/images/media/team/badge/sysurw1473453380.png',
  'wolfsburg': 'https://r2.thesportsdb.com/images/media/team/badge/ci9trv1778399557.png',
  'mainz': 'https://r2.thesportsdb.com/images/media/team/badge/fhm9v51552134916.png',
  'inter': 'https://r2.thesportsdb.com/images/media/team/badge/ryhu6d1617113103.png',
  'acmilan': 'https://r2.thesportsdb.com/images/media/team/badge/wvspur1448806617.png',
  'juventus': 'https://r2.thesportsdb.com/images/media/team/badge/uxf0gr1742983727.png',
  'napoli': 'https://r2.thesportsdb.com/images/media/team/badge/l8qyxv1742982541.png',
  'atalanta': 'https://r2.thesportsdb.com/images/media/team/badge/qix5ku1780561327.png',
  'roma': 'https://r2.thesportsdb.com/images/media/team/badge/jwro2s1760820674.png',
  'lazio': 'https://r2.thesportsdb.com/images/media/team/badge/rwqyvs1448806608.png',
  'fiorentina': 'https://r2.thesportsdb.com/images/media/team/badge/hc8nhu1656098030.png',
  'bologna': 'https://r2.thesportsdb.com/images/media/team/badge/2qi1u31655592366.png',
  'torino': 'https://r2.thesportsdb.com/images/media/team/badge/xxprty1448806802.png',
  'psg': 'https://r2.thesportsdb.com/images/media/team/badge/rwqrrq1473504808.png',
  'monaco': 'https://r2.thesportsdb.com/images/media/team/badge/exjf5l1678808044.png',
  'marseille': 'https://r2.thesportsdb.com/images/media/team/badge/c6bazh1779212287.png',
  'lille': 'https://r2.thesportsdb.com/images/media/team/badge/2giize1534005340.png',
  'lyon': 'https://r2.thesportsdb.com/images/media/team/badge/blk9771656932845.png',
  'nice': 'https://r2.thesportsdb.com/images/media/team/badge/msy7ly1621593859.png',
  'lens': 'https://r2.thesportsdb.com/images/media/team/badge/qwlanu1797909084.png',
  'rennes': 'https://r2.thesportsdb.com/images/media/team/badge/ypturx1473504818.png',
  'brest': 'https://r2.thesportsdb.com/images/media/team/badge/z69be41598797026.png',
  'strasbourg': 'https://r2.thesportsdb.com/images/media/team/badge/b8k77w1766625501.png',
  'seoul-sk': 'https://r2.thesportsdb.com/images/media/team/badge/qkd9sv1593415101.png',
  'wonju-db': 'https://r2.thesportsdb.com/images/media/team/badge/ykuvm71742844633.png',
  'changwon-lg': 'https://r2.thesportsdb.com/images/media/team/badge/hukrtk1637980666.png',
  'suwon-kt': 'https://r2.thesportsdb.com/images/media/team/badge/p4yuz91792782225.png',
  'ulsan-mobis': 'https://r2.thesportsdb.com/images/media/team/badge/tbd2hd1742844034.png',
  'anyang-kgc': 'https://r2.thesportsdb.com/images/media/team/badge/m3d36m1792782157.png',
  'goyang-sono': 'https://r2.thesportsdb.com/images/media/team/badge/l2qn7d1742844779.png',
  'daegu-kogas': 'https://r2.thesportsdb.com/images/media/team/badge/o7hywg1792782119.png',
  'seoul-samsung': 'https://r2.thesportsdb.com/images/media/team/badge/gze7e01742844845.png',
  'busan-kcc': 'https://r2.thesportsdb.com/images/media/team/badge/9h9fqx1637980679.png',
  'samsung-life': 'https://r2.thesportsdb.com/images/media/team/badge/e18x731781013382.png',
  'nba-bos': 'https://r2.thesportsdb.com/images/media/team/badge/4j85bn1667936589.png',
  'nba-nyk': 'https://r2.thesportsdb.com/images/media/team/badge/4k8obt1778226764.png',
  'nba-mil': 'https://r2.thesportsdb.com/images/media/team/badge/olhug01621594702.png',
  'nba-cle': 'https://r2.thesportsdb.com/images/media/team/badge/pch9ct1778195828.png',
  'nba-orl': 'https://r2.thesportsdb.com/images/media/team/badge/j0mpu81778198371.png',
  'nba-mia': 'https://r2.thesportsdb.com/images/media/team/badge/b9tye31778226616.png',
  'nba-phi': 'https://r2.thesportsdb.com/images/media/team/badge/j6rlbi1778226857.png',
  'nba-ind': 'https://r2.thesportsdb.com/images/media/team/badge/y3lutb1778226511.png',
  'nba-den': 'https://r2.thesportsdb.com/images/media/team/badge/s8ch7m1778197814.png',
  'nba-okc': 'https://r2.thesportsdb.com/images/media/team/badge/bkhj5p1778199006.png',
  'nba-min': 'https://r2.thesportsdb.com/images/media/team/badge/epenxg1781034811.png',
  'nba-lal': 'https://r2.thesportsdb.com/images/media/team/badge/d8uoxw1714254511.png',
  'nba-gsw': 'https://r2.thesportsdb.com/images/media/team/badge/xokycb1778197905.png',
  'nba-dal': 'https://r2.thesportsdb.com/images/media/team/badge/s5dx7c1778197536.png',
  'nba-lac': 'https://r2.thesportsdb.com/images/media/team/badge/3gtb8s1719303125.png',
  'nba-phx': 'https://r2.thesportsdb.com/images/media/team/badge/xfyknc1778198971.png',
  'koreanair': 'https://r2.thesportsdb.com/images/media/team/badge/p0dksg1764491796.png',
  'hyundai-capital': 'https://r2.thesportsdb.com/images/media/team/badge/lrexh71764491599.png',
  'okman': 'https://r2.thesportsdb.com/images/media/team/badge/yjisbs1764491533.png',
  'kepco': 'https://r2.thesportsdb.com/images/media/team/badge/waehjz1764492198.png',
  'samsung-fire': 'https://r2.thesportsdb.com/images/media/team/badge/fv60vl1764491722.png',
  'kb-ins': 'https://r2.thesportsdb.com/images/media/team/badge/zeigl41764491458.png',
  'woori-card': 'https://r2.thesportsdb.com/images/media/team/badge/tv5ef51764491853.png',
  'heungkuk': 'https://r2.thesportsdb.com/images/media/team/badge/ipjh271764492880.png',
  'hyundai-e': 'https://r2.thesportsdb.com/images/media/team/badge/sl90qw1764493004.png',
  'gs-caltex': 'https://r2.thesportsdb.com/images/media/team/badge/c2cle61764492625.png',
  'ibk': 'https://r2.thesportsdb.com/images/media/team/badge/vfplue1764492776.png',
  'dodram': 'https://r2.thesportsdb.com/images/media/team/badge/hifiu21764492487.png',
  'kia': 'https://r2.thesportsdb.com/images/media/team/badge/2z389i1648069353.png',
  'lg': 'https://r2.thesportsdb.com/images/media/team/badge/ajpsiq1648069368.png',
  'samsung-lions': 'https://r2.thesportsdb.com/images/media/team/badge/5u6k511589709673.png',
  'doosan': 'https://r2.thesportsdb.com/images/media/team/badge/2qo9zp1740573854.png',
  'ssg': 'https://r2.thesportsdb.com/images/media/team/badge/kii9pd1742225451.png',
  'lotte': 'https://r2.thesportsdb.com/images/media/team/badge/p7q92w1742225576.png',
  'hanwha': 'https://r2.thesportsdb.com/images/media/team/badge/7aztmc1740573842.png',
  'nc': 'https://r2.thesportsdb.com/images/media/team/badge/6gwcg81589708218.png',
  'kt': 'https://r2.thesportsdb.com/images/media/team/badge/qk8erg1589709962.png',
  'kiwoom': 'https://r2.thesportsdb.com/images/media/team/badge/qcj18p1589709259.png',
  'lad': 'https://r2.thesportsdb.com/images/media/team/badge/32uxn21778269451.png',
  'sd': 'https://r2.thesportsdb.com/images/media/team/badge/6wt1cn1617527530.png',
  'sf': 'https://r2.thesportsdb.com/images/media/team/badge/ov3qi41778132254.png',
  'nyy': 'https://r2.thesportsdb.com/images/media/team/badge/wqwwxx1423478766.png',
  'nym': 'https://r2.thesportsdb.com/images/media/team/badge/rxqspq1431540337.png',
  'bos': 'https://r2.thesportsdb.com/images/media/team/badge/stpsus1425120215.png',
  'phi': 'https://r2.thesportsdb.com/images/media/team/badge/3xrldf1617528682.png',
  'atl': 'https://r2.thesportsdb.com/images/media/team/badge/yjs76e1617811496.png',
  'hou': 'https://r2.thesportsdb.com/images/media/team/badge/miwigx1521893583.png',
  'tex': 'https://r2.thesportsdb.com/images/media/team/badge/qt9qki1521893151.png',
  'ari': 'https://r2.thesportsdb.com/images/media/team/badge/xe5wlo1713861863.png',
  'tor': 'https://r2.thesportsdb.com/images/media/team/badge/f9zk3l1617527686.png',
  'chc': 'https://r2.thesportsdb.com/images/media/team/badge/wxbe071521892391.png',
  'sea': 'https://r2.thesportsdb.com/images/media/team/badge/39x9ph1521903933.png',
  'bal': 'https://r2.thesportsdb.com/images/media/team/badge/ytywvu1431257088.png',
  'cle': 'https://r2.thesportsdb.com/images/media/team/badge/3zvzao1640964590.png',
};

export const LEAGUES_META = [
  { id: 'kleague1', sport: 'football', name: 'K리그1' },
  { id: 'kleague2', sport: 'football', name: 'K리그2' },
  { id: 'epl', sport: 'football', name: 'EPL' },
  { id: 'laliga', sport: 'football', name: '라리가' },
  { id: 'bundesliga', sport: 'football', name: '분데스리가' },
  { id: 'seriea', sport: 'football', name: '세리에A' },
  { id: 'ligue1', sport: 'football', name: '리그1' },
  // v3.3.44 — Worker v2.7.2/v2.7.3 신규 축구 3리그 (ESPN 슬러그와 같은 id)
  { id: 'jpn.1', sport: 'football', name: 'J리그1' },
  { id: 'aus.1', sport: 'football', name: '호주 A-리그' },
  { id: 'eng.2', sport: 'football', name: '잉글랜드 챔피언십' },
  { id: 'kbl', sport: 'basketball', name: 'KBL' },
  { id: 'wkbl', sport: 'basketball', name: 'WKBL' },
  { id: 'nba', sport: 'basketball', name: 'NBA' },
  { id: 'vleague_m', sport: 'volleyball', name: 'V리그 남자부' },
  { id: 'vleague_w', sport: 'volleyball', name: 'V리그 여자부' },
  { id: 'kbo', sport: 'baseball', name: 'KBO 리그' },
  { id: 'mlb', sport: 'baseball', name: 'MLB' },
  { id: 'nhl', sport: 'hockey', name: 'NHL' },
];

export const LEAGUE_NAME = Object.fromEntries(LEAGUES_META.map((l) => [l.id, l.name]));

// -----------------------------------------------------------------------------
// 2. 순위표 (thesportswave.net 무료 순위표 자리에 12/30 연결)
// -----------------------------------------------------------------------------
export const STANDINGS = {
  kleague1: {
    leagueId: 'kleague1',
    name: 'K리그1',
    sport: 'football',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'ulsan', p: 28, w: 17, d: 7, l: 4, gf: 52, ga: 28, gd: 24, pts: 58 },
      { teamId: 'jeonbuk', p: 28, w: 16, d: 8, l: 4, gf: 49, ga: 30, gd: 19, pts: 56 },
      { teamId: 'pohang', p: 28, w: 14, d: 8, l: 6, gf: 42, ga: 33, gd: 9, pts: 50 },
      { teamId: 'incheon', p: 28, w: 13, d: 7, l: 8, gf: 38, ga: 33, gd: 5, pts: 46 },
      { teamId: 'fcseoul', p: 28, w: 12, d: 8, l: 8, gf: 41, ga: 36, gd: 5, pts: 44 },
      { teamId: 'suwonfc', p: 28, w: 11, d: 7, l: 10, gf: 37, ga: 38, gd: -1, pts: 40 },
      { teamId: 'daejeon', p: 28, w: 10, d: 9, l: 9, gf: 35, ga: 34, gd: 1, pts: 39 },
      { teamId: 'gwangju', p: 28, w: 10, d: 7, l: 11, gf: 32, ga: 35, gd: -3, pts: 37 },
      { teamId: 'gangwon', p: 28, w: 9, d: 8, l: 11, gf: 33, ga: 38, gd: -5, pts: 35 },
      { teamId: 'jeju', p: 28, w: 8, d: 7, l: 13, gf: 29, ga: 40, gd: -11, pts: 31 },
      { teamId: 'daegu', p: 28, w: 7, d: 8, l: 13, gf: 30, ga: 42, gd: -12, pts: 29 },
      { teamId: 'gimcheon', p: 28, w: 6, d: 6, l: 16, gf: 27, ga: 44, gd: -17, pts: 24 },
    ],
  },
  kleague2: {
    leagueId: 'kleague2',
    name: 'K리그2',
    sport: 'football',
    note: '모의 데이터 · 2026 K리그2 참고 (K리그1 데모 구단 수원FC·대구 제외, 부천 포함)',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'suwonsamsung', p: 32, w: 21, d: 7, l: 4, gf: 57, ga: 28, gd: 29, pts: 70 },
      { teamId: 'seoul-eland', p: 32, w: 18, d: 7, l: 7, gf: 60, ga: 39, gd: 21, pts: 61 },
      { teamId: 'hwaseong', p: 32, w: 14, d: 9, l: 9, gf: 46, ga: 33, gd: 13, pts: 51 },
      { teamId: 'bucheon', p: 32, w: 14, d: 8, l: 10, gf: 48, ga: 38, gd: 10, pts: 50 },
      { teamId: 'busan', p: 32, w: 14, d: 8, l: 10, gf: 47, ga: 38, gd: 9, pts: 50 },
      { teamId: 'chungnam-asan', p: 32, w: 11, d: 12, l: 9, gf: 43, ga: 35, gd: 8, pts: 45 },
      { teamId: 'gimpo', p: 32, w: 9, d: 12, l: 11, gf: 39, ga: 43, gd: -4, pts: 39 },
      { teamId: 'seongnam', p: 32, w: 9, d: 11, l: 12, gf: 39, ga: 40, gd: -1, pts: 38 },
      { teamId: 'gyeongnam', p: 32, w: 9, d: 11, l: 12, gf: 34, ga: 42, gd: -8, pts: 38 },
      { teamId: 'paju', p: 32, w: 10, d: 8, l: 14, gf: 33, ga: 39, gd: -6, pts: 38 },
      { teamId: 'cheonan', p: 32, w: 8, d: 13, l: 11, gf: 41, ga: 43, gd: -2, pts: 37 },
      { teamId: 'cheongju', p: 32, w: 6, d: 16, l: 10, gf: 39, ga: 52, gd: -13, pts: 34 },
      { teamId: 'yongin', p: 32, w: 7, d: 12, l: 13, gf: 39, ga: 52, gd: -13, pts: 33 },
      { teamId: 'ansan', p: 32, w: 8, d: 5, l: 19, gf: 37, ga: 60, gd: -23, pts: 29 },
      { teamId: 'jeonnam', p: 32, w: 5, d: 11, l: 16, gf: 40, ga: 59, gd: -19, pts: 26 },
      { teamId: 'gimhae', p: 32, w: 3, d: 9, l: 20, gf: 27, ga: 66, gd: -39, pts: 18 },
    ],
  },
  epl: {
    leagueId: 'epl',
    name: 'EPL',
    sport: 'football',
    note: '모의 데이터 · 12/30 순위표 연결 예정',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'liverpool', p: 17, w: 13, d: 3, l: 1, gf: 42, ga: 16, gd: 26, pts: 42 },
      { teamId: 'arsenal', p: 17, w: 12, d: 4, l: 1, gf: 38, ga: 15, gd: 23, pts: 40 },
      { teamId: 'mancity', p: 17, w: 12, d: 3, l: 2, gf: 41, ga: 19, gd: 22, pts: 39 },
      { teamId: 'chelsea', p: 17, w: 10, d: 4, l: 3, gf: 34, ga: 21, gd: 13, pts: 34 },
      { teamId: 'newcastle', p: 17, w: 9, d: 4, l: 4, gf: 30, ga: 22, gd: 8, pts: 31 },
      { teamId: 'astonvilla', p: 17, w: 9, d: 3, l: 5, gf: 29, ga: 24, gd: 5, pts: 30 },
      { teamId: 'tottenham', p: 17, w: 8, d: 4, l: 5, gf: 33, ga: 26, gd: 7, pts: 28 },
      { teamId: 'manutd', p: 17, w: 7, d: 5, l: 5, gf: 25, ga: 23, gd: 2, pts: 26 },
      { teamId: 'brighton', p: 17, w: 6, d: 6, l: 5, gf: 26, ga: 25, gd: 1, pts: 24 },
      { teamId: 'westham', p: 17, w: 6, d: 4, l: 7, gf: 23, ga: 29, gd: -6, pts: 22 },
    ],
  },
  laliga: {
    leagueId: 'laliga',
    name: '라리가',
    sport: 'football',
    note: '모의 데이터 · 12/30 순위표 연결 예정',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'realmadrid', p: 17, w: 13, d: 2, l: 2, gf: 40, ga: 17, gd: 23, pts: 41 },
      { teamId: 'barcelona', p: 17, w: 12, d: 3, l: 2, gf: 44, ga: 20, gd: 24, pts: 39 },
      { teamId: 'atletico', p: 17, w: 10, d: 5, l: 2, gf: 30, ga: 14, gd: 16, pts: 35 },
      { teamId: 'athletic', p: 17, w: 9, d: 5, l: 3, gf: 28, ga: 18, gd: 10, pts: 32 },
      { teamId: 'villarreal', p: 17, w: 9, d: 3, l: 5, gf: 31, ga: 24, gd: 7, pts: 30 },
      { teamId: 'sociedad', p: 17, w: 8, d: 5, l: 4, gf: 25, ga: 19, gd: 6, pts: 29 },
      { teamId: 'betis', p: 17, w: 7, d: 6, l: 4, gf: 26, ga: 22, gd: 4, pts: 27 },
      { teamId: 'girona', p: 17, w: 7, d: 4, l: 6, gf: 28, ga: 27, gd: 1, pts: 25 },
      { teamId: 'sevilla', p: 17, w: 6, d: 5, l: 6, gf: 22, ga: 24, gd: -2, pts: 23 },
      { teamId: 'valencia', p: 17, w: 5, d: 5, l: 7, gf: 20, ga: 26, gd: -6, pts: 20 },
    ],
  },
  bundesliga: {
    leagueId: 'bundesliga',
    name: '분데스리가',
    sport: 'football',
    note: '모의 데이터 · 12/30 순위표 연결 예정',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'bayern', p: 14, w: 12, d: 1, l: 1, gf: 45, ga: 12, gd: 33, pts: 37 },
      { teamId: 'leverkusen', p: 14, w: 10, d: 2, l: 2, gf: 33, ga: 16, gd: 17, pts: 32 },
      { teamId: 'dortmund', p: 14, w: 9, d: 3, l: 2, gf: 31, ga: 17, gd: 14, pts: 30 },
      { teamId: 'leipzig', p: 14, w: 8, d: 3, l: 3, gf: 28, ga: 18, gd: 10, pts: 27 },
      { teamId: 'stuttgart', p: 14, w: 8, d: 2, l: 4, gf: 30, ga: 22, gd: 8, pts: 26 },
      { teamId: 'frankfurt', p: 14, w: 7, d: 4, l: 3, gf: 27, ga: 21, gd: 6, pts: 25 },
      { teamId: 'freiburg', p: 14, w: 6, d: 4, l: 4, gf: 22, ga: 20, gd: 2, pts: 22 },
      { teamId: 'gladbach', p: 14, w: 5, d: 4, l: 5, gf: 23, ga: 25, gd: -2, pts: 19 },
      { teamId: 'mainz', p: 14, w: 5, d: 3, l: 6, gf: 20, ga: 24, gd: -4, pts: 18 },
      { teamId: 'wolfsburg', p: 14, w: 4, d: 4, l: 6, gf: 21, ga: 27, gd: -6, pts: 16 },
    ],
  },
  seriea: {
    leagueId: 'seriea',
    name: '세리에A',
    sport: 'football',
    note: '모의 데이터 · 12/30 순위표 연결 예정',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'inter', p: 17, w: 12, d: 4, l: 1, gf: 39, ga: 15, gd: 24, pts: 40 },
      { teamId: 'napoli', p: 17, w: 11, d: 4, l: 2, gf: 31, ga: 14, gd: 17, pts: 37 },
      { teamId: 'acmilan', p: 17, w: 10, d: 5, l: 2, gf: 32, ga: 18, gd: 14, pts: 35 },
      { teamId: 'juventus', p: 17, w: 9, d: 6, l: 2, gf: 27, ga: 15, gd: 12, pts: 33 },
      { teamId: 'atalanta', p: 17, w: 9, d: 4, l: 4, gf: 36, ga: 22, gd: 14, pts: 31 },
      { teamId: 'roma', p: 17, w: 8, d: 5, l: 4, gf: 26, ga: 19, gd: 7, pts: 29 },
      { teamId: 'lazio', p: 17, w: 8, d: 4, l: 5, gf: 28, ga: 23, gd: 5, pts: 28 },
      { teamId: 'fiorentina', p: 17, w: 7, d: 5, l: 5, gf: 28, ga: 24, gd: 4, pts: 26 },
      { teamId: 'bologna', p: 17, w: 6, d: 6, l: 5, gf: 23, ga: 21, gd: 2, pts: 24 },
      { teamId: 'torino', p: 17, w: 5, d: 5, l: 7, gf: 19, ga: 25, gd: -6, pts: 20 },
    ],
  },
  ligue1: {
    leagueId: 'ligue1',
    name: '리그1',
    sport: 'football',
    note: '모의 데이터 · 12/30 순위표 연결 예정',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'd', label: '무' },
      { key: 'l', label: '패' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실' },
      { key: 'pts', label: '승점' },
    ],
    rows: [
      { teamId: 'psg', p: 16, w: 12, d: 3, l: 1, gf: 40, ga: 14, gd: 26, pts: 39 },
      { teamId: 'marseille', p: 16, w: 10, d: 3, l: 3, gf: 32, ga: 18, gd: 14, pts: 33 },
      { teamId: 'monaco', p: 16, w: 9, d: 4, l: 3, gf: 30, ga: 20, gd: 10, pts: 31 },
      { teamId: 'lille', p: 16, w: 8, d: 5, l: 3, gf: 27, ga: 17, gd: 10, pts: 29 },
      { teamId: 'lyon', p: 16, w: 8, d: 4, l: 4, gf: 28, ga: 20, gd: 8, pts: 28 },
      { teamId: 'nice', p: 16, w: 7, d: 5, l: 4, gf: 24, ga: 18, gd: 6, pts: 26 },
      { teamId: 'lens', p: 16, w: 7, d: 4, l: 5, gf: 25, ga: 21, gd: 4, pts: 25 },
      { teamId: 'rennes', p: 16, w: 6, d: 5, l: 5, gf: 23, ga: 21, gd: 2, pts: 23 },
      { teamId: 'strasbourg', p: 16, w: 6, d: 3, l: 7, gf: 22, ga: 25, gd: -3, pts: 21 },
      { teamId: 'brest', p: 16, w: 5, d: 4, l: 7, gf: 19, ga: 26, gd: -7, pts: 19 },
    ],
  },
  kbl: {
    leagueId: 'kbl',
    name: 'KBL',
    sport: 'basketball',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'gb', label: '승차' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실차' },
    ],
    rows: [
      { teamId: 'seoul-sk', p: 20, w: 15, l: 5, gf: 1682, ga: 1560, gd: 122 },
      { teamId: 'wonju-db', p: 20, w: 14, l: 6, gf: 1660, ga: 1554, gd: 106 },
      { teamId: 'changwon-lg', p: 20, w: 13, l: 7, gf: 1641, ga: 1588, gd: 53 },
      { teamId: 'suwon-kt', p: 20, w: 12, l: 8, gf: 1620, ga: 1596, gd: 24 },
      { teamId: 'ulsan-mobis', p: 20, w: 11, l: 9, gf: 1608, ga: 1601, gd: 7 },
      { teamId: 'anyang-kgc', p: 20, w: 10, l: 10, gf: 1596, ga: 1604, gd: -8 },
      { teamId: 'daegu-kogas', p: 20, w: 9, l: 11, gf: 1582, ga: 1615, gd: -33 },
      { teamId: 'goyang-sono', p: 20, w: 8, l: 12, gf: 1570, ga: 1628, gd: -58 },
      { teamId: 'seoul-samsung', p: 20, w: 6, l: 14, gf: 1540, ga: 1650, gd: -110 },
      { teamId: 'busan-kcc', p: 20, w: 4, l: 16, gf: 1518, ga: 1671, gd: -153 },
    ],
  },
  wkbl: {
    leagueId: 'wkbl',
    name: 'WKBL',
    sport: 'basketball',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'gb', label: '승차' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실차' },
    ],
    rows: [
      { teamId: 'kb-stars', p: 16, w: 12, l: 4, gf: 1150, ga: 1072, gd: 78 },
      { teamId: 'bnk', p: 16, w: 11, l: 5, gf: 1132, ga: 1078, gd: 54 },
      { teamId: 'samsung-life', p: 16, w: 9, l: 7, gf: 1104, ga: 1101, gd: 3 },
      { teamId: 'woori-won', p: 16, w: 8, l: 8, gf: 1096, ga: 1090, gd: 6 },
      { teamId: 'shinhan', p: 16, w: 5, l: 11, gf: 1058, ga: 1128, gd: -70 },
      { teamId: 'hana', p: 16, w: 3, l: 13, gf: 1030, ga: 1142, gd: -112 },
    ],
  },
  nba: {
    leagueId: 'nba',
    name: 'NBA',
    sport: 'basketball',
    note: '모의 데이터 · 2026-27 정규시즌 참고',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'gb', label: '승차' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실차' },
    ],
    rows: [
      { teamId: 'nba-okc', conf: 'west', p: 30, w: 24, l: 6, gf: 3560, ga: 3310, gd: 250 },
      { teamId: 'nba-cle', conf: 'east', p: 30, w: 21, l: 9, gf: 3470, ga: 3330, gd: 140 },
      { teamId: 'nba-bos', conf: 'east', p: 30, w: 20, l: 10, gf: 3465, ga: 3335, gd: 130 },
      { teamId: 'nba-den', conf: 'west', p: 30, w: 19, l: 11, gf: 3490, ga: 3380, gd: 110 },
      { teamId: 'nba-nyk', conf: 'east', p: 30, w: 18, l: 12, gf: 3440, ga: 3350, gd: 90 },
      { teamId: 'nba-min', conf: 'west', p: 30, w: 17, l: 13, gf: 3400, ga: 3330, gd: 70 },
      { teamId: 'nba-mil', conf: 'east', p: 30, w: 16, l: 14, gf: 3420, ga: 3365, gd: 55 },
      { teamId: 'nba-lal', conf: 'west', p: 30, w: 15, l: 15, gf: 3450, ga: 3390, gd: 60 },
      { teamId: 'nba-dal', conf: 'west', p: 30, w: 15, l: 15, gf: 3410, ga: 3380, gd: 30 },
      { teamId: 'nba-gsw', conf: 'west', p: 30, w: 14, l: 16, gf: 3405, ga: 3380, gd: 25 },
      { teamId: 'nba-lac', conf: 'west', p: 30, w: 13, l: 17, gf: 3370, ga: 3360, gd: 10 },
      { teamId: 'nba-orl', conf: 'east', p: 30, w: 12, l: 18, gf: 3320, ga: 3315, gd: 5 },
      { teamId: 'nba-mia', conf: 'east', p: 30, w: 12, l: 18, gf: 3330, ga: 3360, gd: -30 },
      { teamId: 'nba-phx', conf: 'west', p: 30, w: 11, l: 19, gf: 3350, ga: 3395, gd: -45 },
      { teamId: 'nba-phi', conf: 'east', p: 30, w: 9, l: 21, gf: 3300, ga: 3360, gd: -60 },
      { teamId: 'nba-ind', conf: 'east', p: 30, w: 4, l: 26, gf: 3340, ga: 3420, gd: -80 },
    ],
  },
  vleague_m: {
    leagueId: 'vleague_m',
    name: 'V리그 남자부',
    sport: 'volleyball',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'pts', label: '승점' },
      { key: 'sr', label: '세트득실률' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
    ],
    rows: [
      { teamId: 'koreanair', p: 20, w: 15, l: 5, sd: 24, gf: 1821, ga: 1660, pts: 44 },
      { teamId: 'hyundai-capital', p: 20, w: 14, l: 6, sd: 19, gf: 1802, ga: 1698, pts: 40 },
      { teamId: 'okman', p: 20, w: 11, l: 9, sd: 6, gf: 1735, ga: 1718, pts: 33 },
      { teamId: 'kepco', p: 20, w: 10, l: 10, sd: 1, gf: 1712, ga: 1720, pts: 30 },
      { teamId: 'samsung-fire', p: 20, w: 9, l: 11, sd: -4, gf: 1690, ga: 1726, pts: 27 },
      { teamId: 'kb-ins', p: 20, w: 7, l: 13, sd: -14, gf: 1655, ga: 1761, pts: 22 },
      { teamId: 'woori-card', p: 20, w: 4, l: 16, sd: -32, gf: 1602, ga: 1800, pts: 17 },
    ],
  },
  vleague_w: {
    leagueId: 'vleague_w',
    name: 'V리그 여자부',
    sport: 'volleyball',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'pts', label: '승점' },
      { key: 'sr', label: '세트득실률' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
    ],
    rows: [
      { teamId: 'heungkuk', p: 20, w: 16, l: 4, sd: 27, gf: 1837, ga: 1648, pts: 46 },
      { teamId: 'hyundai-e', p: 20, w: 15, l: 5, sd: 23, gf: 1824, ga: 1672, pts: 44 },
      { teamId: 'red-sparks', p: 20, w: 12, l: 8, sd: 8, gf: 1756, ga: 1710, pts: 35 },
      { teamId: 'gs-caltex', p: 20, w: 10, l: 10, sd: 1, gf: 1728, ga: 1731, pts: 30 },
      { teamId: 'ibk', p: 20, w: 7, l: 13, sd: -12, gf: 1662, ga: 1765, pts: 23 },
      { teamId: 'dodram', p: 20, w: 6, l: 14, sd: -19, gf: 1648, ga: 1779, pts: 20 },
      { teamId: 'pepper', p: 20, w: 3, l: 17, sd: -30, gf: 1608, ga: 1814, pts: 14 },
    ],
  },
  kbo: {
    leagueId: 'kbo',
    name: 'KBO 리그',
    sport: 'baseball',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'gb', label: '승차' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
    ],
    rows: [
      { teamId: 'kia', p: 132, w: 78, d: 4, l: 50, gf: 712, ga: 588, gb: 0 },
      { teamId: 'lg', p: 132, w: 75, d: 3, l: 54, gf: 689, ga: 601, gb: 3 },
      { teamId: 'samsung-lions', p: 132, w: 72, d: 5, l: 55, gf: 668, ga: 612, gb: 6 },
      { teamId: 'doosan', p: 132, w: 69, d: 4, l: 59, gf: 640, ga: 622, gb: 9 },
      { teamId: 'ssg', p: 132, w: 66, d: 3, l: 63, gf: 631, ga: 645, gb: 12 },
      { teamId: 'lotte', p: 132, w: 63, d: 4, l: 65, gf: 624, ga: 648, gb: 15 },
      { teamId: 'hanwha', p: 132, w: 60, d: 3, l: 69, gf: 615, ga: 661, gb: 18 },
      { teamId: 'nc', p: 132, w: 57, d: 4, l: 71, gf: 602, ga: 672, gb: 21 },
      { teamId: 'kt', p: 132, w: 54, d: 3, l: 75, gf: 588, ga: 690, gb: 24 },
      { teamId: 'kiwoom', p: 132, w: 49, d: 2, l: 81, gf: 548, ga: 728, gb: 30 },
    ],
  },
  mlb: {
    leagueId: 'mlb',
    name: 'MLB',
    sport: 'baseball',
    note: '모의 데이터 · 2026 정규시즌 참고',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'pct', label: '승률' },
      { key: 'gb', label: '승차' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
    ],
    rows: [
      { teamId: 'lad', p: 162, w: 98, d: 0, l: 64, gf: 815, ga: 640, gb: 0 },
      { teamId: 'nyy', p: 162, w: 95, d: 0, l: 67, gf: 800, ga: 660, gb: 3 },
      { teamId: 'phi', p: 162, w: 93, d: 0, l: 69, gf: 780, ga: 655, gb: 5 },
      { teamId: 'atl', p: 162, w: 91, d: 0, l: 71, gf: 775, ga: 670, gb: 7 },
      { teamId: 'hou', p: 162, w: 90, d: 0, l: 72, gf: 760, ga: 665, gb: 8 },
      { teamId: 'sd', p: 162, w: 88, d: 0, l: 74, gf: 745, ga: 690, gb: 10 },
      { teamId: 'nym', p: 162, w: 87, d: 0, l: 75, gf: 750, ga: 700, gb: 11 },
      { teamId: 'bos', p: 162, w: 85, d: 0, l: 77, gf: 760, ga: 720, gb: 13 },
      { teamId: 'ari', p: 162, w: 84, d: 0, l: 78, gf: 770, ga: 730, gb: 14 },
      { teamId: 'chc', p: 162, w: 83, d: 0, l: 79, gf: 735, ga: 705, gb: 15 },
      { teamId: 'tor', p: 162, w: 82, d: 0, l: 80, gf: 720, ga: 715, gb: 16 },
      { teamId: 'sf', p: 162, w: 81, d: 0, l: 81, gf: 700, ga: 700, gb: 17 },
      { teamId: 'tex', p: 162, w: 80, d: 0, l: 82, gf: 710, ga: 725, gb: 18 },
      { teamId: 'sea', p: 162, w: 78, d: 0, l: 84, gf: 690, ga: 720, gb: 20 },
      { teamId: 'bal', p: 162, w: 76, d: 0, l: 86, gf: 685, ga: 745, gb: 22 },
      { teamId: 'cle', p: 162, w: 74, d: 0, l: 88, gf: 670, ga: 740, gb: 24 },
    ],
  },
  // v3.3.26 — NHL 아이스하키: 공식 순위표(ESPN)는 동부/서부 콘퍼런스 표 nhl_east · nhl_west 로 들어온다
  nhl: {
    leagueId: 'nhl',
    name: 'NHL',
    sport: 'hockey',
    note: '공식 순위표 · NHL 동부/서부 콘퍼런스',
    columns: [
      { key: 'p', label: '경기' },
      { key: 'w', label: '승' },
      { key: 'l', label: '패' },
      { key: 'otl', label: '연장패' },
      { key: 'pts', label: '승점' },
      { key: 'gf', label: '득점' },
      { key: 'ga', label: '실점' },
      { key: 'gd', label: '득실차' },
    ],
    rows: [],
  },
};

// v2.6.0 — 야구·NBA 순위표: 무승부 칸 제거 → 승률(pct)·승차(gb) 자동 계산 (표시용 모의 데이터 기준)
function derivePctGb(lg) {
  if (!lg || !Array.isArray(lg.rows) || !lg.rows.length) return;
  const leader = lg.rows[0];
  for (const r of lg.rows) {
    const w = Number(r.w) || 0;
    const l = Number(r.l) || 0;
    r.pct = w + l > 0 ? Math.round((w / (w + l)) * 1000) / 1000 : 0;
    r.gb = ((Number(leader.w) || 0) - w + (l - (Number(leader.l) || 0))) / 2;
  }
}
derivePctGb(STANDINGS.nba);
derivePctGb(STANDINGS.kbo);
derivePctGb(STANDINGS.mlb);
// v2.7.0 — 국내 농구(KBL·WKBL)에도 승률 열 추가 (농구 핵심 지표 = 승률)
derivePctGb(STANDINGS.kbl);
derivePctGb(STANDINGS.wkbl);

// v2.8.0 — 배구: 승률(pct) · 세트득실률(득세트/실세트) 파생
//   경기당 양 팀 세트 수 합계를 약 4.1로 보고 세트득실(sd)과 맞물리게 계산한다(모의 데이터 기준)
function deriveVolleyball(lg) {
  if (!lg || !Array.isArray(lg.rows)) return;
  for (const r of lg.rows) {
    const w = Number(r.w) || 0;
    const l = Number(r.l) || 0;
    r.pct = w + l > 0 ? Math.round((w / (w + l)) * 1000) / 1000 : 0;
    const total = Math.round((Number(r.p) || 0) * 4.1);
    const sw = Math.max(0, Math.round((total + (Number(r.sd) || 0)) / 2));
    const sl = Math.max(1, total - sw);
    r.sw = sw;
    r.sl = sl;
    r.sr = Math.round((sw / sl) * 1000) / 1000;
  }
}
deriveVolleyball(STANDINGS.vleague_m);
deriveVolleyball(STANDINGS.vleague_w);

export const STANDINGS_ORDER = ['kleague1', 'kleague2', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'kbl', 'wkbl', 'nba', 'vleague_m', 'vleague_w', 'kbo', 'mlb', 'nhl'];

// -----------------------------------------------------------------------------
// 2-b. v2.8.0 — 순위표 2단 탐색(종목 → 리그) · 시즌/기준일 · 진출/강등 구간 · 기본/상세 열
// -----------------------------------------------------------------------------
// NBA는 동부/서부 두 표로 나눠 보여 준다 (STANDINGS.nba 16팀을 실제 컨퍼런스로 분리)
export const STANDINGS_SPORTS = [
  { sport: 'football', label: '축구', leagues: ['kleague1', 'kleague2', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'jpn.1', 'aus.1', 'eng.2'] },
  { sport: 'basketball', label: '농구', leagues: ['kbl', 'wkbl', 'nba_east', 'nba_west'] },
  { sport: 'volleyball', label: '배구', leagues: ['vleague_m', 'vleague_w'] },
  { sport: 'baseball', label: '야구', leagues: ['kbo', 'mlb'] },
  { sport: 'hockey', label: '하키', leagues: ['nhl_east', 'nhl_west'] },
];
export const STANDINGS_TAB_ORDER = STANDINGS_SPORTS.flatMap((s) => s.leagues);

export const STANDINGS_TAB_META = {
  kleague1: { label: 'K리그1', season: '2026 시즌' },
  kleague2: { label: 'K리그2', season: '2026 시즌' },
  epl: { label: 'EPL', season: '2026/2027 시즌' },
  laliga: { label: '라리가', season: '2026/2027 시즌' },
  bundesliga: { label: '분데스리가', season: '2026/2027 시즌' },
  seriea: { label: '세리에A', season: '2026/2027 시즌' },
  ligue1: { label: '리그1', season: '2026/2027 시즌' },
  'jpn.1': { label: 'J리그1', season: '2026 시즌' },
  'aus.1': { label: '호주 A-리그', season: '2026/2027 시즌' },
  'eng.2': { label: '잉글랜드 챔피언십', season: '2026/2027 시즌' },
  kbl: { label: 'KBL', season: '2026/2027 시즌' },
  wkbl: { label: 'WKBL', season: '2026/2027 시즌' },
  nba_east: { label: 'NBA 동부', season: '2026/2027 시즌' },
  nba_west: { label: 'NBA 서부', season: '2026/2027 시즌' },
  vleague_m: { label: 'V리그 남자부', season: '2026/2027 시즌' },
  vleague_w: { label: 'V리그 여자부', season: '2026/2027 시즌' },
  kbo: { label: 'KBO 리그', season: '2026 시즌' },
  mlb: { label: 'MLB', season: '2026 시즌' },
  nhl_east: { label: 'NHL 동부', season: '2026/2027 시즌' },
  nhl_west: { label: 'NHL 서부', season: '2026/2027 시즌' },
};

// 구간 색 띠 — tone: rose(직행·진출 최상위) · mint(플레이오프·2순위) · lavender(V리그 2위) · slate(강등·승강)
export const STANDING_ZONES = {
  kleague1: [
    { from: 1, to: 3, tone: 'rose', label: '1~3위 AFC 챔피언스리그' },
    // v3.3.1 — K리그1 파이널 A는 1~6위 전체(공식 스플릿) → 그룹 헤더로 표시하고, 4~6위만 따로 '파이널A'라던 범례는 제거
    { from: 10, to: 12, tone: 'slate', label: '10~12위 강등 · 승강 플레이오프' },
  ],
  kleague2: [
    { from: 1, to: 1, tone: 'rose', label: '1위 K리그1 자동 승격' },
    { from: 2, to: 5, tone: 'mint', label: '2~5위 승격 플레이오프' },
  ],
  epl: [
    { from: 1, to: 4, tone: 'rose', label: '1~4위 챔피언스리그' },
    { from: 5, to: 5, tone: 'mint', label: '5위 유로파리그' },
    { from: 8, to: 10, tone: 'slate', label: '8~10위 강등' },
  ],
  laliga: [
    { from: 1, to: 4, tone: 'rose', label: '1~4위 챔피언스리그' },
    { from: 5, to: 6, tone: 'mint', label: '5~6위 유로파리그' },
    { from: 8, to: 10, tone: 'slate', label: '8~10위 강등' },
  ],
  bundesliga: [
    { from: 1, to: 4, tone: 'rose', label: '1~4위 챔피언스리그' },
    { from: 5, to: 5, tone: 'mint', label: '5위 유로파리그' },
    { from: 8, to: 10, tone: 'slate', label: '8~10위 강등' },
  ],
  seriea: [
    { from: 1, to: 4, tone: 'rose', label: '1~4위 챔피언스리그' },
    { from: 5, to: 5, tone: 'mint', label: '5위 유로파리그' },
    { from: 8, to: 10, tone: 'slate', label: '8~10위 강등' },
  ],
  ligue1: [
    { from: 1, to: 4, tone: 'rose', label: '1~4위 챔피언스리그' },
    { from: 5, to: 5, tone: 'mint', label: '5위 유로파리그' },
    { from: 8, to: 10, tone: 'slate', label: '8~10위 강등' },
  ],
  kbl: [
    { from: 1, to: 2, tone: 'rose', label: '1~2위 4강 플레이오프 직행' },
    { from: 3, to: 6, tone: 'mint', label: '3~6위 6강 플레이오프' },
  ],
  wkbl: [
    { from: 1, to: 2, tone: 'rose', label: '1~2위 4강 플레이오프 직행' },
    { from: 3, to: 4, tone: 'mint', label: '3~4위 4강 플레이오프' },
  ],
  nba_east: [
    { from: 1, to: 6, tone: 'rose', label: '1~6위 플레이오프 직행' },
    { from: 7, to: 8, tone: 'mint', label: '7~8위 플레이인 토너먼트' },
  ],
  nba_west: [
    { from: 1, to: 6, tone: 'rose', label: '1~6위 플레이오프 직행' },
    { from: 7, to: 8, tone: 'mint', label: '7~8위 플레이인 토너먼트' },
  ],
  vleague_m: [
    { from: 1, to: 1, tone: 'rose', label: '1위 챔피언결정전 직행' },
    { from: 2, to: 2, tone: 'lavender', label: '2위 플레이오프' },
    { from: 3, to: 4, tone: 'mint', label: '3~4위 준플레이오프' },
  ],
  vleague_w: [
    { from: 1, to: 1, tone: 'rose', label: '1위 챔피언결정전 직행' },
    { from: 2, to: 2, tone: 'lavender', label: '2위 플레이오프' },
    { from: 3, to: 4, tone: 'mint', label: '3~4위 준플레이오프' },
  ],
  kbo: [
    { from: 1, to: 1, tone: 'rose', label: '1위 한국시리즈 직행' },
    { from: 2, to: 5, tone: 'mint', label: '2~5위 포스트시즌 진출' },
  ],
  mlb: [
    { from: 1, to: 1, tone: 'rose', label: '1위 디비전 시리즈 직행' },
    { from: 2, to: 6, tone: 'mint', label: '2~6위 포스트시즌 진출' },
  ],
  // v3.3.26 — NHL 동부/서부 콘퍼런스 상위 8팀이 플레이오프 진출
  nhl_east: [
    { from: 1, to: 8, tone: 'rose', label: '1~8위 플레이오프 진출' },
  ],
  nhl_west: [
    { from: 1, to: 8, tone: 'rose', label: '1~8위 플레이오프 진출' },
  ],
};

// 기본 보기 — 종목별 핵심 지표. 상세 보기는 리그의 전체 columns를 그대로 보여 준다.
//   v3.3.12 — 360px/375px 폰 기본 뷰에서 가로 스크롤 없이 승·무·패가 한눈에 보이도록 우선 열 순서로 맞춘다.
//   축구: 순위·팀·경기·승·무·패·승점 / 농구·야구: 순위·팀·경기·승·패·승률 / 배구: 순위·팀·경기·승·패·승점
//   'wl' = 승-패 합친 표시(상세 보기·예전 저장 정렬 호환용). 정렬·최고/최저 계산은 승(w) 기준.
export const STANDING_BASIC_COLS = {
  football: ['p', 'w', 'd', 'l', 'pts'],
  basketball: ['p', 'w', 'l', 'pct'],
  volleyball: ['p', 'w', 'l', 'pts'],
  baseball: ['p', 'w', 'l', 'pct'],
  // v3.3.26 — 아이스하키: 경기·승·패·연장패·승점 (360px 무스크롤)
  hockey: ['p', 'w', 'l', 'otl', 'pts'],
};
export const STANDING_BASIC_EXTRA = {
  wl: { key: 'wl', label: '승-패' },
  // v3.3.12 — 기본 보기에 개별 승·무·패가 들어가면 상세 열의 짧은 라벨을 그대로 쓴다
  w: { key: 'w', label: '승' },
  d: { key: 'd', label: '무' },
  l: { key: 'l', label: '패' },
  otl: { key: 'otl', label: '연장패' },
  p: { key: 'p', label: '경기' },
  pts: { key: 'pts', label: '승점' },
  pct: { key: 'pct', label: '승률' },
};

// -----------------------------------------------------------------------------
// 3. 선수 명단 (데모 라인업)
// -----------------------------------------------------------------------------
const ROSTER_SRC = {
  // 축구 — K리그1 (인천·FC서울은 경기방 시나리오와 동일)
  incheon: '1 이태희 GK, 2 정동윤 DF, 4 오반석 DF, 20 최우진 DF, 13 김연수 DF, 7 김도혁 MF, 8 신진호 MF, 14 이명주 MF, 11 제르소 MF, 9 무고사 FW, 99 박승호 FW',
  fcseoul: '1 강현무 GK, 16 최준 DF, 30 김주성 DF, 4 야잔 DF, 66 이태석 DF, 6 기성용 MF, 8 류재문 MF, 11 조영욱 MF, 10 린가드 MF, 7 임상협 MF, 9 일류첸코 FW',
  ulsan: '21 조현우 GK, 13 이명재 DF, 4 김영권 DF, 5 임종은 DF, 23 최석현 DF, 6 보야니치 MF, 7 고승범 MF, 10 이청용 MF, 11 엄원상 MF, 9 주민규 FW, 99 야고 FW',
  jeonbuk: '31 김준홍 GK, 23 김진수 DF, 4 박진섭 DF, 26 홍정호 DF, 15 김태환 DF, 8 백승호 MF, 6 보아텡 MF, 10 송민규 MF, 7 한교원 MF, 11 문선민 MF, 9 티아고 FW',
  pohang: '1 황인재 GK, 17 신광훈 DF, 5 전민광 DF, 20 어정원 DF, 2 박승욱 DF, 6 김종우 MF, 8 오베르단 MF, 10 백성동 MF, 11 김인성 MF, 9 제카 FW, 7 강현제 FW',
  suwonfc: '1 안준수 GK, 3 박민규 DF, 20 황순민 DF, 4 김태한 DF, 33 이재민 DF, 6 윤빛가람 MF, 8 안데르손 MF, 10 이승우 MF, 7 정승원 MF, 9 라스 FW, 11 김주엽 FW',
  daejeon: '1 이창근 GK, 33 배서준 DF, 4 김재우 DF, 3 이정택 DF, 6 강윤성 MF, 8 주세종 MF, 14 이순민 MF, 10 티아고 MF, 11 김인균 MF, 7 조타 FW, 9 구타 FW',
  gwangju: '1 김경민 GK, 22 이상기 DF, 5 변준수 DF, 39 민상기 DF, 3 이민기 DF, 8 이강현 MF, 10 조성권 MF, 11 정지훈 MF, 7 아사니 MF, 9 허율 FW, 17 강태원 FW',
  gangwon: '21 박청효 GK, 2 황문기 DF, 4 김우석 DF, 5 강지훈 DF, 23 이유현 DF, 6 김대우 MF, 8 서민우 MF, 10 양민혁 MF, 11 고영준 MF, 9 코바체비치 FW, 7 김진호 FW',
  jeju: '13 김동준 GK, 2 안태현 DF, 4 송주훈 DF, 5 임채민 DF, 16 김재우 DF, 6 김건웅 MF, 8 이창민 MF, 10 헤이스 MF, 11 서진수 MF, 9 유리 조나탄 FW, 7 김성주 FW',
  daegu: '21 오승훈 GK, 2 황재원 DF, 5 이진용 DF, 4 박진영 DF, 3 김강산 DF, 6 이원우 MF, 8 박세진 MF, 10 세징야 MF, 11 고재현 MF, 9 에드가 FW, 7 김영준 FW',
  gimcheon: '31 이주현 GK, 2 박수일 DF, 4 김민덕 DF, 5 김봉수 DF, 33 이원유 DF, 6 원두재 MF, 8 서민우 MF, 10 김현욱 MF, 11 최기윤 MF, 9 유강현 FW, 7 박상혁 FW',
  suwonsamsung: '1 양형모 GK, 2 이기제 DF, 4 이한도 DF, 5 한호강 DF, 33 박대원 DF, 6 이규석 MF, 8 손석용 MF, 10 뮬리치 MF, 11 김주찬 MF, 9 김현 FW, 7 전진우 FW',
  busan: '1 구상민 GK, 2 박세진 DF, 4 조위제 DF, 5 이한샘 DF, 33 이시영 DF, 6 박종우 MF, 8 김진규 MF, 10 라마스 MF, 11 김도현 MF, 9 루카스 FW, 7 펠레지뇽 FW',
  tottenham: '1 굴리엘모 비카리오 GK, 23 페드로 포로 DF, 17 크리스티안 로메로 DF, 37 미키 판 더 펜 DF, 13 데스티니 우도기 DF, 29 파페 사르 MF, 8 이브 비수마 MF, 10 제임스 매디슨 MF, 7 손흥민 MF, 22 브레넌 존슨 MF, 9 히샤를리송 FW',
  arsenal: '1 다비드 라야 GK, 4 벤 화이트 DF, 2 윌리엄 살리바 DF, 6 가브리엘 마갈량이스 DF, 35 올렉산드르 진첸코 DF, 41 데클런 라이스 MF, 8 마르틴 외데고르 MF, 19 레안드로 트로사르 MF, 7 부카요 사카 MF, 29 카이 하베르츠 MF, 11 가브리엘 제주스 FW',
  bayern: '1 마누엘 노이어 GK, 22 라파엘 게레이루 DF, 2 다요 우파메카노 DF, 3 김민재 DF, 19 알폰소 데이비스 DF, 6 요주아 키미히 MF, 8 레온 고레츠카 MF, 7 르로이 사네 MF, 42 토마스 뮐러 MF, 9 해리 케인 FW, 11 킹슬리 코망 FW',
  dortmund: '1 그레고어 코벨 GK, 5 라민 벤세바이니 DF, 25 니코 슐로터베크 DF, 4 니클라스 쥘레 DF, 26 율리안 리어손 DF, 8 펠릭스 은메차 MF, 23 엠레 잔 MF, 20 마르셀 자비처 MF, 43 제이미 비노기튼뮐러 MF, 9 세루 기라시 FW, 27 카림 아데예미 FW',

  // 농구 — KBL
  'seoul-sk': '5 김선형 G, 34 워니 C, 2 김형빈 F, 3 안영준 F, 0 오재현 G',
  'wonju-db': '3 이선 알바노 G, 32 오누아쿠 C, 2 김종규 C, 14 강상재 F, 7 박인웅 G',
  'changwon-lg': '2 유기상 G, 21 아셈 마레이 C, 11 양홍석 F, 5 정인덕 F, 6 한상혁 G',
  'suwon-kt': '1 허훈 G, 33 하윤기 C, 4 문성곤 F, 7 패리스 배스 F, 9 이현석 G',
  'ulsan-mobis': '12 함지훈 F, 21 이우석 G, 3 박무빈 G, 34 게이지 프림 C, 5 서명진 G',
  'anyang-kgc': '6 변준형 G, 7 박지훈 G, 11 배병준 F, 1 최성원 G, 32 코디 프리먼 C',
  'goyang-sono': '3 이정현 G, 7 전성현 F, 9 임동섭 F, 33 네이든 나이트 C, 11 김민수 F',
  'daegu-kogas': '4 김낙현 G, 24 앤드류 니콜슨 F, 12 신승민 F, 1 이대성 G, 34 김민욱 C',
  'seoul-samsung': '5 김동량 F, 9 이원석 C, 2 최현민 G, 31 유진수 C, 11 홍경기 G',
  'busan-kcc': '4 허웅 G, 13 이승현 F, 1 최준용 F, 36 윌리엄스 C, 6 박세진 G',
  // 농구 — WKBL
  'kb-stars': '7 박지수 C, 12 강이슬 F, 1 허예은 G, 11 이윤미 G, 5 김민정 F',
  bnk: '2 안혜지 G, 13 진안 C, 1 이소희 G, 11 박혜진 G, 3 김소니아 F',
  'samsung-life': '9 배혜윤 C, 3 이주연 G, 25 강유림 F, 21 이해란 F, 1 키아나 스미스 G',
  'woori-won': '5 김단비 F, 13 박지현 G, 9 최이샘 F, 11 이명관 G, 7 한엄지 F',
  shinhan: '10 김지영 G, 3 이경은 G, 21 김진영 F, 15 신지현 G, 33 김유진 F',
  hana: '1 박소희 G, 24 이소희 F, 7 이하은 G, 9 양인영 F, 13 김예진 C',
  // 배구 — V리그 남자부
  koreanair: '4 한선수 S, 10 정지석 OH, 25 링컨 윌리엄스 OP, 9 김규민 MB, 15 조재성 MB, 32 정한용 OH, 1 오은렬 L',
  'hyundai-capital': '12 허수봉 OP, 4 전광인 OH, 8 문성민 OP, 15 최민호 MB, 1 황승빈 S, 22 김선호 OH, 19 장지원 L',
  okman: '1 레오 OP, 3 송희채 OH, 7 차지환 MB, 9 박승수 OH, 11 김웅비 MB, 5 곽명우 S, 21 이시우 L',
  kepco: '2 임동혁 OP, 9 김지한 OH, 13 신영석 MB, 18 오재성 OH, 11 권영민 S, 7 김동근 MB, 4 신태훈 L',
  'samsung-fire': '11 요스바니 OP, 4 김정호 OH, 9 김동은 OH, 13 박계향 MB, 7 이주욱 MB, 3 유광우 S, 5 김서훈 L',
  'kb-ins': '1 비예나 OP, 10 황택의 S, 7 송명근 OH, 15 김홍정 MB, 13 이상욱 MB, 5 홍상혁 OH, 21 정민수 L',
  'woori-card': '32 아론 OP, 9 이지석 OH, 11 김지한 OH, 19 한태준 MB, 6 최석기 MB, 4 한태준 S, 1 오재성 L',
  // 배구 — V리그 여자부
  heungkuk: '10 김연경 OH, 8 투트쿠 OP, 12 정윤주 OH, 4 이주아 MB, 13 김수지 MB, 3 이원정 S, 5 신연경 L',
  'hyundai-e': '9 모마 OP, 17 위파위 OH, 4 정지윤 OH, 1 양효진 MB, 13 이다현 MB, 7 김다인 S, 14 한미르 L',
  'red-sparks': '21 메가 OP, 7 표승주 OH, 11 표승주 OH, 5 박은진 MB, 13 정호영 MB, 6 염혜선 S, 2 신은지 L',
  'gs-caltex': '8 실바 OP, 3 유서연 OH, 14 한수지 MB, 13 문명화 MB, 6 김지수 S, 11 표승주 OH, 5 오지영 L',
  ibk: '7 빅토리아 OP, 3 김지은 OH, 11 김희진 MB, 4 김수지 MB, 9 이나연 S, 13 육서영 OH, 1 신연경 L',
  dodram: '1 카타리나 OP, 11 배유나 MB, 7 전새얀 OH, 13 이윤정 MB, 5 박은서 S, 9 고의정 OH, 2 임명옥 L',
  pepper: '10 자스민 OP, 4 이한비 OH, 8 박경현 OH, 13 김세빈 MB, 11 하혜진 MB, 6 이원정 S, 3 문신영 L',
  // 야구 — KBO
  lg: '1 홍창기 RF, 2 문성주 LF, 5 신민재 2B, 32 오스틴 1B, 28 문보경 3B, 10 오지환 SS, 27 박동원 C, 7 구본혁 DH, 17 박해민 CF',
  doosan: '51 정수빈 CF, 34 양의지 C, 32 김재환 LF, 53 양석환 1B, 7 강승호 2B, 10 박계범 SS, 8 조수행 RF, 13 이유찬 3B, 44 천재환 DH',
  kia: '1 박찬호 SS, 5 김도영 3B, 47 나성범 RF, 30 소크라테스 CF, 34 최형우 DH, 6 김선빈 2B, 8 이창진 LF, 42 한준수 C, 2 박정우 1B',
  'samsung-lions': '5 김지찬 CF, 7 이재현 SS, 39 구자욱 LF, 40 디아즈 1B, 24 강민호 C, 28 김영웅 3B, 36 이성규 RF, 16 류지혁 2B, 9 윤정빈 DH',
  hanwha: '7 이원석 SS, 24 문현빈 3B, 8 노시환 1B, 22 채은성 LF, 31 페라자 RF, 16 하주석 DH, 13 최재훈 C, 43 장진혁 CF, 62 황영묵 2B',
  nc: '2 박민우 2B, 31 손아섭 RF, 22 데이비슨 1B, 5 김휘집 SS, 23 박건우 CF, 25 김형준 C, 36 권희동 LF, 7 최정원 3B, 13 서호철 DH',
  ssg: '54 추신수 RF, 6 최지훈 CF, 30 에레디아 LF, 35 한유섬 DH, 2 박성한 SS, 14 최정 3B, 24 오태곤 1B, 32 조형우 C, 7 김성현 2B',
  lotte: '65 윤동희 RF, 91 황성빈 CF, 29 레이예스 LF, 8 전준우 DH, 2 손호영 2B, 33 나승엽 1B, 47 유강남 C, 15 신윤후 3B, 52 고승민 SS',
  kt: '3 김민혁 LF, 50 강백호 DH, 25 로하스 RF, 13 문상철 1B, 48 박병호 DH, 10 황재균 3B, 22 장성우 C, 4 심우준 SS, 17 배정대 CF',
  kiwoom: '1 이주형 LF, 2 송성문 3B, 33 김건희 C, 13 최주환 1B, 7 임지열 DH, 29 김동엽 RF, 22 김재현 SS, 5 박찬혁 2B, 17 원성준 CF',
  // 농구 — NBA (v2.4.0)
  'nba-bos': '0 제이슨 테이텀 F, 7 제일런 브라운 G, 9 데릭 화이트 G, 42 알 호포드 C, 8 크리스타프스 포르징기스 C',
  'nba-nyk': '11 제일런 브런슨 G, 25 미칼 브리지스 F, 3 OG 아누노비 F, 32 칼앤서니 타운스 C, 2 마일스 맥브라이드 G',
  'nba-mil': '34 야니스 아데토쿤보 F, 0 데미안 릴라드 G, 20 AJ 그린 G, 11 브룩 로페즈 C, 5 게리 트렌트 G',
  'nba-cle': '45 도노반 미첼 G, 10 다리우스 갈랜드 G, 4 에반 모블리 C, 32 딘 윕 F, 31 자레드 앨런 C',
  'nba-orl': '5 파울로 반케로 F, 22 프란츠 바그너 F, 3 켄타비어스 콜드웰포프 G, 34 웬델 카터 C, 12 모리츠 바그너 F',
  'nba-mia': '13 밤 아데바요 C, 22 앤드류 위긴스 F, 5 테리 로지어 G, 14 타일러 히로 G, 24 헤이우드 하이스미스 F',
  'nba-phi': '21 조엘 엠비드 C, 0 타이리스 맥시 G, 8 폴 조지 F, 5 켈리 우브레 G, 1 바비 포트슨 G',
  'nba-ind': '0 타이리스 핼리버튼 G, 43 파스칼 시아캄 F, 23 에런 네스미스 F, 33 마이일스 터너 C, 4 베네딕트 매서린 G',
  'nba-den': '15 니콜라 요키치 C, 27 자말 머리 G, 5 마이클 포터 주니어 F, 1 페이턴 왓슨 G, 0 크리스천 브라운 G',
  'nba-okc': '2 셰이 길저스알렉산더 G, 7 쳇 홈그렌 C, 8 제일런 윌리엄스 F, 22 케이슨 월리스 G, 55 아이재아 하트 F',
  'nba-min': '5 앤서니 에드워즈 G, 27 루디 고베어 C, 30 줄리어스 랜들 F, 10 마이크 컨리 G, 3 제이든 맥대니얼스 F',
  'nba-lal': '77 루카 돈치치 G, 23 르브론 제임스 F, 15 오스틴 리브스 G, 12 루이 하치무라 F, 2 디안드레 에이턴 C',
  'nba-gsw': '30 스테픈 커리 G, 23 드레이먼드 그린 F, 5 지미 버틀러 F, 0 조나단 쿠밍가 F, 4 브랜딘 포지엠스키 G',
  'nba-dal': '11 카이리 어빙 G, 1 앤서니 데이비스 F, 3 클레이 톰프슨 G, 7 드와이트 파월 G, 2 데릭 라이블리 C',
  'nba-lac': '2 카와이 레너드 F, 1 제임스 하든 G, 40 이비차 주바치 C, 0 크리스 던 G, 7 노먼 파월 G',
  'nba-phx': '35 케빈 듀랜트 F, 1 데빈 부커 G, 3 브래들리 빌 G, 21 그레이슨 앨런 G, 20 유수프 누르키치 C',
  // 야구 — MLB (v2.4.0)
  lad: '50 무키 베츠 RF, 17 오타니 쇼헤이 DH, 5 프레디 프리먼 1B, 25 윌 스미스 C, 6 맥스 먼시 3B, 44 앤디 페이지스 LF, 9 개빈 럭스 2B, 72 미겔 로하스 SS, 33 제임스 아웃맨 CF',
  sd: '23 페르난도 타티스 주니어 RF, 7 김하성 2B, 11 잭슨 메릴 CF, 2 매니 마차도 3B, 9 루이스 아라에스 1B, 4 잰더 보가츠 SS, 12 루이스 캄푸사노 C, 14 게빈 시트 LF, 32 엘리아스 디아스 DH',
  sf: '51 이정후 CF, 7 윌리 아다메스 SS, 35 맷 챕먼 3B, 17 엘리엇 라모스 RF, 14 패트릭 베일리 C, 5 마이크 야스트젬스키 LF, 31 라몬테 웨이드 1B, 49 타일러 피츠제럴드 2B, 10 케이시 슈미트 DH',
  nyy: '99 애런 저지 RF, 22 후안 소토 LF, 27 지안카를로 스탠턴 DH, 48 앤서니 볼피 3B, 25 글레이버 토레스 2B, 12 오스틴 웰스 C, 11 앤서니 리조 1B, 95 오스왈도 카브레라 SS, 24 자손 도밍게스 CF',
  bos: '11 라파엘 데버스 3B, 7 마사타카 요시다 LF, 2 자렌 듀란 CF, 10 트레버 스토리 SS, 24 트리스톤 카사스 1B, 12 코너 웡 C, 5 알렉스 버두고 RF, 28 크리스티안 캠벨 2B, 36 닉 소가드 DH',
};

const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '전', '홍', '유', '고', '문', '양', '손', '배', '백', '허', '남', '심'];
const GIVEN = ['민수', '도윤', '시우', '건우', '현우', '지호', '준서', '예준', '재윤', '우진', '성민', '동현', '태양', '승우', '정우', '재민', '현준', '지훈', '영재', '규민', '찬영', '도현', '시현', '하준', '민재', '윤호', '태윤', '정민', '건호', '승현'];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseRoster(src) {
  return src.split(',').map((chunk) => {
    const parts = chunk.trim().split(/\s+/);
    return { no: Number(parts[0]) || 0, name: parts[1] || '선수', pos: parts[2] || '' };
  });
}

function autoRoster(t) {
  const seed = hashStr(t.id);
  const pick = (arr, i) => arr[(seed + i * 7 + (i >> 1)) % arr.length];
  const name = (i) => `${pick(SURNAMES, i)}${pick(GIVEN, i + 3)}`;
  let pos;
  let nos;
  if (t.sport === 'football') {
    pos = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW'];
    nos = [1, 2, 4, 5, 13, 6, 8, 10, 14, 9, 11];
  } else if (t.sport === 'basketball') {
    pos = ['G', 'G', 'F', 'F', 'C'];
    nos = [3, 7, 11, 21, 33];
  } else if (t.sport === 'volleyball') {
    pos = ['S', 'OH', 'OP', 'MB', 'MB', 'OH', 'L'];
    nos = [1, 4, 7, 9, 13, 15, 21];
  } else {
    pos = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
    nos = [2, 4, 7, 10, 14, 17, 21, 27, 33];
  }
  return pos.map((p, i) => ({ no: nos[i], name: name(i), pos: p }));
}

export const ROSTERS = {};
for (const t of TEAM_LIST) {
  ROSTERS[t.id] = ROSTER_SRC[t.id] ? parseRoster(ROSTER_SRC[t.id]) : autoRoster(t);
}

// -----------------------------------------------------------------------------
// 4. 시간 헬퍼
// -----------------------------------------------------------------------------
const MS_MIN = 60000;
const iso = (d) => d.toISOString();
function dayAt(now, dayOffset, h, m) {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return iso(d);
}
function relMin(now, min) {
  return iso(new Date(now.getTime() + min * MS_MIN));
}

// -----------------------------------------------------------------------------
// 5. 인천 vs FC서울 — 실시간 중계 시나리오 (engine.js 규격)
// -----------------------------------------------------------------------------
const FOOTBALL_LIVE_RAW = [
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

const FOOTBALL_FANS = [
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
  { minute: 70.4, user: '인천토박이', side: 'home', text: '김도혁 카드 조심하자' },
  { minute: 79.6, user: '서울맨', side: 'away', text: '조영욱 들어온다, 동점 가자' },
  { minute: 83.4, user: '꾸럴동', side: 'home', text: '오스마르 퇴장 ㅋㅋㅋ 수적 우위!' },
  { minute: 87.0, user: '인천토박이', side: 'home', text: '버티자 제발' },
  { minute: 88.6, user: '축구덕후', side: null, text: '인천이 오늘은 달라 보이네요' },
  { minute: 90.5, user: '송도맨', side: 'home', text: '이겼다!!!!' },
];

const FOOTBALL_STATS = [
  { minute: 0, possession: { home: 50, away: 50 }, shots: { home: 0, away: 0 }, shotsOnGoal: { home: 0, away: 0 }, corners: { home: 0, away: 0 }, fouls: { home: 0, away: 0 } },
  { minute: 12, possession: { home: 53, away: 47 }, shots: { home: 2, away: 1 }, shotsOnGoal: { home: 1, away: 0 }, corners: { home: 1, away: 0 }, fouls: { home: 2, away: 1 } },
  { minute: 34, possession: { home: 51, away: 49 }, shots: { home: 6, away: 4 }, shotsOnGoal: { home: 3, away: 2 }, corners: { home: 2, away: 2 }, fouls: { home: 5, away: 4 } },
  { minute: 57, possession: { home: 52, away: 48 }, shots: { home: 8, away: 6 }, shotsOnGoal: { home: 4, away: 3 }, corners: { home: 3, away: 2 }, fouls: { home: 7, away: 8 } },
  { minute: 74, possession: { home: 55, away: 45 }, shots: { home: 11, away: 7 }, shotsOnGoal: { home: 5, away: 3 }, corners: { home: 4, away: 3 }, fouls: { home: 9, away: 11 } },
  { minute: 90, possession: { home: 54, away: 46 }, shots: { home: 14, away: 10 }, shotsOnGoal: { home: 6, away: 4 }, corners: { home: 5, away: 3 }, fouls: { home: 11, away: 14 } },
];

// -----------------------------------------------------------------------------
// 6. 농구 LIVE 시나리오 — 서울 SK vs 원주 DB (KBL)
// -----------------------------------------------------------------------------
const bskEv = (id, at, type, side, player, scoreAfter, extra = {}) => ({
  id,
  at,
  type,
  side,
  player,
  scoreAfter: { home: scoreAfter[0], away: scoreAfter[1] },
  ...extra,
});

const BASKETBALL_EVENTS = [
  bskEv('bk-q2', 24 * 60, 'QuarterEnd', null, null, [58, 52], { quarter: 2 }),
  bskEv('bk-1', 25 * 60 + 10, 'Basket2', 'home', '김선형', [60, 52], { assist: '워니', points: 2 }),
  bskEv('bk-2', 25 * 60 + 40, 'Basket3', 'away', '이선 알바노', [60, 55], { points: 3 }),
  bskEv('bk-3', 26 * 60 + 20, 'Basket2', 'home', '워니', [62, 55], { assist: '김선형', points: 2 }),
  bskEv('bk-4', 26 * 60 + 55, 'Basket2', 'away', '오누아쿠', [62, 57], { points: 2 }),
  bskEv('bk-5', 27 * 60 + 15, 'Basket3', 'home', '김형빈', [65, 57], { assist: '오재현', points: 3 }),
  bskEv('bk-6', 27 * 60 + 40, 'FreeThrow', 'away', '김종규', [65, 58], { points: 1 }),
  bskEv('bk-7', 28 * 60 + 20, 'Basket3', 'away', '이관희', [65, 61], { points: 3 }),
  bskEv('bk-8', 29 * 60 + 5, 'Basket2', 'home', '워니', [67, 61], { assist: '김선형', points: 2 }),
  bskEv('bk-9', 29 * 60 + 40, 'Basket2', 'away', '오누아쿠', [67, 63], { points: 2 }),
  bskEv('bk-10', 30 * 60 + 12, 'Basket3', 'home', '김선형', [70, 63], { points: 3 }),
  bskEv('bk-11', 30 * 60 + 50, 'Basket2', 'away', '이선 알바노', [70, 65], { points: 2 }),
  bskEv('bk-12', 31 * 60 + 15, 'Basket2', 'home', '워니', [72, 65], { assist: '안영준', points: 2 }),
  bskEv('bk-13', 31 * 60 + 55, 'Basket3', 'away', '이관희', [72, 68], { points: 3 }),
  bskEv('bk-14', 32 * 60 + 30, 'Basket2', 'home', '김형빈', [74, 68], { points: 2 }),
  bskEv('bk-15', 33 * 60 + 10, 'FreeThrow', 'away', '김종규', [74, 69], { points: 1 }),
  bskEv('bk-16', 33 * 60 + 20, 'FreeThrow', 'away', '김종규', [74, 70], { points: 1 }),
  bskEv('bk-17', 34 * 60 + 40, 'Basket3', 'home', '김선형', [77, 70], { points: 3 }),
  bskEv('bk-18', 35 * 60 + 58, 'Basket3', 'away', '이관희', [77, 73], { points: 3 }),
  bskEv('bk-q3', 36 * 60, 'QuarterEnd', null, null, [77, 73], { quarter: 3 }),
  bskEv('bk-to1', 36 * 60 + 30, 'Timeout', 'away', '원주 DB', [77, 73], {}),
  bskEv('bk-19', 37 * 60 + 20, 'Basket2', 'away', '오누아쿠', [77, 75], { points: 2 }),
  bskEv('bk-20', 38 * 60, 'Basket3', 'home', '김선형', [80, 75], { points: 3 }),
  bskEv('bk-21', 39 * 60 + 10, 'Basket2', 'home', '워니', [82, 75], { assist: '김형빈', points: 2 }),
  bskEv('bk-22', 40 * 60 + 5, 'Basket3', 'away', '이관희', [82, 78], { points: 3 }),
  bskEv('bk-23', 41 * 60 + 30, 'Basket2', 'home', '김형빈', [84, 78], { points: 2 }),
  bskEv('bk-24', 42 * 60 + 15, 'Basket2', 'away', '오누아쿠', [84, 80], { points: 2 }),
  bskEv('bk-25', 43 * 60 + 40, 'Basket3', 'home', '김선형', [87, 80], { points: 3 }),
  bskEv('bk-26', 44 * 60 + 50, 'Basket2', 'away', '오누아쿠', [87, 82], { points: 2 }),
  bskEv('bk-27', 45 * 60 + 30, 'FreeThrow', 'home', '워니', [88, 82], { points: 1 }),
  bskEv('bk-28', 46 * 60 + 40, 'Basket2', 'home', '김형빈', [90, 82], { points: 2 }),
  bskEv('bk-29', 47 * 60 + 10, 'Basket2', 'away', '오누아쿠', [90, 84], { points: 2 }),
  bskEv('bk-30', 47 * 60 + 35, 'Basket3', 'away', '이관희', [90, 86], { points: 3 }),
  bskEv('bk-full', 48 * 60, 'FullTime', null, null, [90, 86], { quarter: 4 }),
];

const BASKETBALL_FANS = [
  { at: 1700, user: '점잖은농구팬', side: 'home', text: '워니 오늘 리바운드 미쳤다' },
  { at: 1760, user: 'DB팬', side: 'away', text: '알바노 3점 들어가라' },
  { at: 1820, user: '농구직관', side: null, text: '3쿼터 흐름이 빠르네요' },
  { at: 1890, user: 'SK팬', side: 'home', text: '김선형 3점 들어갔다!' },
  { at: 1965, user: 'DB팬', side: 'away', text: '오누아쿠 골밑에서 버텨준다' },
  { at: 2060, user: '농구직관', side: null, text: '김형빈 오늘 컨디션 좋다' },
  { at: 2170, user: 'SK팬', side: 'home', text: '3쿼터 4점 차, 아직 안심 못해' },
  { at: 2300, user: 'DB팬', side: 'away', text: '이관희 3점 가자!' },
  { at: 2460, user: '점잖은농구팬', side: 'home', text: '4쿼터 초반 흐름 좋아요' },
  { at: 2610, user: 'SK팬', side: 'home', text: '김선형 오늘 3점 4개째' },
  { at: 2760, user: '농구직관', side: null, text: '마지막 2분, SK가 리드 유지' },
  { at: 2860, user: 'DB팬', side: 'away', text: '아 아쉽다 오늘은 SK가 강하네' },
];

const BASKETBALL_STATS_START = [
  { name: '2점슛 성공', home: 20, away: 18 },
  { name: '3점슛 성공', home: 6, away: 6 },
  { name: '자유투 성공', home: 5, away: 4 },
  { name: '리바운드', home: 24, away: 22 },
  { name: '어시스트', home: 14, away: 12 },
  { name: '스틸', home: 5, away: 4 },
  { name: '실책', home: 7, away: 8 },
];
const BASKETBALL_STATS_END = [
  { name: '2점슛 성공', home: 28, away: 25 },
  { name: '3점슛 성공', home: 9, away: 10 },
  { name: '자유투 성공', home: 7, away: 6 },
  { name: '리바운드', home: 36, away: 34 },
  { name: '어시스트', home: 20, away: 18 },
  { name: '스틸', home: 7, away: 6 },
  { name: '실책', home: 10, away: 12 },
];

// -----------------------------------------------------------------------------
// 6-b. NBA LIVE 시나리오 (v2.4.0) — LA 레이커스 vs 뉴욕 닉스 (3Q 08:40 58:53 시작 → 89:87 종료)
// -----------------------------------------------------------------------------
const NBA_LIVE_EVENTS = [
  bskEv('nba-q1', 12 * 60, 'QuarterEnd', null, null, [30, 26], { quarter: 1 }),
  bskEv('nba-1', 745, 'Basket3', 'home', '루카 돈치치', [33, 26], { points: 3 }),
  bskEv('nba-2', 780, 'Basket2', 'away', '제일런 브런슨', [33, 28], { points: 2 }),
  bskEv('nba-3', 815, 'Basket2', 'home', '르브론 제임스', [35, 28], { points: 2 }),
  bskEv('nba-4', 850, 'Basket3', 'away', 'OG 아누노비', [35, 31], { points: 3 }),
  bskEv('nba-5', 885, 'FreeThrow', 'home', '오스틴 리브스', [36, 31], { points: 1 }),
  bskEv('nba-6', 920, 'Basket2', 'away', '칼앤서니 타운스', [36, 33], { points: 2 }),
  bskEv('nba-7', 960, 'Basket3', 'home', '루카 돈치치', [39, 33], { points: 3 }),
  bskEv('nba-8', 1000, 'Basket2', 'away', '제일런 브런슨', [39, 35], { points: 2 }),
  bskEv('nba-9', 1040, 'Basket2', 'home', '르브론 제임스', [41, 35], { points: 2 }),
  bskEv('nba-10', 1080, 'Basket3', 'away', '마일스 맥브라이드', [41, 38], { points: 3 }),
  bskEv('nba-11', 1120, 'Basket2', 'home', '디안드레 에이턴', [43, 38], { points: 2 }),
  bskEv('nba-12', 1160, 'Basket2', 'away', '칼앤서니 타운스', [43, 40], { points: 2 }),
  bskEv('nba-13', 1200, 'Basket3', 'home', '오스틴 리브스', [46, 40], { points: 3 }),
  bskEv('nba-14', 1250, 'Basket2', 'away', '제일런 브런슨', [46, 42], { points: 2 }),
  bskEv('nba-15', 1300, 'Basket2', 'home', '루카 돈치치', [48, 42], { points: 2 }),
  bskEv('nba-16', 1360, 'Basket3', 'away', '미칼 브리지스', [48, 45], { points: 3 }),
  bskEv('nba-17', 1400, 'Basket2', 'home', '르브론 제임스', [50, 45], { points: 2 }),
  bskEv('nba-18', 1415, 'Basket3', 'away', '제일런 브런슨', [50, 48], { points: 3 }),
  bskEv('nba-q2', 24 * 60, 'QuarterEnd', null, null, [50, 48], { quarter: 2 }),
  bskEv('nba-19', 1470, 'Basket3', 'home', '루카 돈치치', [53, 48], { points: 3 }),
  bskEv('nba-20', 1500, 'Basket2', 'away', '칼앤서니 타운스', [53, 50], { points: 2 }),
  bskEv('nba-21', 1530, 'Basket2', 'home', '르브론 제임스', [55, 50], { points: 2 }),
  bskEv('nba-22', 1560, 'Basket2', 'away', '제일런 브런슨', [55, 52], { points: 2 }),
  bskEv('nba-23', 1590, 'Basket3', 'home', '오스틴 리브스', [58, 52], { points: 3 }),
  bskEv('nba-24', 1620, 'FreeThrow', 'away', '칼앤서니 타운스', [58, 53], { points: 1 }),
  bskEv('nba-25', 1665, 'Basket2', 'home', '루카 돈치치', [60, 53], { points: 2 }),
  bskEv('nba-26', 1700, 'Basket3', 'away', '제일런 브런슨', [60, 56], { points: 3 }),
  bskEv('nba-27', 1735, 'Basket3', 'home', '르브론 제임스', [63, 56], { points: 3 }),
  bskEv('nba-28', 1770, 'Basket2', 'away', '칼앤서니 타운스', [63, 58], { points: 2 }),
  bskEv('nba-29', 1805, 'FreeThrow', 'home', '오스틴 리브스', [64, 58], { points: 1 }),
  bskEv('nba-30', 1840, 'Basket3', 'away', '마일스 맥브라이드', [64, 61], { points: 3 }),
  bskEv('nba-31', 1875, 'Basket2', 'home', '루카 돈치치', [66, 61], { points: 2 }),
  bskEv('nba-32', 1910, 'Basket2', 'away', '제일런 브런슨', [66, 63], { points: 2 }),
  bskEv('nba-33', 1945, 'Basket3', 'home', '오스틴 리브스', [69, 63], { points: 3 }),
  bskEv('nba-34', 1980, 'Basket2', 'away', '칼앤서니 타운스', [69, 65], { points: 2 }),
  bskEv('nba-35', 2015, 'Basket2', 'home', '르브론 제임스', [71, 65], { points: 2 }),
  bskEv('nba-to1', 2050, 'Timeout', 'away', '뉴욕 닉스', [71, 65], {}),
  bskEv('nba-36', 2080, 'Basket3', 'away', '제일런 브런슨', [71, 68], { points: 3 }),
  bskEv('nba-37', 2115, 'Basket2', 'home', '르브론 제임스', [73, 68], { points: 2 }),
  bskEv('nba-38', 2140, 'Basket2', 'away', 'OG 아누노비', [73, 70], { points: 2 }),
  bskEv('nba-q3', 36 * 60, 'QuarterEnd', null, null, [73, 70], { quarter: 3 }),
  bskEv('nba-39', 2210, 'Basket2', 'home', '루카 돈치치', [75, 70], { points: 2 }),
  bskEv('nba-40', 2260, 'Basket3', 'away', '제일런 브런슨', [75, 73], { points: 3 }),
  bskEv('nba-41', 2310, 'Basket3', 'home', '오스틴 리브스', [78, 73], { points: 3 }),
  bskEv('nba-42', 2360, 'Basket2', 'away', '칼앤서니 타운스', [78, 75], { points: 2 }),
  bskEv('nba-43', 2410, 'Basket2', 'home', '르브론 제임스', [80, 75], { points: 2 }),
  bskEv('nba-44', 2460, 'Basket3', 'away', '마일스 맥브라이드', [80, 78], { points: 3 }),
  bskEv('nba-45', 2510, 'Basket3', 'home', '루카 돈치치', [83, 78], { points: 3 }),
  bskEv('nba-46', 2560, 'Basket2', 'away', '제일런 브런슨', [83, 80], { points: 2 }),
  bskEv('nba-47', 2610, 'Basket2', 'home', '르브론 제임스', [85, 80], { points: 2 }),
  bskEv('nba-48', 2660, 'Basket3', 'away', 'OG 아누노비', [85, 83], { points: 3 }),
  bskEv('nba-49', 2710, 'FreeThrow', 'home', '루카 돈치치', [86, 83], { points: 1 }),
  bskEv('nba-50', 2760, 'Basket2', 'away', '칼앤서니 타운스', [86, 85], { points: 2 }),
  bskEv('nba-51', 2800, 'Basket3', 'home', '오스틴 리브스', [89, 85], { points: 3 }),
  bskEv('nba-52', 2840, 'Basket2', 'away', '제일런 브런슨', [89, 87], { points: 2 }),
  bskEv('nba-full', 48 * 60, 'FullTime', null, null, [89, 87], { quarter: 4 }),
];

const NBA_LIVE_FANS = [
  { at: 1450, user: '레이커스팬', side: 'home', text: '돈치치 오늘 첫 패스부터 좋다' },
  { at: 1600, user: '닉스팬', side: 'away', text: '브런슨 3점 가자!' },
  { at: 1690, user: 'NBA직관', side: null, text: '3쿼터 들어 흐름이 빨라지네요' },
  { at: 1850, user: '레이커스팬', side: 'home', text: '르브론 덩크!!' },
  { at: 2000, user: '닉스팬', side: 'away', text: '타운스 골밑에서 버텨줘' },
  { at: 2150, user: 'NBA직관', side: null, text: '3쿼터 종료, 5점 차 접전' },
  { at: 2300, user: '레이커스팬', side: 'home', text: '리브스 3점 또 들어간다' },
  { at: 2500, user: '닉스팬', side: 'away', text: '맥브라이드 벤치 화력 좋다' },
  { at: 2700, user: 'NBA직관', side: null, text: '마지막 2분, 레이커스가 3점 앞서' },
  { at: 2850, user: '레이커스팬', side: 'home', text: '홈에서 접전 승리 가자!' },
];

const NBA_STATS_START = [
  { name: '2점슛 성공', home: 22, away: 20 },
  { name: '3점슛 성공', home: 6, away: 5 },
  { name: '자유투 성공', home: 4, away: 4 },
  { name: '리바운드', home: 25, away: 23 },
  { name: '어시스트', home: 15, away: 13 },
  { name: '스틸', home: 5, away: 4 },
  { name: '실책', home: 6, away: 5 },
];
const NBA_STATS_END = [
  { name: '2점슛 성공', home: 31, away: 29 },
  { name: '3점슛 성공', home: 9, away: 8 },
  { name: '자유투 성공', home: 7, away: 6 },
  { name: '리바운드', home: 40, away: 37 },
  { name: '어시스트', home: 23, away: 20 },
  { name: '스틸', home: 8, away: 7 },
  { name: '실책', home: 10, away: 9 },
];

// -----------------------------------------------------------------------------
// 7. 배구 LIVE 시나리오 — 흥국생명 vs 현대건설 (3세트 18:16 시작 → 3-2 종료)
// -----------------------------------------------------------------------------
function buildVolleyballLive() {
  const names = {
    home: ['김연경', '투트쿠', '정윤주', '이주아', '김수지', '이원정'],
    away: ['모마', '위파위', '정지윤', '양효진', '이다현', '김다인'],
  };
  const plan = [
    { setNo: 3, h: 18, a: 16, fh: 25, fa: 23, winner: 'home' },
    { setNo: 4, h: 0, a: 0, fh: 20, fa: 25, winner: 'away' },
    { setNo: 5, h: 0, a: 0, fh: 15, fa: 12, winner: 'home' },
  ];
  let sets = { home: 1, away: 1 };
  const events = [];
  const fans = [];
  let t = 0;
  let seqIdx = 0;

  events.push({ id: 'vb-resume', at: 0, type: 'Resume', side: null, scoreAfter: { ...sets }, setNo: 3, setPoints: { home: 18, away: 16 }, silent: true });

  for (const s of plan) {
    const nh = s.fh - s.h;
    const na = s.fa - s.a;
    const winner = s.winner;
    const list = [];
    let hh = winner === 'home' ? nh - 1 : nh;
    let aa = winner === 'away' ? na - 1 : na;
    let next = winner;
    while (hh > 0 || aa > 0) {
      let side;
      if (hh === 0) side = 'away';
      else if (aa === 0) side = 'home';
      else side = next;
      if (side === 'home') { hh -= 1; next = 'away'; } else { aa -= 1; next = 'home'; }
      list.push(side);
    }
    list.push(winner);
    let h = s.h;
    let a = s.a;
    for (let i = 0; i < list.length; i++) {
      const side = list[i];
      t += 2.1 + ((seqIdx + s.setNo) % 3) * 0.25;
      if (side === 'home') h += 1; else a += 1;
      const detailPool = ['spike', 'spike', 'spike', 'block', 'spike', 'ace'];
      const detail = detailPool[(seqIdx + s.setNo) % detailPool.length];
      const roster = names[side];
      const player = roster[(seqIdx * 3 + s.setNo) % roster.length];
      const setPoint = (side === 'home' ? h === s.fh - 1 : a === s.fa - 1) && (h >= 24 || a >= 24 || s.setNo === 5);
      const close = h >= 20 && a >= 20 && h === a;
      const notable = detail === 'ace' || detail === 'block' || setPoint || close || i === list.length - 1;
      events.push({
        id: `vb-s${s.setNo}-r${i + 1}`,
        at: Math.round(t * 10) / 10,
        type: 'Rally',
        side,
        player: detail === 'ace' ? roster[5] : player,
        detail,
        points: 1,
        setNo: s.setNo,
        setPoints: { home: h, away: a },
        scoreAfter: { ...sets },
        silent: !notable,
      });
      seqIdx += 1;
      if (i % 9 === 4) {
        const fanPool = [
          ['배구직관', null, '분위기 엄청 뜨겁네요'],
          ['흥국팬', 'home', '김연경 오늘 공격 성공률 좋다'],
          ['건설팬', 'away', '모마 서브 집중하자'],
          ['프로배구러버', null, '세트 후반까지 팽팽하네요'],
          ['흥국팬', 'home', '리시브 흔들리지 말자'],
          ['건설팬', 'away', '양효진 블로킹 나왔다'],
          ['배구직관', null, '5세트 가면 누가 이길까요'],
          ['흥국팬', 'home', '홈 응원 힘 받아서 간다'],
        ];
        const f = fanPool[(seqIdx + s.setNo) % fanPool.length];
        fans.push({ at: Math.round((t + 1) * 10) / 10, user: f[0], side: f[1], text: f[2] });
      }
    }
    // 세트 종료
    if (sideWinner(list) === 'home') sets = { home: sets.home + 1, away: sets.away };
    else sets = { home: sets.home, away: sets.away + 1 };
    t += 0.9;
    events.push({
      id: `vb-set${s.setNo}-end`,
      at: Math.round(t * 10) / 10,
      type: 'SetEnd',
      side: sideWinner(list),
      setNo: s.setNo,
      setPoints: { home: s.fh, away: s.fa },
      scoreAfter: { ...sets },
    });
    t += 1.4;
  }
  events.push({ id: 'vb-full', at: Math.round((t + 1.5) * 10) / 10, type: 'FullTime', side: null, setNo: 5, setPoints: { home: 15, away: 12 }, scoreAfter: { ...sets } });
  const endClock = events[events.length - 1].at + 1.5;
  fans.sort((x, y) => x.at - y.at);

  return {
    clockType: 'volleyball',
    startClock: 0,
    endClock,
    anchorScore: { home: 1, away: 1 },
    anchorSet: { setNo: 3, home: 18, away: 16 },
    anchorSetScores: [{ home: 25, away: 21 }, { home: 22, away: 25 }],
    events,
    fans,
    baseChatCount: 168,
    statsStart: [
      { name: '공격 성공', home: 24, away: 22 },
      { name: '블로킹', home: 4, away: 3 },
      { name: '서브 에이스', home: 1, away: 1 },
      { name: '상대 범실', home: 8, away: 9 },
      { name: '디그', home: 18, away: 16 },
    ],
    statsEnd: [
      { name: '공격 성공', home: 54, away: 49 },
      { name: '블로킹', home: 9, away: 8 },
      { name: '서브 에이스', home: 4, away: 3 },
      { name: '상대 범실', home: 17, away: 19 },
      { name: '디그', home: 38, away: 36 },
    ],
    ticker: '3세트 · 흥국생명 18 : 16 현대건설',
  };
}
function sideWinner(list) {
  return list[list.length - 1];
}

// -----------------------------------------------------------------------------
// 8. 야구 LIVE 시나리오 — LG 트윈스 vs 두산 베어스 (7회말 5:3 시작)
// -----------------------------------------------------------------------------
const bblEv = (id, at, type, side, player, scoreAfter, inningLabel, extra = {}) => ({
  id,
  at,
  type,
  side,
  player,
  scoreAfter: scoreAfter ? { home: scoreAfter[0], away: scoreAfter[1] } : null,
  inningLabel,
  ...extra,
});

const BASEBALL_EVENTS = [
  bblEv('bb-1', 780, 'InningStart', 'home', null, [5, 3], '7회말'),
  bblEv('bb-2', 786, 'Walk', 'home', '박동원', [5, 3], '7회말'),
  bblEv('bb-3', 790, 'Hit', 'home', '문성주', [5, 3], '7회말', { detail: 'single' }),
  bblEv('bb-4', 794, 'Out', 'home', '신민재', [5, 3], '7회말', { detail: 'bunt' }),
  bblEv('bb-5', 799, 'Hit', 'home', '홍창기', [7, 3], '7회말', { detail: 'single', points: 2 }),
  bblEv('bb-6', 804, 'PitchingChange', 'away', '이영하', null, '7회말'),
  bblEv('bb-7', 808, 'Strikeout', 'home', '오스틴', [7, 3], '7회말'),
  bblEv('bb-8', 812, 'Hit', 'home', '문보경', [7, 3], '7회말', { detail: 'single' }),
  bblEv('bb-9', 817, 'Hit', 'home', '구본혁', [8, 3], '7회말', { detail: 'single', points: 1 }),
  bblEv('bb-10', 822, 'Strikeout', 'home', '박해민', [8, 3], '7회말'),
  bblEv('bb-11', 825, 'InningEnd', 'home', null, [8, 3], '7회말'),
  bblEv('bb-12', 830, 'InningStart', 'away', null, [8, 3], '8회초'),
  bblEv('bb-13', 835, 'Hit', 'away', '정수빈', [8, 3], '8회초', { detail: 'single' }),
  bblEv('bb-14', 840, 'Strikeout', 'away', '김재환', [8, 3], '8회초'),
  bblEv('bb-15', 845, 'Walk', 'away', '양석환', [8, 3], '8회초'),
  bblEv('bb-16', 850, 'DoublePlay', 'away', '강승호', [8, 3], '8회초'),
  bblEv('bb-17', 852, 'InningEnd', 'away', null, [8, 3], '8회초'),
  bblEv('bb-18', 860, 'InningStart', 'home', null, [8, 3], '8회말'),
  bblEv('bb-19', 866, 'Steal', 'home', '박해민', [8, 3], '8회말'),
  bblEv('bb-20', 870, 'Hit', 'home', '홍창기', [8, 3], '8회말', { detail: 'single' }),
  bblEv('bb-21', 878, 'Homerun', 'home', '오스틴', [10, 3], '8회말', { points: 2 }),
  bblEv('bb-22', 884, 'Strikeout', 'home', '문보경', [10, 3], '8회말'),
  bblEv('bb-23', 888, 'Strikeout', 'home', '오지환', [10, 3], '8회말'),
  bblEv('bb-24', 890, 'InningEnd', 'home', null, [10, 3], '8회말'),
  bblEv('bb-25', 895, 'InningStart', 'away', null, [10, 3], '9회초'),
  bblEv('bb-26', 900, 'Hit', 'away', '정수빈', [10, 3], '9회초', { detail: 'single' }),
  bblEv('bb-27', 905, 'Homerun', 'away', '양의지', [10, 5], '9회초', { points: 2 }),
  bblEv('bb-28', 910, 'Strikeout', 'away', '김재환', [10, 5], '9회초'),
  bblEv('bb-29', 915, 'Strikeout', 'away', '양석환', [10, 5], '9회초'),
  bblEv('bb-30', 918, 'Out', 'away', '강승호', [10, 5], '9회초', { detail: 'ground' }),
  bblEv('bb-31', 925, 'FullTime', null, null, [10, 5], '9회초'),
];

const BASEBALL_FANS = [
  { at: 783, user: '잠실직관', side: 'home', text: '7회말 역전 가자!' },
  { at: 796, user: '두산팬', side: 'away', text: '번트 처리 침착했다' },
  { at: 802, user: 'LG팬', side: 'home', text: '홍창기 적시타!!!' },
  { at: 842, user: '잠실직관', side: null, text: '정수빈 안타 나왔다' },
  { at: 879, user: 'LG팬', side: 'home', text: '오스틴 투런 미쳤다!!!' },
  { at: 907, user: '두산팬', side: 'away', text: '양의지 투런 홈런!' },
  { at: 920, user: '잠실직관', side: null, text: '경기 끝, LG 승리 확정' },
];

const BASEBALL_STATS_START = [
  { name: '안타', home: 9, away: 7 },
  { name: '홈런', home: 0, away: 0 },
  { name: '볼넷', home: 3, away: 2 },
  { name: '삼진', home: 5, away: 7 },
  { name: '실책', home: 0, away: 0 },
  { name: '잔루', home: 6, away: 5 },
];
const BASEBALL_STATS_END = [
  { name: '안타', home: 14, away: 11 },
  { name: '홈런', home: 1, away: 1 },
  { name: '볼넷', home: 5, away: 3 },
  { name: '삼진', home: 8, away: 10 },
  { name: '실책', home: 0, away: 0 },
  { name: '잔루', home: 8, away: 6 },
];

// -----------------------------------------------------------------------------
// 9. 프리뷰 헬퍼
// -----------------------------------------------------------------------------
function pv(o) {
  return {
    ai: o.ai,
    form: o.form,
    avg: o.avg,
    h2h: o.h2h,
    injuries: o.injuries,
    chat: o.chat,
  };
}

// -----------------------------------------------------------------------------
// 10. 경기 목록
// -----------------------------------------------------------------------------
export function buildMatches(now = new Date()) {
  return [
    // ── LIVE ────────────────────────────────────────────────────────────────
    {
      id: 'fbl-incheon-fcseoul',
      sport: 'football',
      leagueId: 'kleague1',
      leagueName: 'K리그1',
      round: '28라운드',
      venue: '인천축구전용경기장',
      status: 'live',
      kickoff: iso(new Date(now.getTime() - 70 * MS_MIN)),
      homeId: 'incheon',
      awayId: 'fcseoul',
      live: {
        clockType: 'football',
        startClock: 64 * 60 + 15,
        endClock: 93 * 60,
        anchorScore: { home: 2, away: 1 },
        rawEvents: FOOTBALL_LIVE_RAW,
        apiFixture: { fixtureId: 900128, home: { id: 276 }, away: { id: 275 } },
        fans: FOOTBALL_FANS.map((f) => ({ at: f.minute * 60, user: f.user, side: f.side, text: f.text })),
        baseChatCount: 284,
        statsCheckpoints: FOOTBALL_STATS,
        ticker: "64' 무고사 (도움 제르소)",
        lastEventLabel: "64'",
      },
    },
    {
      id: 'kbl-seoulsk-wonjudb',
      sport: 'basketball',
      leagueId: 'kbl',
      leagueName: 'KBL',
      round: '정규리그',
      venue: '잠실학생체육관',
      status: 'live',
      kickoff: iso(new Date(now.getTime() - 50 * MS_MIN)),
      homeId: 'seoul-sk',
      awayId: 'wonju-db',
      live: {
        clockType: 'basketball',
        startClock: 28 * 60,
        endClock: 48 * 60,
        anchorScore: { home: 65, away: 58 },
        events: BASKETBALL_EVENTS,
        fans: BASKETBALL_FANS,
        baseChatCount: 142,
        statsStart: BASKETBALL_STATS_START,
        statsEnd: BASKETBALL_STATS_END,
        anchorQuarters: [{ home: 27, away: 24 }],
        ticker: '3Q 08:00 · 서울 SK 65 : 58 원주 DB',
      },
    },
    {
      id: 'vol-heungkuk-hyundaie',
      sport: 'volleyball',
      leagueId: 'vleague_w',
      leagueName: 'V리그 여자부',
      round: '정규리그',
      venue: '인천 삼산월드체육관',
      status: 'live',
      kickoff: iso(new Date(now.getTime() - 45 * MS_MIN)),
      homeId: 'heungkuk',
      awayId: 'hyundai-e',
      live: buildVolleyballLive(),
    },
    {
      id: 'kbo-lg-doosan',
      sport: 'baseball',
      leagueId: 'kbo',
      leagueName: 'KBO 리그',
      round: '정규시즌',
      venue: '잠실야구장',
      status: 'live',
      kickoff: iso(new Date(now.getTime() - 120 * MS_MIN)),
      homeId: 'lg',
      awayId: 'doosan',
      live: {
        clockType: 'baseball',
        startClock: 780,
        endClock: 925,
        anchorScore: { home: 5, away: 3 },
        anchorInning: '7회말',
        anchorInningRuns: { home: [1, 0, 2, 0, 1, 1, null], away: [0, 2, 0, 1, 0, 0, 0] },
        events: BASEBALL_EVENTS,
        fans: BASEBALL_FANS,
        baseChatCount: 96,
        statsStart: BASEBALL_STATS_START,
        statsEnd: BASEBALL_STATS_END,
        ticker: '7회말 · LG 트윈스 5 : 3 두산 베어스',
      },
    },
    {
      id: 'nba-lal-nyk',
      sport: 'basketball',
      leagueId: 'nba',
      leagueName: 'NBA',
      round: '정규시즌',
      venue: '크립토닷컴 아레나',
      status: 'live',
      kickoff: iso(new Date(now.getTime() - 75 * MS_MIN)),
      homeId: 'nba-lal',
      awayId: 'nba-nyk',
      live: {
        clockType: 'basketball',
        startClock: 1640,
        endClock: 48 * 60,
        anchorScore: { home: 58, away: 53 },
        events: NBA_LIVE_EVENTS,
        fans: NBA_LIVE_FANS,
        baseChatCount: 78,
        statsStart: NBA_STATS_START,
        statsEnd: NBA_STATS_END,
        ticker: '3Q 08:40 · LA 레이커스 58 : 53 뉴욕 닉스',
      },
    },

    // ── UPCOMING (오늘) ─────────────────────────────────────────────────────
    {
      id: 'fbl-ulsan-jeonbuk',
      sport: 'football',
      leagueId: 'kleague1',
      leagueName: 'K리그1',
      round: '29라운드',
      venue: '문수축구경기장',
      status: 'upcoming',
      kickoff: relMin(now, 120),
      homeId: 'ulsan',
      awayId: 'jeonbuk',
      preview: pv({
        ai: [
          '울산 HD는 최근 5경기에서 3승 1무 1패, 최근 3경기 연속 무패 흐름을 이어가고 있습니다.',
          '전북 현대는 최근 5경기 4승 1무, 경기당 평균 2.1득점으로 이번 라운드 원정팀 가운데 득점 흐름이 가장 좋습니다.',
          '최근 맞대결 5경기에서는 울산이 2승 1무 2패로 팽팽했고, 문수 홈경기에서는 2연승 중입니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'L'], away: ['W', 'D', 'W', 'W', 'W'] },
        avg: { home: { gf: 1.9, ga: 0.8 }, away: { gf: 2.1, ga: 0.9 } },
        h2h: [
          ['2026-08-09', 'ulsan', 'jeonbuk', 2, 1],
          ['2026-05-24', 'jeonbuk', 'ulsan', 1, 1],
          ['2025-11-02', 'ulsan', 'jeonbuk', 1, 0],
          ['2025-07-19', 'jeonbuk', 'ulsan', 2, 0],
          ['2025-04-13', 'ulsan', 'jeonbuk', 1, 2],
        ],
        injuries: [
          ['ulsan', '루빅손', '결장', '햄스트링 부상 재활', '구단 공식 채널', '12.24'],
          ['ulsan', '이규성', '출전 불투명', '발목 염좌', '리그 미디어 데이', '12.23'],
          ['jeonbuk', '티아고', '출장정지', '경고 누적', '리그 사무국 공지', '12.22'],
          ['jeonbuk', '홍정호', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.24'],
        ],
        chat: [
          ['문수직관', 'home', '오늘 문수 꽉 찼다', '1시간 전'],
          ['전북팬', 'away', '원정에서도 가져간다', '52분 전'],
          ['K리그러버', null, '1·2위 맞대결이라 긴장된다', '40분 전'],
          ['울산토박이', 'home', '주민규 선발이면 믿는다', '18분 전'],
        ],
      }),
    },
    {
      id: 'fbl-bayern-dortmund',
      sport: 'football',
      leagueId: 'bundesliga',
      leagueName: '분데스리가',
      round: '15라운드',
      venue: '알리안츠 아레나',
      status: 'upcoming',
      kickoff: relMin(now, 270),
      homeId: 'bayern',
      awayId: 'dortmund',
      focusPlayer: { name: '김민재', note: '바이에른 뮌헨 수비수', teamId: 'bayern' },
      preview: pv({
        ai: [
          '바이에른 뮌헨은 최근 5경기 4승 1무, 경기당 평균 2.6득점으로 홈에서 강한 흐름을 보였습니다.',
          '도르트문트는 최근 원정 4경기에서 2승 1무 1패, 경기당 1.7득점을 기록했습니다.',
          '최근 맞대결 5경기에서는 바이에른이 3승 1무 1패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'W'], away: ['W', 'L', 'W', 'D', 'W'] },
        avg: { home: { gf: 2.6, ga: 0.9 }, away: { gf: 1.7, ga: 1.3 } },
        h2h: [
          ['2026-10-18', 'dortmund', 'bayern', 1, 2],
          ['2026-04-05', 'bayern', 'dortmund', 3, 1],
          ['2025-11-30', 'dortmund', 'bayern', 2, 2],
          ['2025-08-23', 'bayern', 'dortmund', 2, 0],
          ['2025-03-15', 'dortmund', 'bayern', 0, 2],
        ],
        injuries: [
          ['bayern', '무시알라', '결장', '발목 수술 회복', '구단 공식 채널', '12.23'],
          ['bayern', '자네', '출전 불투명', '허벅지 긴장', '현지 언론 보도 종합', '12.24'],
          ['dortmund', '아데예미', '출전 불투명', '근육 부상', '구단 공식 채널', '12.24'],
        ],
        chat: [
          ['뮌헨팬', 'home', '김민재 클린시트 가자', '2시간 전'],
          ['도르트문트팬', 'away', '원정에서 이변 노린다', '1시간 전'],
          ['분데스독일러', null, '데어 클라시커 기대된다', '30분 전'],
        ],
      }),
    },
    {
      id: 'kbl-changwonlg-suwonkt',
      sport: 'basketball',
      leagueId: 'kbl',
      leagueName: 'KBL',
      round: '정규리그',
      venue: '창원체육관',
      status: 'upcoming',
      kickoff: relMin(now, 180),
      homeId: 'changwon-lg',
      awayId: 'suwon-kt',
      preview: pv({
        ai: [
          '창원 LG는 최근 5경기 4승 1패, 홈에서 경기당 평균 84.6득점을 올렸습니다.',
          '수원 KT는 최근 5경기 3승 2패, 원정 평균 실점 80.1점으로 수비가 안정적입니다.',
          '최근 맞대결 5경기에서는 창원 LG가 3승 2패로 근소하게 앞섰습니다.',
        ],
        form: { home: ['W', 'W', 'L', 'W', 'W'], away: ['W', 'L', 'W', 'W', 'L'] },
        avg: { home: { gf: 84.6, ga: 79.2 }, away: { gf: 81.3, ga: 80.1 } },
        h2h: [
          ['2026-11-28', 'changwon-lg', 'suwon-kt', 88, 82],
          ['2026-11-02', 'suwon-kt', 'changwon-lg', 79, 77],
          ['2026-10-12', 'changwon-lg', 'suwon-kt', 91, 84],
          ['2026-03-22', 'suwon-kt', 'changwon-lg', 86, 80],
          ['2026-01-18', 'changwon-lg', 'suwon-kt', 82, 79],
        ],
        injuries: [
          ['changwon-lg', '정인덕', '출전 불투명', '허리 통증', '구단 공식 채널', '12.24'],
          ['suwon-kt', '문성곤', '결장', '무릎 관리', '구단 공식 채널', '12.23'],
          ['suwon-kt', '허훈', '출전 불투명', '발목 염좌', 'KBL 미디어', '12.24'],
        ],
        chat: [
          ['창원농구팬', 'home', '마레이 리바운드 기대된다', '1시간 전'],
          ['KT팬', 'away', '허훈 나오면 이긴다', '45분 전'],
          ['KBL직관', null, '상위권 맞대결 재밌겠네요', '20분 전'],
        ],
      }),
    },
    {
      id: 'vol-okman-kepco',
      sport: 'volleyball',
      leagueId: 'vleague_m',
      leagueName: 'V리그 남자부',
      round: '정규리그',
      venue: '안산 상록수체육관',
      status: 'upcoming',
      kickoff: relMin(now, 300),
      homeId: 'okman',
      awayId: 'kepco',
      preview: pv({
        ai: [
          'OK저축은행은 최근 5경기 3승 2패, 홈에서 세트 득실 +3을 기록했습니다.',
          '한국전력은 최근 5경기 2승 3패로 원정에서 세트 평균 1.4세트를 가져갔습니다.',
          '최근 맞대결 5경기에서는 OK저축은행이 3승 2패로 앞섰습니다.',
        ],
        form: { home: ['W', 'L', 'W', 'W', 'L'], away: ['L', 'W', 'L', 'W', 'L'] },
        avg: { home: { gf: 2.0, ga: 1.6 }, away: { gf: 1.6, ga: 1.9 } },
        h2h: [
          ['2026-12-05', 'okman', 'kepco', 3, 1],
          ['2026-11-18', 'kepco', 'okman', 2, 3],
          ['2026-11-01', 'okman', 'kepco', 1, 3],
          ['2026-10-19', 'kepco', 'okman', 1, 3],
          ['2026-03-09', 'okman', 'kepco', 2, 3],
        ],
        injuries: [
          ['okman', '박승수', '출전 불투명', '어깨 피로', '구단 공식 채널', '12.24'],
          ['kepco', '신영석', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.23'],
          ['kepco', '김지한', '결장', '발목 인대 염좌', '리그 미디어', '12.22'],
        ],
        chat: [
          ['OK팬', 'home', '레오 서브 터지면 이긴다', '3시간 전'],
          ['한전팬', 'away', '원정에서 승점 챙기자', '2시간 전'],
          ['배구러버', null, '중위권 경쟁 치열하네요', '40분 전'],
        ],
      }),
    },
    {
      id: 'kbo-kia-samsunglions',
      sport: 'baseball',
      leagueId: 'kbo',
      leagueName: 'KBO 리그',
      round: '정규시즌',
      venue: '광주-기아 챔피언스 필드',
      status: 'upcoming',
      kickoff: relMin(now, 300),
      homeId: 'kia',
      awayId: 'samsung-lions',
      preview: pv({
        ai: [
          'KIA 타이거즈는 최근 5경기 3승 2패, 홈에서 경기당 평균 5.4득점을 기록했습니다.',
          '삼성 라이온즈는 최근 5경기 3승 1무 1패로 원정 타선이 꾸준했습니다.',
          '최근 맞대결 5경기에서는 KIA가 3승 2패로 앞섰습니다.',
        ],
        form: { home: ['W', 'L', 'W', 'L', 'W'], away: ['W', 'W', 'D', 'L', 'W'] },
        avg: { home: { gf: 5.4, ga: 4.2 }, away: { gf: 5.0, ga: 4.6 } },
        h2h: [
          ['2026-09-14', 'kia', 'samsung-lions', 6, 4],
          ['2026-09-13', 'kia', 'samsung-lions', 2, 5],
          ['2026-08-22', 'samsung-lions', 'kia', 3, 4],
          ['2026-08-21', 'samsung-lions', 'kia', 7, 5],
          ['2026-07-30', 'kia', 'samsung-lions', 5, 1],
        ],
        injuries: [
          ['kia', '나성범', '출전 불투명', '햄스트링 관리', '구단 공식 채널', '12.24'],
          ['samsung-lions', '구자욱', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['samsung-lions', '강민호', '결장', '허리 통증', '리그 미디어', '12.23'],
        ],
        chat: [
          ['광주직관', 'home', '김도영 오늘 홈런 가자', '4시간 전'],
          ['사자팬', 'away', '원정 3연승 도전', '3시간 전'],
          ['야구덕후', null, '상위권 맞대결 기대된다', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-seouleland-jeonnam',
      sport: 'football',
      leagueId: 'kleague2',
      leagueName: 'K리그2',
      round: '33라운드',
      venue: '목동운동장',
      status: 'upcoming',
      kickoff: relMin(now, 150),
      homeId: 'seoul-eland',
      awayId: 'jeonnam',
      preview: pv({
        ai: [
          '서울 이랜드는 최근 5경기 3승 2무, 홈에서 흔들림 없는 흐름을 이어가고 있습니다.',
          '전남 드래곤즈는 최근 원정 5경기 1승 1무 3패, 경기당 1.0득점으로 원정 득점력이 아쉬웠습니다.',
          '최근 맞대결 5경기에서는 서울 이랜드가 3승 1무 1패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'D'], away: ['L', 'D', 'W', 'L', 'L'] },
        avg: { home: { gf: 1.8, ga: 0.9 }, away: { gf: 1.0, ga: 1.5 } },
        h2h: [
          ['2026-08-16', 'seoul-eland', 'jeonnam', 2, 1],
          ['2026-05-10', 'jeonnam', 'seoul-eland', 1, 1],
          ['2025-09-07', 'seoul-eland', 'jeonnam', 3, 1],
          ['2025-06-14', 'jeonnam', 'seoul-eland', 2, 1],
          ['2024-10-06', 'seoul-eland', 'jeonnam', 2, 0],
        ],
        injuries: [
          ['seoul-eland', '오스마르', '출전 불투명', '발목 염좌', '구단 공식 채널', '12.24'],
          ['jeonnam', '발디비아', '결장', '햄스트링 부상', '리그 미디어 데이', '12.23'],
          ['jeonnam', '미란지냐', '출장정지', '경고 누적', '리그 사무국 공지', '12.22'],
        ],
        chat: [
          ['목동직관', 'home', '이랜드 이번엔 올라가자', '1시간 전'],
          ['전남팬', 'away', '원정에서 최소 승점 1점', '50분 전'],
          ['K리그2러버', null, '승격 경쟁 끝까지 간다', '30분 전'],
        ],
      }),
    },
    {
      id: 'nba-den-okc',
      sport: 'basketball',
      leagueId: 'nba',
      leagueName: 'NBA',
      round: '정규시즌',
      venue: '볼 아레나',
      status: 'upcoming',
      kickoff: relMin(now, 240),
      homeId: 'nba-den',
      awayId: 'nba-okc',
      preview: pv({
        ai: [
          '덴버 너기츠는 최근 5경기 4승 1패, 경기당 평균 121.4득점으로 홈 공격력이 리그 상위권입니다.',
          '오클라호마시티 썬더는 최근 5경기 5연승, 경기당 평균 118.2득점에 실점 107.6으로 수비 효율이 가장 좋습니다.',
          '최근 맞대결 5경기에서는 오클라호마시티가 3승 2패로 근소하게 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'L', 'W', 'W'], away: ['W', 'W', 'W', 'W', 'W'] },
        avg: { home: { gf: 121.4, ga: 113.2 }, away: { gf: 118.2, ga: 107.6 } },
        h2h: [
          ['2026-11-18', 'nba-okc', 'nba-den', 118, 112],
          ['2026-11-07', 'nba-den', 'nba-okc', 121, 117],
          ['2026-03-12', 'nba-okc', 'nba-den', 124, 109],
          ['2026-02-03', 'nba-den', 'nba-okc', 115, 119],
          ['2025-12-14', 'nba-okc', 'nba-den', 110, 106],
        ],
        injuries: [
          ['nba-den', '애런 고든', '출전 불투명', '종아리 긴장', '구단 공식 채널', '12.24'],
          ['nba-den', '페이턴 왓슨', '결장', '발목 염좌', '현지 언론 보도 종합', '12.23'],
          ['nba-okc', '아이재아 하트', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.24'],
        ],
        chat: [
          ['너기츠팬', 'home', '요키치 트리플더블 가자', '2시간 전'],
          ['OKC팬', 'away', '원정 연승 이어간다', '1시간 전'],
          ['NBA직관', null, '서부 1·2위 맞대결', '35분 전'],
        ],
      }),
    },

    // ── UPCOMING (내일) ─────────────────────────────────────────────────────
    {
      id: 'fbl-pohang-suwonfc',
      sport: 'football',
      leagueId: 'kleague1',
      leagueName: 'K리그1',
      round: '29라운드',
      venue: '포항스틸야드',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 19, 0),
      homeId: 'pohang',
      awayId: 'suwonfc',
      preview: pv({
        ai: [
          '포항 스틸러스는 최근 5경기 2승 2무 1패로 홈에서 2경기 연속 무패입니다.',
          '수원 FC는 최근 5경기 1승 1무 3패, 원정 평균 실점 1.9골로 수비 흔들림이 있었습니다.',
          '최근 맞대결 5경기에서는 포항이 3승 1무 1패로 우위를 보였습니다.',
        ],
        form: { home: ['W', 'D', 'W', 'D', 'L'], away: ['L', 'W', 'L', 'D', 'L'] },
        avg: { home: { gf: 1.5, ga: 1.0 }, away: { gf: 1.1, ga: 1.9 } },
        h2h: [
          ['2026-07-12', 'suwonfc', 'pohang', 1, 1],
          ['2026-04-04', 'pohang', 'suwonfc', 2, 0],
          ['2025-10-26', 'suwonfc', 'pohang', 1, 2],
          ['2025-06-21', 'pohang', 'suwonfc', 1, 0],
          ['2025-03-08', 'suwonfc', 'pohang', 2, 1],
        ],
        injuries: [
          ['pohang', '제카', '출전 불투명', '종아리 근육통', '구단 공식 채널', '12.24'],
          ['pohang', '김종우', '결장', '햄스트링 부상', '리그 미디어 데이', '12.23'],
          ['suwonfc', '안데르손', '출전 불투명', '발목 염좌', '현지 언론 보도 종합', '12.24'],
          ['suwonfc', '박민규', '출장정지', '퇴장 징계', '리그 사무국 공지', '12.21'],
        ],
        chat: [
          ['포항스틸야드', 'home', '스틸야드 채우자', '3시간 전'],
          ['수원팬', 'away', '원정 승리 가자', '2시간 전'],
          ['중립팬', null, '포항 홈 흐름이 좋네요', '50분 전'],
        ],
      }),
    },
    {
      id: 'fbl-tottenham-arsenal',
      sport: 'football',
      leagueId: 'epl',
      leagueName: 'EPL',
      round: '18라운드',
      venue: '토트넘 홋스퍼 스타디움',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 22, 0),
      homeId: 'tottenham',
      awayId: 'arsenal',
      focusPlayer: { name: '손흥민', note: '토트넘 홋스퍼 공격수', teamId: 'tottenham' },
      preview: pv({
        ai: [
          '토트넘 홋스퍼는 최근 5경기 3승 1무 1패, 홈에서 2연승 중입니다.',
          '아스널은 최근 5경기 4승 1무, 평균 실점 0.7골로 수비 안정감이 돋보입니다.',
          '최근 맞대결 5경기에서는 아스널이 3승 1무 1패로 앞섰고, 최근 2경기는 아스널이 모두 이겼습니다.',
        ],
        form: { home: ['W', 'D', 'L', 'W', 'W'], away: ['W', 'W', 'W', 'D', 'W'] },
        avg: { home: { gf: 2.0, ga: 1.2 }, away: { gf: 2.2, ga: 0.7 } },
        h2h: [
          ['2026-09-14', 'arsenal', 'tottenham', 2, 1],
          ['2026-04-26', 'tottenham', 'arsenal', 0, 2],
          ['2025-12-07', 'arsenal', 'tottenham', 1, 1],
          ['2025-09-15', 'tottenham', 'arsenal', 2, 1],
          ['2025-04-20', 'arsenal', 'tottenham', 3, 1],
        ],
        injuries: [
          ['tottenham', '쿨루셉스키', '출전 불투명', '발목 회복 관리', '구단 공식 채널', '12.24'],
          ['tottenham', '우도기', '결장', '무릎 부상', '현지 언론 보도 종합', '12.22'],
          ['arsenal', '외데고르', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['arsenal', '토미야스', '결장', '종아리 부상', '현지 언론 보도 종합', '12.21'],
        ],
        chat: [
          ['토트넘코리안', 'home', '손흥민 선발 기대된다', '5시간 전'],
          ['북런던팬', 'away', '원정에서도 압도한다', '4시간 전'],
          ['EPL직관러', null, '북런던 더비는 언제나 재밌다', '1시간 전'],
        ],
      }),
    },
    // ── 유럽 5대 리그 (v2.5.0 · 라리가 · 세리에A · 리그1) ─────────────────
    {
      id: 'fbl-realmadrid-barcelona',
      sport: 'football',
      leagueId: 'laliga',
      leagueName: '라리가',
      round: '18라운드',
      venue: '산티아고 베르나베우',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 23, 0),
      homeId: 'realmadrid',
      awayId: 'barcelona',
      preview: pv({
        ai: [
          '레알 마드리드는 최근 5경기 4승 1무, 홈에서 6경기 연속 무패로 리그 선두를 달리고 있습니다.',
          '바르셀로나는 최근 5경기 4승 1패, 경기당 평균 2.6득점으로 이번 라운드 원정팀 가운데 득점 흐름이 가장 좋습니다.',
          '최근 맞대결 5경기에서는 레알이 3승 2패로 앞섰고, 베르나베우 홈경기에서는 2연승 중입니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'W'], away: ['W', 'L', 'W', 'W', 'W'] },
        avg: { home: { gf: 2.4, ga: 1.0 }, away: { gf: 2.6, ga: 1.2 } },
        h2h: [
          ['2026-10-25', 'barcelona', 'realmadrid', 1, 2],
          ['2026-04-19', 'realmadrid', 'barcelona', 3, 1],
          ['2026-01-11', 'barcelona', 'realmadrid', 2, 2],
          ['2025-10-26', 'realmadrid', 'barcelona', 2, 1],
          ['2025-04-20', 'barcelona', 'realmadrid', 3, 2],
        ],
        injuries: [
          ['realmadrid', '카마빙가', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['realmadrid', '밀리탕', '결장', '햄스트링 재활', '현지 언론 보도 종합', '12.22'],
          ['barcelona', '데용', '출전 불투명', '발목 염좌', '구단 공식 채널', '12.24'],
          ['barcelona', '가비', '결장', '무릎 관리', '현지 언론 보도 종합', '12.21'],
        ],
        chat: [
          ['마드리드팬', 'home', '엘클라시코는 베르나베우에서', '5시간 전'],
          ['바르사팬', 'away', '원정에서도 우리가 이긴다', '4시간 전'],
          ['라리가직관', null, '이번 시즌 가장 큰 경기', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-atletico-athletic',
      sport: 'football',
      leagueId: 'laliga',
      leagueName: '라리가',
      round: '18라운드',
      venue: '리야드 메트로폴리타노',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 21, 0),
      homeId: 'atletico',
      awayId: 'athletic',
      preview: pv({
        ai: [
          '아틀레티코 마드리드는 최근 5경기 3승 2무, 홈에서 5경기 동안 3실점만 내주며 수비가 단단합니다.',
          '아틀레틱 빌바오는 최근 5경기 3승 1무 1패, 원정에서 2경기 연속 무패 흐름입니다.',
          '최근 맞대결 5경기에서는 아틀레티코가 3승 1무 1패로 앞섰고, 홈 맞대결은 2연승 중입니다.',
        ],
        form: { home: ['W', 'D', 'W', 'W', 'D'], away: ['W', 'D', 'W', 'L', 'W'] },
        avg: { home: { gf: 1.8, ga: 0.8 }, away: { gf: 1.6, ga: 1.1 } },
        h2h: [
          ['2026-10-18', 'athletic', 'atletico', 1, 1],
          ['2026-03-08', 'atletico', 'athletic', 2, 0],
          ['2025-11-23', 'athletic', 'atletico', 0, 1],
          ['2025-08-31', 'atletico', 'athletic', 3, 1],
          ['2025-02-15', 'athletic', 'atletico', 2, 1],
        ],
        injuries: [
          ['atletico', '레만', '출전 불투명', '어깨 타박', '구단 공식 채널', '12.24'],
          ['atletico', '바리오스', '결장', '종아리 부상', '현지 언론 보도 종합', '12.22'],
          ['athletic', '니코 윌리엄스', '출전 불투명', '햄스트링 관리', '구단 공식 채널', '12.24'],
          ['athletic', '비비안', '결장', '무릎 부상', '현지 언론 보도 종합', '12.21'],
        ],
        chat: [
          ['콜초네로팬', 'home', '메트로폴리타노 비워본다', '4시간 전'],
          ['빌바오팬', 'away', '바스크 더비 원정 승리 가자', '3시간 전'],
          ['라리가직관', null, '4위 싸움 분수령', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-inter-acmilan',
      sport: 'football',
      leagueId: 'seriea',
      leagueName: '세리에A',
      round: '18라운드',
      venue: '산 시로',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 22, 0),
      homeId: 'inter',
      awayId: 'acmilan',
      preview: pv({
        ai: [
          '인터밀란은 최근 5경기 4승 1무, 경기당 평균 2.2득점으로 리그 1위를 지키고 있습니다.',
          'AC밀란은 최근 5경기 3승 1무 1패, 원정에서 2경기 연속 무실점 승리를 거뒀습니다.',
          '최근 맞대결 5경기에서는 인터밀란이 3승 2패로 앞섰고, 최근 2경기 밀라노 더비는 모두 인터밀란이 이겼습니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'W'], away: ['W', 'W', 'L', 'W', 'D'] },
        avg: { home: { gf: 2.2, ga: 0.9 }, away: { gf: 1.9, ga: 0.9 } },
        h2h: [
          ['2026-09-21', 'acmilan', 'inter', 1, 2],
          ['2026-04-12', 'inter', 'acmilan', 2, 0],
          ['2025-11-16', 'acmilan', 'inter', 1, 1],
          ['2025-09-28', 'inter', 'acmilan', 1, 0],
          ['2025-04-06', 'acmilan', 'inter', 2, 1],
        ],
        injuries: [
          ['inter', '차한올루', '출전 불투명', '종아리 통증', '구단 공식 채널', '12.24'],
          ['inter', '미키타리안', '결장', '허벅지 부상', '현지 언론 보도 종합', '12.22'],
          ['acmilan', '풀리시치', '출전 불투명', '발목 타박', '구단 공식 채널', '12.24'],
          ['acmilan', '벤나세르', '결장', '무릎 관리', '현지 언론 보도 종합', '12.21'],
        ],
        chat: [
          ['네라주리', 'home', '밀라노 더비는 산 시로에서', '5시간 전'],
          ['로소네리', 'away', '더비는 우리가 이긴다', '4시간 전'],
          ['세리에직관', null, '1·3위 더비라 긴장된다', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-napoli-juventus',
      sport: 'football',
      leagueId: 'seriea',
      leagueName: '세리에A',
      round: '18라운드',
      venue: '스타디오 디에고 아르만도 마라도나',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 20, 0),
      homeId: 'napoli',
      awayId: 'juventus',
      preview: pv({
        ai: [
          '나폴리는 최근 5경기 4승 1무, 홈에서 7경기 연속 무패로 2위를 달리고 있습니다.',
          '유벤투스는 최근 5경기 3승 2무, 경기당 평균 실점 0.6골로 수비가 가장 안정적입니다.',
          '최근 맞대결 5경기에서는 나폴리가 3승 1무 1패로 앞섰고, 마라도나 홈경기에서는 2연승 중입니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'W'], away: ['W', 'D', 'W', 'D', 'W'] },
        avg: { home: { gf: 1.9, ga: 0.8 }, away: { gf: 1.6, ga: 0.6 } },
        h2h: [
          ['2026-10-06', 'juventus', 'napoli', 0, 1],
          ['2026-03-29', 'napoli', 'juventus', 2, 1],
          ['2025-12-14', 'juventus', 'napoli', 1, 1],
          ['2025-09-13', 'napoli', 'juventus', 1, 0],
          ['2025-04-19', 'juventus', 'napoli', 2, 0],
        ],
        injuries: [
          ['napoli', '루카쿠', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['napoli', '앙귀사', '결장', '허벅지 재활', '현지 언론 보도 종합', '12.22'],
          ['juventus', '브레메르', '출전 불투명', '발목 염좌', '구단 공식 채널', '12.24'],
          ['juventus', '밀리크', '결장', '무릎 부상', '현지 언론 보도 종합', '12.21'],
        ],
        chat: [
          ['나폴리팬', 'home', '마라도나에서 무패 가자', '4시간 전'],
          ['유베팬', 'away', '원정 수비로 버틴다', '3시간 전'],
          ['세리에직관', null, '2위와 4위 맞대결', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-psg-marseille',
      sport: 'football',
      leagueId: 'ligue1',
      leagueName: '리그1',
      round: '17라운드',
      venue: '파르크 데 프랭스',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 22, 30),
      homeId: 'psg',
      awayId: 'marseille',
      focusPlayer: { name: '이강인', note: '파리 생제르맹 미드필더', teamId: 'psg' },
      preview: pv({
        ai: [
          '파리 생제르맹은 최근 5경기 4승 1무, 홈에서 8경기 연속 무패로 리그 선두를 달리고 있습니다.',
          '마르세유는 최근 5경기 3승 2패, 경기당 평균 2.0득점으로 2위에서 추격하고 있습니다.',
          '최근 맞대결 5경기에서는 PSG가 4승 1무로 크게 앞섰고, 파르크 데 프랭스 홈경기에서는 3연승 중입니다.',
        ],
        form: { home: ['W', 'W', 'D', 'W', 'W'], away: ['W', 'L', 'W', 'W', 'L'] },
        avg: { home: { gf: 2.5, ga: 0.9 }, away: { gf: 2.0, ga: 1.3 } },
        h2h: [
          ['2026-10-18', 'marseille', 'psg', 1, 2],
          ['2026-03-22', 'psg', 'marseille', 3, 0],
          ['2025-11-09', 'marseille', 'psg', 1, 2],
          ['2025-09-21', 'psg', 'marseille', 2, 0],
          ['2025-03-16', 'marseille', 'psg', 1, 1],
        ],
        injuries: [
          ['psg', '하키미', '출전 불투명', '햄스트링 관리', '구단 공식 채널', '12.24'],
          ['psg', '베랄두', '결장', '발목 부상', '현지 언론 보도 종합', '12.22'],
          ['marseille', '그린우드', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['marseille', '라비오', '결장', '경고 누적', '리그 사무국 공지', '12.22'],
        ],
        chat: [
          ['파리팬', 'home', '이강인 선발 기대된다', '5시간 전'],
          ['마르세유팬', 'away', '르 클라시크 원정 승리 가자', '4시간 전'],
          ['리그1직관', null, '이강인 활약이 관전 포인트', '1시간 전'],
        ],
      }),
    },
    {
      id: 'kbl-ulsanmobis-daegukogas',
      sport: 'basketball',
      leagueId: 'kbl',
      leagueName: 'KBL',
      round: '정규리그',
      venue: '동천체육관',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 19, 0),
      homeId: 'ulsan-mobis',
      awayId: 'daegu-kogas',
      preview: pv({
        ai: [
          '울산 현대모비스는 최근 5경기 3승 2패, 홈에서 경기당 평균 82.4득점을 올렸습니다.',
          '대구 한국가스공사는 최근 5경기 2승 3패로 원정 평균 실점 83.0점을 기록했습니다.',
          '최근 맞대결 5경기에서는 울산 현대모비스가 4승 1패로 크게 앞섰습니다.',
        ],
        form: { home: ['W', 'L', 'W', 'W', 'L'], away: ['L', 'W', 'L', 'L', 'W'] },
        avg: { home: { gf: 82.4, ga: 78.9 }, away: { gf: 79.6, ga: 83.0 } },
        h2h: [
          ['2026-11-25', 'ulsan-mobis', 'daegu-kogas', 89, 81],
          ['2026-11-08', 'daegu-kogas', 'ulsan-mobis', 77, 84],
          ['2026-10-25', 'ulsan-mobis', 'daegu-kogas', 85, 80],
          ['2026-03-10', 'daegu-kogas', 'ulsan-mobis', 88, 91],
          ['2026-01-05', 'ulsan-mobis', 'daegu-kogas', 80, 76],
        ],
        injuries: [
          ['ulsan-mobis', '함지훈', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.24'],
          ['daegu-kogas', '이대성', '결장', '허벅지 부상', '구단 공식 채널', '12.23'],
          ['daegu-kogas', '신승민', '출전 불투명', '손목 타박', 'KBL 미디어', '12.24'],
        ],
        chat: [
          ['모비스팬', 'home', '이우석 오늘 20점 가자', '4시간 전'],
          ['가스공사팬', 'away', '원정에서 분위기 바꾸자', '2시간 전'],
          ['농구직관', null, '모비스 홈 경기력이 좋죠', '1시간 전'],
        ],
      }),
    },
    {
      id: 'wkbl-kbstars-bnk',
      sport: 'basketball',
      leagueId: 'wkbl',
      leagueName: 'WKBL',
      round: '정규리그',
      venue: '청주체육관',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 19, 0),
      homeId: 'kb-stars',
      awayId: 'bnk',
      preview: pv({
        ai: [
          '청주 KB 스타즈는 최근 5경기 4승 1패, 홈에서 경기당 평균 72.8득점을 올렸습니다.',
          '부산 BNK 썸은 최근 5경기 4승 1패로 선두권 경쟁을 이어가고 있습니다.',
          '최근 맞대결 5경기에서는 청주 KB가 3승 2패로 근소하게 앞섰습니다.',
        ],
        form: { home: ['W', 'W', 'L', 'W', 'W'], away: ['W', 'W', 'W', 'L', 'W'] },
        avg: { home: { gf: 72.8, ga: 67.4 }, away: { gf: 71.2, ga: 68.0 } },
        h2h: [
          ['2026-12-03', 'kb-stars', 'bnk', 74, 69],
          ['2026-11-16', 'bnk', 'kb-stars', 71, 66],
          ['2026-11-02', 'kb-stars', 'bnk', 68, 73],
          ['2026-03-14', 'bnk', 'kb-stars', 64, 70],
          ['2026-01-22', 'kb-stars', 'bnk', 77, 72],
        ],
        injuries: [
          ['kb-stars', '강이슬', '출전 불투명', '발목 염좌', '구단 공식 채널', '12.24'],
          ['bnk', '박혜진', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.23'],
          ['bnk', '김소니아', '결장', '허리 통증', 'WKBL 미디어', '12.22'],
        ],
        chat: [
          ['KB팬', 'home', '박지수 더블더블 가자', '5시간 전'],
          ['BNK팬', 'away', '1위 자리 바꾸자', '3시간 전'],
          ['여농직관', null, '오늘 경기 기대된다', '1시간 전'],
        ],
      }),
    },
    {
      id: 'vol-koreanair-hyundaicapital',
      sport: 'volleyball',
      leagueId: 'vleague_m',
      leagueName: 'V리그 남자부',
      round: '정규리그',
      venue: '인천 계양체육관',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 19, 0),
      homeId: 'koreanair',
      awayId: 'hyundai-capital',
      preview: pv({
        ai: [
          '대한항공은 최근 5경기 4승 1패, 홈에서 세트 득실 +9로 리그 선두를 지키고 있습니다.',
          '현대캐피탈은 최근 5경기 3승 2패로 세트 평균 2.2세트를 가져갔습니다.',
          '최근 맞대결 5경기에서는 대한항공이 3승 2패로 앞섰습니다.',
        ],
        form: { home: ['W', 'W', 'L', 'W', 'W'], away: ['W', 'L', 'W', 'L', 'W'] },
        avg: { home: { gf: 2.3, ga: 1.2 }, away: { gf: 2.0, ga: 1.5 } },
        h2h: [
          ['2026-12-06', 'koreanair', 'hyundai-capital', 3, 2],
          ['2026-11-20', 'hyundai-capital', 'koreanair', 3, 1],
          ['2026-11-03', 'koreanair', 'hyundai-capital', 3, 0],
          ['2026-10-21', 'hyundai-capital', 'koreanair', 1, 3],
          ['2026-03-02', 'koreanair', 'hyundai-capital', 2, 3],
        ],
        injuries: [
          ['koreanair', '조재성', '출전 불투명', '허리 통증', '구단 공식 채널', '12.24'],
          ['hyundai-capital', '문성민', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.23'],
          ['hyundai-capital', '황승빈', '결장', '발목 염좌', '리그 미디어', '12.22'],
        ],
        chat: [
          ['대한항공팬', 'home', '한선수 토스 최고', '5시간 전'],
          ['캐피탈팬', 'away', '허수봉 서브로 이긴다', '3시간 전'],
          ['배구직관', null, '1·2위전 벌써 기대된다', '2시간 전'],
        ],
      }),
    },
    {
      id: 'kbo-hanwha-nc',
      sport: 'baseball',
      leagueId: 'kbo',
      leagueName: 'KBO 리그',
      round: '정규시즌',
      venue: '대전한화생명 볼파크',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 18, 30),
      homeId: 'hanwha',
      awayId: 'nc',
      preview: pv({
        ai: [
          '한화 이글스는 최근 5경기 2승 3패, 홈에서 경기당 평균 4.8득점을 기록했습니다.',
          'NC 다이노스는 최근 5경기 2승 3패로 원정 타선이 기복을 보였습니다.',
          '최근 맞대결 5경기에서는 한화가 3승 2패로 앞섰습니다.',
        ],
        form: { home: ['L', 'W', 'L', 'W', 'L'], away: ['W', 'L', 'L', 'W', 'L'] },
        avg: { home: { gf: 4.8, ga: 5.2 }, away: { gf: 4.4, ga: 5.0 } },
        h2h: [
          ['2026-09-18', 'hanwha', 'nc', 5, 3],
          ['2026-09-17', 'hanwha', 'nc', 2, 4],
          ['2026-08-26', 'nc', 'hanwha', 3, 6],
          ['2026-08-25', 'nc', 'hanwha', 7, 4],
          ['2026-07-14', 'hanwha', 'nc', 8, 6],
        ],
        injuries: [
          ['hanwha', '채은성', '출전 불투명', '종아리 긴장', '구단 공식 채널', '12.24'],
          ['nc', '손아섭', '출전 불투명', '무릎 타박', '구단 공식 채널', '12.24'],
          ['nc', '김형준', '결장', '손가락 골절 회복', '리그 미디어', '12.22'],
        ],
        chat: [
          ['이글스팬', 'home', '노시환 홈런 가자', '6시간 전'],
          ['다이노스팬', 'away', '원정에서 한 방 노린다', '4시간 전'],
          ['야구덕후', null, 'NC 타선이 살아나야 해요', '1시간 전'],
        ],
      }),
    },
    {
      id: 'fbl-suwonsamsung-seongnam',
      sport: 'football',
      leagueId: 'kleague2',
      leagueName: 'K리그2',
      round: '34라운드',
      venue: '수원월드컵경기장',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 16, 0),
      homeId: 'suwonsamsung',
      awayId: 'seongnam',
      preview: pv({
        ai: [
          '수원 삼성은 최근 5경기 4승 1무, 경기당 평균 1.9득점으로 홈에서 가장 꾸준한 흐름을 보였습니다.',
          '성남 FC는 최근 5경기 2승 1무 2패, 원정에서 2경기 연속 무득점으로 어려움을 겪었습니다.',
          '최근 맞대결 5경기에서는 수원 삼성이 3승 1무 1패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'W', 'D', 'W'], away: ['W', 'L', 'D', 'L', 'W'] },
        avg: { home: { gf: 1.9, ga: 0.8 }, away: { gf: 1.1, ga: 1.3 } },
        h2h: [
          ['2026-07-12', 'suwonsamsung', 'seongnam', 2, 0],
          ['2026-04-19', 'seongnam', 'suwonsamsung', 1, 1],
          ['2025-10-25', 'suwonsamsung', 'seongnam', 3, 1],
          ['2025-07-06', 'seongnam', 'suwonsamsung', 2, 1],
          ['2025-03-30', 'suwonsamsung', 'seongnam', 1, 0],
        ],
        injuries: [
          ['suwonsamsung', '뮬리치', '출전 불투명', '무릎 관리', '구단 공식 채널', '12.24'],
          ['suwonsamsung', '이규석', '결장', '햄스트링 부상', '리그 미디어 데이', '12.23'],
          ['seongnam', '후지모리', '출장정지', '경고 누적', '리그 사무국 공지', '12.22'],
        ],
        chat: [
          ['수원팬', 'home', '홈에서 3점차로 간다', '2시간 전'],
          ['성남팬', 'away', '수원에서 이변 만들자', '1시간 전'],
          ['K리그2러버', null, '승격 마지막 홈경기 기대된다', '25분 전'],
        ],
      }),
    },
    {
      id: 'nba-bos-mil',
      sport: 'basketball',
      leagueId: 'nba',
      leagueName: 'NBA',
      round: '정규시즌',
      venue: 'TD 가든',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 10, 0),
      homeId: 'nba-bos',
      awayId: 'nba-mil',
      preview: pv({
        ai: [
          '보스턴 셀틱스는 최근 5경기 4승 1패, 경기당 평균 119.8득점으로 홈에서 3점슛 성공 15.6개를 기록 중입니다.',
          '밀워키 벅스는 최근 5경기 3승 2패, 경기당 평균 115.4득점에 실점 114.1로 수비 흔들림이 있습니다.',
          '최근 맞대결 5경기에서는 보스턴이 3승 2패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'W', 'L', 'W'], away: ['W', 'L', 'W', 'W', 'L'] },
        avg: { home: { gf: 119.8, ga: 109.4 }, away: { gf: 115.4, ga: 114.1 } },
        h2h: [
          ['2026-11-22', 'nba-bos', 'nba-mil', 117, 109],
          ['2026-11-05', 'nba-mil', 'nba-bos', 112, 116],
          ['2026-03-19', 'nba-bos', 'nba-mil', 121, 115],
          ['2026-01-28', 'nba-mil', 'nba-bos', 110, 118],
          ['2025-12-02', 'nba-bos', 'nba-mil', 108, 113],
        ],
        injuries: [
          ['nba-bos', '크리스타프스 포르징기스', '출전 불투명', '아킬레스 관리', '구단 공식 채널', '12.24'],
          ['nba-mil', '데미안 릴라드', '결장', '종아리 부상', '현지 언론 보도 종합', '12.23'],
          ['nba-mil', '브룩 로페즈', '출전 불투명', '허리 관리', '구단 공식 채널', '12.24'],
        ],
        chat: [
          ['셀틱스팬', 'home', '테이텀 30점 가자', '3시간 전'],
          ['벅스팬', 'away', '아데토쿤보가 답이다', '2시간 전'],
          ['NBA직관', null, '동부 라이벌전 기대된다', '40분 전'],
        ],
      }),
    },
    {
      id: 'mlb-lad-sf',
      sport: 'baseball',
      leagueId: 'mlb',
      leagueName: 'MLB',
      round: '정규시즌',
      venue: '다저 스타디움',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 8, 30),
      homeId: 'lad',
      awayId: 'sf',
      focusPlayer: { name: '이정후', note: '샌프란시스코 자이언츠 외야수', teamId: 'sf' },
      preview: pv({
        ai: [
          'LA 다저스는 최근 5경기 3승 2패, 경기당 평균 5.2득점으로 홈 타선이 꾸준히 터지고 있습니다.',
          '샌프란시스코 자이언츠는 최근 5경기 2승 3패, 이정후가 최근 5경기 7안타로 타격감을 끌어올렸습니다.',
          '최근 맞대결 5경기에서는 LA 다저스가 3승 2패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'L', 'W', 'W', 'L'], away: ['L', 'W', 'L', 'W', 'L'] },
        avg: { home: { gf: 5.2, ga: 4.1 }, away: { gf: 4.3, ga: 4.6 } },
        h2h: [
          ['2026-09-14', 'lad', 'sf', 6, 3],
          ['2026-09-13', 'lad', 'sf', 2, 4],
          ['2026-08-31', 'sf', 'lad', 3, 5],
          ['2026-06-22', 'sf', 'lad', 1, 2],
          ['2026-04-12', 'lad', 'sf', 4, 6],
        ],
        injuries: [
          ['lad', '타일러 글래스노우', '결장', '어깨 부상 재활', '구단 공식 채널', '12.24'],
          ['lad', '무키 베츠', '출전 불투명', '손목 타박상', '현지 언론 보도 종합', '12.24'],
          ['sf', '로건 웹', '출전 불투명', '등 근육 긴장', '구단 공식 채널', '12.23'],
        ],
        chat: [
          ['다저스팬', 'home', '오타니 오늘도 홈런 간다', '2시간 전'],
          ['자이언츠팬', 'away', '이정후 멀티히트 가자', '1시간 전'],
          ['MLB직관', null, '서부 지구 맞대결', '40분 전'],
        ],
      }),
    },
    {
      id: 'mlb-nyy-sd',
      sport: 'baseball',
      leagueId: 'mlb',
      leagueName: 'MLB',
      round: '정규시즌',
      venue: '양키 스타디움',
      status: 'upcoming',
      kickoff: dayAt(now, 1, 9, 10),
      homeId: 'nyy',
      awayId: 'sd',
      focusPlayer: { name: '김하성', note: '샌디에이고 파드리스 내야수', teamId: 'sd' },
      preview: pv({
        ai: [
          '뉴욕 양키스는 최근 5경기 4승 1패, 경기당 평균 5.6득점으로 홈 장타력이 살아났습니다.',
          '샌디에이고 파드리스는 최근 5경기 2승 3패, 김하성이 최근 5경기 6안타 4타점으로 팀 공격을 이끌고 있습니다.',
          '최근 맞대결 5경기에서는 뉴욕 양키스가 3승 2패로 앞서 있습니다.',
        ],
        form: { home: ['W', 'W', 'L', 'W', 'W'], away: ['L', 'L', 'W', 'W', 'L'] },
        avg: { home: { gf: 5.6, ga: 4.0 }, away: { gf: 4.1, ga: 4.8 } },
        h2h: [
          ['2026-08-24', 'nyy', 'sd', 4, 2],
          ['2026-08-23', 'nyy', 'sd', 3, 5],
          ['2026-07-05', 'sd', 'nyy', 2, 6],
          ['2026-05-17', 'sd', 'nyy', 4, 3],
          ['2026-04-02', 'nyy', 'sd', 5, 1],
        ],
        injuries: [
          ['nyy', '애런 저지', '출전 불투명', '팔꿈치 관리', '구단 공식 채널', '12.24'],
          ['nyy', '게릿 콜', '결장', '팔꿈치 염증', '현지 언론 보도 종합', '12.23'],
          ['sd', '페르난도 타티스 주니어', '출전 불투명', '어깨 관리', '구단 공식 채널', '12.24'],
        ],
        chat: [
          ['양키스팬', 'home', '저지 홈런 기다린다', '2시간 전'],
          ['파드리스팬', 'away', '김하성 적시타 가자', '1시간 전'],
          ['MLB직관', null, '동부·서부 지구 빅매치', '45분 전'],
        ],
      }),
    },

    // ── FINISHED (어제) ─────────────────────────────────────────────────────
    {
      id: 'fbl-daejeon-gwangju',
      sport: 'football',
      leagueId: 'kleague1',
      leagueName: 'K리그1',
      round: '27라운드',
      venue: '대전월드컵경기장',
      status: 'finished',
      kickoff: dayAt(now, -1, 19, 0),
      homeId: 'daejeon',
      awayId: 'gwangju',
      result: {
        score: { home: 1, away: 1 },
        periods: { labels: ['전반', '후반'], home: [1, 0], away: [1, 0] },
        summary: '대전 하나시티즌이 후반 티아고의 동점골로 광주 FC와 1-1로 비겼습니다.',
        stats: [
          { name: '점유율', home: 48, away: 52, unit: '%' },
          { name: '슈팅', home: 11, away: 13 },
          { name: '유효슈팅', home: 4, away: 5 },
          { name: '코너킥', home: 4, away: 6 },
          { name: '파울', home: 12, away: 10 },
          { name: '경고', home: 2, away: 1 },
        ],
        keyPlayers: [
          { teamId: 'daejeon', name: '이창근', line: '유효슈팅 5개 선방', tag: 'MVP' },
          { teamId: 'gwangju', name: '조성권', line: "21' 선제골" },
          { teamId: 'daejeon', name: '티아고', line: "34' 동점골" },
        ],
        highlight: { title: '대전 1-1 광주 하이라이트', duration: '4:12', query: 'K리그1 대전 광주 하이라이트' },
        chat: [
          ['대전팬', 'home', '티아고 동점골!!!', '어제 20:41'],
          ['광주팬', 'away', '아 아쉽다 무승부', '어제 20:48'],
          ['K리그러버', null, '두 팀 다 골 결정력이 아쉬웠네요', '어제 21:02'],
        ],
      },
    },
    {
      id: 'fbl-suwonsamsung-busan',
      sport: 'football',
      leagueId: 'kleague2',
      leagueName: 'K리그2',
      round: '25라운드',
      venue: '수원월드컵경기장',
      status: 'finished',
      kickoff: dayAt(now, -1, 16, 0),
      homeId: 'suwonsamsung',
      awayId: 'busan',
      result: {
        score: { home: 1, away: 3 },
        periods: { labels: ['전반', '후반'], home: [0, 1], away: [1, 2] },
        summary: '부산 아이파크가 루카스의 멀티골을 앞세워 수원 삼성을 3-1로 꺾었습니다.',
        stats: [
          { name: '점유율', home: 55, away: 45, unit: '%' },
          { name: '슈팅', home: 14, away: 9 },
          { name: '유효슈팅', home: 5, away: 6 },
          { name: '코너킥', home: 7, away: 3 },
          { name: '파울', home: 9, away: 13 },
          { name: '경고', home: 1, away: 2 },
        ],
        keyPlayers: [
          { teamId: 'busan', name: '루카스', line: "12', 61' 멀티골", tag: 'MVP' },
          { teamId: 'suwonsamsung', name: '뮬리치', line: "78' 만회골" },
          { teamId: 'busan', name: '김도현', line: "89' 쐐기골" },
        ],
        highlight: { title: '수원 삼성 1-3 부산 하이라이트', duration: '3:28', query: 'K리그2 수원삼성 부산 하이라이트' },
        chat: [
          ['부산팬', 'away', '원정 3골!!!', '어제 17:55'],
          ['수원팬', 'home', '아쉬운 경기였다', '어제 18:04'],
          ['K리그2직관', null, '부산 역습이 날카로웠어요', '어제 18:15'],
        ],
      },
    },
    {
      id: 'fbl-lyon-monaco',
      sport: 'football',
      leagueId: 'ligue1',
      leagueName: '리그1',
      round: '16라운드',
      venue: '그루파마 스타디움',
      status: 'finished',
      kickoff: dayAt(now, -1, 23, 0),
      homeId: 'lyon',
      awayId: 'monaco',
      result: {
        score: { home: 2, away: 1 },
        periods: { labels: ['전반', '후반'], home: [1, 1], away: [0, 1] },
        summary: '리옹이 전반 선제골과 후반 결승골을 앞세워 모나코를 2-1로 꺾었습니다.',
        stats: [
          { name: '점유율', home: 54, away: 46, unit: '%' },
          { name: '슈팅', home: 13, away: 10 },
          { name: '유효슈팅', home: 6, away: 4 },
          { name: '코너킥', home: 5, away: 4 },
          { name: '파울', home: 11, away: 13 },
          { name: '경고', home: 1, away: 2 },
        ],
        keyPlayers: [
          { teamId: 'lyon', name: '라카제트', line: "23', 71' 멀티골", tag: 'MVP' },
          { teamId: 'monaco', name: '벤 예데르', line: "58' 만회골" },
          { teamId: 'lyon', name: '체르키', line: '결승골 도움' },
        ],
        highlight: { title: '리옹 2-1 모나코 하이라이트', duration: '4:05', query: '리그1 리옹 모나코 하이라이트' },
        chat: [
          ['리옹팬', 'home', '라카제트 멀티골 미쳤다', '오늘 01:02'],
          ['모나코팬', 'away', '후반 동점까지 갔는데 아쉽다', '오늘 01:09'],
          ['리그1직관', null, '리옹 홈 흐름이 좋네요', '오늘 01:20'],
        ],
      },
    },
    {
      id: 'kbl-anyangkgc-goyangsono',
      sport: 'basketball',
      leagueId: 'kbl',
      leagueName: 'KBL',
      round: '정규리그',
      venue: '안양체육관',
      status: 'finished',
      kickoff: dayAt(now, -1, 19, 0),
      homeId: 'anyang-kgc',
      awayId: 'goyang-sono',
      result: {
        score: { home: 84, away: 79 },
        periods: { labels: ['1Q', '2Q', '3Q', '4Q'], home: [22, 18, 24, 20], away: [20, 21, 19, 19] },
        summary: '안양 정관장이 변준형의 24점 활약으로 고양 소노를 84-79로 이겼습니다.',
        stats: [
          { name: '2점슛 성공', home: 22, away: 20 },
          { name: '3점슛 성공', home: 9, away: 8 },
          { name: '자유투 성공', home: 13, away: 15 },
          { name: '리바운드', home: 38, away: 31 },
          { name: '어시스트', home: 19, away: 17 },
          { name: '실책', home: 11, away: 13 },
        ],
        keyPlayers: [
          { teamId: 'anyang-kgc', name: '변준형', line: '24점 6어시스트', tag: 'MVP' },
          { teamId: 'anyang-kgc', name: '박지훈', line: '17점' },
          { teamId: 'goyang-sono', name: '이정현', line: '21점 5어시스트' },
        ],
        highlight: { title: '안양 정관장 84-79 고양 소노 하이라이트', duration: '5:04', query: 'KBL 안양 정관장 고양 소노 하이라이트' },
        chat: [
          ['정관장팬', 'home', '변준형 오늘 미쳤다', '어제 21:10'],
          ['소노팬', 'away', '4쿼터가 아쉽네요', '어제 21:18'],
          ['KBL직관', null, '접전 재밌게 봤습니다', '어제 21:30'],
        ],
      },
    },
    {
      id: 'wkbl-samsunglife-wooriwon',
      sport: 'basketball',
      leagueId: 'wkbl',
      leagueName: 'WKBL',
      round: '정규리그',
      venue: '용인체육관',
      status: 'finished',
      kickoff: dayAt(now, -1, 19, 0),
      homeId: 'samsung-life',
      awayId: 'woori-won',
      result: {
        score: { home: 68, away: 74 },
        periods: { labels: ['1Q', '2Q', '3Q', '4Q'], home: [16, 18, 17, 17], away: [19, 17, 20, 18] },
        summary: '아산 우리은행이 김단비의 22점 8리바운드 원맨쇼로 삼성생명을 74-68로 제압했습니다.',
        stats: [
          { name: '2점슛 성공', home: 21, away: 23 },
          { name: '3점슛 성공', home: 3, away: 6 },
          { name: '자유투 성공', home: 17, away: 10 },
          { name: '리바운드', home: 30, away: 36 },
          { name: '어시스트', home: 14, away: 17 },
          { name: '실책', home: 12, away: 9 },
        ],
        keyPlayers: [
          { teamId: 'woori-won', name: '김단비', line: '22점 8리바운드', tag: 'MVP' },
          { teamId: 'samsung-life', name: '배혜윤', line: '18점 7리바운드' },
          { teamId: 'woori-won', name: '박지현', line: '16점 5어시스트' },
        ],
        highlight: { title: '삼성생명 68-74 우리은행 하이라이트', duration: '4:40', query: 'WKBL 삼성생명 우리은행 하이라이트' },
        chat: [
          ['우리은행팬', 'away', '김단비 22점!!!', '어제 21:02'],
          ['생명팬', 'home', '리바운드 싸움에서 밀렸다', '어제 21:09'],
          ['여농직관', null, '김단비가 끝냈다', '어제 21:20'],
        ],
      },
    },
    {
      id: 'vol-samsungfire-kbins',
      sport: 'volleyball',
      leagueId: 'vleague_m',
      leagueName: 'V리그 남자부',
      round: '정규리그',
      venue: '대전충무체육관',
      status: 'finished',
      kickoff: dayAt(now, -1, 19, 0),
      homeId: 'samsung-fire',
      awayId: 'kb-ins',
      result: {
        score: { home: 3, away: 2 },
        periods: { labels: ['1S', '2S', '3S', '4S', '5S'], home: [25, 20, 25, 21, 15], away: [21, 25, 22, 25, 12] },
        summary: '삼성화재가 풀세트 접전 끝에 KB손해보험을 3-2로 꺾었습니다.',
        stats: [
          { name: '공격 성공', home: 58, away: 55 },
          { name: '블로킹', home: 11, away: 9 },
          { name: '서브 에이스', home: 5, away: 4 },
          { name: '상대 범실', home: 18, away: 21 },
          { name: '디그', home: 42, away: 39 },
        ],
        keyPlayers: [
          { teamId: 'samsung-fire', name: '요스바니', line: '32득점', tag: 'MVP' },
          { teamId: 'kb-ins', name: '비예나', line: '28득점' },
          { teamId: 'samsung-fire', name: '김정호', line: '블로킹 5개' },
        ],
        highlight: { title: '삼성화재 3-2 KB손해보험 풀세트 하이라이트', duration: '6:47', query: 'V리그 남자부 삼성화재 KB손해보험 하이라이트' },
        chat: [
          ['화재팬', 'home', '5세트 15-12!!!', '어제 21:44'],
          ['KB팬', 'away', '아쉬운 풀세트 패배', '어제 21:50'],
          ['배구직관', null, '요스바니 오늘 32득점 대단', '어제 22:01'],
        ],
      },
    },
    {
      id: 'vol-gscaltex-red-sparks',
      sport: 'volleyball',
      leagueId: 'vleague_w',
      leagueName: 'V리그 여자부',
      round: '정규리그',
      venue: '장충체육관',
      status: 'finished',
      kickoff: dayAt(now, -1, 19, 0),
      homeId: 'gs-caltex',
      awayId: 'red-sparks',
      result: {
        score: { home: 1, away: 3 },
        periods: { labels: ['1S', '2S', '3S', '4S', '5S'], home: [25, 19, 20, 22, null], away: [21, 25, 25, 25, null] },
        summary: '정관장이 메가의 26득점을 앞세워 GS칼텍스를 3-1로 이겼습니다.',
        stats: [
          { name: '공격 성공', home: 47, away: 55 },
          { name: '블로킹', home: 6, away: 10 },
          { name: '서브 에이스', home: 3, away: 6 },
          { name: '상대 범실', home: 16, away: 17 },
          { name: '디그', home: 40, away: 44 },
        ],
        keyPlayers: [
          { teamId: 'red-sparks', name: '메가', line: '26득점', tag: 'MVP' },
          { teamId: 'gs-caltex', name: '실바', line: '21득점' },
          { teamId: 'red-sparks', name: '박은진', line: '블로킹 4개' },
        ],
        highlight: { title: 'GS칼텍스 1-3 정관장 하이라이트', duration: '5:21', query: 'V리그 여자부 GS칼텍스 정관장 하이라이트' },
        chat: [
          ['GS팬', 'home', '2세트를 잡았어야 했다', '어제 21:30'],
          ['정관장팬', 'away', '메가 26점 미쳤다', '어제 21:36'],
          ['배구직관', null, '블로킹 싸움에서 갈렸네요', '어제 21:50'],
        ],
      },
    },
    {
      id: 'kbo-ssg-lotte',
      sport: 'baseball',
      leagueId: 'kbo',
      leagueName: 'KBO 리그',
      round: '정규시즌',
      venue: '인천SSG랜더스필드',
      status: 'finished',
      kickoff: dayAt(now, -1, 18, 30),
      homeId: 'ssg',
      awayId: 'lotte',
      result: {
        score: { home: 4, away: 7 },
        periods: { labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], home: [0, 1, 0, 2, 0, 0, 0, 0, 1], away: [1, 0, 2, 0, 0, 2, 0, 1, 1] },
        summary: '롯데 자이언츠가 레이예스의 3안타 3타점 활약으로 SSG 랜더스를 7-4로 이겼습니다.',
        stats: [
          { name: '안타', home: 9, away: 12 },
          { name: '홈런', home: 1, away: 2 },
          { name: '볼넷', home: 4, away: 3 },
          { name: '삼진', home: 8, away: 6 },
          { name: '실책', home: 0, away: 1 },
          { name: '잔루', home: 7, away: 6 },
        ],
        keyPlayers: [
          { teamId: 'lotte', name: '레이예스', line: '3안타 3타점', tag: 'MVP' },
          { teamId: 'lotte', name: '전준우', line: '2점 홈런' },
          { teamId: 'ssg', name: '최정', line: '솔로 홈런' },
        ],
        highlight: { title: 'SSG 4-7 롯데 하이라이트', duration: '7:10', query: 'KBO SSG 롯데 하이라이트' },
        chat: [
          ['롯데팬', 'away', '레이예스 오늘 미쳤다', '어제 21:20'],
          ['SSG팬', 'home', '불펜에서 무너졌다', '어제 21:28'],
          ['야구덕후', null, '롯데 타선이 터지면 무섭네요', '어제 21:40'],
        ],
      },
    },
    {
      id: 'kbo-kt-kiwoom',
      sport: 'baseball',
      leagueId: 'kbo',
      leagueName: 'KBO 리그',
      round: '정규시즌',
      venue: '수원KT위즈파크',
      status: 'finished',
      kickoff: dayAt(now, -1, 18, 30),
      homeId: 'kt',
      awayId: 'kiwoom',
      result: {
        score: { home: 3, away: 1 },
        periods: { labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], home: [1, 0, 0, 2, 0, 0, 0, 0, null], away: [0, 0, 1, 0, 0, 0, 0, 0, 0] },
        summary: 'KT 위즈가 로하스의 결승 투런 홈런으로 키움 히어로즈를 3-1로 이겼습니다.',
        stats: [
          { name: '안타', home: 8, away: 6 },
          { name: '홈런', home: 1, away: 0 },
          { name: '볼넷', home: 3, away: 2 },
          { name: '삼진', home: 7, away: 9 },
          { name: '실책', home: 0, away: 0 },
          { name: '잔루', home: 5, away: 6 },
        ],
        keyPlayers: [
          { teamId: 'kt', name: '로하스', line: '결승 투런 홈런', tag: 'MVP' },
          { teamId: 'kiwoom', name: '김건희', line: '1타점 적시타' },
          { teamId: 'kt', name: '박병호', line: '2안타' },
        ],
        highlight: { title: 'KT 3-1 키움 하이라이트', duration: '5:55', query: 'KBO KT 키움 하이라이트' },
        chat: [
          ['KT팬', 'home', '로하스 투런!!!', '어제 21:05'],
          ['키움팬', 'away', '타선이 아쉬웠다', '어제 21:12'],
          ['야구덕후', null, 'KT 마운드가 단단했어요', '어제 21:20'],
        ],
      },
    },
    {
      id: 'nba-bos-mia',
      sport: 'basketball',
      leagueId: 'nba',
      leagueName: 'NBA',
      round: '정규시즌',
      venue: 'TD 가든',
      status: 'finished',
      kickoff: dayAt(now, -1, 9, 0),
      homeId: 'nba-bos',
      awayId: 'nba-mia',
      result: {
        score: { home: 112, away: 106 },
        periods: { labels: ['1Q', '2Q', '3Q', '4Q'], home: [28, 26, 30, 28], away: [25, 27, 26, 28] },
        summary: '보스턴 셀틱스가 제이슨 테이텀의 34점 8리바운드 활약으로 마이애미 히트를 112-106으로 꺾었습니다.',
        stats: [
          { name: '2점슛 성공', home: 30, away: 29 },
          { name: '3점슛 성공', home: 15, away: 12 },
          { name: '자유투 성공', home: 7, away: 12 },
          { name: '리바운드', home: 46, away: 40 },
          { name: '어시스트', home: 26, away: 23 },
          { name: '실책', home: 9, away: 11 },
        ],
        keyPlayers: [
          { teamId: 'nba-bos', name: '제이슨 테이텀', line: '34점 8리바운드', tag: 'MVP' },
          { teamId: 'nba-bos', name: '제일런 브라운', line: '24점', tag: '' },
          { teamId: 'nba-mia', name: '타일러 히로', line: '27점', tag: '' },
        ],
        highlight: { title: '보스턴 112-106 마이애미 하이라이트', duration: '6:12', query: 'NBA 보스턴 마이애미 하이라이트' },
        chat: [
          ['셀틱스팬', 'home', '테이텀 34점 미쳤다', '어제 11:30'],
          ['히트팬', 'away', '4쿼터 결정력 아쉽다', '어제 11:36'],
          ['NBA직관', null, '동부 상위권 맞대결 재밌었다', '어제 11:48'],
        ],
      },
    },
    {
      id: 'mlb-lad-sd',
      sport: 'baseball',
      leagueId: 'mlb',
      leagueName: 'MLB',
      round: '정규시즌',
      venue: '다저 스타디움',
      status: 'finished',
      kickoff: dayAt(now, -1, 9, 0),
      homeId: 'lad',
      awayId: 'sd',
      result: {
        score: { home: 6, away: 4 },
        periods: { labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], home: [1, 0, 0, 2, 0, 0, 1, 2, null], away: [0, 1, 0, 0, 2, 0, 0, 1, 0] },
        summary: 'LA 다저스가 오타니 쇼헤이의 2홈런 3타점 활약으로 샌디에이고 파드리스를 6-4로 이겼습니다.',
        stats: [
          { name: '안타', home: 11, away: 8 },
          { name: '홈런', home: 3, away: 1 },
          { name: '볼넷', home: 4, away: 3 },
          { name: '삼진', home: 7, away: 9 },
          { name: '실책', home: 0, away: 1 },
          { name: '잔루', home: 6, away: 7 },
        ],
        keyPlayers: [
          { teamId: 'lad', name: '오타니 쇼헤이', line: '2홈런 3타점', tag: 'MVP' },
          { teamId: 'sd', name: '김하성', line: '2안타 1타점', tag: '' },
          { teamId: 'lad', name: '무키 베츠', line: '2안타 2득점', tag: '' },
        ],
        highlight: { title: '다저스 6-4 파드리스 하이라이트', duration: '7:24', query: 'MLB 다저스 파드리스 하이라이트' },
        chat: [
          ['다저스팬', 'home', '오타니 2홈런 미쳤다', '어제 12:20'],
          ['파드리스팬', 'away', '김하성 분전했는데 아쉽다', '어제 12:28'],
          ['MLB직관', null, '서부 지구 타격전 좋았다', '어제 12:40'],
        ],
      },
    },
    {
      id: 'mlb-sf-nyy',
      sport: 'baseball',
      leagueId: 'mlb',
      leagueName: 'MLB',
      round: '정규시즌',
      venue: '오라클 파크',
      status: 'finished',
      kickoff: dayAt(now, -1, 10, 0),
      homeId: 'sf',
      awayId: 'nyy',
      result: {
        score: { home: 4, away: 2 },
        periods: { labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], home: [0, 2, 0, 0, 1, 0, 1, 0, null], away: [0, 0, 1, 0, 0, 1, 0, 0, 0] },
        summary: '샌프란시스코 자이언츠가 이정후의 2안타 1타점 활약과 로건 웹의 6이닝 2실점 역투로 뉴욕 양키스를 4-2로 꺾었습니다.',
        stats: [
          { name: '안타', home: 8, away: 7 },
          { name: '홈런', home: 1, away: 1 },
          { name: '볼넷', home: 3, away: 2 },
          { name: '삼진', home: 8, away: 10 },
          { name: '실책', home: 1, away: 0 },
          { name: '잔루', home: 5, away: 6 },
        ],
        keyPlayers: [
          { teamId: 'sf', name: '이정후', line: '2안타 1타점', tag: 'MVP' },
          { teamId: 'nyy', name: '애런 저지', line: '1홈런', tag: '' },
          { teamId: 'sf', name: '맷 챕먼', line: '2안타', tag: '' },
        ],
        highlight: { title: '자이언츠 4-2 양키스 하이라이트', duration: '6:45', query: 'MLB 자이언츠 양키스 하이라이트' },
        chat: [
          ['자이언츠팬', 'home', '이정후 2안타!!!', '어제 13:10'],
          ['양키스팬', 'away', '저지 혼자서는 어렵다', '어제 13:18'],
          ['MLB직관', null, '웹 6이닝 역투가 승부처', '어제 13:30'],
        ],
      },
    },
  ];
}

// -----------------------------------------------------------------------------
// 11. 뉴스 · 하이라이트 · 공지 · 약관
// -----------------------------------------------------------------------------
export function buildNews(now = new Date()) {
  return [
    {
      id: 'news-1',
      kind: 'news',
      sport: 'football',
      source: 'K리그 공식 미디어',
      minutesAgo: 18,
      title: '인천, 홈 3연승 도전… FC서울과 28라운드 격돌',
      summary: [
        '인천 유나이티드가 오늘 인천축구전용경기장에서 FC서울과 28라운드를 치릅니다.',
        '인천은 최근 5경기 3승 1무 1패로 홈 흐름이 좋고, 무고사—제르소 조합이 최근 4경기에서 5골을 합작했습니다.',
        'FC서울은 원정 3경기에서 1무 2패로 부진해 원정 득점이 경기당 0.9골에 그쳤습니다.',
      ],
      url: 'https://www.kleague.com',
    },
    {
      id: 'news-2',
      kind: 'news',
      sport: 'football',
      source: '리그 공식 공지',
      minutesAgo: 62,
      title: '울산 HD vs 전북 현대, 오늘 1·2위 맞대결',
      summary: [
        '승점 2점 차로 맞선 울산 HD와 전북 현대가 문수축구경기장에서 29라운드를 치릅니다.',
        '울산은 최근 3경기 무패, 전북은 최근 5경기 4승 1무로 상승세입니다.',
        '울산 루빅손은 햄스트링 부상으로 결장하고, 전북 티아고는 경고 누적으로 출전하지 못합니다.',
      ],
      url: 'https://www.kleague.com',
    },
    {
      id: 'news-3',
      kind: 'news',
      sport: 'basketball',
      source: 'KBL 보도자료',
      minutesAgo: 22,
      title: '서울 SK, 3쿼터 현재 원주 DB에 65-58 리드',
      summary: [
        '서울 SK 나이츠가 잠실학생체육관에서 원주 DB 프로미를 상대로 3쿼터 8분을 남기고 65-58로 앞서 있습니다.',
        '김선형이 3점슛 3개 포함 18점, 워니가 16점 9리바운드로 공격을 이끌었습니다.',
        '원주 DB는 오누아쿠의 골밑 득점과 이관희의 3점슛으로 추격 중입니다.',
      ],
      url: 'https://www.kbl.or.kr',
    },
    {
      id: 'news-4',
      kind: 'news',
      sport: 'volleyball',
      source: 'KOVO 경기 소식',
      minutesAgo: 14,
      title: '흥국생명-현대건설, 3세트 접전… 세트 스코어 1-1',
      summary: [
        '인천 삼산월드체육관에서 열린 흥국생명과 현대건설의 경기가 세트 스코어 1-1로 팽팽합니다.',
        '3세트는 김연경과 모마의 공격 대결로 이어지며 18-16 중반 흐름을 만들고 있습니다.',
        '승리한 팀은 V리그 여자부 선두 자리를 지키게 됩니다.',
      ],
      url: 'https://www.kovo.co.kr',
    },
    {
      id: 'news-5',
      kind: 'news',
      sport: 'baseball',
      source: 'KBO 리그 소식',
      minutesAgo: 17,
      title: 'LG, 잠실 더비에서 두산에 7회말 5-3 리드',
      summary: [
        'LG 트윈스가 잠실야구장에서 두산 베어스를 상대로 7회말을 맞아 5-3으로 앞서 있습니다.',
        'LG는 7회말 공격에서 홍창기의 2타점 적시타로 추가점을 올렸습니다.',
        '두산은 7회초 무득점으로 물러나 반격 기회를 잡지 못했습니다.',
      ],
      url: 'https://www.kbo.co.kr',
    },
    {
      id: 'news-6',
      kind: 'news',
      sport: 'football',
      source: '해외축구 언론 종합',
      minutesAgo: 185,
      title: '손흥민, 아스널전 선발 출격 예정… 북런던 더비 준비',
      summary: [
        '토트넘 홋스퍼가 내일 토트넘 홋스퍼 스타디움에서 아스널과 EPL 18라운드 더비를 치릅니다.',
        '손흥민은 최근 3경기에서 2골 1도움을 기록하며 선발 출전이 유력합니다.',
        '아스널은 최근 5경기 4승 1무, 평균 실점 0.7골로 수비가 안정적입니다.',
      ],
      url: 'https://www.premierleague.com',
    },
    {
      id: 'news-7',
      kind: 'news',
      sport: 'basketball',
      source: 'WKBL 공식 소식',
      minutesAgo: 300,
      title: '청주 KB 스타즈, 선두 수성 도전… 내일 부산 BNK 원정',
      summary: [
        '청주 KB 스타즈가 내일 청주체육관에서 부산 BNK 썸과 WKBL 정규리그 선두 다툼을 벌입니다.',
        'KB는 박지수, 강이슬을 중심으로 최근 5경기 4승 1패를 기록했습니다.',
        'BNK 역시 최근 5경기 4승 1패로 승점 차 1점을 추격 중입니다.',
      ],
      url: 'https://www.wkbl.or.kr',
    },
    {
      id: 'news-8',
      kind: 'news',
      sport: 'baseball',
      source: 'KBO 리그 소식',
      minutesAgo: 360,
      title: '한화 이글스, 내일 NC전에 젊은 타선 앞세운다',
      summary: [
        '한화 이글스가 내일 대전한화생명 볼파크에서 NC 다이노스와 정규시즌 경기를 치릅니다.',
        '한화는 최근 5경기 2승 3패로 주춤했지만 홈에서 경기당 4.8득점을 기록했습니다.',
        'NC는 김형준이 손가락 부상으로 결장합니다.',
      ],
      url: 'https://www.kbo.co.kr',
    },
  ];
}

export function buildHighlights() {
  const items = [];
  const list = [
    ['hl-1', 'football', 'K리그1', '대전 1-1 광주 하이라이트', '4:12', 'K리그 공식 채널', 'K리그1 대전 광주 하이라이트', 'daejeon', 'gwangju', '2026-12-24'],
    ['hl-2', 'football', 'K리그2', '수원 삼성 1-3 부산 하이라이트', '3:28', 'K리그 공식 채널', 'K리그2 수원삼성 부산 하이라이트', 'suwonsamsung', 'busan', '2026-12-24'],
    ['hl-3', 'basketball', 'KBL', '안양 정관장 84-79 고양 소노 하이라이트', '5:04', 'KBL 공식 채널', 'KBL 안양 정관장 고양 소노 하이라이트', 'anyang-kgc', 'goyang-sono', '2026-12-24'],
    ['hl-4', 'basketball', 'WKBL', '삼성생명 68-74 우리은행 하이라이트', '4:40', 'WKBL 공식 채널', 'WKBL 삼성생명 우리은행 하이라이트', 'samsung-life', 'woori-won', '2026-12-24'],
    ['hl-5', 'volleyball', 'V리그 남자부', '삼성화재 3-2 KB손해보험 풀세트 하이라이트', '6:47', 'KOVO 공식 채널', 'V리그 남자부 삼성화재 KB손해보험 하이라이트', 'samsung-fire', 'kb-ins', '2026-12-24'],
    ['hl-6', 'volleyball', 'V리그 여자부', 'GS칼텍스 1-3 정관장 하이라이트', '5:21', 'KOVO 공식 채널', 'V리그 여자부 GS칼텍스 정관장 하이라이트', 'gs-caltex', 'red-sparks', '2026-12-24'],
    ['hl-7', 'baseball', 'KBO 리그', 'SSG 4-7 롯데 하이라이트', '7:10', 'KBO 공식 채널', 'KBO SSG 롯데 하이라이트', 'ssg', 'lotte', '2026-12-24'],
    ['hl-8', 'baseball', 'KBO 리그', 'KT 3-1 키움 하이라이트', '5:55', 'KBO 공식 채널', 'KBO KT 키움 하이라이트', 'kt', 'kiwoom', '2026-12-24'],
  ];
  for (const l of list) {
    items.push({
      id: l[0],
      kind: 'highlight',
      sport: l[1],
      leagueName: l[2],
      title: l[3],
      duration: l[4],
      channel: l[5],
      query: l[6],
      homeId: l[7],
      awayId: l[8],
      date: l[9],
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(l[6])}`,
    });
  }
  return items;
}

export const NOTICES = [
  {
    id: 'notice-1',
    tag: '공지',
    date: '2026.12.25',
    title: 'TEAMLOOK SPORTS 데모 버전 오픈 안내',
    body: [
      '국내 4대 종목(축구·농구·배구·야구)의 일정, 실시간 문자중계, 전력 프리뷰, 응원톡을 한 앱에서 볼 수 있는 TEAMLOOK SPORTS 데모 버전이 열렸습니다.',
      '현재는 목업 데이터로 동작하며, 모든 메뉴와 기능을 먼저 체험할 수 있도록 구성했습니다.',
      '12월 30일 업데이트 전까지 화면 구성과 기능은 계속 다듬어집니다.',
    ],
  },
  {
    id: 'notice-2',
    tag: '업데이트',
    date: '2026.12.24',
    title: '12월 30일 업데이트 예정 안내',
    body: [
      '12월 30일부터 경기 일정·실시간 스코어는 국내외 4종목 경기 정보로 연결되고, 순위표는 국내 7개 리그 순위표로 연결됩니다.',
      '응원톡과 닉네임, 차단 목록은 Supabase 실시간 채팅·회원 체계로 이전됩니다.',
      '데이터 연결 이후에도 앱 화면과 메뉴 구조는 그대로 유지됩니다.',
    ],
  },
  {
    id: 'notice-3',
    tag: '안내',
    date: '2026.12.23',
    title: '응원톡 운영 원칙 및 신고·차단 안내',
    body: [
      '응원톡은 모든 팬이 함께 보는 공간입니다. 욕설·비방은 자동으로 가려지고, 외부 링크나 광고성 주소가 포함된 메시지는 전송이 막힙니다.',
      '불쾌한 메시지를 보낸 사용자는 신고하거나 차단할 수 있고, 차단한 사용자는 언제든 차단 해제할 수 있습니다.',
      '신고 내역은 운영팀 확인 후 조치됩니다.',
    ],
  },
  {
    id: 'notice-4',
    tag: '안내',
    date: '2026.12.22',
    title: '앱 설치(PWA) 방법 안내',
    body: [
      'TEAMLOOK SPORTS는 홈 화면에 설치해 앱처럼 열 수 있습니다.',
      'Android Chrome에서는 오른쪽 위 메뉴의 "홈 화면에 추가"를, iPhone Safari에서는 공유 버튼의 "홈 화면에 추가"를 누르면 됩니다.',
      'MY 화면의 앱 설치 카드에서도 설치 안내를 볼 수 있습니다.',
    ],
  },
];

export const POLICY_TERMS = [
  { heading: '제1조 목적', body: '본 약관은 TEAMLOOK SPORTS(이하 "서비스")가 제공하는 경기 일정, 실시간 문자중계, 경기 프리뷰, 뉴스·하이라이트 안내, 응원톡 기능의 이용 조건과 절차를 정합니다.' },
  { heading: '제2조 서비스 내용', body: '서비스는 국내 4대 종목의 경기 정보와 팬 커뮤니티 기능을 제공합니다. 서비스는 정보 제공 목적이며, 경기 결과나 순위에 대해 어떠한 보장도 하지 않습니다.' },
  { heading: '제3조 이용자의 의무', body: '이용자는 응원톡에서 욕설·비방·광고·외부 링크 게시 등 다른 이용자에게 불쾌감을 주는 행위를 해서는 안 됩니다. 서비스는 이런 메시지를 자동으로 가리거나 전송을 막을 수 있습니다.' },
  { heading: '제4조 게시물 관리', body: '이용자는 다른 이용자의 메시지를 신고하거나 차단할 수 있습니다. 운영팀은 신고된 내용을 확인하고 게시물 삭제 등 필요한 조치를 할 수 있습니다.' },
  { heading: '제5조 계정 및 데이터', body: '이용자는 언제든 MY 화면에서 닉네임 변경, 알림 설정 변경, 계정 삭제 요청을 할 수 있습니다. 계정 삭제 시 기기에 저장된 프로필, 관심팀, 응원톡 기록, 차단 목록이 삭제됩니다.' },
  { heading: '제6조 면책', body: '서비스는 데모 기간 동안 목업 데이터를 표시하며 실제 경기 정보와 다를 수 있습니다. 정식 데이터 연결 시점과 범위는 공지사항으로 안내합니다.' },
];

export const POLICY_PRIVACY = [
  { heading: '수집하는 정보', body: '닉네임, 관심 종목·팀, 경기 알림 설정, 응원톡에 작성한 메시지, 신고·차단 목록을 수집합니다.' },
  { heading: '보관 위치', body: '현재 데모 버전에서는 위 정보가 이용자 기기의 브라우저 저장소(localStorage)에만 저장되며 외부 서버로 전송되지 않습니다. 12월 30일 업데이트 이후에는 회원 식별 정보와 응원톡이 서비스 서버(Supabase)에 저장됩니다.' },
  { heading: '이용 목적', body: '관심팀 맞춤 화면, 경기 알림, 응원톡 작성자 표시, 신고·차단 기능, 부정 이용 방지를 위해 사용합니다.' },
  { heading: '제3자 제공', body: '이용자의 개인정보를 마케팅 목적으로 제3자에게 제공하지 않습니다. 경기 데이터·하이라이트 연결을 위해 외부 서비스로 이동하는 링크는 이용자가 직접 선택할 때만 열립니다.' },
  { heading: '이용자의 권리', body: '이용자는 MY 화면에서 프로필과 설정을 언제든 수정할 수 있고, 계정 삭제 요청으로 저장된 모든 데이터를 삭제할 수 있습니다. 계정 삭제 요청 시 기기 저장 데이터가 즉시 삭제됩니다.' },
  { heading: '문의', body: '개인정보 관련 문의는 공지사항의 운영 안내를 통해 접수할 수 있습니다.' },
];
