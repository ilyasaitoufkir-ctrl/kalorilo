import { Check, ChevronRight, Dumbbell, TrendingUp, Utensils, type LucideIcon } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useToday } from '../hooks/useToday'
import { yearInView } from '../lib/partner'
import type { Area } from '../types'

const AREA_ICON: Record<Area, LucideIcon> = { food: Utensils, sport: Dumbbell, money: TrendingUp }

export default function TodayCard({ onOpen }: { onOpen: () => void }) {
  const { today, tasks, toggle } = useToday()
  const hasStep = useStore((s) => s.moneySteps.some((m) => !m.doneAt || m.doneAt === today))
  const done    = tasks.filter((t) => t.done).length

  return (
    <section className="glass" style={{ overflow: 'hidden', paddingBottom: 6 }}>
      <button onClick={onOpen} className="glass-press w-full flex items-center justify-between" style={{ padding: '14px 18px 6px', minHeight: 44 }}>
        <span style={{ color: 'var(--text-1)', fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>
          {done === 3 ? 'Alles geschafft' : 'Heute zählt'}
        </span>
        <span className="flex items-center gap-1" style={{ color: 'var(--primary)', fontSize: 14, fontWeight: 550 }}>
          Mein {yearInView(today)} <ChevronRight size={16} />
        </span>
      </button>

      {tasks.map((t) => {
        const Icon   = AREA_ICON[t.area]
        const needed = t.area === 'money' && !hasStep
        return (
          <div key={t.area} className="flex items-center" style={{ paddingRight: 8 }}>
            <button onClick={onOpen} className="flex-1 flex items-center gap-3 text-left" style={{ minWidth: 0, padding: '9px 0 9px 18px' }}>
              <Icon size={20} strokeWidth={1.6} style={{ color: 'var(--primary)', flexShrink: 0 }} />
              <span className="block flex-1" style={{ minWidth: 0 }}>
                <span className="block truncate" style={{ color: t.done ? 'var(--text-3)' : 'var(--text-1)', fontSize: 16, fontWeight: 500 }}>{t.text}</span>
                {!t.done && <span className="block truncate" style={{ color: 'var(--text-2)', fontSize: 13 }}>{t.detail}</span>}
              </span>
            </button>
            {needed ? (
              <ChevronRight size={18} style={{ color: 'var(--text-3)', margin: '0 13px' }} />
            ) : (
              <button onClick={() => toggle(t.area)} role="checkbox" aria-checked={t.done} aria-label={t.text}
                className="glass-press flex items-center justify-center flex-shrink-0" style={{ width: 48, height: 48 }}>
                <span className="flex items-center justify-center" style={{
                  width: 28, height: 28, borderRadius: '50%', transition: 'background 0.2s ease',
                  background: t.done ? 'var(--primary)' : 'transparent', border: `1.8px solid ${t.done ? 'var(--primary)' : '#b9cabd'}`,
                }}>
                  {t.done && <Check size={16} strokeWidth={2.6} color="#fff" />}
                </span>
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}
