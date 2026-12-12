// Screenshots live ContextClimate tools for card thumbnails.
// Reads scripts/thumbs/shots.json; writes JPEGs to thumb-captures/<slug>.jpg.
// Optional per-shot fields: w, h, scale, wait (ms after load), only (run just these slugs via ONLY env),
// actions: [{ "click": "<css>" } | { "wait": ms } | { "eval": "<js>" }].
import { chromium } from 'playwright'
import fs from 'fs'

const BASE = process.env.BASE_URL || 'https://contextclimate.io/'
const cfg = JSON.parse(fs.readFileSync('scripts/thumbs/shots.json', 'utf8'))
const only = (process.env.ONLY || (cfg.only || []).join(',')).split(',').map(s => s.trim()).filter(Boolean)
fs.mkdirSync('thumb-captures', { recursive: true })

const browser = await chromium.launch()
const log = []
for (const s of cfg.shots) {
  if (only.length && !only.includes(s.slug)) continue
  const o = { ...cfg.defaults, ...s }
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.scale, timezoneId: 'America/New_York' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  try {
    await page.goto(BASE + o.path, { waitUntil: 'networkidle', timeout: 90000 }).catch(e => errors.push('goto: ' + e.message.slice(0, 120)))
    await page.waitForTimeout(o.wait)
    for (const a of o.actions || []) {
      if (a.click) await page.click(a.click, { timeout: 10000 }).catch(e => errors.push('click ' + a.click + ': ' + e.message.slice(0, 80)))
      if (a.eval) await page.evaluate(a.eval).catch(e => errors.push('eval: ' + e.message.slice(0, 80)))
      if (a.wait) await page.waitForTimeout(a.wait)
    }
    await page.screenshot({ path: `thumb-captures/${o.slug}.jpg`, type: 'jpeg', quality: 90 })
    log.push({ slug: o.slug, ok: true, errors })
  } catch (e) {
    log.push({ slug: o.slug, ok: false, errors: [...errors, e.message.slice(0, 200)] })
  }
  await ctx.close()
}
await browser.close()
fs.writeFileSync('thumb-captures/log.json', JSON.stringify(log, null, 1))
console.log(JSON.stringify(log, null, 1))
