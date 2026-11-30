import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { array, at, object, plainText, safeHex, str, titleOf, type Draft, type Entry, type KioskMode, type Workspace } from '../domain/model'
import { byId, records } from '../domain/workspace'
import { MediaSurface, useMediaUrl } from '../components/Media'
import { Button, Icon, IconButton } from '../components/ui'
import { themeSample } from './FieldEditor'

type Screen = 'saver' | 'content'
export type PreviewHint = { mode?: KioskMode; screen: Screen }

const modes: { value: KioskMode; label: string; screen: string }[] = [
  { value: 'browse', label: 'Browse', screen: 'Витрина' },
  { value: 'loop', label: 'Loop', screen: 'Автопоказ' },
  { value: 'game', label: 'Custom', screen: 'Custom' },
]

function modeOf(value: unknown): KioskMode {
  return value === 'loop' || value === 'game' ? value : 'browse'
}

const orientationOf = (entry?: Entry) => at(entry, 'display.orientation') === 'portrait' ? 'portrait' : 'landscape'

function ScreenButton({ children, onClick, pressed }: { children: ReactNode; onClick: () => void; pressed?: boolean }) {
  return <button type="button" className="screen-btn" onClick={onClick} aria-pressed={pressed}>{children}</button>
}

function PreviewMedia({ space, file, lang, controls, background }: {
  space: Workspace; file: unknown; lang: string; controls?: boolean; background?: boolean
}) {
  const media = byId(space, 'media', file)
  const localized = array(media?.localizedFiles).find(entry => entry.locale === lang)
  const shown = byId(space, 'media', localized?.file) || media
  return shown ? <div className={background ? 'saver-media' : 'screen-media'}>
    <MediaSurface entry={shown} controls={controls} background={background} />
  </div> : null
}

function Browse({ draft, space, heading, lang }: { draft: Draft; space: Workspace; heading: string; lang: string }) {
  const [tab, setTab] = useState(0)
  const [cardKey, setCardKey] = useState('')
  const [nestedIndex, setNestedIndex] = useState<number | null>(null)
  const words = (value: unknown) => plainText(value, lang)
  const cards = array(draft.menuItems)
  const layout = object(draft.customCatalogLayout || draft.catalogLayout)
  const tabs = array(layout.tabs)
  const activeTab = Math.max(0, Math.min(tab, tabs.length - 1))
  const keyOf = (entry: Draft) => str(entry.itemId) || str(entry.id)
  const selected = cards.find(entry => keyOf(entry) === cardKey)
  const tile = (item: Draft, onClick: () => void, compact = false) => {
    const title = words((compact && item.shortTitle) || item.title) || 'Карточка без названия'
    const subtitle = words((compact && item.shortSubtitle) || item.subtitle)
    return <button key={keyOf(item) || title} type="button" className="screen-card" aria-label={title} onClick={onClick}>
      <PreviewMedia space={space} file={item.thumbnail || item.image} lang={lang} />
      <span>{title}{subtitle && <><br /><small>{subtitle}</small></>}</span>
    </button>
  }
  if (!selected) {
    const rows = array(tabs[activeTab]?.rows)
      .map(row => array<string>(row.items).flatMap(key => cards.filter(item => keyOf(item) === key)))
      .filter(row => row.length)
    return <section className="screen-inner">
      <h4>{words(at(draft, 'menuSettings.title')) || heading}</h4>
      {tabs.length > 1 && <div className="actions screen-tabs">
        {tabs.map((item, index) => <ScreenButton key={str(item.id) || index} pressed={index === activeTab} onClick={() => setTab(index)}>
          {words(item.title) || 'Вкладка ' + (index + 1)}
        </ScreenButton>)}
      </div>}
      {!cards.length && <p className="screen-help">Добавьте карточки витрины. Они появятся на этом экране.</p>}
      {(rows.length ? rows : cards.length ? [cards] : []).map((row, index) =>
        <div className="screen-cards" key={index}
          style={rows.length ? { '--columns': Math.min(4, row.length) } as CSSProperties : undefined}>
          {row.map(item => tile(item, () => setCardKey(keyOf(item)), rows.length > 0 && row.length >= 4))}
        </div>,
      )}
    </section>
  }

  const children = array(selected.showcaseItems)
  const item = (nestedIndex == null ? null : children[nestedIndex]) || selected
  const article = byId(space, 'articles', selected.article)
  const back = () => {
    if (nestedIndex != null) setNestedIndex(null)
    else setCardKey('')
  }
  return <section className="screen-inner">
    <div><ScreenButton onClick={back}>Назад</ScreenButton></div>
    <h4>{words(item.title) || 'Карточка без названия'}</h4>
    {selected.contentType === 'article' && article ? <>
      <p>{words(article.content)}</p>
      {array(article.inlineMedia).map((media, index) => <div key={str(media.id) || index} className="screen-block">
        <PreviewMedia space={space} file={media.media} lang={lang} controls />
        {words(media.caption) && <p>{words(media.caption)}</p>}
      </div>)}
    </> : selected.contentType === 'video' ? array<string>(selected.video).map((file, index) =>
      <PreviewMedia space={space} file={file} lang={lang} controls key={file + '-' + index} />,
    ) : <>
      <PreviewMedia space={space} file={item.image || item.showcaseVideo || item.thumbnail} lang={lang} controls />
      {words(item.subtitle) && <p>{words(item.subtitle)}</p>}
      {words(item.description) && <p>{words(item.description)}</p>}
      {array<string>(item.additionalImages).map(file => <PreviewMedia space={space} file={file} lang={lang} key={file} />)}
      {array(item.detailBlocks).map((block, index) => <div className="screen-block" key={str(block.id || block.blockId) || index}>
        {block.blockType === 'image-block' && <><PreviewMedia space={space} file={block.image} lang={lang} /><p>{words(block.caption)}</p></>}
        {block.blockType === 'text-block' && <p>{words(block.richText)}</p>}
        {block.blockType === 'video-block' && <><p>{words(block.title)}</p><PreviewMedia space={space} file={block.video} lang={lang} controls /></>}
        {block.blockType === 'button-block' && <small>{words(block.name)}</small>}
      </div>)}
      {nestedIndex == null && children.length > 0 && <div className="screen-cards">
        {children.map((child, index) => tile(child, () => setNestedIndex(index)))}
      </div>}
    </>}
  </section>
}

