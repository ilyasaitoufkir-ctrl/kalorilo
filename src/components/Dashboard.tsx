import { useMemo, useState, useRef, useCallback, lazy, Suspense } from 'react'
import { ChevronDown, ChevronRight, Droplets, Flame, Footprints, Loader, Minus, Pizza, Plus, RefreshCw, ScanLine, Target, User, Users, Utensils, Watch, Zap } from 'lucide-react'
import { useStore } from '../store/useStore'
import Glyph from './Glyph'
import DayBalance from './DayBalance'
import CalorieGoalSettings from './CalorieGoalSettings'
import { formatDate, getMacroTargets, waterGoal, getBMI } from '../utils/calculations'
import { generateEnergyPlan, getMuscleRecovery } from '../utils/insights'
import { getProteinHelp } from '../utils/api'
import { syncWhoop } from '../lib/whoopSync'
import type { WhoopData, WhoopDayHistory, ActivityLog } from '../types'

const BodyScanScreen = lazy(() => import('./BodyScanScreen'))
const WhoopScreen    = lazy(() => import('./WhoopScreen'))

const today = formatDate()

const C = {
  primary:   '#5a8a6a',
  accent:    '#7ab08a',
  light:     '#e8f2ec',
  warm:      '#8b7cb0',
  warmLight: '#eeebf5',
  text:      '#1a2e1f',
  secondary: '#566d5c',
  tertiary:  '#788d7f',
  border:    '#e6ece6',
  bg:        '#f5f7f4',
} as const

const de = (n: number, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Guten Morgen'
  if (h < 18) return 'Guten Tag'
  return 'Guten Abend'
}

function recoveryColor(r: number) {
  if (r >= 67) return C.primary
  if (r >= 34) return '#b08a4a'
  return '#b5655a'
}

function recoveryLabel(r: number) {
  if (r >= 67) return 'Hohe Recovery'
  if (r >= 34) return 'Moderate Recovery'
  return 'Niedrige Recovery'
}
function recoveryAdvice(d: WhoopData): string {
  const r = d.recovery
  if (r >= 67) return 'Guter Tag für intensives Training'
  if (r >= 34) return 'Leichtes Training oder Spaziergang empfohlen'
  return 'Ruhetag empfohlen – viel Protein und Schlaf'
}

