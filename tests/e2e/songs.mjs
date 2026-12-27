// 곡 채우기: 폴더째 가져오기, 여러 곡 붙여 넣기, 가사 찾기. 저사양 모드와 곡이 많을 때의 목록도 본다.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { launch, test, ok, eq, until, sleep, done, clean } from './harness.mjs'
const t = await launch(undefined, { mode: 'general' }), { page, app } = t
const dir = path.join(mkdtempSync(path.join(os.tmpdir(), 'selah-songs-')), '우리 찬양'); mkdirSync(path.join(dir, '안쪽'), { recursive: true })
for (let i = 1; i <= 400; i++) writeFileSync(path.join(dir, i % 2 ? '' : '안쪽', `시험곡 ${i}.txt`), `[1절]\n시험 가사 ${i}번 첫째 줄\n둘째 줄\n\n[후렴]\n모두 함께 ${i}`)
writeFileSync(path.join(dir, '빈 곡.txt'), '\n'); writeFileSync(path.join(dir, '옛날.ppt'), 'x'); writeFileSync(path.join(dir, '안쪽', '깨진.pro'), 'zz')
const file = page.locator('.mb1, .menubar, .tb').first()
const importDir = async () => { await page.locator('[data-tb=new], button:has-text("새로 만들기")').first().click(); const [f] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('곡 폴더 통째로 가져오기').click()]); await f.setFiles(dir); return page.locator('[data-imported]') }
await test('폴더째 가져오면 새 라이브러리에 모두 들어간다', async () => {
  const r = await importDir(); await r.waitFor({ timeout: 20000 }); eq(await r.getAttribute('data-imported'), '400'); const s = await r.innerText(); ok(s.includes('빈 곡.txt') && s.includes('깨진.pro'), s); ok(s.includes('.ppt 1'), s); await t.shot('folder')
  await page.getByRole('button', { name: '확인' }).click(); ok((await page.locator('.si', { hasText: '우리 찬양' }).count()) === 1); ok((await page.locator('.ih').innerText()).includes('400'))
})
await test('곡이 많으면 보이는 줄만 그리고, 끝까지 내려진다', async () => {
  ok((await page.locator('.items .it').count()) < 80, '줄 수'); await page.locator('.items').evaluate((e) => { e.scrollTop = e.scrollHeight }); await page.locator('.items [data-item="시험곡 400"]').waitFor(); await t.shot('list'); await page.locator('.items [data-item="시험곡 400"]').click(); await until(async () => (await page.locator('[data-pres] .ph b').first().innerText()) === '시험곡 400')
})
await test('가사로 찾는다', async () => { const i = page.locator('.sfoot input'); await i.fill('가사 237번'); await until(async () => (await page.locator('.items .it').count()) === 1); eq(await page.locator('.items .it').getAttribute('data-item'), '시험곡 237'); await i.fill('ㅁㄷㅎㄲ'); await until(async () => (await page.locator('.items .it').count()) > 10); await i.fill('') })
await test('다시 가져오면 같은 곡은 건너뛴다', async () => { const r = await importDir(); await r.waitFor({ timeout: 20000 }); eq(await r.getAttribute('data-imported'), '0'); ok((await r.innerText()).includes('이미 있는 400곡')); await page.getByRole('button', { name: '확인' }).click(); eq(await page.locator('.si', { hasText: '우리 찬양' }).count(), 1) })
await test('실행 취소 한 번으로 되돌린다', async () => { await page.keyboard.press('Control+z'); await until(async () => !(await page.locator('.si', { hasText: '우리 찬양' }).count())); await page.keyboard.press('Control+Shift+z'); await until(async () => (await page.locator('.si', { hasText: '우리 찬양' }).count()) === 1) })
await test('여러 곡을 한 번에 붙여 넣는다', async () => { await page.locator('button:has-text("새로 만들기")').first().click(); await page.getByText('여러 곡 한 번에 붙여 넣기').click(); await page.locator('.modal textarea').fill('# 시험 하나\n가\n나\n\n# 시험 둘\n다\n라'); await t.shot('bulk'); await page.getByRole('button', { name: '2곡 만들기' }).click(); await until(async () => (await page.locator('.toast', { hasText: '2곡' }).count()) > 0) })
await test('가사 찾기: 복사하고 돌아오면 붙고, 만들기를 눌러야 저장된다', async () => {
  await app.evaluate(({ shell, clipboard }) => { globalThis.opened = []; shell.openExternal = async (u) => { globalThis.opened.push(u) }; clipboard.writeText('전에 복사한 것\n둘째 줄') })
  await page.keyboard.press('Control+n'); await page.locator('.modal input.inp').first().fill('시험 셋'); await page.getByRole('button', { name: '가사 찾기' }).click(); await until(async () => (await app.evaluate(() => globalThis.opened.length)) === 1)
  eq(decodeURIComponent(await app.evaluate(() => globalThis.opened[0])), 'https://www.google.com/search?q=시험 셋 가사')
  await page.evaluate(() => dispatchEvent(new Event('focus'))); await sleep(200); eq(await page.locator('.modal textarea').inputValue(), '', '전에 복사한 글을 붙임')
  await app.evaluate(({ clipboard }) => clipboard.writeText('마  음\u00a0가사\r\n\r\n\r\n\r\n둘째 줄')); await page.evaluate(() => dispatchEvent(new Event('focus'))); await until(async () => (await page.locator('.modal textarea').inputValue()) === '마  음 가사\n\n둘째 줄'); await t.shot('find')
  await page.getByRole('button', { name: '만들고 다음 곡' }).click(); await until(async () => (await page.locator('.modal input.inp').first().inputValue()) === ''); await page.keyboard.press('Escape'); await page.keyboard.press('Control+f'); await page.locator('.modal input').fill('시험 셋'); await until(async () => (await page.locator('.modal').innerText()).includes('마  음 가사') || (await page.locator('.modal').innerText()).includes('마 음 가사')); await page.keyboard.press('Escape')
})
await test('찾는 곡이 없으면 바로 가사를 찾는다', async () => { await page.keyboard.press('Control+f'); await page.locator('.modal input').fill('없는 곡'); await page.getByRole('button', { name: '가사 찾기' }).click(); await until(async () => decodeURIComponent((await app.evaluate(() => globalThis.opened.at(-1))) ?? '').endsWith('없는 곡 가사')); eq(await page.locator('.modal input.inp').first().inputValue(), '없는 곡'); await page.keyboard.press('Escape') })
await test('저사양 모드: 미리보기는 정지 그림, 자막 화면은 움직인다', async () => {
  const set = async (v) => { await page.keyboard.press('Control+Comma'); await page.locator('.modal button', { hasText: new RegExp(`^${v}$`) }).first().click(); await page.keyboard.press('Escape') }
  await page.keyboard.press('Control+1'); await page.locator('.mg .mi').first().click(); const w = await t.out('sc-main'); await set('끄기'); await page.locator('[data-preview] video').first().waitFor(); await set('켜기')
  await until(async () => (await page.locator('[data-preview] video').count()) === 0); ok(await page.locator('[data-preview] img').first().evaluate((e) => e.naturalWidth > 0), '정지 그림'); const p = await until(() => w.evaluate(() => document.querySelector('video')?.currentTime)); await until(async () => (await w.evaluate(() => document.querySelector('video').currentTime)) !== p); ok((await w.evaluate(() => document.querySelector('video').currentSrc)).endsWith('.mp4'))
})
await test('처음 설정의 글자 모양은 크게 보여 주기만 한다', async () => { await page.getByText('도움말', { exact: true }).first().click(); await page.getByText('처음 설정 다시 하기').click(); await page.locator('.setup ol button', { hasText: '글자와 성경' }).click(); const g = page.locator('[data-themes]'); eq(await g.locator('button').count(), 0); ok((await g.locator('figure').first().boundingBox()).width >= 340); await t.shot('setup-text'); await g.scrollIntoViewIfNeeded(); await page.locator('.setup main').evaluate((e) => { e.scrollTop = 300 }); await t.shot('setup-text2'); ok(await page.locator('.setup main').evaluate((e) => e.scrollWidth <= e.clientWidth), '가로로 넘침') })
await t.close(); await sleep(600); clean(t.data); done(t)