function Loop({ draft, space, heading, lang }: { draft: Draft; space: Workspace; heading: string; lang: string }) {
  const [index, setIndex] = useState(0)
  const files = array<string>(at(draft, 'playlist.items'))
  const current = Math.min(index, Math.max(0, files.length - 1))
  const media = byId(space, 'media', files[current])
  const next = (step: number) => setIndex((current + step + files.length) % files.length)
  return <section className="screen-inner">
    <h4>{heading}</h4>
    {media ? <>
      <PreviewMedia space={space} file={media.id} lang={lang} controls key={media.id} />
      <p className="wrap">{titleOf(media)}</p>
      <div className="actions screen-playlist-controls">
        <IconButton label="Предыдущий файл" glyph="arrow-left" variant="compact" disabled={files.length < 2} onClick={() => next(-1)} />
        <span className="small">{current + 1} / {files.length}</span>
        <IconButton label="Следующий файл" glyph="arrow-right" variant="compact" disabled={files.length < 2} onClick={() => next(1)} />
      </div>
    </> : <p className="screen-help">Добавьте файлы в плейлист автопоказа.</p>}
  </section>
}

function Game({ draft, space, heading, lang }: { draft: Draft; space: Workspace; heading: string; lang: string }) {
  const [active, setActive] = useState('')
  const items = at(draft, 'games.enabled') ? array(at(draft, 'games.objects')).filter(item => item.isActive !== false) : []
  const item = items.find(item => (item.id || item.objectId) === active)
  return <section className="screen-inner">
    {item ? <>
      <div><ScreenButton onClick={() => setActive('')}>Назад</ScreenButton></div>
      <h4>{str(item.title || item.objectId)}</h4>
      <PreviewMedia space={space} file={item.image} lang={lang} />
      <p>{str(item.description)}</p>
    </> : <>
      <h4>{heading}</h4>
      {items.length ? <div className="screen-cards">
        {items.map(item => <button className="screen-card" type="button" key={str(item.id || item.objectId)}
          onClick={() => setActive(str(item.id || item.objectId))}>
          <PreviewMedia space={space} file={item.image} lang={lang} /><span>{str(item.title || item.objectId) || 'Игровой объект'}</span>
        </button>)}
      </div> : <p className="screen-help">Игровые объекты добавляются в настройках Custom.</p>}
    </>}
  </section>
}

