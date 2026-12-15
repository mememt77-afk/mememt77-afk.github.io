/* damoajob server.js 에 /api/salon 마운트 한 줄을 안전하게 넣는다 (몇 번 실행해도 한 번만) */
const fs = require('fs');
const file = 'server.js';
let s = fs.readFileSync(file, 'utf8');
if (/api\/salon/.test(s)) {
  console.log('ALREADY');
} else {
  fs.writeFileSync('server.js.bak-salon', s);
  const mount = "app.use('/api/salon', require('./salon-api'));";
  const m1 = "app.use('/api/beauty-tryon', require('./beauty-tryon'));";
  const m2 = "app.disable('x-powered-by');";
  if (s.indexOf(m1) > -1) s = s.replace(m1, m1 + '\n' + mount);
  else if (s.indexOf(m2) > -1) s = s.replace(m2, m2 + '\n' + mount);
  else s = s.replace("const app = express();", "const app = express();\n" + mount);
  fs.writeFileSync(file, s);
  console.log(/api\/salon/.test(fs.readFileSync(file, 'utf8')) ? 'PATCHED' : 'FAIL');
}
const lines = fs.readFileSync(file, 'utf8').split('\n').filter(function (l) { return /app\.use\('\/api|require\('\.\/salon-api'\)/.test(l); });
console.log(lines.join('\n'));
