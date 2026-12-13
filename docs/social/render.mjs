/**
 * Draws the images of docs/social/posts.json (and the profile pictures) into docs/social/visuels/.
 *   node docs/social/render.mjs [start-of-name]
 * Needs Google Chrome (set CHROME if it is elsewhere), Internet for the fonts, and the original photos in ../LOOKIA-originals.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const ORIGINALS = process.env.LOOKIA_ORIGINALS || resolve(ROOT, '../LOOKIA-originals')
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const OUT = join(HERE, 'visuels')
const only = process.argv[2] || ''
const { posts } = JSON.parse(readFileSync(join(HERE, 'posts.json'), 'utf8'))

const photo = (p) => pathToFileURL(join(ORIGINALS, p)).href
const screen = (p) => pathToFileURL(join(ROOT, 'frontend/public/assets/app', p)).href
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
const MARK = '<svg viewBox="0 0 32 36"><path d="M0 16a16 16 0 0 1 32 0v15a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5Z" fill="currentColor"/><path d="M12 10.5v15h9.5" fill="none" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const BRAND = `<div class="brand">${MARK}<b>LOOKIA</b></div>`

const CSS = `
*{box-sizing:border-box;margin:0}
body{--cut:#f7f4ee;width:100vw;height:100vh;overflow:hidden;background:#f7f4ee;color:#1c1a17;font:400 38px/1.42 Geist,Arial,sans-serif;position:relative}
h1{font:400 92px/1.06 Fraunces,Georgia,serif;letter-spacing:-.02em;text-wrap:balance}
p{color:#4a453e;text-wrap:pretty}
img{display:block;object-fit:cover}
.brand{display:flex;align-items:center;gap:16px;font-size:30px;letter-spacing:.14em}.brand svg{width:40px;height:45px}.brand b{font-weight:600}
.foot{position:absolute;left:80px;right:80px;bottom:64px;display:flex;justify-content:space-between;align-items:center;gap:40px}
.note{font-size:24px;color:#6b645a;text-align:right}
.pad{position:absolute;inset:88px 80px 170px}
.cover,.reel{--cut:#1c1a17;color:#f7f2ea}:is(.cover,.reel)>img{position:absolute;inset:0;width:100%;height:100%}
:is(.cover,.reel):after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,15,12,0) 34%,rgba(20,15,12,.62) 64%,rgba(20,15,12,.9))}
:is(.cover,.reel) .copy{position:absolute;z-index:1;left:80px;right:80px;bottom:176px}.cover p{color:#f0a882;margin-top:28px;font-weight:500}:is(.cover,.reel) .foot{z-index:1}:is(.cover,.reel) .note{color:rgba(247,242,234,.8)}
.reel .copy{bottom:560px}.reel .foot{bottom:440px}.reel:after{background:linear-gradient(180deg,rgba(20,15,12,0) 24%,rgba(20,15,12,.72) 56%,rgba(20,15,12,.9))}
.title{--cut:#b5532f;background:#b5532f;color:#fff}.title h1{font-size:122px;position:absolute;left:80px;right:80px;bottom:290px}.title p{position:absolute;left:80px;bottom:200px;color:#fff;font-size:40px}
.arch .pad{text-align:center}.arch img{width:640px;height:720px;margin:0 auto;border-radius:320px 320px 24px 24px}.arch h1{font-size:72px;margin:48px 0 20px}.arch p{max-width:800px;margin:0 auto;font-size:36px}
.tip .n{font:400 340px/.8 Fraunces,Georgia,serif;color:#b5532f;letter-spacing:-.04em}.tip h1{margin:0 0 32px}.tip .copy{position:absolute;bottom:60px;left:0;right:0}.tip p{font-size:44px;line-height:1.4}
:is(.screen,.phone,.formats) h1{margin-bottom:22px}:is(.screen,.phone,.formats) p{font-size:40px}
.screen img{width:1330px;border-radius:20px;margin-top:60px;box-shadow:0 0 0 1px #d6cdbe,0 30px 70px rgba(28,26,23,.2)}
.phone img{width:440px;height:690px;object-position:top;margin:56px auto 0;border-radius:40px;box-shadow:0 0 0 12px #1c1a17,0 34px 70px rgba(28,26,23,.25)}
.list h1{margin-bottom:52px}.list ul{padding:0}.list li{list-style:none;padding:30px 0;border-top:2px solid #e6dfd3;font-size:42px;line-height:1.3}
.formats .row{display:flex;gap:28px;align-items:flex-end;margin-top:80px}.formats figure{flex:1;font-size:30px;color:#4a453e}.formats figcaption{margin-top:18px}.formats figcaption b{display:block;color:#1c1a17;font-weight:600}.formats img{border-radius:18px;width:100%}
.avatar{--cut:#b5532f;background:#b5532f;color:#faf7f1;display:grid;place-items:center}.avatar svg{width:430px;height:484px}
.banner img{position:absolute;right:0;top:0;width:46%;height:100%;border-radius:430px 0 0 0}.banner .copy{position:absolute;left:120px;top:50%;transform:translateY(-50%);width:740px}.banner h1{font-size:84px;margin-top:44px}
`
const foot = (s) => `<div class="foot">${BRAND}${s.note ? `<span class="note">${esc(s.note)}</span>` : ''}</div>`
const h = (s) => `<h1>${esc(s.title)}</h1>`
const p = (s) => (s.text ? `<p>${esc(s.text)}</p>` : '')
const img = (s) => `<img src="${photo(s.photo)}" style="object-position:${s.pos || '50% 50%'}">`
const cover = (s) => `${img(s)}<div class="copy">${h(s)}${p(s)}</div>${foot(s)}`
const shot = (s) => `<div class="pad">${h(s)}${p(s)}<img src="${screen(s.screen)}"></div>${foot(s)}`
// The demo customer's phone number on the till screenshot is covered: it could belong to someone
const till = (s) => shot(s).replace('<div class="foot">', '<i style="position:absolute;left:846px;top:551px;width:130px;height:19px;background:#fbf9f5"></i><div class="foot">')
const KINDS = {
  cover, reel: cover, screen: till, phone: shot,
  title: (s) => `${h(s)}${p(s)}${foot(s)}`,
  arch: (s) => `<div class="pad">${img(s)}${h(s)}${p(s)}</div>${foot(s)}`,
  tip: (s) => `<div class="pad"><div class="n">${s.n}</div><div class="copy">${h(s)}${p(s)}</div></div>${foot(s)}`,
  list: (s) => `<div class="pad">${h(s)}<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>${foot(s)}`,
  formats: (s) => `<div class="pad">${h(s)}${p(s)}<div class="row">${[['9:16', 'Story', '9/16'], ['4:5', 'Post', '4/5'], ['1:1', 'Carré', '1']]
    .map(([r, n, a]) => `<figure><img src="${photo(s.photo)}" style="aspect-ratio:${a};object-position:50% 78%"><figcaption><b>${n}</b>${r}</figcaption></figure>`).join('')}</div></div>${foot(s)}`,
  avatar: () => MARK,
  banner: (s) => `${img(s)}<div class="copy">${BRAND}${h(s)}</div>`,
}

const jobs = [
  { file: 'profil-1080.jpg', w: 1080, h: 1080, s: { kind: 'avatar' } },
  { file: 'couverture-facebook.jpg', w: 1640, h: 856, s: { kind: 'banner', photo: 'homepage-photos/cta-boutique.png', title: 'L\'outil des boutiques de mode féminine' } },
  ...posts.flatMap((post) => post.slides.map((s, i) => ({ file: `${post.id}-${i + 1}.jpg`, w: 1080, h: s.kind === 'reel' ? 1920 : 1350, s }))),
]

mkdirSync(OUT, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'lookia-social-'))
for (const j of jobs.filter((x) => x.file.startsWith(only))) {
  const page = join(tmp, 'page.html')
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400&family=Geist:wght@400;500;600&display=block"><style>${CSS}</style><body class="${j.s.kind}">${KINDS[j.s.kind](j.s)}`)
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=8000', `--user-data-dir=${join(tmp, 'chrome')}`,
    `--window-size=${j.w},${j.h}`, `--screenshot=${join(OUT, j.file)}`, pathToFileURL(page).href], { stdio: 'ignore' })
  console.log(j.file)
}
try { rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* Chrome may still hold its temporary profile */ }
