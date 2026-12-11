/* 다모아잡 쇼룸 상품 데이터
   새 상품은 이 배열에 객체 하나만 추가하면 카드·카테고리·검색·상세 모달이 자동 반영됩니다.
   status: "live" | "soon"
   category: "office" | "business" | "life"
   links.kmong: 크몽 상품 URL (등록 전에는 null → 안내 모달) */

window.DAMOAJOB_PRODUCTS = [
  {
    id: "receipt-talk",
    no: "001",
    category: "office",
    status: "live",
    title: "영수증톡톡 — 팀 영수증 → 세무사용 엑셀",
    price: "99,000원~",
    summary:
      "팀원이 폰으로 영수증을 올리면 AI가 자동 분류하고, 원본 대조·팀원별 필터 후 세무사 전달용 3시트 엑셀(.xlsx)로 즉시 내려받습니다.",
    keywords: "영수증 엑셀 장부 경리 세무사 부가세 팀원 경비 OCR 자동분류",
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
        price: "99,000원",
        scope:
          "기본 세팅 · 웹앱 설치, 무료 Gemini AI 키 연결, 1분 PDF 사용설명서, 14일 무상 A/S"
      },
      {
        name: "DELUXE",
        price: "250,000원",
        scope:
          "회사 맞춤 · STANDARD + 상호·로고·팀명, 계정과목, 커스텀 항목(현장명·차량번호·결제수단) 설정, 세무사용 엑셀 양식 조정"
      },
      {
        name: "PREMIUM",
        price: "350,000원",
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
      kmong: null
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
      kmong: null
    }
  },

  {
    id: "simple-booking",
    no: "003",
    category: "business",
    status: "soon",
    title: "간편 예약 관리 웹앱",
    price: "준비 중",
    summary:
      "매장·1인샵 고객 예약 접수, 시간대별 현황, 관리자 확인 알림을 모바일 웹으로 간편하게 관리합니다.",
    keywords: "예약 관리 매장 1인샵 공방 알림 스케줄 접수",
    plan: [
      "고객이 링크로 접수하는 예약 폼 (메뉴·시간 선택)",
      "시간대별 예약 현황을 한 화면에서 확인",
      "새 예약이 들어오면 관리자에게 확인 알림"
    ],
    links: { demo: null, pdf: null, kmong: null }
  },

  {
    id: "qr-card",
    no: "004",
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
