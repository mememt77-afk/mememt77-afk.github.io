#!/bin/sh
# 살롱 API 사전 점검: 저장소 모드 + 임시 포트로 서버 기동 + 엔드포인트 3종
cd ~/workspace
echo "== 1) storage boot"
node -e "require('./salon-api').boot().then(function(m){console.log('STORAGE_MODE',m)}).catch(function(e){console.log('BOOT_FAIL',e.message)})"
echo "== 2) server on 3999"
PORT=3999 node server.js >/tmp/srv.log 2>&1 &
SRV=$!
sleep 6
echo "-- public"
curl -s -m 12 localhost:3999/api/salon/hair-bamsoon/public | head -c 220
echo
echo "-- signup"
curl -s -m 12 -X POST localhost:3999/api/salon/hair-bamsoon/customers -H 'Content-Type: application/json' -d '{"name":"테스트","phone":"01000000000","consent":true}' | head -c 200
echo
echo "-- admin"
curl -s -m 12 localhost:3999/api/salon/hair-bamsoon/admin -H 'X-Salon-Demo: 1' | head -c 160
echo
echo "-- booking"
curl -s -m 12 -X POST localhost:3999/api/salon/hair-bamsoon/bookings -H 'Content-Type: application/json' -d '{"name":"테스트","phone":"01000000000","styleId":"st1","date":"2026-12-17","time":"15:00"}' | head -c 200
echo
echo "-- receipt home"
curl -s -m 12 -o /dev/null -w "home:%{http_code}\n" localhost:3999/
echo "== srv log"
tail -6 /tmp/srv.log
kill $SRV 2>/dev/null
echo "== done"
