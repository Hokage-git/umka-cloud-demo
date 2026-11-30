import {
  ArrowDown, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, ChevronDown,
  ChevronRight, CircleAlert, CircleCheck, Clock, Download, ExternalLink, Eye, EyeOff, File,
  Film, Image, Landmark, LayoutGrid, LogIn, LogOut, MapPin, Menu, Monitor, Moon, Package,
  Palette, Play, Plus, Power, RotateCw, Search, Settings, SlidersHorizontal, Sun, Trash2,
  Upload, WifiOff, X, AudioLines,
} from 'lucide-react'
import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { type KioskStatus, type Route } from '../domain/model'
import { demoAsset, statusLabels } from '../domain/workspace'

const icons = {
  'arrow-down': ArrowDown, 'arrow-down-right': ArrowDownRight, 'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight, 'arrow-up': ArrowUp, 'book-open': BookOpen, check: Check,
  'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'circle-alert': CircleAlert,
  'circle-check': CircleCheck, clock: Clock, download: Download, 'external-link': ExternalLink,
  eye: Eye, 'eye-off': EyeOff, file: File, film: Film, image: Image, landmark: Landmark,
  'layout-grid': LayoutGrid, 'log-in': LogIn, 'log-out': LogOut, 'map-pin': MapPin, menu: Menu,
  monitor: Monitor, moon: Moon, package: Package, palette: Palette, play: Play, plus: Plus,
  power: Power, 'rotate-cw': RotateCw, search: Search, settings: Settings, sliders: SlidersHorizontal,
  sun: Sun, trash: Trash2, upload: Upload, 'wifi-off': WifiOff, x: X, 'audio-lines': AudioLines,
}
export type Glyph = keyof typeof icons

export function Icon({ name, className = '' }: { name: Glyph; className?: string }) {
  const Symbol = icons[name]
  return <Symbol className={'icon ' + className} aria-hidden="true" strokeWidth={1.75} />
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { glyph?: Glyph; variant?: string }
export function Button({ glyph, variant = '', className = '', type = 'button', children, ...props }: ButtonProps) {
  return <button type={type} className={'btn ' + variant + ' ' + className} {...props}>
    {glyph && <Icon name={glyph} />}{children}
  </button>
}

export function IconButton({ label, glyph, variant = 'ghost', ...props }: ButtonProps & { label: string; glyph: Glyph }) {
  return <Button variant={'icon-only ' + variant} aria-label={label} title={label} glyph={glyph} {...props} />
}

export function Brand() {
  return <span className="mark"><img src={demoAsset('logo.svg')} alt="" width="38" height="38" />
    <span><b>УМКА</b><small>Облако</small></span>
  </span>
}

export const href = (route: Route) => '#/' + route

export function RouteButton({ route, glyph, variant = '', children }: { route: Route; glyph?: Glyph; variant?: string; children: ReactNode }) {
  return <a className={'btn ' + variant} href={href(route)}>{glyph && <Icon name={glyph} />}{children}</a>
}

export function PageHead({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <header className="page-head">
    <div><h1>{title}</h1><p>{description}</p></div>
    {children && <div className="actions">{children}</div>}
  </header>
}

export function Empty({ title, hint, glyph, children }: { title: string; hint: string; glyph: Glyph; children?: ReactNode }) {
  return <section className="empty panel">
    <div className="empty-mark"><Icon name={glyph} className="lg" /></div>
    <h2>{title}</h2><p>{hint}</p>{children}
  </section>
}

export function SearchInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="search">
    <Icon name="search" /><span className="visually-hidden">{label}</span>
    <input type="search" placeholder={label} value={value} onChange={event => onChange(event.currentTarget.value)} />
  </label>
}

export function Status({ value }: { value: KioskStatus }) {
  return <span className={'flag ' + value}>{statusLabels[value]}</span>
}

export function Dialog({ children, className, labelId, onClose }: {
  children: ReactNode; className: string; labelId: string; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    node.showModal()
    return () => { if (node.open) node.close() }
  }, [])
  return <dialog ref={ref} className={className} aria-labelledby={labelId} onCancel={event => {
    event.preventDefault()
    onClose()
  }}>{children}</dialog>
}

export function Disclosure({ title, hint, variant = 'subgroup', glyph, children }: {
  title: string; hint?: string; variant?: string; glyph?: Glyph; children: ReactNode
}) {
  return <details className={variant}><summary>
    <span className="inline">{glyph && <Icon name={glyph} />}<span>{title}{hint && <small>{hint}</small>}</span></span>
    <Icon name="chevron-down" className="chevron" />
  </summary>{children}</details>
}
