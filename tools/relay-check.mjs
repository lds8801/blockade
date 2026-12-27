// 중계 서버 두 곳에 실제로 접속해, 한쪽이 보낸 내용이 다른 쪽에 닿는 데 걸리는 시간을 잰다. 주소는 index.html에서 읽는다.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const hosts = JSON.parse(readFileSync('index.html', 'utf8').match(/const HOSTS = (\[.*?\]);/)[1].replaceAll("'", '"'));
const str = s => { const b = Buffer.from(s); return Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]); };
const packet = (h, ...b) => { const p = Buffer.concat(b.map(x => Buffer.from(x))); return Buffer.concat([Buffer.from([h, p.length]), p]); }; // 127바이트 이하만
const link = (url, topic, got) => new Promise((ok, no) => {
  const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer'; setTimeout(() => no(new Error('시간 초과')), 15000); ws.onerror = () => no(new Error('접속 실패'));
  ws.onopen = () => ws.send(packet(0x10, str('MQTT'), [4, 2, 0, 30], str('c' + randomBytes(8).toString('hex'))));
  ws.onmessage = e => { const b = Buffer.from(e.data), t = b[0] >> 4; if (t === 2) b[3] ? no(new Error('거절 ' + b[3])) : ws.send(packet(0x82, [0, 1], str(topic), [0])); else if (t === 9) ok(ws); else if (t === 3) got?.(b.subarray(4 + b.readUInt16BE(2)).toString()); };
});
let good = 0;
for (const url of hosts) try {
  const topic = 'blocade9/check-' + randomBytes(12).toString('hex'); let hit; const b = await link(url, topic, m => hit?.(m)), a = await link(url, topic), ms = [];
  for (let i = 0; i < 10; i++) { const t = performance.now(), w = new Promise((r, no) => { hit = m => m === 'n' + i && r(); setTimeout(() => no(new Error('안 닿음')), 8000); }); a.send(packet(0x30, str(topic), Buffer.from('n' + i))); await w; ms.push(Math.round(performance.now() - t)); }
  console.log(`성공 ${url} 전달 시간(ms): ${ms.join(' ')}`); good++; a.close(); b.close();
} catch (e) { console.log(`실패 ${url} ${e.message}`); }
process.exit(good ? 0 : 1);
