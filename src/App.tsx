import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Brand, Button, Dialog, href, Icon, IconButton, type Glyph } from './components/ui'
import { Auth, ThemeButton } from './features/Auth'
import { CollectionView } from './features/Collection'
import { Dashboard } from './features/Dashboard'
import { Editor } from './features/Editor'
import { navigation, sections } from './features/sections'
import { deleteBlob, saveFile } from './domain/media'
import { collections, countText, object, str, titleOf, type Account, type Command, type CommandTarget,
  type DemoStore, type Draft, type EditorTarget, type Route, type Workspace, type WorkspaceRoute,
} from './domain/model'
import { prepareEntity } from './domain/schema'
import { addActivity, applyCommand, byId, checkCredentials, checksum, demoAccount,
  emptyWorkspace, getSession, loadStore, makeAccount, saveSession, saveStore, statusOf,
} from './domain/workspace'

const uiThemeKey = 'umka-cloud-react.theme'
const commands: Record<Command, { label: string; glyph: Glyph }> = {
  power_on: { label: 'Включить', glyph: 'power' }, power_off: { label: 'Выключить', glyph: 'power' },
  reboot: { label: 'Перезагрузить', glyph: 'rotate-cw' }, sync: { label: 'Обновить контент', glyph: 'package' },
}

function readRoute(): Route {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0]
  if (name === 'login' || name === 'register') return name
  return (collections as readonly string[]).includes(name) ? name as WorkspaceRoute : 'dashboard'
}

function navigate(route: Route) {
  if (location.hash !== href(route)) location.hash = href(route)
}

function readTheme(): boolean {
  try { return localStorage.getItem(uiThemeKey) === 'dark' } catch { return false }
}

function Shell({ account, route, space, dark, onTheme, onMuseum, onLogout, onOpen, onCommand }: {
  account: Account; route: WorkspaceRoute; space: Workspace; dark: boolean
  onTheme: () => void; onMuseum: (id: string) => void; onLogout: () => void
  onOpen: (target: EditorTarget) => void; onCommand: (target: CommandTarget) => void
}) {
  const [openNav, setOpenNav] = useState(false)
  const profile = useRef<HTMLDetailsElement>(null)
  const initials = account.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !profile.current?.contains(event.target) && profile.current) profile.current.open = false
    }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (profile.current?.open) profile.current.open = false
      setOpenNav(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [])
  const shut = () => setOpenNav(false)
  return <>
    <aside className={'sidebar' + (openNav ? ' is-open' : '')} id="sidebar">
      <div className="sidebar-brand"><a href={href('dashboard')} onClick={shut}><Brand /></a></div>
      <nav aria-label="Разделы">{navigation.map(group => <div key={group.title} className="nav-group">
        <p className="nav-label">{group.title}</p>
        {group.routes.map(name => <a href={href(name)} className="nav-link" key={name} onClick={shut}
          aria-current={name === route ? 'page' : undefined}>
          <Icon name={sections[name].icon} />{sections[name].title}
        </a>)}
      </div>)}</nav>
      <div className="sidebar-foot inline"><span className="demo-dot" aria-hidden="true" />Демонстрационный режим</div>
    </aside>
    <button type="button" className="nav-overlay" onClick={shut} aria-label="Закрыть меню" />
    <header className="topbar">
      <div className="inline">
        <IconButton className="menu-toggle" glyph="menu" label="Открыть меню" aria-expanded={openNav} aria-controls="sidebar" onClick={() => setOpenNav(!openNav)} />
        <div className="workspace-picker">
          <span className="workspace-mark"><Icon name="landmark" /></span>
          {space.museums.length ? <label>
            <span className="visually-hidden">Активный музей</span>
            <select value={space.selectedId} onChange={event => onMuseum(event.currentTarget.value)}>
              {space.museums.map(museum => <option key={museum.id} value={museum.id}>{titleOf(museum)}</option>)}
            </select>
          </label> : <span className="muted">Рабочее пространство</span>}
        </div>
      </div>
      <div className="topbar-actions">
        <ThemeButton dark={dark} onClick={onTheme} /><span className="rule" aria-hidden="true" />
        <details className="profile" ref={profile}>
          <summary className="inline" aria-label="Меню профиля">
            <span className="avatar">{initials}</span><span className="profile-name truncate">{account.name}</span>
            <span className="profile-chevron"><Icon name="chevron-down" /></span>
          </summary>
          <div className="profile-menu">
            <p className="wrap"><strong>{account.name}</strong><br /><small className="muted">{account.demo ? 'Пример музея' : account.email}</small></p>
            {account.demo ? <>
              <a className="btn ghost" href={href('register')}><Icon name="plus" />Зарегистрироваться</a>
              <a className="btn ghost" href={href('login')}><Icon name="log-in" />Войти</a>
            </> : <>
              <Button glyph="settings" variant="ghost" onClick={() => {
                if (profile.current) profile.current.open = false
                onOpen({ collection: 'users', id: account.id })
              }}>Настройки профиля</Button>
              <Button glyph="log-out" variant="ghost" onClick={onLogout}>Выйти</Button>
            </>}
          </div>
        </details>
      </div>
    </header>
    <main className="main" id="main-content"><div className="content">
      {route === 'dashboard' ? <Dashboard space={space} onOpen={onOpen} onCommand={onCommand} key={space.selectedId} />
        : <CollectionView collection={route} space={space} onOpen={onOpen} key={route + '/' + space.selectedId} />}
    </div></main>
  </>
}

