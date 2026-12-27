// 자료를 잃지 않는지: 백업 복원, 묶음 다시 가져오기, 끌어다 놓기, 손상된 자료로 시작하기
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { launch, test, ok, eq, until, sleep, done, clean } from './harness.mjs'
let t = await launch(), { page } = t; const tmp = mkdtempSync(path.join(os.tmpdir(), 'selah-r-')), errs = [], lib = path.join(t.data, 'library')
const side = (n) => page.locator('.lct').getByText(n, { exact: true }), openLib = async (n) => { await page.locator('.si', { hasText: n }).first().click(); await sleep(250) }
const del = async (n) => { await side(n).first().click({ button: 'right' }); await page.locator('.menu').getByText('라이브러리에서 삭제…').click(); await page.locator('.modal').getByRole('button', { name: '삭제' }).click(); await until(async () => (await side(n).count()) === 0, n + ' 삭제 안 됨') }
const data = async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Control+Comma'); await page.locator('[data-set=data]').click() }
await openLib('찬양')
await test('묶음 파일로 내보내고, 지운 뒤, 다시 가져온다', async () => {
  const f = path.join(tmp, '한 곡.selah'); await t.dialog([f]); await side('나 같은 죄인 살리신').first().click({ button: 'right' }); await page.locator('.menu').getByText('묶음 파일로 내보내기…').click(); await page.getByRole('button', { name: '내보내기…' }).click(); await until(() => existsSync(f) && statSync(f).size > 1000); await until(async () => (await page.locator('.modal').count()) === 0)
  await side('나 같은 죄인 살리신').first().click(); await sleep(200); const before = await page.locator('.sl').allInnerTexts(); await del('나 같은 죄인 살리신')
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Control+i')]); await fc.setFiles(f); await until(async () => (await side('나 같은 죄인 살리신').count()) >= 1); await side('나 같은 죄인 살리신').first().click(); await sleep(300); eq(await page.locator('.sl').allInnerTexts(), before, '슬라이드가 다름')
})
await test('백업한 뒤 지운 곡을 백업에서 되돌린다', async () => {
  await data(); await page.getByRole('button', { name: '지금 백업' }).click(); await until(async () => (await page.locator('.modal .tab tr', { hasText: '수동' }).count()) === 1); await page.keyboard.press('Escape')
  await openLib('찬양'); await del('내 주를 가까이'); await data(); await page.locator('.modal .tab tr', { hasText: '수동' }).getByRole('button', { name: '복원' }).click(); await page.getByText('계속할까요?').waitFor(); await page.getByRole('button', { name: '복원', exact: true }).last().click(); await sleep(400); await page.keyboard.press('Escape'); await openLib('찬양'); await until(async () => (await side('내 주를 가까이').count()) === 1)
})
await test('가사 파일을 끌어다 놓아 가져온다', async () => {
  const dt = await page.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(['첫 줄입니다\n둘째 줄입니다\n\n다음 장입니다'], '끌어온 가사.txt', { type: 'text/plain' })); return d })
  await page.dispatchEvent('.main', 'dragover', { dataTransfer: dt }); await page.dispatchEvent('.main', 'drop', { dataTransfer: dt }); await until(async () => (await page.locator('.sl', { hasText: '다음 장입니다' }).count()) >= 1)
})
await test('목록 파일이 깨져도 바로 전 상태로 열고 알려 준다', async () => {
  await sleep(1200); await again0(); writeFileSync(path.join(lib, 'workspace.json'), '{"libraries":['); await start(); await page.getByText('목록 파일이 손상되어 되살렸습니다').waitFor(); await t.shot('recovered'); await page.getByRole('button', { name: '확인' }).click(); await openLib('찬양'); eq(await side('내 주를 가까이').count(), 1)
})
await test('목록 파일을 읽을 수 없으면 저장을 멈추고 원래 자료를 지킨다', async () => {
  await sleep(1000); await again0(); const w = path.join(lib, 'workspace.json'), keep = w + '.보관', n = readdirSync(path.join(lib, 'presentations')).length, b = readdirSync(path.join(lib, 'backups')).length; renameSync(w, keep); mkdirSync(w); const orig = readFileSync(keep, 'utf8')
  await start(); await page.getByText('저장된 자료를 열지 못했습니다').waitFor(); await t.shot('locked'); await page.getByRole('button', { name: '확인' }).click(); await openLib('찬양'); await del('나 같은 죄인 살리신'); await sleep(1200); await again0()
  ok(statSync(w).isDirectory(), '목록 파일을 건드림'); eq(readdirSync(path.join(lib, 'presentations')).length, n, '곡 파일 수'); eq(readdirSync(path.join(lib, 'backups')).length, b, '백업 수'); rmdirSync(w); writeFileSync(w, orig); await start(); eq(await page.locator('.modal').count(), 0); await openLib('찬양'); eq(await side('나 같은 죄인 살리신').count(), 1)
})
async function again0() { errs.push(...t.errs); await t.close(); await sleep(500) }
async function start() { t = await launch(t.data); page = t.page }
await t.close(); clean(tmp); clean(t.data); t.errs.push(...errs); done(t)
