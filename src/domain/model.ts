export const collections = ['museums', 'halls', 'kiosks', 'packages', 'media', 'themes', 'articles'] as const
export type Collection = typeof collections[number]
export type EditorKind = Collection | 'users'
export type WorkspaceRoute = Collection | 'dashboard'
export type Route = WorkspaceRoute | 'login' | 'register'
export type KioskStatus = 'online' | 'off' | 'sw-off' | 'error' | 'offline' | 'updating'
export type KioskMode = 'browse' | 'loop' | 'game'
export type Command = 'power_on' | 'power_off' | 'reboot' | 'sync'

export type Draft = Record<string, unknown>

export interface Entry extends Draft {
  id: string
  museum?: string
  name?: string
  slug?: string
  createdAt?: string
  updatedAt?: string
}

export interface Account {
  id: string
  name: string
  email: string
  phone?: string
  role: 'admin' | 'guide'
  demo?: boolean
  salt?: string
  digest?: string
}

export interface Activity {
  museum: string
  type: Collection
  recordId: string
  time: string
  title: string
  detail: string
}

export type Workspace = Record<Collection, Entry[]> & {
  selectedId: string
  activity: Activity[]
}

export interface DemoStore {
  accounts: Account[]
  spaces: Record<string, Workspace>
}

export interface EditorTarget {
  collection: EditorKind
  id?: string
  kioskId?: string
}

export interface CommandTarget {
  command: Command
  kioskId?: string
  hallId?: string
}

export function object(value: unknown): Draft {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Draft : {}
}

export function array<T = Draft>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : []
}

export function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function plainText(value: unknown, locale = 'ru'): string {
  if (typeof value === 'string') return value
  const entry = object(value)
  if (entry.root) {
    const nodeText = (node: Draft): string => str(node.text) || array(node.children).map(nodeText).join('')
    return array(object(entry.root).children).map(nodeText).join('\n')
  }
  return str(entry[locale]) || str(entry.ru) || str(entry.en)
}

export function titleOf(entry?: Entry): string {
  return entry?.name || plainText(entry?.title) || str(entry?.filename) || ''
}

export function at(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) =>
    Array.isArray(node) ? node[Number(key)] : object(node)[key],
  value)
}

export function setAt(draft: Draft, path: string, value: unknown): Draft {
  const keys = path.split('.')
  function update(node: unknown, index: number): unknown {
    if (index === keys.length) return value
    const key = keys[index]
    if (Array.isArray(node)) {
      const next = node.slice()
      next[Number(key)] = update(next[Number(key)], index + 1)
      return next
    }
    const properties = object(node)
    return { ...properties, [key]: update(properties[key], index + 1) }
  }
  return update(draft, 0) as Draft
}

export function move<T>(list: T[], index: number, step: number): T[] {
  const to = index + step
  if (index < 0 || to < 0 || to >= list.length) return list
  const next = list.slice()
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

export function id(): string {
  return globalThis.crypto?.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function safeHex(value: unknown, fallback = ''): string {
  const text = str(value)
  return /^#[\da-f]{6}$/i.test(text) ? text : fallback
}

export function dateText(value: unknown, includeTime = false): string {
  const date = new Date(str(value))
  if (!Number.isFinite(date.getTime())) return '—'
  const options: Intl.DateTimeFormatOptions = includeTime
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' }
  return new Intl.DateTimeFormat('ru-RU', options).format(date).replace(/ г\.$/, '')
}

const pluralRules = new Intl.PluralRules('ru')
export function countText(count: number, words: [string, string, string]): string {
  const kind = pluralRules.select(count)
  return count + ' ' + words[kind === 'one' ? 0 : kind === 'few' ? 1 : 2]
}
