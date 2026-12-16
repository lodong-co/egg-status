/**
 * 인시던트 기록 화면(/history)을 브라우저로 확인한다.
 *
 * <p>status.claude.com/history 와 같은 형태다. 석 달씩 넘겨 보고, 달마다 인시던트를
 * 모으고, 조용한 달은 그렇다고 적는다. 첫 화면은 최근 15일만 보여서 그보다 오래된
 * 장애는 볼 길이 없었다.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open, sleep } from './cdp.mjs';

const DOCS = fileURLToPath(new URL('../docs', import.meta.url));
const PORT = 8906;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.xml': 'application/xml', '.png': 'image/png',
};
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(DOCS, rel.endsWith('/') ? rel + 'index.html' : rel);
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('no'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' });
    res.end(buf);
  });
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

let pass = 0;
let fail = 0;
const out = [];
const check = (n, ok, d) => { out.push({ n, ok: Boolean(ok), d }); if (ok) pass += 1; else fail += 1; };
const SITE = 'http://127.0.0.1:' + PORT;
const incidents = JSON.parse(fs.readFileSync(path.join(DOCS, 'incidents.json'), 'utf8'));
let b = null;

try {
  b = await open(9348);

  // ── 첫 화면에서 기록으로 갈 수 있다
  await b.goto(SITE + '/');
  await b.until("document.querySelectorAll('#incidentList .day').length > 0");
  const link = await b.evaluate("(document.querySelector('.h-link a')||{}).getAttribute?document.querySelector('.h-link a').getAttribute('href'):'없음'");
  check('첫 화면에 기록 링크', link === './history/', link);

  // ── 기록 첫 쪽
  await b.goto(SITE + '/history/');
  await b.until("document.querySelectorAll('.month').length > 0");
  const months = await b.evaluate("[].slice.call(document.querySelectorAll('.month-name')).map(function(e){return e.textContent})");
  check('석 달이 최근 달부터', months.length === 3, months.join(', '));
  check('기간 표시', /년/.test(String(await b.evaluate("document.getElementById('range').textContent"))),
    await b.evaluate("document.getElementById('range').textContent"));
  check('최근 쪽 화살표는 막혀 있다', await b.evaluate("document.getElementById('newer').tagName") === 'SPAN', '');

  // ── 이전 쪽으로 넘기면 15일보다 오래된 것도 보인다
  await b.goto(SITE + '/history/?page=2');
  await b.until("document.querySelectorAll('.month').length > 0");
  const shown = Number(await b.evaluate("document.querySelectorAll('.inc').length"));
  const months2 = await b.evaluate("[].slice.call(document.querySelectorAll('.month-name')).map(function(e){return e.textContent})");
  check('이전 쪽에 지난 인시던트', shown > 0, months2.join(', ') + ' / ' + shown + '건');
  check('측정 시작 전 달은 안 그린다', !months2.some((m) => /7월/.test(m)), months2.join(', '));
  check('더 이전은 막혀 있다', await b.evaluate("document.getElementById('older').tagName") === 'SPAN', '');

  // ── 모든 인시던트가 어느 쪽엔가 나온다
  let total = 0;
  for (let p = 1; p <= 4; p += 1) {
    await b.goto(SITE + '/history/?page=' + p);
    await b.until("document.querySelectorAll('.month, .cap').length > 0");
    total += Number(await b.evaluate("document.querySelectorAll('.inc').length"));
  }
  check('인시던트가 빠짐없이 나온다', total === incidents.length, total + ' / ' + incidents.length);

  // ── 펼치기
  await b.goto(SITE + '/history/?page=2');
  await b.until("document.querySelectorAll('.inc').length > 0");
  await b.evaluate("document.querySelector('.inc summary').click()");
  await sleep(200);
  check('누르면 진행 과정이 펼쳐진다', await b.evaluate("document.querySelector('.inc').open && document.querySelectorAll('.inc[open] .inc-updates li').length > 0"), '');

  // ── 컴포넌트 거르기
  const loginCount = incidents.filter((i) => (i.components || []).includes('login')).length;
  let loginShown = 0;
  for (let p = 1; p <= 4; p += 1) {
    await b.goto(SITE + '/history/?component=login&page=' + p);
    await b.until("document.querySelectorAll('.month, .cap').length > 0");
    loginShown += Number(await b.evaluate("document.querySelectorAll('.inc').length"));
  }
  check('로그인만 거르기', loginShown === loginCount, loginShown + ' / ' + loginCount);

  // ── 가동률 탭이 이 화면을 가리킨다
  await b.goto(SITE + '/uptime/');
  await b.until("document.querySelectorAll('.uc').length > 0");
  const tab = await b.evaluate("document.querySelector('.tabs a').getAttribute('href')");
  check('가동률 화면의 인시던트 탭', tab === '../history/', tab);
} catch (err) {
  check('실행', false, String(err.message || err).split('\n')[0]);
} finally {
  console.log('');
  for (const o of out) console.log('  ' + (o.ok ? 'OK  ' : 'FAIL') + '  ' + String(o.n).padEnd(28) + ' ' + (o.d === undefined ? '' : o.d));
  console.log('\n  통과 ' + pass + ', 실패 ' + fail);
  if (b) await b.close();
  server.close();
  await sleep(200);
  process.exit(fail ? 1 : 0);
}
