/** RTF → 일반 글. 한글(\uN, cp949 \'xx)을 모두 처리한다. */
const SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'expandedcolortbl', 'listtable', 'listoverridetable', 'header', 'footer', 'generator', 'themedata', 'datastore', 'object'])
const CP: Record<string, string> = { '949': 'euc-kr', '932': 'shift_jis', '936': 'gbk', '950': 'big5', '65001': 'utf-8', '10003': 'euc-kr' }
const CHARSET: Record<string, string> = { '129': 'euc-kr', '128': 'shift_jis', '134': 'gbk', '136': 'big5' }

export function rtfToText(src: string): string {
  if (!src.startsWith('{\\rtf')) return src
  let enc = 'windows-1252'
  const m = src.match(/\\ansicpg(\d+)/)
  if (m && CP[m[1]]) enc = CP[m[1]]
  // 글꼴별 문자 집합
  const fonts: Record<string, string> = {}
  for (const f of src.matchAll(/\\f(\d+)(?:\\[a-z]+\d*)*?\\fcharset(\d+)/g)) if (CHARSET[f[2]]) fonts[f[1]] = CHARSET[f[2]]
  let out = '', bytes: number[] = []
  interface St { skip: boolean; uc: number; enc: string }
  const stack: St[] = []
  let st: St = { skip: false, uc: 1, enc }
  let drop = 0
  const flush = () => { if (bytes.length) { try { out += new TextDecoder(st.enc).decode(new Uint8Array(bytes)) } catch { /* 알 수 없는 인코딩 */ } bytes = [] } }
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '{') { flush(); stack.push({ ...st }); i++; continue }
    if (c === '}') { flush(); st = stack.pop() ?? st; i++; continue }
    if (c === '\\') {
      const n = src[i + 1]
      if (n === "'") { const b = parseInt(src.slice(i + 2, i + 4), 16); i += 4; if (drop > 0) { drop--; continue } if (!st.skip) bytes.push(b); continue }
      if (n === '\\' || n === '{' || n === '}') { flush(); if (!st.skip) out += n; i += 2; continue }
      if (n === '*') { st.skip = true; i += 2; continue }
      if (n === '~') { flush(); if (!st.skip) out += ' '; i += 2; continue }
      if (n === '\n' || n === '\r') { flush(); if (!st.skip) out += '\n'; i += n === '\r' && src[i + 2] === '\n' ? 3 : 2; continue }
      const w = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(src.slice(i, i + 48))
      if (!w) { i += 2; continue }
      flush(); i += w[0].length
      const k = w[1], v = w[2]
      if (SKIP.has(k)) st.skip = true
      else if (k === 'uc') st.uc = Number(v ?? 1)
      else if (k === 'f' && v !== undefined) st.enc = fonts[v] ?? enc
      else if (st.skip) continue
      else if (k === 'u' && v !== undefined) { let cp = Number(v); if (cp < 0) cp += 65536; out += String.fromCharCode(cp); drop = st.uc }
      else if (k === 'par' || k === 'line') out += '\n'
      else if (k === 'tab') out += '\t'
      else if (k === 'emdash') out += '—'
      else if (k === 'endash') out += '–'
      else if (k === 'lquote') out += '‘'
      else if (k === 'rquote') out += '’'
      else if (k === 'ldblquote') out += '“'
      else if (k === 'rdblquote') out += '”'
      else if (k === 'bullet') out += '•'
      continue
    }
    if (c === '\r' || c === '\n') { i++; continue }
    if (drop > 0) { drop--; i++; continue }
    flush(); if (!st.skip) out += c
    i++
  }
  flush()
  return out.replace(/\u2028/g, '\n').replace(/\u0000/g, '').split('\n').map((l) => l.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '')
}
