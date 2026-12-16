import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const outDir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const svgStandard = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#ffffff"/>
  <rect x="18" y="18" width="476" height="476" rx="96" fill="none" stroke="#e2e8f0" stroke-width="8"/>
  <circle cx="256" cy="224" r="96" fill="#0f172a"/>
  <path d="M236 268V176l68-14v84" fill="none" stroke="#ffffff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="218" cy="268" r="22" fill="#ffffff"/>
  <circle cx="286" cy="250" r="22" fill="#ffffff"/>
  <text x="256" y="405" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="68" font-weight="800" fill="#0f172a" letter-spacing="2">CUE</text>
</svg>`.trim();

// En maskable el contenido principal debe ir dentro del 80% central (zona segura)
const svgMaskable = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ffffff"/>
  <circle cx="256" cy="232" r="78" fill="#0f172a"/>
  <path d="M240 268V192l54-11v68" fill="none" stroke="#ffffff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="225" cy="268" r="18" fill="#ffffff"/>
  <circle cx="280" cy="253" r="18" fill="#ffffff"/>
  <text x="256" y="376" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="54" font-weight="800" fill="#0f172a" letter-spacing="2">CUE</text>
</svg>`.trim();

const browsers = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

const browser = browsers.find((p) => fs.existsSync(p));
if (!browser) {
  console.error('No se encontró Edge ni Chrome para renderizar el SVG a PNG.');
  process.exit(1);
}

const stdSvgPath = path.join(outDir, '_std.svg');
const maskSvgPath = path.join(outDir, '_mask.svg');
const icon512Path = path.join(outDir, 'icon-512.png');
const icon192Path = path.join(outDir, 'icon-192.png');
const iconMask512Path = path.join(outDir, 'icon-maskable-512.png');

fs.writeFileSync(stdSvgPath, svgStandard, 'utf8');
fs.writeFileSync(maskSvgPath, svgMaskable, 'utf8');

execFileSync(browser, [
  '--headless',
  '--disable-gpu',
  '--no-sandbox',
  `--screenshot=${icon512Path}`,
  '--window-size=512,512',
  `file:///${stdSvgPath.replaceAll('\\', '/')}`,
]);

execFileSync(browser, [
  '--headless',
  '--disable-gpu',
  '--no-sandbox',
  `--screenshot=${icon192Path}`,
  '--window-size=192,192',
  `file:///${stdSvgPath.replaceAll('\\', '/')}`,
]);

execFileSync(browser, [
  '--headless',
  '--disable-gpu',
  '--no-sandbox',
  `--screenshot=${iconMask512Path}`,
  '--window-size=512,512',
  `file:///${maskSvgPath.replaceAll('\\', '/')}`,
]);

fs.unlinkSync(stdSvgPath);
fs.unlinkSync(maskSvgPath);

console.log('Íconos generados en public/icons/:');
console.log('-', icon192Path);
console.log('-', icon512Path);
console.log('-', iconMask512Path);