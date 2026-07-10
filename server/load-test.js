const base = 'http://localhost:3001/api';

async function req(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const start = performance.now();
  const res = await fetch(base + path, opts);
  const text = await res.text();
  const time = performance.now() - start;
  return { time, status: res.status, ok: res.ok, text };
}

async function runConcurrent(name, fn, count) {
  const start = performance.now();
  const results = await Promise.all(Array.from({ length: count }, () => fn()));
  const total = performance.now() - start;
  const successes = results.filter((r) => r.ok).length;
  const avg = results.reduce((s, r) => s + r.time, 0) / count;
  const max = Math.max(...results.map((r) => r.time));
  console.log(`${name}: 并发${count}, 成功${successes}/${count}, 总耗时${total.toFixed(1)}ms, 平均${avg.toFixed(1)}ms, 最大${max.toFixed(1)}ms`);
}

(async () => {
  console.log('开始性能压测...');

  await runConcurrent('GET /products', () => req('GET', '/products'), 50);
  await runConcurrent('GET /products/:id', () => req('GET', '/products/prod_001'), 50);
  await runConcurrent('GET /categories', () => req('GET', '/categories'), 50);

  console.log('性能压测完成');
})();
