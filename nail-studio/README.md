# AI 네일 미리보기 (nail-studio)

살롱 손님·원장님이 **내 손 사진**이나 **저장해 둔 디자인 사진**으로 AI 시안을 바로 확인하는 단일 페이지 웹앱입니다.
서버가 없습니다. 정적 파일만 올리면 되고, 이미지 생성은 **손님이 넣은 Gemini API 키**로 브라우저에서 구글로 직접 요청합니다. 그래서 운영자가 따로 관리할 것도, 월 서버비도 없습니다.

## 폴더 구성
```
index.html     화면
styles.css     다크 살롱 테마 (블랙 #0A0A0C / 네온 핑크 #FF2A7A)
app.js         앱 로직 (설정·업로드·비교·저장·API 호출)
data.js        매장 기본값 + 스타일 9종 + 생성 프롬프트  ← 매장별로 고치는 파일
img/           샘플 이미지 (before.jpg = 기준 손, 나머지 = 스타일 시안)
```

## 쓰는 법
1. 오른쪽 위 ⚙️ → **Gemini API 키**를 넣고 `키 저장` → `연결 테스트`로 확인.
2. **매장명·예약 링크**를 넣고 저장하면 상단 이름과 하단 예약 버튼에 반영됩니다.
3. 손님은 디자인을 고르고 → 손 사진(촬영/갤러리) → `AI로 미리보기` → 전/후 비교 → `PNG로 저장`.

## API 키 안내 (구매자에게 꼭 전달)
- 키 발급: <https://aistudio.google.com/apikey> (30초)
- **무료 등급 키는 이미지 생성 한도가 0이라 실제 생성이 되지 않습니다.** Google Cloud에서 결제 사용 설정(Billing)이 된 키가 필요합니다.
- 비용은 구글 요금표 기준 **이미지 1장당 몇십 원 수준**(모델·환율에 따라 다름). 월 고정비는 없습니다.
- 키는 브라우저 `localStorage`에만 저장되고 어떤 서버로도 전송되지 않습니다. (전송 대상은 `generativelanguage.googleapis.com` 한 곳)
- 키가 없으면 **샘플 시연 모드**로 동작합니다: 스타일 선택 → 샘플 전/후 비교 → 저장까지 그대로 체험.

## 모델
`자동` = `gemini-3.1-flash-image` → 실패(모델 없음) 시 `gemini-2.5-flash-image` 폴백.
설정에서 고정할 수도 있습니다. 요청은 `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
(`x-goog-api-key` 헤더, `generationConfig.responseModalities = ["IMAGE"]`, 사진 2장 = 고객 사진 + 기준 디자인).

## 배포
정적 호스팅이면 어디든 됩니다 (GitHub Pages, Cloudflare Pages, Netlify …). 폴더째 올리면 끝.
현재 라이브: <https://mememt77-afk.github.io/nail-studio/>

## 매장별 커스터마이즈
- 매장명·예약 링크: 앱에서 저장(브라우저별) 또는 `data.js`의 `shopDefault`
- 스타일 추가: `img/`에 시안 이미지를 넣고 `data.js`의 `styles`에 `{ id, name, cat, img }` 추가
- 생성 톤 조정: `data.js`의 `prompt`

## v2.0 · 밤순이 샵 예약관리 (실시간)
같은 페이지가 접속 방식에 따라 완전히 갈립니다.

| 접속 | 화면 |
|---|---|
| `https://mememt77-afk.github.io/nail-studio/` | **원장님** · AI 시연 / 오늘 예약 / 추천20 & QR / 고객이력 (하단 4탭) |
| `https://mememt77-afk.github.io/nail-studio/?owner=<매장코드>` | 원장님 · 자기 매장으로 바로 열림(북마크용) |
| `https://mememt77-afk.github.io/nail-studio/?shop=<매장코드>` | **손님** · 간편 회원가입 → 원장님 추천 스타일 → AI 미리보기 → 예약 확정 (관리 탭 없음) |

- 예약 API: `https://damoajob.replit.app/api/salon/<매장코드>/...` (Replit Postgres 저장, 매장별 격리)
- 매장코드가 없으면 `nail-bamsoon`(데모 기본). `추천20` 탭에서 [새 코드 발급]/직접 입력으로 내 매장만의 코드·QR을 만들 수 있습니다. 코드를 바꾸면 예약·고객·스타일이 새 코드로 따라옵니다.
- IP + 앱종류(hair/nail)마다 새 매장 코드는 1개만 발급됩니다(`POST /api/salon/claim`).
- 기존 기능 유지: `STRICT FACE & IDENTITY LOCK` 프롬프트(v1.3), `밤순이 샵` 기본 상호명(v1.4), IP당 하루 5회 무료체험 프록시(`/api/beauty-tryon`), ⚙️ 매장 키 입력 시 무제한 직접 호출.
- 데모 초기화(예약·고객만 비움): `curl -X POST https://damoajob.replit.app/api/salon/nail-bamsoon/reset -H "X-Salon-Demo: 1"`
