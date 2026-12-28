import {
  Activity, Apple, Armchair, Banana, Bike, Brain, Camera, ChartColumn, CircleCheck, CircleSlash, CircleX, CookingPot, Dumbbell,
  Flame, Footprints, Hand, HeartPulse, Lightbulb, Moon, MoonStar, PersonStanding, Ruler, Shirt, ShoppingCart, Sparkles,
  Sun, Sunrise, TrendingUp, TriangleAlert, Utensils, Watch, Waves, Zap, type LucideIcon,
} from 'lucide-react'

// Daten wie Sportarten und Mahlzeiten bringen Emojis mit, gezeigt wird das passende Lucide Icon
const ICONS: Record<string, LucideIcon> = {
  '🌅': Sunrise, '☀': Sun, '🌙': Moon, '🍎': Apple, '📊': ChartColumn, '⚡': Zap, '🔮': Sparkles, '💚': HeartPulse,
  '😴': MoonStar, '💤': MoonStar, '🔥': Flame, '👣': Footprints, '📈': TrendingUp, '⌚': Watch, '✅': CircleCheck,
  '❌': CircleX, '⚠': TriangleAlert, '🏃': Activity, '🚶': Footprints, '🏋': Dumbbell, '💪': Dumbbell, '🦵': Footprints,
  '🚴': Bike, '🏊': Waves, '🧘': PersonStanding, '🧍': PersonStanding, '🛋': Armchair, '📏': Ruler, '📸': Camera,
  '💡': Lightbulb, '👕': Shirt, '🍳': CookingPot, '🛒': ShoppingCart, '🖐': Hand, '🍴': Utensils, '🍽': Utensils,
  '🍌': Banana, '🧠': Brain, '🍱': Utensils, '🚫': CircleSlash,
}

export default function Glyph({ e, size = 18, color = 'var(--primary)' }: { e: string; size?: number; color?: string }) {
  const Icon = ICONS[e.replace(/\uFE0F/g, '')]
  return Icon ? <Icon size={size} strokeWidth={1.6} style={{ color, flexShrink: 0, display: 'inline-block' }} /> : <>{e}</>
}
