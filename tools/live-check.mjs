// 실제 주소를 서로 다른 브라우저 두 개로 열어 초대, 대국, 재접속, 다시 두기를 확인한다. 중계 서버도 실제 것을 쓴다.
import { chromium } from 'playwright';
const SITE = process.env.SITE || 'https://lds8801.github.io/blockade/';
let bad = 0; const ok = (c, m) => { console.log((c ? '통과 ' : '실패 ') + m); if (!c) bad++; }, wait = t => new Promise(r => setTimeout(r, t));
const br = await chromium.launch(), errors = [];
const person = async (block, view = { width: 393, height: 740 }, pick) => {
  const c = await br.newContext({ viewport: view });
  if (block) await c.routeWebSocket(block, ws => ws.close());
  // 화면에 뜬 대사를 차례대로 적어 둔다
  await c.addInitScript(() => { window.SAID = []; addEventListener('DOMContentLoaded', () => { for (const id of ['bf', 'bm']) { const e = document.getElementById(id); let was = ''; new MutationObserver(() => { const now = e.hidden ? '' : e.textContent; if (now && now !== was) SAID.push(now); was = now; }).observe(e, { attributes: true, childList: true }); } }); });
  return async (hash = '') => {
    const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.sockets = [];
    p.on('websocket', w => { const s = { url: w.url(), got: 0 }; p.sockets.push(s); w.on('framereceived', () => s.got++); });
    await p.goto(SITE + hash); await wait(300);
    if (await p.locator('#dp').evaluate(d => d.open)) { if (pick) await p.locator(`#pick [data-k=${pick}]`).click(); await p.locator('#pgo').click(); }
    return p;
  };
};
const duel = p => p.evaluate(() => JSON.parse(localStorage.getItem('blocade9.duel')));
const online = (p, on = true, ms = 20000) => p.waitForFunction(on => /접속 중|생각 중/.test(document.getElementById('state').textContent) === on, on, { timeout: ms }).then(() => true, () => false);
const reach = (p, n, ms = 15000) => p.waitForFunction(n => JSON.parse(localStorage.getItem('blocade9.duel')).moves.length === n, n, { timeout: ms, polling: 5 }).then(() => true, () => false);
const over = p => p.evaluate(() => document.getElementById('br').classList.contains('off'));
// 실제로 누르는 방식으로 한 수 둔다. 내 차례가 아니면 false
async function play(p, level) {
  const m = await p.evaluate(level => {
    const turn = m => m < 0 ? m : m >= 100 ? 100 + ((m - 100 & 64) | 63 - (m - 100 & 63)) : 80 - m, d = JSON.parse(localStorage.getItem('blocade9.duel'));
    const s = Engine.fresh((d.r + d.seat) % 2), b = Engine.blockOf(s.walls); for (const m of d.moves) Engine.play(s, b, d.seat ? turn(m) : m); return s.turn ? null : Engine.think(s, level);
  }, level);
  if (m === null) return false;
  if (m < 100) await p.locator(`.tgt[data-x="${m}"]`).click({ force: true, timeout: 5000 });
  else { const w = m - 100; await p.locator(w >> 6 ? '#tv' : '#th').click(); const b = await p.locator('#bw').boundingBox(), k = b.width / 398; await p.mouse.click(b.x + (((w & 7) + 1) * 45 - 3.5) * k, b.y + (((w & 63) >> 3) * 45 + 41.5) * k); }
  return true;
}
const invite = async (p, pick = 'me') => { await p.locator('#home').click(); await p.locator('#bv').click(); await p.locator(`#pick2 [data-k=${pick}]`).click(); await p.locator('#host').click(); const l = await p.locator('#link').inputValue(); return [l, l.slice(l.indexOf('#'))]; };
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
async function exchange(a, b, from, count) {
  const ms = []; let n = from;
  for (let i = 0; i < count; i++) { const [p, q] = i % 2 ? [b, a] : [a, b]; if (!await play(p, 4)) break; const t = Date.now(); if (!await reach(q, ++n)) break; ms.push(Date.now() - t); await wait(150); }
  return ms;
}

