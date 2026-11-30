import sample from '../data/demo.json'
import {
  collections, array, at, id, object, str, titleOf,
  type Account, type Collection, type CommandTarget, type DemoStore, type Draft, type Entry,
  type KioskMode, type KioskStatus, type Workspace,
} from './model'

const storageKey = 'umka-cloud-react.v1'
const sessionKey = 'umka-cloud-react.account'

export const demoAccount: Account = {
  id: 'demo', name: 'Анна Соколова', email: 'demo@example.com', role: 'admin', demo: true,
}

const staticFiles: Record<string, string> = sample.assetFiles
export const demoAsset = (name: string) => import.meta.env.BASE_URL + (staticFiles[name] || 'demo/' + name)

export function emptyWorkspace(): Workspace {
  return { selectedId: '', museums: [], halls: [], kiosks: [], packages: [], media: [], themes: [], articles: [], activity: [] }
}

export function createDemo(): Workspace {
  const data = structuredClone(sample.workspace) as Workspace
  const delta = Date.now() - Date.parse(sample.createdAt)
  const rebase = (value: unknown) => typeof value === 'string' ? new Date(Date.parse(value) + delta).toISOString() : value
  for (const key of collections) {
    for (const entry of data[key]) {
      entry.createdAt = str(rebase(entry.createdAt))
      entry.updatedAt = str(rebase(entry.updatedAt))
      if (key !== 'kiosks') continue
      const state = object(entry.state)
      state.lastHeartbeat = rebase(state.lastHeartbeat)
      state.lastSyncAt = rebase(state.lastSyncAt)
    }
  }
  for (const event of data.activity) event.time = str(rebase(event.time))
  return data
}

export function loadStore(): DemoStore {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const data = JSON.parse(saved) as DemoStore
      if (Array.isArray(data.accounts) && data.spaces?.demo) return data
    }
  } catch {
    // An unavailable browser store still allows a fresh demo to open.
  }
  return { accounts: [], spaces: { demo: createDemo() } }
}

export function saveStore(data: DemoStore) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data))
  } catch {
    throw new Error('Браузер не смог сохранить данные. Проверьте свободное место и доступ к хранилищу.')
  }
}

export function getSession(): string {
  try { return sessionStorage.getItem(sessionKey) || 'demo' } catch { return 'demo' }
}

export function saveSession(account: string) {
  try { sessionStorage.setItem(sessionKey, account) } catch { /* The current tab still holds the session. */ }
}

export function records(space: Workspace, collection: Collection, museumId = space.selectedId): Entry[] {
  return collection === 'museums' ? space.museums : space[collection].filter(entry => entry.museum === museumId)
}

export function byId(space: Workspace, collection: Collection, key: unknown): Entry | undefined {
  return typeof key === 'string' ? space[collection].find(entry => entry.id === key) : undefined
}

export function hallParents(space: Workspace, entry?: Entry): Entry[] {
  const parents: Entry[] = []
  const visited = new Set([entry?.id])
  let current = byId(space, 'halls', entry?.parentHall)
  while (current && !visited.has(current.id)) {
    parents.unshift(current)
    visited.add(current.id)
    current = byId(space, 'halls', current.parentHall)
  }
  return parents
}

export function hallPath(space: Workspace, entry?: Entry): string {
  return entry ? [...hallParents(space, entry), entry].map(titleOf).join(' / ') : ''
}

export function orderedHalls(space: Workspace, museumId = space.selectedId): Entry[] {
  const sorted = records(space, 'halls', museumId).slice().sort((a, b) =>
    Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0) || titleOf(a).localeCompare(titleOf(b), 'ru'),
  )
  const ids = new Set(sorted.map(hall => hall.id))
  const visited = new Set<string>()
  const ordered: Entry[] = []
  const append = (hall: Entry) => {
    if (visited.has(hall.id)) return
    visited.add(hall.id)
    ordered.push(hall)
    sorted.filter(child => child.parentHall === hall.id).forEach(append)
  }
  sorted.filter(hall => !ids.has(str(hall.parentHall))).forEach(append)
  sorted.forEach(append)
  return ordered
}

export const modeLabels: Record<KioskMode, string> = {
  browse: 'Сенсорный выбор', loop: 'Автопоказ', game: 'Custom',
}

