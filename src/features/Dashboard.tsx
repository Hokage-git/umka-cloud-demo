import { useState } from 'react'
import { array, at, countText, dateText, str, titleOf, type CommandTarget, type EditorTarget,
  type Entry, type KioskMode, type KioskStatus, type Workspace,
} from '../domain/model'
import { byId, demoAsset, hallParents, hallPath, modeLabels, orderedHalls, records, statusOf } from '../domain/workspace'
import { Button, Empty, href, Icon, IconButton, PageHead, SearchInput, Status, type Glyph } from '../components/ui'
import { sections } from './sections'

type Open = (target: EditorTarget) => void
type Dispatch = (target: CommandTarget) => void
type Filter = '' | 'online' | 'off' | 'sw-off' | 'issue'

export function EmptyMuseum({ onOpen }: { onOpen: Open }) {
  return <Empty glyph="landmark" title="Добавьте первый музей"
    hint="После этого можно создать локации, загрузить медиа и настроить киоски.">
    <Button variant="primary" glyph="plus" onClick={() => onOpen({ collection: 'museums' })}>Добавить музей</Button>
  </Empty>
}

function Setup({ space, onOpen }: { space: Workspace; onOpen: Open }) {
  const steps = [
    { collection: 'halls', label: 'Добавить локацию', done: 'Локация добавлена' },
    { collection: 'packages', label: 'Собрать контент-пакет', done: 'Контент-пакет создан' },
    { collection: 'kiosks', label: 'Добавить экспонат', done: 'Экспонат добавлен' },
  ] as const
  if (steps.every(step => records(space, step.collection).length)) return null
  return <section className="setup"><h2>Подготовка музея</h2><p>Укажите, где находится киоск и что он будет показывать.</p>
    <ul className="setup-steps">
      {steps.map(step => {
        const done = records(space, step.collection).length > 0
        return <li className={'setup-step' + (done ? ' is-done' : '')} key={step.collection}>
          <Icon name={done ? 'circle-check' : sections[step.collection].icon} />
          {done ? <a href={href(step.collection)}>{step.done}</a>
            : <button type="button" className="text-link" onClick={() => onOpen({ collection: step.collection })}>{step.label}</button>}
        </li>
      })}
    </ul>
  </section>
}

const stateIcons: Record<KioskStatus, Glyph> = {
  online: 'circle-check', off: 'power', 'sw-off': 'monitor',
  error: 'circle-alert', offline: 'wifi-off', updating: 'rotate-cw',
}

function bucket(status: KioskStatus): Filter {
  if (status === 'updating') return 'online'
  if (status === 'error' || status === 'offline') return 'issue'
  return status
}

function Summary({ kiosks, filter, onChange }: { kiosks: Entry[]; filter: Filter; onChange: (value: Filter) => void }) {
  const counts: Record<Filter, number> = { '': kiosks.length, online: 0, off: 0, 'sw-off': 0, issue: 0 }
  for (const kiosk of kiosks) counts[bucket(statusOf(kiosk))]++
  const metrics: [Filter, string, Glyph][] = [
    ['', 'Всего киосков', 'monitor'], ['online', 'Включены', 'circle-check'],
    ['off', 'Выключены', 'power'], ['sw-off', 'Выкл. ПО', 'monitor'], ['issue', 'Проблемы связи', 'circle-alert'],
  ]
  return <section className="panel status-summary" aria-label="Сводка по киоскам">
    <div className="metrics">
      {metrics.map(([value, label, glyph]) => <button type="button" key={value || 'all'} className="metric"
        aria-pressed={filter === value} onClick={() => onChange(value)}>
        <span className="inline"><Icon name={glyph} className={'metric-icon ' + (value === 'issue' ? 'error' : value)} />
          <span className="metric-label">{label}</span></span>
        <span className="metric-value">{counts[value]}</span>
      </button>)}
    </div>
    <div className="status-track" aria-hidden="true">
      {metrics.slice(1).map(([value]) => counts[value] > 0 && <span key={value} className={'bar-' + value} style={{ flexGrow: counts[value] }} />)}
    </div>
  </section>
}