export function App() {
  const [store, setStore] = useState(loadStore)
  const currentStore = useRef(store)
  const [accountId, setAccountId] = useState(getSession)
  const [route, setRoute] = useState(readRoute)
  const [dark, setDark] = useState(readTheme)
  const [target, setTarget] = useState<EditorTarget>()
  const [command, setCommand] = useState<CommandTarget>()
  const [toast, setToast] = useState<{ message: string; error: boolean }>()
  const account = store.accounts.find(candidate => candidate.id === accountId) || demoAccount
  const space = store.spaces[account.id] || store.spaces.demo
  const signedOut = route === 'login' || route === 'register'

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      setTarget(undefined)
      setCommand(undefined)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    document.title = signedOut ? 'УМКА Облако' : sections[route].title + ' · УМКА'
  }, [route, signedOut])

  useLayoutEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(undefined), 4500)
    return () => clearTimeout(timer)
  }, [toast])

  function changeStore<T>(update: (data: DemoStore) => T) {
    const copy = structuredClone(currentStore.current)
    const result = update(copy)
    saveStore(copy)
    currentStore.current = copy
    setStore(copy)
    return result
  }

  function alert(message: string, error = false) {
    setToast({ message, error })
  }

  function switchTheme() {
    const next = !dark
    setDark(next)
    try { localStorage.setItem(uiThemeKey, next ? 'dark' : 'light') } catch { /* The theme still changes in the current tab. */ }
  }

  function signIn(id: string, to: Route) {
    setAccountId(id)
    saveSession(id)
    navigate(to)
  }

  async function authenticate(params: { name: string; phone: string; email: string; password: string }, register: boolean) {
    const find = (store: DemoStore) => store.accounts.find(entry => entry.email === params.email)
    if (register) {
      if (!params.name) throw new Error('Укажите своё имя.')
      if (find(currentStore.current)) throw new Error('Аккаунт с этой почтой уже есть. Войдите с вашим паролем.')
      const account = await makeAccount(params.name, params.email, params.password, params.phone)
      changeStore(data => {
        if (find(data)) throw new Error('Аккаунт с этой почтой уже есть.')
        data.accounts.push(account)
        data.spaces[account.id] = emptyWorkspace()
      })
      signIn(account.id, 'museums')
      return
    }
    const saved = find(currentStore.current)
    if (!saved || !await checkCredentials(saved, params.password)) throw new Error('Неверная почта или пароль.')
    signIn(saved.id, currentStore.current.spaces[saved.id]?.selectedId ? 'dashboard' : 'museums')
  }

  function openEditor(next: EditorTarget) {
    if (next.collection !== 'museums' && next.collection !== 'users' && !space.selectedId) {
      setTarget({ collection: 'museums' })
      return
    }
    if (next.id && next.collection !== 'users' && !byId(space, next.collection, next.id)) {
      alert('Запись больше недоступна.', true)
      return
    }
    setTarget(next)
  }

  async function saveEditor(draft: Draft, file: File | null) {
    if (!target) return
    const { collection, id } = target
    if (collection === 'users') {
      changeStore(data => {
        const profile = data.accounts.find(item => item.id === account.id)
        if (!profile) throw new Error('Аккаунт больше недоступен.')
        profile.name = str(draft.name).trim()
        profile.phone = str(draft.phone).trim()
      })
      setTarget(undefined)
      alert('Профиль сохранён')
      return
    }

    const entry = prepareEntity(collection, draft)
    if (typeof entry.name === 'string') entry.name = entry.name.trim()
    if (typeof entry.title === 'string') entry.title = entry.title.trim()
    let uploaded = ''
    let previousFile = ''
    try {
      if (collection === 'packages') {
        const { contentHash: _hash, createdAt: _created, updatedAt: _updated, ...material } = entry
        entry.contentHash = await checksum(new TextEncoder().encode(JSON.stringify(material)))
      }
      if (collection === 'media' && file) {
        const metadata = await saveFile(file)
        uploaded = metadata.storageId
        Object.assign(entry, metadata)
        entry.title ||= file.name.replace(/\.[^.]+$/, '')
      }
      if (collection === 'media') entry.title ||= str(entry.filename)
      changeStore(data => {
        const current = data.spaces[account.id]
        if (!current) throw new Error('Рабочее пространство больше недоступно.')
        const prior = byId(current, collection, entry.id)
        if (id && !prior) throw new Error('Запись больше недоступна.')
        if (entry.slug && current[collection].some(item => item.id !== entry.id && item.slug === entry.slug)) {
          throw new Error('Этот технический идентификатор уже используется.')
        }
        if (collection === 'halls' && current.halls.some(hall => hall.id !== entry.id && hall.sortOrder === entry.sortOrder)) {
          throw new Error('Выберите другой порядок сортировки в расширенных настройках.')
        }
        if (collection === 'kiosks') {
          entry.state = { status: 'offline', syncStatus: 'pending', ...object(prior?.state) }
          entry.power = { desiredPowerState: 'on', ...object(prior?.power) }
          if (prior) {
            entry.demoStatus = statusOf(prior)
            entry.demoIssue = prior.demoIssue
            entry.playbackState = prior.playbackState
            entry.diagnostics = prior.diagnostics
          }
          if (prior?.contentPackage !== entry.contentPackage) object(entry.state).syncStatus = 'pending'
        }
        if (collection === 'packages' && prior?.contentHash !== entry.contentHash) {
          for (const kiosk of current.kiosks.filter(item => item.contentPackage === entry.id)) {
            kiosk.state = { ...object(kiosk.state), syncStatus: 'pending' }
          }
        }
        previousFile = str(prior?.storageId)
        if (prior) current[collection] = current[collection].map(item => item.id === entry.id ? entry : item)
        else current[collection].push(entry)
        if (collection === 'museums' && !prior) current.selectedId = entry.id
        addActivity(current, collection, entry, collection === 'media' && file ? 'Загружен файл'
          : collection === 'packages' ? 'Пакет сохранён' : prior ? 'Настройки сохранены' : 'Добавлена запись')
      })
    } catch (error) {
      if (uploaded) await deleteBlob(uploaded).catch(() => {})
      throw error
    }
    if (uploaded && previousFile) void deleteBlob(previousFile).catch(() => {})
    setTarget(undefined)
    if (!id && collection === 'museums') navigate('dashboard')
    alert(collection === 'media' && file ? 'Файл загружен' : 'Изменения сохранены')
  }

  function selectMuseum(id: string) {
    try {
      changeStore(data => { data.spaces[account.id].selectedId = id })
    } catch (error) { alert(error instanceof Error ? error.message : 'Не удалось выбрать музей.', true) }
  }

  function runCommand() {
    if (!command) return
    try {
      const result = changeStore(data => applyCommand(data.spaces[account.id], command, account))
      alert(command.kioskId ? result.label : 'Команда выполнена · ' + countText(result.count, ['киоск', 'киоска', 'киосков']))
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Не удалось выполнить команду.', true)
    } finally { setCommand(undefined) }
  }

  const subject = command?.kioskId ? '«' + titleOf(byId(space, 'kiosks', command.kioskId)) + '»' : 'все киоски музея'
  const commandTitle = command?.command === 'sync' ? 'Обновить контент на ' + subject : (command ? commands[command.command].label + ' ' + subject : '')

  return <>
    {signedOut ? <Auth view={route} key={route} dark={dark} onTheme={switchTheme}
      onDemo={() => signIn('demo', 'dashboard')} onSubmit={authenticate} />
      : <Shell account={account} route={route} space={space} dark={dark} onTheme={switchTheme}
        onMuseum={selectMuseum} onLogout={() => signIn('demo', 'login')} onOpen={openEditor} onCommand={setCommand} />}
    {target && !signedOut && <Editor key={target.collection + '/' + (target.id || 'new') + '/' + (target.kioskId || '')}
      target={target} account={account} space={space} onClose={() => setTarget(undefined)}
      onSave={saveEditor} onCommand={setCommand} onOpen={openEditor} />}
    {command && <Dialog className="confirm" labelId="command-title" onClose={() => setCommand(undefined)}>
      <h2 id="command-title">{commandTitle}?</h2><p>Статус изменится на демонстрационном дашборде.</p>
      <div className="actions">
        <Button autoFocus onClick={() => setCommand(undefined)}>Отмена</Button>
        <Button variant="primary" glyph={commands[command.command].glyph} onClick={runCommand}>{commands[command.command].label}</Button>
      </div>
    </Dialog>}
    {toast && <div className={'toast' + (toast.error ? ' is-error' : '')} role={toast.error ? 'alert' : 'status'}>
      <Icon name={toast.error ? 'circle-alert' : 'circle-check'} /><span>{toast.message}</span>
    </div>}
  </>
}
