// 실제 앱을 띄워 조작하는 테스트. 모니터 2대 이상인 화면(DISPLAY)이 필요하다.
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
let pw
for (const b of [process.cwd() + '/', process.cwd() + '/e2e/', '/opt/node22/lib/node_modules/', '/usr/lib/node_modules/', '/usr/local/lib/node_modules/']) { try { pw = createRequire(b)('playwright'); break } catch { /* 다음 위치 */ } }
export const playwright = pw, SHOTS = process.env.SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let fails = 0
export async function test(name, fn) { const t = Date.now(); try { await fn(); console.log(`✓ ${name} (${Date.now() - t}ms)`) } catch (e) { fails++; console.log(`✗ ${name}\n    ${String(e.message).split('\n').slice(0, 6).join('\n    ')}`) } }
export const ok = (v, m) => { if (!v) throw new Error(m ?? 'false') }
export const eq = (a, b, m = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${m} 받은 값 ${x}, 기대 ${y}`) }
export async function until(fn, m = '시간 초과', ms = 6000) { let last; for (let t = 0; t < ms; t += 80) { try { last = await fn(); if (last) return last } catch (e) { last = e.message } await sleep(80) } throw new Error(`${m} (마지막 값: ${JSON.stringify(last)})`) }
/** 처음 설정이 뜨면 건너뛰고, 따로 정하지 않으면 모든 기능이 보이는 전문가 모드로 시작한다 */
export async function launch(data = mkdtempSync(path.join(os.tmpdir(), 'selah-e2e-')), { setup = false, mode = 'expert' } = {}) {
  const app = await pw._electron.launch({ executablePath: process.env.APP_BIN ?? 'node_modules/electron/dist/electron', args: [...(process.env.APP_BIN ? [] : ['.']), '--no-sandbox', '--disable-gpu'], env: { ...process.env, LC_ALL: 'C.UTF-8', SELAH_DATA: data }, timeout: 30000 })
  const errs = [], hook = (p) => { p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) }); p.on('pageerror', (e) => errs.push(e.message)) }
  app.on('window', hook)
  const page = await app.firstWindow(); hook(page); page.setDefaultTimeout(5000)
  page.on('filechooser', () => {}) // 계속 듣고 있어야 한다. 매번 새로 들으면 창이 먼저 열려 가끔 놓친다
  await page.waitForSelector('.app', { timeout: 15000 }); await sleep(500)
  if (!setup && (await page.locator('[data-setup-skip]').count())) { await page.locator('[data-setup-skip]').click(); await page.locator(`[data-uimode=${mode}]`).click(); await sleep(200) }
  const out = async (id) => until(async () => { const w = app.windows().find((x) => x.url().includes('screen=' + id)); return w && (await w.evaluate(() => !!document.querySelector('#root')?.firstChild)) ? w : null }, '출력 창이 없음: ' + id)
  return { app, page, errs, data, out, text: async (w) => (await w.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim(), wins: () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ url: w.webContents.getURL(), ...w.getBounds(), full: w.isAlwaysOnTop() }))),
    shot: (n, p = page) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png` }) : null), dialog: (paths) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: p }); dialog.showSaveDialog = async () => ({ canceled: false, filePath: p[0] }) }, paths),
    close: () => app.evaluate(({ app }) => app.exit(0)).catch(() => {}) }
}
export function done(t) { if (t?.errs.length) { console.log('✗ 콘솔 오류', [...new Set(t.errs)].slice(0, 5)); fails++ } process.exit(fails ? 1 : 0) }
export const clean = (d) => { try { rmSync(d, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) } catch { /* 임시 폴더라 남아도 된다 */ } }
