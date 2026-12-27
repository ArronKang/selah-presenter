import { useEffect, useState } from 'react'
import { I } from '../ui/icons'
import { MenuItem, menuFrom, openPopover, MenuList, keyLabel } from '../ui/base'
import { useUI, openModal, ui } from '../store/ui'
import { useLive, setLook } from '../store/live'
import { useDoc } from '../store/doc'
import { COMMANDS, setMode } from '../store/commands'
import { checkUpdate } from '../store/update'
import { addSlide, askEndShow, general, setUiMode, startShow, useGeneral } from '../store/mode'
import { L } from '../lib/i18n'
import { isMac, isElectron, native } from '../lib/bridge'

const TB = ({ icon, label, on, onClick, dis, dot, id }: { icon: React.ReactNode; label: string; on?: boolean; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; dis?: boolean; dot?: boolean; id?: string }) =>
  <button className={'tb' + (on ? ' on' : '')} onClick={onClick} disabled={dis} title={label} data-tb={id} aria-pressed={on}><span>{icon}{dot && <i className="badge" />}</span><span>{label}</span></button>

const ModeSwitch = () => {
  const g = useGeneral()
  return <div className="modesw" role="group" aria-label={L('사용 모드', 'Mode')}><span className="seg"><button className={g ? 'on' : ''} aria-pressed={g} data-uimode="general" title={L('일반 모드: 꼭 필요한 기능만 쉽게', 'General: just the essentials')} onClick={() => setUiMode('general')}>{L('일반', 'General')}</button><button className={g ? '' : 'on'} aria-pressed={!g} data-uimode="expert" title={L('전문가 모드: 모든 기능', 'Expert: every feature')} onClick={() => setUiMode('expert')}>{L('전문가', 'Expert')}</button></span><span>{L('모드', 'Mode')}</span></div>
}
/** 일반 모드에만 있는 큰 버튼. PPT의 슬라이드 쇼 */
const ShowButton = ({ on }: { on: boolean }) => on ? <button className="showbtn end" data-tb="end" onClick={askEndShow} title={L('쇼 끝내기 (Esc)', 'End show (Esc)')}><I.stop size={13} />{L('쇼 끝내기', 'End Show')}</button>
  : <button className="showbtn" data-tb="start" onClick={() => startShow(true)} title={L('처음부터 쇼 시작 (F5). 고른 슬라이드부터는 Shift+F5', 'Start from the beginning (F5). From current: Shift+F5')}><I.play size={13} />{L('쇼 시작', 'Start Show')}</button>
