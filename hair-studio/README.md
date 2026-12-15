# AI 헤어 미리보기 (hair-studio)

손님이 **내 얼굴 사진**과 **원하는 헤어스타일**(기본 12종 또는 저장해 둔 사진)을 골라 AI 시안을 바로 확인하는 단일 페이지 웹앱입니다. 여성/남성 스타일 세트가 앱 안에서 전환됩니다.
서버가 없습니다. 정적 파일만 올리면 되고, 이미지 생성은 **손님이 넣은 Gemini API 키**로 브라우저에서 구글로 직접 요청합니다.

## 폴더 구성
```
index.html     화면
styles.css     다크 살롱 테마 (블랙 #0A0A0C / 네온 핑크 #FF2A7A)
app.js         앱 로직 (설정·업로드·비교·저장·API 호출)
data.js        매장 기본값 + 여성 6종·남성 6종 + 생성 프롬프트  ← 매장별로 고치는 파일
img/           before-f.jpg / before-m.jpg (기준 얼굴) + 여성 f-*.jpg · 남성 m-*.jpg
```

## 쓰는 법
1. 오른쪽 위 ⚙️ → **Gemini API 키**를 넣고 `키 저장` → `연결 테스트`.
2. **매장명·예약 링크**를 저장하면 상단 이름과 하단 예약 버튼에 반영됩니다.
3. 손님은 여성/남성 → 스타일 선택 → 얼굴 사진(촬영/갤러리) → `AI로 미리보기` → 전/후 비교 → `PNG로 저장`.
4. 카탈로그에 없는 스타일은 **내 참고 사진 올리기**로 손님이 저장해 둔 사진을 그대로 기준으로 씁니다.

## 스타일 (사진과 이름 1:1 매칭)
- 여성: 레이어드컷 · 히메컷 · 빌드펌 · 단발 C컬 · 젤리펌 · 애쉬브라운
- 남성: 아이비리그 · 가일컷 · 애즈펌 · 리프컷 · 쉐도우펌 · 포마드

## API 키 안내 (구매자에게 꼭 전달)
- 키 발급: <https://aistudio.google.com/apikey> (30초)
- **무료 등급 키는 이미지 생성 한도가 0이라 실제 생성이 되지 않습니다.** Google Cloud에서 결제 사용 설정(Billing)이 된 키가 필요합니다.
- 비용은 구글 요금표 기준 **이미지 1장당 몇십 원 수준**, 월 고정비 없음.
- 키는 브라우저 `localStorage`에만 저장되고 서버로 보내지 않습니다.
- 키가 없으면 **샘플 시연 모드**로 동작합니다 (스타일별 샘플 전/후 비교·저장 체험).

## 모델
`자동` = `gemini-3.1-flash-image` → 실패 시 `gemini-2.5-flash-image` 폴백. 설정에서 고정 가능.
요청: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
(`x-goog-api-key`, `responseModalities: ["IMAGE"]`, 사진 2장 = 고객 얼굴 + 기준 스타일).

## 배포
정적 호스팅이면 어디든 됩니다. 폴더째 올리면 끝.
현재 라이브: <https://mememt77-afk.github.io/hair-studio/>

## v2.0 · 밤순이 샵 예약관리 (실시간)
같은 페이지가 접속 방식에 따라 완전히 갈립니다.

| 접속 | 화면 |
|---|---|
| `https://mememt77-afk.github.io/hair-studio/` | **원장님** · AI 시연 / 오늘 예약 / 추천20 & QR / 고객이력 (하단 4탭) |
| `https://mememt77-afk.github.io/hair-studio/?owner=<매장코드>` | 원장님 · 자기 매장으로 바로 열림(북마크용) |
| `https://mememt77-afk.github.io/hair-studio/?shop=<매장코드>` | **손님** · 간편 회원가입 → 원장님 추천 스타일 → AI 미리보기 → 예약 확정 (관리 탭 없음) |

- 예약 API: `https://damoajob.replit.app/api/salon/<매장코드>/...` (Replit Postgres 저장, 매장별 격리)
- 매장코드가 없으면 `hair-bamsoon`(데모 기본). `추천20` 탭에서 [새 코드 발급]/직접 입력으로 내 매장만의 코드·QR을 만들 수 있습니다. 코드를 바꾸면 예약·고객·스타일이 새 코드로 따라옵니다.
- IP + 앱종류(hair/nail)마다 새 매장 코드는 1개만 발급됩니다(`POST /api/salon/claim`).
- 기존 기능 유지: `STRICT FACE & IDENTITY LOCK` 프롬프트(v1.3), `밤순이 샵` 기본 상호명(v1.4), IP당 하루 5회 무료체험 프록시(`/api/beauty-tryon`), ⚙️ 매장 키 입력 시 무제한 직접 호출.
- 데모 초기화(예약·고객만 비움): `curl -X POST https://damoajob.replit.app/api/salon/hair-bamsoon/reset -H "X-Salon-Demo: 1"`
