// node update.mjs <옛 버전> <새 버전> : 설치된 옛 버전이 새 버전으로 바뀌고 자료가 남는지 본다
import { launch, test, eq, until, sleep, done } from './harness.mjs'
const [from, to] = process.argv.slice(2)
let t = await launch(), { page } = t
const ver = () => t.app.evaluate(({ app }) => app.getVersion())
await test(`옛 버전 ${from}이 켜지고 새 버전을 받는다`, async () => {
  eq(await ver(), from); await page.keyboard.press('Control+Comma'); const c = page.getByPlaceholder('제목 줄과 리모컨에 표시됩니다'); await c.fill('은혜교회'); await c.press('Enter'); await page.locator('[data-set=update]').click()
  const s = page.locator('[data-update-state]'), b = page.getByRole('button', { name: '지금 확인' }); if (await b.isVisible()) await b.click(); await until(async () => (await s.getAttribute('data-update-state')) === 'ready', '받지 못함', 180000)
})
await test('다시 시작 버튼으로 업데이트한다', async () => { const gone = new Promise((r) => t.app.process().once('exit', r)); await page.getByRole('button', { name: '다시 시작해서 업데이트' }).click(); await gone })
await sleep(45000) // 설치하고 스스로 다시 켜질 시간
const { execSync } = await import('node:child_process'); await test('업데이트 뒤 저절로 다시 켜졌다', async () => { eq(execSync('tasklist /FI "IMAGENAME eq Selah Presenter.exe"').toString().includes('Selah'), true); execSync('taskkill /F /IM "Selah Presenter.exe" /T') }); await sleep(3000)
await test(`새 버전 ${to}이고 자료가 그대로다`, async () => { t = await launch(t.data); page = t.page; eq(await ver(), to); await page.keyboard.press('Control+Comma'); eq(await page.getByPlaceholder('제목 줄과 리모컨에 표시됩니다').inputValue(), '은혜교회') })
await t.close(); done(t)