async function full() {
  const openA = await person(), openB = await person(null, { width: 360, height: 640 }, 'kong'); const a = await openA(); await wait(800);
  ok(a.sockets.length === 0, '혼자 있을 때는 중계 서버에 접속하지 않음');
  const [link, hash] = await invite(a, 'taeo'); ok(link.startsWith(SITE + '#vs-'), '초대 링크가 실제 주소로 만들어짐');
  const t = Date.now(); let b = await openB(hash); ok(await online(a) && await online(b), `친구가 링크를 열면 양쪽 접속 (${Date.now() - t}ms)`); ok(!await a.locator('#ds').evaluate(d => d.open), '초대 창이 저절로 닫힘');
  const name = p => p.locator('#fname').textContent(), said = async p => { await p.waitForFunction(() => SAID.length > 1, null, { timeout: 8000 }).catch(() => {}); return p.evaluate(() => SAID); };
  ok(await name(a) === '콩이' && await name(b) === '태오', '서로 고른 캐릭터로 보임'); const sa = await said(a), sb = await said(b); ok(sa.length === 2 && sa.join() === sb.join(), `두 화면에 같은 인사: ${sa.join(' / ')} | ${sb.join(' / ')}`);
  await b.locator('#bt').click(); const line = await b.locator('#qs [data-i="2"]').textContent(), ts = Date.now(); await b.locator('#qs [data-i="2"]').click();
  ok(await a.waitForFunction(l => { const e = document.getElementById('bf'); return !e.hidden && e.textContent === l; }, line, { timeout: 8000, polling: 5 }).then(() => true, () => false), `눌러 보낸 대사가 상대 화면에 뜸: ${line} (${Date.now() - ts}ms)`); await wait(600);
  console.log('  붙은 서버:', a.sockets.map(s => `${s.url} 받은 묶음 ${s.got}`).join(', '));
  const ms = await exchange(a, b, 0, 12); let n = 12;
  ok(ms.length === 12 && (await duel(a)).moves.join() === (await duel(b)).moves.join(), `12수가 양쪽에 똑같이 반영, 전달 ${ms.join('/')}ms, 중간값 ${mid(ms)}ms`);
  await b.reload(); ok(await online(b) && await online(a) && (await duel(b)).moves.length === n, '새로고침해도 이어서 접속');
  await b.close(); ok(await online(a, false), '친구가 나가면 접속 안 됨으로 바뀜'); b = await openB(hash); ok(await online(a) && await reach(b, n), '친구가 다시 들어오면 판이 이어짐');
  const t0 = Date.now(); while (Date.now() - t0 < 90000 && !await over(a)) { for (const [p, q, lv] of [[a, b, 5], [b, a, 3]]) if (!await over(p) && await play(p, lv).catch(() => false)) await reach(q, ++n); }
  await wait(4500); const ea = await a.locator('#et').textContent(), eb = await b.locator('#et').textContent(); ok(await over(a) && await over(b) && ea && eb && ea !== eb, `${n}수로 한 판을 끝냄: ${ea} / ${eb}`);
  if (await over(a)) { await a.locator('#ea').click(); ok(await reach(b, 0) && (await duel(b)).r === 1, '다음 판이 상대에게도 시작됨'); const f = p => p.locator('#flv').textContent(), [fa, fb] = [await f(a), await f(b)]; ok([fa, fb].sort().join() === '2국, 0 대 1,2국, 1 대 0', `3판 2선승 점수: ${fa} | ${fb}`); }
}
// 한쪽 서버를 못 쓰는 때
async function only(name, block) {
  const a = await (await person(block))(), b = await person(block); const [, hash] = await invite(a), q = await b(hash);
  const up = await online(a) && await online(q), ms = up ? await exchange(a, q, 0, 8) : []; ok(ms.length === 8, `${name}만으로도 대국 가능, 전달 ${ms.join('/')}ms`);
}
await Promise.all([full(), only('EMQX', /hivemq/), only('HiveMQ', /emqx/)].map(p => p.catch(e => ok(false, '중단: ' + e.message.slice(0, 300)))));
ok(!errors.length, '스크립트 오류 없음 ' + errors.join(' | ')); await br.close(); process.exit(bad ? 1 : 0);