export function KioskPreview({ space, draft, kioskId, hint }: { space: Workspace; draft: Draft; kioskId?: string; hint?: PreviewHint }) {
  const kiosks = records(space, 'kiosks')
  const defaultKiosk = kiosks.find(kiosk => kiosk.id === kioskId) || kiosks.find(kiosk => kiosk.contentPackage === draft.id)
  const [selected, setSelected] = useState(defaultKiosk?.id || '')
  const [mode, setMode] = useState(modeOf(defaultKiosk?.mode))
  const [orientation, setOrientation] = useState(orientationOf(defaultKiosk))
  const [lang, setLang] = useState(str(at(defaultKiosk, 'localization.defaultLocale')) || 'ru')
  const [screen, setScreen] = useState<Screen>('saver')
  const kiosk = byId(space, 'kiosks', selected)
  const theme = byId(space, 'themes', kiosk?.theme)
  const colors = themeSample(theme || {})
  const background = byId(space, 'media', theme?.backgroundImage)
  const backgroundUrl = useMediaUrl(background)
  const gradient = object(theme?.gradient)
  const overlay = object(theme?.backgroundOverlay)
  const from = safeHex(gradient.from)
  const to = safeHex(gradient.to)
  const layers: string[] = []
  if (backgroundUrl) {
    const tint = safeHex(overlay.color)
    const opacity = Math.min(1, Math.max(0, Number(overlay.opacity) || 0))
    if (tint && opacity) {
      const shade = tint + Math.round(opacity * 255).toString(16).padStart(2, '0')
      layers.push('linear-gradient(' + shade + ', ' + shade + ')')
    }
    layers.push('url("' + backgroundUrl + '")')
  }
  if (from && to) layers.push('linear-gradient(' + (Number(gradient.angle) || 135) + 'deg, ' + from + ', ' + to + ')')
  const fit = str(theme?.backgroundFit)
  const style = {
    '--screen-bg': colors.background, '--screen-ink': colors.color, '--screen-accent': colors.primary,
    '--screen-on-accent': colors.onPrimary, '--screen-card': colors.card, '--screen-card-ink': colors.cardText,
    backgroundImage: layers.length ? layers.join(', ') : undefined,
    backgroundPosition: 'center', backgroundRepeat: fit === 'tile' ? 'repeat' : 'no-repeat',
    backgroundSize: fit === 'contain' ? 'contain' : fit === 'tile' || fit === 'center' ? 'auto' : 'cover',
  } as CSSProperties

  useEffect(() => {
    if (!hint) return
    if (hint.mode) setMode(hint.mode)
    setScreen(hint.screen)
  }, [hint])

  const saver = object(draft.screensaver)
  const isSaver = saver.enabled !== false && screen === 'saver'
  const file = Array.isArray(saver.media) ? saver.media[0] : saver.media
  const heading = plainText(saver.title, lang) || str(draft.name) || 'Экспозиция'
  const label = modes.find(item => item.value === mode)?.screen
  return <aside className="preview" aria-label="Предпросмотр киоска">
    <header className="preview-header inline"><Icon name="monitor" /><h3>Предпросмотр киоска</h3></header>
    <div className="preview-controls">
      <div className="field"><label htmlFor="preview-kiosk">Киоск</label>
        <select id="preview-kiosk" value={selected} onChange={event => {
          const id = event.currentTarget.value
          const entry = byId(space, 'kiosks', id)
          setSelected(id)
          setMode(modeOf(entry?.mode))
          setOrientation(orientationOf(entry))
          setLang(str(at(entry, 'localization.defaultLocale')) || 'ru')
        }}>
          <option value="">Демо-экран</option>
          {kiosks.map(item => <option key={item.id} value={item.id}>{titleOf(item)}</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="preview-mode">Режим</label>
        <select id="preview-mode" value={mode} onChange={event => { setMode(modeOf(event.currentTarget.value)); setScreen('content') }}>
          {modes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="preview-orientation">Ориентация</label>
        <select id="preview-orientation" value={orientation} onChange={event => setOrientation(event.currentTarget.value)}>
          <option value="landscape">Горизонтальная</option><option value="portrait">Вертикальная</option>
        </select>
      </div>
    </div>
    <div className={'device-frame ' + orientation}>
      <div className="device-screen" style={style} data-preview-screen>
        {isSaver ? <section className={'kiosk-saver' + (file ? ' has-image' : '')}>
          <PreviewMedia space={space} file={file} lang={lang} background />
          <h4>{heading}</h4>
          {plainText(saver.subtitle, lang) && <p>{plainText(saver.subtitle, lang)}</p>}
          {saver.showStartButton !== false && <ScreenButton onClick={() => setScreen('content')}>{plainText(saver.startButtonText, lang) || 'Начать'}</ScreenButton>}
        </section> : mode === 'loop' ? <Loop draft={draft} space={space} heading={heading} lang={lang} key={selected} />
          : mode === 'game' ? <Game draft={draft} space={space} heading={heading} lang={lang} key={selected} />
          : <Browse draft={draft} space={space} heading={heading} lang={lang} key={selected} />}
      </div>
    </div>
    <footer className="preview-footer actions spread">
      <div className="actions">
        {saver.enabled !== false && <Button variant={'compact ' + (isSaver ? 'tinted' : 'ghost')} aria-pressed={isSaver} onClick={() => setScreen('saver')}>Заставка</Button>}
        <Button variant={'compact ' + (!isSaver ? 'tinted' : 'ghost')} aria-pressed={!isSaver} onClick={() => setScreen('content')}>{label}</Button>
      </div>
      <label><span className="visually-hidden">Язык предпросмотра</span>
        <select value={lang} onChange={event => setLang(event.currentTarget.value)}>
          <option value="ru">Русский</option><option value="en">English</option>
        </select>
      </label>
    </footer>
  </aside>
}
