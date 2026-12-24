/* 다모아잡 쇼룸 — 다모아 스튜디오 현황
   수치 원본: assets/data/store_stats.json
   - 방문·누적 방문: 스마트스토어 공개 페이지 상단 카운터(오늘/전체)
   - 유입·클릭·결제/주문·판매금액: 스마트스토어센터 데이터분석(요약·방문 리포트)
   증감은 history[] 의 마지막 행(현재)과 그 앞 행(전일 기준)을 비교해 자동 계산한다.
   행에 delta{} 가 있으면 그 값을 우선 쓴다.
   파일을 못 읽는 환경(오프라인·file://)에서는 아래 FALLBACK 값을 쓴다. */
(function () {
  "use strict";

  var DATA_URL = "assets/data/store_stats.json";

  /* JSON을 못 읽을 때만 쓰는 사본 — 2026-12-25 00:42 (오늘 보고서 00:19·공개 카운터) 기준 */
  var FALLBACK = {
  "_readme": "다모아잡 쇼룸 스토어 현황 데이터. history[] 는 날짜별 스냅샷이며 마지막 행이 현재 값, 그 앞 행이 증감 기준(전일)이다. 6시간 자동 동기화는 오늘 날짜 행을 새 값으로 덮어쓰고(없으면 추가), 지난 날짜 행은 지우지 않는다. 값이 확인되지 않은 항목은 null 로 두면 화면에 '—'(비교 기준 없음)로 표시된다. visitors·cumulativeVisitors 는 스마트스토어 공개 페이지 상단 카운터(오늘/전체), inflow·clicks·orders·revenue 는 스마트스토어센터 데이터분석(방문 리포트·요약 리포트) 값이다. clicks 는 상품 클릭이 집계된 값이 없으면 0 이 아니라 null 로 둔다. products{}는 상품별(코드 S1·S2) 수치로, 스마트스토어센터 데이터분석(방문 리포트·판매 리포트 분석 기준: 상품)에서 상품별로 제공되는 방문수(visits)·상품결제건수(orders)·판매금액(총, revenue)·구매전환율(conversion)·환불건수(refunds)만 담는다. 상품별 조회수(views)·클릭수(clicks)는 센터에 없어 null이다. 증감은 products[코드].history[] 마지막 두 행을 store.js가 비교해 계산한다.",
  "updatedAtKst": "2026-12-25 00:42 (오늘 보고서 00:19·공개 카운터)",
  "sourceLabel": "스마트스토어센터 데이터분석 · 공개 스토어 카운터",
  "store": {
    "name": "다모아 스튜디오",
    "handle": "damoastudio",
    "url": "https://smartstore.naver.com/damoastudio",
    "sellerUrl": "https://sell.smartstore.naver.com/",
    "products": 5,
    "status": "입점·KYC 심사완료(정산 가능)"
  },
  "sellerCenter": {
    "date": "2026-12-23",
    "visits": 0,
    "orders": 0,
    "revenue": 0,
    "range30Visits": 7,
    "note": "12/23 확정 방문 리포트(상품 기준, 00:42 조회) 방문 0·결제 0·판매 0원. 30일(11/24~12/23) 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0)·상품결제 0·구매전환율 0.0%·판매 0원. 판매 리포트 30일(11/24~12/23) 판매 0원·결제 0건·환불 0. 12/25 오늘 보고서(업데이트 00:19·00:00 데이터까지) 방문 0·결제 0·판매 0원. 공개 카운터 오늘 1·전체 27 (00:38). 대시보드(00:36) 신규주문·문의·리뷰 0, 판매중 상품 5, 품절 0, 검토 필요 2건(12.18 15:51 기준), 미확인 알림 3건, 스마트스토어 광고 등록 캠페인 없음·광고비 0원"
  },
  "history": [
    {
      "date": "2026-12-16",
      "visitors": null,
      "cumulativeVisitors": 1,
      "inflow": 0,
      "clicks": null,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-17 09:14 (판매자센터 1일·30일 조회)",
      "note": "12/16 누적 방문 1은 12/17 공개 카운터(오늘 2 · 전체 3)에서 역산한 값 — 개점일 방문 1회"
    },
    {
      "date": "2026-12-17",
      "visitors": 8,
      "cumulativeVisitors": 9,
      "inflow": 3,
      "clicks": null,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-18 07:24 (12/17 확정 방문 리포트)",
      "note": "12/17 공개 카운터 오늘 8·전체 9(스토어 홈 방문). 12/17 확정 방문 리포트(상품 기준) 방문 3 — 영수증톡톡 2·사주키트 1(부동산·네일·헤어 0) · 결제 0건. 12/17 21:17 '오늘 보고서'의 방문 1건은 21시 이후 2건이 더해진 중간 집계라 확정치 3으로 대조함"
    },
    {
      "date": "2026-12-18",
      "visitors": 4,
      "cumulativeVisitors": 13,
      "inflow": 4,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-19 06:57 (12/18 방문 리포트·공개 카운터)",
      "note": "12/18 공개 카운터 오늘 4·전체 13(스토어 홈 방문, 09:52 오늘 3·전체 12 대비 +1). 12/18 방문 리포트(상품 기준): 방문 4 — 네일 13959192898 3·헤어 13959203189 1(사주·부동산·영수증톡톡 0), 상품결제 0건·구매전환율 0.0%·판매금액 0원. 12/18 12:53 '오늘 보고서'(12:00 데이터까지)의 방문 0건은 중간 집계라 방문 리포트 4로 정정. 판매 리포트 12/18분은 09:30 갱신 전이라 12/17까지 확인(결제 0). 판매중 상품 5, 신규주문·문의·리뷰 0"
    },
    {
      "date": "2026-12-19",
      "visitors": 2,
      "cumulativeVisitors": 15,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16·공개 카운터)",
      "note": "12/19 공개 카운터 오늘 2·전체 15 (10:25·13:25·20:50 대비 변동 없음; 06:57 오늘 1·전체 14 → +1). 판매자센터 '오늘 보고서'(업데이트 22:16·22:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 12/18 확정 방문 리포트(상품 기준) 방문 4(네일 3·헤어 1) 그대로. 판매중 상품 5, 신규주문·문의(톡톡/주문/상품Q&A/고객센터)·리뷰 0"
    },
    {
      "date": "2026-12-20",
      "visitors": 2,
      "cumulativeVisitors": 17,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17·공개 카운터)",
      "note": "12/20 공개 카운터 오늘 2·전체 17 (07:24 오늘 1·전체 16 → 10:23 +1·+1, 13:20·16:22·19:22·22:41 재확인 변동 없음). 판매자센터 '오늘 보고서'(업데이트 22:17·22:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 1일·상품 기준 12/19 확정(09:30 업데이트) 방문 0·결제 0·판매 0원 — 30일(11/20~12/19) 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0). 판매 리포트 30일(11/20~12/19) 판매 0원·결제 0건·환불 0. 대시보드 신규주문·문의(톡톡/주문/상품Q&A/고객센터)·리뷰 0, 판매중 상품 5, 검토 필요 상품 2건(12.18 15:51 기준), 미확인 알림 2건"
    },
    {
      "date": "2026-12-21",
      "visitors": 2,
      "cumulativeVisitors": 19,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17·공개 카운터)",
      "note": "12/21 공개 카운터 오늘 2·전체 19 (04:31·07:24 오늘 1·전체 18 → 10:22 +1·+1, 13:22·16:22·19:25·22:25 재확인 변동 없음). 판매자센터 '오늘 보고서'(업데이트 22:17·22:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 1일·상품 기준 12/20 확정(09:30 업데이트) 방문 0·결제 0·판매 0원 — 30일(11/21~12/20) 방문 7 그대로. 판매 리포트 30일(11/21~12/20) 판매 0원·결제 0건·환불 0. 대시보드 신규주문·문의(톡톡/주문/상품Q&A/고객센터)·리뷰 0, 판매중 상품 5, 검토 필요 상품 2건(12.18 15:51 기준), 미확인 알림 2건 (22:25 기준)"
    },
    {
      "date": "2026-12-22",
      "visitors": 2,
      "cumulativeVisitors": 21,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17·공개 카운터)",
      "note": "12/22 공개 카운터 오늘 2·전체 21 (07:22 오늘 1·전체 20 → 16:20 +1·+1, 19:35·22:25 재확인 변동 없음). 판매자센터 '오늘 보고서'(업데이트 22:17·22:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 30일(11/22~12/21)·상품 기준 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0)·상품결제 0·구매전환율 0.0%·판매 0원. 1일·상품 기준 12/21 확정(09:30 업데이트) 방문 0·결제 0·판매 0원. 판매 리포트 30일 판매 0원·결제 0건·환불 0. 대시보드 신규주문·문의(톡톡/주문/상품Q&A/고객센터)·리뷰 0, 판매중 상품 5, 검토 필요 상품 2건(12.18 15:51 기준), 미확인 알림 3건 (22:23 기준 — 판매도움 팁 프로모션 1건 그대로, 주문·문의 알림 0)"
    },
    {
      "date": "2026-12-23",
      "visitors": 3,
      "cumulativeVisitors": 24,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17·공개 카운터)",
      "note": "12/23 공개 카운터 오늘 3·전체 24 (13:20 확인, 10:25 오늘 3·전체 24 그대로 → 변동 없음). 판매자센터 '오늘 보고서'(업데이트 13:17·13:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 1일·상품 기준 12/22 확정 방문 0·결제 0·판매 0원 — 30일(11/23~12/22) 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0). 판매 리포트 30일(11/23~12/22) 판매 0원·결제 0건·환불 0. 대시보드 신규주문·문의(톡톡/주문/상품Q&A/고객센터)·리뷰 0, 판매중 5, 검토 필요 2건(12.18 15:51 기준), 미확인 알림 3건 (13:20 기준 — 판매도움 팁 슈퍼단골 프로모션 1건 그대로, 주문·문의 알림 0)"
    },
    {
      "date": "2026-12-24",
      "visitors": 2,
      "cumulativeVisitors": 26,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-24 18:40 (오늘 보고서 18:16·공개 카운터)",
      "note": "12/24 공개 카운터 오늘 2·전체 26 (18:34 확인, 12:40 오늘 2·전체 26 그대로 → 변동 없음). 판매자센터 '오늘 보고서'(업데이트 18:16·18:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 1일·상품 기준 12/23 확정 방문 0·결제 0·판매 0원 — 30일(11/24~12/23) 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0)·상품결제 0·구매전환율 0.0%·판매 0원. 판매 리포트 30일(11/24~12/23) 판매 0원·결제 0건·환불 0. 대시보드(18:36) 신규주문·문의(톡톡/주문고객/상품Q&A/고객센터)·리뷰 0, 판매중 5, 품절 0, 검토 필요 2건(12.18 15:51 기준), 미확인 알림 3건 그대로. 스마트스토어 광고 등록 캠페인 없음·광고비 0원."
    },
    {
      "date": "2026-12-25",
      "visitors": 1,
      "cumulativeVisitors": 27,
      "inflow": 0,
      "orders": 0,
      "revenue": 0,
      "capturedAtKst": "2026-12-25 00:42 (오늘 보고서 00:19·공개 카운터)",
      "note": "12/25 공개 카운터 오늘 1·전체 27 (00:38 확인, 12/24 18:34 오늘 2·전체 26 → +1·+1). 판매자센터 '오늘 보고서'(업데이트 00:19·00:00 데이터까지) 판매금액 0원·방문수 0건·상품결제 0건·구매전환율 —. 방문 리포트 30일(11/24~12/23) 방문 7 그대로(네일 3·영수증톡톡 2·사주 1·헤어 1, 부동산 0)·상품결제 0·구매전환율 0.0%·판매 0원. 판매 리포트 30일(11/24~12/23) 판매 0원·결제 0건·환불 0. 대시보드(00:36) 신규주문·문의(톡톡/주문고객/상품Q&A/고객센터)·리뷰 0, 판매중 5, 품절 0, 검토 필요 2건(12.18 15:51 기준), 미확인 알림 3건 그대로. 스마트스토어 광고 등록 캠페인 없음·광고비 0원."
    }
  ],
  "products": {
    "_readme": "스마트스토어센터 데이터분석(방문 리포트·판매 리포트 분석 기준: 상품) 기준. 방문수=상품 상세 페이지 방문수, 결제=상품결제건수, 매출=판매금액(총), 전환율=구매전환율(%). 상품별 조회수(노출)·클릭수는 스마트스토어센터에서 제공하지 않아 views·clicks 는 null 이며 화면에서 '—'로 표시된다. 조회기간 내 방문·판매가 없는 상품은 리포트에 행이 없으므로 0으로 기록한다.",
    "S1": {
      "no": "S1",
      "history": [
        {
          "date": "2026-12-16",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-17 09:31"
        },
        {
          "date": "2026-12-17",
          "visits": 1,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-17 21:17"
        },
        {
          "date": "2026-12-18",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 10:25 (12/18 확정 방문 리포트)"
        },
        {
          "date": "2026-12-19",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16)"
        },
        {
          "date": "2026-12-20",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-21",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-22",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-23",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17)"
        },
        {
          "date": "2026-12-24",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-24 18:40 (30일 상품 리포트 확인)"
        },
        {
          "date": "2026-12-25",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-25 00:42 (30일 상품 리포트 확인)"
        }
      ],
      "productNo": "13951665932",
      "title": "2027 정미년 맞춤 사주·신년운세 리포트 키트",
      "url": "https://smartstore.naver.com/damoastudio/products/13951665932"
    },
    "S2": {
      "no": "S2",
      "history": [
        {
          "date": "2026-12-16",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-17 09:31"
        },
        {
          "date": "2026-12-17",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-17 21:17"
        },
        {
          "date": "2026-12-18",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 10:25 (12/18 확정 방문 리포트)"
        },
        {
          "date": "2026-12-19",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16)"
        },
        {
          "date": "2026-12-20",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-21",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-22",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-23",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17)"
        },
        {
          "date": "2026-12-24",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-24 18:40 (30일 상품 리포트 확인)"
        },
        {
          "date": "2026-12-25",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-25 00:42 (30일 상품 리포트 확인)"
        }
      ],
      "productNo": "13951672505",
      "title": "2027 부동산·세무·청약 실전 계산 키트",
      "url": "https://smartstore.naver.com/damoastudio/products/13951672505"
    },
    "S3": {
      "no": "S3",
      "history": [
        {
          "date": "2026-12-17",
          "visits": 2,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-18 07:24 (12/17 확정 방문 리포트)"
        },
        {
          "date": "2026-12-18",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 10:25 (12/18 확정 방문 리포트)"
        },
        {
          "date": "2026-12-19",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16)"
        },
        {
          "date": "2026-12-20",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-21",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-22",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-23",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17)"
        },
        {
          "date": "2026-12-24",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-24 18:40 (30일 상품 리포트 확인)"
        },
        {
          "date": "2026-12-25",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-25 00:42 (30일 상품 리포트 확인)"
        }
      ],
      "productNo": "13956773272",
      "title": "영수증 자동 정리 웹앱 영수증톡톡",
      "url": "https://smartstore.naver.com/damoastudio/products/13956773272"
    },
    "S4": {
      "no": "S4",
      "history": [
        {
          "date": "2026-12-18",
          "visits": 3,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 10:25 (12/18 확정 방문 리포트)"
        },
        {
          "date": "2026-12-19",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16)"
        },
        {
          "date": "2026-12-20",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-21",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-22",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-23",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17)"
        },
        {
          "date": "2026-12-24",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-24 18:40 (30일 상품 리포트 확인)"
        },
        {
          "date": "2026-12-25",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-25 00:42 (30일 상품 리포트 확인)"
        }
      ],
      "productNo": "13959192898",
      "title": "밤순이 네일샵 AI 네일 시연 예약관리 고객관리 프로그램 웹앱 1매장 라이선스",
      "url": "https://smartstore.naver.com/damoastudio/products/13959192898"
    },
    "S5": {
      "no": "S5",
      "history": [
        {
          "date": "2026-12-18",
          "visits": 1,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 10:25 (12/18 확정 방문 리포트)"
        },
        {
          "date": "2026-12-19",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-19 22:22 (오늘 보고서 22:16)"
        },
        {
          "date": "2026-12-20",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-20 22:45 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-21",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-21 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-22",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-22 22:25 (오늘 보고서 22:17)"
        },
        {
          "date": "2026-12-23",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-23 13:27 (오늘 보고서 13:17)"
        },
        {
          "date": "2026-12-24",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-24 18:40 (30일 상품 리포트 확인)"
        },
        {
          "date": "2026-12-25",
          "visits": 0,
          "orders": 0,
          "revenue": 0,
          "refunds": 0,
          "conversion": null,
          "views": null,
          "clicks": null,
          "capturedAtKst": "2026-12-25 00:42 (30일 상품 리포트 확인)"
        }
      ],
      "productNo": "13959203189",
      "title": "밤순이 미용실 헤어샵 AI 헤어 시연 예약관리 고객관리 프로그램 웹앱 1매장 라이선스",
      "url": "https://smartstore.naver.com/damoastudio/products/13959203189"
    }
  }
};
    /* 화면 순서 — 오늘 방문 / 누적 방문 / 유입·클릭 / 결제·주문 (유튜브 카드와 같은 4칸) */
  var TILES = [
    { key: "visitors", label: "오늘 방문", unit: "명", note: "공개 스토어 카운터" },
    { key: "cumulativeVisitors", label: "누적 방문", unit: "명", note: "개점 이후 누적" },
    { key: "inflow", label: "유입 · 클릭", unit: "건", note: "경로 유입 기준" },    { key: "orders", label: "결제 · 주문", unit: "건", note: "" }
  ];

  /* 상품 카드 안 수치 — 스마트스토어센터 '방문 리포트·판매 리포트 > 분석 기준: 상품'에서
     실제로 제공되는 항목만 쓴다. 상품별 조회수(노출)·클릭수는 센터에 없어 넣지 않는다. */
  var PRODUCT_TILES = [
    { key: "visits", label: "방문", unit: "건" },
    { key: "orders", label: "결제", unit: "건" },
    { key: "revenue", label: "매출", unit: "원" },
    { key: "conversion", label: "전환율", unit: "%", dec: true }
  ];

  function fmt(n, dec) {
    if (n === null || n === undefined || n === "" || isNaN(n)) return "—";
    if (dec) return (Math.round(n * 10) / 10).toFixed(1);
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function num(n) {
    if (n === null || n === undefined || n === "" || isNaN(n)) return "—";
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function deltaHTML(d, dec) {
    if (d === null || d === undefined || d === "" || isNaN(d)) {
      return '<span class="st-delta is-na" title="전일 비교 기준 없음">—</span>';
    }
    if (dec) {
      var dn = Math.round(d * 10) / 10;
      if (dn > 0) return '<span class="st-delta is-up" title="전일 대비 ' + esc(fmt(dn, true)) + 'p 증가">▲ +' + esc(fmt(dn, true)) + "p</span>";
      if (dn < 0) return '<span class="st-delta is-down" title="전일 대비 ' + esc(fmt(Math.abs(dn), true)) + 'p 감소">▼ -' + esc(fmt(Math.abs(dn), true)) + "p</span>";
      return '<span class="st-delta is-flat" title="전일 대비 변동 없음">— 0</span>';
    }
    var n = Math.round(d);
    if (n > 0) {
      return '<span class="st-delta is-up" title="전일 대비 ' + esc(num(n)) + ' 증가">▲ +' + esc(num(n)) + "</span>";
    }
    if (n < 0) {
      return '<span class="st-delta is-down" title="전일 대비 ' + esc(num(Math.abs(n))) + ' 감소">▼ -' + esc(num(Math.abs(n))) + "</span>";
    }
    return '<span class="st-delta is-flat" title="전일 대비 변동 없음">— 0</span>';
  }

  /* 현재 행 값 − 전일 행 값 (행에 delta 가 있으면 그 값 우선) */
  function deltaOf(cur, prev, key) {
    if (cur && cur.delta && typeof cur.delta[key] === "number") return cur.delta[key];
    if (!cur || !prev) return null;
    var a = cur[key], b = prev[key];
    if (typeof a !== "number" || typeof b !== "number") return null;
    return a - b;
  }

  function productTileHTML(t, cur, prev) {
    var raw = cur ? cur[t.key] : null;
    var isNum = typeof raw === "number";
    var val = isNum ? fmt(raw, t.dec) : "—";
    return (
      '<span class="stp-stat">' +
      '<span class="stp-k">' + esc(t.label) + "</span>" +
      '<span class="stp-v">' + esc(val) +
      (isNum ? '<span class="stp-u">' + esc(t.unit) + "</span>" : "") +
      "</span>" +
      deltaHTML(deltaOf(cur, prev, t.key), t.dec) +
      "</span>"
    );
  }

  function renderProducts(d) {
    var boxes = document.querySelectorAll("[data-store-code]");
    if (!boxes.length) return;
    var products = d.products || {};
    Array.prototype.forEach.call(boxes, function (box) {
      var code = box.getAttribute("data-store-code");
      var p = products[code];
      var hist = p && p.history ? p.history.slice().sort(function (a, b) {
        return String(a.date) < String(b.date) ? -1 : 1;
      }) : [];
      if (!hist.length) { box.hidden = true; return; }
      var cur = hist[hist.length - 1];
      var prev = hist.length > 1 ? hist[hist.length - 2] : null;
      var stamp = cur.capturedAtKst || d.updatedAtKst || cur.date || "";
      var sub = "기준 " + stamp + " · 상품별 방문·판매 리포트";
      if (prev && prev.date) sub += " · 증감 " + String(prev.date).slice(5).replace("-", "/") + " 대비";
      box.innerHTML =
        '<div class="stp-head">' +
          '<span class="stp-title">' + esc(p.no || code) + " 상품 실적</span>" +
          '<span class="stp-sub">' + esc(sub) + "</span>" +
        "</div>" +
        '<div class="stp-grid">' + PRODUCT_TILES.map(function (t) { return productTileHTML(t, cur, prev); }).join("") + "</div>" +
        '<p class="stp-note">방문=상품 상세 방문수 · 매출=판매금액(총) · 상품별 조회수·클릭수는 스마트스토어센터 미제공</p>';
      box.hidden = false;
      box.setAttribute("data-ready", "1");
    });
  }

  function tileHTML(t, cur, prev) {
    var raw = cur ? cur[t.key] : null;
    var note = t.note;
    if (t.key === "orders") {
      note = "매출 " + num(cur ? cur.revenue : null) + "원";
    } else if (t.key === "inflow") {
      note = typeof (cur && cur.clicks) === "number"
        ? "경로 유입 · 클릭 " + num(cur.clicks) + "건"
        : "경로 유입 기준 · 클릭 미집계";
    }
    return (
      '<span class="st-tile">' +
      '<span class="st-k">' + esc(t.label) + "</span>" +
      '<span class="st-v">' + esc(num(raw)) +
      (typeof raw === "number" ? '<span class="st-u">' + esc(t.unit) + "</span>" : "") +
      "</span>" +
      deltaHTML(deltaOf(cur, prev, t.key)) +
      (note ? '<span class="st-tile-note">' + esc(note) + "</span>" : "") +
      "</span>"
    );
  }

  function render(d) {
    var box = document.getElementById("storeStats");
    if (!box) return;

    var hist = (d.history || []).slice().sort(function (a, b) {
      return String(a.date) < String(b.date) ? -1 : 1;
    });
    var cur = hist.length ? hist[hist.length - 1] : null;
    var prev = hist.length > 1 ? hist[hist.length - 2] : null;
    var store = d.store || {};

    var badge = store.products ? "상품 " + num(store.products) : "SMARTSTORE";
    var stampAt = (cur && cur.capturedAtKst) || d.updatedAtKst || "";
    var stamp = "기준 " + stampAt + " · " + (d.sourceLabel || "스마트스토어센터");
    if (prev && prev.date) stamp += " · 증감 " + String(prev.date).slice(5).replace("-", "/") + " 대비";

    var sc = d.sellerCenter || {};
    var foot = sc.date
      ? "판매자센터 방문 리포트 " + sc.date.slice(5).replace("-", "/") + " — 방문 " + num(sc.visits) +
        "건 · 결제 " + num(sc.orders) + "건 · 판매 " + num(sc.revenue) + "원" + (sc.note ? " (" + sc.note + ")" : "")
      : "공개 카운터 값은 스마트스토어 페이지 표시값 그대로입니다.";

    box.innerHTML =
      '<div class="st-head">' +
        '<div class="st-head-txt">' +
          '<span class="st-title">' + esc(store.name || "다모아 스튜디오") + " 현황</span>" +
          '<span class="st-sub" id="stStamp">' + esc(stamp) + "</span>" +
        "</div>" +
        '<span class="st-badge">' + esc(badge) + "</span>" +
      "</div>" +
      '<div class="st-grid" id="stTiles">' + TILES.map(function (t) { return tileHTML(t, cur, prev); }).join("") + "</div>" +
      '<p class="st-foot">' + esc(foot) + "</p>" +
      '<div class="st-links">' +
        '<a class="st-link" href="' + esc(store.url || "https://smartstore.naver.com/damoastudio") + '" target="_blank" rel="noopener">스토어 열기 <span aria-hidden="true">↗</span></a>' +
        '<a class="st-link st-link-quiet" href="' + esc(store.sellerUrl || "https://sell.smartstore.naver.com/") + '" target="_blank" rel="noopener">판매자센터 <span aria-hidden="true">↗</span></a>' +
      "</div>";

    box.setAttribute("data-ready", "1");

    renderProducts(d);
  }

  function load() {
    if (typeof fetch !== "function") {
      render(FALLBACK);
      return;
    }
    fetch(DATA_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.history || !d.history.length) throw new Error("empty");
        render(d);
      })
      .catch(function () {
        render(FALLBACK);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
