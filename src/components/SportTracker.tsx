import { useState, useMemo, useEffect, useRef } from 'react'
import { Trash2, X, Play, Square, Plus, Dumbbell } from 'lucide-react'
import { useStore } from '../store/useStore'
import Glyph from './Glyph'
import { SPORTS_DATABASE, calculateCaloriesBurned, SPORT_CATEGORIES, kettlebellFactor, KETTLEBELL_WEIGHTS } from '../data/sportsDatabase'
import { formatDate, uid } from '../utils/calculations'
import type { ActivityLog, Intensity, SportActivity } from '../types'
import { useSwipeBack } from '../hooks/useSwipeBack'
import toast from 'react-hot-toast'

const today = formatDate()

// ── Timer sub-component ────────────────────────────────────────────────────
function Timer({ onStop }: { onStop: (s: number) => void }) {
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(true)
  const ref = useRef<ReturnType<typeof setInterval>|null>(null)

  useEffect(() => {
    if (running) ref.current = setInterval(()=>setSeconds((s)=>s+1), 1000)
    else if (ref.current) clearInterval(ref.current)
    return () => { if (ref.current) clearInterval(ref.current) }
  }, [running])

  const fmt = (s: number) => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`

  return (
    <div className="glass p-6 text-center">
      <p className="label mb-2">Aktive Zeit</p>
      <p className="text-6xl font-black font-mono tracking-tight mb-5" style={{ color:'var(--text-1)' }}>{fmt(seconds)}</p>
      <div className="flex gap-3 justify-center">
        <button onClick={()=>setRunning(!running)}
          className="glass-press px-6 py-3 rounded-2xl font-bold text-sm flex items-center gap-2"
          style={{ background:running?'rgba(90,138,106,0.08)':'rgba(90,138,106,0.1)', color:running?'#5a8a6a':'#5a8a6a', border:`1px solid ${running?'rgba(90,138,106,0.18)':'rgba(90,138,106,0.2)'}` }}>
          {running ? <><Square size={15}/>Pause</> : <><Play size={15}/>Weiter</>}
        </button>
        <button onClick={()=>{ setRunning(false); onStop(seconds) }}
          className="btn-gold px-6 py-3 text-sm">Fertig</button>
      </div>
    </div>
  )
}

// ── Activity add sheet ─────────────────────────────────────────────────────
function AddSheet({ onClose }: { onClose: ()=>void }) {
  const [sport, setSport]       = useState<SportActivity|null>(null)
  const [duration, setDuration] = useState('30')
  const swipeRef = useSwipeBack({ kind: 'sheet', onBack: sport ? () => setSport(null) : onClose, onClose, inner: !!sport })
  const [intensity, setIntensity] = useState<Intensity>('medium')
  const [steps, setSteps]       = useState('')
  const [timerMode, setTimerMode]   = useState(false)
  const [activeCategory, setActiveCategory] = useState<string|null>(null)
  const [kbWeight, setKbWeight]     = useState(16)
  const addActivityLog = useStore((s)=>s.addActivityLog)
  const profile        = useStore((s)=>s.profile)
  const weight = Number(profile?.weight)||75

  const getMET = (sp: SportActivity, i: Intensity) =>
    i==='light' ? sp.metLight : i==='medium' ? sp.metMedium : sp.metIntense

  const baseCalories = sport ? calculateCaloriesBurned(weight, parseInt(duration)||0, getMET(sport, intensity)) : 0
  const calories = sport?.kettlebell
    ? Math.round(baseCalories * kettlebellFactor(kbWeight))
    : baseCalories

  const save = () => {
    if (!sport) return
    const dur = parseInt(duration)||0
    const baseCal = calculateCaloriesBurned(weight, dur, getMET(sport, intensity))
    const finalCal = sport.kettlebell ? Math.round(baseCal * kettlebellFactor(kbWeight)) : baseCal
    const log: ActivityLog = { id:uid(), date:today, sport, duration:dur, intensity, caloriesBurned:finalCal, steps:steps?parseInt(steps):undefined, timestamp:Date.now() }
    addActivityLog(log)
    toast.success(`${sport.icon} ${sport.name} – ${finalCal} kcal verbrannt!`)
    onClose()
  }

  const filtered = activeCategory ? SPORTS_DATABASE.filter((s)=>s.category===activeCategory) : SPORTS_DATABASE
  const INTENSITY: { id:Intensity; label:string; color:string }[] = [
    { id:'light',   label:'Leicht',  color:'#5a8a6a' },
    { id:'medium',  label:'Mittel',  color:'#5a8a6a' },
    { id:'intense', label:'Intensiv',color:'#b5655a' },
  ]

  return (
    <div ref={swipeRef} className="fixed inset-0 z-[110] flex items-end" onClick={onClose}>
      <div className="sheet-overlay absolute inset-0"/>
      <div className="sheet-bg relative w-full max-w-[480px] mx-auto max-h-[93dvh] overflow-hidden flex flex-col anim-up"
        onClick={(e)=>e.stopPropagation()}>
        <div className="flex justify-center pt-3 pb-1"><div className="sheet-handle"/></div>
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-lg font-black" style={{ color:'var(--text-1)' }}>{sport ? sport.name : 'Sportart wählen'}</h2>
          <button onClick={onClose} className="glass-sm glass-press w-10 h-10 flex items-center justify-center">
            <X size={17} style={{ color:'var(--text-2)' }}/>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden px-5 space-y-3" style={{ paddingBottom:'calc(max(env(safe-area-inset-bottom),20px) + 48px)' }}>
          {!sport ? (
            <>
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth:'none' }}>
                <button onClick={()=>setActiveCategory(null)}
                  className="flex-shrink-0 glass-press rounded-2xl px-3 py-2 text-xs font-bold whitespace-nowrap transition-all"
                  style={!activeCategory ? { background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.25)', color:'var(--gold)' }
                    : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }}>
                  Alle
                </button>
                {SPORT_CATEGORIES.map((cat)=>(
                  <button key={cat} onClick={()=>setActiveCategory(cat)}
                    className="flex-shrink-0 glass-press rounded-2xl px-3 py-2 text-xs font-bold whitespace-nowrap transition-all"
                    style={activeCategory===cat ? { background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.25)', color:'var(--gold)' }
                      : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }}>
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {filtered.map((s)=>(
                  <button key={s.id} onClick={()=>setSport(s)}
                    className="glass glass-press p-3.5 flex flex-col items-center gap-1.5">
                    <span className="text-3xl">{s.icon}</span>
                    <p className="text-xs font-bold text-center leading-tight" style={{ color:'var(--text-1)' }}>{s.name}</p>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="glass p-4 flex items-center gap-3"
                style={{ background:'rgba(176,138,74,0.05)', borderColor:'rgba(90,138,106,0.15)' }}>
                <span className="text-4xl">{sport.icon}</span>
                <div className="flex-1">
                  <p className="font-black" style={{ color:'var(--text-1)' }}>{sport.name}</p>
                  <p className="text-xs" style={{ color:'var(--text-3)' }}>{sport.category}</p>
                </div>
                <button onClick={()=>setSport(null)} className="glass-press p-1">
                  <X size={16} style={{ color:'var(--text-3)' }}/>
                </button>
              </div>

              {timerMode ? <Timer onStop={(s)=>{ setTimerMode(false); setDuration(String(Math.max(1,Math.round(s/60)))) }}/> : (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="label">Dauer (Min)</p>
                      <button onClick={()=>setTimerMode(true)}
                        className="glass-press text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1"
                        style={{ background:'rgba(104,134,163,0.1)', border:'1px solid rgba(104,134,163,0.2)', color:'#6886a3' }}>
                        <Play size={11}/>Timer
                      </button>
                    </div>
                    <div className="flex gap-2 mb-2">
                      {[15,30,45,60,90].map((min)=>(
                        <button key={min} onClick={()=>setDuration(String(min))}
                          className="flex-1 py-3 rounded-2xl text-sm font-bold glass-press transition-all"
                          style={duration===String(min)
                            ? { background:'var(--grad-gold)', color:'#fff' }
                            : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }
                          }>{min}</button>
                      ))}
                    </div>
                    <input type="number" inputMode="numeric" value={duration} onChange={(e)=>setDuration(e.target.value)}
                      style={{ background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)', borderRadius:16, color:'var(--text-1)', padding:'12px 16px', width:'100%', textAlign:'center', fontSize:18, fontWeight:800 }} />
                  </div>

                  <div>
                    <p className="label mb-2">Intensität</p>
                    <div className="flex gap-2">
                      {INTENSITY.map((int)=>(
                        <button key={int.id} onClick={()=>setIntensity(int.id)}
                          className="flex-1 py-3 rounded-2xl text-xs font-bold glass-press transition-all"
                          style={intensity===int.id
                            ? { background:`${int.color}18`, border:`1px solid ${int.color}40`, color:int.color }
                            : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-3)' }
                          }>{int.label}</button>
                      ))}
                    </div>
                  </div>

                  {sport?.kettlebell && (
                    <div>
                      <p className="label mb-2">
                        Kettlebell Gewicht
                        <span className="ml-2 text-xs font-bold" style={{ color:'var(--gold)', textTransform:'none', letterSpacing:0 }}>
                          {kbWeight}kg · Faktor ×{kettlebellFactor(kbWeight).toFixed(2)}
                        </span>
                      </p>
                      <div className="flex gap-2 flex-wrap">
                        {KETTLEBELL_WEIGHTS.map((kg) => (
                          <button key={kg} onClick={() => setKbWeight(kg)}
                            className="flex-1 py-3 rounded-2xl text-sm font-bold glass-press transition-all"
                            style={kbWeight === kg
                              ? { background:'var(--grad-gold)', color:'#000', minWidth:44 }
                              : { background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)', color:'var(--text-2)', minWidth:44 }
                            }>{kg}kg</button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="label mb-2">Schritte <span style={{ color:'var(--text-3)', fontWeight:400, textTransform:'none', letterSpacing:0 }}>(optional)</span></p>
                    <input type="number" inputMode="numeric" value={steps} onChange={(e)=>setSteps(e.target.value)}
                      placeholder="z.B. 8000"
                      style={{ background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)', borderRadius:16, color:'var(--text-1)', padding:'12px 16px', width:'100%', fontSize:14, fontWeight:600 }} />
                  </div>
                </>
              )}

              <div className="glass p-5 text-center" style={{ background:'rgba(90,138,106,0.05)', borderColor:'rgba(90,138,106,0.15)' }}>
                <p className="label mb-1">Geschätzte Verbrennung</p>
                <p className="text-5xl font-black" style={{ color:'#5a8a6a' }}>{calories}</p>
                <p className="text-sm mt-1" style={{ color:'var(--text-3)' }}>kcal</p>
              </div>

              <button onClick={save} className="btn-gold w-full py-4 text-base" style={{ minHeight:54 }}>
                Aktivität speichern
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main SportTracker ──────────────────────────────────────────────────────
export default function SportTracker() {
  const [showAdd, setShowAdd] = useState(false)

  const allActivityLogs   = useStore(s => s.activityLogs)
  const removeActivityLog = useStore(s => s.removeActivityLog)

  const activityLogs  = useMemo(() => allActivityLogs.filter(l => l.date === today), [allActivityLogs])
  const totalBurned   = useMemo(() => activityLogs.reduce((s, a) => s + a.caloriesBurned, 0), [activityLogs])
  const totalDuration = useMemo(() => activityLogs.reduce((s, a) => s + a.duration, 0), [activityLogs])

  return (
    <div className="h-dvh overflow-y-auto overflow-x-hidden pb-nav anim-fade" style={{ background: 'var(--bg)' }}>

      {/* Header */}
      <div className="pt-safe px-5 pb-5" style={{ background: 'var(--bg)', borderBottom: '1px solid #e8f0ea' }}>
        <h1 className="text-2xl font-black mb-1" style={{ color: 'var(--text-1)' }}>Sport & Aktivität</h1>
        <p className="text-sm" style={{ color: 'var(--text-3)' }}>Heute verbrannt</p>
        <p className="text-5xl font-black mt-1" style={{ color: '#5a8a6a' }}>
          {totalBurned} <span className="text-xl font-semibold" style={{ color: 'var(--text-3)' }}>kcal</span>
        </p>
        {totalDuration > 0 && (
          <p className="text-sm mt-1" style={{ color: 'var(--text-3)' }}>
            {totalDuration} Min · {activityLogs.length} {activityLogs.length === 1 ? 'Aktivität' : 'Aktivitäten'}
          </p>
        )}
      </div>

      {/* Activity list */}
      <div className="px-4 py-4 space-y-3">
        {activityLogs.length > 0 ? (
          <div className="glass">
            {activityLogs.map((log, i) => (
              <div key={log.id} className="flex items-center gap-3 p-4" style={{ borderTop: i > 0 ? '1px solid var(--glass-border)' : 'none' }}>
                <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-xl" style={{ background:'var(--primary-light)' }}><Glyph e={log.sport.icon} /></span>
                <div className="flex-1" style={{ minWidth: 0 }}>
                  <p className="text-sm font-black" style={{ color: 'var(--text-1)' }}>{log.sport.name}</p>
                  <p className="text-xs" style={{ color: 'var(--text-3)' }}>{log.duration} Min · {{ light: 'leicht', medium: 'mittel', intense: 'intensiv' }[log.intensity]}</p>
                </div>
                <p className="text-sm font-black flex-shrink-0 mr-2" style={{ color: '#5a8a6a' }}>{log.caloriesBurned} kcal</p>
                <button onClick={() => removeActivityLog(log.id)} className="glass-press p-1 flex-shrink-0">
                  <Trash2 size={14} style={{ color: 'var(--text-3)' }} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="glass p-10 text-center">
            <p className="text-4xl mb-3"><Dumbbell size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></p>
            <p className="text-sm font-bold" style={{ color: 'var(--text-2)' }}>Noch keine Aktivitäten heute</p>
          </div>
        )}

        <button onClick={() => setShowAdd(true)}
          className="w-full py-4 rounded-2xl text-base font-semibold flex items-center justify-center gap-2"
          style={{ background: '#5a8a6a', color: '#fff', border: 'none', cursor: 'pointer' }}>
          <Plus size={20} />Aktivität hinzufügen
        </button>
      </div>

      {showAdd && <AddSheet onClose={() => setShowAdd(false)} />}
    </div>
  )
}
