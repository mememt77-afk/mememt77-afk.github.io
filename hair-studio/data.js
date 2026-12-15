window.APP = {
  id: 'hair-studio',
  kind: 'hair',
  ver: 'hair-studio v1.2',
  proxy: 'https://damoajob.replit.app/api/beauty-tryon',
  shopDefault: '무드 헤어',

  eyebrow: 'HAIR STUDIO · AI 미리보기',
  title: 'AI 헤어',
  desc: '마음에 드는 스타일을 고르고\n내 얼굴에 어울리는지 먼저 확인해 보세요.',
  startCta: '내 얼굴에 미리보기',
  titles: { f: 'AI 여성 헤어', m: 'AI 남성 헤어' },

  heroDemoStyle: 'hime',
  genderHero: { f: 'hime', m: 'az' },
  compareRatio: 1.25,
  gridClass: 'ar45',

  secTitle: '오늘의 헤어 스타일',
  secSub: '마음에 드는 스타일을 눌러 주세요',

  refTitle: '내 참고 사진 올리기',
  refSub: '저장해 둔 원하는 스타일 사진으로 합성',

  prepEyebrow: 'STEP 1 · 얼굴 사진 준비',
  prepTitle: '얼굴 사진 준비',
  prepDesc: '스타일을 얹을 얼굴 사진을 준비해 주세요.',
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
      categories: ['전체', '커트', '단발', '펌', '컬러'],
      styles: [
        { id: 'layer',  name: '레이어드컷',  cat: '커트', img: 'img/f-layer.jpg' },
        { id: 'hime',   name: '히메컷',     cat: '커트', img: 'img/f-hime.jpg' },
        { id: 'build',  name: '빌드펌',     cat: '펌',   img: 'img/f-build.jpg' },
        { id: 'bobc',   name: '단발 C컬',   cat: '단발', img: 'img/f-bobc.jpg' },
        { id: 'jelly',  name: '젤리펌',     cat: '펌',   img: 'img/f-jelly.jpg' },
        { id: 'ash',    name: '애쉬브라운',  cat: '컬러', img: 'img/f-ash.jpg' }
      ]
    },
    {
      id: 'm', label: '남성', base: 'img/before-m.jpg',
      categories: ['전체', '커트', '펌', '스타일링'],
      styles: [
        { id: 'ivy',    name: '아이비리그',  cat: '커트',   img: 'img/m-ivy.jpg' },
        { id: 'gail',   name: '가일컷',     cat: '커트',   img: 'img/m-gail.jpg' },
        { id: 'az',     name: '애즈펌',     cat: '펌',     img: 'img/m-az.jpg' },
        { id: 'leaf',   name: '리프컷',     cat: '커트',   img: 'img/m-leaf.jpg' },
        { id: 'shadow', name: '쉐도우펌',   cat: '펌',     img: 'img/m-shadow.jpg' },
        { id: 'pomade', name: '포마드',     cat: '스타일링', img: 'img/m-pomade.jpg' }
      ]
    }
  ],

  prompt:
    'You are retouching a salon try-on preview. Image 1 is the customer\'s portrait photo and must stay the base. Image 2 is only a reference for the hairstyle.\n' +
    'Apply a clearly visible, complete hairstyle transformation matching Image 2 (never return Image 1\'s original hair unchanged). The output hair must be obviously different from Image 1\'s hair at a glance: change the overall hair silhouette and outline (length, bangs, volume, curl pattern, parting) to the reference, as if the customer had just been styled.\n' +
    'Keep the face in image 1 100% identical: same identity, eyes, eyebrows, nose, mouth, expression, skin tone and texture, makeup, clothing, pose, background, framing and lighting.\n' +
    'Change only the HAIR on the head to match the reference in image 2: length, cut lines, bangs, volume, curl pattern, parting and hair color, rendered naturally from the existing hairline with realistic individual strands, matching image 1\'s light direction and shadows. Keep head size and body proportions unchanged.\n' +
    'Match image 1\'s exact camera framing, subject scale and crop (the head must appear the same size and in the same position, keep the shoulders and clothing crop). Do not zoom in, rotate or re-crop the photo.\n' +
    'Do not add text, logos, watermarks, hats, accessories or extra objects. Output one photorealistic portrait with the same framing as image 1.',
  promptName: 'hair try-on'
};
