import { useEffect, useMemo, useState, useRef, useCallback, lazy, Suspense } from 'react'
import { ChevronDown, ChevronRight, Flame, Footprints, Minus, Pizza, Plus, ScanLine, Target, User, Users, Watch, Zap } from 'lucide-react'
import { useStore } from '../store/useStore'
import Glyph from './Glyph'
import DayBalance from './DayBalance'
import CalorieGoalSettings from './CalorieGoalSettings'
import TodayCard from './TodayCard'
import { mealForNow } from '../utils/meals'
import { formatDate, getMacroTargets, waterGoal, getBMI } from '../utils/calculations'
import { generateEnergyPlan, getMuscleRecovery } from '../utils/insights'
import { syncWhoop } from '../lib/whoopSync'
import type { WhoopData, ActivityLog } from '../types'

const BodyScanScreen = lazy(() => import('./BodyScanScreen'))
const WhoopScreen    = lazy(() => import('./WhoopScreen'))
const PartnerScreen  = lazy(() => import('./PartnerScreen'))
const WeekTalk       = lazy(() => import('./WeekTalk'))
const AddSheet       = lazy(() => import('./FoodTracker').then((m) => ({ default: m.AddSheet })))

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
  if (r >= 67) return 'Gut erholt'
  if (r >= 34) return 'Halbwegs erholt'
  return 'Wenig erholt'
}
function recoveryAdvice(r: number) {
  if (r >= 67) return 'Heute kannst du Gas geben'
  if (r >= 34) return 'Lieber locker trainieren'
  return 'Gönn dir heute Ruhe'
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
function WhoopRow({ data, syncError, onConnect, onDetails }: {
  data: WhoopData | null
  syncError: string
  onConnect: () => void
  onDetails: () => void
}) {
  const ok = data && !syncError
  const size = 44, stroke = 4, r = (size - stroke) / 2, circ = 2 * Math.PI * r
  return (
    <button onClick={ok ? onDetails : onConnect} className="glass-press w-full flex items-center gap-4 text-left" style={{ padding: '16px 18px', minHeight: 76 }}>
      {ok ? (
        <svg width={size} height={size} style={{ flexShrink: 0 }} role="img" aria-label={`Recovery ${data.recovery} Prozent`}>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={C.light} strokeWidth={stroke} />
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={recoveryColor(data.recovery)} strokeWidth={stroke}
            strokeDasharray={`${circ * Math.min(1, data.recovery / 100)} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`} />
          <text x="50%" y="50%" dy="0.36em" textAnchor="middle" fontSize="14" fontWeight="600" fill={C.text}>{data.recovery}</text>
        </svg>
      ) : (
        <span className="flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, borderRadius: '50%', background: C.light }}>
          <Watch size={20} strokeWidth={1.6} style={{ color: C.primary }} />
        </span>
      )}
      <span className="flex-1 block" style={{ minWidth: 0 }}>
        <span className="block" style={{ color: C.text, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>{ok ? recoveryLabel(data.recovery) : 'Whoop verbinden'}</span>
        <span className="block" style={{ color: C.secondary, fontSize: 14 }}>{ok ? recoveryAdvice(data.recovery) : syncError || 'Dann passt sich dein Ziel an dich an'}</span>
      </span>
      <ChevronRight size={18} style={{ color: C.tertiary, flexShrink: 0 }} />
    </button>
  )
}

// ── Glas, das sich mit dem Tag füllt ───────────────────────────────────────
function WaterGlass({ level }: { level: number }) {
  const h = 26 * Math.min(1, level)
  return (
    <svg width={44} height={44} viewBox="0 0 44 44" aria-hidden="true" style={{ flexShrink: 0 }}>
      <clipPath id="glass"><path d="M11 9h22l-2.6 26a2 2 0 0 1-2 1.8H15.6a2 2 0 0 1-2-1.8z" /></clipPath>
      <rect x="8" y={36.8 - h} width="28" height={h} fill="#9fbfd6" clipPath="url(#glass)" style={{ transition: 'y 0.4s ease, height 0.4s ease' }} />
      <path d="M11 9h22l-2.6 26a2 2 0 0 1-2 1.8H15.6a2 2 0 0 1-2-1.8z" fill="none" stroke="#6886a3" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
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
  const whoopSyncError = useStore((s) => s.whoopSyncError)
  const cheatDays      = useStore((s) => s.cheatDays)
  const stepsToday     = useStore((s) => s.stepsToday)
  const setStepsToday  = useStore((s) => s.setStepsToday)
  const addWater       = useStore((s) => s.addWater)
  const addCheatDay    = useStore((s) => s.addCheatDay)
  const removeCheatDay = useStore((s) => s.removeCheatDay)
  const setActiveTab   = useStore((s) => s.setActiveTab)

  const [adding, setAdding] = useState(false)
  const [showPartner, setShowPartner] = useState(false)
  // Tippen auf die Erinnerung am Sonntag führt direkt ins Gespräch
  const [showTalk, setShowTalk] = useState(() => new URLSearchParams(window.location.search).get('open') === 'gespraech')
  useEffect(() => {
    if (window.location.search.includes('open=')) window.history.replaceState(null, '', '/')
  }, [])
  const [more, setMore]     = useState(false)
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

      <header className="pt-safe px-5 flex items-center justify-between" style={{ paddingBottom: 18 }}>
        <h1 style={{ color: C.text, fontSize: 26, letterSpacing: '-0.03em' }}>
          {greeting()}{profile?.name ? `, ${profile.name.split(' ')[0]}` : ''}
        </h1>
        <button onClick={() => setActiveTab('profile')} aria-label="Profil öffnen" className="glass-press flex items-center justify-center flex-shrink-0"
          style={{ width: 44, height: 44, borderRadius: '50%', background: '#fff' }}>
          <User size={19} style={{ color: C.primary }} strokeWidth={1.6} />
        </button>
      </header>

      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        <DayBalance logs={todayFoods} budget={budget} burned={whoopToday?.dailyBurn ?? 0} eaten={eaten} macros={macros} />

        <button onClick={() => setAdding(true)} className="btn-gold flex items-center justify-center gap-2" style={{ minHeight: 58, borderRadius: 20, fontSize: 17, fontWeight: 600 }}>
          <Plus size={21} strokeWidth={2} /> Essen eintragen
        </button>

        <TodayCard onOpen={() => setShowPartner(true)} onTalk={() => setShowTalk(true)} />

        <section className="glass row-group" style={{ overflow: 'hidden' }}>
          <WhoopRow data={whoopData} syncError={whoopSyncError} onConnect={() => setActiveTab('profile')} onDetails={() => setShowWhoopScreen(true)} />
          <div className="flex items-center gap-4" style={{ padding: '16px 18px', minHeight: 76 }}>
            <WaterGlass level={water / waterGoal()} />
            <span className="flex-1 block" style={{ minWidth: 0 }}>
              <span className="block" style={{ color: C.text, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>Wasser</span>
              <span className="block" style={{ color: C.secondary, fontSize: 14 }}>
                {water === 0 ? 'Zeit für ein Glas' : water >= waterGoal() ? 'Geschafft für heute' : `${de(water / 1000, 2)} von ${de(waterGoal() / 1000, 1)} l`}
              </span>
            </span>
            <button onClick={() => addWater(today, 250)} aria-label="Ein Glas Wasser, 250 ml, eintragen" className="glass-press flex items-center justify-center flex-shrink-0"
              style={{ width: 44, height: 44, borderRadius: '50%', background: C.light, color: C.primary }}>
              <Plus size={20} strokeWidth={2} />
            </button>
          </div>
        </section>

        <button onClick={() => setMore((v) => !v)} aria-expanded={more} className="glass-press flex items-center justify-center gap-1.5" style={{ color: C.secondary, fontSize: 15, fontWeight: 550, minHeight: 44 }}>
          {more ? 'Weniger' : 'Mehr'}
          <ChevronDown size={17} style={{ transform: more ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
        </button>

        {more && <>
        {/* ── Ziele und Seltenes ── */}
        <section className="glass row-group" style={{ overflow: 'hidden' }}>
          <Row icon={<Target size={20} strokeWidth={1.6} style={rowIcon} />} title="Meine Ziele"
            detail={`${goalText}, ${de(adjustedTarget)} kcal und ${proteinGoal} g Protein`}>
            <CalorieGoalSettings />
          </Row>
          {whoopSteps === null && (
            <Row icon={<Footprints size={20} strokeWidth={1.6} style={rowIcon} />} title="Schritte" detail={`${de(stepsToday)} von 10.000`}>
              <div className="flex gap-2">
                {[1000, 2000, 5000].map((n) => (
                  <button key={n} onClick={() => setStepsToday(Math.min(50000, stepsToday + n))} className="glass-press flex-1"
                    style={{ minHeight: 44, borderRadius: 12, background: C.bg, color: C.text, fontSize: 14, fontWeight: 550 }}>
                    +{de(n)}
                  </button>
                ))}
              </div>
            </Row>
          )}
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
        </>}
      </div>

      {showPartner && (
        <Suspense fallback={null}>
          <PartnerScreen onClose={() => setShowPartner(false)} onTalk={() => setShowTalk(true)} />
        </Suspense>
      )}
      {showTalk && (
        <Suspense fallback={null}>
          <WeekTalk onClose={() => setShowTalk(false)} />
        </Suspense>
      )}
      {adding && (
        <Suspense fallback={null}>
          <AddSheet mealType={mealForNow()} chooseMeal onClose={() => setAdding(false)} />
        </Suspense>
      )}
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
