import { useState, type FormEvent } from 'react'
import { at, dateText, setAt, str, titleOf, type Account, type CommandTarget,
  type Draft, type EditorTarget, type Entry, type Workspace,
} from '../domain/model'
import { checkFile, embeddedUrl, fileSize, fileTypes, mimeOf } from '../domain/media'
import { advancedHints, formFields, newDraft } from '../domain/schema'
import { byId, statusOf } from '../domain/workspace'
import { Button, Dialog, Disclosure, Icon, IconButton, Status } from '../components/ui'
import { MediaSurface, useMediaUrl } from '../components/Media'
import { FieldNode, FieldTree, themeSample, validateControls } from './FieldEditor'
import { KioskPreview, type PreviewHint } from './KioskPreview'
import { sections } from './sections'

function FileInput({ current, file, onSelect }: { current?: Entry; file: File | null; onSelect: (file: File) => void }) {
  const [dragging, setDragging] = useState(false)
  const src = useMediaUrl(current, file)
  const visible = file ? { id: 'queued-file', filename: file.name, mimeType: mimeOf(file), filesize: file.size } : current
  return <>
    <div className={'drop' + (dragging ? ' is-dragging' : '')}
      onDragOver={event => { event.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file) onSelect(file)
      }}>
      <div className="field">
        <label htmlFor="upload-file">{current ? 'Заменить файл' : 'Файл'}</label>
        <input id="upload-file" type="file" accept={fileTypes}
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            if (file) onSelect(file)
          }} />
        <p className="field-help">Выберите файл или перетащите его сюда.</p>
      </div>
    </div>
    {visible && <div className="media-preview">
      <div className="inline wrap"><Icon name="file" /><strong>{str(visible.filename)}</strong>
        <small className="muted">{fileSize(visible.filesize)}</small></div>
      <MediaSurface entry={visible} src={src} controls />
      {src && <a className="btn compact" href={src} download={str(visible.filename)}><Icon name="download" />Скачать</a>}
    </div>}
  </>
}

function KioskInspection({ kiosk, space, onCommand, onPreview }: {
  kiosk: Entry; space: Workspace; onCommand: (request: CommandTarget) => void; onPreview: () => void
}) {
  const status = statusOf(kiosk)
  const online = status === 'online'
  const power = online || status === 'updating' ? 'power_off' : 'power_on'
  const pack = byId(space, 'packages', kiosk.contentPackage)
  const last = at(kiosk, 'state.lastHeartbeat')
  return <section className="kiosk-inspect" aria-label="Управление киоском">
    <div className="inline spread"><Status value={status} /><p>{last ? 'Последняя связь · ' + dateText(last, true) : 'Ожидает подключения'}</p></div>
    {pack && <div className="inline spread kiosk-inspect-content">
      <p><strong>{titleOf(pack)}</strong><br />
        {at(kiosk, 'state.syncStatus') === 'synced' ? 'Контент актуален' : 'Ожидает синхронизации'}</p>
      <Button glyph="monitor" variant="compact" onClick={onPreview}>Предпросмотр</Button>
    </div>}
    <div className="actions">
      <Button glyph="power" variant="compact" onClick={() => onCommand({ command: power, kioskId: kiosk.id })}>
        {power === 'power_off' ? 'Выключить' : 'Включить'}
      </Button>
      {online && <Button glyph="rotate-cw" variant="compact" onClick={() => onCommand({ command: 'reboot', kioskId: kiosk.id })}>Перезагрузить</Button>}
      {online && pack && <Button glyph="package" variant="compact" onClick={() => onCommand({ command: 'sync', kioskId: kiosk.id })}>Обновить контент</Button>}
    </div>
  </section>
}

