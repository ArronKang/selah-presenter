import { readdirSync, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { launch, test, ok, eq, until, sleep, done, clean, playwright, SHOTS } from './harness.mjs'
let t = await launch(), { page } = t; const tmp = mkdtempSync(path.join(os.tmpdir(), 'selah-x-')), errs = [...t.errs]
const br = await playwright.chromium.launch(), side = (n) => page.locator('.lct').getByText(n, { exact: true }).first(), PORT = 20000 + Math.floor(Math.random() * 20000)
const txt = async (p) => (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim()
let obs, phone
await test('네트워크 송출을 켠다', async () => {
  await page.keyboard.press('Control+Comma'); await page.locator('[data-set=network]').click(); const n = page.getByLabel('포트'); await n.fill(String(PORT)); await n.press('Enter'); const pin = page.getByPlaceholder('예: 0316'); await pin.fill('0316'); await pin.press('Enter'); await page.getByText('꺼짐', { exact: true }).click(); await until(async () => (await page.locator('.modal').innerText()).includes('켜짐')); await t.shot('net'); await page.keyboard.press('Escape')
})
await test('OBS 브라우저 소스: 투명 배경 하단 자막', async () => {
  obs = await (await br.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); await obs.goto(`http://127.0.0.1:${PORT}/output?screen=sc-cast`)
  await side('나 같은 죄인 살리신').click(); await sleep(300); await page.locator('.sl', { hasText: '주 은혜 놀라워' }).first().click(); await until(async () => (await txt(obs)).includes('나 같은 죄인')); await sleep(600)
  const b = await obs.locator('.sv-text').first().boundingBox(); ok(b.y > 600, '하단이 아님 ' + b.y); eq(await obs.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelectorAll('video').length]), ['rgba(0, 0, 0, 0)', 0]); if (SHOTS) await obs.screenshot({ path: SHOTS + '/obs.png', omitBackground: true })
})
await test('휴대폰 리모컨: 비밀번호를 물어본다', async () => { phone = await (await br.newContext({ ...playwright.devices['iPhone 14'] })).newPage(); await phone.goto(`http://127.0.0.1:${PORT}/remote`); await phone.getByText('비밀번호를 입력하세요').waitFor(); await phone.getByLabel('비밀번호').fill('0316'); await phone.getByRole('button', { name: '연결' }).click(); await phone.locator('.sl').first().waitFor() })
await test('휴대폰 리모컨: 다음·이전·바로 가기·지우기', async () => {
  const a = await txt(obs); await phone.locator('.nx').click(); await until(async () => { const b = await txt(obs); return b !== a && !b.includes('나 같은 죄인') && b }); await phone.getByLabel('이전').click(); await until(async () => (await txt(obs)).includes('나 같은 죄인')); await sleep(300); if (SHOTS) await phone.screenshot({ path: SHOTS + '/phone.png' })
  await phone.locator('.sl', { hasText: '이제껏 내가' }).first().click(); await until(async () => (await txt(obs)).includes('이제껏 내가')); await phone.getByText('자막지우기').or(phone.locator('footer .red')).first().click(); await until(async () => (await txt(obs)) === '')
})
await test('휴대폰 리모컨: 순서와 도구', async () => { await phone.getByRole('button', { name: '순서' }).click(); await phone.getByRole('button', { name: '주기도문' }).click(); await until(async () => (await txt(obs)).length > 3); await phone.getByRole('button', { name: '도구' }).click(); await phone.getByLabel('스테이지 메시지').fill('두 번 반복'); await phone.getByRole('button', { name: '보내기' }).click(); await phone.getByRole('button', { name: '숨기기' }).waitFor(); if (SHOTS) await phone.screenshot({ path: SHOTS + '/phone2.png' }) })
await test('이미지로 내보낸다', async () => {
  await t.dialog([tmp]); await side('예수 사랑하심은').click(); await sleep(200); await page.evaluate(() => 0); await side('예수 사랑하심은').click({ button: 'right' }); await page.locator('.menu').getByText('이미지로 내보내기…').click(); await page.getByRole('button', { name: '내보내기…' }).click()
  const n = await until(async () => { const l = readdirSync(tmp); return (await page.locator('.modal').count()) === 0 && l.length > 5 && l.length }, '파일 없음', 20000); const f = readdirSync(tmp).sort(); const s = statSync(path.join(tmp, f[1])).size; ok(s > 5000, `${n}장, 빈 이미지? ${s}`); const d = readFileSync(path.join(tmp, f[0])); eq([d.readUInt32BE(16), d.readUInt32BE(20)], [1920, 1080])
})
await test('묶음 파일로 내보낸다', async () => { const f = path.join(tmp, 'x.selah'); await t.dialog([f]); await side('예수 사랑하심은').click({ button: 'right' }); await page.locator('.menu').getByText('묶음 파일로 내보내기…').click(); await page.getByRole('button', { name: '내보내기…' }).click(); await until(() => existsSync(f) && statSync(f).size > 1000) })
await test('백업을 만든다', async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Control+Comma'); await page.locator('[data-set=data]').click(); await page.getByRole('button', { name: '지금 백업' }).click(); await until(async () => (await page.locator('.modal .tab tr').count()) >= 1); await t.shot('backup'); await page.locator('[data-set=general]').click(); const c = page.getByPlaceholder('제목 줄과 리모컨에 표시됩니다'); await c.fill('은혜교회'); await c.press('Enter'); await page.keyboard.press('Escape') })
await test('끌 때 저장하고, 다시 켜면 그대로다', async () => {
  await page.keyboard.press('Control+n'); await page.getByPlaceholder('제목').fill('저장 확인'); await page.locator('.modal textarea').fill('저장되는 가사'); await page.getByRole('button', { name: /^만들기/ }).click(); await until(async () => (await page.locator('.sl', { hasText: '저장되는 가사' }).count()) === 1)
  const closed = t.app.waitForEvent('close'); await t.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html')).close() }); await closed; errs.push(...t.errs)
  t = await launch(t.data); page = t.page; ok((await page.locator('.titlebar').innerText()).includes('은혜교회'), '교회 이름'); await until(async () => side('저장 확인').isVisible()); await until(async () => (await t.app.evaluate(() => 1)) === 1)
})
await test('송출 중에 끄려고 하면 먼저 묻는다', async () => { await t.app.evaluate(({ dialog }) => { globalThis.asked = 0; dialog.showMessageBox = async () => { globalThis.asked++; return { response: 1 } } }); await page.keyboard.press('Control+1'); await t.out('sc-main'); await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html')).close()); await sleep(300); eq(await t.app.evaluate(() => globalThis.asked), 1); ok(await page.locator('.app').isVisible()) })
await br.close(); await t.close(); clean(t.data); clean(tmp); done({ errs: [...errs, ...t.errs] })