export function Toolbar() {
  const g = useGeneral()
  const mode = useUI((s) => s.mode), mediaOpen = useUI((s) => s.mediaOpen), net = useUI((s) => s.net), pop = useUI((s) => s.popover?.type)
  const { audienceOn, stageOn, lookId } = useLive()
  const looks = useDoc((s) => s.doc.looks), saved = useDoc((s) => s.saved), upReady = useUI((s) => s.update?.state === 'ready')
  const look = looks.find((l) => l.id === lookId)
  return (
    <div className="toolbar" onDoubleClick={() => {}}>
      <TB id="search" icon={<I.search size={19} />} label={L('검색', 'Search')} onClick={() => openModal('search')} />
      <TB id="text" icon={<I.text size={24} />} label={L('텍스트', 'Text')} on={pop === 'text'} onClick={(e) => openPopover('text', e)} />
      <div className="tb-sep" />
      <TB id="theme" icon={<I.theme size={19} />} label={L('테마', 'Theme')} on={pop === 'theme'} onClick={(e) => openPopover('theme', e)} />
      {g && <TB id="bg" icon={<I.media size={19} />} label={L('배경', 'Background')} on={pop === 'bg'} onClick={(e) => openPopover('bg', e)} />}
      <div style={{ width: 26 }} />
      <TB id="show" icon={<I.play size={17} />} label={L('쇼', 'Show')} on={mode === 'show'} onClick={() => setMode('show')} />
      <TB id="edit" icon={<I.edit size={19} />} label={L('편집', 'Edit')} on={mode === 'edit'} onClick={() => setMode('edit')} />
      {!g && <><div className="tb-sep" /><TB id="reflow" icon={<I.reflow size={20} />} label={L('리플로우', 'Reflow')} on={mode === 'reflow'} onClick={() => setMode('reflow')} /></>}
      <div className="tb-sep" />
      <TB id="bible" icon={<I.bible size={19} />} label={L('성경', 'Bible')} on={mode === 'bible'} onClick={() => setMode('bible')} />
      <div className="tb-sep" />
      {g ? <TB id="new" icon={<I.plus size={19} />} label={L('새로 만들기', 'New')} onClick={(e) => menuFrom(e, newMenu())} /> : <TB id="more" icon={<I.more size={21} />} label={L('더보기', 'More')} onClick={(e) => menuFrom(e, moreMenu())} />}
      <div className="tb-gap" />
      {g && <><ShowButton on={audienceOn} /><div className="tb-gap" /></>}
      <TB id="media" icon={<I.media size={19} />} label={L('미디어', 'Media')} on={mediaOpen} onClick={() => COMMANDS.media()} />
      {/* 일반 모드에서 숨긴 기능도 켜져 있으면 끌 수 있게 보여 준다 */}
      {(!g || (looks[0] && lookId !== looks[0].id)) && <TB id="look" icon={<I.look size={21} />} label={look?.name ?? L('룩', 'Looks')} onClick={(e) => menuFrom(e, [
        { header: true, label: L('룩', 'Looks') }, ...looks.map((l) => ({ label: l.name, checked: l.id === lookId, run: () => setLook(l.id) })), { sep: true }, { label: L('룩 편집…', 'Edit Looks…'), key: 'Mod+L', run: () => openModal('looks') }])} />}
      {(!g || net.running) && <TB id="live" icon={<I.live size={20} />} label={L('라이브', 'Live')} on={pop === 'live'} dot={net.running} onClick={(e) => openPopover('live', e)} />}
      <div className="tb-sep" />
      <TB id="audience" icon={<i className={'led' + (audienceOn ? ' on' : '')} />} label={L('청중 화면', 'Audience')} onClick={() => COMMANDS.audience()} />
      {(!g || stageOn) && <TB id="stage" icon={<i className={'led' + (stageOn ? ' on' : '')} />} label={L('스테이지', 'Stage')} onClick={() => COMMANDS.stage()} />}
      <div className="tb-gap" />
      <ModeSwitch />
      <TB id="settings" icon={<I.gear size={19} />} label={L('설정', 'Settings')} onClick={() => openModal('settings', {})} />
      <TB id="status" icon={<span className="orb"><I.logo size={16} /></span>} label={L('상태', 'Status')} dot={saved === 'error' || upReady} onClick={(e) => openPopover('status', e)} />
    </div>
  )
}
const newMenu = (): MenuItem[] => [
  { label: L('가사 붙여 넣어 새 곡…', 'New Song from Lyrics…'), key: 'Mod+N', run: COMMANDS.newPres }, { label: L('여러 곡 한 번에 붙여 넣기…', 'Paste Many Songs…'), run: COMMANDS.bulkSongs }, { label: L('PPT·사진·영상 가져오기…', 'Import Files…'), key: 'Mod+I', run: COMMANDS.import }, { label: L('곡 폴더 통째로 가져오기…', 'Import Song Folder…'), run: COMMANDS.importFolder }, { sep: true },
  { label: L('지금 곡에 새 슬라이드', 'New Slide in This Song'), run: addSlide }, { label: L('새 재생목록 (예배 순서)', 'New Playlist'), run: COMMANDS.newPlaylist },
]
const moreMenu = (): MenuItem[] => [
  { label: L('새 프레젠테이션…', 'New Presentation…'), key: 'Mod+N', run: COMMANDS.newPres }, { label: L('가져오기…', 'Import…'), key: 'Mod+I', run: COMMANDS.import }, { sep: true },
  { label: L('테마 관리…', 'Themes…'), run: COMMANDS.themes }, { label: L('룩 편집…', 'Edit Looks…'), run: COMMANDS.looks }, { label: L('화면 구성…', 'Configure Screens…'), run: COMMANDS.screens }, { sep: true },
  { label: L('묶음 파일로 내보내기…', 'Export as Bundle…'), run: COMMANDS.exportBundle, disabled: !isElectron }, { label: L('이미지로 내보내기…', 'Export as Images…'), run: COMMANDS.exportImages, disabled: !isElectron }, { sep: true },
  { label: L('단축키 보기', 'Keyboard Shortcuts'), key: 'Mod+/', run: COMMANDS.help },
]

