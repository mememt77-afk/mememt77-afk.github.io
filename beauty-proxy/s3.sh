#!/bin/sh
# damoajob Replit · 살롱 API v3.0 반영 (원장님 PIN 서버 강제 · 새 매장 만들기 · 미리보기)
# 실행: cd ~/workspace && curl -sL https://mememt77-afk.github.io/beauty-proxy/s3.sh -o /tmp/s3.sh && sh /tmp/s3.sh
# 끝나면 Replit 오른쪽 위 [다시 게시 / Republish]를 눌러 배포한다.
set -e
cd ~/workspace
echo "== 1) salon-api.js v3.0 내려받기"
curl -sL "https://mememt77-afk.github.io/beauty-proxy/salon-api.js?ts=$(date +%s)" -o salon-api.js
wc -c salon-api.js
echo "== 2) v3 표식 확인 (4 이상이면 정상)"
grep -c "shopOut\|pinMatches\|X-Salon-Preview" salon-api.js || true
echo "== 3) 모듈 로드 확인"
node -e "require(process.env.HOME+'/workspace/salon-api.js'); console.log('LOAD_OK')"
echo "== 4) server.js 마운트 확인(이미 있으면 ALREADY)"
curl -sL "https://mememt77-afk.github.io/beauty-proxy/patch.js?ts=$(date +%s)" -o /tmp/patch.js
node /tmp/patch.js
echo "== 5) 준비 완료 · Replit [다시 게시]를 눌러 주세요"
