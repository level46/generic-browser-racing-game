// node test/safe.test.mjs: the page's policy lets in all it needs and nothing else, and serve.py gives out neither hidden files nor lists of files.
import { createHash } from 'node:crypto'; import { spawn } from 'node:child_process'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { get } from 'node:http'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), read = (f) => readFileSync(root + f, 'utf8'); let bad = 0; const check = (ok, what) => { console.log(`${ok ? ' ok ' : 'BAD '} ${what}`); if (!ok) bad++; };
const html = read('play.html'), csp = html.match(/Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '', scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)], inline = scripts.filter((m) => !/\bsrc=/.test(m[1]));
check(/default-src 'self'/.test(csp) && !/script-src[^;]*unsafe/.test(csp), 'the page has a policy, and it lets no inline script run');
check(inline.length === 1 && inline.every((m) => csp.includes(`'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`)), 'the only inline script is the import map, and its sha256 fits');
check(html.indexOf('Content-Security-Policy') < html.indexOf('<script') && html.indexOf('Content-Security-Policy') < html.indexOf('<link'), 'the policy comes before all it is meant for');
const code = ['index.html', 'play.html', ...readdirSync(`${root}src`).map((f) => `src/${f}`)].filter((f) => /<[a-z][^<>]*\son[a-z]+=["'`]/.test(read(f))); check(!code.length, `no handlers inside the HTML ${code}`);
const v = read('src/main.js').match(/const VERSION = (\d+);/)[1], shell = read('sw.js'); check(html.match(/<html[^>]* data-v="(\d+)"/)?.[1] === v && shell.match(/'gbrg-v(\d+)'/)[1] === v && read('style.css').match(/--v: (\d+);/)?.[1] === v, 'page, program, styles and service worker carry the same version'); check(html.includes(`src="src/update.js?v=${v}"`), 'the script that repairs a mix of versions is never itself an old one'); check(scripts.map((m) => m[1].match(/src="([^"]+)"/)?.[1]).filter(Boolean).every((f) => existsSync(root + f.split('?')[0]) && shell.includes(`'${f}'`)), 'every script of the page is there and is kept for offline');

const front = read('index.html'), own = [...front.matchAll(/(?:href|src)="([^"#]+)"/g)].map((m) => m[1]).concat([...front.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((q) => q.trim().split(' ')[0]))).filter((f) => !/^https?:/.test(f)).map((f) => f.split('?')[0]);
check(own.includes('play.html') && own.every((f) => existsSync(root + f)), `the page about the game leads to the game, and all it links to is there ${own.filter((f) => !existsSync(root + f))}`);
check(JSON.parse(read('manifest.webmanifest')).start_url === 'play.html' && shell.includes("new URL('play.html'"), 'an installed game opens the game, and it is the page kept for offline');
check(JSON.parse(read('manifest.webmanifest')).id.startsWith('generic-browser-racing-game/'), 'the app id is its own: browsers count it from the root of the address, so ./ would be the same app as any other one there');

const port = 20000 + Math.floor(Math.random() * 20000), p = spawn('python3', ['serve.py', String(port)], { cwd: root });
const ask = (path) => new Promise((done) => get({ port, host: '127.0.0.1', path }, (r) => { r.resume(); done(r.statusCode); }).on('error', () => done(0)));
try {
  for (let k = 0; k < 100 && !(await ask('/')); k++) await new Promise((f) => setTimeout(f, 100));
  for (const f of ['/', '/index.html', '/play.html', '/src/main.js', '/slotboard.ttf?v=6', '/data/index.json']) check(await ask(f) === 200, `serves ${f}`);
  for (const f of ['/.gitignore', '/%2egitignore', '/.git/config', '/.git/', '/src/../.gitignore', '/src/%2e%2e/.gitignore', '//.gitignore', '/src/', '/data/', '/tools/']) check(await ask(f) === 404, `keeps back ${f}`);
} finally { p.kill(); }
process.exit(bad ? 1 : 0);
