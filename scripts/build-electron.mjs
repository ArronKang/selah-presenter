import { build } from 'esbuild'
import { cpSync, existsSync, rmSync } from 'node:fs'
rmSync('dist-electron', { recursive: true, force: true })
await build({ entryPoints: { main: 'electron/main.ts', preload: 'electron/preload.ts' }, outdir: 'dist-electron', outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'bufferutil', 'utf-8-validate'], minify: false, legalComments: 'none' })
// 한글 PDF에 필요한 문자표
if (existsSync('dist')) cpSync('node_modules/pdfjs-dist/cmaps', 'dist/cmaps', { recursive: true })
console.log('dist-electron 완료')
