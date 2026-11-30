import { useState, type ReactNode } from 'react'
import { at, countText, dateText, safeHex, str, titleOf, type Collection as CollectionKey, type EditorTarget,
  type Entry, type KioskMode, type Workspace,
} from '../domain/model'
import { fileSize, mediaKind, mediaLabels } from '../domain/media'
import { byId, catalogCounts, hallParents, hallPath, modeLabels, orderedHalls, records, statusOf } from '../domain/workspace'
import { Button, Empty, Icon, IconButton, PageHead, RouteButton, SearchInput, Status } from '../components/ui'
import { MediaThumbnail } from '../components/Media'
import { EmptyMuseum } from './Dashboard'
import { sections } from './sections'

const headers: Record<CollectionKey, string[]> = {
  museums: ['Название', 'Адрес', 'Часовой пояс', 'Локации'],
  halls: ['Название', 'Уровень', 'Киоски'],
  kiosks: ['Название', 'Локация', 'Режим', 'Контент-пакет', 'Состояние'],
  packages: ['Название', 'Витрина', 'Автопоказ', 'Custom', 'На киосках'],
  media: ['Название', 'Тип', 'Размер', 'Добавлено'],
  themes: ['Название', 'Схема', 'Обновлено'],
  articles: ['Заголовок', 'Обновлено'],
}
const empty: Record<CollectionKey, [string, string]> = {
  museums: ['Добавьте первый музей', 'Создайте музей для экспозиций и киосков.'],
  halls: ['Локаций пока нет', 'Добавьте здание, этаж или зал. Локацию можно выбрать в настройках экспоната.'],
  kiosks: ['Экспонатов пока нет', 'Добавьте киоск, привяжите к локации и назначьте контент-пакет.'],
  packages: ['Контент-пакетов пока нет', 'Создайте пакет с заставкой, карточками или файлами для автопоказа.'],
  media: ['Медиафайлов пока нет', 'Загрузите файлы для витрины, заставки или плейлиста.'],
  themes: ['Тем пока нет', 'Создайте тему с цветами музея и назначьте её экспонату.'],
  articles: ['Статей пока нет', 'Добавьте статью, чтобы выбрать её в карточке витрины.'],
}

function rowCells(collection: CollectionKey, entry: Entry, space: Workspace, onOpen: (target: EditorTarget) => void): ReactNode[] {
  const detail = collection === 'museums' && entry.id === space.selectedId ? 'Активный музей'
    : collection === 'halls' ? hallParents(space, entry).map(titleOf).join(' / ')
    : collection === 'media' ? str(entry.filename) : ''
  const thumb = collection === 'media' ? <MediaThumbnail entry={entry} />
    : collection === 'themes' ? <span className="theme-swatch" style={{ backgroundColor: safeHex(at(entry, 'colors.primary'), '#296fe8') }} />
    : <span className="row-icon"><Icon name={sections[collection].icon} /></span>
  const name = <div className="inline">{thumb}<div>
    <button className="row-title" type="button" onClick={() => onOpen({ collection, id: entry.id })}>{titleOf(entry)}</button>
    {detail && <p className="row-detail wrap">{detail}</p>}
  </div></div>
  switch (collection) {
    case 'museums': return [name, str(entry.address) || '—', str(entry.timezone) || '—', records(space, 'halls', entry.id).length]
    case 'halls': return [name, ({ '1': 'Здание', '2': 'Этаж', '3': 'Зал' } as Record<string, string>)[str(entry.level)] || '—',
      records(space, 'kiosks').filter(kiosk => kiosk.hall === entry.id).length]
    case 'kiosks': return [name, titleOf(byId(space, 'halls', entry.hall)) || '—', modeLabels[entry.mode as KioskMode] || '—',
      titleOf(byId(space, 'packages', entry.contentPackage)) || '—', <Status value={statusOf(entry)} />]
    case 'packages': {
      const counts = catalogCounts(entry)
      return [name, countText(counts.browse, ['карточка','карточки','карточек']), countText(counts.loop, ['файл','файла','файлов']),
        counts.game || '—', records(space, 'kiosks').filter(kiosk => kiosk.contentPackage === entry.id).length]
    }
    case 'media': return [name, mediaLabels[mediaKind(entry.mimeType)], fileSize(entry.filesize), dateText(entry.createdAt)]
    case 'themes': return [name, entry.appearance === 'dark' ? 'Тёмная' : 'Светлая', dateText(entry.updatedAt)]
    case 'articles': return [name, dateText(entry.updatedAt)]
  }
}

export function CollectionView({ collection, space, onOpen }: { collection: CollectionKey; space: Workspace; onOpen: (target: EditorTarget) => void }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const config = sections[collection]
  const items = collection === 'halls' ? orderedHalls(space) : records(space, collection)
  const search = query.trim().toLocaleLowerCase('ru')
  const filtered = items.filter(item =>
    (!kind || mediaKind(item.mimeType) === kind) && [titleOf(item), item.address, item.filename, item.description,
      collection === 'halls' ? hallPath(space, item) : '']
      .filter(value => typeof value === 'string').join(' ').toLocaleLowerCase('ru').includes(search),
  )
  const add = <Button variant="primary" glyph={collection === 'media' ? 'upload' : 'plus'} onClick={() => onOpen({ collection })}>{config.add}</Button>
  const canAdd = collection === 'museums' || Boolean(space.selectedId)
  const linked = collection === 'packages' ? <RouteButton route="articles" glyph="book-open">Статьи</RouteButton>
    : collection === 'articles' ? <RouteButton route="packages" glyph="arrow-left">К пакетам</RouteButton> : null

  return <>
    <PageHead title={config.title} description={config.description}>
      {canAdd && (linked || items.length > 0) ? <>{linked}{items.length > 0 && add}</> : null}
    </PageHead>
    {!space.selectedId ? <EmptyMuseum onOpen={onOpen} /> : !items.length
      ? <Empty glyph={config.icon} title={empty[collection][0]} hint={empty[collection][1]}>{add}</Empty>
      : <section className="panel list-panel" aria-label={config.title}>
        <div className="list-tools">
          <div className="actions"><SearchInput label="Поиск по названию" value={query} onChange={setQuery} />
            {collection === 'media' && <label><span className="visually-hidden">Тип медиа</span>
              <select value={kind} onChange={event => setKind(event.currentTarget.value)}>
                <option value="">Все типы</option>
                {Object.entries(mediaLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>}
          </div>
          <span className="filters-count">{filtered.length} из {items.length}</span>
        </div>
        {filtered.length ? <div className="table-scroll">
          <table role="table"><thead role="rowgroup"><tr role="row">
            {headers[collection].map(label => <th key={label} scope="col" role="columnheader">{label}</th>)}
            <th scope="col" role="columnheader" aria-label="Открыть" />
          </tr></thead><tbody role="rowgroup">
            {filtered.map(entry => <tr role="row" key={entry.id}>
              {rowCells(collection, entry, space, onOpen).map((value, index) => <td role="cell" key={index} data-label={headers[collection][index]}>{value}</td>)}
              <td role="cell">
                <IconButton glyph={collection === 'packages' ? 'monitor' : 'chevron-right'}
                  label={(collection === 'packages' ? 'Редактор и предпросмотр — ' : 'Открыть — ') + titleOf(entry)}
                  onClick={() => onOpen({ collection, id: entry.id })} />
              </td>
            </tr>)}
          </tbody></table>
        </div> : <p className="data-empty">По этому запросу ничего не найдено.</p>}
      </section>}
  </>
}
