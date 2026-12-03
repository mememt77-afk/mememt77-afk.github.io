(function () {
  'use strict';

  /* ---------------------------------------------------------
     무료 계산기 공통 추천 카드
     - /coupang/picks.json 을 읽어 계산 결과 아래에 2~3개 노출
     - 실패 시 내장 목록(최신 상품)으로 대체
     --------------------------------------------------------- */

  var DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다. 상품 정보·가격은 판매처 기준이며, 구매는 쿠팡에서 이루어집니다.';

  var FALLBACK = [
  {
    "channel": "ytshop",
    "itemNo": "004",
    "category": "차량·미니가전",
    "title": "캬오유 무선 차량용 미니 청소기 COU-0403 (COU-블랙)",
    "price": "17,900원 (정가 32,600원)",
    "listPrice": 32600,
    "salePrice": 17900,
    "discount": 45,
    "badge": "No.004 · 꿀템 1분 리뷰 EP.04",
    "couponNote": "로켓배송 · 무료배송/무료반품",
    "url": "https://link.coupang.com/a/jbdMkea5PU",
    "imageUrl": "https://mememt77-afk.github.io/coupang/ep04-9269071841.jpg",
    "date": "2026-12-03"
  },
  {
    "channel": "ytshop",
    "itemNo": "003",
    "category": "생활·겨울용품",
    "title": "티엘팩토리 충전식 손난로 RY-HW5000 (플랫블랙)",
    "price": "14,000원 (정가 24,800원)",
    "listPrice": 24800,
    "salePrice": 14000,
    "discount": 43,
    "badge": "No.003 · 꿀템 1분 리뷰 EP.03",
    "couponNote": "로켓배송 · 무료배송/무료반품 · 내일 새벽 도착",
    "url": "https://link.coupang.com/a/ja5CHAX0F2",
    "imageUrl": "https://mememt77-afk.github.io/coupang/ep03-6130716221.jpg",
    "date": "2026-12-03"
  },
  {
    "channel": "drive",
    "itemNo": "001",
    "category": "차량·워셔액",
    "title": "불스원 Rain OK 에탄올 3in1 발수코팅 워셔액 1.8L (어는점 -25도)",
    "price": "4,590원 (쿠폰 적용가 · 정가 4,740원)",
    "listPrice": 4740,
    "salePrice": 4590,
    "discount": 3,
    "badge": "무료배송 · 상품평 52,131개",
    "couponNote": "쿠폰 150원 적용가",
    "url": "https://link.coupang.com/a/i71GQOaWgm",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/retail/images/715492802850655-38ca9a7e-1e18-4134-b273-ee6812d126a8.jpg",
    "date": "2026-12-01"
  },
  {
    "channel": "memem",
    "itemNo": "009",
    "category": "파우치·패션잡화",
    "title": "Arzo 코듀로이 화장품 미니 파우치 원터치 다용도 여행용 3종 SET",
    "price": "9,900원",
    "listPrice": 21000,
    "salePrice": 9900,
    "discount": 52,
    "badge": "No.009 · 목요일 파우치·패션잡화",
    "couponNote": "3P(커피·연두·크림) · 무료배송/무료반품 · 오늘 도착",
    "url": "https://link.coupang.com/a/jauaMLbbZA",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/vendor_inventory/e481/c1f753ac07a40fc8747e9abaf7b7c265429b04e8f1ed254a2704159abb6a.png",
    "date": "2026-12-03"
  },
  {
    "channel": "memem",
    "itemNo": "008",
    "category": "룸테리어·무드등",
    "title": "Anystar 실리콘 오리 무드등 타이머 수면등 (화이트)",
    "price": "12,670원",
    "listPrice": 29800,
    "salePrice": 12670,
    "discount": 57,
    "badge": "무료배송 · 상품평 508개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i8OrHzav92",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/vendor_inventory/5727/fcd721d462bd822a49b9c33833b0b717b24a7343797e4efa710ec5e992c8.jpg",
    "date": "2026-12-02"
  },
  {
    "channel": "memem",
    "itemNo": "007",
    "category": "주방·홈카페",
    "title": "착한살림 뭉툭 머그컵 300ml + 플레이트 세트 (오레오화이트)",
    "price": "12,510원",
    "listPrice": 53900,
    "salePrice": 12510,
    "discount": 76,
    "badge": "No.007 · 화요일 홈카페",
    "couponNote": "정가 53,900원 · 무료배송/무료반품 · 내일 도착",
    "url": "https://link.coupang.com/a/i7avB991Q4",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/492x492ex/image/retail/images/8331518772624339-a4f347bc-286c-40fd-a62a-d3251d2d4a93.jpg",
    "date": "2026-12-01"
  },
  {
    "channel": "memem",
    "itemNo": "006",
    "category": "문구·데스크",
    "title": "스티코니 스크랩북 다이어리 꾸미기 세트 (고양이피크닉 27종)",
    "price": "12,800원",
    "listPrice": 15000,
    "salePrice": 12800,
    "discount": 14,
    "badge": "No.006 · 월요일 데스크템",
    "couponNote": "정가 15,000원 · 무료배송",
    "url": "https://link.coupang.com/a/i5umBqa63M",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/retail/images/2026/08/26/17/7/021a5ccb-3e55-4191-af92-e3d1758ac12c.jpg",
    "date": "2026-11-30"
  },
  {
    "channel": "memem",
    "itemNo": "005",
    "category": "건강·찜질",
    "title": "이야온 곰곰이 온수찜질기 (허리·복부 충전식 온열 찜질팩 · 스카이, HB-SB23)",
    "price": "16,860원 (43% 할인 · 정가 29,900원)",
    "listPrice": 29900,
    "salePrice": 16860,
    "discount": 43,
    "badge": "오늘 도착 · 무료배송 · 상품평 1,275개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i3K5vjXIlM",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/baac/7e49d3f534e371845d5464110c0287dbfb44a1fe823959dc704274314c82.jpg",
    "date": "2026-11-29"
  },
  {
    "channel": "memem",
    "itemNo": "004",
    "category": "겨울·실내화",
    "title": "곰돌이샵 뽀글뽀글 부클 방한 슬리퍼 (여성용 크림 FREE)",
    "price": "7,890원 (53% 할인 · 정가 16,900원)",
    "listPrice": 16900,
    "salePrice": 7890,
    "discount": 53,
    "badge": "로켓배송 · 상품평 1,648개",
    "couponNote": "1,000원 쿠폰 적용가 · 쿠폰 전 8,890원",
    "url": "https://link.coupang.com/a/i2YV2AI7Ns",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/image_audit/advertiser/1763774997984/fcffd823-9550-408d-9cb9-86bebe58c9f9.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "memem",
    "itemNo": "003",
    "category": "룸테리어·거울",
    "title": "이너네스트 아치형 LED 화장대 거울 (각도조절 · 탁상용 · 화이트)",
    "price": "34,800원 (50% 할인 · 정가 70,000원)",
    "listPrice": 70000,
    "salePrice": 34800,
    "discount": 50,
    "badge": "로켓배송 · 상품평 353개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i2Y13iLhL2",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/0184/b9d46ac9b42411143e673fbf20d9f1254904f75e8f8518c549ca98acfa50.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "memem",
    "itemNo": "002",
    "category": "홈카페·머그",
    "title": "키에 베이직 무지 파스텔 머그컵 4종 세트 (350ml · 크림/애쉬브라운/민트그레이/핑크)",
    "price": "11,900원 (33% 할인 · 정가 17,900원)",
    "listPrice": 17900,
    "salePrice": 11900,
    "discount": 33,
    "badge": "로켓배송 · 상품평 1,288개",
    "couponNote": "와우회원 11,540원 (35%)",
    "url": "https://link.coupang.com/a/i2YVLC5nOe",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/ab8b/e7fb552dafe28c494f3b8227a28510322bfad2e243f22979996c8d3d6d19.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "memem",
    "itemNo": "001",
    "category": "조명·무드등",
    "title": "탐사 우드 린넨 스탠드 무드등",
    "price": "12,820원 (30% 할인 · 정가 18,500원)",
    "listPrice": 18500,
    "salePrice": 12820,
    "discount": 30,
    "badge": "로켓배송 · 상품평 2,976개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i2YVAgwT2i",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/1025_amir_coupang_oct_80k/ea41/80af072177f812780bf43270c85a8f26ba1f68cab7dad793f4ab969b63a9.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "owl",
    "itemNo": "012",
    "category": "반려동물",
    "title": "디아쿠아 애견 당근 뽑기 노즈워크 강아지 장난감",
    "price": "14,000원",
    "listPrice": 24900,
    "salePrice": 14000,
    "discount": 43,
    "badge": "No.012 · 목요일 장난감·노즈워크",
    "couponNote": "정가 24,900원 · 무료배송/무료반품 · 내일 새벽 도착",
    "url": "https://link.coupang.com/a/jauaPwjn5g",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/vendor_inventory/8034/1208b4e63df8f7d2c607d378c674cf1298a299d55cfcdf82c239ab5c30c6.jpg",
    "date": "2026-12-03"
  },
  {
    "channel": "owl",
    "itemNo": "011",
    "category": "반려동물",
    "title": "푸푸펫츠 반려동물 스마트 자동 급수기 (그레이 · 3L)",
    "price": "49,900원",
    "listPrice": 77000,
    "salePrice": 49900,
    "discount": 35,
    "badge": "무료배송 · 상품평 1,548개",
    "couponNote": "쿠폰 1,000원 적용가",
    "url": "https://link.coupang.com/a/i8OrJkZQ3E",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/retail/images/76529654955991-924f8562-6dc3-4f35-a9df-a6f5ce55bf56.jpg",
    "date": "2026-12-02"
  },
  {
    "channel": "owl",
    "itemNo": "010",
    "category": "반려동물",
    "title": "PAWZ Road 반려동물 푹신 숨숨집 하우스 겨울집 지퍼형 (강아지·고양이)",
    "price": "44,460원",
    "listPrice": 68800,
    "salePrice": 44460,
    "discount": 35,
    "badge": "No.010 · 화요일 꿀잠하우스",
    "couponNote": "정가 68,800원 · 무료배송/무료반품 · 내일 새벽 도착",
    "url": "https://link.coupang.com/a/i7avDR9jI4",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/492x492ex/image/vendor_inventory/2f7c/6051ccf28cd054d2f4fa365a0a00ed81eb03dc72a0d413ebd015310b3c30.jpg",
    "date": "2026-12-01"
  },
  {
    "channel": "owl",
    "itemNo": "009",
    "category": "반려동물",
    "title": "퍼피허그 강아지·고양이 이동 산책 가방 대용량 슬링백 + 구성품",
    "price": "22,900원",
    "listPrice": 30900,
    "salePrice": 22900,
    "discount": 25,
    "badge": "No.009 · 월요일 산책템",
    "couponNote": "정가 30,900원 · 무료배송",
    "url": "https://link.coupang.com/a/i5umFiujlY",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/vendor_inventory/4fa4/7858283d6ddd766c06c0390126d64b2ccd9081a9485a319fd9e9c4d688ea.jpg",
    "date": "2026-11-30"
  },
  {
    "channel": "owl",
    "itemNo": "008",
    "category": "반려동물",
    "title": "뽀시래기 강아지 동결건조 간식 큐브 트릿 (북어 · 85g)",
    "price": "13,410원 (10% 쿠폰 · 정가 14,910원)",
    "listPrice": 14910,
    "salePrice": 13410,
    "discount": 10,
    "badge": "내일 새벽 도착 · 상품평 2,970개 · 88% 잘 먹어요",
    "couponNote": "와우쿠폰 1,500원 적용가 · 쿠폰 전 14,910원",
    "url": "https://link.coupang.com/a/i3K5wHv4zQ",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/rs_quotation_api/ubkfwrrr/74a661e63d214e39b8e60c9d5bb0da64.png",
    "date": "2026-11-29"
  },
  {
    "channel": "owl",
    "itemNo": "007",
    "category": "반려동물",
    "title": "펫루미 푹신푹신 반려동물 꿀잠 방석 (대형 75×60cm · 루미그린)",
    "price": "25,900원 (56% 할인 · 정가 59,900원)",
    "listPrice": 59900,
    "salePrice": 25900,
    "discount": 56,
    "badge": "로켓배송 · 상품평 1,840개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i2SotaNMsK",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/81bf/b2e536667d5af3a8da28be4255797de9297e7d177f059ee3358bf2122c95.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "owl",
    "itemNo": "006",
    "category": "주방·홈카페",
    "title": "로이젠 휴대용 USB 컵워머 (베베핑크 · 55도 보온)",
    "price": "27,600원 (49% 할인 · 정가 55,000원)",
    "listPrice": 55000,
    "salePrice": 27600,
    "discount": 49,
    "badge": "로켓배송 · 상품평 29개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i2Sos5eTV6",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/1000x1000ex/image/vendor_inventory/2236/31232ad6abca5675fb5c99c1f37b7d88f768d6e5e7f131db87ad27698753.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "owl",
    "itemNo": "005",
    "category": "차량·아웃도어",
    "title": "탐사 차량용 성에방지 커버 (블랙박스 녹화가능 · 보관 가방 포함)",
    "price": "7,590원 (30% 할인 · 정가 10,900원)",
    "listPrice": 10900,
    "salePrice": 7590,
    "discount": 30,
    "badge": "무료배송 · 상품평 1,865개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i16AxHxVIq",
    "imageUrl": "https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/retail/images/234279926950081-63ecc707-1a05-40da-b8fb-bf21ce1458b8.jpg",
    "date": "2026-11-28"
  },
  {
    "channel": "owl",
    "itemNo": "004",
    "category": "방한용품",
    "title": "모던프로 3M 터치 방한 스키장갑 (블랙, M·L·XL)",
    "price": "12,160원 (46% 할인 · 정가 22,800원)",
    "listPrice": 22800,
    "salePrice": 12160,
    "discount": 46,
    "badge": "로켓배송 · 리뷰 2,944개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i0ANWnBWVM",
    "imageUrl": "https://pomf2.lain.la/f/phxdv9rh.jpg",
    "date": "2026-11-27"
  },
  {
    "channel": "owl",
    "itemNo": "003",
    "category": "침구·보온",
    "title": "한일의료기 탄소열선 고급 전기요 HL-D205(25) 북극곰 L (135×180cm)",
    "price": "29,350원 (64% 할인 · 정가 82,300원)",
    "listPrice": 82300,
    "salePrice": 29350,
    "discount": 64,
    "badge": "로켓배송 · 리뷰 78,453개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/i0wNyptkKi",
    "imageUrl": "https://pomf2.lain.la/f/icwxii1j.png",
    "date": "2026-11-27"
  },
  {
    "channel": "owl",
    "itemNo": "002",
    "category": "계절가전",
    "title": "홈플래닛 PTC 타워 리모컨 온풍기 (DQ2133R, 화이트)",
    "price": "39,990원 (63% 할인 · 정가 111,000원)",
    "listPrice": 111000,
    "salePrice": 39990,
    "discount": 63,
    "badge": "로켓배송 · 리뷰 6,988개",
    "couponNote": "",
    "url": "https://link.coupang.com/a/iZmreAbK6m",
    "imageUrl": "https://pomf2.lain.la/f/7r0ewf6d.png",
    "date": "2026-11-26"
  },
  {
    "channel": "owl",
    "itemNo": "001",
    "category": "홈리빙",
    "title": "오아 듀얼미스트 미니 휴대용 무선 가습기 (oa-hm048)",
    "price": "27,900원 (쿠폰 적용 시 25,950원)",
    "listPrice": null,
    "salePrice": 27900,
    "discount": null,
    "badge": "로켓배송 · 리뷰 13,050개",
    "couponNote": "쿠폰 적용 시 25,950원",
    "url": "https://link.coupang.com/a/iZfZlJmv92",
    "imageUrl": "/images/coupang-oa-hm048.png",
    "date": "2026-11-26"
  },
  {
    "channel": "ytshop",
    "itemNo": "002",
    "category": "주방·미니가전",
    "title": "인플리바타 무선 휴대용 블렌더 다기능 미니 믹서기 (모델 889)",
    "price": "15,990원 (정가 21,290원)",
    "listPrice": 21290,
    "salePrice": 15990,
    "discount": 24,
    "badge": "No.002 · 꿀템 1분 리뷰 EP.02",
    "couponNote": "핑크색 -420원 옵션 · 로켓배송 · 무료배송/무료반품",
    "url": "https://link.coupang.com/a/jaPUvPstY4",
    "imageUrl": "https://mememt77-afk.github.io/coupang/ep02-8867048012.jpg",
    "date": "2026-12-03"
  },
  {
    "channel": "ytshop",
    "itemNo": "001",
    "category": "주방·생활가전",
    "title": "홈플래닛 폴더블 핸디 스팀다리미 (YPZ-146, 화이트)",
    "price": "20,990원",
    "listPrice": null,
    "salePrice": 20990,
    "discount": null,
    "badge": "No.001 · 꿀템 1분 리뷰 EP.01",
    "couponNote": "로켓배송 · 무료배송/무료반품 · 오늘 도착",
    "url": "https://link.coupang.com/a/japOtqJc9Q",
    "imageUrl": "https://mememt77-afk.github.io/coupang/ep01-steam.jpg",
    "date": "2026-12-03"
  }
];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function num(n) {
    return Number(n || 0).toLocaleString('ko-KR');
  }
  function keyOf(p) { return String(p.channel || '') + String(p.itemNo || ''); }

  var CAT_EMOJI = [
    ['조명', '💡'], ['홈카페', '☕'], ['머그', '☕'], ['침구', '🛏'], ['보온', '🛏'],
    ['찜질', '♨'], ['건강', '♨'], ['실내화', '🧦'], ['겨울', '🧦'], ['거울', '🪞'],
    ['룸테리어', '🪞'], ['반려동물', '🐾'], ['방한', '🧤'], ['차량', '🚗'], ['아웃도어', '🚗'],
    ['가전', '🌬'], ['난방', '🌬'], ['홈리빙', '🏠'], ['주방', '🍽']
  ];
  function emojiOf(p) {
    var t = (p.category || '') + ' ' + (p.title || '');
    for (var i = 0; i < CAT_EMOJI.length; i++) {
      if (t.indexOf(CAT_EMOJI[i][0]) !== -1) return CAT_EMOJI[i][1];
    }
    return '🛍';
  }

  function cardHtml(p) {
    var price = p.salePrice ? num(p.salePrice) + '원' : (p.price || '');
    var list = p.listPrice ? '<s>' + num(p.listPrice) + '원</s>' : '';
    var off = p.discount ? '<span class="aff-off">-' + p.discount + '%</span>' : '';
    var meta = [p.badge, p.couponNote].filter(Boolean).join(' · ');
    var img = p.imageUrl
      ? '<img src="' + esc(p.imageUrl) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'noimg\');this.remove();">'
      : '';
    return '<a class="aff-item" href="' + esc(p.url) + '" target="_blank" rel="noopener sponsored"'
      + ' data-aff-item="' + esc(p.title) + '" data-aff-no="' + esc(p.itemNo || '') + '">'
      +   '<span class="aff-thumb">' + off + '<span class="ph" aria-hidden="true">' + emojiOf(p) + '</span>' + img + '</span>'
      +   '<span class="aff-body">'
      +     (p.category ? '<span class="aff-cat">' + esc(p.category) + '</span>' : '')
      +     '<strong class="aff-name">' + esc(p.title) + '</strong>'
      +     '<span class="aff-price"><b>' + esc(price) + '</b>' + list + '</span>'
      +     (meta ? '<span class="aff-meta">' + esc(meta) + '</span>' : '')
      +     '<span class="aff-go">쿠팡에서 보기'
      +       '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      +     '</span>'
      +   '</span>'
      + '</a>';
  }

  function byKeys(picks, keys) {
    var map = {};
    picks.forEach(function (p) { map[keyOf(p)] = p; });
    var out = [];
    keys.forEach(function (k) {
      if (map[k]) { out.push(map[k]); delete map[k]; }
    });
    return out;
  }

  function byKeywords(picks, words) {
    var out = [];
    picks.forEach(function (p) {
      var text = ((p.category || '') + ' ' + (p.title || '')).toLowerCase();
      for (var i = 0; i < words.length; i++) {
        if (text.indexOf(words[i].toLowerCase()) !== -1) { out.push(p); return; }
      }
    });
    return out;
  }

  function selectPicks(picks, box) {
    var limit = parseInt(box.getAttribute('data-aff-limit'), 10) || 3;
    var keysAttr = box.getAttribute('data-aff-items');
    var catAttr = box.getAttribute('data-aff-cats');
    var list = [];

    if (keysAttr) {
      list = byKeys(picks, keysAttr.split(',').map(function (s) { return s.trim(); }).filter(Boolean));
    }
    if (list.length < limit && catAttr) {
      var found = byKeywords(picks, catAttr.split(',').map(function (s) { return s.trim(); }).filter(Boolean));
      found.forEach(function (p) {
        if (list.length < limit && list.indexOf(p) === -1) list.push(p);
      });
    }
    if (!list.length) {
      list = picks.slice().sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      }).slice(0, limit);
    }
    return list.slice(0, limit);
  }

  function loadPicks() {
    var urls = ['/coupang/picks.json', '../coupang/picks.json', 'coupang/picks.json'];
    return urls.reduce(function (chain, url) {
      return chain.then(function (found) {
        if (found) return found;
        return fetch(url, { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            return (j && Array.isArray(j.picks) && j.picks.length) ? j.picks : null;
          })
          .catch(function () { return null; });
      });
    }, Promise.resolve(null)).then(function (found) { return found || FALLBACK; });
  }

  function renderBoxes(picks) {
    var boxes = document.querySelectorAll('.aff-picks');
    Array.prototype.forEach.call(boxes, function (box) {
      var list = selectPicks(picks, box);
      if (!list.length) return;
      box.innerHTML = list.map(cardHtml).join('');
      box.setAttribute('data-aff-count', String(list.length));
      var disc = box.parentNode.querySelector('.aff-disc');
      if (disc && !disc.textContent.trim()) disc.textContent = DISCLOSURE;
    });
  }

  function init() {
    if (!document.querySelector('.aff-picks')) return;
    loadPicks().then(renderBoxes).catch(function () { renderBoxes(FALLBACK); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* ---------------- GA4: 제휴 링크 클릭 ---------------- */
  function pageTool() {
    var seg = location.pathname.split('/').filter(Boolean);
    return seg.length ? seg[0] : 'hub';
  }
  function providerOf(href) {
    if (!href) return null;
    if (href.indexOf('link.coupang.com') !== -1) return 'coupang';
    if (href.indexOf('partners.ajl.to') !== -1) return 'partner_lead';
    if (href.indexOf('ajdlife.co.kr') !== -1) return 'partner_official';
    return null;
  }
  document.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el.tagName !== 'A') el = el.parentNode;
    if (!el || !el.getAttribute) return;
    var href = el.getAttribute('href') || '';
    var provider = providerOf(href);
    if (!provider) return;
    if (typeof gtag !== 'function') return;
    gtag('event', 'tool_affiliate_click', {
      tool: pageTool(),
      provider: provider,
      placement: el.className && String(el.className).indexOf('aff-item') !== -1 ? 'result_recommend' : 'cta',
      item_name: el.getAttribute('data-aff-item') || '',
      item_no: el.getAttribute('data-aff-no') || ''
    });
  });
})();
