// 설치된 앱을 켜서 핵심 기능을 확인한다. 모니터가 한 대여도 된다(청중 화면은 창으로 뜬다).
import { launch, test, ok, until, sleep, done, clean } from './harness.mjs'
const t = await launch(), { page } = t
await test('조작 화면이 뜬다', async () => { await page.locator('.sl', { hasText: '환영합니다' }).first().waitFor(); await t.shot('main') })
await test('청중 화면에 가사가 나간다', async () => {
  await page.keyboard.press('Control+1'); await page.locator('.lct').getByText('나 같은 죄인 살리신', { exact: true }).first().click(); await page.locator('.sl', { hasText: '주 은혜 놀라워' }).first().click()
  const w = await t.out('sc-main'); await until(async () => (await t.text(w)).includes('나 같은 죄인')); await sleep(900); await t.shot('live'); await t.shot('audience', w); const b = (await t.wins()).find((x) => x.url.includes('sc-main')); console.log('  출력 창', b.width, b.height)
})
await test('스페이스로 넘기고 F1로 지운다', async () => { const w = await t.out('sc-main'), a = await t.text(w); await page.keyboard.press('Space'); await until(async () => (await t.text(w)) !== a); await page.keyboard.press('F1'); await until(async () => (await t.text(w)) === '') })
await test('성경을 찾아 띄운다', async () => { await page.keyboard.press('Control+b'); await page.locator('[data-bible] .big input').fill('시 23:1'); await until(async () => (await page.locator('[data-verse="시편 23:1"]').count()) === 1); await page.locator('[data-verse]').first().click(); const w = await t.out('sc-main'); await until(async () => (await t.text(w)).includes('나의 목자')); await sleep(500); await t.shot('bible') })
await test('배경 영상이 재생된다', async () => { const w = await t.out('sc-main'); await page.keyboard.press('Control+Shift+1'); await page.getByText('딥 오션').first().click(); const at = () => w.evaluate(() => document.querySelector('video')?.currentTime ?? 0); const a = await until(at); await until(async () => (await at()) !== a) })
await test('업데이트 설정이 열린다', async () => { await page.keyboard.press('Control+Comma'); await page.locator('[data-set=update]').click(); const s = await page.locator('[data-update-state]').getAttribute('data-update-state'); ok(process.platform === 'linux' ? s === 'off' : s !== 'off', s); await t.shot('update') })
await t.close(); clean(t.data); done(t)
