// 처음 설정 화면과 일반 모드
import { launch, test, ok, eq, until, sleep, done, clean } from './harness.mjs'
let t = await launch(undefined, { setup: true }), { page } = t; const errs = []
const btn = (n) => page.locator('.setup').getByRole('button', { name: n, exact: true }), tb = (id) => page.locator(`.toolbar [data-tb=${id}]`), item = (n) => page.locator('.lct').getByText(n, { exact: true }).first()
const bgOf = (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor), BLUE = 'rgb(10, 99, 216)'
await test('처음 켜면 설정 화면이 뜨고 끝까지 마칠 수 있다', async () => {
  await page.getByPlaceholder('예: 은혜교회').fill('은혜교회'); await t.shot('s0'); await page.keyboard.press('Enter'); await page.locator('[data-setup-mode=general].on').waitFor(); await t.shot('s1')
  await btn('다음').click(); await page.locator('.dp').first().waitFor(); const two = (await page.locator('.dp:not(.none)').count()) > 1; eq(await page.locator('.dp.on').count(), two ? 1 : 0); ok(await page.locator('.dp').first().isDisabled(), '조작 화면을 고를 수 있음'); await t.shot('s2'); await btn('다음').click()
  await page.locator('[data-themes] figure').first().waitFor(); eq(await page.locator('[data-themes] button').count(), 0); await t.shot('s3'); await btn('다음').click(); await t.shot('s4'); await btn('시작하기').click(); eq(await page.locator('.setup').count(), 0); ok((await page.locator('.titlebar .t').innerText()).startsWith('은혜교회'))
})
await test('일반 모드는 배치는 같고 어려운 기능을 숨긴다', async () => {
  for (const c of ['.side', '.main', '.right', '.mb']) ok(await page.locator(c).first().isVisible(), c); for (const id of ['reflow', 'more', 'look', 'live', 'stage']) eq(await tb(id).count(), 0, id)
  for (const id of ['search', 'text', 'theme', 'show', 'edit', 'bible', 'media', 'audience', 'settings']) eq(await tb(id).count(), 1, id); eq((await page.locator('.ptabs').innerText()).split(/\s+/).filter(Boolean), ['오디오', '타이머', '메시지'])
})
let main
await test('F5로 쇼를 시작하고 Enter로 넘기고 .으로 검게 한다', async () => {
  await item('나 같은 죄인 살리신').click(); await sleep(200); await t.shot('g-show'); await page.keyboard.press('F5'); main = await t.out('sc-main'); await tb('end').waitFor(); await page.keyboard.press('Enter'); await until(async () => (await t.text(main)).includes('나 같은 죄인')); await sleep(900); await t.shot('g-live')
  await page.keyboard.press('.'); await until(async () => (await t.text(main)) === ''); await page.keyboard.press('.'); await until(async () => (await t.text(main)).includes('나 같은 죄인'))
})
await test('Esc는 물어본 뒤 쇼를 끝낸다', async () => {
  await page.keyboard.press('Escape'); await page.locator('.modal').getByText('쇼를 끝낼까요').waitFor(); await page.locator('.modal').getByRole('button', { name: '취소' }).click(); ok(await tb('end').isVisible()); await page.keyboard.press('Escape'); await page.locator('.modal').getByRole('button', { name: '끝내기' }).click(); await tb('start').waitFor(); await until(async () => !(await t.wins()).some((w) => w.url.includes('sc-main')))
})
await test('고른 슬라이드부터 시작해도 배경이 함께 나온다', async () => {
  await page.locator('.sl', { hasText: '잃었던 생명' }).first().click(); await page.keyboard.press('F1'); await page.keyboard.press('Shift+F5'); main = await t.out('sc-main'); await until(async () => (await t.text(main)).includes('잃었던 생명')); await until(() => main.evaluate(() => !!document.querySelector('video'))); await tb('end').click(); await page.locator('.modal').getByRole('button', { name: '끝내기' }).click()
})
await test('편집: 탭 없이 글자 크기를 바꾸고 곡 전체에 적용한다', async () => {
  await tb('edit').click(); await page.locator('[data-easy]').waitFor(); eq(await page.locator('.insp .tabs').count(), 0); const n = page.locator('[data-easy]').getByLabel('글자 크기', { exact: true }), a = Number(await n.inputValue()); await page.locator('[data-easy]').getByRole('button', { name: '크게' }).click(); await until(async () => Number(await n.inputValue()) > a)
  await page.getByRole('button', { name: '이 모양을 곡 전체에 적용' }).click(); await sleep(3600); await t.shot('g-edit'); await page.locator('.ed-l .es').nth(3).click(); await until(async () => Number(await n.inputValue()) > a)
})
await test('편집: 목록에서 Enter로 새 슬라이드, Delete로 삭제', async () => {
  const es = page.locator('.ed-l .es'), n = await es.count(); await page.keyboard.press('Enter'); await until(async () => (await es.count()) === n + 1); await page.keyboard.press('Delete'); await until(async () => (await es.count()) === n); const on = () => page.locator('.ed-l .es').evaluateAll((l) => l.findIndex((x) => x.classList.contains('on'))); const i = await on(); await page.keyboard.press('ArrowUp'); await until(async () => (await on()) === i - 1)
})
await test('배경을 곡 전체에 바꾼다', async () => { await tb('bg').click(); await page.locator('[data-bg]').nth(3).waitFor(); await sleep(300); await t.shot('g-bg'); await page.locator('[data-bg=bg-dawn-hills]').click(); await page.keyboard.press('Escape'); await until(() => page.evaluate(() => [...document.querySelectorAll('.ed-l .es')].slice(0, 4).every((e) => e.innerHTML.includes('dawn-hills')))) })
await test('전문가 기능 단축키는 알려 주고 막는다', async () => { await page.getByRole('button', { name: '완료' }).click(); await page.keyboard.press('Control+l'); await page.getByText('전문가 모드에서 쓰는 기능입니다').waitFor(); eq(await page.locator('.modal').count(), 0) })
await test('메뉴·도구 막대·탭에 마우스를 올리면 파란색', async () => {
  for (const [n, h, b] of [['메뉴', '.menubar button >> nth=5', null], ['도구 막대', '[data-tb=settings]', '[data-tb=settings] > span >> nth=0'], ['오른쪽 탭', '.ptabs button:not(.on) >> nth=0', null]]) { await page.locator(h).hover(); await sleep(60); eq(await bgOf(page.locator(b ?? h)), BLUE, n) }
  await tb('settings').click(); eq(await page.locator('[data-set]').evaluateAll((l) => l.map((x) => x.dataset.set)), ['general', 'screens', 'audio', 'bible', 'data', 'update']); const s = page.locator('[data-set=audio]'); await s.hover(); await sleep(60); eq(await bgOf(s), BLUE, '설정 탭'); await t.shot('g-set')
  const sel = page.locator('.modal select').first(); await sel.click(); await sleep(200); const o = sel.locator('option').nth(2); await o.hover(); await sleep(80); eq(await bgOf(o), BLUE, '펼침 목록'); await t.shot('g-sel'); await page.keyboard.press('Escape'); await sleep(150); eq(await page.locator('.modal').count(), 1, 'Esc가 설정 창까지 닫음'); await page.locator('[data-set=screens]').click(); await sleep(200); await t.shot('g-screens'); await page.locator('.modal header .ib').click()
})
await test('성경 화면', async () => { await tb('bible').click(); await page.locator('[data-bible] .big input').fill('시 23:1'); await until(async () => (await page.locator('[data-verse="시편 23:1"]').count()) === 1); await t.shot('g-bible'); await page.keyboard.press('Control+Shift+1') })
await test('송출 중에 모드를 바꿔도 화면은 그대로다', async () => {
  await item('나 같은 죄인 살리신').click(); await page.locator('.sl', { hasText: '주 은혜 놀라워' }).first().click(); await page.keyboard.press('Control+1'); main = await t.out('sc-main'); await until(async () => (await t.text(main)).includes('나 같은 죄인')); await page.locator('[data-uimode=expert]').click(); await tb('stage').click(); await sleep(400); await t.shot('x-live'); eq(await page.locator('.ptabs button').count(), 6)
  await page.locator('[data-uimode=general]').click(); ok(await tb('stage').isVisible(), '켜진 스테이지를 끌 수 없음'); await tb('stage').click(); await until(async () => (await tb('stage').count()) === 0); ok((await t.text(main)).includes('나 같은 죄인'))
})
await test('창이 작아도 도구 막대가 넘치지 않는다', async () => { for (const m of ['general', 'expert']) { await page.locator(`[data-uimode=${m}]`).click(); await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('screen=')).setBounds({ x: 0, y: 0, width: 1024, height: 640 })); await sleep(500); await t.shot('small-' + m); const o = await page.locator('.toolbar').evaluate((e) => [e.scrollWidth, e.clientWidth]); ok(o[0] <= o[1], m + ' ' + o); ok((await page.locator('.items').first().evaluate((e) => e.clientHeight)) > 60, '곡 목록이 가려짐') } })
await test('다시 켜면 설정 화면 없이 고른 모드로 열린다', async () => { await page.locator('[data-uimode=general]').click(); await sleep(1200); errs.push(...t.errs); await t.close(); await sleep(500); t = await launch(t.data, { setup: true }); page = t.page; eq(await page.locator('.setup').count(), 0); eq(await page.locator('[data-uimode=general]').getAttribute('aria-pressed'), 'true') })
await t.close(); clean(t.data); t.errs.push(...errs); done(t)
