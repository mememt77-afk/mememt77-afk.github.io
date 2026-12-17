# 밤순이 샵 · AI 네일 (nail-studio · v2.1 원장님 전용)

네일 매장 **원장님 한 사람**이 쓰는 앱입니다. 상담용 AI 네일 시연과 예약·고객 관리를 한 화면 흐름으로 묶었습니다.
손님용 화면(QR 가입·손님 예약)은 v2.1에서 **없앴습니다** — 앱은 100% 원장님 전용입니다.

## 폴더 구성
```
index.html     화면 (오늘 예약 · 고객이력 · 추천20 · AI 시연 · 사진 준비 · 결과)
styles.css     다크 살롱 테마 (블랙 #0A0A0C / 네온 핑크 #FF2A7A)
app.js         AI 시연 엔진 (사진 준비·Gemini 호출·전/후 비교·저장)
salon.js       예약·고객·스타일 레이어 (Replit 예약 API 연동)
data.js        매장 기본값 + 네일 디자인 9종 + 생성 프롬프트  ← 매장별로 고치는 파일
img/           before.jpg (기준 손) + 디자인 syrup·magnetic·french·glitter·navy·pinkglit·crystal·character·wedding
vendor/        qrcode.js (v2.1에서 미사용 · 남겨 둠)
```

## 하단 4탭 (앱을 열면 **오늘 예약**이 첫 화면)
| 탭 | 하는 일 |
|---|---|
| **오늘 예약** | 날짜별 예약 목록·통계, `시술완료`/`예정으로`/`문자복사`/`변경`, `+ 직접 예약` 등록 |
| **고객이력** | 방문 횟수·누적 금액·선호 디자인·시술 이력, 이름·연락처 검색, 전화 걸기 |
| **추천20** | 매장 메뉴(디자인 이름·종류·소요시간·가격) 최대 20개. 직접 예약의 선택지가 됩니다 |
| **AI 시연** | 상담용. `샘플 스타일` / `내 참고 사진` 두 갈래 |

## AI 시연 동선 (v2.1에서 바뀐 부분)
- **샘플 스타일**: 디자인 카드를 누르면 → 곧바로 **손님 손 사진 준비(카메라 촬영 / 갤러리 선택)** 화면으로 넘어갑니다. (하단에서 한 번 더 누르던 바를 없앴습니다)
- **내 참고 사진**: 참고 디자인 사진을 고르면 → 곧바로 **손님 손 사진 준비** 화면으로 이어집니다. 이미 올려 둔 사진은 `이 참고 사진으로 계속`으로 다시 진행합니다.
- 사진 준비 → `AI로 미리보기` → 전/후 비교 → `PNG로 저장`. 키가 없으면 `사진 없이 샘플 전/후만 보기`로 시연됩니다.

## 쓰는 법
1. 오른쪽 위 ⚙️ → **Gemini API 키**를 넣고 `키 저장` → `연결 테스트`.
2. **매장명**을 저장하면 상단 이름에 반영됩니다.
3. **매장 코드**는 이 기기의 예약·고객·스타일이 저장되는 구분 코드입니다. 매장마다 하나씩 쓰고, 필요하면 `이 기기 전용 코드 발급`으로 새로 만듭니다(기존 데이터는 새 코드로 따라옵니다).

## API 키 안내 (구매자에게 꼭 전달)
- 키 발급: <https://aistudio.google.com/apikey> (30초)
- **무료 등급 키는 이미지 생성 한도가 0이라 실제 생성이 되지 않습니다.** Google Cloud에서 결제 사용 설정(Billing)이 된 키가 필요합니다.
- 비용은 구글 요금표 기준 **이미지 1장당 몇십 원 수준**, 월 고정비 없음.
- 키는 브라우저 `localStorage`에만 저장되고 서버로 보내지 않습니다.
- 키가 없으면 **IP당 하루 5회 무료 체험**(Replit 프록시 `/api/beauty-tryon`)으로 동작하고, 그 뒤에는 샘플 시연만 됩니다.

## 모델
`자동` = `gemini-3.1-flash-image` → 실패 시 `gemini-2.5-flash-image` 폴백. 설정에서 고정 가능.
요청: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
(`x-goog-api-key`, `responseModalities: ["IMAGE"]`, 사진 2장 = 손님 손 + 기준 디자인).
손·손톱 고정: 손 모양·피부·배경은 그대로 두고 손톱만 디자인에 맞춰 다시 칠하는 프롬프트.

## 배포
정적 호스팅이면 어디든 됩니다. 폴더째 올리면 끝.
현재 라이브: <https://mememt77-afk.github.io/nail-studio/>

## 예약 API (v2.1 · 원장님 전용)
- `https://damoajob.replit.app/api/salon/<매장코드>/...` (Replit Postgres 저장, 매장별 격리)
- 원장님 화면은 `X-Salon-Demo: 1` 헤더로 관리 API를 호출합니다 (`/admin`, `/bookings`, `/styles`, `/rename`, `claim`).
- `?owner=<매장코드>` 로 열면 그 매장으로 바로 열립니다(북마크용). 코드가 없으면 `nail-bamsoon`.
- 데모 초기화(예약·고객만 비움): `curl -X POST https://damoajob.replit.app/api/salon/nail-bamsoon/reset -H "X-Salon-Demo: 1"`
- 서버의 손님용 엔드포인트(`/public`, `/my`, `POST /customers`)는 남아 있지만 v2.1 앱은 쓰지 않습니다.
