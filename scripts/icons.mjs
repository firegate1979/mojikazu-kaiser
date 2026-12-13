import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const svg = await readFile(new URL('../public/icons/kaiser.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
try {
  for (const [name, size, inset] of [
    ['icon-192', 192, 0], ['icon-512', 512, 0],
    ['apple-touch-icon', 180, 0], ['icon-maskable', 512, 60],
  ]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0;background:#080f22;padding:${inset}px} svg{display:block;width:100%}</style>${svg}`);
    await page.screenshot({ path: `public/icons/${name}.png` });
    await page.close();
  }
} finally {
  await browser.close();
}
