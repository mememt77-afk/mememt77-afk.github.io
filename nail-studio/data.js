window.APP = {
  id: 'nail-studio',
  kind: 'nail',
  ver: 'nail-studio v2.5 · 원장님 직접 스타일·프로 카메라 HUD·실시간 손 추적',
  proxy: 'https://damoajob.replit.app/api/beauty-tryon',
  api: 'https://damoajob.replit.app/api/salon',
  shopId: 'nail-bamsoon',
  shopDefault: '밤순이 샵',

  eyebrow: 'NAIL STUDIO · 상담용 AI 시연',
  title: 'AI 네일',
  desc: '손님 앞에서 바로 보여주는 상담용 시연입니다.\n디자인을 누르면 손님 손 사진을 찍어 미리 보여드릴 수 있어요.',

  heroDemoStyle: 'crystal',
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

  categories: ['전체', '시럽', '프렌치', '글리터', '자석젤', '아트', '캐릭터', '웨딩'],
  styles: [
    { id: 'syrup',     name: '누드 시럽',    cat: '시럽',   img: 'img/syrup.jpg' },
    { id: 'magnetic',  name: '실버 마그네틱', cat: '자석젤', img: 'img/magnetic.jpg' },
    { id: 'french',    name: '누드 프렌치',   cat: '프렌치', img: 'img/french.jpg' },
    { id: 'glitter',   name: '글리터 프렌치', cat: '글리터', img: 'img/glitter.jpg' },
    { id: 'navy',      name: '딥 네이비',    cat: '글리터', img: 'img/navy.jpg' },
    { id: 'pinkglit',  name: '핑크 글리터',   cat: '글리터', img: 'img/pinkglit.jpg' },
    { id: 'crystal',   name: '크리스탈 아트', cat: '아트',   img: 'img/crystal.jpg' },
    { id: 'character', name: '큐티 캐릭터',   cat: '캐릭터', img: 'img/character.jpg' },
    { id: 'wedding',   name: '웨딩 펄',      cat: '웨딩',   img: 'img/wedding.jpg' }
  ],

  prompt:
    'You are retouching a salon try-on preview. Image 1 is the customer\'s hand photo and must stay the base. Image 2 is only a reference for the nail design.\n' +
    'Keep everything in image 1 identical: the hand, finger positions and shapes, knuckles, skin tone and texture, veins, wrist, sleeve, background, framing, lighting and shadows.\n' +
    'Only repaint the nail plates to match the design in image 2: same colors, finish (glossy or matte), art elements and nail shape, applied naturally to each visible nail following its curve, cuticle line and free edge, with realistic highlights and the same light direction as image 1.\n' +
    'Match image 1\'s exact camera framing, hand scale, angle and crop (the hand must appear the same size and in the same position). Do not zoom in, rotate or re-crop the photo.\n' +
    'Do not add text, logos, watermarks, jewelry or extra objects. Output one photorealistic image with the same framing as image 1.',
  promptName: 'nail try-on'
};
