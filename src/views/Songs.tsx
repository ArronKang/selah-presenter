import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Modal, Sel } from '../ui/base'
import { doc, edit, useDoc } from '../store/doc'
import { closeModal, setUI, toast } from '../store/ui'
import { addPresentations, defaultLib, lyricsToPres, parseLyrics, uniqueName } from '../store/ops'
import { importDocs, isDocFile } from '../lib/import'
import { songKey, splitSongs } from '../lib/songs'
import { uid } from '../model/make'
import type { Presentation } from '../model/types'
import { L } from '../lib/i18n'

/** 이름이 겹치지 않게 하고 이미 있는 곡은 뺀다 */
function fresh(list: Presentation[], keys: Set<string>, names: Set<string>) {
  const out: Presentation[] = []
  for (const p of list) {
    const k = songKey(p)
    if (keys.has(k)) continue
    keys.add(k)
    const base = p.name; let nm = base
    for (let i = 2; names.has(nm); i++) nm = `${base} ${i}`
    names.add(nm); out.push({ ...p, name: nm })
  }
  return out
}
const known = () => { const l = Object.values(doc().presentations); return { keys: new Set(l.map(songKey)), names: new Set(l.map((p) => p.name)) } }

/** 여러 곡을 한 번에 붙여 넣는다 */
export function BulkSongs() {
  const libs = useDoc((s) => s.doc.libraries), [text, setText] = useState(''), [lib, setLib] = useState(defaultLib())
  const list = useMemo(() => splitSongs(text), [text])
  const go = () => {
    const s = doc().settings, k = known()
    const r = fresh(list.map((x) => lyricsToPres(x.title, lib, parseLyrics(x.text, s.linesPerSlide), s.defaultThemeId)), k.keys, k.names)
    closeModal()
    if (r.length) { addPresentations(r, { toPlaylist: false }); setUI({ source: { type: 'library', id: lib } }) }
    toast(L(`${r.length}곡을 만들었습니다`, `Created ${r.length} songs`) + (list.length > r.length ? L(` (이미 있는 ${list.length - r.length}곡은 건너뜀)`, ` (${list.length - r.length} already there)`) : ''), 'ok')
  }
  return <Modal title={L('여러 곡 한 번에 붙여 넣기', 'Paste Many Songs')} width={860} height={600} foot={<><Sel title={L('라이브러리', 'Library')} v={lib} set={setLib} opts={libs.map((t) => ({ v: t.id, l: t.name }))} /><span className="grow" /><Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn><Btn primary disabled={!list.length} onClick={go}>{L(`${list.length}곡 만들기`, `Create ${list.length}`)}</Btn></>}>
    <div className="tl2" style={{ height: '100%', gridTemplateColumns: '1.3fr 1fr' }}>
      <textarea className="ta" data-focus autoFocus style={{ resize: 'none', height: '100%', fontSize: 14 }} aria-label={L('여러 곡 가사', 'Songs')} value={text} onChange={(e) => setText(e.target.value)} placeholder={L('곡마다 제목 앞에 #을 붙이세요.\n\n# 첫 번째 곡 제목\n가사 첫째 줄\n가사 둘째 줄\n\n# 두 번째 곡 제목\n[1절]\n…\n[후렴]\n…', '# First title\nlyrics…\n\n# Second title\nlyrics…')} />
      <div style={{ overflow: 'auto', background: '#1a1a1c', borderRadius: 7, padding: 10 }} data-songs>{list.map((x, i) => <div key={i} style={{ padding: '6px 4px', borderBottom: '1px solid #303033' }}><b>{x.title}</b><div className="hint" style={{ margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.text.replace(/\n+/g, ' / ')}</div></div>)}{!list.length && <p className="hint" style={{ padding: 10 }}>{L('붙여 넣으면 곡 목록이 여기에 보입니다.', 'Songs are listed here.')}</p>}</div>
    </div></Modal>
}

const skipExt = /\.pdf$/i // PDF는 쪽마다 그림이 되어 용량이 커지므로 폴더째 가져올 때는 뺀다
/** 쓰던 프로그램의 곡 폴더를 통째로 가져온다. 다 읽은 뒤 한 번에 넣어 실행 취소도 한 번이면 된다. */
export function FolderImport({ files }: { files: File[] }) {
  const docs = useMemo(() => files.filter((f) => isDocFile(f.name) && !skipExt.test(f.name)), [files])
  const [n, setN] = useState(0), [done, setDone] = useState<{ ok: number; same: number; bad: string[]; other: [string, number][] } | null>(null), stop = useRef(false)
  useEffect(() => {
    let dead = false; stop.current = false
    ;(async () => {
      const folder = files[0]?.webkitRelativePath.split('/')[0] || L('가져온 곡', 'Imported')
      const old = doc().libraries.find((l) => l.name === folder), lib = old?.id ?? uid('l'), k = known(), got: Presentation[] = [], bad: string[] = []
      let same = 0, at = performance.now()
      for (let i = 0; i < docs.length && !stop.current && !dead; i++) {
        try { const r = await importDocs(docs[i], lib); if (!r.length || !r.some((p) => p.groups.some((g) => g.slides.length))) bad.push(docs[i].name); else { const f = fresh(r, k.keys, k.names); got.push(...f); same += r.length - f.length } } catch { bad.push(docs[i].name) }
        if (performance.now() - at > 60) { setN(i + 1); await new Promise((r) => setTimeout(r, 0)); at = performance.now() }
      }
      if (dead) return
      if (stop.current) { closeModal(); return }
      const other = new Map<string, number>()
      for (const f of files) if (!docs.includes(f) && /\.(ppt|pps|pdf|doc|docx|hwp|hwpx|ews|rtf|show|key)$/i.test(f.name)) { const e = f.name.split('.').pop()!.toLowerCase(); other.set(e, (other.get(e) ?? 0) + 1) }
      if (got.length) {
        edit(L('폴더 가져오기', 'Import folder'), (d) => { if (!old) d.libraries.push({ id: lib, name: folder }); for (const p of got) d.presentations[p.id] = p })
        setUI({ source: { type: 'library', id: lib }, presId: null, itemId: null, sel: [] })
      }
      setN(docs.length); setDone({ ok: got.length, same, bad, other: [...other] })
    })()
    return () => { dead = true }
  }, [])
  return <Modal title={L('곡 폴더 가져오기', 'Import Song Folder')} width={480} onClose={() => { stop.current = true; if (done) closeModal() }} foot={done ? <><span className="grow" /><Btn primary onClick={closeModal}>{L('확인', 'OK')}</Btn></> : <><span className="grow" /><Btn onClick={() => { stop.current = true }}>{L('취소', 'Cancel')}</Btn></>}>
    {!done ? <><p>{L(`곡을 읽는 중입니다… ${n} / ${docs.length}`, `Reading… ${n} / ${docs.length}`)}</p><div style={{ height: 6, background: '#1b1b1d', borderRadius: 3 }}><div style={{ height: 6, width: `${docs.length ? (n / docs.length) * 100 : 0}%`, background: '#0a6cf0', borderRadius: 3 }} /></div></>
      : <div data-imported={done.ok}><p><b>{done.ok ? L(`${done.ok}곡을 가져왔습니다.`, `Imported ${done.ok} songs.`) : L('새로 가져온 곡이 없습니다.', 'Nothing new was imported.')}</b></p>
        {done.same > 0 && <p>{L(`이미 있는 ${done.same}곡은 건너뛰었습니다.`, `Skipped ${done.same} already in the library.`)}</p>}
        {done.bad.length > 0 && <><p>{L(`글자를 찾지 못한 파일 ${done.bad.length}개`, `${done.bad.length} files without text`)}</p><div className="hint" style={{ maxHeight: 120, overflow: 'auto' }}>{done.bad.slice(0, 200).map((x, i) => <div key={i}>{x}</div>)}</div></>}
        {done.other.length > 0 && <p className="hint">{L('읽지 않은 형식: ', 'Not read: ')}{done.other.map(([e, c]) => `.${e} ${c}`).join(', ')}. {L('옛 .ppt 파일은 PowerPoint에서 .pptx로 저장하면 가져올 수 있습니다.', 'Save old .ppt files as .pptx first.')}</p>}</div>}
  </Modal>
}
