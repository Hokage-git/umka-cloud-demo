import { useId, useState, type ReactNode } from 'react'
import { array, at, dateText, id, move, object, plainText, safeHex, str, titleOf,
  type Account, type Collection, type Draft, type EditorKind, type Workspace,
} from '../domain/model'
import { fieldLabel, fieldPath, readOnlyField, withDefaults, type Branch, type Choice, type Field } from '../domain/schema'
import { hallParents, hallPath, orderedHalls, records } from '../domain/workspace'
import { Button, Disclosure, Icon, IconButton } from '../components/ui'

export interface FieldContext {
  kind: EditorKind
  draft: Draft
  space: Workspace
  account: Account
  update: (path: string, value: unknown) => void
}

const relations: Record<string, Collection> = {
  museums: 'museums', halls: 'halls', themes: 'themes', 'content-packages': 'packages',
  media: 'media', articles: 'articles', kiosks: 'kiosks',
}

function optionsFor(field: Field, path: string, context: FieldContext): Choice[] {
  if (field.options) return field.options.map(option => typeof option === 'string' ? { value: option, label: option } : option)
  if (field.relationTo === 'users') return [{ value: context.account.id, label: context.account.name }]
  const collection = relations[field.relationTo || '']
  if (!collection) return []
  const { space, draft, kind } = context
  const museumId = str(draft.museum) || space.selectedId
  let entries = collection === 'halls' ? orderedHalls(space, museumId) : records(space, collection, museumId)
  if (field.name === 'parentHall') {
    const level = Number(draft.level ?? 3)
    entries = entries.filter(entry => entry.id !== draft.id && Number(entry.level) === level - 1
      && !hallParents(space, entry).some(ancestor => ancestor.id === draft.id))
  }
  if (collection === 'media') {
    if (field.name === 'srtFile') entries = entries.filter(entry => entry.mimeType === 'application/x-subrip')
    if (field.name === 'file' && kind === 'themes') entries = entries.filter(entry => str(entry.mimeType).startsWith('font/'))
    if (/video/i.test(field.name || '')) entries = entries.filter(entry => str(entry.mimeType).startsWith('video/'))
    if (/(image|thumb|logo)/i.test(field.name || '')) entries = entries.filter(entry => str(entry.mimeType).startsWith('image/'))
    if (path === 'screensaver.media') entries = entries.filter(entry => /^(image|video)\//.test(str(entry.mimeType)))
  }
  return entries.map(entry => ({ value: entry.id, label: collection === 'halls' ? hallPath(space, entry) : titleOf(entry) }))
}

function readDisplay(field: Field, value: unknown, options: Choice[]): string {
  const label = (item: unknown) => options.find(option => option.value === String(item))?.label || String(item ?? '')
  if (field.type === 'date') return value ? dateText(value, true) : ''
  if (field.type === 'json') return value == null ? '' : JSON.stringify(value, null, 2)
  if (Array.isArray(value)) return value.map(label).join(', ')
  return label(value)
}

function JsonInput({ inputId, value, onChange, field }: {
  inputId: string; value: unknown; onChange: (value: unknown) => void; field: Field
}) {
  const [source, setSource] = useState(() => value == null ? '' : JSON.stringify(value, null, 2))
  return <textarea id={inputId} data-json spellCheck={false} value={source} placeholder={field.placeholder} required={field.required}
    onChange={event => {
      const input = event.currentTarget
      setSource(input.value)
      try {
        const parsed: unknown = input.value.trim() ? JSON.parse(input.value) : null
        input.setCustomValidity('')
        onChange(parsed)
      } catch {
        input.setCustomValidity('Исправьте синтаксис JSON.')
      }
    }} />
}

function MultiInput({ field, options, value, onChange, labelId }: {
  field: Field; options: Choice[]; value: unknown; onChange: (value: string[]) => void; labelId: string
}) {
  const selected = array<string>(value)
  if (!options.length) return <p className="field-help">
    {field.relationTo === 'media' ? 'Загрузите файлы в разделе «Медиафайлы», чтобы выбрать их здесь.' : 'Доступных значений пока нет.'}
  </p>
  const ranks = new Map(selected.map((key, index) => [key, index]))
  const ordered = options.slice().sort((a, b) => (ranks.get(a.value) ?? 999999) - (ranks.get(b.value) ?? 999999))
  return <div className="check-list" role="group" aria-labelledby={labelId}>
    {ordered.map(option => {
      const index = selected.indexOf(option.value)
      return <div className="inline spread choice-row" key={option.value}>
        <label className="check">
          <input type="checkbox" checked={index >= 0} onChange={event => onChange(event.currentTarget.checked
            ? [...selected, option.value] : selected.filter(value => value !== option.value))} />
          <span className="wrap">{option.label}</span>
        </label>
        {field.ordered && index >= 0 && <div className="inline">
          <IconButton glyph="arrow-up" label={'Поднять ' + option.label} variant="ghost compact"
            disabled={index === 0} onClick={() => onChange(move(selected, index, -1))} />
          <IconButton glyph="arrow-down" label={'Опустить ' + option.label} variant="ghost compact"
            disabled={index === selected.length - 1} onClick={() => onChange(move(selected, index, 1))} />
        </div>}
      </div>
    })}
  </div>
}

function FieldInput({ field, path, context }: { field: Field; path: string; context: FieldContext }) {
  const inputId = useId()
  const label = fieldLabel(field)
  const readOnly = readOnlyField(context.kind, field, path)
  const value = at(context.draft, path) ?? field.defaultValue
  const choice = field.type === 'select' || Boolean(field.relationTo)
  const options = choice ? optionsFor(field, path, context) : []
  const multiline = !field.singleLine && ['textarea', 'richText', 'json'].includes(field.type)
  const onChange = (value: unknown) => context.update(path, value)
  const help = field.help ? <p className="field-help" id={inputId + '-help'}>{field.help}</p> : null
  const wide = field.wide || field.hasMany || multiline
  const common = {
    id: inputId, required: field.required && !readOnly, readOnly, placeholder: field.placeholder,
    'aria-describedby': field.help ? inputId + '-help' : undefined,
  }

  if (field.type === 'checkbox') return <div className="field wide" data-field={path}>
    <label className="check"><input type="checkbox" disabled={readOnly} checked={Boolean(value)}
      aria-describedby={common['aria-describedby']} onChange={event => onChange(event.currentTarget.checked)} />{label}</label>
    {help}
  </div>

  if (choice && field.hasMany && !field.single && !readOnly) return <div className="field wide" data-field={path}>
    <span className="field-title" id={inputId}>{label}</span>{help}
    <MultiInput field={field} options={options} value={value} onChange={onChange} labelId={inputId} />
  </div>

  let control: ReactNode
  if (readOnly) {
    const shown = readDisplay(field, value, options)
    control = multiline
      ? <textarea {...common} value={shown} />
      : <input {...common} type="text" value={shown} placeholder="—" />
  } else if (choice) {
    const selected = field.single && Array.isArray(value) ? str(value[0]) : String(value ?? '')
    const known = options.some(option => option.value === selected)
    control = <select id={inputId} required={common.required} aria-describedby={common['aria-describedby']}
      value={selected} onChange={event => {
        const value = event.currentTarget.value
        onChange(field.single ? (value ? [value] : []) : value)
        if (context.kind === 'halls' && path === 'level') context.update('parentHall', '')
      }}>
      <option value="">{field.emptyLabel || (field.required ? 'Выберите значение' : 'Не выбрано')}</option>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      {selected && !known && <option value={selected}>{selected}</option>}
    </select>
  } else if (field.type === 'json') {
    control = <JsonInput inputId={inputId} value={value} field={field} onChange={onChange} />
  } else if (field.localized) {
    const localized = (locale: 'ru' | 'en', isPrimary: boolean) => {
      const contents = isPrimary ? plainText(value) : str(object(value).en)
      const setLocale = (text: string) => onChange({ ru: plainText(value), ...object(value), [locale]: text })
      const params = { ...common, id: isPrimary ? inputId : inputId + '-en', required: isPrimary && common.required,
        value: contents, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setLocale(event.currentTarget.value),
      }
      return multiline ? <textarea {...params} /> : <input {...params} />
    }
    control = <>{localized('ru', true)}<details>
      <summary className="text-link small">Версия на английском</summary>
      <label className="visually-hidden" htmlFor={inputId + '-en'}>{label} на английском</label>{localized('en', false)}
    </details></>
  } else if (multiline) {
    control = <textarea {...common} value={plainText(value)} maxLength={field.maxLength}
      onChange={event => onChange(event.currentTarget.value)} />
  } else {
    const type = field.type === 'color' ? 'color' : field.type === 'number' ? 'number'
      : field.type === 'date' ? 'datetime-local'
      : context.kind === 'museums' && /^closedSchedule\.(?:days\.\d+\.)?(open|close)$/.test(path) ? 'time' : 'text'
    const normalized = type === 'color' ? safeHex(value, '#296fe8')
      : field.type === 'richText' ? plainText(value) : String(value ?? '')
    control = <input {...common} type={type} value={normalized}
      min={field.min} max={field.max} minLength={field.minLength} maxLength={field.maxLength}
      step={type === 'number' ? 'any' : undefined}
      pattern={field.format === 'hex' ? '#[0-9a-fA-F]{6}' : field.name === 'slug' ? '[a-z0-9\\-]+' : undefined}
      onChange={event => {
        const value = event.currentTarget.value
        onChange(type === 'number' ? (value === '' ? null : Number(value)) : value)
      }} />
  }
  return <div className={'field' + (wide ? ' wide' : '')} data-field={path}>
    <label htmlFor={inputId}>{label}{common.required && <span className="required" aria-hidden="true"> *</span>}</label>
    {control}{help}
  </div>
}

function ContentLayout({ field, context }: { field: Field; context: FieldContext }) {
  const path = 'catalogLayout'
  const doc = object(context.draft.catalogLayout)
  const tabs = array(doc.tabs)
  const cards = array(context.draft.menuItems).map((item, index) => ({ value: str(item.itemId), label: plainText(item.title) || 'Карточка ' + (index + 1) }))
    .filter(item => item.value)
  const save = (tabs: Draft[]) => context.update(path, { ...doc, tabs })
  const changeTab = (index: number, value: Draft) => save(tabs.map((tab, at) => at === index ? value : tab))
  return <section className="repeater" data-field={path} aria-label={fieldLabel(field)}>
    <h3>{fieldLabel(field)}</h3>
    <p className="field-help">Разместите карточки по вкладкам и рядам. Без вкладок витрина покажет все карточки по порядку.</p>
    <div className="repeat-list">{tabs.map((tab, index) => {
      const rows = array(tab.rows)
      const changeRows = (rows: Draft[]) => changeTab(index, { ...tab, rows })
      return <Disclosure key={str(tab.id) || index} title={str(tab.title) || 'Новая вкладка'}>
        <div className="field-grid">
          <label className="field wide"><span className="field-title">Название вкладки</span>
            <input value={str(tab.title)} onChange={event => changeTab(index, { ...tab, title: event.currentTarget.value })} />
          </label>
          {rows.map((row, rowIndex) => <div className="field wide" key={str(row.id) || rowIndex}>
            <div className="inline spread"><b>Ряд {rowIndex + 1}</b>
              <IconButton glyph="trash" label={'Удалить ряд ' + (rowIndex + 1)}
                onClick={() => changeRows(rows.filter((_, current) => current !== rowIndex))} />
            </div>
            <MultiInput field={{ type: 'select', ordered: true }} options={cards} value={row.items}
              labelId="" onChange={items => changeRows(rows.map((other, current) => current === rowIndex ? { ...other, items } : other))} />
          </div>)}
          <div className="wide actions">
            <Button glyph="plus" variant="compact" onClick={() => changeRows([...rows, { id: id(), items: [] }])}>Добавить ряд</Button>
            <Button glyph="trash" variant="compact ghost danger" onClick={() => save(tabs.filter((_, current) => current !== index))}>Удалить вкладку</Button>
          </div>
        </div>
      </Disclosure>
    })}</div>
    <Button glyph="plus" variant="compact" onClick={() => save([...tabs, { id: id(), title: '', rows: [{ id: id(), items: [] }] }])}>Добавить вкладку</Button>
  </section>
}

function rowLabel(field: Field, row: Draft, block?: Branch): string {
  return plainText(row.title || row.name || row.correctWord || row.word)
    || (typeof block?.label === 'string' ? block.label : '')
    || ({ menuItems: 'Новая карточка', showcaseItems: 'Новый экспонат' } as Record<string, string>)[field.name || '']
    || field.singular || fieldLabel(field)
}

function menuRowFields(field: Field, fields: Field[]) {
  const paths = field.name === 'menuItems'
    ? ['title', 'contentType', 'thumbnail', 'video', 'article', 'showcaseItems', 'detailBlocks']
    : field.name === 'showcaseItems' ? ['title', 'description', 'image'] : []
  const main = fields.filter(item => paths.includes(item.name || '')).map(item => {
    if (item.name === 'title') return { ...item, help: '', wide: true, singleLine: true }
    if (item.name === 'contentType') return { ...item, help: '', defaultValue: 'showcase',
      options: [...(item.options || []), { label: 'Статья', value: 'article' }] }
    if (item.name === 'showcaseItems') return { ...item, label: 'Экспонаты в галерее', singular: 'экспонат' }
    return item
  })
  return { main, rest: fields.filter(item => !paths.includes(item.name || '')) }
}

function Repeater({ field, path, context }: { field: Field; path: string; context: FieldContext }) {
  const [blockType, setBlockType] = useState('')
  const [newRow, setNewRow] = useState('')
  const rows = array(at(context.draft, path))
  const label = fieldLabel(field)
  const block = field.blocks?.find(block => block.slug === blockType)
  const add = () => {
    const key = id()
    const type = block ? { blockType: block.slug, blockId: key.slice(0, 8) } : {}
    const values = field.name === 'menuItems' ? { itemId: key.slice(0, 8), contentType: 'showcase' } : {}
    const next = withDefaults(block?.fields || field.fields || [], { id: key, ...type, ...values })
    context.update(path, [...rows, next])
    setNewRow(key)
  }
  return <section className="repeater" aria-label={label} data-field={path}>
    <h3 className="field-title">{label}</h3>
    {field.help && <p className="field-help">{field.help}</p>}
    <div className="repeat-list">
      {rows.map((row, index) => {
        const rowPath = path + '.' + index
        const kind = field.blocks?.find(block => block.slug === row.blockType)
        const fields = kind?.fields || field.fields || []
        const { main, rest } = menuRowFields(field, fields)
        const visible = field.name === 'menuItems' ? main.filter(item => {
          const gates: Record<string, unknown> = { video: 'video', article: 'article', showcaseItems: 'showcase', detailBlocks: 'showcase' }
          return !Object.hasOwn(gates, item.name || '') || gates[item.name || ''] === (row.contentType || 'showcase')
        }) : main
        return <details key={str(row.id) || index} className="repeat-item" open={row.id === newRow || undefined}>
          <summary><span className="wrap">{rowLabel(field, row, kind)}</span><Icon name="chevron-down" className="chevron" /></summary>
          <div className="field-grid">
            <FieldTree fields={main.length ? visible : fields} prefix={rowPath} context={context} />
            {main.length > 0 && rest.length > 0 && <div className="field wide">
              <Disclosure title="Расширенные" variant="advanced" glyph="sliders">
                <div className="field-grid"><FieldTree fields={rest} prefix={rowPath} context={context} /></div>
              </Disclosure>
            </div>}
          </div>
          <div className="repeat-toolbar actions">
            <IconButton glyph="arrow-up" label="Переместить выше" variant="ghost compact" disabled={index === 0}
              onClick={() => context.update(path, move(rows, index, -1))} />
            <IconButton glyph="arrow-down" label="Переместить ниже" variant="ghost compact" disabled={index === rows.length - 1}
              onClick={() => context.update(path, move(rows, index, 1))} />
            <Button glyph="trash" variant="ghost danger compact" onClick={() => context.update(path, rows.filter((_, current) => current !== index))}>Убрать</Button>
          </div>
        </details>
      })}
    </div>
    {field.blocks ? <div className="inline">
      <label><span className="visually-hidden">Тип блока</span><select value={blockType} onChange={event => setBlockType(event.currentTarget.value)}>
        <option value="">Тип блока</option>{field.blocks.map(block => <option key={block.slug} value={block.slug}>{block.label || block.slug}</option>)}
      </select></label>
      <Button glyph="plus" variant="compact" disabled={!block} onClick={add}>Добавить блок</Button>
    </div> : <Button glyph="plus" variant="compact" disabled={field.maxRows != null && rows.length >= field.maxRows} onClick={add}>
      Добавить {(field.singular || ({ showcaseItems: 'экспонат', days: 'исключение', fonts: 'шрифт' } as Record<string, string>)[field.name || ''] || 'элемент').toLowerCase()}
    </Button>}
  </section>
}

export function FieldNode({ field, path, context }: { field: Field; path: string; context: FieldContext }) {
  if (field.tabs) return <>{field.tabs.map((tab, index) => <Disclosure key={tab.name || String(tab.label) + index} title={tab.label || 'Настройки'}>
    <div className="field-grid"><FieldTree fields={tab.fields} prefix={fieldPath(path, tab.name)} context={context} /></div>
  </Disclosure>)}</>
  if (field.type === 'row') return <FieldTree fields={field.fields || []} prefix={path} context={context} />
  if (field.type === 'group' || field.type === 'collapsible') return <Disclosure title={fieldLabel(field)}>
    <div className="field-grid"><FieldTree fields={field.fields || []} prefix={path} context={context} /></div>
  </Disclosure>
  if (field.type === 'array' || field.type === 'blocks') return <Repeater field={field} path={path} context={context} />
  if (context.kind === 'packages' && path === 'catalogLayout') return <ContentLayout field={field} context={context} />
  return <FieldInput field={field} path={path} context={context} />
}

export function FieldTree({ fields, context, prefix = '' }: { fields: Field[]; context: FieldContext; prefix?: string }) {
  return <>{fields.map((field, index) => <FieldNode key={field.name || String(field.label) + index} field={field}
    path={fieldPath(prefix, field.name)} context={context} />)}</>
}

export function themeSample(draft: Draft) {
  const dark = draft.appearance === 'dark'
  const colors = object(draft.colors)
  return {
    background: safeHex(colors.background, dark ? '#161f39' : '#edf3ff'),
    color: safeHex(colors.foreground, dark ? '#f4f6ff' : '#17233e'),
    primary: safeHex(colors.primary, '#296fe8'),
    onPrimary: safeHex(colors.primaryForeground, '#ffffff'),
    card: safeHex(colors.card, dark ? '#273356' : '#ffffff'),
    cardText: safeHex(colors.cardForeground, dark ? '#eef3ff' : '#152039'),
  }
}

export function validateControls(form: HTMLFormElement): boolean {
  for (const input of form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')) {
    if (!input.willValidate || input.closest('[hidden]')) continue
    if (input.required && !input.value.trim()) input.setCustomValidity('Заполните это поле.')
    if (input.checkValidity()) continue
    for (let parent = input.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true
    }
    input.reportValidity()
    input.focus()
    return false
  }
  return true
}