export const statusLabels: Record<KioskStatus, string> = {
  online: 'Включён', off: 'Выключен', 'sw-off': 'Выкл. ПО',
  error: 'Ошибка', offline: 'Нет связи', updating: 'Обновляется',
}

export function statusOf(kiosk: Entry): KioskStatus {
  const status = str(kiosk.demoStatus) || str(at(kiosk, 'state.status'))
  if (!kiosk.demoStatus && at(kiosk, 'power.desiredPowerState') === 'off') return 'off'
  return Object.hasOwn(statusLabels, status) ? status as KioskStatus : 'offline'
}

export function addActivity(space: Workspace, type: Collection, entry: Entry, title: string) {
  space.activity.unshift({
    museum: type === 'museums' ? entry.id : entry.museum || space.selectedId,
    type, recordId: entry.id, time: new Date().toISOString(), title, detail: titleOf(entry),
  })
  space.activity.length = Math.min(space.activity.length, 80)
}

export function applyCommand(space: Workspace, request: CommandTarget, account: Account) {
  const { command, kioskId, hallId } = request
  const optIn = command === 'power_on' ? 'includeInPowerOn' : 'includeInPowerOff'
  const kiosks = records(space, 'kiosks').filter(kiosk => kioskId
    ? kiosk.id === kioskId
    : (!hallId || kiosk.hall === hallId) && kiosk[optIn] !== false)
  if (!kiosks.length) throw new Error('В выбранной области нет киосков для этой команды.')
  if (command === 'sync' && kiosks.some(kiosk => statusOf(kiosk) !== 'online' || !kiosk.contentPackage)) {
    throw new Error('Для обновления нужен включённый киоск с контент-пакетом.')
  }
  const now = new Date().toISOString()
  for (const kiosk of kiosks) {
    const state = object(kiosk.state)
    if (command === 'sync') {
      kiosk.state = { ...state, syncStatus: 'synced', lastSyncAt: now,
        contentVersion: str(byId(space, 'packages', kiosk.contentPackage)?.contentHash).slice(0, 8) || '1' }
      continue
    }
    const off = command === 'power_off'
    kiosk.demoStatus = off ? 'off' : 'online'
    kiosk.demoIssue = ''
    kiosk.state = { ...state, status: off ? 'offline' : 'online', lastHeartbeat: off ? state.lastHeartbeat : now }
    kiosk.power = { desiredPowerState: off ? 'off' : 'on', pendingCommand: { type: 'none', issuedAt: now, issuedBy: account.id } }
  }
  const label = { power_on: 'Киоск включён', power_off: 'Киоск выключен', reboot: 'Киоск перезагружен', sync: 'Контент обновлён' }[command]
  if (kioskId) addActivity(space, 'kiosks', kiosks[0], label)
  return { label, count: kiosks.length }
}

export function slugFor(name: string, key: string) {
  const letters = 'абвгдежзийклмнопрстуфхцчшщъыьэюя'
  const latin = ['a','b','v','g','d','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','kh','ts','ch','sh','sch','','y','','e','yu','ya']
  const base = [...name.toLowerCase().replaceAll('ё','е')].map(char =>
    letters.includes(char) ? latin[letters.indexOf(char)] : char,
  ).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48).replace(/-$/, '')
  return (base || 'umka') + '-' + key.slice(0, 6)
}

export async function checksum(data: BufferSource) {
  if (!crypto.subtle) throw new Error('Для сохранения откройте демо через HTTPS или localhost.')
  const result = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(result)].map(piece => piece.toString(16).padStart(2, '0')).join('')
}

async function passwordDigest(password: string, salt: string) {
  if (!crypto.subtle) throw new Error('Для входа откройте демо через HTTPS или localhost.')
  const encoder = new TextEncoder()
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 150000, salt: encoder.encode(salt),
  }, material, 256)
  return [...new Uint8Array(bits)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function makeAccount(name: string, email: string, password: string, phone: string): Promise<Account> {
  const salt = id()
  return { id: id(), name, email, phone, role: 'admin', salt, digest: await passwordDigest(password, salt) }
}

export async function checkCredentials(account: Account | undefined, password: string) {
  return account?.salt ? account.digest === await passwordDigest(password, account.salt) : false
}

export function catalogCounts(entry: Draft) {
  return {
    browse: array(entry.menuItems).length,
    loop: array(at(entry, 'playlist.items')).length,
    game: array(at(entry, 'games.objects')).length,
  }
}
