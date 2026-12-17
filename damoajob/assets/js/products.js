/* 다모아잡 쇼룸 상품 데이터
   새 상품은 이 배열에 객체 하나만 추가하면 카드·카테고리·검색·상세 모달이 자동 반영됩니다.
   status: "live" | "soon"
   category: "office" | "business" | "life"
   links.kmong: 크몽 상품 URL (등록 전에는 null → 안내 모달)
   links.sample / links.sampleLabel: 라이브 앱이 없는 파일 상품의 「바로 열기」 대상(시트·샘플 PDF 등)
   store samples: [{ label, url }] — 스토어 카드에서 결과물을 바로 열어 보는 버튼 */

window.DAMOAJOB_PRODUCTS = [
  {
    id: "receipt-talk",
    no: "001",
    category: "office",
    status: "live",
    title: "영수증톡톡 — 팀 영수증 → 세무사용 엑셀",
    price: "29,000원~",
    /* 2026-12-15 13:47 크몽 #908757 가격을 29,000/59,000/99,000원으로 인하해 저장·반영 완료.
       (실제 구매 페이지 https://kmong.com/gig/908757 에서 세 패키지 금액 확인) */
    summary:
      "팀원이 폰으로 영수증을 올리면 AI가 자동 분류하고, 원본 대조·팀원별 필터 후 세무사 전달용 3시트 엑셀(.xlsx)로 즉시 내려받습니다.",
    keywords: "영수증 엑셀 장부 경리 세무사 부가세 팀원 경비 OCR 자동분류",
    demoNote: "팀 영수증 촬영 → AI 정리 → 세무사용 엑셀",
    demoIcon: "🧾",
    featured: {
      shots: [
        "assets/img/app-01-upload.png",
        "assets/img/app-02-review.png",
        "assets/img/app-03-ledger.png"
      ]
    },
    features: [
      {
        t: "팀원 촬영 · 업로드",
        d: "카메라로 바로 찍거나 갤러리에서 최대 10장을 한 번에 올립니다. 팀원 이름을 고르면 누가 올린 영수증인지 자동으로 남습니다."
      },
      {
        t: "AI 자동 분류",
        d: "상호명·날짜·공급가액·부가세·합계·계정과목을 자동으로 읽고, 확인이 필요한 항목은 빨간 숫자 배지로 표시합니다."
      },
      {
        t: "원본 대조 검수",
        d: "목록의 썸네일을 누르면 원본 사진이 크게 열려 숫자를 바로 대조하고, 틀린 칸만 고쳐 장부에 저장합니다."
      },
      {
        t: "팀원별 · 계정과목별 필터",
        d: "자재비·식대·유류비 등 계정과목과 팀원을 함께 걸러 월별 부가세 매입세액을 한 화면에서 확인합니다."
      },
      {
        t: "세무사용 엑셀 3시트",
        d: "영수증장부 · 월별요약 · 사용안내 시트로 저장됩니다. 날짜·숫자 서식과 SUM·SUMIF 수식이 들어가 세무사 양식 그대로 전달됩니다."
      },
      {
        t: "보관함 세부내역",
        d: "영수증별 원본 사진과 전체 항목이 남고, 그 자리에서 수정하거나 삭제할 수 있습니다."
      },
      {
        t: "관리자 설정",
        d: "회사명·팀명, 계정과목, 커스텀 항목(현장명·차량번호·결제수단)을 켜고 끌 수 있습니다. 무료 Gemini AI 키만 연결하면 API 비용이 들지 않습니다."
      },
      {
        t: "앱처럼 설치",
        d: "Safari·Chrome에서 ‘홈 화면에 추가’를 누르면 일반 앱 아이콘처럼 바로 실행됩니다."
      }
    ],
    screens: [
      {
        src: "assets/img/app-01-upload.png",
        alt: "영수증톡톡 촬영·업로드 화면",
        title: "01 촬영 · 업로드",
        desc: "팀원 선택 후 카메라·갤러리로 영수증 업로드 (최대 10장)"
      },
      {
        src: "assets/img/app-02-review.png",
        alt: "영수증톡톡 원본 대조·검수 화면",
        title: "02 원본 대조 · 검수",
        desc: "AI가 읽은 항목을 원본 사진과 대조해 틀린 숫자만 수정"
      },
      {
        src: "assets/img/app-03-ledger.png",
        alt: "영수증톡톡 보관함·장부 화면",
        title: "03 보관함 · 장부",
        desc: "팀원별 필터, 월별 합계, 세무사용 엑셀 다운로드"
      },
      {
        src: "assets/img/app-04-settings.png",
        alt: "영수증톡톡 관리자 설정 화면",
        title: "04 관리자 설정",
        desc: "회사·팀명, 계정과목, 커스텀 항목, 무료 AI 키 연결"
      }
    ],
    packages: [
      {
        name: "STANDARD",
        price: "29,000원",
        scope:
          "기본 세팅 · 웹앱 설치, 무료 Gemini AI 키 연결, 1분 PDF 사용설명서, 14일 무상 A/S"
      },
      {
        name: "DELUXE",
        price: "59,000원",
        scope:
          "회사 맞춤 · STANDARD + 상호·로고·팀명, 계정과목, 커스텀 항목(현장명·차량번호·결제수단) 설정, 세무사용 엑셀 양식 조정"
      },
      {
        name: "PREMIUM",
        price: "99,000원",
        scope:
          "사내 서버 배포 · DELUXE + 사내 PC·VPS 영구 저장 세팅, 팀원 계정 구성, 원격 설치 지원"
      }
    ],
    packageNote:
      "모든 패키지에 납품 후 14일 무상 A/S가 포함됩니다. 표시 금액은 기본 범위 기준이며, 세부 커스텀 범위는 상담 시 확정합니다.",
    storage: [
      {
        t: "사내 PC · VPS 설치",
        d: "입력한 영수증 원본과 장부는 설치한 기기(서버)에 영구 저장됩니다. 서버를 재시작해도 데이터가 그대로 남습니다.",
        accent: true
      },
      {
        t: "체험용 데모",
        d: "지금 열려 있는 데모는 누구나 볼 수 있도록 샘플 데이터로 동작하며, 일정 주기로 초기화됩니다. 실제 사용은 사내 PC·VPS 설치를 권장합니다.",
        accent: false
      }
    ],
    aftersales: {
      title: "14일 무상 A/S",
      d: "구매 확정 후 14일 이내 기본 기능 오류를 무상으로 수정합니다. 신규 기능 추가나 업무 범위 변경은 별도 협의합니다.",
      bullets: [
        "납품물: 설치된 웹앱, 1분 PDF 사용설명서, 세무사용 엑셀 3시트 양식",
        "백업: 언제든 세무사용 엑셀로 내려받아 보관할 수 있습니다",
        "설치 위치: 사내 PC·개인 서버(VPS), 무료 호스팅(데모·체험용)"
      ]
    },
    links: {
      demo: "https://damoajob.replit.app",
      video: "assets/영수증톡톡_시연영상.mp4",
      pdf: "assets/영수증톡톡_1분_사용설명서.pdf",
      kmong: "https://kmong.com/gig/908757"
    }
  },

  {
    id: "excel-pack-5",
    no: "002",
    category: "office",
    status: "live",
    title: "노란 칸만 채우면 끝 · 실무 엑셀 자동화 5종 세트",
    price: "10,000원~",
    summary:
      "매크로 없는 표준 엑셀 5종(견적·거래명세서, 일용직 급여·주휴수당, 현장 지출집계, 미수금·자금일보, 작업일보·재고). 노란 입력 칸만 채우면 자동 계산·A4 인쇄됩니다.",
    keywords: "엑셀 자동화 견적서 거래명세서 일용직 급여 주휴수당 지출 집계 미수금 자금일보 작업일보 재고관리",
    featured: {
      shots: [
        "assets/img/excel-01-thumb.png",
        "assets/img/excel-02-detail2.png",
        "assets/img/excel-03-detail3.png"
      ]
    },
    features: [
      {
        t: "01 자동계산 견적서 · 거래명세서",
        d: "품목·수량·단가만 입력하면 VLOOKUP으로 규격·단위가 채워지고 공급가액·부가세·한글 금액이 자동 계산됩니다."
      },
      {
        t: "02 일용직·알바 급여·주휴수당 대장",
        d: "근무일만 적으면 일급 합계, 주 15시간 이상 주휴수당, 3.3% 공제 및 실지급액까지 한 번에 정리됩니다."
      },
      {
        t: "03 현장·업체 지출·영수증 집계표",
        d: "부가세 포함·별도를 구분해 입력하면 현장별·카테고리별·결제수단별 자동 집계와 차트가 완성됩니다."
      },
      {
        t: "04 미수금·미지급금·자금일보",
        d: "거래처별 남은 돈과 연체 상태(색상 경고), 2주 단위 자금 흐름을 한눈에 관리합니다."
      },
      {
        t: "05 현장 작업일보·자재관리대장",
        d: "매일 쓰는 A4 작업일보 출력과 창고 자재 현재고·안전재고 미만 빨간색 경고를 함께 제공합니다."
      },
      {
        t: "매크로 0개 · 표준 수식 검증",
        d: "보안 경고 뜨는 VBA 매크로 없이 Excel 2016 이상·구글 시트 호환 표준 수식만 사용했고 전 시트 오류 0건 검증을 마쳤습니다."
      }
    ],
    screens: [
      {
        src: "assets/img/excel-01-thumb.png",
        alt: "실무 엑셀 5종 대표 화면",
        title: "01 대표 구성 안내",
        desc: "노란 입력 칸만 채우면 자동 계산되는 5종 실무 장부"
      },
      {
        src: "assets/img/excel-02-detail1.png",
        alt: "실무 엑셀 5종 도입 배경",
        title: "02 서식 고민 해결",
        desc: "매번 서식 찾고 수식 깨지는 번거로움 정리"
      },
      {
        src: "assets/img/excel-02-detail2.png",
        alt: "실무 엑셀 5종 실제 시트 화면",
        title: "03 실제 엑셀 화면",
        desc: "견적서·급여명세·자재재고 실제 동작 화면"
      },
      {
        src: "assets/img/excel-03-detail3.png",
        alt: "노란 칸 입력 3단계 흐름",
        title: "04 3단계 사용법",
        desc: "노란 칸 입력 → 회색 칸 자동 계산 → A4 인쇄·공유"
      }
    ],
    packages: [
      {
        name: "STANDARD",
        price: "10,000원",
        scope:
          "실무 엑셀 자동화 5종 원본(.xlsx) · 예시 데이터 포함 · 사용안내 시트"
      },
      {
        name: "DELUXE",
        price: "20,000원",
        scope:
          "5종 원본 전체 + 초보자용 8쪽 사용설명서 PDF + 인쇄 설정·수식 범위 안내"
      },
      {
        name: "PREMIUM",
        price: "39,000원",
        scope:
          "5종 원본 + 설명서 PDF + 업체명·로고·항목 1:1 맞춤 수정 1회"
      }
    ],
    packageNote:
      "구매 후 14일 이내 기본 기능 오류를 무상으로 수정해 드립니다. 사내 업무 활용 가능하며 무단 재배포·재판매는 불가합니다.",
    storage: [
      {
        t: "매크로 없는 표준 .xlsx 파일",
        d: "별도 프로그램 설치 없이 Excel 2016 이상·한셀·구글 시트에서 바로 열어 사내 PC에 보관하며 쓸 수 있습니다.",
        accent: true
      }
    ],
    aftersales: {
      title: "14일 무상 A/S",
      d: "구매 확정 후 14일 이내 기본 수식·서식 오류를 무상으로 수정합니다.",
      bullets: [
        "납품물: 실무 엑셀 자동화 5종(.xlsx) + 패키지별 사용설명서 PDF",
        "폰트: 맑은 고딕(Windows 기본)·나눔고딕(무료 폰트)만 사용"
      ]
    },
    links: {
      demo: null,
      video: null,
      pdf: "assets/실무엑셀5종_사용설명서.pdf",
      sample: "assets/실무엑셀5종_시트미리보기.pdf",
      sampleLabel: "시트·샘플 바로 열기",
      kmong: "https://kmong.com/gig/910277"
    }
  },

  {
    id: "font-studio",
    no: "003",
    category: "business",
    status: "live",
    title: "글씨스튜디오 — 상업용 무료 폰트 로고·도장 20종·썸네일 웹앱",
    price: "15,000원~",
    summary:
      "상업용 무료 폰트 33종과 도장·스탬프 20종을 내장한 브라우저 글씨 제작 웹앱. 매장 로고·실전 도장 20종·썸네일 문구를 설치 없이 고해상도 투명 PNG로 저장합니다.",
    keywords: "로고 만들기 무료폰트 도장 스탬프 썸네일 배너 투명PNG 웹앱",
    demoNote: "폰트 33종으로 로고·도장·썸네일 만들기",
    demoIcon: "✒️",
    featured: {
      shots: [
        "assets/img/font-01-thumb.png",
        "assets/img/font-02-detail1.png",
        "assets/img/font-03-detail2.png"
      ]
    },
    features: [
      {
        t: "01 로고 · 투명 PNG",
        d: "메인 2줄 + 보조 문구, 글자 크기·자간·행간·외곽선·그림자를 조절하고 투명 배경 격자 미리보기 후 2배 해상도 PNG로 저장합니다."
      },
      {
        t: "02 도장 · 스탬프 20종",
        d: "원형·법인직인·날짜결재인·낙관(양각/음각)·검수완료·3칸결재판·톱니씰·세로인감·리본 등 20종 스타일을 잉크색·빈티지 질감과 함께 긴 변 1440px 투명 PNG로 저장합니다."
      },
      {
        t: "03 배너 · 썸네일 문구",
        d: "16:9 유튜브(1280×720), 9:16 쇼츠(1080×1920), 1:1 스토어(1000×1000), 3:1 가로 배너(1200×400) 실제 픽셀 해상도로 저장합니다."
      },
      {
        t: "상업용 무료 폰트 33종 내장",
        d: "고딕·명조·디스플레이·손글씨·영문 33종을 모두 상업용 무료 라이선스로 제공하며 앱 내 라이선스 창에서 출처를 바로 확인합니다."
      },
      {
        t: "내 작업 보관함 · 빠른 프리셋",
        d: "마음에 드는 브랜드 세팅을 브라우저에 저장해 언제든 불러오고, 클릭 한 번으로 모던 로고·도장·쇼츠 예시로 전환합니다."
      },
      {
        t: "서버·월 비용 0원",
        d: "압축을 풀고 index.html만 열면 PC·모바일·사내 공유 링크 어디서나 바로 동작합니다."
      }
    ],
    screens: [
      {
        src: "assets/img/font-01-thumb.png",
        alt: "글씨스튜디오 대표 3모드 안내",
        title: "01 대표 3모드 구성",
        desc: "로고 투명 PNG · 도장 20종 · 썸네일 문구 4비율"
      },
      {
        src: "assets/img/font-02-detail1.png",
        alt: "글씨스튜디오 실제 앱 화면",
        title: "02 실제 웹앱 화면",
        desc: "왼쪽 설정 패널 + 오른쪽 실시간 투명 격자 미리보기"
      },
      {
        src: "assets/img/font-03-detail2.png",
        alt: "글씨스튜디오 도장 20종 실물 예시",
        title: "03 도장 · 스탬프 20종",
        desc: "법인직인·날짜결재인·낙관음각·검수완료 등 20종 실물 예시"
      },
      {
        src: "assets/img/font-04-detail3.png",
        alt: "글씨스튜디오 사용법과 폰트 33종",
        title: "04 사용법 · 폰트 33종",
        desc: "3단계 사용 흐름, 작업 보관함, 내장 폰트 33종 목록"
      }
    ],
    packages: [
      {
        name: "STANDARD",
        price: "15,000원",
        scope:
          "웹앱 원본 파일 + 6쪽 사용설명서 PDF · 폰트 33종·도장 20종 및 작업 보관함 포함"
      },
      {
        name: "DELUXE",
        price: "39,000원",
        scope:
          "원본 전체 + 브랜드 컬러·상호 프리셋 맞춤 세팅 + 기본 폰트 조합"
      },
      {
        name: "PREMIUM",
        price: "69,000원",
        scope:
          "DELUXE 포함 + 자체 도메인·호스팅 설치 대행 + 초기 폰트·템플릿 커스텀 1회"
      }
    ],
    packageNote:
      "모든 패키지에 납품 후 14일 무상 A/S가 포함됩니다. 결과물은 상업적 이용 가능하며 앱 원본 파일의 무단 재배포·재판매는 금지됩니다.",
    storage: [
      {
        t: "서버 없는 순수 웹앱",
        d: "작업 보관함은 사용자 브라우저(localStorage)에 저장되며 별도 DB나 유지비가 들지 않습니다.",
        accent: true
      }
    ],
    aftersales: {
      title: "14일 무상 A/S",
      d: "납품 후 14일 이내 기본 기능 오류를 무상으로 수정해 드립니다.",
      bullets: [
        "납품물: 웹앱 소스 4종(HTML/CSS/JS), 6쪽 PDF 사용설명서, 폰트 라이선스 안내",
        "지원 환경: PC(크롬·엣지·사파리) 및 모바일 브라우저 반응형 지원"
      ]
    },
    links: {
      demo: "https://mememt77-afk.github.io/damoajob/font-studio/",
      video: "assets/글씨스튜디오_시연영상.mp4",
      pdf: "assets/글씨스튜디오_사용설명서.pdf",
      kmong: "https://kmong.com/gig/910393"
    }
  },

  {
    id: "sign-studio",
    no: "004",
    category: "business",
    status: "live",
    title: "사인스튜디오 30 — 매장 간판 · 입간판 · 유리시트 30종 시안 웹앱",
    price: "29,000원~",
    summary:
      "아트홀·카페·한식·클리닉·입간판까지 5개 컨셉 30종의 실사 아트워크 위에 상호와 문구만 입력하면 서체·질감·자간이 자동 정렬돼 고해상도 PNG와 A4 시안서 PDF로 즉시 뽑힙니다.",
    keywords: "간판 입간판 유리시트 POP 시안 사인물 외벽합성 시공시안서 웹앱",
    demoNote: "간판·입간판 30종 시안 + 외벽 합성",
    demoIcon: "🪧",
    featured: {
      shots: [
        "assets/img/sign-01-thumb.png",
        "assets/img/sign-02-detail1.png",
        "assets/img/sign-03-detail2.png"
      ]
    },
    features: [
      {
        t: "5개 컨셉 · 실사 아트워크 30종",
        d: "아트홀·갤러리(6), 카페·베이커리(6), 한식·주점(6), 편집샵·클리닉(6), 입간판·돌출·유리시트(6)까지 30종 배경에 상호를 바로 얹습니다."
      },
      {
        t: "글자 질감 9종 · 구분선 · 자동 리사이징",
        d: "브라스 골드·실버·네온 발광·각인·양각·에칭 등 9가지 질감과 구분선, 2~14자 자동 크기·자간 조정이 한 번에 적용됩니다."
      },
      {
        t: "외벽 사진 가상 합성",
        d: "내 매장 외벽 사진을 올리고 간판 크기·기울기·그림자를 맞춰 실제 시공 느낌을 미리 확인하고 합성 이미지로 저장합니다."
      },
      {
        t: "3000px PNG · 시공업체 전달용 A4 시안서 PDF",
        d: "긴 변 3000px 고해상도 이미지와 규격·소재·서체·색상·체크리스트가 담긴 A4 2쪽 시안서 PDF를 바로 내려받습니다."
      }
    ],
    screens: [
      {
        src: "assets/img/sign-01-thumb.png",
        alt: "사인스튜디오 30 대표 썸네일",
        title: "01 매장 간판 30종 시안",
        desc: "소재·조명이 다른 30종 위에 상호만 바꿔 바로 시안 생성"
      },
      {
        src: "assets/img/sign-02-detail1.png",
        alt: "사인스튜디오 30 핵심 소개 및 3종 시안",
        title: "02 핵심 구성과 출력",
        desc: "3000px PNG · A4 시안서 PDF · 외벽 가상 합성 지원"
      },
      {
        src: "assets/img/sign-03-detail2.png",
        alt: "사인스튜디오 30 전체 30종 카탈로그",
        title: "03 5개 컨셉 30종",
        desc: "아트홀·카페·한식·클리닉·입간판 30종 실사 아트워크"
      },
      {
        src: "assets/img/sign-04-detail3.png",
        alt: "사인스튜디오 30 사용 흐름과 외벽 합성",
        title: "04 외벽 합성 · PDF 시안서",
        desc: "설치 없이 브라우저에서 실행, 외벽 사진 합성까지 한 번에"
      }
    ],
    packages: [
      {
        name: "STANDARD",
        price: "29,000원",
        scope:
          "30종 웹앱 원본 + 9쪽 사용설명서 PDF · 3000px PNG 및 A4 시안서 출력 포함"
      },
      {
        name: "DELUXE",
        price: "59,000원",
        scope:
          "STANDARD 포함 + 외벽 합성·시공 시안서 맞춤 세팅 + 상업용 맞춤 폰트 1종 추가"
      },
      {
        name: "PREMIUM",
        price: "99,000원",
        scope:
          "DELUXE 포함 + 브랜드 전용 맞춤 간판 템플릿 3종 추가 제작 + 단독 웹 호스팅"
      }
    ],
    packageNote:
      "모든 패키지에 납품 후 14일 무상 A/S가 포함됩니다. 생성된 시안 이미지는 상업적 이용 가능하며 앱 원본의 무단 재배포·재판매는 금지됩니다.",
    storage: [
      {
        t: "서버·설치 비용 0원",
        d: "내 시안 보관함은 브라우저(localStorage)에 저장되며 별도 서버나 월 유지비가 들지 않습니다.",
        accent: true
      }
    ],
    aftersales: {
      title: "14일 무상 A/S",
      d: "납품 후 14일 이내 기본 기능 오류를 무상으로 수정해 드립니다.",
      bullets: [
        "납품물: 웹앱 패키지 전체, 30종 실사 아트워크, 9쪽 사용설명서 PDF",
        "지원 환경: PC(크롬·엣지·사파리) 및 모바일 브라우저 지원"
      ]
    },
    links: {
      demo: "https://mememt77-afk.github.io/sign-studio/",
      video: "assets/사인스튜디오30_시연영상.mp4",
      pdf: "assets/사인스튜디오30_사용설명서.pdf",
      kmong: "https://kmong.com/gig/911470"
    }
  },

  {
    id: "voice-plan",
    no: "005",
    category: "office",
    status: "live",
    title: "보이스플랜 — 말로 정리하는 음성 스케줄 웹앱",
    price: "9,000원~",
    summary:
      "말하거나 카톡을 붙여넣고 Enter만 누르면 날짜·시간을 계산해 말한 날짜의 달력에 바로 저장합니다. 일정마다 큰 버튼 네 개(폰 캘린더·구글 캘린더·수정·삭제)가 있고, 폰에서는 공유 시트로 쓰는 캘린더에 바로 등록합니다.",
    keywords: "음성 일정 스케줄 캘린더 ics 카톡 회의록 정리 웹앱 음성인식 업무자동화",
    demoNote: "말하면 달력에 저장되는 음성 스케줄",
    demoIcon: "🎙️",
    featured: {
      shots: [
        "assets/img/voice-01-thumb.png?v=20261214o",
        "assets/img/voice-02-detail1.png",
        "assets/img/voice-03-detail2.png"
      ]
    },
    features: [
      {
        t: "⚡ 말하면 바로 달력에 저장",
        d: "말이 끝나거나 Enter를 누르면 정리와 저장을 한 번에 합니다. 저장한 날짜로 달력이 열리고, 토스트의 실행취소로 되돌릴 수 있습니다."
      },
      {
        t: "메뉴 5개, 한눈에",
        d: "홈·말하기·달력·보내기·설정을 아래 탭에 고정했습니다. 어느 화면에서든 탭 한 번으로 이동하고, 달력 탭에는 저장 건수 배지가 붙습니다."
      },
      {
        t: "한 문장 → 여러 일정",
        d: "“내일 오후 2시 현장 미팅이랑 금요일 10시 30분 자재 발주, 다음 주 월요일 6시 거래처 식사”처럼 이어 말해도 각각 다른 카드로 나눕니다."
      },
      {
        t: "한국어 날짜·시간 자동 계산",
        d: "오늘·내일·모레·글피·이번 주/다음 주 요일·12월 25일·3일 뒤를 실제 날짜로 계산합니다. 오전·오후가 없으면 1~6시는 오후로 읽습니다."
      },
      {
        t: "음성 인식 + 붙여넣기",
        d: "마이크로 말하다가 ‘이어 말하기’로 계속하고, 카톡 대화·문자·회의 메모를 그대로 붙여넣어도 됩니다. 예시 3종으로 바로 써 볼 수 있습니다."
      },
      {
        t: "카드에서 즉시 수정",
        d: "제목·날짜·시작·종료·장소·태그·알림·메모를 칸을 눌러 고칩니다. 시작 시간을 바꾸면 소요 시간만큼 종료 시간이 함께 움직입니다."
      },
      {
        t: "달력 · 완료 체크",
        d: "저장한 일정은 월간 달력에 표시되고, 날짜를 누르면 그날만 봅니다. 목록은 전체·예정·완료로 걸러 봅니다."
      },
      {
        t: "달력의 큰 버튼 4개",
        d: "일정마다 폰 캘린더·구글 캘린더·수정·삭제가 38px 높이 2×2로 놓입니다. 폰에서 작아서 못 누르던 문제를 없앴습니다."
      },
      {
        t: "공유 시트로 바로 등록",
        d: "모바일에서 폰 캘린더를 누르면 공유 시트가 먼저 열려 삼성·구글·아이폰 캘린더 중에서 골라 등록합니다. 공유가 안 되는 브라우저만 파일로 내려받습니다."
      },
      {
        t: "🔔 오늘 스케줄 · 알림",
        d: "홈 카드와 상단 종에서 오늘 일정과 남은 시간을 봅니다. 브라우저 알림은 설정에서 직접 켠 사람만 받습니다."
      },
      {
        t: ".ics · CSV · 구글 캘린더",
        d: "아이폰·삼성·구글 캘린더에 등록되는 .ics(알림 포함), 엑셀 장부 CSV(UTF-8 BOM), 단톡방 브리핑 텍스트로 내보냅니다."
      },
      {
        t: "선택형 AI 정리",
        d: "OpenAI 키를 넣으면 긴 회의록을 AI로 나눕니다. 키가 없으면 내장 엔진이 서버 없이 모든 기능을 처리합니다."
      },
      {
        t: "설치·서버 0원",
        d: "index.html을 열면 바로 동작합니다. 일정은 브라우저(localStorage)에만 저장되고 외부로 전송되지 않습니다."
      }
    ],
    screens: [
      {
        src: "assets/img/voice-01-thumb.png?v=20261214o",
        alt: "보이스플랜 대표 화면 — 음성 인식으로 바로 캘린더 저장",
        title: "01 메뉴가 한눈에 — 홈",
        desc: "딥네이비 메뉴 4개 + 하단 탭 5개, 오늘·다가오는 일정"
      },
      {
        src: "assets/img/voice-03-detail2.png",
        alt: "보이스플랜 홈과 말하기 화면",
        title: "02 말하고 Enter → 바로 저장",
        desc: "⚡ 원스톱 저장 · 저장 토스트 · 실행취소 · 달력에서 보기"
      },
      {
        src: "assets/img/voice-04-detail3.png",
        alt: "보이스플랜 달력과 내보내기",
        title: "03 달력 · 버튼 4개",
        desc: "폰 캘린더 · 구글 캘린더 · 수정 · 삭제 2×2 → 공유 시트 등록"
      },
      {
        src: "assets/img/voice-05-detail4.png",
        alt: "보이스플랜 사용 방법과 호환 환경",
        title: "04 사용법 · 패키지",
        desc: "세 단계 사용법, 아이폰·삼성·구글 캘린더, 9,000원부터"
      }
    ],
    packages: [
      {
        name: "STANDARD",
        price: "9,000원",
        scope: "완성 웹앱 + 사용설명서 PDF 8쪽 + 14일 무상 A/S"
      },
      {
        name: "DELUXE",
        price: "19,000원",
        scope: "STANDARD + 상호·로고 브랜딩 + 업종별 태그·프리셋 커스텀 + 소스코드"
      },
      {
        name: "PREMIUM",
        price: "39,000원",
        scope: "DELUXE + 자체 도메인·호스팅 배포 + OpenAI API 키 연동 세팅 + 14일 무상 A/S"
      }
    ],
    packageNote:
      "모든 패키지에 납품 후 14일 무상 A/S가 포함됩니다. 도메인·호스팅·OpenAI 사용료는 구매자 계정으로 청구됩니다. 표시 금액은 기본 범위 기준입니다.",
    storage: [
      {
        t: "서버 없는 브라우저 저장",
        d: "일정은 사용자의 브라우저(localStorage)에만 저장되고 외부로 전송되지 않습니다. 브라우저 정리·기기 변경 전에는 .ics로 백업하세요.",
        accent: true
      },
      {
        t: "음성 인식 안내",
        d: "마이크는 https 주소에서 켜지며, 카톡·인스타 안 브라우저에서는 크롬·사파리로 열어야 동작합니다. 음성 인식은 인터넷 연결이 필요합니다.",
        accent: false
      }
    ],
    aftersales: {
      title: "14일 무상 A/S",
      d: "구매 확정 후 14일 이내 기본 기능 오류를 무상으로 수정합니다. 기능 추가나 업종별 커스텀은 별도 협의합니다.",
      bullets: [
        "납품물: 웹앱 파일(HTML·CSS·JS), 사용설명서 PDF 8쪽, 한글 세리프 웹폰트(OFL)",
        "지원 환경: 크롬·사파리·엣지 / 윈도우·맥·안드로이드·아이폰",
        "데이터: 브라우저 저장, .ics·CSV로 백업"
      ]
    },
    links: {
      demo: "https://mememt77-afk.github.io/voice-plan/",
      video: "assets/보이스플랜_시연영상.mp4",
      poster: "assets/img/voice-00-poster.png",
      pdf: "assets/보이스플랜_사용설명서.pdf",
      kmong: "https://kmong.com/gig/917784"
    }
  },

  {
    id: "qr-card",
    no: "006",
    category: "life",
    status: "soon",
    title: "상호·주소 원클릭 QR · 모바일 명함 생성기",
    price: "준비 중",
    summary:
      "가게 상호·위치·예약 링크를 입력하면 인쇄용 고화질 QR과 모바일 안내 페이지를 바로 만듭니다.",
    keywords: "QR 명함 가게 상호 주소 지도 안내 페이지 인쇄",
    plan: [
      "상호·주소·영업시간·예약 링크 입력만으로 안내 페이지 생성",
      "인쇄용 고화질 QR 이미지 즉시 다운로드",
      "메뉴·와이파이·리뷰 링크를 한 페이지에 정리"
    ],
    links: { demo: null, pdf: null, kmong: null }
  }
];

