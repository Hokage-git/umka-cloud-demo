import { useState, type FormEvent } from 'react'
import { demoAsset } from '../domain/workspace'
import { Brand, Button, Disclosure, href, IconButton } from '../components/ui'

export function ThemeButton({ dark, onClick }: { dark: boolean; onClick: () => void }) {
  return <IconButton label={dark ? 'Включить светлую тему' : 'Включить тёмную тему'} glyph={dark ? 'sun' : 'moon'} onClick={onClick} />
}

export function Auth({ view, dark, onTheme, onDemo, onSubmit }: {
  view: 'login' | 'register'; dark: boolean; onTheme: () => void; onDemo: () => void
  onSubmit: (params: { name: string; phone: string; email: string; password: string }, register: boolean) => Promise<void>
}) {
  const register = view === 'register'
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const data = new FormData(event.currentTarget)
    try {
      await onSubmit({
        name: String(data.get('name') || '').trim(), phone: String(data.get('phone') || '').trim(),
        email: String(data.get('email') || '').trim().toLowerCase(), password: String(data.get('password') || ''),
      }, register)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось войти.')
    } finally {
      setBusy(false)
    }
  }
  return <main className="auth">
    <section className="auth-side">
      <header className="auth-header"><Brand /><ThemeButton dark={dark} onClick={onTheme} /></header>
      <div className="auth-center"><div className="auth-content">
        <h1>{register ? 'Регистрация' : 'Вход в Облако'}</h1>
        <p className="auth-lead">{register ? 'Создайте аккаунт, чтобы настроить свой первый музей.' : 'Войдите в рабочее пространство музея.'}</p>
        <form className="auth-form" onSubmit={submit}>
          {register && <label className="field"><span className="field-title">Имя</span>
            <input name="name" autoComplete="name" placeholder="Анна Соколова" required maxLength={80} />
          </label>}
          <label className="field"><span className="field-title">Электронная почта</span>
            <input name="email" type="email" autoComplete="username" placeholder="name@museum.ru" required maxLength={120} />
          </label>
          <div className="field"><label htmlFor="password">Пароль</label><div className="password-field">
            <input id="password" name="password" type={show ? 'text' : 'password'} required
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 8 : undefined} maxLength={128} placeholder={register ? 'От 8 символов' : 'Ваш пароль'} />
            <IconButton label={show ? 'Скрыть пароль' : 'Показать пароль'} glyph={show ? 'eye-off' : 'eye'} onClick={() => setShow(!show)} />
          </div></div>
          {register && <Disclosure title="Расширенные" variant="advanced auth-advanced">
            <div className="field-grid">
              <label className="field"><span className="field-title">Телефон</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
              <label className="field"><span className="field-title">Роль</span><input value="Администратор" readOnly /></label>
              <label className="field"><span className="field-title">Доступ к объектам</span><input value="Все музеи аккаунта" readOnly /></label>
              <label className="check"><input type="checkbox" disabled />Требуется смена пароля</label>
            </div>
          </Disclosure>}
          {!!error && <p className="form-error" role="alert">{error}</p>}
          <Button glyph={register ? 'arrow-right' : 'log-in'} variant="primary" type="submit" disabled={busy}>
            {busy ? 'Подождите…' : register ? 'Создать аккаунт' : 'Войти'}
          </Button>
        </form>
        <p className="auth-switch">{register
          ? <>Уже есть аккаунт? <a className="text-link" href={href('login')}>Войти</a></>
          : <>Нет аккаунта? <a className="text-link" href={href('register')}>Зарегистрироваться</a></>}
        </p>
        <div className="auth-demo"><Button glyph="external-link" onClick={onDemo}>Открыть пример музея</Button></div>
      </div></div>
      <p className="auth-foot">Данные демонстрации сохраняются в этом браузере.</p>
    </section>
    <aside className="auth-visual">
      <img src={demoAsset('hall')} alt="Интерактивный киоск УМКИ в музее" />
      <h2>Музей<br />в облаке</h2>
      <p>Рабочее пространство для музейного контента и киосков.</p>
    </aside>
  </main>
}
