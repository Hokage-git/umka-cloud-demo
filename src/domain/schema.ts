import schema from '../data/cms-schema.json'
import { array, at, id, object, setAt, str, type Draft, type EditorKind, type Entry, type Workspace } from './model'
import { byId, slugFor } from './workspace'

export interface Choice { value: string; label: string }
export interface Branch { name?: string; label?: string | false; fields: Field[] }
export interface Block extends Branch { slug: string }
export interface Field {
  type: string
  name?: string
  label?: string | false
  relationTo?: string
  hasMany?: boolean
  required?: boolean
  readOnly?: boolean
  localized?: boolean
  fields?: Field[]
  tabs?: Branch[]
  blocks?: Block[]
  options?: (Choice | string)[]
  defaultValue?: unknown
  help?: string
  placeholder?: string
  singular?: string
  format?: string
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
  minRows?: number
  maxRows?: number
  wide?: boolean
  single?: boolean
  singleLine?: boolean
  ordered?: boolean
  emptyLabel?: string
}

type BasicField = Partial<Field> & { path: string }
export const fieldsByCollection = schema as unknown as Record<EditorKind, Field[]>
const core: Record<EditorKind, BasicField[]> = {
  museums: [{ path: 'name', label: 'Название музея', wide: true, help: '' }, { path: 'address', wide: true, help: '' }],
  halls: [
    { path: 'name', label: 'Название локации', wide: true, help: '' },
    { path: 'level', label: 'Тип локации', defaultValue: '3', options: [
      { value: '1', label: 'Здание' }, { value: '2', label: 'Этаж' }, { value: '3', label: 'Зал' },
    ], help: '' },
    { path: 'parentHall', emptyLabel: 'На уровне музея', help: 'Зал можно добавить к музею или вложить в этаж.' },
  ],
  kiosks: [
    { path: 'name', label: 'Название экспоната', wide: true, help: '' },
    { path: 'hall', help: '' },
    { path: 'mode', defaultValue: 'browse', help: '', options: [
      { label: 'Сенсорный выбор', value: 'browse' }, { label: 'Автопоказ', value: 'loop' }, { label: 'Custom', value: 'game' },
    ] },
    { path: 'contentPackage', help: 'Один пакет можно назначить нескольким киоскам.' },
    { path: 'theme', emptyLabel: 'Стандартная тема', help: '' },
  ],
  packages: [
    { path: 'name', label: 'Название пакета', wide: true, help: '' },
    { path: 'screensaver.title', label: 'Заголовок заставки', singleLine: true, wide: true, help: '' },
    { path: 'screensaver.media', label: 'Фон заставки', single: true, wide: true, emptyLabel: 'Однотонный фон', help: 'Изображение или видео из медиатеки.' },
    { path: 'menuItems', label: 'Карточки витрины', singular: 'карточку', help: 'Посетитель выбирает карточку на сенсорном экране.' },
    { path: 'playlist.items', label: 'Плейлист автопоказа', ordered: true, help: 'Файлы будут показаны в порядке списка.' },
  ],
  media: [
    { path: 'title', wide: true, help: 'Если оставить пустым, используем имя файла.' },
    { path: 'description', wide: true, help: '' },
  ],
  themes: [
    { path: 'name', label: 'Название темы', wide: true, help: '' },
    { path: 'appearance', help: '' },
    { path: 'colors.primary', type: 'color', label: 'Основной цвет', defaultValue: '#296fe8', help: '' },
  ],
  articles: [{ path: 'title', wide: true, help: '' }, { path: 'content', wide: true, help: '' }],
  users: [{ path: 'name', wide: true }, { path: 'phone', wide: true }],
}

export const advancedHints: Record<EditorKind, string> = {
  museums: 'Идентификатор, часовой пояс и график работы',
  halls: 'Музей, описание и порядок сортировки',
  kiosks: 'Экран, сеть, локализация и диагностика',
  packages: 'Заставка, структура витрины, плейлист и Custom',
  media: 'Локализация, субтитры и свойства файла',
  themes: 'Палитра, шрифты, фон и стили',
  articles: 'Медиа внутри статьи',
  users: 'Роль и доступ к музеям',
}

const labels: Record<string, string> = {
  slug: 'Технический идентификатор (Slug)', games: 'Игровой контент',
  playlist: 'Плейлист', guideContent: 'Материалы экскурсовода', diagnostics: 'Диагностика',
  checksum: 'Контрольная сумма файла', deliveredChecksum: 'Контрольная сумма доставки',
}
export const fieldLabel = (field: Field) => typeof field.label === 'string' && field.label.trim() ? field.label : labels[field.name || ''] || field.name || ''
export const fieldPath = (prefix: string, name?: string) => name ? (prefix ? prefix + '.' : '') + name : prefix

function flattenFields(fields: Field[], prefix = ''): (Field & { path: string })[] {
  return fields.flatMap(field => {
    const path = fieldPath(prefix, field.name)
    if (field.tabs) return field.tabs.flatMap(tab => flattenFields(tab.fields, fieldPath(path, tab.name)))
    if (['group', 'collapsible', 'row'].includes(field.type)) return flattenFields(field.fields || [], path)
    return [{ ...field, path }]
  })
}

function omitFields(fields: Field[], paths: Set<string>, prefix = ''): Field[] {
  return fields.flatMap(field => {
    const path = fieldPath(prefix, field.name)
    if (field.name && paths.has(path)) return []
    if (field.tabs) {
      const tabs = field.tabs.map(tab => ({ ...tab, fields: omitFields(tab.fields, paths, fieldPath(path, tab.name)) })).filter(tab => tab.fields.length)
      return tabs.length ? [{ ...field, tabs }] : []
    }
    if (['group', 'collapsible', 'row'].includes(field.type)) {
      const children = omitFields(field.fields || [], paths, path)
      return children.length ? [{ ...field, fields: children }] : []
    }
    return [field]
  })
}