export function Editor({ target, account, space, onClose, onSave, onCommand, onOpen }: {
  target: EditorTarget; account: Account; space: Workspace
  onClose: () => void; onSave: (draft: Draft, file: File | null) => Promise<void>
  onCommand: (request: CommandTarget) => void; onOpen: (target: EditorTarget) => void
}) {
  const kind = target.collection
  const current: Entry | undefined = kind === 'users'
    ? { ...account, museums: space.museums.map(item => item.id), mustChangePassword: false }
    : byId(space, kind, target.id)
  const [draft, setDraft] = useState(() => newDraft(kind, space, current))
  const [fields] = useState(() => formFields(kind))
  const [file, setFile] = useState<File | null>(null)
  const [hint, setHint] = useState<PreviewHint>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const editingPackage = kind === 'packages'
  const selected = byId(space, 'museums', space.selectedId)
  const title = current ? (kind === 'users' ? 'Настройки профиля' : titleOf(current))
    : kind === 'users' ? 'Профиль' : sections[kind].add
  const subtitle = kind === 'users' ? account.email : kind !== 'museums' ? titleOf(selected) : ''
  let viewed = draft
  if (kind === 'kiosks' && current) viewed = { ...draft, state: current.state, power: current.power, playbackState: current.playbackState, diagnostics: current.diagnostics }
  if (kind === 'media' && current?.asset) viewed = { ...draft, url: embeddedUrl(current) }

  function update(path: string, value: unknown) {
    setDraft(previous => setAt(previous, path, value))
    if (error) setError('')
    if (!editingPackage) return
    if (path.startsWith('screensaver.') && path !== 'screensaver.enabled') setHint({ screen: 'saver' })
    else if (/^(menuItems|catalogLayout|customCatalogLayout)(\.|$)/.test(path)) setHint({ screen: 'content', mode: 'browse' })
    else if (path.startsWith('playlist.')) setHint({ screen: 'content', mode: 'loop' })
    else if (path.startsWith('games.')) setHint({ screen: 'content', mode: 'game' })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !validateControls(event.currentTarget)) return
    if (kind === 'media' && !file && !draft.filename) { setError('Выберите файл для загрузки.'); return }
    setBusy(true)
    setError('')
    try {
      await onSave(draft, file)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось сохранить запись.')
    } finally {
      setBusy(false)
    }
  }

  const context = { kind, draft: viewed, space, account, update }
  const colors = kind === 'themes' ? themeSample(draft) : undefined
  const body = <>
    {kind === 'kiosks' && current && <KioskInspection kiosk={current} space={space} onCommand={onCommand}
      onPreview={() => onOpen({ collection: 'packages', id: str(current.contentPackage), kioskId: current.id })} />}
    {kind === 'media' && <FileInput current={current} file={file} onSelect={candidate => {
      try {
        checkFile(candidate)
        setFile(candidate)
        setError('')
      } catch (error) {
        setFile(null)
        setError(error instanceof Error ? error.message : 'Формат файла не поддерживается.')
      }
    }} />}
    <div className="field-grid">
      {fields.primary.map(field => <FieldNode key={field.path} field={field} path={field.path} context={context} />)}
    </div>
    {colors && <div className="theme-example" style={{ backgroundColor: colors.background, color: colors.color }}>
      <p className="small">Образец темы киоска</p><strong>Экспозиция музея</strong><br />
      <span className="sample-accent" style={{ backgroundColor: colors.primary, color: colors.onPrimary }}>Начать просмотр</span>
    </div>}
    <Disclosure title="Расширенные" hint={advancedHints[kind]} variant="advanced" glyph="sliders">
      <div className="field-grid"><FieldTree fields={fields.advanced} context={context} /></div>
    </Disclosure>
  </>

  const close = () => { if (!busy) onClose() }
  return <Dialog className={'drawer' + (editingPackage ? ' package-drawer' : '')} labelId="drawer-title" onClose={close}>
    <form className="drawer-form" noValidate aria-busy={busy} onSubmit={submit}
      onInput={event => {
        const input = event.target
        if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) && !input.hasAttribute('data-json')) input.setCustomValidity('')
      }}>
      <header className="drawer-head">
        <div><h2 id="drawer-title">{title}</h2>{subtitle && <p className="wrap">{subtitle}</p>}</div>
        <IconButton glyph="x" label="Закрыть" onClick={close} disabled={busy} />
      </header>
      <div className="drawer-body">
        {editingPackage ? <div className="package-layout">
          <div className="package-fields">{body}</div>
          <KioskPreview space={space} draft={draft} kioskId={target.kioskId} hint={hint} />
        </div> : body}
      </div>
      <footer className="drawer-footer">
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button onClick={close} disabled={busy}>Отмена</Button>
        <Button glyph="check" type="submit" variant="primary" disabled={busy}>
          {busy ? 'Сохраняем…' : kind === 'media' && !current ? 'Загрузить' : 'Сохранить'}
        </Button>
      </footer>
    </form>
  </Dialog>
}