/* ───── 메뉴 막대: 맥은 시스템 메뉴, 윈도우·웹은 창 안에 그린다 ───── */
export interface MB { label: string; items: (MenuItem & { id?: string; role?: string })[] }
export function menus(): MB[] {
  const c = (id: string, label: string, key?: string) => ({ id, label, key, run: () => COMMANDS[id]() })
  const s = { sep: true }
  const mode = { id: 'uimode', label: general() ? L('전문가 모드로 바꾸기', 'Switch to Expert Mode') : L('일반 모드로 바꾸기', 'Switch to General Mode'), run: () => setUiMode(general() ? 'expert' : 'general') }
  const setup = { id: 'setup', label: L('처음 설정 다시 하기…', 'Setup Guide…'), run: () => openModal('setup') }
  if (general()) return [
    { label: L('파일', 'File'), items: [c('newPres', L('새 프레젠테이션…', 'New Presentation…'), 'Mod+N'), c('newPlaylist', L('새 재생목록', 'New Playlist')), c('bulkSongs', L('여러 곡 한 번에 붙여 넣기…', 'Paste Many Songs…')), c('import', L('PPT·사진·영상 가져오기…', 'Import…'), 'Mod+I'), c('importFolder', L('곡 폴더 통째로 가져오기…', 'Import Song Folder…')), s, c('save', L('지금 저장', 'Save Now'), 'Mod+S'), c('backup', L('백업과 복원…', 'Backup & Restore…'))] },
    { label: L('편집', 'Edit'), items: [c('undo', L('실행 취소', 'Undo'), 'Mod+Z'), c('redo', L('다시 실행', 'Redo'), 'Mod+Shift+Z'), s, c('copy', L('슬라이드 복사', 'Copy Slides'), 'Mod+C'), c('paste', L('슬라이드 붙여넣기', 'Paste Slides'), 'Mod+V'), c('duplicate', L('슬라이드 복제', 'Duplicate Slides'), 'Mod+D'), c('newSlide', L('새 슬라이드', 'New Slide')), s, c('search', L('찾기…', 'Find…'), 'Mod+F')] },
    { label: L('프레젠테이션', 'Presentation'), items: [{ id: 'g:first', label: L('쇼 시작: 처음부터', 'Start Show from Beginning'), key: 'F5', run: () => startShow(true) }, { id: 'g:here', label: L('쇼 시작: 고른 슬라이드부터', 'Start Show from Current'), key: 'Shift+F5', run: () => startShow(false) }, { id: 'g:end', label: L('쇼 끝내기…', 'End Show…'), run: () => { if (useLive.getState().audienceOn) askEndShow() } }, s, c('next', L('다음 슬라이드', 'Next Slide'), 'Space'), c('prev', L('이전 슬라이드', 'Previous Slide'), 'ArrowLeft'), s, c('clearAll', L('모두 지우기', 'Clear All'), 'F1'), c('clearSlide', L('글자 지우기', 'Clear Text'), 'F2'), c('clearMedia', L('배경 지우기', 'Clear Background'), 'F3')] },
    { label: L('화면', 'Screens'), items: [c('audience', L('청중 화면 켜기/끄기', 'Toggle Audience Screens'), 'Mod+1'), c('screens', L('자막 화면 고르기…', 'Choose Output Screen…'))] },
    { label: L('보기', 'View'), items: [c('show', L('쇼', 'Show'), 'Mod+Shift+1'), c('edit', L('편집', 'Edit'), 'Mod+Shift+2'), c('bible', L('성경', 'Bible'), 'Mod+B'), s, c('media', L('미디어 빈 보이기/숨기기', 'Toggle Media Bin'), 'Mod+M'), s, mode] },
    { label: L('설정', 'Settings'), items: ([['general', '일반…', 'General…'], ['screens', '화면…', 'Screens…'], ['audio', '오디오…', 'Audio…'], ['bible', '성경…', 'Bible…'], ['data', '백업과 복원…', 'Backup…']] as const).map(([k, a, b]) => ({ id: 'set:' + k, label: L(a, b), run: () => openModal('settings', { tab: k }) })) },
    { label: L('도움말', 'Help'), items: [setup, c('help', L('단축키 보기', 'Keyboard Shortcuts'), 'Mod+/'), { id: 'set:update', label: L('업데이트…', 'Updates…'), run: checkUpdate }] },
  ]
  return [
    { label: L('파일', 'File'), items: [c('newPres', L('새 프레젠테이션…', 'New Presentation…'), 'Mod+N'), c('newPlaylist', L('새 재생목록', 'New Playlist')), c('newLibrary', L('새 라이브러리', 'New Library')), c('addHeader', L('머리글 추가', 'Add Header')), s, c('bulkSongs', L('여러 곡 한 번에 붙여 넣기…', 'Paste Many Songs…')), c('import', L('가져오기…', 'Import…'), 'Mod+I'), c('importFolder', L('곡 폴더 통째로 가져오기…', 'Import Song Folder…')), c('exportBundle', L('묶음 파일로 내보내기…', 'Export as Bundle…')), c('exportImages', L('이미지로 내보내기…', 'Export as Images…')), s, c('save', L('지금 저장', 'Save Now'), 'Mod+S'), c('backup', L('백업과 복원…', 'Backup & Restore…'))] },
    { label: L('편집', 'Edit'), items: [c('undo', L('실행 취소', 'Undo'), 'Mod+Z'), c('redo', L('다시 실행', 'Redo'), 'Mod+Shift+Z'), s, c('cut', L('슬라이드 잘라내기', 'Cut Slides'), 'Mod+X'), c('copy', L('슬라이드 복사', 'Copy Slides'), 'Mod+C'), c('paste', L('슬라이드 붙여넣기', 'Paste Slides'), 'Mod+V'), c('duplicate', L('슬라이드 복제', 'Duplicate Slides'), 'Mod+D'), c('selectAll', L('슬라이드 모두 선택', 'Select All Slides'), 'Mod+A'), s, c('search', L('찾기…', 'Find…'), 'Mod+F')] },
    { label: L('프레젠테이션', 'Presentation'), items: [c('next', L('다음 슬라이드', 'Next Slide'), 'Space'), c('prev', L('이전 슬라이드', 'Previous Slide'), 'ArrowLeft'), s, c('clearAll', L('모두 지우기', 'Clear All'), 'F1'), c('clearSlide', L('슬라이드 지우기', 'Clear Slide'), 'F2'), c('clearMedia', L('미디어 지우기', 'Clear Media'), 'F3'), c('clearProps', L('소품 지우기', 'Clear Props'), 'F4'), c('clearAudio', L('오디오 지우기', 'Clear Audio'), 'F5'), c('clearMessages', L('메시지 지우기', 'Clear Messages'), 'F6'), c('clearAnn', L('공지 지우기', 'Clear Announcements'), 'F7'), s, c('newSlide', L('새 슬라이드', 'New Slide'))] },
    { label: L('화면', 'Screens'), items: [c('audience', L('청중 화면 켜기/끄기', 'Toggle Audience Screens'), 'Mod+1'), c('stage', L('스테이지 화면 켜기/끄기', 'Toggle Stage Screens'), 'Mod+2'), s, c('screens', L('화면 구성…', 'Configure Screens…')), c('looks', L('룩 편집…', 'Edit Looks…'), 'Mod+L')] },
    { label: L('보기', 'View'), items: [c('show', L('쇼', 'Show'), 'Mod+Shift+1'), c('edit', L('편집', 'Edit'), 'Mod+Shift+2'), c('reflow', L('리플로우', 'Reflow'), 'Mod+Shift+3'), c('bible', L('성경', 'Bible'), 'Mod+B'), s, c('media', L('미디어 빈 보이기/숨기기', 'Toggle Media Bin'), 'Mod+M'), c('themes', L('테마 관리…', 'Themes…')), s, mode, c('settings', L('설정…', 'Settings…'), 'Mod+,')] },
    { label: L('설정', 'Settings'), items: ([['general', '일반…', 'General…'], ['screens', '화면…', 'Screens…'], ['audio', '오디오…', 'Audio…'], ['network', '네트워크…', 'Network…'], ['bible', '성경…', 'Bible…'], ['import', '가져오기…', 'Import…'], ['groups', '그룹…', 'Groups…'], ['labels', '슬라이드 라벨…', 'Slide Labels…'], ['keys', '단축키…', 'Key Mappings…'], ['data', '백업과 복원…', 'Backup…']] as const).map(([k, a, b]) => ({ id: 'set:' + k, label: L(a, b), run: () => openModal('settings', { tab: k }) })) },
    { label: L('도움말', 'Help'), items: [setup, c('help', L('단축키 보기', 'Keyboard Shortcuts'), 'Mod+/'), { id: 'set:update', label: L('업데이트…', 'Updates…'), run: checkUpdate }] },
  ]
}
export function TitleBar() {
  const [open, setOpen] = useState<{ i: number; r: DOMRect } | null>(null)
  const name = useDoc((s) => s.doc.settings.churchName), lang = useDoc((s) => s.doc.settings.lang), g = useGeneral()
  const mac = isMac && isElectron
  useEffect(() => { native?.setMenu(menus().map((m) => ({ label: m.label, items: m.items.map((i) => (i.sep ? { sep: true } : { id: i.id, label: i.label, key: i.key })) }))) }, [lang, g])
  useEffect(() => {
    if (!native) return
    native.onMenu((id) => {
      // 글을 쓰는 중이면 편집 메뉴는 입력 칸에 적용한다
      const a = document.activeElement as HTMLElement | null
      const t = a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')
      if (t && ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(id)) return native!.editCommand(id)
      if (ui().mode === 'edit' && ['cut', 'copy', 'paste', 'duplicate', 'selectAll'].includes(id)) return void window.dispatchEvent(new CustomEvent('selah-edit', { detail: id }))
      if (id === 'set:update') return checkUpdate()
      if (id.startsWith('set:')) return openModal('settings', { tab: id.slice(4) })
      if (COMMANDS[id]) return COMMANDS[id]()
      menus().flatMap((m) => m.items).find((i) => i.id === id)?.run?.()
    })
  }, [lang])
  const ms = menus()
  return (
    <div className="titlebar" style={mac ? { paddingLeft: 78 } : undefined}>
      {!mac && <><span style={{ padding: '0 2px 0 10px' }}><span className="orb" style={{ width: 17, height: 17 }}><I.logo size={11} /></span></span><div className="menubar">{ms.map((m, i) => (
        <button key={i} className={open?.i === i ? 'on' : ''} onClick={(e) => setOpen(open ? null : { i, r: e.currentTarget.getBoundingClientRect() })} onMouseEnter={(e) => open && setOpen({ i, r: e.currentTarget.getBoundingClientRect() })}>{m.label}</button>))}</div></>}
      <div className="t">{name ? `${name} — ` : ''}Selah Presenter</div>
      {open && <><div className="menu-back" style={{ top: 28 }} onMouseDown={() => setOpen(null)} /><MenuList key={open.i} items={ms[open.i].items} x={open.r.left} y={28} done={() => setOpen(null)} /></>}
    </div>
  )
}
export { keyLabel }
