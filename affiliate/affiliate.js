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
    if (href.indexOf('deg.kr') !== -1) return 'adpick';
    if (href.indexOf('bitl.bz') !== -1) return 'adpick';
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
    var cls = String(el.className || '');
    gtag('event', 'tool_affiliate_click', {
      tool: pageTool(),
      provider: provider,
      placement: cls.indexOf('adp-card') !== -1 ? 'adp_recommend'
        : (cls.indexOf('aff-item') !== -1 ? 'result_recommend' : 'cta'),
      item_name: el.getAttribute('data-aff-item') || '',
      item_no: el.getAttribute('data-aff-no') || ''
    });
  });
})();
