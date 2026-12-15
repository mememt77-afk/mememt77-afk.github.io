#!/bin/sh
# damoajob Replit · 살롱 예약 API 붙이기 (한 번만 실행하면 됨)
set -e
cd ~/workspace
echo "== 1) salon-api.js 내려받기"
curl -sL https://mememt77-afk.github.io/beauty-proxy/salon-api.js -o salon-api.js
wc -c salon-api.js
echo "== 2) pg 모듈 설치 (실패해도 파일 저장으로 동작)"
npm install pg --no-audit --no-fund --save >/tmp/npm.log 2>&1 || echo "npm_failed_file_mode"
node -e "try{require('pg');console.log('PG_MODULE_OK')}catch(e){console.log('PG_MODULE_NO')}"
echo "== 3) server.js 에 /api/salon 마운트"
curl -sL https://mememt77-afk.github.io/beauty-proxy/patch.js -o /tmp/patch.js
node /tmp/patch.js
echo "== 4) 모듈 로드 확인"
node -e "require(process.env.HOME+'/workspace/salon-api.js'); console.log('LOAD_OK')"
echo "== done"