function KioskCard({ kiosk, space, onOpen, onCommand }: { kiosk: Entry; space: Workspace; onOpen: Open; onCommand: Dispatch }) {
  const status = statusOf(kiosk)
  const pack = byId(space, 'packages', kiosk.contentPackage)
  const power = status === 'online' || status === 'updating' ? 'power_off' : 'power_on'
  const name = titleOf(kiosk)
  const powerLabel = power === 'power_off' ? 'Выключить' : 'Включить'
  return <article className="panel kiosk">
    <div className="inline spread">
      <div className="inline"><span className="kiosk-symbol"><Icon name="monitor" /></span>
        <button type="button" className="kiosk-open" onClick={() => onOpen({ collection: 'kiosks', id: kiosk.id })}>
          <h3 className="wrap">{name}</h3><p>{modeLabels[kiosk.mode as KioskMode] || modeLabels.browse}</p>
        </button>
      </div>
      <Status value={status} />
    </div>
    {pack ? <button type="button" className="kiosk-content kiosk-package"
      onClick={() => onOpen({ collection: 'packages', id: pack.id, kioskId: kiosk.id })}>
      <Icon name="package" /><span className="truncate">{titleOf(pack)}</span><Icon name="chevron-right" />
    </button> : <div className="kiosk-content"><Icon name="package" />Контент-пакет не назначен</div>}
    <div className="kiosk-actions inline spread">
      <div className="actions">
        <Button glyph="power" variant="compact" aria-label={powerLabel + ' — ' + name} onClick={() => onCommand({ command: power, kioskId: kiosk.id })}>{powerLabel}</Button>
        {status === 'online' && <IconButton glyph="rotate-cw" label={'Перезагрузить — ' + name} variant=""
          onClick={() => onCommand({ command: 'reboot', kioskId: kiosk.id })} />}
      </div>
      <IconButton glyph="chevron-right" label={'Настройки — ' + name} onClick={() => onOpen({ collection: 'kiosks', id: kiosk.id })} />
    </div>
  </article>
}

function Spotlight({ space, kiosks, onOpen }: { space: Workspace; kiosks: Entry[]; onOpen: Open }) {
  const kiosk = kiosks.find(item => item.id === 'city-history' && item.contentPackage)
    || kiosks.find(item => item.mode === 'browse' && item.contentPackage) || kiosks.find(item => item.contentPackage)
  const pack = byId(space, 'packages', kiosk?.contentPackage)
  if (!kiosk || !pack) return null
  const media = byId(space, 'media', array<string>(at(pack, 'screensaver.media'))[0])
  const source = media?.asset && str(media.mimeType).startsWith('image/') ? demoAsset(str(media.asset)) : ''
  return <section className="panel spotlight">
    {source && <img src={source} alt="" className="spotlight-image" />}
    <div className="spotlight-body">
      <h2>{titleOf(pack)}</h2><p>{titleOf(kiosk)}</p>
      <Button variant="tinted compact" glyph="play" onClick={() => onOpen({ collection: 'packages', id: pack.id, kioskId: kiosk.id })}>
        Предпросмотр пакета
      </Button>
    </div>
  </section>
}

function Rail({ space, kiosks, onOpen }: { space: Workspace; kiosks: Entry[]; onOpen: Open }) {
  const issues = kiosks.filter(kiosk => ['sw-off', 'offline', 'error'].includes(statusOf(kiosk)))
  const activity = space.activity.filter(event => event.museum === space.selectedId).slice(0, 4)
  return <aside className="dashboard-rail" aria-label="Предпросмотр и события киосков">
    <Spotlight space={space} kiosks={kiosks} onOpen={onOpen} />
    <section className="panel">
      <div className="rail-title"><h2>Требуют внимания</h2></div>
      {issues.length ? issues.map(kiosk => {
        const status = statusOf(kiosk)
        const issue = str(kiosk.demoIssue) || ({ 'sw-off': 'Приложение киоска выключено', offline: 'Киоск не на связи' } as Partial<Record<KioskStatus, string>>)[status] || 'Проверьте подключение'
        return <button type="button" className="rail-row" key={kiosk.id} onClick={() => onOpen({ collection: 'kiosks', id: kiosk.id })}>
          <Icon name={stateIcons[status]} className={'metric-icon ' + status} />
          <span><strong className="wrap">{titleOf(kiosk)}</strong><small className="wrap">{issue}</small></span>
        </button>
      }) : <p className="rail-row"><Icon name="circle-check" />Нет открытых проблем</p>}
    </section>
    {!!activity.length && <section className="panel">
      <div className="rail-title"><h2>Последние изменения</h2></div>
      {activity.map((event, index) => <button type="button" className="rail-row" key={event.time + '-' + index}
        onClick={() => onOpen({ collection: event.type, id: event.recordId })}>
        <Icon name={sections[event.type].icon} />
        <span><strong>{event.title}</strong><small className="wrap">{event.detail} · {dateText(event.time, true)}</small></span>
      </button>)}
    </section>}
  </aside>
}

