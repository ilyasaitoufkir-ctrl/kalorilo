import { Check, ChevronRight, Dumbbell, Flag, MessageCircle, Utensils, type LucideIcon } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useToday } from '../hooks/useToday'
import { activePlan, talkDue, weekStart, yearInView } from '../lib/partner'
import type { Area } from '../types'

const AREA_ICON: Record<Area, LucideIcon> = { food: Utensils, sport: Dumbbell }

function TaskRow({ icon: Icon, text, detail, done, onOpen, onToggle }: {
  icon: LucideIcon; text: string; detail: string; done: boolean; onOpen: () => void; onToggle: () => void
}) {
  return (
    <div className="flex items-center" style={{ paddingRight: 8 }}>
      <button onClick={onOpen} className="flex-1 flex items-center gap-3 text-left" style={{ minWidth: 0, padding: '9px 0 9px 18px' }}>
        <Icon size={20} strokeWidth={1.6} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <span className="block flex-1" style={{ minWidth: 0 }}>
          <span className="block" style={{ color: done ? 'var(--text-3)' : 'var(--text-1)', fontSize: 16, fontWeight: 500, lineHeight: 1.3 }}>{text}</span>
          {!done && <span className="block truncate" style={{ color: 'var(--text-2)', fontSize: 13 }}>{detail}</span>}
        </span>
      </button>
      <button onClick={onToggle} role="checkbox" aria-checked={done} aria-label={text}
        className="glass-press flex items-center justify-center flex-shrink-0" style={{ width: 48, height: 48 }}>
        <span className="flex items-center justify-center" style={{
          width: 28, height: 28, borderRadius: '50%', transition: 'background 0.2s ease',
          background: done ? 'var(--primary)' : 'transparent', border: `1.8px solid ${done ? 'var(--primary)' : '#b9cabd'}`,
        }}>
          {done && <Check size={16} strokeWidth={2.6} color="#fff" />}
        </span>
      </button>
    </div>
  )
}

export default function TodayCard({ onOpen, onTalk }: { onOpen: () => void; onTalk: () => void }) {
  const { today, tasks, toggle } = useToday()
  const stored     = useStore((s) => s.weekPlan)
  const toggleItem = useStore((s) => s.toggleWeekItem)
  const plan       = activePlan(stored, today)
  const focus      = plan?.items.find((i) => !i.done)

  return (
    <section className="glass" style={{ overflow: 'hidden', paddingBottom: 6 }}>
      <button onClick={onOpen} className="glass-press w-full flex items-center justify-between" style={{ padding: '14px 18px 6px', minHeight: 44 }}>
        <span style={{ color: 'var(--text-1)', fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>
          {tasks.every((t) => t.done) ? 'Alles geschafft' : 'Heute zählt'}
        </span>
        <span className="flex items-center gap-1" style={{ color: 'var(--primary)', fontSize: 14, fontWeight: 550 }}>
          Mein {yearInView(today)} <ChevronRight size={16} />
        </span>
      </button>

      {tasks.map((t) => (
        <TaskRow key={t.area} icon={AREA_ICON[t.area]} text={t.text} detail={t.detail} done={t.done} onOpen={onOpen} onToggle={() => toggle(t.area)} />
      ))}

      {talkDue(stored, today) ? (
        <button onClick={onTalk} className="glass-press w-full flex items-center gap-3 text-left" style={{ padding: '9px 21px 9px 18px' }}>
          <MessageCircle size={20} strokeWidth={1.6} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span className="block flex-1">
            <span className="block" style={{ color: 'var(--text-1)', fontSize: 16, fontWeight: 500 }}>Sonntagsgespräch</span>
            <span className="block" style={{ color: 'var(--text-2)', fontSize: 13 }}>Drei Fragen, dann steht deine Woche</span>
          </span>
          <ChevronRight size={18} style={{ color: 'var(--text-3)' }} />
        </button>
      ) : focus && (
        <TaskRow key={focus.id} icon={Flag} text={focus.text} detail={plan!.week > weekStart(today) ? 'Wichtig ab Montag' : 'Wichtig diese Woche'} done={false} onOpen={onOpen} onToggle={() => toggleItem(focus.id)} />
      )}
    </section>
  )
}