export function formFields(kind: EditorKind) {
  const fields = fieldsByCollection[kind]
  const flat = flattenFields(fields)
  const primary = core[kind].map(item => {
    const field = flat.find(candidate => candidate.path === item.path)
    if (!field) throw new Error('Не найдено поле CMS: ' + kind + '.' + item.path)
    return { ...field, ...item }
  })
  const advanced = omitFields(fields, new Set(primary.map(field => field.path)))
  if (kind === 'users') {
    return {
      primary,
      advanced: [{ name: 'email', type: 'text', label: 'Электронная почта', readOnly: true }, ...advanced.map(field => ({ ...field, readOnly: true }))],
    }
  }

  if (kind === 'media') {
    advanced.push({
      type: 'collapsible', label: 'Производные файлы', fields: [
        { name: 'url', type: 'text', label: 'URL файла', readOnly: true },
        { name: 'thumbnailURL', type: 'text', label: 'URL миниатюры', readOnly: true },
        { type: 'group', name: 'sizes', label: 'Размеры изображений', fields: ['thumbnail','kiosk_hd','kiosk_4k','kiosk_original'].map(name => ({
          type: 'group', name, label: name, fields: [
            { name: 'url', type: 'text', label: 'URL', readOnly: true },
            { name: 'filename', type: 'text', label: 'Имя файла', readOnly: true },
            { name: 'width', type: 'number', label: 'Ширина', readOnly: true },
            { name: 'height', type: 'number', label: 'Высота', readOnly: true },
            { name: 'mimeType', type: 'text', label: 'MIME-тип', readOnly: true },
            { name: 'filesize', type: 'number', label: 'Размер (байт)', readOnly: true },
          ],
        })) },
      ],
    })
  }
  advanced.push({
    type: 'collapsible', label: 'Сведения о записи', fields: [
      { name: 'id', type: 'text', label: 'ID', readOnly: true },
      { name: 'createdAt', type: 'date', label: 'Создано', readOnly: true },
      { name: 'updatedAt', type: 'date', label: 'Обновлено', readOnly: true },
    ],
  })
  return { primary, advanced }
}

export function readOnlyField(kind: EditorKind, field: Field, path: string): boolean {
  return Boolean(field.readOnly || path === 'museum'
    || (kind === 'kiosks' && /^(state|playbackState|diagnostics|power)(\.|$)/.test(path)))
}

export function withDefaults(fields: Field[], record: Draft): Draft {
  let next = { ...record }
  for (const field of flattenFields(fields)) {
    const original = at(next, field.path)
    if (original == null && field.defaultValue !== undefined) next = setAt(next, field.path, structuredClone(field.defaultValue))
    if ((field.type === 'array' || field.type === 'blocks') && Array.isArray(original)) {
      const rows = array(original).map(row => {
        const nested = field.blocks?.find(block => block.slug === row.blockType)?.fields || field.fields || []
        return withDefaults(nested, { ...row, id: str(row.id) || id() })
      })
      next = setAt(next, field.path, rows)
    }
  }
  return next
}

export function newDraft(kind: EditorKind, space: Workspace, existing?: Draft): Draft {
  const fresh: Draft = { id: id() }
  if (kind !== 'museums' && kind !== 'users') fresh.museum = space.selectedId
  if (kind === 'halls') fresh.sortOrder = Math.max(-1, ...space.halls.map(item => Number(item.sortOrder ?? 0))) + 1
  if (kind === 'kiosks') {
    const museum = byId(space, 'museums', space.selectedId)
    fresh.settings = {
      idleTimeoutSeconds: at(museum, 'settings.defaultIdleTimeout') ?? 120,
      volume: at(museum, 'settings.defaultVolume') ?? 80,
    }
  }
  const next = withDefaults(fieldsByCollection[kind], { ...fresh, ...structuredClone(existing || {}) })
  return core[kind].reduce((result, field) => at(result, field.path) == null && field.defaultValue !== undefined
    ? setAt(result, field.path, field.defaultValue)
    : result, next)
}

export function prepareEntity(kind: Exclude<EditorKind, 'users'>, draft: Draft): Entry {
  const now = new Date().toISOString()
  const entry: Entry = {
    ...draft, id: str(draft.id) || id(),
    createdAt: str(draft.createdAt) || now, updatedAt: now,
  }
  if (['museums','themes','kiosks'].includes(kind) && !entry.slug) entry.slug = slugFor(str(entry.name), entry.id)

  function fillGenerated(fields: Field[], record: Draft): Draft {
    let result = { ...record }
    for (const field of flattenFields(fields)) {
      if (field.type !== 'array' && field.type !== 'blocks') continue
      const original = at(result, field.path)
      if (!Array.isArray(original)) continue
      const rows = array(original).map(row => {
        const key = str(row.id) || id()
        const next = { ...row, id: key }
        const children = field.blocks?.find(block => block.slug === row.blockType)?.fields || field.fields || []
        const computed: Record<string, string> = { itemId: key.slice(0, 8), blockId: key.slice(0, 8), key: 'media-' + key.slice(0, 8), slug: slugFor('font', key) }
        const derived = object(next)
        for (const child of children) {
          if (child.name && child.readOnly && computed[child.name] && !derived[child.name]) derived[child.name] = computed[child.name]
        }
        return fillGenerated(children, derived)
      })
      result = setAt(result, field.path, rows)
    }
    return result
  }

  Object.assign(entry, fillGenerated(fieldsByCollection[kind], entry))
  if (kind === 'themes') entry.fontFamily = str(at(entry, 'fonts.0.slug'))
  return entry
}
