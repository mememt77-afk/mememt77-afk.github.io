/* 쇼핑룩 — 판독 데이터베이스 (data.js)
 * 규칙: 허구 금지. 아래 6개 항목은 모두 공개된 공식 조사 결과·언론 보도·공개 후기에서
 *       실제로 확인한 내용만 담았다. (확인일 2026-12-25 · 제휴·홍보 출처 재감사 2026-12-26)
 * 제휴·협찬·광고 링크는 0건이다. 모든 외부 링크는 "출처 원문"이다.
 */
window.JIKGU_DATA = {
  updatedAt: "2026-12-26",
  dbCount: 6,
  issue: "제26-18호",
  issueSub: "실시간 위험 판독",
  photoNote: "대표 이미지는 AI로 만든 일러스트예요. 실제 제품과 세부 디자인이 다를 수 있어요.",
  quickSamples: ["szuk-szc001", "kids-headphones", "kids-school-supplies", "temu-as228"],

  /* 충전 플랜 — 시연/데모용 (실제 결제 없음) */
  plans: [
    { id: "p10", name: "10회 충전", price: 1500, priceText: "1,500원", unit: "회당 150원", points: 10, tag: "" },
    { id: "p30", name: "30회 충전", price: 3900, priceText: "3,900원", unit: "회당 130원", points: 30, tag: "인기" },
    { id: "p100", name: "100회 충전", price: 9900, priceText: "9,900원", unit: "회당 99원", points: 100, tag: "" },
    { id: "monthly", name: "월 무제한", price: 4900, priceText: "월 4,900원", unit: "30일 동안 횟수 제한 없음", points: 0, monthly: true, tag: "선택" }
  ],

  products: [
    /* ────────────────────────────────────────────────────────────
     * 1. SZUK SZ-C001 / 98000PA 미니 무선청소기 — 주의
     * ──────────────────────────────────────────────────────────── */
    {
      id: "szuk-szc001",
      title: "SZUK SZ-C001 / 98000PA 미니 무선청소기",
      shortTitle: "SZUK 미니 청소기",
      verdict: "caution",
      verdictLabel: "주의",
      verdictLine: "흡입력 숫자는 과장됐을 가능성이 크고, 국내 인증 정보가 확인되지 않아요.",
      category: "차량·미니 청소기",
      scope: "해외직구 사례",
      feedDate: "2026-12-25",
      feedOrg: "공개 후기·전문 리뷰 종합",
      feedStat: "“98,000Pa” 과장 의심 · 국내 인증 안 됨 · 국내 정식 유통 모델 아님",
      image: "./images/szuk-szc001.jpg",
      imageAlt: "스테인리스 작업대 위에 놓인 회색 무선 핸디 청소기 대표 이미지",
      headline: "98,000Pa 광고, 진짜일까?",
      alertTitle: "98,000Pa 흡입력 표기, KC 인증 정보 없음",
      alertSub: "국내 판매 무선청소기도 20,000~40,000Pa 수준 · 국내 인증 안 됨",
      videos: [
        { videoId: "agZFuEqqdug", title: "알리에서 14달러에 구매한 SZUK 무선 청소기 대실망 후기", channel: "고고!포스트잇!", kind: "불만 후기", url: "https://www.youtube.com/watch?v=agZFuEqqdug" }
      ],
      keywords: [
        "szuk", "sz-c001", "sz c001", "szc001", "szc001pro", "98000", "98000pa", "985000", "985000pa",
        "szuk청소기", "szuk미니청소기", "szuk minivacuum", "szuk vacuum"
      ],
      report: {
        channels: ["노써치", "블로그 후기", "유튜브"],
        topLead: "직접 써 본 구매자가 짚은 건 이거예요.",
        stats: {
          rating: { kind: "none", label: "별점 미확보", detail: "공개 후기·전문 리뷰 기준" },
          sentiment: null,
          channelBars: [],
          tags: ["과장 스펙", "KC 인증 미확인", "소음 큼", "마감·바람 샘", "국내 정식 유통 아님"],
          safety: [
            { key: "kc", label: "KC 인증", state: "issue", text: "인증 정보 없음", detail: "노써치 “본체와 배터리 국내 인증이 되지 않아 추천 어려움”" },
            { key: "recall", label: "리콜", state: "none", text: "확인된 자료 없음", detail: "공개 자료 기준" },
            { key: "hazard", label: "유해물질", state: "none", text: "공개 검사 자료 없음", detail: "공개 자료 기준" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "해외직구 · 공개 자료 기준" }
          ],
          summary: "98,000Pa라는 숫자에 끌리기 쉽지만, 노써치는 국내에서 파는 일반 무선청소기도 20,000~40,000Pa 수준이고 작은 핸디형이 이 정도 흡입력을 내기 어렵다고 짚었어요. 같은 답변에서 국내 정식 유통 모델이 아니고 본체·배터리 국내 인증이 되지 않아 추천하기 어렵다고 밝혔어요. 실제 구매 후기에서는 소음이 제법 크고 스위치 틈으로 바람이 샌다는 점이 짚혔어요. 차량 틈새를 가볍게 털 용도로만 생각해도, KC 인증번호와 실제 흡입력을 확인한 뒤에 결정하세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "노써치 Q&A와 공개 구매 후기의 인증·스펙·사용 경험을 대조했어요.",
      hazards: [
        {
          tag: "과장 스펙",
          text: "상품명에 적힌 98,000Pa(일부 표기 985,000Pa)는 과장됐을 가능성이 커요. 노써치는 “국내에서 파는 일반 무선청소기도 20,000~40,000Pa 수준이고, 작은 핸디형이 이 정도 흡입력을 내기는 어렵다”고 짚었어요.",
          src: "노써치 Q&A",
          date: "2025-05-26",
          url: "https://nosearch.com/qna/portable_vacuum_cleaner/9383"
        },
        {
          tag: "KC 인증",
          text: "노써치는 해당 모델이 국내에 정식 유통되는 모델이 아니라고 밝혔어요. “청소기 본체와 배터리 관련 국내 인증이 되지 않아 추천 드리기에는 다소 어려울 것 같다”고 답했어요.",
          src: "노써치 Q&A",
          date: "2025-05-26",
          url: "https://nosearch.com/qna/portable_vacuum_cleaner/9383"
        }
      ],
      complaintTitle: "실제 구매자 불만",
      complaintNote: "사용자 후기 기반 요약이에요. 개별 후기의 표현은 원문에서 직접 확인하세요.",
      complaints: [
        {
          kind: "익명 구매자 · 블로그 후기",
          text: "스위치 틈으로 바람이 새어 나와요.",
          src: "블로그 구매 후기",
          date: "2023-11-22",
          url: "https://www.midistar.co.kr/2081"
        },
        {
          kind: "불만 후기 · 유튜브",
          text: "핸들 쪽으로 바람이 새고, 필터가 헐겁게 끼워져 커피 가루가 필터를 통과했어요. 마감도 헐거워요.",
          src: "유튜브 불만 후기",
          date: "2024-11-18",
          url: "https://www.youtube.com/watch?v=agZFuEqqdug"
        }
      ],
      checklist: [
        "“98000Pa” 같은 흡입력 숫자보다, 국내 판매 무선청소기도 보통 20,000~40,000Pa 수준이라는 점을 기억하세요.",
        "본체와 배터리에 KC 인증번호가 있는지 판매 페이지에서 확인하세요.",
        "국내에 정식 유통되는 모델이 아니면 모델명과 인증 정보를 판매 페이지에서 먼저 대조하세요.",
        "스위치 틈으로 바람이 새거나 마감이 아쉽다는 후기가 있으니, 받으면 밀봉 상태를 먼저 확인하세요.",
        "소음이 제법 큰 편이라 낮 시간대에 짧게 쓰는 용도로 생각하세요."
      ],
      sources: [
        { name: "노써치 Q&A — szuk 핸디형청소기 리뷰", url: "https://nosearch.com/qna/portable_vacuum_cleaner/9383", date: "2025-05-26" },
        { name: "블로그 구매 후기 원문 — SZUK SZ-C001 구입기", url: "https://www.midistar.co.kr/2081", date: "2023-11-22" }
      ]
    },

    /* ────────────────────────────────────────────────────────────
     * 2. 어린이 헤드폰 — 위험 (한국소비자원 2026-03-19)
     * ──────────────────────────────────────────────────────────── */
    {
      id: "kids-headphones",
      title: "알리·테무·아마존 어린이 헤드폰",
      shortTitle: "어린이 헤드폰",
      verdict: "danger",
      verdictLabel: "위험",
      verdictLine: "20개 중 7개(35%)가 국내 안전기준에 부적합. 환경호르몬 성분이 기준보다 최대 200배.",
      category: "어린이 전자·음향",
      scope: "해외직구 사례",
      feedDate: "2026-03-19",
      feedOrg: "한국소비자원",
      feedStat: "20개 중 35% 부적합 · 가소제 최대 200배 · 납 최대 39배",
      image: "./images/kids-headphones.jpg",
      imageAlt: "밝은 책상 위에 놓인 파스텔색 어린이 헤드폰 대표 이미지",
      headline: "어린이 헤드폰, 가소제 기준치 200배",
      alertTitle: "어린이용 무선 헤드폰, 가소제 기준치 200배 초과",
      alertSub: "한국소비자원 · 20개 중 7개 부적합",
      videos: [
        { videoId: "w5aVHAk6q9w", title: "알리·테무·아마존 어린이용 헤드폰서 유해물질 최대 200배 검출", channel: "JTBC News", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=w5aVHAk6q9w" }
      ],
      keywords: [
        "헤드폰", "헤드셋", "headphone", "headphones", "headset", "어린이헤드폰", "키즈헤드폰", "kidsheadphones"
      ],
      report: {
        channels: ["한국소비자원", "연합뉴스", "매일경제", "한국경제", "헬스조선", "JTBC", "유튜브"],
        topLead: "기관 조사에서 가장 문제로 꼽힌 건 이거예요.",
        stats: {
          rating: { kind: "agency", label: "기관 부적합 발표", detail: "한국소비자원 · 20개 중 7개 부적합 (35%)" },
          sentiment: null,
          channelBars: [
            { label: "한국소비자원 조사", pct: 35, detail: "20개 중 7개 부적합" },
            { label: "납 검출", pct: 57, detail: "부적합 7개 중 4개 · 기준 최대 39배" }
          ],
          tags: ["가소제 최대 200배", "납 최대 39배", "KC 인증 없이 유통", "부적합 35%", "사용시간 제한"],
          safety: [
            { key: "kc", label: "KC 인증", state: "issue", text: "KC 인증 없이 유통", detail: "어린이제품 안전특별법 · 직구는 인증 확인 없이 구매 가능" },
            { key: "recall", label: "리콜", state: "check", text: "알리·테무 판매 중단", detail: "아마존은 따로 답하지 않음" },
            { key: "hazard", label: "유해물질", state: "issue", text: "가소제 최대 200배 · 납 39배", detail: "7개 제품 가소제 5~200배 · 4개 제품 납 3~39배" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "공개 자료 기준" }
          ],
          summary: "알리·테무·아마존에서 파는 어린이 헤드폰 20개를 조사했더니 7개(35%)가 국내 기준에 맞지 않았어요. 케이블·헤어밴드·이어패드에서 환경호르몬(가소제)이 최대 200배, 납이 최대 39배 나왔고요. 아이가 입에 대거나 오래 끼는 물건이니 KC 인증 표시와 냄새부터 확인하고, 사용 시간도 짧게 정해 주세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "한국소비자원 2026년 3월 조사와 언론 보도 내용을 그대로 정리했어요.",
      hazards: [
        {
          tag: "부적합 35%",
          text: "한국소비자원이 알리익스프레스·테무·아마존에서 파는 어린이 헤드폰 20개를 조사한 결과, 7개(35%)가 국내 안전기준에 맞지 않았어요.",
          src: "연합뉴스",
          date: "2026-03-19",
          url: "https://www.yna.co.kr/view/AKR20260319027400030"
        },
        {
          tag: "가소제 200배",
          text: "7개 제품의 케이블·헤어밴드·이어패드에서 프탈레이트계 가소제(플라스틱을 부드럽게 하는 환경호르몬)가 기준(0.1% 이하)보다 5~200배 많이 검출됐어요.",
          src: "한국소비자원 보도자료",
          date: "2026-04-03",
          url: "https://www.kca.go.kr/eng/sub.do?menukey=6007&mode=view&no=1004449456"
        },
        {
          tag: "납 39배",
          text: "그중 4개 제품에서는 납이 기준(100mg/kg 이하)보다 3~39배 많이 검출됐어요. 납은 아이 지능 발달 저하·빈혈 등을 일으킬 수 있어요.",
          src: "매일경제",
          date: "2026-03-19",
          url: "https://www.mk.co.kr/news/society/11992492"
        },
        {
          tag: "KC 인증",
          text: "국내에서 파는 어린이 헤드폰은 어린이제품 안전특별법에 따라 KC 인증이 꼭 있어야 하지만, 개인이 직접 사는 해외직구는 인증 확인 없이 살 수 있어요.",
          src: "한국경제",
          date: "2026-03-19",
          url: "https://www.hankyung.com/article/2026031931067"
        }
      ],
      complaintTitle: "실제 구매자 불만 · 주의 신호",
      complaintNote: "이 항목은 공식 조사 결과와 언론 보도에서 확인된 내용이에요. 개별 구매자 후기 수집은 순차적으로 늘릴 예정이에요.",
      complaints: [
        {
          kind: "공식 조사 · 소비자원 권고",
          text: "소비자원은 “어린이 청력 보호를 위해 사용 시간을 제한할 필요가 있다”고 권고했어요.",
          src: "한국소비자원",
          date: "2026-03-19",
          url: "https://www.kca.go.kr/eng/sub.do?menukey=6007&mode=view&no=1004449456"
        },
        {
          kind: "언론 보도",
          text: "알리익스프레스와 테무는 해당 제품 판매를 중단했다고 했지만, 아마존은 따로 답하지 않았어요.",
          src: "연합뉴스",
          date: "2026-03-19",
          url: "https://www.yna.co.kr/view/AKR20260319027400030"
        },
        {
          kind: "언론 보도",
          text: "직구 어린이 헤드폰은 KC 인증 없이 유통돼, 같은 목록의 다른 판매자가 비슷한 제품을 계속 팔 수 있어요.",
          src: "헬스조선",
          date: "2026-03-20",
          url: "https://health.chosun.com/site/data/html_dir/2026/03/20/2026032001747.html"
        }
      ],
      checklist: [
        "어린이 헤드폰은 국내 제품이면 KC 인증번호가 있어야 해요. 직구 제품은 인증번호가 없을 수 있어요.",
        "받자마자 케이블·헤어밴드·이어패드에서 냄새가 강하게 나는지 확인하고, 냄새가 나면 아이에게 쓰이지 마세요.",
        "사용 시간을 정해 두고, 큰 소리로 오래 듣지 않게 해 주세요.",
        "어린이가 쓰는 물건은 판매자 평점보다 KC 인증과 안전기준 표시를 먼저 보세요."
      ],
      sources: [
        { name: "연합뉴스 — 해외직구 어린이 헤드폰서 유해물질 최대 200배", url: "https://www.yna.co.kr/view/AKR20260319027400030", date: "2026-03-19" },
        { name: "한국소비자원 — 어린이 헤드폰 안전성 조사", url: "https://www.kca.go.kr/eng/sub.do?menukey=6007&mode=view&no=1004449456", date: "2026-04-03" },
        { name: "매일경제 — 알리·테무·아마존 어린이 헤드폰 유해물질", url: "https://www.mk.co.kr/news/society/11992492", date: "2026-03-19" },
        { name: "한국경제 — 어린이 헤드폰 유해물질 최대 200배", url: "https://www.hankyung.com/article/2026031931067", date: "2026-03-19" },
        { name: "헬스조선 — 어린이 헤드폰 유해물질", url: "https://health.chosun.com/site/data/html_dir/2026/03/20/2026032001747.html", date: "2026-03-20" }
      ]
    },

    /* ────────────────────────────────────────────────────────────
     * 3. 어린이 키링·필통·리코더 케이스 — 위험 (서울시 2026-03-26)
     * ──────────────────────────────────────────────────────────── */
    {
      id: "kids-school-supplies",
      title: "알리·테무·쉬인 어린이 키링·필통·리코더 케이스",
      shortTitle: "어린이 키링·학용품",
      verdict: "danger",
      verdictLabel: "위험",
      verdictLine: "검사한 29개 중 10개 부적합. 키링 납 549배, 리코더 케이스 가소제 309.9배.",
      category: "어린이 학용품·잡화",
      scope: "해외직구 사례",
      feedDate: "2026-03-26",
      feedOrg: "서울시",
      feedStat: "키링 납 549배 · 리코더 케이스 가소제 309.9배 · 필통 235.4배",
      image: "./images/kids-school-supplies.jpg",
      imageAlt: "크림색 바탕 위의 캐릭터 키링과 필통, 색연필 대표 이미지",
      headline: "어린이 키링, 납 기준치 549배",
      alertTitle: "어린이 키링에서 납 기준치 549배 검출",
      alertSub: "서울시 · 29개 중 10개 부적합",
      videos: [
        { videoId: "W2J7WvmwTOE", title: "해외 직구 학용품서 유해 물질…기준치 최대 549배", channel: "KBS News", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=W2J7WvmwTOE" },
        { videoId: "7YVs7IPVqis", title: "\"싸네\" 직구로 샀는데…무려 '549배' 검출", channel: "SBS 뉴스", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=7YVs7IPVqis" }
      ],
      keywords: [
        "키링", "필통", "리코더", "리코더케이스", "멜로디언", "색연필", "학용품", "책가방", "연필깎이",
        "스티커", "keyring", "keychain", "pencilcase", "recorder", "schoolsupplies"
      ],
      report: {
        channels: ["서울시", "연합뉴스", "뉴시스", "국민일보", "KBS", "SBS", "유튜브"],
        topLead: "기관 조사에서 가장 문제로 꼽힌 건 이거예요.",
        stats: {
          rating: { kind: "agency", label: "기관 부적합 발표", detail: "서울시 · 29개 중 10개 부적합 (34%)" },
          sentiment: null,
          channelBars: [
            { label: "서울시 조사", pct: 34, detail: "29개 중 10개 부적합 · 판매 중단 요청" }
          ],
          tags: ["납 549배", "가소제 309.9배", "카드뮴 · pH 초과", "날카로운 칼날", "KC 표시 확인"],
          safety: [
            { key: "kc", label: "KC 인증", state: "check", text: "KC 표시 확인 필요", detail: "새 학기 학용품 KC 인증 표시부터 확인" },
            { key: "recall", label: "리콜", state: "check", text: "부적합 10개 판매 중단 요청", detail: "서울시 요청 · 같은 판매글 재등록 가능" },
            { key: "hazard", label: "유해물질", state: "issue", text: "납 549배 · 가소제 309.9배", detail: "키링 납 549배 · 리코더 케이스 가소제 309.9배" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "공개 자료 기준" }
          ],
          summary: "서울시가 알리·테무·쉬인 학용품 29개를 검사했더니 10개가 부적합이었어요. 키링에서는 납이 기준의 549배, 리코더 케이스에서는 가소제가 309.9배 나왔고요. 아이 손에 매일 닿는 물건이니 KC 표시부터 보고, 냄새가 나거나 고무처럼 늘어나는 장식·지퍼는 피하세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "서울시 2026년 3월 26일 안전성 검사 결과 발표를 정리했어요.",
      hazards: [
        {
          tag: "키링 납 549배",
          text: "어린이 키링의 종 모형에서 납이 기준보다 549배 많이 검출됐어요. 납은 기준 이상 노출되면 생식기능과 아이 학습·행동에 영향을 줄 수 있어요.",
          src: "서울시 보도자료",
          date: "2026-03-26",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=454990"
        },
        {
          tag: "가소제 최대 309.9배",
          text: "리코더 케이스에서 프탈레이트계 가소제가 기준보다 309.9배, 필통 235.4배, 색연필 181배, 멜로디언 케이스 147.5배 검출됐어요.",
          src: "연합뉴스",
          date: "2026-03-26",
          url: "https://www.yna.co.kr/view/AKR20260325145700004"
        },
        {
          tag: "카드뮴·pH",
          text: "멜로디언 케이스에서는 카드뮴이 기준보다 9배, 겉감 pH는 기준(4.0~7.5)을 벗어난 8.2로 나왔어요. 책가방 2개에서도 가소제 75.9배·납 8.2배가 나왔어요.",
          src: "서울시 보도자료",
          date: "2026-03-26",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=454990"
        },
        {
          tag: "연필깎이 칼날",
          text: "연필깎이는 손이 닿는 곳에 칼날 끝이 드러나 물리적 안전기준을 충족하지 못했어요. 서울시는 부적합 10개 제품에 판매 중단을 요청했어요.",
          src: "뉴시스",
          date: "2026-03-25",
          url: "https://www.newsis.com/view/NISX20260325_0003563799"
        }
      ],
      complaintTitle: "실제 구매자 불만 · 주의 신호",
      complaintNote: "이 항목은 공식 조사 결과와 언론 보도에서 확인된 내용이에요. 개별 구매자 후기 수집은 순차적으로 늘릴 예정이에요.",
      complaints: [
        {
          kind: "공식 조사 · 서울시",
          text: "키링 종 모형에서 기준의 549배 납이 나왔어요. 아이가 입에 대거나 자주 만지는 물건이에요.",
          src: "서울시 보도자료",
          date: "2026-03-26",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=454990"
        },
        {
          kind: "언론 보도",
          text: "리코더 케이스의 가소제 성분 DEHP는 국제암연구소가 정한 인체발암가능물질(2B등급)이에요.",
          src: "국민일보",
          date: "2026-03-26",
          url: "https://www.kmib.co.kr/article/20260326500167"
        },
        {
          kind: "공식 조사 · 서울시",
          text: "서울시는 부적합 10개 제품에 판매 중단을 요청했어요. 같은 판매글이 다시 올라올 수 있어요.",
          src: "서울시 보도자료",
          date: "2026-03-26",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=454990"
        }
      ],
      checklist: [
        "새 학기 학용품은 KC 인증 표시가 있는지 먼저 보세요.",
        "키링·필통처럼 아이가 자주 만지는 제품은 냄새가 강하지 않은지, 지퍼·장식 재질이 고무처럼 쭉쭉 늘어나지 않는지 확인하세요.",
        "리코더·멜로디언은 케이스까지 KC 인증 대상이에요. 케이스만 따로 파는 직구 제품은 특히 주의하세요.",
        "연필깎이는 칼날 끝이 손에 닿지 않는 구조인지 보세요.",
        "책가방은 앞면 캐릭터 장식과 지퍼 부분을 만져 보고 흐물거리면 쓰지 마세요."
      ],
      sources: [
        { name: "서울시 — 해외직구 키링 등 학용품 유해물질 기준치 최대 549배 초과", url: "https://www.seoul.go.kr/news/news_report.do?nttNo=454990", date: "2026-03-26" },
        { name: "연합뉴스 — 해외직구 플랫폼 학용품 주의보", url: "https://www.yna.co.kr/view/AKR20260325145700004", date: "2026-03-26" },
        { name: "뉴시스 — 해외직구 키링 등 학용품 유해물질 기준치 최대 549배", url: "https://www.newsis.com/view/NISX20260325_0003563799", date: "2026-03-25" },
        { name: "국민일보 — 알리·쉬인 어린이용품 발암 물질 검출", url: "https://www.kmib.co.kr/article/20260326500167", date: "2026-03-26" }
      ]
    },

    /* ────────────────────────────────────────────────────────────
     * 4. 어린이 물안경·신발·튜브 — 위험 (서울시 2026-08-05)
     * ──────────────────────────────────────────────────────────── */
    {
      id: "kids-water-play",
      title: "알리·테무·쉬인 어린이 물안경·신발·튜브",
      shortTitle: "어린이 물안경·튜브",
      verdict: "danger",
      verdictLabel: "위험",
      verdictLine: "20개 중 6개 부적합. 물안경 지퍼백 가소제 325.1배, 신발 납 17.3배, 튜브 두께 미달.",
      category: "어린이 물놀이용품",
      scope: "해외직구 사례",
      feedDate: "2026-08-05",
      feedOrg: "서울시 · 소비자24",
      feedStat: "물안경 지퍼백 가소제 325.1배 · 신발 납 17.3배 · 튜브 두께 0.22mm 이하",
      image: "./images/kids-water-play.jpg",
      imageAlt: "수영장 옆 타월 위에 놓인 어린이 물안경과 튜브 대표 이미지",
      headline: "물안경 지퍼백, 가소제 325.1배",
      alertTitle: "어린이 물안경 지퍼백서 가소제 325.1배 검출",
      alertSub: "서울시 · 20개 중 6개 부적합",
      videos: [
        { videoId: "uxUchk-1Ma0", title: "유해 물질 최대 325배…해외직구 어린이 물안경 '주의'", channel: "KBS News", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=uxUchk-1Ma0" },
        { videoId: "2H4Ki6kFoTU", title: "유해물질 3백 배…어린이 물놀이용품 '주의'", channel: "KBS News", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=2H4Ki6kFoTU" }
      ],
      keywords: [
        "물안경", "수경", "튜브", "수영복", "수모", "물놀이", "물놀이용품", "물놀이기구", "수영",
        "goggles", "swim", "swimming", "tube"
      ],
      report: {
        channels: ["서울시", "소비자24", "중앙일보", "뉴시스", "KBS", "유튜브"],
        topLead: "기관 조사에서 가장 문제로 꼽힌 건 이거예요.",
        stats: {
          rating: { kind: "agency", label: "기관 부적합 발표", detail: "서울시 · 20개 중 6개 부적합 (30%)" },
          sentiment: null,
          channelBars: [
            { label: "서울시 조사", pct: 30, detail: "20개 중 6개 부적합 · 판매 중단 요청" }
          ],
          tags: ["가소제 325.1배", "납 17.3배", "튜브 두께 미달", "작은 부품 질식", "KC 인증 대상"],
          safety: [
            { key: "kc", label: "KC 인증", state: "check", text: "KC 인증 대상 · 직구 미인증 가능", detail: "물놀이용품은 KC 인증 대상" },
            { key: "recall", label: "리콜", state: "check", text: "부적합 6개 판매 중단 요청", detail: "서울시 요청" },
            { key: "hazard", label: "유해물질", state: "issue", text: "가소제 325.1배 · 납 17.3배", detail: "물안경 지퍼백 가소제 325.1배 · 신발 납 17.3배" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "공개 자료 기준" }
          ],
          summary: "서울시가 어린이 물놀이용품 20개를 검사했더니 6개가 기준에 못 미쳤어요. 물안경 포장 비닐에서 가소제가 325.1배, 신발 장식에서 납이 17.3배 나왔고 튜브 2개는 두께도 기준보다 얇았어요. 받자마자 포장 비닐은 버리고, 36개월 미만 아이라면 버클 같은 작은 부품부터 떼어 보세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "서울시 2026년 8월 5일 안전성 검사 결과와 소비자24 공개 자료를 정리했어요.",
      hazards: [
        {
          tag: "물안경 가소제 325.1배",
          text: "어린이 물안경 1개 제품의 포장 지퍼백에서 프탈레이트계 가소제가 기준보다 최대 325.1배, 카드뮴이 3.8배 검출됐어요. 물안경 본체와 귀마개에서도 가소제가 최대 3.4배 나왔어요.",
          src: "서울시 보도자료",
          date: "2026-08-05",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354"
        },
        {
          tag: "신발 납 17.3배",
          text: "어린이 신발의 캐릭터 장식 부위에서 가소제 57.4배, 납 17.3배, 카드뮴 2.7배가 검출됐어요.",
          src: "중앙일보",
          date: "2026-08-05",
          url: "https://www.joongang.co.kr/article/25450918"
        },
        {
          tag: "튜브 두께 미달",
          text: "어린이 튜브 2개 제품의 두께가 0.22mm 이하로, 국내 기준인 0.25mm 이상에 못 미쳤어요. 얇으면 쓰다가 찢어지거나 터질 수 있어요.",
          src: "소비자24 공개 자료",
          date: "2026-08-05",
          url: "https://www.consumer.go.kr/user/bbs/consumer/461/1078/bbsDataView/5322.do"
        },
        {
          tag: "작은 부품·조임끈",
          text: "다른 물안경 1개는 밴드가 18mm 어긋나고 버클이 분리되며 작은 부품이 생겼어요(36개월 미만 질식 위험). 수영복 1개는 조임끈이 고정돼 있지 않았어요.",
          src: "서울시 보도자료",
          date: "2026-08-05",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354"
        }
      ],
      complaintTitle: "실제 구매자 불만 · 주의 신호",
      complaintNote: "이 항목은 공식 조사 결과와 언론 보도에서 확인된 내용이에요. 개별 구매자 후기 수집은 순차적으로 늘릴 예정이에요.",
      complaints: [
        {
          kind: "공식 조사 · 서울시",
          text: "물안경은 제품만이 아니라 포장 비닐(지퍼백)에서도 기준을 넘는 가소제가 나와요.",
          src: "서울시 보도자료",
          date: "2026-08-05",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354"
        },
        {
          kind: "언론 보도",
          text: "튜브 두께가 기준보다 얇아 사용 중 쉽게 찢어지거나 터질 수 있어요.",
          src: "뉴시스",
          date: "2026-08-04",
          url: "https://www.newsis.com/view/NISX20260804_0003736441"
        },
        {
          kind: "공식 조사 · 서울시",
          text: "버클이 분리되며 생긴 작은 부품은 36개월 미만 아이에게 삼킴·질식 위험이 있어요.",
          src: "서울시 보도자료",
          date: "2026-08-05",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354"
        },
        {
          kind: "공식 조사 · 서울시",
          text: "서울시는 부적합 6개 제품에 판매 중단을 요청했어요.",
          src: "서울시 보도자료",
          date: "2026-08-05",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354"
        }
      ],
      checklist: [
        "물놀이용품은 KC 인증 대상이에요. 직구 제품은 KC 인증이 없을 수 있어요.",
        "물안경은 받자마자 포장 비닐(지퍼백)을 버리고, 냄새가 강하면 쓰지 마세요.",
        "튜브는 재질이 너무 얇지 않은지(기준 0.25mm 이상), 바람을 넣었을 때 쉽게 늘어지지 않는지 확인하세요.",
        "36개월 미만 아이 물안경은 버클·작은 부품이 없는지 당겨 보세요.",
        "수영복 조임끈이 의복에 고정돼 있는지 확인하세요."
      ],
      sources: [
        { name: "서울시 — 해외직구 어린이 물놀이용품 등 안전기준 부적합 6종", url: "https://www.seoul.go.kr/news/news_report.do?nttNo=463354", date: "2026-08-05" },
        { name: "소비자24 — 서울시 해외직구제품 안전성 조사 결과", url: "https://www.consumer.go.kr/user/bbs/consumer/461/1078/bbsDataView/5322.do", date: "2026-08-05" },
        { name: "중앙일보 — 어린이 물안경 지퍼백서 유해물질 기준치 325배", url: "https://www.joongang.co.kr/article/25450918", date: "2026-08-05" },
        { name: "뉴시스 — 해외 직구 물놀이용품서 유해물질", url: "https://www.newsis.com/view/NISX20260804_0003736441", date: "2026-08-04" }
      ]
    },

    /* ────────────────────────────────────────────────────────────
     * 5. 어린이 샌들·비눗방울·모자 — 위험 (서울시 2026-06-30)
     * ──────────────────────────────────────────────────────────── */
    {
      id: "kids-summer",
      title: "알리·테무·쉬인 어린이 샌들·비눗방울·모자",
      shortTitle: "어린이 샌들·모자",
      verdict: "danger",
      verdictLabel: "위험",
      verdictLine: "21개 중 5개 부적합. 샌들 가소제 최대 284.6배, 모자 pH 8.2, 비눗방울 장난감은 깨지면 날카로워요.",
      category: "어린이 여름용품",
      scope: "해외직구 사례",
      feedDate: "2026-06-30",
      feedOrg: "서울시 · 소비자24",
      feedStat: "샌들 가소제 최대 284.6배 · 작은 부품 질식 위험 · 모자 pH 8.2",
      image: "./images/kids-summer.jpg",
      imageAlt: "린넨 천 위에 놓인 어린이 샌들과 모자, 비눗방울 장난감 대표 이미지",
      headline: "어린이 샌들 가소제 284.6배",
      alertTitle: "어린이 샌들 가소제 284.6배 · 모자 pH 8.2",
      alertSub: "서울시 · 21개 중 5개 부적합",
      videos: [
        { videoId: "_7gqh_5UT6w", title: "해외 직구 어린이 샌들 유해물질 284배 초과 검출", channel: "YTN", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=_7gqh_5UT6w" },
        { videoId: "jgKv_UGtaOI", title: "해외직구서 산 어린이 샌들…\"유해물질 284배 초과\"", channel: "연합뉴스TV", kind: "뉴스 보도", url: "https://www.youtube.com/watch?v=jgKv_UGtaOI" }
      ],
      keywords: [
        "샌들", "비눗방울", "비눗방울장난감", "모자", "여름샌들", "여름용신발", "여름용신발",
        "sandal", "sandals", "bubble", "hat", "kidssandals"
      ],
      report: {
        channels: ["서울시", "소비자24", "경기일보", "연합뉴스TV", "YTN", "유튜브"],
        topLead: "기관 조사에서 가장 문제로 꼽힌 건 이거예요.",
        stats: {
          rating: { kind: "agency", label: "기관 부적합 발표", detail: "서울시 · 21개 중 5개 부적합 (24%)" },
          sentiment: null,
          channelBars: [
            { label: "서울시 조사", pct: 24, detail: "21개 중 5개 부적합" }
          ],
          tags: ["가소제 284.6배", "pH 8.2", "작은 부품 질식", "날카로운 파손", "KC 표시 확인"],
          safety: [
            { key: "kc", label: "KC 인증", state: "check", text: "KC 표시 확인 필요", detail: "샌들·장난감 KC 인증 표시 확인" },
            { key: "recall", label: "리콜", state: "none", text: "확인된 자료 없음", detail: "공개 자료 기준" },
            { key: "hazard", label: "유해물질", state: "issue", text: "가소제 284.6배 · pH 8.2", detail: "샌들 가소제 최대 284.6배 · 모자 pH 8.2" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "공개 자료 기준" }
          ],
          summary: "서울시가 어린이 여름용품 21개를 검사했더니 5개가 부적합이었어요. 샌들 소재·깔창에서 가소제가 최대 284.6배, 모자에서는 pH 8.2가 나왔고 비눗방울 장난감은 떨어뜨리면 날카롭게 깨졌어요. 새 신발은 냄새와 KC 표시부터 확인하고, 깨진 장난감은 바로 버리세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "서울시 2026년 6월 30일 안전성 검사 결과와 소비자24 공개 자료를 정리했어요.",
      hazards: [
        {
          tag: "샌들 가소제 284.6배",
          text: "어린이 샌들 2개 제품의 메인 소재와 깔창 가죽에서 프탈레이트계 가소제가 기준보다 최대 284.6배 검출됐어요.",
          src: "경기일보",
          date: "2026-06-30",
          url: "https://www.kyeonggi.com/article/20260630580015"
        },
        {
          tag: "작은 부품 질식",
          text: "테무에서 판매된 어린이 신발 1개 제품에는 36개월 미만 어린이 제품에 쓰면 안 되는 작은 부품이 8개나 들어 있었어요.",
          src: "소비자24 공개 자료",
          date: "2026-06-30",
          url: "https://www.consumer.go.kr/user/bbs/consumer/461/1078/bbsDataView/5209.do"
        },
        {
          tag: "비눗방울 장난감 파손",
          text: "비눗방울 장난감 1개는 떨어뜨리면 뿔 주변이 깨지며 날카로운 끝이 생겨 찔림 사고 위험이 있어요.",
          src: "서울시 보도자료",
          date: "2026-06-30",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=460624"
        },
        {
          tag: "모자 pH 8.2",
          text: "어린이 모자 1개 제품은 겉감 pH가 8.2로 기준(4.0~7.5)을 벗어나 피부 자극과 알레르기 피부염을 일으킬 수 있어요.",
          src: "서울시 보도자료",
          date: "2026-06-30",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=460624"
        }
      ],
      complaintTitle: "실제 구매자 불만 · 주의 신호",
      complaintNote: "이 항목은 공식 조사 결과와 언론 보도에서 확인된 내용이에요. 개별 구매자 후기 수집은 순차적으로 늘릴 예정이에요.",
      complaints: [
        {
          kind: "언론 보도",
          text: "샌들 메인 소재에서 나온 가소제 성분 DEHP는 인체발암가능물질(2B등급)이에요.",
          src: "경기일보",
          date: "2026-06-30",
          url: "https://www.kyeonggi.com/article/20260630580015"
        },
        {
          kind: "언론 보도",
          text: "신발에 들어 있던 작은 부품은 아이가 삼키면 질식 사고로 이어질 수 있어요.",
          src: "연합뉴스TV",
          date: "2026-06-30",
          url: "https://www.yonhapnewstv.co.kr/news/AKR20260630093121ZPl"
        },
        {
          kind: "공식 조사 · 서울시",
          text: "비눗방울 장난감은 낙하 시험 뒤 파손돼 날카로운 끝이 생겼어요.",
          src: "서울시 보도자료",
          date: "2026-06-30",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=460624"
        },
        {
          kind: "공식 조사 · 서울시",
          text: "모자 겉감 pH가 8.2로 기준을 벗어나, 땀을 흘리며 계속 닿으면 피부염이 생길 수 있어요.",
          src: "서울시 보도자료",
          date: "2026-06-30",
          url: "https://www.seoul.go.kr/news/news_report.do?nttNo=460624"
        }
      ],
      checklist: [
        "샌들은 냄새가 강하지 않고 KC 인증 표시가 있는지 보세요.",
        "36개월 미만 아이 신발·장난감은 작은 장식을 당겨 보아 떨어지지 않는지 확인하세요.",
        "비눗방울 장난감은 떨어뜨린 뒤 깨진 곳이 없는지 확인하고, 깨지면 바로 버리세요.",
        "모자는 받은 뒤 겉감 냄새·촉감을 확인하고, 세탁한 뒤 아이에게 쓰이세요.",
        "여름 신발은 깔창 가죽이 흐물거리거나 색이 번지지 않는지 보세요."
      ],
      sources: [
        { name: "서울시 — 해외직구 어린이 샌들서 가소제 기준치 285배 초과", url: "https://www.seoul.go.kr/news/news_report.do?nttNo=460624", date: "2026-06-30" },
        { name: "소비자24 — 서울시 해외직구제품 안전성 조사 결과", url: "https://www.consumer.go.kr/user/bbs/consumer/461/1078/bbsDataView/5209.do", date: "2026-06-30" },
        { name: "경기일보 — 어린이 샌들서 발암 가능 물질 기준치 최대 284배", url: "https://www.kyeonggi.com/article/20260630580015", date: "2026-06-30" },
        { name: "연합뉴스TV — 어린이 샌들·완구서 유해 물질 검출", url: "https://www.yonhapnewstv.co.kr/news/AKR20260630093121ZPl", date: "2026-06-30" }
      ]
    },

    /* ────────────────────────────────────────────────────────────
     * 6. 테무 7,000원대 초소형 차량용 무선 청소기 (AS-228급) — 주의
     * ──────────────────────────────────────────────────────────── */
    {
      id: "temu-as228",
      title: "테무 7,000원대 초소형 차량용 무선 청소기 (AS-228급)",
      shortTitle: "테무 7천원 청소기",
      verdict: "caution",
      verdictLabel: "주의",
      verdictLine: "값에 비하면 보조용으로 쓸 만하지만, 부속이 쉽게 빠지고 내부 모터가 설명과 다르다는 분해 리뷰가 있어 큰 기대는 어려워요.",
      category: "차량·미니 청소기",
      scope: "해외직구 사례",
      feedDate: "2026-08-29",
      feedOrg: "언론 체험기·분해 리뷰",
      feedStat: "7,000원대 초소형 · 글로브박스에 쏙 · 부속 헐거움 · 모터 기대 이하",
      image: "./images/temu-as228.jpg",
      imageAlt: "리모컨 옆에 세워 둔 초소형 검정 무선 청소기 대표 이미지",
      headline: "7,000원 청소기, 값어치는 할까?",
      alertTitle: "테무 7,000원대 초소형 청소기, 부속 헐거움·모터 기대 이하",
      alertSub: "한 손에 들어오는 보조용 · 매트 깊은 먼지는 한계 · 부속 빠짐",
      videos: [
        { videoId: "t4T56sxis8k", title: "테무 깡 휴대용 무선 청소기 내부 구조 분해 확인", channel: "처음처럼 DS5WIS", kind: "분해 리뷰", url: "https://www.youtube.com/watch?v=t4T56sxis8k" }
      ],
      keywords: [
        "as-228", "as228", "as228급", "테무청소기", "테무미니청소기", "초소형청소기", "7000원청소기",
        "7천원청소기", "7000원대청소기", "디에스가추몰", "차량용무선청소기", "테무vacuum", "temuvacuum"
      ],
      report: {
        channels: ["이데일리", "유튜브"],
        topLead: "직접 써 본 기자와 분해 리뷰가 짚은 건 이거예요.",
        stats: {
          rating: { kind: "none", label: "별점 미확보", detail: "언론 체험기·분해 리뷰 기준" },
          sentiment: null,
          channelBars: [],
          tags: ["부속 헐거움", "모터 기대 이하", "강한 흡입력 한계", "출력 표기 없음"],
          safety: [
            { key: "kc", label: "KC 인증", state: "none", text: "확인된 자료 없음", detail: "공개된 인증 자료 없음 · 받은 제품 표시 직접 확인" },
            { key: "recall", label: "리콜", state: "none", text: "확인된 자료 없음", detail: "공개 자료 기준" },
            { key: "hazard", label: "유해물질", state: "none", text: "공개 검사 자료 없음", detail: "공개 자료 기준" },
            { key: "as", label: "A/S 보증", state: "none", text: "확인된 정보 없음", detail: "해외직구 · 공개 자료 기준" }
          ],
          summary: "7,000원대 가격에 한 손에 들어오는 작은 청소기예요. 기자 체험기에서는 차 시트와 책상 틈의 과자 부스러기는 거뜬했지만, 매트 깊숙이 박힌 모래나 무거운 이물질까지 빨아들이는 강력한 흡입력은 기대하기 어렵다고 짚었어요. 유튜브 분해 리뷰에서는 노즐 부속이 헐거워 빠질 수 있고, 상세 이미지와 달리 내부 모터는 큰 기대를 하기 어렵다고 봤어요. 받으면 C타입 충전 단자와 모델명(AS-228)부터 확인하고, 보조용으로만 쓰세요."
        }
      },
      hazardTitle: "공공 유해성·KC·과장 스펙",
      hazardNote: "언론 체험기와 유튜브 분해 리뷰에서 확인된 내용을 정리했어요.",
      hazards: [
        {
          tag: "강한 흡입력 한계",
          text: "차 시트의 먼지와 과자 부스러기는 잘 빨아들였지만, 매트 깊숙이 박힌 모래나 무거운 이물질까지 빨아들이는 강력한 청소기를 기대하면 부족할 수 있다고 짚었어요. 엄청난 흡입력보다 꺼내 쓰기 쉽다는 점이 장점이라고 했어요.",
          src: "이데일리",
          date: "2026-08-29",
          url: "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01843366645552240"
        },
        {
          tag: "부속 헐거움",
          text: "분해 리뷰에서 송풍 노즐 같은 부속을 끼워 쓰다 보면 빠질 수 있다고 짚었어요. 앞쪽에 솔을 달았을 때도 헐거워 빠질 수 있다고 했어요.",
          src: "유튜브 분해 리뷰",
          date: "2024-05-31",
          url: "https://www.youtube.com/watch?v=t4T56sxis8k"
        },
        {
          tag: "모터·표기",
          text: "상세 이미지에 모터 그림이 있지만, 내부를 열어 보니 다른 모터라 “너무 큰 기대는 안 하셔도 될 것 같다”고 했어요. 120W 표기는 제품에 표시가 없다고 짚었어요.",
          src: "유튜브 분해 리뷰",
          date: "2024-05-31",
          url: "https://www.youtube.com/watch?v=t4T56sxis8k"
        }
      ],
      complaintTitle: "실제 구매자 불만",
      complaintNote: "사용자 후기 기반 요약이에요. 개별 후기의 표현은 원문에서 직접 확인하세요.",
      complaints: [
        {
          kind: "기자 체험기",
          text: "매트 깊숙이 박힌 모래나 무거운 이물질은 못 빨아들여요. 강한 흡입력보다 꺼내 쓰기 쉬운 게 장점이에요.",
          src: "이데일리 기자 체험기",
          date: "2026-08-29",
          url: "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01843366645552240"
        },
        {
          kind: "분해 리뷰 · 유튜브",
          text: "송풍 노즐이 헐거워 쓰다 보면 빠질 수 있어요.",
          src: "유튜브 분해 리뷰",
          date: "2024-05-31",
          url: "https://www.youtube.com/watch?v=t4T56sxis8k"
        },
        {
          kind: "분해 리뷰 · 유튜브",
          text: "내부를 열어 보니 상세 이미지에 그려진 모터와 달라, 큰 기대는 하지 않는 게 좋다고 했어요.",
          src: "유튜브 분해 리뷰",
          date: "2024-05-31",
          url: "https://www.youtube.com/watch?v=t4T56sxis8k"
        }
      ],
      checklist: [
        "용도를 정하세요 — 차 시트·책상 틈의 가벼운 먼지·부스러기용이에요. 카펫 깊은 먼지나 대청소용이 아니에요.",
        "한 손에 들어오는 작은 크기예요. 글로브박스에 넣어 두기 좋지만, 바닥 전체 청소용은 아니에요.",
        "받으면 충전 단자가 C타입인지, 모델명(AS-228) 표시가 맞는지 확인하세요.",
        "고장을 감안할 수 있는 7,000원대 가격으로만 사세요. 실패해도 크게 아깝지 않은 가격으로 보라는 기자 체험기 기준이에요.",
        "송풍 노즐이 헐거워 빠질 수 있으니, 끼웠을 때 잘 고정되는지 확인하세요."
      ],
      sources: [
        { name: "이데일리 — 7000원이라 기대 안했는데… 테무 청소기 써보니", url: "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01843366645552240", date: "2026-08-29" }
      ]
    }
  ]
};
