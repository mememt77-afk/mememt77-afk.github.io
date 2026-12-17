#!/bin/sh
# damoajob Replit · 무료 체험 프록시 v3.5 반영 (무료 시연 5회를 네일·헤어 제품별로 분리)
# 실행: Replit 셸에서  cd ~/workspace && curl -sL "https://mememt77-afk.github.io/beauty-proxy/s5.sh?ts=$(date +%s)" -o /tmp/s5.sh && sh /tmp/s5.sh
# 끝나면 Replit 오른쪽 위 [다시 게시 / Republish]를 눌러 배포한다.
set -e
cd ~/workspace
echo "== 1) beauty-tryon.js v3.5 내려받기"
curl -sL "https://mememt77-afk.github.io/beauty-proxy/beauty-tryon.js?ts=$(date +%s)" -o beauty-tryon.js
wc -c beauty-tryon.js
echo "== 2) v3.5 표식 확인 (productOf 1개 이상 + DAY_LIMIT 5개 이상이면 정상)"
grep -c "productOf" beauty-tryon.js
grep -c "DAY_LIMIT" beauty-tryon.js
echo "== 3) 모듈 로드 확인"
node -e "require(process.env.HOME+'/workspace/beauty-tryon.js'); console.log('LOAD_OK')"
echo "== 4) server.js 마운트 확인(이미 있으면 ALREADY)"
grep -n "api/beauty-tryon" server.js || true
if ! grep -q "api/beauty-tryon" server.js; then
  node -e "
    const fs=require('fs');let s=fs.readFileSync('server.js','utf8');
    const m=\"app.use('/api/beauty-tryon', require('./beauty-tryon'));\";
    if(s.indexOf('const app = express();')>-1) s=s.replace('const app = express();','const app = express();\n'+m);
    else s=m+'\n'+s;
    fs.writeFileSync('server.js.bak-tryon', fs.readFileSync('server.js'));
    fs.writeFileSync('server.js',s);console.log('PATCHED');
  "
fi
grep -n "api/beauty-tryon" server.js
echo "== 5) 준비 완료 · Replit [다시 게시]를 눌러 주세요"
