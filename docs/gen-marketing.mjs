import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const TPL = path.join(process.env.TEMP, 'mkdeck', 'deck.html')
const SHOTS = 'C:\\Users\\lenovo\\Desktop\\life-assistant-template\\docs\\screenshots'
const FONT = 'C:\\Users\\lenovo\\Desktop\\life-assistant-template\\web-app\\public\\fonts\\ZCOOLKuaiLe-Regular.woff2'
const OUT = 'C:\\Users\\lenovo\\Desktop\\售卖配图'
const PORT = 9551
const NAMES = ['01-封面', '02-信封交互', '03-功能清单', '04-技术亮点', '05-交付内容', '06-前后对比']

fs.mkdirSync(OUT, { recursive: true })

// 把模板里的占位符换成真实路径（file:// 形式）
const toFileUrl = p => 'file:///' + p.replace(/\\/g, '/').replace(/ /g, '%20')
let html = fs.readFileSync(TPL, 'utf8')
html = html
  .replace('FONT_URL', toFileUrl(FONT))
  .replace('SHOT_OVERVIEW', toFileUrl(path.join(SHOTS, '01-overview.png')))
  .replace('SHOT_BILLS', toFileUrl(path.join(SHOTS, '02-bills.png')))
  .replace('SHOT_TIMETABLE', toFileUrl(path.join(SHOTS, '03-timetable.png')))
  .replace('SHOT_ENVELOPE', toFileUrl(path.join(SHOTS, '04-envelope.png')))
const readyPath = path.join(process.env.TEMP, 'mkdeck', 'ready.html')
fs.writeFileSync(readyPath, html, 'utf8')

const sleep = ms => new Promise(r => setTimeout(r, ms))
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-mk-'))
const proc = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  '--force-color-profile=srgb', 'about:blank',
], { stdio: 'ignore' })

let targets = null
for (let i = 0; i < 80; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`)
    targets = await r.json()
    if (targets.some(t => t.type === 'page')) break
  } catch {}
  await sleep(250)
}
const page = targets.find(t => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = ev => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
}
await new Promise(r => { ws.onopen = r })
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id
  pending.set(i, m => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)))
  ws.send(JSON.stringify({ id: i, method, params }))
})
const ev = async expression => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval failed')
  return r.result?.value
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1350, deviceScaleFactor: 1, mobile: false })

for (let i = 0; i < NAMES.length; i++) {
  const url = toFileUrl(readyPath) + '?v=' + i + '#' + i
  await send('Page.navigate', { url })
  await sleep(1400)
  // 等图片和字体就绪
  await ev(`(async () => {
    await document.fonts.ready;
    const imgs = [...document.images];
    await Promise.all(imgs.map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r })));
    return imgs.length;
  })()`)
  await sleep(400)
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const file = path.join(OUT, NAMES[i] + '.png')
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'))
  console.log('✓', NAMES[i], Math.round(fs.statSync(file).size / 1024) + 'KB')
}

ws.close()
proc.kill()
console.log('输出目录:', OUT)