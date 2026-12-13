/**
 * Static copy of the legal pages (docs/social/legal/*.html), to host on a fixed address such as GitHub Pages:
 * Meta and TikTok ask for a link that never changes.   node docs/social/build-legal.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { CONTACT, LEGAL } from '../../frontend/src/features/public/legalTexts.js'

if (!CONTACT.editor || !CONTACT.email) {
  console.error('Complétez d\'abord editor et email dans frontend/src/features/public/legalTexts.js.')
  process.exit(1)
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const out = new URL('./legal/', import.meta.url)
mkdirSync(out, { recursive: true })
for (const [name, { title, updated, intro, sections }] of Object.entries(LEGAL)) {
  const body = sections.map(([h, ps, list, id]) => `<section${id ? ` id="${id}"` : ''}><h2>${esc(h)}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}${list ? `<ul>${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</section>`).join('\n')
  writeFileSync(new URL(`${name}.html`, out), `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · LOOKIA</title>
<style>body{margin:0 auto;max-width:68ch;padding:40px 20px 80px;font:17px/1.6 system-ui,sans-serif;background:#f7f4ee;color:#1c1a17}h1,h2{font-family:Georgia,serif;font-weight:400;line-height:1.2}h1{font-size:2.4rem}h2{margin-top:2.4rem}nav a{color:#a4482a;margin-right:20px}</style></head>
<body><nav><a href="confidentialite.html">Confidentialité</a><a href="conditions.html">Conditions</a></nav>
<h1>${esc(title)}</h1><p>Mise à jour : ${esc(updated)}</p><p>${esc(intro)}</p>
${body}
</body></html>
`)
}
writeFileSync(new URL('index.html', out), '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LOOKIA</title><h1>LOOKIA</h1><p><a href="confidentialite.html">Politique de confidentialité</a></p><p><a href="conditions.html">Conditions d\'utilisation</a></p></html>\n')
console.log('docs/social/legal/ : prêt')