/* 스마트스토어 「다모아 스튜디오」 진열 상품
   https://smartstore.naver.com/damoastudio — 2026-12-17 입점·KYC 심사완료(정산 가능).
   2026-12-15 14:05 S1·S2 실제 등록 상품 URL 연결 → 2026-12-17 판매중.
   2026-12-17 10:12 S3 영수증톡톡 4,900원 등록(상품번호 13956773272, 판매중) 연결. */
window.DAMOAJOB_STORE = [
  {
    no: "S1",
    title: "2027 정미년 맞춤 사주·신년운세 리포트 키트",
    price: "1,900원",
    kind: "PDF · 엑셀",
    desc:
      "사주 입력 시트에 태어난 시각 7가지를 적으면, 2027 정미년 세운과 월별 흐름·재물·직업·건강을 A4 6쪽 리포트로 정리합니다.",
    items: ["A4 6쪽 PDF 샘플", "사주 입력 시트(엑셀)", "AI 프롬프트 3종"],
    status: "판매중",
    samples: [
      { label: "샘플 리포트 6쪽 바로 열기", url: "assets/다모아스튜디오_2027사주키트_샘플리포트.pdf", open: true },
      { label: "AI 프롬프트 가이드 PDF", url: "assets/다모아스튜디오_2027사주키트_AI프롬프트가이드.pdf" }
    ],
    free: { label: "무료 사주 툴 보기", url: "https://mememt77-afk.github.io/saju/" },
    url: "https://smartstore.naver.com/damoastudio/products/13951665932"
  },
  {
    no: "S2",
    title: "2027 부동산·세무·청약 실전 계산 키트",
    price: "3,900원",
    kind: "엑셀 5종",
    desc:
      "취득세·양도세·청약가점·DSR 한도를 노란 칸에 숫자만 넣으면 자동 계산합니다. 2027년 요율 칸은 직접 고칠 수 있습니다.",
    items: ["계산기 엑셀 5시트", "A4 4쪽 설명서", "검산 예시표"],
    status: "판매중",
    samples: [
      { label: "설명서·샘플 바로 열기", url: "assets/다모아스튜디오_2027부동산세무청약키트_사용설명서.pdf", open: true }
    ],
    url: "https://smartstore.naver.com/damoastudio/products/13951672505"
  },
  {
    no: "S3",
    title: "영수증 자동 정리 웹앱 영수증톡톡",
    price: "4,900원",
    kind: "웹앱 파일",
    desc:
      "팀원이 폰으로 올린 영수증을 AI가 읽어 상호·날짜·금액·부가세를 채우고, 세무사에게 넘길 .xlsx 3시트로 내려받는 웹앱입니다. 1구매 1매장 한정.",
    items: ["웹앱 파일(zip)", "사용설명서 PDF", "1구매 1매장 한정"],
    status: "판매중",
    demo: "https://damoajob.replit.app",
    url: "https://smartstore.naver.com/damoastudio/products/13956773272"
  }
];
