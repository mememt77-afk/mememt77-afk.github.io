window.APP = {
  id: 'nail-studio',
  kind: 'nail',
  ver: 'nail-studio v2.9 · 월간 달력(지난·앞으로)·샘플 25종·실시간 카메라 추적',
  proxy: 'https://damoajob.replit.app/api/beauty-tryon',
  api: 'https://damoajob.replit.app/api/salon',
  shopId: 'nail-bamsoon',
  shopDefault: '밤순이 샵',

  eyebrow: 'NAIL STUDIO · 상담용 AI 시연',
  title: 'AI 네일',
  desc: '손님 앞에서 바로 보여주는 상담용 시연입니다.\n디자인을 누르면 손님 손 사진을 찍어 미리 보여드릴 수 있어요.',

  heroDemoStyle: 'boomer',
  compareRatio: 1,          // 1 = 1:1, 1.25 = 4:5
  gridClass: '',

  secTitle: '오늘의 네일 디자인',
  secSub: '마음에 드는 디자인을 눌러 주세요',

  refTitle: '참고 디자인 사진 올리기',
  refSub: '저장해 둔 원하는 디자인 사진으로 합성',
  refTips: [
    '손님이 원하는 디자인을 캡처했거나 저장해 둔 사진.',
    '손톱이 모두 보이는 사진일수록 색과 아트가 정확합니다.',
    '사진을 고르면 바로 손님 손 사진 촬영 화면으로 이어집니다.'
  ],

  prepEyebrow: 'STEP 1 · 손님 손 사진 준비',
  prepTitle: '손님 손 사진 준비',
  prepDesc: '시연할 손님 손 사진을 찍거나 갤러리에서 골라 주세요.',
  shotCamera: '카메라로 촬영',
  shotCameraSub: '지금 바로 찍습니다',
  shotGallery: '갤러리에서 선택',
  shotGallerySub: '찍어 둔 사진을 고릅니다',
  genCta: 'AI로 미리보기',
  tips: [
    '손등이 위로 오게 찍어 주세요.',
    '손톱이 다 보이게, 손가락을 살짝 벌려 주세요.',
    '밝은 곳에서 찍으면 색이 정확해요.',
    '배경은 단순할수록 결과가 깔끔합니다.'
  ],

  base: 'img/before.jpg',
  baseLabel: '샘플 손',
  baseW: 1000, baseH: 1000,

  categories: ['전체', '시럽/원컬러', '프렌치/그라', '자석/글리터', '아트/시즌', '캐릭터', '웨딩'],
  styles: [
    /* ── 시럽·원컬러 ── */
    { id: 'syrup',      name: '누드 시럽',       cat: '시럽/원컬러', img: 'img/syrup.jpg' },
    { id: 'milky',      name: '밀키 화이트',      cat: '시럽/원컬러', img: 'img/milky.jpg' },
    { id: 'burgundy',   name: '딥 버건디',       cat: '시럽/원컬러', img: 'img/burgundy.jpg' },
    { id: 'mauve',      name: '모브 핑크',       cat: '시럽/원컬러', img: 'img/mauve.jpg' },
    { id: 'espresso',   name: '에스프레소 브라운',  cat: '시럽/원컬러', img: 'img/espresso.jpg' },
    { id: 'navy',       name: '딥 네이비',       cat: '시럽/원컬러', img: 'img/navy.jpg' },
    /* ── 프렌치·그라데이션 ── */
    { id: 'clfrench',   name: '클래식 화이트 프렌치', cat: '프렌치/그라', img: 'img/clfrench.jpg' },
    { id: 'microfrench',name: '마이크로 블랙 프렌치', cat: '프렌치/그라', img: 'img/microfrench.jpg' },
    { id: 'blush',      name: '치크 블러셔 그라',   cat: '프렌치/그라', img: 'img/blush.jpg' },
    { id: 'boomer',     name: '베이비 부머',      cat: '프렌치/그라', img: 'img/boomer.jpg' },
    { id: 'glass',      name: '유리알 옴브레',     cat: '프렌치/그라', img: 'img/glass.jpg' },
    /* ── 자석·글리터 ── */
    { id: 'catseye',    name: '실버 캣아이 자석',   cat: '자석/글리터', img: 'img/catseye.jpg' },
    { id: 'rosegold',   name: '로즈골드 마그넷',    cat: '자석/글리터', img: 'img/rosegold.jpg' },
    { id: 'champagne',  name: '샴페인 글리터',     cat: '자석/글리터', img: 'img/champagne.jpg' },
    { id: 'aurora',     name: '오로라 머메이드',    cat: '자석/글리터', img: 'img/aurora.jpg' },
    { id: 'holo',       name: '홀로그램 스타더스트', cat: '자석/글리터', img: 'img/holo.jpg' },
    { id: 'pinkglit',   name: '핑크 글리터',      cat: '자석/글리터', img: 'img/pinkglit.jpg' },
    /* ── 아트·시즌 ── */
    { id: 'pearlribbon',name: '진주 리본 발레코어',  cat: '아트/시즌', img: 'img/pearlribbon.jpg' },
    { id: 'tweed',      name: '트위드 체크',      cat: '아트/시즌', img: 'img/tweed.jpg' },
    { id: 'leopard',    name: '레오파드 포인트',    cat: '아트/시즌', img: 'img/leopard.jpg' },
    { id: 'chrome',     name: '크롬 메탈릭 라인',   cat: '아트/시즌', img: 'img/chrome.jpg' },
    { id: 'holiday',    name: '홀리데이 골드 스노우', cat: '아트/시즌', img: 'img/holiday.jpg' },
    { id: 'crystal',    name: '블랙 스톤 아트',    cat: '아트/시즌', img: 'img/crystal.jpg' },
    /* ── 캐릭터·웨딩 ── */
    { id: 'character',  name: '큐티 캐릭터',      cat: '캐릭터',   img: 'img/character.jpg' },
    { id: 'wedding',    name: '웨딩 펄',         cat: '웨딩',    img: 'img/wedding.jpg' }
  ],

  prompt:
    'You are retouching a salon try-on preview. Image 1 is the customer\'s hand photo and must stay the base. Image 2 is only a reference for the nail design.\n' +
    'Keep everything in image 1 identical: the hand, finger positions and shapes, knuckles, skin tone and texture, veins, wrist, sleeve, background, framing, lighting and shadows.\n' +
    'Only repaint the nail plates to match the design in image 2: same colors, finish (glossy or matte), art elements and nail shape, applied naturally to each visible nail following its curve, cuticle line and free edge, with realistic highlights and the same light direction as image 1.\n' +
    'Match image 1\'s exact camera framing, hand scale, angle and crop (the hand must appear the same size and in the same position). Do not zoom in, rotate or re-crop the photo.\n' +
    'Do not add text, logos, watermarks, jewelry or extra objects. Output one photorealistic image with the same framing as image 1.',
  promptName: 'nail try-on'
};
