import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const url = readFileSync('/downloads/purl.txt', 'utf8').trim();
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, w, h] of [['1280', 1280, 900], ['390', 390, 844], ['320', 320, 720]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const frame = p.frames().find((f) => f.url().includes('instinctuser'));
  const bh = await frame.evaluate(() => document.body.scrollHeight);
  await p.evaluate((height) => {
    const el = document.querySelector('iframe');
    if (el) { el.style.height = height + 'px'; el.style.minHeight = height + 'px'; }
    document.body.style.height = 'auto';
    document.documentElement.style.height = 'auto';
  }, bh);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: '/downloads/shots/page-' + name + '.png', fullPage: true });
  const dims = await p.evaluate(() => ({ doc: document.documentElement.scrollHeight }));
  console.log(name, 'frameHeight', bh, 'doc', dims.doc);
  await p.close();
}
await b.close();
