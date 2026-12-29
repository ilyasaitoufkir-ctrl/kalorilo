import { createPortal } from 'react-dom'
import { Check, ChevronLeft, Dumbbell, MessageCircle, Minus, Plus, Utensils } from 'lucide-react'
import { useStore } from '../store/useStore'
import { activePlan, AREAS, AREA_LABEL, doneCount, reviewWeek, shiftDate, weekStart, yearInView } from '../lib/partner'
import { useSwipeBack } from '../hooks/useSwipeBack'
import ReminderSwitch from './ReminderSwitch'
import { formatDate } from '../utils/calculations'
import type { Area } from '../types'

const ICON = { food: Utensils, sport: Dumbbell }
const HINT: Record<Area, string> = {
  food:  'Zum Beispiel: Jeden Tag genug Protein',
  sport: 'Zum Beispiel: 4 Mal pro Woche trainieren',
}
const DOT = ['#e3e9e3', '#b5d0bd', '#4f7f60']

const plain = { border: 'none', background: 'transparent', padding: 0, boxShadow: 'none', borderRadius: 0, width: '100%' } as const
const title = { color: 'var(--text-1)', fontSize: 18, letterSpacing: '-0.02em' } as const

function Year({ year }: { year: number }) {
  const checks = useStore((s) => s.dayChecks)
  const today  = formatDate()
  const first  = `${year}-01-01`
  const count  = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
  const days   = Array.from({ length: count }, (_, i) => shiftDate(first, i))
  const good   = days.filter((d) => doneCount(checks[d]) === AREAS.length).length
  return (
    <section className="glass" style={{ padding: 20 }}>
      <h2 style={title}>{good === 0 ? `Dein ${year} wartet` : `${good} ${good === 1 ? 'guter Tag' : 'gute Tage'}`}</h2>
      <p style={{ color: 'var(--text-2)', fontSize: 14, marginTop: 2 }}>Ein Tag zählt, wenn Ernährung und Sport abgehakt sind.</p>
      <div role="img" aria-label={`${good} gute Tage in ${year}`} className="grid" style={{ gridTemplateColumns: 'repeat(23, 1fr)', gap: 4, marginTop: 16 }}>
        {days.map((d) => (
          <span key={d} style={{ aspectRatio: '1', borderRadius: '50%', background: DOT[doneCount(checks[d])], boxShadow: d === today ? '0 0 0 1.5px var(--primary)' : undefined }} />
        ))}
      </div>
    </section>
  )
}

function WeekSection({ onTalk }: { onTalk: () => void }) {
  const today  = formatDate()
  const plan   = activePlan(useStore((s) => s.weekPlan), today)
  const toggle = useStore((s) => s.toggleWeekItem)
  return (
    <section className="glass" style={{ padding: '18px 20px 8px' }}>
      <h2 style={title}>{plan && plan.week > weekStart(today) ? 'Nächste Woche' : 'Diese Woche'}</h2>
      {plan ? plan.items.map((i) => (
        <button key={i.id} onClick={() => toggle(i.id)} role="checkbox" aria-checked={i.done} className="glass-press w-full flex items-center gap-3 text-left" style={{ minHeight: 48 }}>
          <span className="flex items-center justify-center flex-shrink-0" style={{ width: 24, height: 24, borderRadius: '50%', background: i.done ? 'var(--primary)' : 'transparent', border: `1.8px solid ${i.done ? 'var(--primary)' : '#b9cabd'}` }}>
            {i.done && <Check size={13} strokeWidth={2.8} color="#fff" />}
          </span>
          <span style={{ color: i.done ? 'var(--text-3)' : 'var(--text-1)', fontSize: 16, lineHeight: 1.3 }}>{i.text}</span>
        </button>
      )) : (
        <p style={{ color: 'var(--text-2)', fontSize: 15, marginTop: 6, lineHeight: 1.5 }}>Drei kurze Fragen, dann stehen deine drei wichtigsten Dinge.</p>
      )}
      <button onClick={onTalk} className="glass-press w-full flex items-center justify-center gap-2" style={{ minHeight: 48, color: 'var(--primary)', fontSize: 15, fontWeight: 550 }}>
        <MessageCircle size={17} /> {plan ? 'Neu planen' : 'Gespräch starten'}
      </button>
    </section>
  )
}

