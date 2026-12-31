// Opens the game in Chrome: dist/index.html, or the server at BASE_URL. The libraries come from node_modules,
// so no network is needed; CDN=1 loads them from the real CDN like a visitor does.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = new URL('..', import.meta.url).pathname;
const base = process.env.BASE_URL || 'https://game.test/';
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const noise = /GPU stall|GL Driver|swiftshader|WebGL-0x|deprecated with r150/i;

export const launch = () => chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

export async function openPage(browser, { width = 1440, height = 900, scale = 1, touch = false, prefs = {}, path: at = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, locale: 'vi-VN' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !noise.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  // CDN=1 leaves the libraries to the real CDN; otherwise they come from node_modules
  await context.route(process.env.BASE_URL ? 'https://cdn.jsdelivr.net/**' : '**/*', route => {
    if (process.env.CDN) return route.continue();
    const url = new URL(route.request().url());
    if (url.host === 'game.test') return route.fulfill({ contentType: 'text/html', body: fs.readFileSync(root + 'dist/index.html') });
    const m = url.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)@([^/]+)\/(.+)$/);
    if (url.host !== 'cdn.jsdelivr.net' || !m) { errors.push('unexpected request: ' + url.href); return route.abort(); }
    const [, name, version, file] = m, here = JSON.parse(fs.readFileSync(`${root}node_modules/${name}/package.json`)).version;
    if (here !== version) errors.push(`${name}: the page asks for ${version}, node_modules has ${here}`);
    return route.fulfill({ contentType: mime[path.extname(file)], headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(`${root}node_modules/${name}/${file}`) });
  });
  await page.addInitScript(p => localStorage.getItem('denbao.prefs') || localStorage.setItem('denbao.prefs', JSON.stringify(p)), prefs);
  // the window changes size while the page is still loading, as when a phone is turned
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => dispatchEvent(new Event('resize'))));
  await page.goto((process.env.BASE_URL || base) + at);
  await page.waitForFunction(() => window.denBao && !document.getElementById('load'), null, { timeout: +process.env.BOOT_MS || 120000 })
    .catch(e => { throw new Error(`the game did not start: ${e.message}\n${errors.join('\n')}`); });
  return { page, errors };
}
