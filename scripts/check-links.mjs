// Checks every link within the site in the built dist/ folder: pages,
// files and #anchors. Run by `npm run check` after the build.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = 'dist';
const site = 'https://www.gfcbsg.com';

const htmlFiles = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.html')) htmlFiles.push(path);
  }
})(dist);

// Page address -> ids on that page.
const pageUrl = (file) => '/' + relative(dist, file).split('\\').join('/').replace(/index\.html$/, '');
const ids = new Map();
const html = new Map();
for (const file of htmlFiles) {
  const text = readFileSync(file, 'utf8');
  html.set(file, text);
  ids.set(pageUrl(file), new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
}

const problems = [];
for (const [file, text] of html) {
  const from = pageUrl(file);
  const refs = [...text.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const m of text.matchAll(/\ssrcset="([^"]+)"/g)) {
    refs.push(...m[1].split(',').map((part) => part.trim().split(/\s+/)[0]));
  }
  for (const ref of refs) {
    let url;
    try {
      url = new URL(ref.replaceAll('&amp;', '&'), site + from);
    } catch {
      problems.push(`${from}: unreadable link ${ref}`);
      continue;
    }
    if (url.origin !== site) continue; // other websites aren't checked
    const path = decodeURI(url.pathname);
    const target = ids.has(path) ? path : null;
    if (!target) {
      const fsPath = join(dist, path);
      const found = existsSync(fsPath) && (statSync(fsPath).isFile() || existsSync(join(fsPath, 'index.html')));
      if (!found) {
        problems.push(`${from}: link to a page or file that doesn't exist: ${ref}`);
        continue;
      }
    }
    if (url.hash && target && !ids.get(target).has(decodeURIComponent(url.hash.slice(1)))) {
      problems.push(`${from}: link to a #section that doesn't exist: ${ref}`);
    }
  }
}

if (problems.length) {
  console.error('\n链接有问题 · Broken links:\n');
  for (const p of problems) console.error('  ' + p);
  console.error('');
  process.exit(1);
}
console.log(`链接检查通过 · All links OK (${htmlFiles.length} pages)`);
