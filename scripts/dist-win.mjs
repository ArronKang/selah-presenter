// Windows 설치 파일을 만든다. Windows·macOS·Linux 어디서나 돌아간다.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
if (process.platform === 'linux') {
  // 제거 프로그램을 꺼낼 때 Wine으로 실행하는 대신, macOS에서 쓰는 파일 해석 방식을 쓴다
  const v = require(require.resolve('app-builder-lib').replace(/index\.js$/, 'util/macosVersion.js'))
  v.isMacOsCatalina = () => true
}
const { build, Platform, Arch } = require('electron-builder')
const out = await build({ targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64), publish: 'never' })
console.log(out.join('\n'))
