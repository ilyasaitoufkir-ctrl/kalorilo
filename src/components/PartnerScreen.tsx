import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, Dumbbell, Loader, Minus, Plus, TrendingUp, Utensils, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../store/useStore'
import { AREAS, AREA_LABEL, doneCount, reviewWeek, shiftDate, yearInView } from '../lib/partner'
import { breakDownGoal } from '../utils/api'
import { formatDate, uid } from '../utils/calculations'
import type { Area } from '../types'

const ICON = { food: Utensils, sport: Dumbbell, money: TrendingUp }
const HINT: Record<Area, string> = {
  food:  'Zum Beispiel: Jeden Tag genug Protein',
  sport: 'Zum Beispiel: 4 Mal pro Woche trainieren',
  money: 'Zum Beispiel: 1.000 € im Monat nebenbei',
}
const DOT = ['#e3e9e3', '#c6dbcc', '#8fb89c', '#3d6b4f']

const plain = { border: 'none', background: 'transparent', padding: 0, boxShadow: 'none', borderRadius: 0, width: '100%' } as const
const title = { color: 'var(--text-1)', fontSize: 18, letterSpacing: '-0.02em' } as const

function Year({ year }: { year: number }) {
  const checks = useStore((s) => s.dayChecks)
  const today  = formatDate()
  const first  = `${year}-01-01`
  const count  = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
  const days   = Array.from({ length: count }, (_, i) => shiftDate(first, i))
  const good   = days.filter((d) => doneCount(checks[d]) >= 2).length
  return (
    <section className="glass" style={{ padding: 20 }}>
      <h2 style={title}>{good === 0 ? `Dein ${year} wartet` : `${good} ${good === 1 ? 'guter Tag' : 'gute Tage'}`}</h2>
      <p style={{ color: 'var(--text-2)', fontSize: 14, marginTop: 2 }}>Ab zwei von drei Haken zählt ein Tag.</p>
      <div role="img" aria-label={`${good} gute Tage in ${year}`} className="grid" style={{ gridTemplateColumns: 'repeat(23, 1fr)', gap: 4, marginTop: 16 }}>
        {days.map((d) => (
          <span key={d} style={{ aspectRatio: '1', borderRadius: '50%', background: DOT[doneCount(checks[d])], boxShadow: d === today ? '0 0 0 1.5px var(--primary)' : undefined }} />
        ))}
      </div>
    </section>
  )
}

function MoneySteps() {
  const steps    = useStore((s) => s.moneySteps)
  const setSteps = useStore((s) => s.setMoneySteps)
  const goal     = useStore((s) => s.goals.money)
  const apiKey   = useStore((s) => s.apiKeys.anthropic)
  const setDayCheck = useStore((s) => s.setDayCheck)
  const [text, setText]       = useState('')
  const [loading, setLoading] = useState(false)
  const today = formatDate()
  const open  = steps.filter((s) => !s.doneAt)

  const add = (texts: string[]) =>
    setSteps([...steps, ...texts.map((t) => ({ id: uid(), text: t, createdAt: today }))])

  const submit = () => { if (text.trim()) { add([text.trim()]); setText('') } }

  const split = async () => {
    setLoading(true)
    try {
      const found = await breakDownGoal(goal.title, goal.due, apiKey)
      if (found.length) add(found)
      else toast.error('Kalo hatte gerade keine Idee. Versuch es nochmal.')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Das hat nicht geklappt.') }
    setLoading(false)
  }

  return (
    <div style={{ marginTop: 14, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
      {open.map((s, i) => (
        <div key={s.id} className="flex items-center gap-2">
          <button onClick={() => { setSteps(steps.map((x) => (x.id === s.id ? { ...x, doneAt: today } : x))); setDayCheck(today, 'money', true) }}
            aria-label={`${s.text} erledigt`} className="glass-press flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 48, marginLeft: -10 }}>
            <span className="flex items-center justify-center" style={{ width: 24, height: 24, borderRadius: '50%', border: '1.8px solid #b9cabd' }}><Check size={13} color="#b9cabd" /></span>
          </button>
          <input value={s.text} aria-label={`Schritt ${i + 1}`} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)))}
            onBlur={(e) => { if (!e.target.value.trim()) setSteps(steps.filter((x) => x.id !== s.id)) }}
            style={{ ...plain, flex: 1, color: 'var(--text-1)', fontWeight: i === 0 ? 600 : 400 }} />
          <button onClick={() => setSteps(steps.filter((x) => x.id !== s.id))} aria-label={`${s.text} löschen`} className="glass-press flex items-center justify-center flex-shrink-0" style={{ width: 40, height: 44, marginRight: -10 }}>
            <X size={16} style={{ color: 'var(--text-3)' }} />
          </button>
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); submit() }} className="flex items-center gap-2" style={{ marginTop: 6 }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nächster kleiner Schritt" aria-label="Neuer Schritt"
          style={{ flex: 1, padding: '12px 14px', background: 'var(--bg)', border: 'none' }} />
        <button type="submit" disabled={!text.trim()} aria-label="Schritt hinzufügen" className="btn-gold flex items-center justify-center flex-shrink-0 disabled:opacity-40" style={{ width: 48, height: 48, padding: 0 }}>
          <Plus size={20} />
        </button>
      </form>
      {apiKey && goal.title.trim() && open.length < 3 && (
        <button onClick={split} disabled={loading} className="glass-press w-full flex items-center justify-center gap-2" style={{ minHeight: 46, marginTop: 6, color: 'var(--primary)', fontSize: 15, fontWeight: 550 }}>
          {loading && <Loader size={16} className="animate-spin" />}{loading ? 'Kalo überlegt' : 'Kalo schlägt Schritte vor'}
        </button>
      )}
    </div>
  )
}

export default function PartnerScreen({ onClose }: { onClose: () => void }) {
  const goals      = useStore((s) => s.goals)
  const setGoal    = useStore((s) => s.setGoal)
  const perWeek    = useStore((s) => s.trainingsPerWeek)
  const setPerWeek = useStore((s) => s.setTrainingsPerWeek)
  const checks     = useStore((s) => s.dayChecks)
  const today      = formatDate()
  const year       = yearInView(today)
  const week       = reviewWeek(checks, today)

  return createPortal(
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden anim-fade" style={{ zIndex: 110, background: 'var(--bg)' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '0 16px max(env(safe-area-inset-bottom), 32px)' }}>
        <header className="pt-safe flex items-center gap-2" style={{ paddingBottom: 16 }}>
          <button onClick={onClose} aria-label="Zurück" className="glass-press flex items-center justify-center" style={{ width: 44, height: 44, marginLeft: -10 }}>
            <ChevronLeft size={24} style={{ color: 'var(--primary)' }} />
          </button>
          <h1 style={{ color: 'var(--text-1)', fontSize: 26, letterSpacing: '-0.03em' }}>Mein {year}</h1>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
                {area === 'money' && <MoneySteps />}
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
