import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader, Mic, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../store/useStore'
import { useSwipeBack } from '../hooks/useSwipeBack'
import { useVoice } from '../hooks/useVoice'
import { planningWeek, reviewWeek, weekStart } from '../lib/partner'
import { planWeek } from '../utils/api'
import { formatDate, uid } from '../utils/calculations'

const QUESTIONS = [
  { question: 'Was lief diese Woche gut?',        hint: 'Auch Kleines zählt' },
  { question: 'Was ist liegen geblieben?',        hint: 'Und was kam dazwischen?' },
  { question: 'Was steht in der neuen Woche an?', hint: 'Arbeit, Termine, freie Tage' },
]

/** Angefangene Antworten überleben ein versehentliches Schließen. */
const draft = { answers: ['', '', ''] }
const keepDraft = (answers: string[]) => { draft.answers = answers }

export default function WeekTalk({ onClose }: { onClose: () => void }) {
  const checks  = useStore((s) => s.dayChecks)
  const goals   = useStore((s) => s.goals)
  const perWeek = useStore((s) => s.trainingsPerWeek)
  const oldPlan = useStore((s) => s.weekPlan)
  const setPlan = useStore((s) => s.setWeekPlan)
  const apiKey  = useStore((s) => s.apiKeys.anthropic)
  const { listening, isSupported, startListening, stopListening } = useVoice()

  const [step, setStep]       = useState(0)
  const [answers, setAnswers] = useState(draft.answers)
  const [loading, setLoading] = useState(false)
  const [result, setResult]   = useState<{ reply: string; items: string[] } | null>(null)

  useEffect(() => keepDraft(answers), [answers])

  const swipeRef = useSwipeBack({
    onBack: step ? () => setStep(step - 1) : onClose,
    onClose, inner: step > 0, locked: loading || !!result,
  })

  const today  = formatDate()
  const target = planningWeek(today)
  const review = reviewWeek(checks, today)

  const setAnswer = (text: string) => setAnswers((a) => a.map((x, i) => (i === step ? text : x)))

  const speak = () => {
    if (listening) { stopListening(); return }
    startListening((t) => setAnswers((a) => a.map((x, i) => (i === step ? `${x} ${t}`.trim() : x))), (m) => toast.error(m))
  }

  const finish = async () => {
    if (!apiKey) { setResult({ reply: '', items: ['', '', ''] }); return }
    setLoading(true)
    const facts = [
      review.days ? `Letzte 7 Tage, davon ${review.days} erfasst: Proteinziel an ${review.counts.food} Tagen erreicht, Sport oder geplante Ruhe an ${review.counts.sport} Tagen` : 'Noch keine Tage erfasst',
      `Trainingsziel ${perWeek} Einheiten pro Woche`,
      goals.food.title  && `Ziel Ernährung: ${goals.food.title}${goals.food.due ? ` bis ${goals.food.due}` : ''}`,
      goals.sport.title && `Ziel Sport: ${goals.sport.title}${goals.sport.due ? ` bis ${goals.sport.due}` : ''}`,
      oldPlan?.items.length && `Letzter Wochenplan: ${oldPlan.items.map((i) => `${i.text} (${i.done ? 'geschafft' : 'offen'})`).join(', ')}`,
    ].filter(Boolean).join('. ')
    try {
      const r = await planWeek(facts, QUESTIONS.map((q, i) => ({ question: q.question, answer: answers[i].trim() })), apiKey)
      setResult({ reply: r.reply, items: [...r.items, '', ''].slice(0, 3) })
    } catch {
      toast.error('Kalo ist gerade nicht erreichbar. Trag deine drei Dinge selbst ein.')
      setResult({ reply: '', items: ['', '', ''] })
    }
    setLoading(false)
  }

  const next = () => {
    if (listening) stopListening()
    if (step < 2) setStep(step + 1)
    else void finish()
  }

  const save = () => {
    const items = result!.items.map((t) => t.trim()).filter(Boolean).map((text) => ({ id: uid(), text, done: false }))
    setPlan({ week: target, items })
    keepDraft(['', '', ''])
    toast.success('Deine Woche steht')
    onClose()
  }

  const q = QUESTIONS[step]
  const heading = { color: 'var(--text-1)', fontSize: 28, lineHeight: 1.2, letterSpacing: '-0.03em' } as const

  return createPortal(
    <div ref={swipeRef} className="fixed inset-0 overflow-y-auto overflow-x-hidden anim-fade" role="dialog" aria-label="Sonntagsgespräch" style={{ zIndex: 120, background: 'var(--bg)' }}>
      <div className="flex flex-col" style={{ maxWidth: 480, minHeight: '100%', margin: '0 auto', padding: '0 20px max(env(safe-area-inset-bottom), 24px)' }}>
        <header className="pt-safe flex items-center gap-3" style={{ paddingBottom: 28 }}>
          <span className="flex-1 flex gap-1.5" role="img" aria-label={result ? 'Fertig' : `Frage ${step + 1} von 3`}>
            {QUESTIONS.map((x, i) => (
              <span key={x.question} className="flex-1 block" style={{ height: 4, borderRadius: 2, background: result || i <= step ? 'var(--primary)' : '#d5dfd7', transition: 'background 0.2s ease' }} />
            ))}
          </span>
          <button onClick={onClose} aria-label="Schließen" className="glass-press flex items-center justify-center" style={{ width: 44, height: 44, marginRight: -10 }}>
            <X size={22} style={{ color: 'var(--text-2)' }} />
          </button>
        </header>

        {!result ? <>
          <h1 style={heading}>{q.question}</h1>
          <p style={{ color: 'var(--text-2)', fontSize: 16, marginTop: 8, lineHeight: 1.45 }}>
            {step === 0 && review.days >= 3 ? `Ernährung an ${review.counts.food} von ${review.days} Tagen, Sport an ${review.counts.sport} von ${review.days}.` : q.hint}
          </p>
          <textarea key={step} rows={5} value={answers[step]} onChange={(e) => setAnswer(e.target.value)} placeholder="Ein, zwei Sätze reichen" aria-label={q.question}
            style={{ marginTop: 20, padding: 18, borderRadius: 20, resize: 'none', background: '#fff', fontSize: 17, lineHeight: 1.45 }} />
          {isSupported && (
            <button onClick={speak} className="glass-press flex items-center gap-2" style={{ minHeight: 48, marginTop: 6, color: 'var(--primary)', fontSize: 15, fontWeight: 550 }}>
              <Mic size={18} /> {listening ? 'Ich höre zu, tippen zum Beenden' : 'Lieber sprechen'}
            </button>
          )}
          <div className="flex-1" style={{ minHeight: 24 }} />
          <button onClick={next} disabled={loading} className="btn-gold flex items-center justify-center gap-2" style={{ minHeight: 58, borderRadius: 20, fontSize: 17, fontWeight: 600 }}>
            {loading && <Loader size={18} className="animate-spin" />}
            {loading ? 'Kalo denkt nach' : step < 2 ? 'Weiter' : 'Woche planen'}
          </button>
          {step > 0 && !loading && (
            <button onClick={() => setStep(step - 1)} className="glass-press" style={{ minHeight: 48, color: 'var(--text-2)', fontSize: 15 }}>Zurück</button>
          )}
        </> : <>
          <h1 style={heading}>{target > weekStart(today) ? 'Deine nächste Woche' : 'Deine Woche'}</h1>
          {result.reply && <p style={{ color: 'var(--text-1)', fontSize: 16, marginTop: 10, lineHeight: 1.5 }}>{result.reply}</p>}
          <p style={{ color: 'var(--text-2)', fontSize: 15, marginTop: 14 }}>Diese drei Dinge zählen. Du kannst sie ändern.</p>
          <section className="glass" style={{ marginTop: 12, padding: '4px 20px' }}>
            {result.items.map((t, i) => (
              <textarea key={i} rows={2} value={t} aria-label={`Vorhaben ${i + 1}`} placeholder={['Zum Beispiel: Mittags vorkochen', 'Zum Beispiel: Dienstag und Freitag trainieren', 'Zum Beispiel: Vor 23 Uhr schlafen'][i]}
                onChange={(e) => setResult({ ...result, items: result.items.map((x, k) => (k === i ? e.target.value.replace(/\n/g, ' ') : x)) })}
                style={{ display: 'block', width: '100%', resize: 'none', border: 'none', borderRadius: 0, boxShadow: 'none', background: 'transparent', padding: '14px 0', fontSize: 17, lineHeight: 1.35, borderTop: i ? '1px solid var(--border)' : 'none' }} />
            ))}
          </section>
          <div className="flex-1" style={{ minHeight: 24 }} />
          <button onClick={save} disabled={!result.items.some((t) => t.trim())} className="btn-gold disabled:opacity-40" style={{ minHeight: 58, borderRadius: 20, fontSize: 17, fontWeight: 600 }}>Woche übernehmen</button>
        </>}
      </div>
    </div>,
    document.body,
  )
}