export default function PartnerScreen({ onClose, onTalk }: { onClose: () => void; onTalk: () => void }) {
  const swipeRef = useSwipeBack({ onBack: onClose })
  const goals      = useStore((s) => s.goals)
  const setGoal    = useStore((s) => s.setGoal)
  const perWeek    = useStore((s) => s.trainingsPerWeek)
  const setPerWeek = useStore((s) => s.setTrainingsPerWeek)
  const checks     = useStore((s) => s.dayChecks)
  const today      = formatDate()
  const year       = yearInView(today)
  const week       = reviewWeek(checks, today)

  return createPortal(
    <div ref={swipeRef} className="fixed inset-0 overflow-y-auto overflow-x-hidden anim-fade" style={{ zIndex: 110, background: 'var(--bg)' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '0 16px max(env(safe-area-inset-bottom), 32px)' }}>
        <header className="pt-safe flex items-center gap-2" style={{ paddingBottom: 16 }}>
          <button onClick={onClose} aria-label="Zurück" className="glass-press flex items-center justify-center" style={{ width: 44, height: 44, marginLeft: -10 }}>
            <ChevronLeft size={24} style={{ color: 'var(--primary)' }} />
          </button>
          <h1 style={{ color: 'var(--text-1)', fontSize: 26, letterSpacing: '-0.03em' }}>Mein {year}</h1>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <WeekSection onTalk={onTalk} />
          <ReminderSwitch />

          {AREAS.map((area) => {
            const Icon = ICON[area]
            const goal = goals[area]
            return (
              <section key={area} className="glass" style={{ padding: '10px 20px 18px' }}>
                <div className="flex items-center gap-2.5">
                  <Icon size={20} strokeWidth={1.6} style={{ color: 'var(--primary)' }} />
                  <h2 className="flex-1" style={title}>{AREA_LABEL[area]}</h2>
                  <label className="flex items-center" style={{ position: 'relative', minHeight: 44, color: goal.due ? 'var(--text-2)' : 'var(--primary)', fontSize: 15 }}>
                    {goal.due ? `bis ${new Date(goal.due).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Bis wann?'}
                    <input type="date" value={goal.due} min={today} aria-label={`${AREA_LABEL[area]}, bis wann`} onChange={(e) => setGoal(area, { ...goal, due: e.target.value })}
                      onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* iOS öffnet den Kalender selbst */ } }}
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, padding: 0 }} />
                  </label>
                </div>
                <textarea rows={2} value={goal.title} aria-label={`Ziel ${AREA_LABEL[area]}`} placeholder={HINT[area]} onChange={(e) => setGoal(area, { ...goal, title: e.target.value })}
                  style={{ ...plain, display: 'block', resize: 'none', marginTop: 2, lineHeight: 1.4, color: 'var(--text-1)' }} />
                {area === 'sport' && (
                  <div className="flex items-center" style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                    <span className="flex-1" style={{ color: 'var(--text-2)', fontSize: 15 }}>Einheiten pro Woche</span>
                    <button onClick={() => setPerWeek(Math.max(1, perWeek - 1))} aria-label="Eine Einheit weniger" className="glass-press flex items-center justify-center" style={{ width: 44, height: 44 }}><Minus size={18} style={{ color: 'var(--primary)' }} /></button>
                    <span style={{ width: 24, textAlign: 'center', fontSize: 18, fontWeight: 600 }}>{perWeek}</span>
                    <button onClick={() => setPerWeek(Math.min(7, perWeek + 1))} aria-label="Eine Einheit mehr" className="glass-press flex items-center justify-center" style={{ width: 44, height: 44, marginRight: -12 }}><Plus size={18} style={{ color: 'var(--primary)' }} /></button>
                  </div>
                )}
              </section>
            )
          })}

          <section className="glass" style={{ padding: 20 }}>
            <h2 style={title}>Deine letzten 7 Tage</h2>
            <p style={{ color: 'var(--text-2)', fontSize: 15, marginTop: 6, lineHeight: 1.5 }}>{week.text}</p>
            {week.days >= 3 && AREAS.map((a) => (
              <div key={a} className="flex items-center gap-3" style={{ marginTop: 12, fontSize: 14 }}>
                <span style={{ width: 76, color: 'var(--text-1)' }}>{AREA_LABEL[a]}</span>
                <span className="flex-1 block" style={{ height: 6, borderRadius: 3, background: 'var(--primary-light)', overflow: 'hidden' }}>
                  <span className="block" style={{ height: '100%', width: `${week.counts[a] / week.days * 100}%`, borderRadius: 3, background: 'var(--primary)' }} />
                </span>
                <span style={{ color: 'var(--text-2)' }}>{week.counts[a]} von {week.days}</span>
              </div>
            ))}
          </section>

          <Year year={year} />
        </div>
      </div>
    </div>,
    document.body,
  )
}
