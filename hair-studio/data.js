window.APP = {
  id: 'hair-studio',
  kind: 'hair',
  ver: 'hair-studio v2.9 · 월간 달력(지난·앞으로)·샘플 23종·실시간 카메라 추적',
  proxy: 'https://damoajob.replit.app/api/beauty-tryon',
  api: 'https://damoajob.replit.app/api/salon',
  shopId: 'hair-bamsoon',
  shopDefault: '밤순이 샵',

  eyebrow: 'HAIR STUDIO · 상담용 AI 시연',
  title: 'AI 헤어',
  desc: '손님 앞에서 바로 보여주는 상담용 시연입니다.\n스타일을 누르면 손님 사진을 찍어 미리 보여드릴 수 있어요.',
  titles: { f: 'AI 여성 헤어', m: 'AI 남성 헤어' },

  heroDemoStyle: 'hime',
  genderHero: { f: 'hime', m: 'az' },
  compareRatio: 1.25,
  gridClass: 'ar45',

  secTitle: '오늘의 헤어 스타일',
  secSub: '마음에 드는 스타일을 눌러 주세요',

  refTitle: '참고 디자인 사진 올리기',
  refSub: '저장해 둔 원하는 스타일 사진으로 합성',
  refTips: [
    '손님이 원하는 스타일을 캡처했거나 저장해 둔 사진.',
    '머리 전체가 나온 사진일수록 결과가 자연스럽습니다.',
    '사진을 고르면 바로 손님 사진 촬영 화면으로 이어집니다.'
  ],

  prepEyebrow: 'STEP 1 · 손님 사진 준비',
  prepTitle: '손님 사진 준비',
  prepDesc: '시연할 손님 얼굴 사진을 찍거나 갤러리에서 골라 주세요.',
  shotCamera: '카메라로 촬영',
  shotCameraSub: '지금 바로 찍습니다',
  shotGallery: '갤러리에서 선택',
  shotGallerySub: '찍어 둔 사진을 고릅니다',
  genCta: 'AI로 미리보기',
  tips: [
    '정면을 바라보고 찍어 주세요.',
    '머리카락이 얼굴을 가리지 않게 넘겨 주세요.',
    '얼굴 전체가 나오게, 배경은 단순하게.',
    '조명이 고를수록 결과가 자연스럽습니다.'
  ],

  base: 'img/before-f.jpg',
  baseLabel: '샘플 얼굴',
  baseW: 800, baseH: 1000,

  genders: [
    {
      id: 'f', label: '여성', base: 'img/before-f.jpg',
      categories: ['전체', '커트', '단발', '펌', '염색'],
      styles: [
        { id: 'layer',       name: '레이어드컷',       cat: '커트', img: 'img/f-layer.jpg' },
        { id: 'hush',        name: '허쉬컷',          cat: '커트', img: 'img/f-hush.jpg' },
        { id: 'hime',        name: '히메컷',          cat: '커트', img: 'img/f-hime.jpg' },
        { id: 'tassel',      name: '태슬컷(칼단발)',    cat: '단발', img: 'img/f-tassel.jpg' },
        { id: 'bobc',        name: '단발 C컬',        cat: '단발', img: 'img/f-bobc.jpg' },
        { id: 'wave',        name: '물결펌',          cat: '펌',   img: 'img/f-wave.jpg' },
        { id: 'elizabeth',   name: '엘리자벳펌',       cat: '펌',   img: 'img/f-elizabeth.jpg' },
        { id: 'build',       name: '빌드펌',          cat: '펌',   img: 'img/f-build.jpg' },
        { id: 'jelly',       name: '젤리펌',          cat: '펌',   img: 'img/f-jelly.jpg' },
        { id: 'hippie',      name: '히피펌',          cat: '펌',   img: 'img/f-hippie.jpg' },
        { id: 'seethruwave', name: '시스루뱅 롱 웨이브', cat: '펌',   img: 'img/f-seethruwave.jpg' },
        { id: 'ash',         name: '애쉬베이지 염색',    cat: '염색', img: 'img/f-ash.jpg' },
        { id: 'choco',       name: '딥 초코브라운',     cat: '염색', img: 'img/f-choco.jpg' },
        { id: 'balayage',    name: '발레아쥬 옴브레',    cat: '염색', img: 'img/f-balayage.jpg' }
      ]
    },
    {
      id: 'm', label: '남성', base: 'img/before-m.jpg',
      categories: ['전체', '커트', '펌', '스타일링'],
      styles: [
        { id: 'dandy',   name: '시스루 댄디컷',   cat: '커트',   img: 'img/m-dandy.jpg' },
        { id: 'leaf',    name: '리프컷',        cat: '커트',   img: 'img/m-leaf.jpg' },
        { id: 'gail',    name: '가일컷',        cat: '커트',   img: 'img/m-gail.jpg' },
        { id: 'ivy',     name: '아이비리그컷',    cat: '커트',   img: 'img/m-ivy.jpg' },
        { id: 'crop',    name: '크롭컷',        cat: '커트',   img: 'img/m-crop.jpg' },
        { id: 'ashgray', name: '애쉬그레이 투블럭', cat: '커트',   img: 'img/m-ashgray.jpg' },
        { id: 'az',      name: '애즈펌',        cat: '펌',     img: 'img/m-az.jpg' },
        { id: 'shadow',  name: '쉐도우펌',      cat: '펌',     img: 'img/m-shadow.jpg' },
        { id: 'pomade',  name: '포마드',        cat: '스타일링', img: 'img/m-pomade.jpg' }
      ]
    }
  ],

  prompt:
    'STRICT FACE & IDENTITY LOCK: You are editing ONLY the hair on Image 1 (the customer\'s photo). Image 2 is ONLY a hairstyle reference.\n' +
    'COMPLETELY IGNORE the face, identity, age, gender, eyes, eyebrows, nose, mouth, jawline, cheeks, skin tone, and expression of the person in Image 2. NEVER blend, morph, or copy any facial feature from Image 2.\n' +
    'Preserve Image 1\'s exact face and body pixel-for-pixel: keep the EXACT same person, eyes, eyebrows, nose, mouth, jawline, facial proportions, skin texture, wrinkles, glasses (if worn), facial hair (if any), ears, neck, clothing, pose, background, and lighting.\n' +
    'Change ONLY the hair on the head in Image 1 to match the hairstyle in Image 2 (length, cut, bangs, volume, curl pattern, parting, and hair color), blending naturally at the hairline with realistic strands and matching Image 1\'s lighting.\n' +
    'Keep the exact camera framing, head size, position, and crop of Image 1. No text, logos, watermarks, or added accessories.',
  promptName: 'hair try-on'
};