export function Dashboard({ space, onOpen, onCommand }: { space: Workspace; onOpen: Open; onCommand: Dispatch }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('')
  const [hallId, setHallId] = useState('')
  const museum = byId(space, 'museums', space.selectedId)
  const kiosks = records(space, 'kiosks')
  const halls = orderedHalls(space)
  const query = search.trim().toLocaleLowerCase('ru')
  const shown = kiosks.filter(kiosk => {
    if (filter && bucket(statusOf(kiosk)) !== filter) return false
    const hall = byId(space, 'halls', kiosk.hall)
    if (hallId && hall?.id !== hallId && !hallParents(space, hall).some(parent => parent.id === hallId)) return false
    return [titleOf(kiosk), hallPath(space, hall), titleOf(byId(space, 'packages', kiosk.contentPackage))]
      .join(' ').toLocaleLowerCase('ru').includes(query)
  })
  const section = sections.dashboard
  return <>
    <PageHead title={section.title} description={section.description}>
      {museum && <Button variant="primary" glyph="plus" onClick={() => onOpen({ collection: 'kiosks' })}>{section.add}</Button>}
    </PageHead>
    {!museum ? <EmptyMuseum onOpen={onOpen} /> : <>
      <Setup space={space} onOpen={onOpen} />
      {kiosks.length ? <>
        <Summary kiosks={kiosks} filter={filter} onChange={setFilter} />
        <div className="toolbar">
          <div className="actions">
            <SearchInput label="Найти киоск" value={search} onChange={setSearch} />
            <label><span className="visually-hidden">Фильтр по локации</span>
              <select value={hallId} onChange={event => setHallId(event.currentTarget.value)}>
                <option value="">Все локации</option>
                {halls.map(hall => <option key={hall.id} value={hall.id}>{hallPath(space, hall)}</option>)}
              </select>
            </label>
          </div>
          <div className="inline">
            <Button glyph="power" variant="compact" onClick={() => onCommand({ command: 'power_on' })}>Включить всё</Button>
            <Button glyph="power" variant="compact" onClick={() => onCommand({ command: 'power_off' })}>Выключить всё</Button>
          </div>
        </div>
        <div className="dashboard-grid">
          <div>{shown.length ? [...halls, { id: '', name: 'Без локации' }].map(hall => {
            const devices = shown.filter(kiosk => (str(kiosk.hall) || '') === hall.id)
            if (!devices.length) return null
            const chain = hallParents(space, hall).map(titleOf).join(' / ')
            return <section className="zone" key={hall.id}>
              {chain && <p className="zone-path">{chain}</p>}
              <div className="section-head">
                <h2 className="wrap">{titleOf(hall)}</h2><span className="zone-count">{countText(devices.length, ['киоск','киоска','киосков'])}</span>
              </div>
              <div className="kiosk-grid">{devices.map(kiosk => <KioskCard key={kiosk.id} kiosk={kiosk} space={space} onOpen={onOpen} onCommand={onCommand} />)}</div>
            </section>
          }) : <Empty glyph="search" title="Киоски не найдены" hint="Измените фильтр или поисковый запрос.">
            <Button glyph="x" onClick={() => { setSearch(''); setFilter(''); setHallId('') }}>Сбросить фильтры</Button>
          </Empty>}</div>
          <Rail space={space} kiosks={kiosks} onOpen={onOpen} />
        </div>
      </> : <Empty glyph="monitor" title="Киосков пока нет" hint="Здесь появятся статусы и команды после добавления первого экспоната." />}
    </>}
  </>
}
