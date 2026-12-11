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
    id: "quote-mobile",
    no: "002",
    category: "office",
    status: "soon",
    title: "10초 모바일 견적서 · 거래명세서 + 미수금",
    price: "준비 중",
    summary:
      "현장·영업 중 폰으로 품목을 입력하면 PDF 견적서를 바로 만들어 카카오톡으로 보내고, 거래처별 입금 여부와 미수금 합계를 한 화면에서 관리합니다.",
    keywords: "견적서 거래명세서 미수금 정산 영업 현장 PDF 카카오톡",
    plan: [
      "품목·수량·단가 입력 즉시 견적서·거래명세서 PDF 생성",
      "카카오톡·문자로 바로 전송, 회사 도장·로고 자동 반영",
      "거래처별 입금 여부와 미수금 합계 자동 집계"
    ],
    links: { demo: null, pdf: null, kmong: null }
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
