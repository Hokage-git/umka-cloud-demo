import type { WorkspaceRoute } from '../domain/model'
import type { Glyph } from '../components/ui'

export const sections: Record<WorkspaceRoute, { title: string; description: string; icon: Glyph; add: string }> = {
  dashboard: { title: 'Дашборд киосков', description: 'Состояние и управление киосками по залам музея.', icon: 'layout-grid', add: 'Добавить экспонат' },
  museums: { title: 'Музеи', description: 'Музеи в вашем рабочем пространстве.', icon: 'landmark', add: 'Добавить музей' },
  halls: { title: 'Локации', description: 'Здания, этажи и залы, в которых размещены киоски.', icon: 'map-pin', add: 'Добавить локацию' },
  kiosks: { title: 'Экспонаты', description: 'Настройте киоски, выберите контент-пакет и тему оформления.', icon: 'monitor', add: 'Добавить экспонат' },
  packages: { title: 'Контент-пакеты', description: 'Соберите заставку, сенсорную витрину и плейлист для киоска.', icon: 'package', add: 'Создать контент-пакет' },
  media: { title: 'Медиафайлы', description: 'Изображения, видео, аудио и файлы для оформления экспозиций.', icon: 'image', add: 'Загрузить файл' },
  themes: { title: 'Темы оформления', description: 'Цвета, фон и шрифты экранов киосков.', icon: 'palette', add: 'Добавить тему' },
  articles: { title: 'Статьи', description: 'Тексты и встроенные медиа для карточек витрины.', icon: 'book-open', add: 'Добавить статью' },
}

export const navigation: { title: string; routes: WorkspaceRoute[] }[] = [
  { title: 'Управление', routes: ['dashboard', 'kiosks'] },
  { title: 'Структура', routes: ['museums', 'halls'] },
  { title: 'Контент', routes: ['packages', 'media', 'themes', 'articles'] },
]