// ── Aufklappbare Zeile, hält Seltenes griffbereit ohne Platz zu nehmen ─────
function Row({ icon, title, detail, children }: { icon: React.ReactNode; title: string; detail: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="glass-press w-full flex items-center gap-3 text-left" style={{ padding: '14px 18px', minHeight: 60 }}>
        {icon}
        <span className="flex-1 block" style={{ minWidth: 0 }}>
          <span className="block" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>{title}</span>
          <span className="block truncate" style={{ color: C.secondary, fontSize: 13 }}>{detail}</span>
        </span>
        <ChevronDown size={17} style={{ color: C.tertiary, flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
      </button>
      {open && <div style={{ padding: '2px 18px 18px' }}>{children}</div>}
    </div>
  )
}

const rowIcon = { color: C.primary, flexShrink: 0 } as const

// ── Whoop ──────────────────────────────────────────────────────────────────
function WhoopCard({ data, history, lastSyncAt, syncError, onConnect, onDetails }: {
  data: WhoopData | null
  history: WhoopDayHistory[]
  lastSyncAt: number
  syncError: string
  onConnect: () => void
  onDetails: () => void
}) {
  if (!data) {
    return (
      <button onClick={onConnect} className="glass glass-press w-full flex items-center gap-3 text-left" style={{ padding: '16px 18px' }}>
        <Watch size={20} strokeWidth={1.6} style={rowIcon} />
        <span className="flex-1 block" style={{ minWidth: 0 }}>
          <span className="block" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>Whoop verbinden</span>
          <span className="block" style={{ color: syncError ? C.warm : C.secondary, fontSize: 13 }}>{syncError || 'Verbrauch, Schritte und Belastung live'}</span>
        </span>
        <ChevronRight size={17} style={{ color: C.tertiary, flexShrink: 0 }} />
      </button>
    )
  }

  const minAgo = lastSyncAt > 0 ? Math.round((Date.now() - lastSyncAt) / 60000) : null
  const rc     = recoveryColor(data.recovery)
  const size = 76, stroke = 6, r = (size - stroke) / 2, circ = 2 * Math.PI * r
  const metrics = [
    { label: 'Verbrauch', value: data.dailyBurn ? de(data.dailyBurn) : '–', unit: 'kcal' },
    { label: 'Schritte',  value: data.steps != null ? de(data.steps) : '–', unit: '' },
    { label: 'Belastung', value: data.strain > 0 ? de(data.strain, 1) : '–', unit: 'von 21' },
    { label: 'Schlaf',    value: data.sleepDuration ? de(data.sleepDuration, 1) : '–', unit: 'h' },
  ]

  return (
    <div className="glass" style={{ padding: 18 }}>
      {syncError && (
        <button onClick={onConnect} className="w-full text-left" style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 12, background: C.warmLight, color: '#6b5c92', fontSize: 13, fontWeight: 500 }}>
          {syncError}
        </button>
      )}

      <button onClick={onDetails} className="glass-press w-full text-left block">
        <span className="flex items-center gap-4">
          <span className="block" style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
            <svg width={size} height={size} aria-hidden="true">
              <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={C.light} strokeWidth={stroke} />
              <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={rc} strokeWidth={stroke}
                strokeDasharray={`${circ * Math.min(1, data.recovery / 100)} ${circ}`} strokeLinecap="round"
                transform={`rotate(-90 ${size/2} ${size/2})`} />
            </svg>
            <span className="flex items-center justify-center" style={{ position: 'absolute', inset: 0, color: C.text, fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em' }}>
              {data.recovery}<span style={{ fontSize: 12, fontWeight: 500 }}>%</span>
            </span>
          </span>
          <span className="flex-1 block" style={{ minWidth: 0 }}>
            <span className="block" style={{ color: C.text, fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>{recoveryLabel(data.recovery)}</span>
            <span className="block" style={{ color: C.secondary, fontSize: 13, marginTop: 2 }}>{recoveryAdvice(data)}</span>
            {minAgo !== null && (
              <span className="flex items-center gap-1" style={{ color: C.tertiary, fontSize: 12, marginTop: 4 }}>
                <RefreshCw size={11} /> Whoop, {minAgo < 1 ? 'gerade aktualisiert' : minAgo < 60 ? `vor ${minAgo} Min.` : `vor ${Math.round(minAgo / 60)} Std.`}
              </span>
            )}
          </span>
          <ChevronRight size={17} style={{ color: C.tertiary, flexShrink: 0 }} />
        </span>

        <span className="grid" style={{ gridTemplateColumns: 'repeat(4, auto)', justifyContent: 'space-between', gap: 8, marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
          {metrics.map((m) => (
            <span key={m.label} className="block">
              <span className="block" style={{ color: C.secondary, fontSize: 12 }}>{m.label}</span>
              <span className="block" style={{ color: C.text, fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                {m.value}{m.unit && <span style={{ color: C.tertiary, fontSize: 11, fontWeight: 400, letterSpacing: 0 }}> {m.unit}</span>}
              </span>
            </span>
          ))}
        </span>

        {history.length > 1 && (
          <>
          <span className="block" style={{ color: C.secondary, fontSize: 12, marginTop: 16 }}>Recovery der letzten Tage</span>
          <span className="flex items-end" style={{ gap: 5, height: 34, marginTop: 6 }} aria-hidden="true">
            {history.slice(-7).map((d) => (
              <span key={d.date} className="flex-1 block" style={{ height: `${Math.max(12, d.recovery)}%`, borderRadius: 4, background: recoveryColor(d.recovery), opacity: d.date === data.date ? 1 : 0.35 }} />
            ))}
          </span>
          </>
        )}
      </button>
    </div>
  )
}

// ── Was soll ich jetzt essen? ──────────────────────────────────────────────
function ProteinHelpButton({ protein, goal }: { protein: number; goal: number }) {
  const profile     = useStore((s) => s.profile)
  const apiKeys     = useStore((s) => s.apiKeys)
  const personality = useStore((s) => s.userPersonality)
  const apiKey      = apiKeys.anthropic || apiKeys.openai
  const [text, setText]       = useState('')
  const [loading, setLoading] = useState(false)

  if (!apiKey || protein >= goal) return null

  const ask = async () => {
    setLoading(true)
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    try { setText(await getProteinHelp(protein, goal, time, profile?.name?.split(' ')[0] ?? 'Du', personality.favoriteFoods, apiKey)) }
    catch (e) { setText(e instanceof Error ? e.message : 'Gerade keine Empfehlung möglich.') }
    setLoading(false)
  }

  return (
    <div style={{ borderTop: `1px solid ${C.border}`, padding: '14px 18px' }}>
      <button onClick={ask} disabled={loading} className="glass-press flex items-center gap-2" style={{ color: C.primary, fontSize: 14, fontWeight: 550, minHeight: 32 }}>
        {loading ? <Loader size={16} className="animate-spin" /> : <Utensils size={16} strokeWidth={1.75} />}
        {loading ? 'Kalo überlegt' : `Noch ${goal - protein} g Protein: Was soll ich essen?`}
      </button>
      {text && <p style={{ color: C.text, fontSize: 14, lineHeight: 1.55, marginTop: 8, whiteSpace: 'pre-wrap' }}>{text}</p>}
    </div>
  )
}

function EnergyPlan({ whoopData }: { whoopData: WhoopData | null }) {
  const plan = useMemo(() => generateEnergyPlan(whoopData), [whoopData])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {plan.map((block) => {
            const now = new Date()
            const [startH] = block.time.split('–').map(Number)
            const isCurrent = now.getHours() >= startH && now.getHours() < startH + 2
            return (
              <div key={block.time} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10,
                padding: '10px 12px', borderRadius: 12,
                background: isCurrent ? C.light : C.bg,
                border: `1px solid ${isCurrent ? C.primary + '33' : C.border}`,
              }}>
                <Glyph e={block.icon} size={17} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex items-center gap-2">
                    <span style={{ fontSize: 11, color: C.primary, fontWeight: 500 }}>{block.time}</span>
                    {isCurrent && <span style={{ fontSize: 11, color: C.primary, fontWeight: 600, background: C.light, padding: '1px 6px', borderRadius: 6 }}>Jetzt</span>}
                  </div>
                  <p style={{ fontSize: 13, color: isCurrent ? C.text : C.secondary, marginTop: 1 }}>{block.label}</p>
                  {block.tip && <p style={{ fontSize: 11, color: C.tertiary, marginTop: 1 }}>{block.tip}</p>}
                </div>
              </div>
            )
          })}
    </div>
  )
}

function MuscleRow({ activityLogs }: { activityLogs: ActivityLog[] }) {
  const muscles  = useMemo(() => getMuscleRecovery(activityLogs), [activityLogs])
  if (muscles.length === 0) return null
  const ready    = muscles.filter((m) => m.ready)
  const notReady = muscles.filter((m) => !m.ready)
  return (
    <Row icon={<Glyph e="💪" size={20} />} title="Muskelregeneration" detail={notReady.length ? `${notReady.map((m) => m.name).join(', ')} noch in Erholung` : 'Alles bereit'}>
      {notReady.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 10 }}>
          {notReady.map((m) => (
            <div key={m.name}>
              <div className="flex items-center justify-between" style={{ marginBottom: 4 }}>
                <span style={{ fontSize: 13, color: C.secondary }}>{m.name}</span>
                <span style={{ fontSize: 12, fontWeight: 500, color: m.pctRecovered >= 75 ? C.accent : C.secondary }}>
                  {m.pctRecovered}%
                </span>
              </div>
              <div style={{ height: 4, background: C.light, borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${m.pctRecovered}%`, background: m.pctRecovered >= 75 ? C.accent : C.border, borderRadius: 2, transition: 'width 0.7s ease' }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {ready.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {ready.map((m) => (
            <span key={m.name} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 8, background: C.light, color: C.primary, border: `1px solid ${C.border}` }}>
              {m.name}
            </span>
          ))}
        </div>
      )}
    </Row>
  )
}


// ── Startseite ─────────────────────────────────────────────────────────────
export default function Dashboard() {
  const profile        = useStore((s) => s.profile)
  const foodLogs       = useStore((s) => s.foodLogs)
  const activityLogs   = useStore((s) => s.activityLogs)
  const waterLogs      = useStore((s) => s.waterLogs)
  const whoopData      = useStore((s) => s.whoopData)
  const whoopHistory   = useStore((s) => s.whoopHistory)
  const whoopLastSync  = useStore((s) => s.whoopLastSyncAt)
  const whoopSyncError = useStore((s) => s.whoopSyncError)
  const cheatDays      = useStore((s) => s.cheatDays)
  const stepsToday     = useStore((s) => s.stepsToday)
  const setStepsToday  = useStore((s) => s.setStepsToday)
  const addWater       = useStore((s) => s.addWater)
  const addCheatDay    = useStore((s) => s.addCheatDay)
  const removeCheatDay = useStore((s) => s.removeCheatDay)
  const setActiveTab   = useStore((s) => s.setActiveTab)

  const [showBodyScan, setShowBodyScan] = useState(false)
  const [showWhoopScreen, setShowWhoopScreen] = useState(false)
  const [pullY, setPullY]        = useState(0)
  const [refreshing, setRefresh] = useState(false)
  const scrollRef  = useRef<HTMLDivElement>(null)
  const touchY0    = useRef(0)

  const onTouchStart = useCallback((e: React.TouchEvent) => { touchY0.current = e.touches[0].clientY }, [])
  const onTouchMove  = useCallback((e: React.TouchEvent) => {
    if (scrollRef.current && scrollRef.current.scrollTop > 0) return
    const dy = e.touches[0].clientY - touchY0.current
    if (dy > 0) setPullY(Math.min(48, dy * 0.4))
  }, [])
  const onTouchEnd = useCallback(() => {
    if (pullY > 38) { setRefresh(true); syncWhoop({ force: true }).finally(() => { setRefresh(false); setPullY(0) }) }
    else setPullY(0)
  }, [pullY])

  // Whoop zählt Schritte selbst, von Hand eintragen geht nur ohne Whoop Daten
  const whoopToday = whoopData?.date === today ? whoopData : null
  const whoopSteps = whoopToday?.steps ?? null

  const todayFoods = useMemo(() => foodLogs.filter((l) => l.date === today), [foodLogs])
  const todayActs  = useMemo(() => activityLogs.filter((l) => l.date === today), [activityLogs])
  const water      = useMemo(() => waterLogs.find((w) => w.date === today)?.amount ?? 0, [waterLogs])
  const eaten      = useMemo(() => todayFoods.reduce((s, f) => ({
    calories: s.calories + (f.macros?.calories ?? 0),
    protein:  s.protein  + (f.macros?.protein  ?? 0),
    carbs:    s.carbs    + (f.macros?.carbs    ?? 0),
    fat:      s.fat      + (f.macros?.fat      ?? 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 }), [todayFoods])
  const burned     = useMemo(() => todayActs.reduce((s, a) => s + a.caloriesBurned, 0) + (whoopSteps === null ? Math.round(stepsToday * 0.04) : 0), [todayActs, stepsToday, whoopSteps])

  // Basiert das Ziel auf Whoop, steckt Training schon drin und zählt nicht extra
  const adjustedTarget = useStore((s) => s.getDailyCalorieTarget())
  const whoopBased     = useStore((s) => s.getWhoopBaseBurn() !== null)
  const proteinGoal    = useStore((s) => s.getProteinTarget())
  const macros         = useMemo(() => getMacroTargets(adjustedTarget, proteinGoal), [adjustedTarget, proteinGoal])
  const budget         = adjustedTarget + (whoopBased ? 0 : burned)

  const streak = useMemo(() => {
    let count = 0
    const d = new Date()
    for (let i = 0; i < 365; i++) {
      const ds = d.toISOString().split('T')[0]
      const c  = foodLogs.filter((l) => l.date===ds).reduce((s,f)=>s+(f.macros?.calories??0),0)
      const b  = activityLogs.filter((l) => l.date===ds).reduce((s,a)=>s+a.caloriesBurned,0)
      if (c>0 && Math.abs((whoopBased ? c : c-b)-adjustedTarget)<=200) count++
      else if (i>0) break
      d.setDate(d.getDate()-1)
    }
    return count
  }, [foodLogs, activityLogs, adjustedTarget, whoopBased])

  const isCheatDay = cheatDays.some((c) => c.date === today)
  const bmi        = profile ? getBMI(Number(profile.weight)||0, Number(profile.height)||1) : null
  const dateStr    = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
  const energy     = whoopData?.recovery ?? 50
  const goalText   = profile?.goal === 'lose' ? 'Abnehmen' : profile?.goal === 'gain' ? 'Zunehmen' : 'Gewicht halten'

  return (
    <div ref={scrollRef} className="pb-nav overflow-y-auto overflow-x-hidden h-dvh anim-fade"
      style={{ background: C.bg }}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>

      {(pullY > 6 || refreshing) && (
        <div className="ptr" style={{ height: pullY || 36 }}>
          <span style={{ color: C.tertiary }}>{refreshing ? 'Aktualisiert…' : 'Loslassen'}</span>
        </div>
      )}

      <header className="pt-safe px-5 flex items-end justify-between" style={{ paddingBottom: 16 }}>
        <div>
          <p style={{ color: C.secondary, fontSize: 13 }}>{dateStr}</p>
          <h1 style={{ color: C.text, fontSize: 25, letterSpacing: '-0.025em' }}>
            {greeting()}{profile?.name ? `, ${profile.name.split(' ')[0]}` : ''}
          </h1>
        </div>
        <button onClick={() => setActiveTab('profile')} aria-label="Profil öffnen" className="glass-press flex items-center justify-center flex-shrink-0"
          style={{ width: 44, height: 44, borderRadius: '50%', background: '#fff', border: `1px solid ${C.border}` }}>
          <User size={19} style={{ color: C.primary }} strokeWidth={1.6} />
        </button>
      </header>

      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        <DayBalance logs={todayFoods} budget={budget} burned={whoopToday?.dailyBurn ?? 0} eaten={eaten} macros={macros} onAdd={() => setActiveTab('food')} />

        <WhoopCard data={whoopData} history={whoopHistory} lastSyncAt={whoopLastSync} syncError={whoopSyncError}
          onConnect={() => setActiveTab('profile')} onDetails={() => setShowWhoopScreen(true)} />

        {/* ── Heute gegessen ── */}
        <section className="glass" style={{ overflow: 'hidden' }}>
          <div className="flex items-center justify-between" style={{ padding: '14px 18px 6px' }}>
            <h2 style={{ color: C.text, fontSize: 16 }}>Heute gegessen</h2>
            <button onClick={() => setActiveTab('food')} className="glass-press" style={{ color: C.primary, fontSize: 14, fontWeight: 550, padding: '6px 0' }}>
              {todayFoods.length > 3 ? `Alle ${todayFoods.length}` : 'Öffnen'}
            </button>
          </div>
          <div style={{ padding: '0 18px 14px' }}>
            {todayFoods.length === 0 && <p style={{ color: C.secondary, fontSize: 14 }}>Trag deine erste Mahlzeit ein oder scanne sie.</p>}
            {todayFoods.slice(-3).reverse().map((log) => (
              <div key={log.id} className="flex items-baseline justify-between gap-3" style={{ padding: '7px 0' }}>
                <span className="truncate" style={{ color: C.text, fontSize: 15 }}>{log.foodItem.name}</span>
                <span className="flex-shrink-0" style={{ color: C.secondary, fontSize: 14 }}>
                  {Math.round(log.macros?.protein ?? 0)} g P<span style={{ display: 'inline-block', minWidth: 86, textAlign: 'right', color: C.text, fontWeight: 550 }}>{de(Math.round(log.macros?.calories ?? 0))} kcal</span>
                </span>
              </div>
            ))}
          </div>
          <ProteinHelpButton protein={Math.round(eaten.protein)} goal={proteinGoal} />
        </section>

        {/* ── Wasser ── */}
        <section className="glass" style={{ padding: 18 }}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2" style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>
              <Droplets size={18} style={{ color: C.primary }} strokeWidth={1.6} /> Wasser
            </span>
            <span style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>
              {de(water / 1000, 2)}<span style={{ color: C.tertiary, fontSize: 13, fontWeight: 400 }}> von {de(waterGoal() / 1000, 1)} l</span>
            </span>
          </div>
          <div style={{ height: 6, background: C.light, borderRadius: 3, overflow: 'hidden', margin: '14px 0' }}>
            <div style={{ height: '100%', width: `${Math.min(100, water / waterGoal() * 100)}%`, background: C.primary, borderRadius: 3, transition: 'width 0.5s ease' }} />
          </div>
          <div className="flex gap-2">
            {[150, 250, 500].map((ml) => (
              <button key={ml} onClick={() => addWater(today, ml)} className="glass-press flex-1"
                style={{ minHeight: 44, borderRadius: 12, background: C.bg, color: C.text, fontSize: 14, fontWeight: 550 }}>
                +{ml} ml
              </button>
            ))}
          </div>
        </section>

        {/* ── Schritte, nur ohne Whoop ── */}
        {whoopSteps === null && (
          <section className="glass" style={{ padding: 18 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
              <span className="flex items-center gap-2" style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>
                <Footprints size={18} style={{ color: C.primary }} strokeWidth={1.6} /> Schritte
              </span>
              <span style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>{de(stepsToday)}<span style={{ color: C.tertiary, fontSize: 13, fontWeight: 400 }}> von 10.000</span></span>
            </div>
            <div className="flex gap-2">
              {[1000, 2000, 5000].map((s) => (
                <button key={s} onClick={() => setStepsToday(Math.min(50000, stepsToday + s))} className="glass-press flex-1"
                  style={{ minHeight: 44, borderRadius: 12, background: C.bg, color: C.text, fontSize: 14, fontWeight: 550 }}>
                  +{de(s)}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── Ziele und Seltenes ── */}
        <section className="glass row-group" style={{ overflow: 'hidden' }}>
          <Row icon={<Target size={20} strokeWidth={1.6} style={rowIcon} />} title="Meine Ziele"
            detail={`${goalText}, ${de(adjustedTarget)} kcal und ${proteinGoal} g Protein`}>
            <CalorieGoalSettings />
          </Row>
          <Row icon={<Zap size={20} strokeWidth={1.6} style={rowIcon} />} title="Energieplan"
            detail={energy >= 67 ? 'Hochleistungstag' : energy < 34 ? 'Erholungstag' : 'Normaler Tag'}>
            <EnergyPlan whoopData={whoopData} />
          </Row>
          <MuscleRow activityLogs={activityLogs} />
          <button onClick={() => setActiveTab('stats')} className="glass-press w-full flex items-center gap-3 text-left" style={{ padding: '14px 18px', minHeight: 60 }}>
            <Flame size={20} strokeWidth={1.6} style={rowIcon} />
            <span className="flex-1 block" style={{ minWidth: 0 }}>
              <span className="block" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>Statistik</span>
              <span className="block" style={{ color: C.secondary, fontSize: 13 }}>{streak} {streak === 1 ? 'Tag' : 'Tage'} im Ziel{bmi ? `, BMI ${de(bmi, 1)}` : ''}</span>
            </span>
            <ChevronRight size={17} style={{ color: C.tertiary, flexShrink: 0 }} />
          </button>
          <button onClick={() => setActiveTab('friends')} className="glass-press w-full flex items-center gap-3 text-left" style={{ padding: '14px 18px', minHeight: 60 }}>
            <Users size={20} strokeWidth={1.6} style={rowIcon} />
            <span className="flex-1 block" style={{ minWidth: 0 }}>
              <span className="block" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>Gruppen</span>
              <span className="block" style={{ color: C.secondary, fontSize: 13 }}>Challenges mit Freunden</span>
            </span>
            <ChevronRight size={17} style={{ color: C.tertiary, flexShrink: 0 }} />
          </button>
          <button onClick={() => setShowBodyScan(true)} className="glass-press w-full flex items-center gap-3 text-left" style={{ padding: '14px 18px', minHeight: 60 }}>
            <ScanLine size={20} strokeWidth={1.6} style={rowIcon} />
            <span className="flex-1 block" style={{ minWidth: 0 }}>
              <span className="block" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>Körper Scan</span>
              <span className="block" style={{ color: C.secondary, fontSize: 13 }}>KI schätzt Körperfett und Körpertyp</span>
            </span>
            <ChevronRight size={17} style={{ color: C.tertiary, flexShrink: 0 }} />
          </button>
          <div className="flex items-center gap-3" style={{ padding: '12px 18px', minHeight: 60 }}>
            <Pizza size={20} strokeWidth={1.6} style={rowIcon} />
            <span className="flex-1" style={{ color: C.text, fontSize: 15, fontWeight: 550 }}>Cheat Day</span>
            <button onClick={() => isCheatDay ? removeCheatDay(today) : addCheatDay({ date: today })} aria-pressed={isCheatDay} className="glass-press flex items-center gap-1.5"
              style={{ minHeight: 40, padding: '0 14px', borderRadius: 12, fontSize: 14, fontWeight: 550, background: isCheatDay ? C.warmLight : C.bg, color: isCheatDay ? '#6b5c92' : C.text }}>
              {isCheatDay ? <Minus size={15} /> : <Plus size={15} />}{isCheatDay ? 'Beenden' : 'Starten'}
            </button>
          </div>
        </section>
      </div>

      {showBodyScan && (
        <Suspense fallback={null}>
          <BodyScanScreen onClose={() => setShowBodyScan(false)} />
        </Suspense>
      )}
      {showWhoopScreen && (
        <Suspense fallback={null}>
          <WhoopScreen onClose={() => setShowWhoopScreen(false)} />
        </Suspense>
      )}
    </div>
  )
}
