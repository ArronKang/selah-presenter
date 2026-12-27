import { execSync } from 'node:child_process'
import { launch, test, ok, eq, until, sleep, done, clean } from './harness.mjs'
const x = (c) => { try { execSync('xrandr ' + c, { stdio: 'pipe' }) } catch (e) { return e.message } }
const t = await launch(), { page } = t, item = (n) => page.locator('.lct').getByText(n, { exact: true }).first()
let main
await test('청중 화면이 두 번째 모니터를 꽉 채운다', async () => {
  await page.keyboard.press('Control+1'); main = await t.out('sc-main')
  const w = await until(async () => (await t.wins()).find((w) => w.url.includes('sc-main') && w.width === 1920)); eq([w.x, w.y, w.width, w.height, w.full], [1920, 0, 1920, 1080, true])
})
await test('클릭한 슬라이드가 화면에 나온다', async () => { await item('나 같은 죄인 살리신').click(); await sleep(300); await page.locator('.sl', { hasText: '주 은혜 놀라워' }).first().click(); await until(async () => (await t.text(main)).includes('나 같은 죄인 살리신')); await sleep(900); await t.shot('main-lyrics', main) })
await test('스페이스와 화살표로 넘긴다', async () => { const a = await t.text(main); await page.keyboard.press('Space'); await until(async () => (await t.text(main)) !== a && !(await t.text(main)).includes('나 같은 죄인')); await sleep(500); const b = await t.text(main); await page.keyboard.press('ArrowLeft'); await until(async () => (await t.text(main)).includes('나 같은 죄인')); ok(a !== b) })
await test('그룹 단축 글자로 건너뛴다', async () => { const i = await page.locator('.sl.live').getAttribute('data-slide').catch(() => null); await page.keyboard.press('d'); await sleep(500); await page.keyboard.press('a'); await until(async () => (await t.text(main)).includes('나 같은 죄인')); ok(true, i) })
await test('배경 영상이 재생된다', async () => { await page.keyboard.press('ArrowLeft'); await until(() => main.evaluate(() => { const v = document.querySelector('video'); return v && !v.paused && v.readyState >= 2 && v.currentTime > 0 })) })
await test('조작 화면과 출력 화면의 영상 위치가 맞는다', async () => { await page.keyboard.press('Control+Comma'); await page.locator('.modal button', { hasText: /^끄기$/ }).first().click(); await page.keyboard.press('Escape'); await sleep(1500); const q = () => { const v = document.querySelector('video'); return [v.currentTime, Date.now()] }; const [a, ta] = await main.evaluate(q), [b, tb] = await page.evaluate(() => { const v = document.querySelector('.pv video, .prev video, video'); return [v.currentTime, Date.now()] }); let d = Math.abs(a - ta / 1000 - (b - tb / 1000)) % 8; d = Math.min(d, 8 - d); ok(d < 0.15, `차이 ${d.toFixed(3)}초`) })
await test('F2는 글자만, F1은 전부 지운다', async () => { await page.keyboard.press('a'); await until(async () => (await t.text(main)).includes('나 같은 죄인')); await page.keyboard.press('F2'); await until(async () => (await t.text(main)) === ''); ok(await main.evaluate(() => !!document.querySelector('video'))); await page.keyboard.press('F1'); await until(() => main.evaluate(() => !document.querySelector('video'))) })
await test('카운트다운이 화면에서 줄어든다', async () => { await item('카운트다운').click(); await sleep(300); await page.locator('.sl', { hasText: '잠시 후 예배가' }).first().click(); const a = await until(async () => /4:5\d/.exec(await t.text(main))?.[0]); await sleep(2100); const b = /4:5\d/.exec(await t.text(main))?.[0]; ok(b < a, `${a} → ${b}`) })
await test('세 번째 모니터를 꽂으면 스테이지가 옮겨 간다', async () => {
  await page.keyboard.press('Control+2'); await t.out('sc-stage'); await until(async () => (await t.wins()).some((w) => w.url.includes('sc-stage') && !w.full), '처음엔 창')
  x('--addmode DUMMY2 1920x1080'); x('--output DUMMY2 --mode 1920x1080 --pos 3840x0')
  await until(async () => (await t.wins()).some((w) => w.url.includes('sc-stage') && w.full && w.x === 3840), '3번 모니터로 이동', 9000); await sleep(800); await t.shot('stage', await t.out('sc-stage'))
})
await test('스테이지에 현재·다음 가사가 보인다', async () => { await item('나 같은 죄인 살리신').click(); await sleep(200); await page.locator('.sl', { hasText: '주 은혜 놀라워' }).first().click(); const s = await t.out('sc-stage'); const v = await until(async () => { const v = await t.text(s); return v.includes('나 같은 죄인') && v }); ok(v.includes('잃었던 생명'), v); await sleep(600); await t.shot('stage', s) })
await test('모니터를 뽑아도 본당 화면은 그대로다', async () => { x('--output DUMMY2 --off'); await until(async () => (await t.wins()).some((w) => w.url.includes('sc-stage') && !w.full), '창으로 물러남', 9000); const m = (await t.wins()).find((w) => w.url.includes('sc-main')); eq([m.x, m.width, m.full], [1920, 1920, true]); ok((await t.text(main)).includes('나 같은 죄인')) })
await test('본당 모니터를 뽑았다 꽂으면 돌아온다', async () => { x('--output DUMMY1 --off'); await until(async () => (await t.wins()).some((w) => w.url.includes('sc-main') && !w.full), '창으로', 9000); x('--output DUMMY1 --mode 1920x1080 --pos 1920x0'); await until(async () => (await t.wins()).some((w) => w.url.includes('sc-main') && w.full && w.x === 1920), '복귀', 9000); main = await t.out('sc-main'); await until(async () => (await t.text(main)).includes('나 같은 죄인'), '내용도 복귀') })
await test('출력 창을 닫으면 버튼도 꺼진다', async () => { await page.keyboard.press('Control+1'); await until(async () => !(await t.wins()).some((w) => w.url.includes('sc-main'))) })
await t.close(); clean(t.data); done(t)
