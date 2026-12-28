import { useState, useRef, useEffect, useMemo } from 'react'
import { Send, Loader, RefreshCw, Sparkles, Refrigerator, TrendingUp, ChevronRight, Zap, Sun, Heart, Brain, ChevronDown, ChevronUp, Mic, Volume2, VolumeX, ChartColumn, Dumbbell, Leaf, MessageCircle, Microscope, NotebookPen, Search, Trophy, Utensils } from 'lucide-react'
import { useStore } from '../store/useStore'
import Glyph from './Glyph'
import {
  askKalo, generateDailyKaloQuestion, extractPersonalityInsights, generateWeeklyKaloReport,
  generateCoachInsights, generateMorningBriefing, analyzeFridge, getRecipesFromIngredients, getShoppingList,
  analyzeCorrelations, generateBodyFingerprint, generateTrainingPlan, generateNutritionPlan,
  type CoachReport, type MorningBriefing, type BodyFingerprint,
} from '../utils/api'
import { activePlan } from '../lib/partner'
import { computeTargets, buildMedicalSystemPrompt } from '../utils/medicalKnowledge'
import { formatDate, getLast7Days, getLast30Days, getDayName, imageToBase64 } from '../utils/calculations'
import { generateEnergyPlan, getMuscleRecovery, getWeekdayPatterns } from '../utils/insights'
import toast from 'react-hot-toast'

const today = formatDate()

export default function AIAdvisor() {
  const [tab, setTab]                   = useState<'kalo'|'coach'|'report'|'fridge'|'insights'>('kalo')
  const [input, setInput]               = useState('')
  const [loading, setLoading]           = useState(false)
  const [showPersonality, setShowPersonality] = useState(false)
  const [reportLoading, setReportLoading]     = useState(false)
  const [weeklyReport, setWeeklyReport]       = useState('')
  const [dailyQuestion, setDailyQuestion]     = useState('')
  const [questionLoading, setQuestionLoading] = useState(false)

  // Voice coach
  const [voiceActive, setVoiceActive]         = useState(false)
  const [voiceEnabled, setVoiceEnabled]       = useState(false)
  const recogRef = useRef<any>(null)

  // Adaptive plans
  const [trainingLoading, setTrainingLoading] = useState(false)
  const [nutritionLoading, setNutritionLoading] = useState(false)

  // Insights tab
  const [corrText, setCorrText]               = useState('')
  const [corrLoading, setCorrLoading]         = useState(false)
  const [fingerprint, setFingerprint]         = useState<BodyFingerprint|null>(null)
  const [fpLoading, setFpLoading]             = useState(false)

  // Fridge
  const [fridgeStep, setFridgeStep]           = useState<'scan'|'choose'|'result'>('scan')
  const [fridgeIngredients, setFridgeIngredients] = useState<string[]>([])
  const [fridgeResult, setFridgeResult]       = useState('')
  const [fridgeType, setFridgeType]           = useState<'recipe'|'shopping'|null>(null)
  const [fridgeLoading, setFridgeLoading]     = useState(false)
  const [fridgePreview, setFridgePreview]     = useState<string|null>(null)

  // Coach
  const [coachReport, setCoachReport]         = useState<CoachReport|null>(null)
  const [coachLoading, setCoachLoading]       = useState(false)
  const [morningBriefing, setMorningBriefing] = useState<MorningBriefing|null>(null)
  const [briefingLoading, setBriefingLoading] = useState(false)
  const [briefingDate, setBriefingDate]       = useState('')

  const fileRef   = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const kaloMessages      = useStore((s) => s.kaloMessages)
  const addKaloMessage    = useStore((s) => s.addKaloMessage)
  const clearKaloMsgs     = useStore((s) => s.clearKaloMessages)
  const userPersonality   = useStore((s) => s.userPersonality)
  const updatePersonality = useStore((s) => s.updatePersonality)
  const apiKeys           = useStore((s) => s.apiKeys)
  const profile           = useStore((s) => s.profile)
  const allFoodLogs       = useStore((s) => s.foodLogs)
  const allActivities     = useStore((s) => s.activityLogs)
  const weightHistory     = useStore((s) => s.weightHistory)
  const whoopData         = useStore((s) => s.whoopData)
  const whoopHistory      = useStore((s) => s.whoopHistory)
  const coachingProfile   = useStore((s) => s.coachingProfile)
  const trainingPlan      = useStore((s) => s.trainingPlan)
  const setTrainingPlan   = useStore((s) => s.setTrainingPlan)
  const nutritionPlan     = useStore((s) => s.nutritionPlan)
  const setNutritionPlan  = useStore((s) => s.setNutritionPlan)

  const apiKey = apiKeys.anthropic || apiKeys.openai

  const todayCals = useMemo(() =>
    allFoodLogs.filter((l) => l.date === today).reduce((s, f) => s + (f.macros?.calories ?? 0), 0),
    [allFoodLogs])

  const target = useStore((s) => s.getDailyCalorieTarget())

  const cpContext = coachingProfile ? [
    `Ernährungstyp: ${coachingProfile.dietType}`,
    coachingProfile.favoriteFoods ? `Lieblingsessen: ${coachingProfile.favoriteFoods}` : '',
    coachingProfile.dislikedFoods ? `Mag nicht: ${coachingProfile.dislikedFoods}` : '',
    coachingProfile.allergies     ? `Allergien: ${coachingProfile.allergies}` : '',
    `Training: ${coachingProfile.trainingDaysPerWeek}×/Woche (${coachingProfile.sportTypes.join(', ')}), ${coachingProfile.trainingTime}, ${coachingProfile.trainingIntensity}`,
    `Schlaf: ${coachingProfile.sleepTime}–${coachingProfile.wakeTime}, Qualität: ${coachingProfile.sleepQualityRating}`,
    coachingProfile.sleepDisruptors ? `Schlafstörer: ${coachingProfile.sleepDisruptors}` : '',
    `Stress: ${coachingProfile.stressLevel}, Arbeit: ${coachingProfile.workType}`,
    coachingProfile.currentSupplements ? `Supplements: ${coachingProfile.currentSupplements}` : '',
    coachingProfile.healthLimitations  ? `Einschränkungen: ${coachingProfile.healthLimitations}` : '',
    `Disziplin: ${coachingProfile.disciplineLevel}`,
    coachingProfile.biggestChallenge ? `Größte Herausforderung: ${coachingProfile.biggestChallenge}` : '',
    coachingProfile.mainGoals.length  ? `Hauptziele: ${coachingProfile.mainGoals.join(', ')}` : '',
  ].filter(Boolean).join(' | ') : ''

  const goals      = useStore((s) => s.goals)
  const weekPlan   = activePlan(useStore((s) => s.weekPlan), formatDate())
  const goalContext = [
    goals.food.title  && `Ziel Ernährung: ${goals.food.title}`,
    goals.sport.title && `Ziel Sport: ${goals.sport.title}`,
    weekPlan          && `Wichtig diese Woche: ${weekPlan.items.map((i) => `${i.text}${i.done ? ' (erledigt)' : ''}`).join(', ')}`,
  ].filter(Boolean).join(' | ')
  const whoopContext = whoopData ? [
    `Whoop vom ${whoopData.date}: Recovery ${whoopData.recovery}%, Schlaf ${whoopData.sleepDuration ?? '?'}h, Belastung ${whoopData.strain} von 21, Verbrauch bis jetzt ${whoopData.dailyBurn ?? '?'} kcal`,
    whoopData.steps != null ? `${whoopData.steps} Schritte` : '',
    whoopHistory.length ? `Recovery letzte Tage: ${whoopHistory.slice(-7).map((d) => d.recovery).join(', ')}` : '',
  ].filter(Boolean).join(', ') : ''

  const context = [
    `${profile?.name}, Ziel: ${profile?.goal==='lose'?'Abnehmen':profile?.goal==='gain'?'Zunehmen':'Halten'}`,
    `Kalorienziel: ${target}, Heute: ${Math.round(todayCals)} kcal, Noch: ${Math.round(target-todayCals)} kcal`,
    whoopContext,
    goalContext,
    cpContext,
  ].filter(Boolean).join(' · ')
  const medTargets = useMemo(() => profile ? computeTargets(profile, target) : null, [profile, target])
  const medSystem  = useMemo(() => buildMedicalSystemPrompt(profile??null, medTargets, target), [profile, medTargets, target])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [kaloMessages])

  // Daily question – once per day
  useEffect(() => {
    if (tab !== 'kalo' || !apiKey || !profile) return
    if (userPersonality.dailyQuestionDate === today) {
      setDailyQuestion(userPersonality.dailyQuestion)
    } else if (!questionLoading) {
      setQuestionLoading(true)
      generateDailyKaloQuestion(profile.name, userPersonality, context, apiKey)
        .then((q) => { setDailyQuestion(q); updatePersonality({ dailyQuestion: q, dailyQuestionDate: today }) })
        .catch(() => {})
        .finally(() => setQuestionLoading(false))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  // Morning briefing – once per day when coach tab opens
  useEffect(() => {
    if (tab === 'coach' && apiKey && briefingDate !== today && !briefingLoading) {
      runMorningBriefing()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const send = async (text?: string) => {
    const msg = (text ?? input).trim()
    if (!msg) return
    if (!apiKey) { toast.error('API Key fehlt → Profil → API Keys'); return }
    if (!profile) { toast.error('Bitte erst Profil anlegen'); return }
    addKaloMessage({ role:'user', content:msg, timestamp:Date.now() })
    setInput('')
    setLoading(true)
    try {
      const reply = await askKalo(msg, profile, userPersonality, kaloMessages, context, apiKey)
      addKaloMessage({ role:'assistant', content:reply, timestamp:Date.now() })
      speak(reply)
      // Background personality extraction every 6 messages
      const newLen = kaloMessages.length + 2
      if (newLen >= 6 && newLen % 6 === 0) {
        const snap = [...kaloMessages, { role:'user' as const, content:msg, timestamp:0 }, { role:'assistant' as const, content:reply, timestamp:0 }]
        const curPersonality = userPersonality
        extractPersonalityInsights(snap, curPersonality, apiKey)
          .then((ins) => {
            const u: Partial<typeof curPersonality> = {}
            if (ins.favoriteFoods?.length)   u.favoriteFoods   = [...new Set([...curPersonality.favoriteFoods, ...ins.favoriteFoods])]
            if (ins.weaknesses?.length)       u.weaknesses      = [...new Set([...curPersonality.weaknesses, ...ins.weaknesses])]
            if (ins.hungerTimes?.length)      u.hungerTimes     = [...new Set([...curPersonality.hungerTimes, ...ins.hungerTimes])]
            if (ins.motivations?.length)      u.motivations     = [...new Set([...curPersonality.motivations, ...ins.motivations])]
            if (ins.successPatterns?.length)  u.successPatterns = [...new Set([...curPersonality.successPatterns, ...ins.successPatterns])]
            if (ins.failPatterns?.length)     u.failPatterns    = [...new Set([...curPersonality.failPatterns, ...ins.failPatterns])]
            if (ins.stressEatingPattern != null) u.stressEatingPattern = ins.stressEatingPattern
            if (Object.keys(u).length > 0) updatePersonality(u)
          })
          .catch(() => {})
      }
    } catch (e) {
      const err = e instanceof Error ? e.message : 'Fehler'
      addKaloMessage({ role:'assistant', content:`${err}`, timestamp:Date.now() })
      toast.error(err, { duration:5000 })
    }
    setLoading(false)
  }

  const buildWeekData = () =>
    getLast7Days().map((date) => {
      const foods  = allFoodLogs.filter((l) => l.date === date)
      const acts   = allActivities.filter((l) => l.date === date)
      const cals   = Math.round(foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0))
      const prot   = Math.round(foods.reduce((s, f) => s + (f.macros?.protein  ?? 0), 0))
      const burned = Math.round(acts.reduce((s, a) => s + a.caloriesBurned, 0))
      const sport  = acts.map((a) => `${a.sport.name} ${a.duration}min`).join(', ')
      const delta  = cals - target
      return `${date}: ${cals} kcal (${delta>=0?'+':''}${delta}), Protein ${prot}g, Verbrannt ${burned} kcal${sport?`, Sport: ${sport}`:''}`
    }).join('\n')

  const genReport = async () => {
    if (!apiKey || !profile) return
    setReportLoading(true)
    try {
      const goal = profile.goal==='lose'?'Abnehmen':profile.goal==='gain'?'Zunehmen':'Gewicht halten'
      const text = await generateWeeklyKaloReport(profile.name, goal, userPersonality, buildWeekData(), apiKey)
      setWeeklyReport(text)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration:5000 }) }
    setReportLoading(false)
  }

  // ── Voice coach ─────────────────────────────────────────────────────────
  const startVoice = () => {
    const SRA = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SRA) { toast.error('Spracherkennung nicht unterstützt in diesem Browser'); return }
    const rec = new SRA()
    rec.lang = 'de-DE'
    rec.interimResults = false
    rec.maxAlternatives = 1
    rec.onresult = (e: any) => {
      const text = e.results[0][0].transcript
      setInput(text)
      setVoiceActive(false)
    }
    rec.onerror = () => setVoiceActive(false)
    rec.onend   = () => setVoiceActive(false)
    recogRef.current = rec
    rec.start()
    setVoiceActive(true)
  }

  const stopVoice = () => { recogRef.current?.stop(); setVoiceActive(false) }

  const speak = (text: string) => {
    if (!voiceEnabled || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text.replace(/[*#_]/g, ''))
    utt.lang = 'de-DE'
    utt.rate = 1.05
    window.speechSynthesis.speak(utt)
  }

  // ── Adaptive plan generators ─────────────────────────────────────────────
  const genTrainingPlan = async () => {
    if (!apiKey || !profile) { toast.error('API Key oder Profil fehlt'); return }
    setTrainingLoading(true)
    try {
      const plan = await generateTrainingPlan(profile, coachingProfile, whoopData, apiKey)
      setTrainingPlan(plan)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration: 5000 }) }
    setTrainingLoading(false)
  }

  const genNutritionPlan = async () => {
    if (!apiKey || !profile) { toast.error('API Key oder Profil fehlt'); return }
    setNutritionLoading(true)
    try {
      const plan = await generateNutritionPlan(profile, coachingProfile, target, apiKey)
      setNutritionPlan(plan)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration: 5000 }) }
    setNutritionLoading(false)
  }

  const buildCoachData = () => {
    const last7  = getLast7Days()
    const last30 = getLast30Days()
    const lines: string[] = ['=== Detaillierte Daten letzte 7 Tage ===']
    last7.forEach((date) => {
      const foods  = allFoodLogs.filter((l) => l.date === date)
      const acts   = allActivities.filter((l) => l.date === date)
      const cals   = Math.round(foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0))
      const prot   = Math.round(foods.reduce((s, f) => s + (f.macros?.protein  ?? 0), 0))
      const carbs  = Math.round(foods.reduce((s, f) => s + (f.macros?.carbs    ?? 0), 0))
      const fat    = Math.round(foods.reduce((s, f) => s + (f.macros?.fat      ?? 0), 0))
      const burned = Math.round(acts.reduce((s, a) => s + a.caloriesBurned, 0))
      const sport  = acts.map((a) => `${a.sport.name} ${a.duration}min`).join(', ')
      const delta  = cals - target
      const dow = new Date(date).toLocaleDateString('de-DE', { weekday:'long' })
      lines.push(`${dow} (${date}): ${cals} kcal (${delta>0?'+':''}${delta} vs Ziel), P ${prot}g, C ${carbs}g, F ${fat}g, Verbrannt ${burned} kcal${sport?`, Sport: ${sport}`:', kein Sport'}`)
    })
    lines.push('\n=== 30-Tage Wochentag-Muster ===')
    const byDow: Record<string,number[]> = {}
    last30.forEach((date) => {
      const foods = allFoodLogs.filter((l) => l.date === date)
      if (!foods.length) return
      const cals = foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0)
      const dow  = new Date(date).toLocaleDateString('de-DE', { weekday:'long' })
      if (!byDow[dow]) byDow[dow] = []
      byDow[dow].push(cals)
    })
    ;['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].forEach((dow) => {
      const vals = byDow[dow]
      if (!vals?.length) return
      const avg   = Math.round(vals.reduce((a, b) => a+b, 0) / vals.length)
      const delta = avg - target
      lines.push(`${dow}: ⌀ ${avg} kcal (${delta>0?'+':''}${delta} vs Ziel, ${vals.length} Einträge)`)
    })
    const sportC: number[] = [], restC: number[] = []
    last30.forEach((date) => {
      const foods = allFoodLogs.filter((l) => l.date === date)
      if (!foods.length) return
      const cals = foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0)
      allActivities.filter((l) => l.date === date).length > 0 ? sportC.push(cals) : restC.push(cals)
    })
    if (sportC.length && restC.length) {
      lines.push(`\nSporttage ⌀: ${Math.round(sportC.reduce((a,b)=>a+b,0)/sportC.length)} kcal`)
      lines.push(`Ruhetage ⌀:  ${Math.round(restC.reduce((a,b)=>a+b,0)/restC.length)} kcal`)
    }
    if (weightHistory.length) lines.push(`\nGewicht: ${weightHistory.slice(-5).map((w)=>`${getDayName(w.date)} ${w.weight}kg`).join(' → ')}`)
    if (whoopData) lines.push(`\nWhoop: Recovery ${whoopData.recovery}%, Schlaf ${whoopData.sleepQuality}%, HRV ${whoopData.hrv}ms`)
    lines.push(`\nKalorienziel: ${target} kcal/Tag`)
    if (coachingProfile) {
      lines.push('\n=== Persönliches Coaching-Profil ===')
      lines.push(`Ernährung: ${coachingProfile.dietType}, ${coachingProfile.mealsPerDay} Mahlzeiten/Tag`)
      if (coachingProfile.favoriteFoods)   lines.push(`Lieblingsessen: ${coachingProfile.favoriteFoods}`)
      if (coachingProfile.allergies)       lines.push(`Allergien: ${coachingProfile.allergies}`)
      lines.push(`Training: ${coachingProfile.trainingDaysPerWeek}×/Woche (${coachingProfile.sportTypes.join(', ')}), ${coachingProfile.trainingIntensity}`)
      lines.push(`Schlaf: ${coachingProfile.sleepTime}–${coachingProfile.wakeTime}, Qualität: ${coachingProfile.sleepQualityRating}`)
      lines.push(`Stress: ${coachingProfile.stressLevel}, Arbeit: ${coachingProfile.workType}`)
      if (coachingProfile.currentSupplements) lines.push(`Supplements: ${coachingProfile.currentSupplements}`)
      if (coachingProfile.healthLimitations)  lines.push(`Einschränkungen: ${coachingProfile.healthLimitations}`)
      lines.push(`Disziplin: ${coachingProfile.disciplineLevel}`)
      if (coachingProfile.biggestChallenge)   lines.push(`Herausforderung: ${coachingProfile.biggestChallenge}`)
      if (coachingProfile.aiPersonalizationSummary) lines.push(`\nKI-Analyse: ${coachingProfile.aiPersonalizationSummary}`)
    }
    return lines.join('\n')
  }

  const runCoachAnalysis = async () => {
    if (!apiKey) { toast.error('API Key fehlt → Profil → API Keys'); return }
    setCoachLoading(true)
    try {
      const goal   = profile?.goal==='lose'?'Abnehmen':profile?.goal==='gain'?'Zunehmen':'Halten'
      const report = await generateCoachInsights(profile?.name??'Nutzer', goal, target, buildCoachData(), apiKey)
      setCoachReport(report)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration:5000 }) }
    setCoachLoading(false)
  }

  const runMorningBriefing = async () => {
    if (!apiKey) return
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1)
    const yDate = yesterday.toISOString().split('T')[0]
    const foods = allFoodLogs.filter((l) => l.date === yDate)
    const acts  = allActivities.filter((l) => l.date === yDate)
    if (!foods.length && !acts.length) return
    const cals   = Math.round(foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0))
    const prot   = Math.round(foods.reduce((s, f) => s + (f.macros?.protein  ?? 0), 0))
    const carbs  = Math.round(foods.reduce((s, f) => s + (f.macros?.carbs    ?? 0), 0))
    const fat    = Math.round(foods.reduce((s, f) => s + (f.macros?.fat      ?? 0), 0))
    const burned = Math.round(acts.reduce((s, a) => s + a.caloriesBurned, 0))
    const sport  = acts.map((a) => `${a.sport.name} ${a.duration}min`).join(', ')
    const yData  = `Gestern (${yDate}): ${cals} kcal (${cals-target>=0?'+':''}${cals-target} vs Ziel ${target}), Protein ${prot}g (Ziel: ${medTargets?.proteinMin??'?'}–${medTargets?.proteinMax??'?'}g), Carbs ${carbs}g, Fett ${fat}g, Verbrannt ${burned} kcal${sport?`, Sport: ${sport}`:', kein Sport'}`
    setBriefingLoading(true)
    try {
      const b = await generateMorningBriefing(medSystem, yData, apiKey)
      setMorningBriefing(b); setBriefingDate(today)
    } catch { /* silent */ }
    setBriefingLoading(false)
  }

  const handleFridgePhoto = async (file: File) => {
    if (!apiKey) { toast.error('API Key fehlt'); return }
    setFridgeLoading(true); setFridgePreview(URL.createObjectURL(file))
    try {
      const r = await analyzeFridge(await imageToBase64(file), apiKey)
      setFridgeIngredients(r.ingredients); setFridgeStep('choose')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration:5000 }) }
    setFridgeLoading(false)
  }

  const handleFridgeAction = async (type: 'recipe'|'shopping') => {
    if (!apiKey) return
    setFridgeLoading(true); setFridgeType(type)
    const goal = profile?.goal==='lose'?'Abnehmen':profile?.goal==='gain'?'Muskelaufbau':'Fitness'
    try {
      const text = type==='recipe'
        ? await getRecipesFromIngredients(fridgeIngredients, goal, apiKey)
        : await getShoppingList(fridgeIngredients, goal, apiKey)
      setFridgeResult(text); setFridgeStep('result')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration:5000 }) }
    setFridgeLoading(false)
  }

  const INSIGHT_COLORS:  Record<string,string> = { success:'rgba(90,138,106,0.12)', warning:'rgba(90,138,106,0.1)',  info:'rgba(104,134,163,0.12)', tip:'rgba(139,124,176,0.12)' }
  const INSIGHT_BORDERS: Record<string,string> = { success:'rgba(90,138,106,0.25)', warning:'rgba(90,138,106,0.22)', info:'rgba(104,134,163,0.25)', tip:'rgba(139,124,176,0.25)' }

  const QUICK = [
    { label:'Wie geht\'s?',  text:'Ich wollte kurz erzählen wie heute so war.' },
    { label:'Was essen?',    text:'Was soll ich heute noch essen?' },
    { label:'Heißhunger',   text:'Ich habe gerade Heißhunger auf Süßes.' },
    { label:'Protein-Tipp', text:'Ich komme nicht auf mein Protein-Ziel. Was kann ich machen?' },
    { label:'Nach Sport',   text:'Ich komme gerade vom Training – was soll ich essen?' },
    { label:'Frustration',  text:'Ich bin frustriert, ich halte meine Ziele nicht ein.' },
  ]

  const TABS = [
    { id:'kalo'     as const, label:'Kalo'    },
    { id:'coach'    as const, label:'Coach'   },
    { id:'report'   as const, label:'Report'  },
    { id:'fridge'   as const, label:'Kühlschrank' },
    { id:'insights' as const, label:'Körper'  },
  ]

  const glassInput = { background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)', borderRadius:20, color:'var(--text-1)', padding:'14px 18px', width:'100%', fontSize:15, fontWeight:500 } as const
  const firstName  = profile?.name?.split(' ')[0] ?? ''
  const hasPersonality = userPersonality.favoriteFoods.length + userPersonality.weaknesses.length + userPersonality.motivations.length > 0

  return (
    <div className="flex flex-col overflow-x-hidden" style={{ height:'100dvh', background:'var(--bg)', paddingBottom:'calc(62px + max(env(safe-area-inset-bottom),8px))' }}>

      {/* Header */}
      <div className="pt-safe px-5 pb-4 flex-shrink-0" style={{ background:'var(--bg)', borderBottom:'1px solid #e8f0ea' }}>
        <h1 className="text-2xl font-black mb-3" style={{ color:'var(--text-1)' }}>
          {tab==='kalo'?'Kalo':tab==='coach'?'Coach':tab==='report'?'Wochenbericht':tab==='fridge'?'Kühlschrank':'Körper-Insights'}
        </h1>
        <div className="flex gap-1.5 p-1.5 rounded-2xl" style={{ background:'rgba(90,138,106,0.06)', border:'1px solid rgba(90,138,106,0.08)' }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className="flex-auto px-1.5 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
              style={tab===t.id ? { background:'#fff', color:'var(--text-1)', boxShadow:'0 1px 4px rgba(31,58,44,0.12)' } : { color:'var(--text-3)' }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Kalo Chat ── */}
      {tab==='kalo' && (
        <>
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-3 space-y-3 scroll-pb">

            {/* Kalo kennt dich */}
            {hasPersonality && (
              <>
                <button onClick={() => setShowPersonality((v) => !v)}
                  className="glass w-full p-3 flex items-center justify-between"
                  style={{ background:'rgba(90,138,106,0.05)', borderColor:'rgba(90,138,106,0.15)' }}>
                  <div className="flex items-center gap-2">
                    <Brain size={14} style={{ color:'#5a8a6a' }}/>
                    <span className="text-xs font-black" style={{ color:'#5a8a6a' }}>Kalo kennt dich</span>
                    <span className="text-xs px-2 py-0.5 rounded-full font-bold"
                      style={{ background:'rgba(90,138,106,0.15)', color:'#5a8a6a' }}>
                      {userPersonality.favoriteFoods.length + userPersonality.weaknesses.length + userPersonality.motivations.length} Fakten
                    </span>
                  </div>
                  {showPersonality ? <ChevronUp size={14} style={{ color:'var(--text-3)' }}/> : <ChevronDown size={14} style={{ color:'var(--text-3)' }}/>}
                </button>
                {showPersonality && (
                  <div className="glass p-4 space-y-3" style={{ background:'rgba(90,138,106,0.03)' }}>
                    {userPersonality.favoriteFoods.length > 0 && (
                      <div>
                        <p className="text-xs font-black mb-1.5" style={{ color:'#5a8a6a' }}>Lieblingsessen</p>
                        <div className="flex flex-wrap gap-1.5">
                          {userPersonality.favoriteFoods.map((f, i) => (
                            <span key={i} className="text-xs px-2 py-1 rounded-full"
                              style={{ background:'rgba(90,138,106,0.12)', color:'#5a8a6a', border:'1px solid rgba(90,138,106,0.2)' }}>{f}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {userPersonality.weaknesses.length > 0 && (
                      <div>
                        <p className="text-xs font-black mb-1.5" style={{ color:'#b08a4a' }}>Schwachstellen</p>
                        <div className="flex flex-wrap gap-1.5">
                          {userPersonality.weaknesses.map((w, i) => (
                            <span key={i} className="text-xs px-2 py-1 rounded-full"
                              style={{ background:'rgba(176,138,74,0.1)', color:'#b08a4a', border:'1px solid rgba(176,138,74,0.2)' }}>{w}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {userPersonality.motivations.length > 0 && (
                      <div>
                        <p className="text-xs font-black mb-1.5" style={{ color:'#6886a3' }}>Motivationen</p>
                        <div className="flex flex-wrap gap-1.5">
                          {userPersonality.motivations.map((m, i) => (
                            <span key={i} className="text-xs px-2 py-1 rounded-full"
                              style={{ background:'rgba(104,134,163,0.1)', color:'#6886a3', border:'1px solid rgba(104,134,163,0.2)' }}>{m}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {userPersonality.stressEatingPattern && (
                      <p className="text-xs" style={{ color:'var(--text-3)' }}>Stress-Essen-Muster erkannt</p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Daily question */}
            {(dailyQuestion || questionLoading) && (
              <div className="glass p-4" style={{ background:'rgba(176,138,74,0.06)', borderColor:'rgba(176,138,74,0.2)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <Heart size={14} style={{ color:'#b08a4a' }}/>
                  <p className="text-xs font-black" style={{ color:'#b08a4a' }}>Kalo fragt dich heute</p>
                  {questionLoading && <Loader size={11} className="animate-spin ml-auto" style={{ color:'var(--text-3)' }}/>}
                </div>
                {dailyQuestion && (
                  <p className="text-sm font-semibold leading-relaxed" style={{ color:'var(--text-1)' }}>{dailyQuestion}</p>
                )}
              </div>
            )}

            {/* Empty state */}
            {kaloMessages.length === 0 && (
              <div>
                <div className="text-center py-4 mb-4">
                  <p className="text-5xl mb-2"><Leaf size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></p>
                  <p className="font-black text-lg" style={{ color:'var(--text-1)' }}>Hey {firstName}!</p>
                  <p className="text-sm mt-1" style={{ color:'var(--text-3)' }}>Dein persönlicher Ernährungsbegleiter</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK.map((q) => (
                    <button key={q.label} onClick={() => send(q.text)}
                      className="glass glass-press rounded-2xl px-3.5 py-2.5 text-sm font-semibold"
                      style={{ color:'var(--text-1)' }}>{q.label}</button>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            {kaloMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role==='user'?'justify-end':'justify-start'}`}>
                {msg.role==='assistant' && (
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm mr-2 mt-1 flex-shrink-0"
                    style={{ background:'rgba(90,138,106,0.15)', border:'1px solid rgba(90,138,106,0.18)' }}><Leaf size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
                )}
                <div className={`max-w-[83%] px-4 py-3 text-sm leading-relaxed ${msg.role==='user'?'bubble-user':'bubble-ai'}`}>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start items-center gap-2">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
                  style={{ background:'rgba(90,138,106,0.15)', border:'1px solid rgba(90,138,106,0.18)' }}><Leaf size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
                <div className="bubble-ai px-4 py-3 flex items-center gap-2">
                  <Loader size={13} className="animate-spin" style={{ color:'var(--text-3)' }}/>
                  <span className="text-sm" style={{ color:'var(--text-3)' }}>Kalo denkt nach…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef}/>
          </div>

          {/* Input bar */}
          <div className="flex-shrink-0 px-4 py-3" style={{ background:'var(--bg)', borderTop:'1px solid rgba(90,138,106,0.08)' }}>
            {kaloMessages.length > 0 && (
              <div className="flex items-center gap-3 mb-2">
                <button onClick={clearKaloMsgs} className="flex items-center gap-1 text-xs glass-press" style={{ color:'var(--text-3)' }}>
                  <RefreshCw size={11}/>Chat leeren
                </button>
                {'speechSynthesis' in window && (
                  <button onClick={() => { setVoiceEnabled((v) => !v); window.speechSynthesis.cancel() }}
                    className="flex items-center gap-1 text-xs glass-press" title="Kalo spricht"
                    style={{ color: voiceEnabled ? '#5a8a6a' : 'var(--text-3)' }}>
                    {voiceEnabled ? <Volume2 size={11}/> : <VolumeX size={11}/>}
                    {voiceEnabled ? 'Stimme an' : 'Stimme aus'}
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key==='Enter'&&!e.shiftKey&&send()}
                placeholder={`Erzähl mir, ${firstName || 'wie geht\'s'}…`}
                style={{ ...glassInput, flex:1 }}/>
              {(('SpeechRecognition' in window) || ('webkitSpeechRecognition' in (window as any))) && (
                <button onClick={() => voiceActive ? stopVoice() : startVoice()}
                  className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 transition-all"
                  style={voiceActive
                    ? { background:'#b5655a', border:'none' }
                    : { background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)' }}>
                  <Mic size={16} style={{ color: voiceActive ? '#fff' : 'var(--text-2)' }}/>
                </button>
              )}
              <button onClick={() => send()} disabled={!input.trim()||loading||!apiKey}
                className="btn-gold w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 disabled:opacity-40" style={{ padding:0 }} aria-label="Senden">
                <Send size={16}/>
              </button>
            </div>
            {!apiKey && <p className="text-xs mt-1.5" style={{ color:'#b5655a' }}>API Key fehlt → Profil → API Keys</p>}
          </div>
        </>
      )}

      {/* ── Coach ── */}
      {tab==='coach' && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 space-y-3 scroll-pb">

          {/* Coaching profile summary */}
          {coachingProfile?.aiPersonalizationSummary && (
            <div className="glass p-4" style={{ background:'rgba(90,138,106,0.06)', borderColor:'rgba(90,138,106,0.2)' }}>
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={14} style={{ color:'#5a8a6a' }}/>
                <p className="text-xs font-black tracking-wide" style={{ color:'#5a8a6a' }}>DEIN PERSÖNLICHES PROFIL</p>
              </div>
              <p className="text-sm leading-relaxed" style={{ color:'var(--text-1)' }}>{coachingProfile.aiPersonalizationSummary}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {coachingProfile.mainGoals.map((g) => (
                  <span key={g} className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                    style={{ background:'rgba(90,138,106,0.12)', color:'#5a8a6a', border:'1px solid rgba(90,138,106,0.2)' }}>
                    {g==='muscle'?'Muskeln':g==='fat_loss'?'Fett verlieren':g==='performance'?'Performance':g==='sleep'?'Schlaf':g==='health'?'Gesünder':g==='endurance'?'Ausdauer':g}
                  </span>
                ))}
                {coachingProfile.sportTypes.map((s) => (
                  <span key={s} className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                    style={{ background:'rgba(104,134,163,0.1)', color:'#6886a3', border:'1px solid rgba(104,134,163,0.15)' }}>
                    {({ strength:'Kraft', running:'Laufen', cycling:'Radfahren', swimming:'Schwimmen', yoga:'Yoga', martial:'Kampfsport' } as Record<string,string>)[s] ?? s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Recovery-based coaching card */}
          {coachingProfile && !coachingProfile.aiPersonalizationSummary && (
            <div className="glass p-4" style={{ background:'rgba(90,138,106,0.04)' }}>
              <p className="text-xs font-black mb-1" style={{ color:'#5a8a6a' }}>COACHING PROFIL</p>
              <p className="text-sm" style={{ color:'var(--text-2)' }}>
                {coachingProfile.trainingDaysPerWeek}× Training/Woche · {coachingProfile.dietType} · Schlaf {coachingProfile.sleepTime}–{coachingProfile.wakeTime}
              </p>
            </div>
          )}

          {(briefingLoading || morningBriefing) && (
            <div className="glass p-4" style={{ background:'rgba(176,138,74,0.06)', borderColor:'rgba(176,138,74,0.25)' }}>
              <div className="flex items-center gap-2 mb-3">
                <Sun size={16} style={{ color:'#5a8a6a' }}/>
                <p className="text-xs font-black" style={{ color:'#5a8a6a' }}>Guten Morgen · Tagesbriefing</p>
                {briefingLoading && <Loader size={12} className="animate-spin ml-auto" style={{ color:'var(--text-3)' }}/>}
              </div>
              {briefingLoading && !morningBriefing && <p className="text-xs" style={{ color:'var(--text-3)' }}>Analysiere gestrige Daten…</p>}
              {morningBriefing && (
                <>
                  <p className="text-sm font-semibold mb-3 leading-relaxed" style={{ color:'var(--text-1)' }}>{morningBriefing.greeting}</p>
                  <div className="space-y-2.5">
                    {morningBriefing.items.map((item, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <span className="text-xl flex-shrink-0 mt-0.5"><Glyph e={item.emoji} /></span>
                        <div style={{ minWidth:0 }}>
                          <p className="text-xs font-black" style={{ color:'var(--text-1)' }}>{item.title}</p>
                          <p className="text-xs mt-0.5 leading-relaxed" style={{ color:'var(--text-2)' }}>{item.text}</p>
                          <p className="text-xs mt-0.5 font-semibold" style={{ color:'rgba(176,138,74,0.7)' }}>Quelle: {item.source}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  {morningBriefing.supplementTip && (
                    <div className="mt-3 pt-3" style={{ borderTop:'1px solid rgba(90,138,106,0.08)' }}>
                      <p className="text-xs" style={{ color:'var(--text-3)' }}>{morningBriefing.supplementTip}</p>
                    </div>
                  )}
                  {morningBriefing.todayFocus && (
                    <div className="mt-2 rounded-2xl px-3 py-2" style={{ background:'rgba(176,138,74,0.1)', border:'1px solid rgba(176,138,74,0.2)' }}>
                      <p className="text-xs font-black" style={{ color:'#5a8a6a' }}>Fokus heute: {morningBriefing.todayFocus}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {medTargets && profile && (
            <div className="glass p-4">
              <p className="label mb-3">Deine Zielwerte (DGE 2023 · ISSN)</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label:'Protein',       value:`${medTargets.proteinMin}–${medTargets.proteinMax}g`, sub:'ISSN 2017', color:'#5a8a6a' },
                  { label:'Wasser',        value:`${(medTargets.waterTarget/1000).toFixed(1)}L`,       sub:'DGE 2023', color:'#6886a3' },
                  { label:'Ballaststoffe', value:`${medTargets.fiberTarget}g`,                         sub:'DGE 2023', color:'#8b7cb0' },
                  { label:'Max. Zucker',   value:`${medTargets.maxSugar}g`,                            sub:'WHO 2023', color:'#b5655a' },
                ].map((t) => (
                  <div key={t.label} className="rounded-2xl p-3" style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(90,138,106,0.08)' }}>
                    <p className="text-xs font-bold" style={{ color:t.color }}>{t.value}</p>
                    <p className="text-xs" style={{ color:'var(--text-1)' }}>{t.label}</p>
                    <p style={{ fontSize:10, color:'var(--text-3)' }}>{t.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="glass p-5" style={{ background:'rgba(90,138,106,0.05)', borderColor:'rgba(90,138,106,0.18)' }}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                style={{ background:'rgba(90,138,106,0.1)', border:'1px solid rgba(90,138,106,0.18)' }}><Brain size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
              <div>
                <p className="font-black" style={{ color:'var(--text-1)' }}>7-Tage-Analyse</p>
                <p className="text-xs" style={{ color:'var(--text-3)' }}>Muster · Wochentage · Sport-Essen-Zusammenhang</p>
              </div>
            </div>
            <button onClick={runCoachAnalysis} disabled={coachLoading||!apiKey}
              className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight:50 }}>
              {coachLoading
                ? <><Loader size={16} className="animate-spin"/>Analysiere…</>
                : <><TrendingUp size={16}/>{coachReport?'Neu analysieren':'Jetzt analysieren'}</>}
            </button>
            {!apiKey && <p className="text-xs mt-2 text-center" style={{ color:'#b5655a' }}>API Key fehlt → Profil → API Keys</p>}
          </div>

          {coachReport && (
            <>
              <div className="glass p-4">
                <p className="text-sm leading-relaxed" style={{ color:'var(--text-1)' }}>{coachReport.greeting}</p>
              </div>
              <div className="glass p-4 flex items-center gap-4">
                <div className="flex-shrink-0 relative w-16 h-16">
                  <svg width="64" height="64" style={{ transform:'rotate(-90deg)' }}>
                    <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(90,138,106,0.08)" strokeWidth="8"/>
                    <circle cx="32" cy="32" r="26" fill="none" stroke="#b08a4a" strokeWidth="8"
                      strokeDasharray={`${2*Math.PI*26*coachReport.weeklyScore/100} ${2*Math.PI*26}`} strokeLinecap="round"/>
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-black" style={{ color:'var(--gold)' }}>{coachReport.weeklyScore}</span>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>Wochen-Score</p>
                  <p className="text-xs mt-0.5" style={{ color:'var(--text-2)' }}>{coachReport.weekSummary}</p>
                </div>
              </div>
              <p className="label px-1">Insights dieser Woche</p>
              <div className="space-y-2">
                {coachReport.insights.map((ins, i) => (
                  <div key={i} className="glass p-4 flex items-start gap-3"
                    style={{ background:INSIGHT_COLORS[ins.type], borderColor:INSIGHT_BORDERS[ins.type] }}>
                    <span className="text-2xl flex-shrink-0 mt-0.5"><Glyph e={ins.emoji} /></span>
                    <div style={{ minWidth:0 }}>
                      <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>{ins.title}</p>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color:'var(--text-2)' }}>{ins.description}</p>
                    </div>
                  </div>
                ))}
              </div>
              {coachReport.patterns?.length > 0 && (
                <>
                  <p className="label px-1">Erkannte Verhaltensmuster</p>
                  <div className="space-y-2">
                    {coachReport.patterns.map((p, i) => (
                      <div key={i} className="glass p-4 flex items-start gap-3"
                        style={{ background:'rgba(139,124,176,0.08)', borderColor:'rgba(139,124,176,0.2)' }}>
                        <span className="text-2xl flex-shrink-0 mt-0.5"><Glyph e={p.emoji} /></span>
                        <div style={{ minWidth:0 }}>
                          <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>{p.title}</p>
                          <p className="text-xs mt-1 leading-relaxed" style={{ color:'var(--text-2)' }}>{p.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {coachReport.weeklyChallenge && (
                <div className="glass p-4 flex items-start gap-3"
                  style={{ background:'rgba(90,138,106,0.06)', borderColor:'rgba(90,138,106,0.25)' }}>
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
                    style={{ background:'rgba(90,138,106,0.15)', border:'1px solid rgba(90,138,106,0.18)' }}>
                    <Zap size={18} style={{ color:'#5a8a6a' }}/>
                  </div>
                  <div style={{ minWidth:0 }}>
                    <p className="text-sm font-black" style={{ color:'var(--gold)' }}>Deine Challenge</p>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color:'var(--text-1)' }}>{coachReport.weeklyChallenge}</p>
                  </div>
                </div>
              )}
              <div className="glass p-4" style={{ background:'rgba(104,134,163,0.08)', borderColor:'rgba(104,134,163,0.2)' }}>
                <p className="label mb-1.5">Fokus nächste Woche</p>
                <p className="text-sm" style={{ color:'var(--text-1)' }}>{coachReport.focus}</p>
              </div>
              <button onClick={() => setTab('kalo')} className="glass glass-press w-full p-4 flex items-center gap-3 text-left">
                <span className="text-xl flex-shrink-0"><MessageCircle size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></span>
                <div className="flex-1" style={{ minWidth:0 }}>
                  <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>Kalo direkt fragen</p>
                  <p className="text-xs" style={{ color:'var(--text-3)' }}>Weitere Fragen im Chat stellen</p>
                </div>
                <ChevronRight size={15} style={{ color:'var(--text-3)', flexShrink:0 }}/>
              </button>
            </>
          )}

          {!coachReport && !coachLoading && (
            <div className="glass p-8 text-center">
              <p className="text-3xl mb-2"><Search size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></p>
              <p className="text-sm font-bold mb-1" style={{ color:'var(--text-1)' }}>Noch keine Analyse</p>
              <p className="text-xs" style={{ color:'var(--text-3)' }}>Tippe auf „Jetzt analysieren" um deine Daten auszuwerten</p>
            </div>
          )}

          {/* ── Trainingsplan ── */}
          <div className="glass p-5" style={{ background:'rgba(104,134,163,0.05)', borderColor:'rgba(104,134,163,0.18)' }}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                style={{ background:'rgba(104,134,163,0.1)', border:'1px solid rgba(104,134,163,0.18)' }}><Dumbbell size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
              <div>
                <p className="font-black" style={{ color:'var(--text-1)' }}>Dein Trainingsplan</p>
                <p className="text-xs" style={{ color:'var(--text-3)' }}>7 Tage · personalisiert · Recovery-basiert</p>
              </div>
            </div>
            <button onClick={genTrainingPlan} disabled={trainingLoading||!apiKey||!profile}
              className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight:50 }}>
              {trainingLoading
                ? <><Loader size={16} className="animate-spin"/>Generiere Plan…</>
                : <><Zap size={16}/>{trainingPlan?'Neu generieren':'Trainingsplan erstellen'}</>}
            </button>
            {!apiKey && <p className="text-xs mt-2 text-center" style={{ color:'#b5655a' }}>API Key fehlt → Profil → API Keys</p>}
            {trainingPlan && (
              <div className="mt-3 rounded-2xl p-3" style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(104,134,163,0.1)' }}>
                <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color:'var(--text-1)' }}>{trainingPlan}</p>
              </div>
            )}
          </div>

          {/* ── Ernährungsplan ── */}
          <div className="glass p-5" style={{ background:'rgba(176,138,74,0.05)', borderColor:'rgba(176,138,74,0.18)' }}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                style={{ background:'rgba(176,138,74,0.1)', border:'1px solid rgba(176,138,74,0.18)' }}><Utensils size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
              <div>
                <p className="font-black" style={{ color:'var(--text-1)' }}>Dein Ernährungsplan</p>
                <p className="text-xs" style={{ color:'var(--text-3)' }}>7 Tage · Kalorien & Protein-optimiert</p>
              </div>
            </div>
            <button onClick={genNutritionPlan} disabled={nutritionLoading||!apiKey||!profile}
              className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight:50 }}>
              {nutritionLoading
                ? <><Loader size={16} className="animate-spin"/>Generiere Plan…</>
                : <><Sparkles size={16}/>{nutritionPlan?'Neu generieren':'Ernährungsplan erstellen'}</>}
            </button>
            {nutritionPlan && (
              <div className="mt-3 rounded-2xl p-3" style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(176,138,74,0.1)' }}>
                <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color:'var(--text-1)' }}>{nutritionPlan}</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ── Wochenbericht ── */}
      {tab==='report' && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 space-y-3 scroll-pb">
          <div className="glass p-5" style={{ background:'rgba(90,138,106,0.05)', borderColor:'rgba(90,138,106,0.18)' }}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                style={{ background:'rgba(90,138,106,0.1)', border:'1px solid rgba(90,138,106,0.18)' }}><ChartColumn size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
              <div>
                <p className="font-black" style={{ color:'var(--text-1)' }}>Kalo's Wochenbericht</p>
                <p className="text-xs" style={{ color:'var(--text-3)' }}>Persönliche Auswertung der letzten 7 Tage</p>
              </div>
            </div>
            <button onClick={genReport} disabled={reportLoading||!apiKey}
              className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight:50 }}>
              {reportLoading
                ? <><Loader size={16} className="animate-spin"/>Kalo schreibt deinen Bericht…</>
                : <><Sparkles size={16}/>{weeklyReport?'Neu generieren':'Wochenbericht erstellen'}</>}
            </button>
            {!apiKey && <p className="text-xs mt-2 text-center" style={{ color:'#b5655a' }}>API Key fehlt</p>}
          </div>

          {weeklyReport && (
            <div className="glass p-5">
              <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color:'var(--text-1)' }}>{weeklyReport}</p>
            </div>
          )}

          {!weeklyReport && !reportLoading && (
            <div className="glass p-8 text-center">
              <p className="text-3xl mb-2"><NotebookPen size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></p>
              <p className="text-sm font-bold mb-1" style={{ color:'var(--text-1)' }}>Kein Bericht vorhanden</p>
              <p className="text-xs" style={{ color:'var(--text-3)' }}>Kalo wertet deine letzten 7 Tage aus und gibt dir persönliches Feedback – abgestimmt auf das, was er über dich gelernt hat.</p>
            </div>
          )}

          {(userPersonality.favoriteFoods.length > 0 || userPersonality.weaknesses.length > 0 || userPersonality.successPatterns.length > 0) && (
            <div className="glass p-4">
              <p className="label mb-3">Was Kalo über dich gelernt hat</p>
              <div className="space-y-3">
                {userPersonality.favoriteFoods.length > 0 && (
                  <div>
                    <p className="text-xs font-bold mb-1" style={{ color:'#5a8a6a' }}>Lieblingsessen</p>
                    <p className="text-sm" style={{ color:'var(--text-2)' }}>{userPersonality.favoriteFoods.join(', ')}</p>
                  </div>
                )}
                {userPersonality.weaknesses.length > 0 && (
                  <div>
                    <p className="text-xs font-bold mb-1" style={{ color:'#b08a4a' }}>Bereiche zum Arbeiten</p>
                    <p className="text-sm" style={{ color:'var(--text-2)' }}>{userPersonality.weaknesses.join(', ')}</p>
                  </div>
                )}
                {userPersonality.successPatterns.length > 0 && (
                  <div>
                    <p className="text-xs font-bold mb-1" style={{ color:'#6886a3' }}>Was dir hilft</p>
                    <p className="text-sm" style={{ color:'var(--text-2)' }}>{userPersonality.successPatterns.join(', ')}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Insights: Körper-Fingerprint, Korrelationen, Wochentage ── */}
      {tab==='insights' && (() => {
        const energyPlan = generateEnergyPlan(whoopData)
        const muscles    = getMuscleRecovery(allActivities)
        const patterns   = getWeekdayPatterns(allFoodLogs, allActivities, 30)

        const buildInsightData = () => {
          const last30 = getLast30Days()
          const lines: string[] = ['=== 30-Tage Daten für Körper-Fingerprint ===']
          const foodByDate: Record<string, string> = {}
          last30.forEach((date) => {
            const foods = allFoodLogs.filter((l) => l.date === date)
            if (!foods.length) return
            const cals  = Math.round(foods.reduce((s, f) => s + (f.macros?.calories ?? 0), 0))
            const prot  = Math.round(foods.reduce((s, f) => s + (f.macros?.protein  ?? 0), 0))
            const names = foods.slice(0, 5).map((f) => f.foodItem.name).join(', ')
            const acts  = allActivities.filter((l) => l.date === date).map((a) => a.sport.name).join(', ')
            const dow   = getDayName(date)
            foodByDate[date] = `${dow} (${date}): ${cals} kcal, ${prot}g P${acts ? `, Sport: ${acts}` : ''}${names ? `, Essen: ${names}` : ''}`
          })
          lines.push(...Object.values(foodByDate))
          if (whoopData) {
            lines.push(`\nAktuell: Recovery ${whoopData.recovery}%, HRV ${whoopData.hrv}ms, Schlaf ${whoopData.sleepDuration ?? '?'}h, Strain ${whoopData.strain ?? '?'}`)
          }
          if (whoopHistory.length) {
            lines.push('\nWhoop-Verlauf (7 Tage):')
            whoopHistory.forEach((h) => {
              lines.push(`  ${h.date}: Recovery ${h.recovery}%, Schlaf ${h.sleepDuration}h, Strain ${h.strain}`)
            })
          }
          lines.push(`\nProfil: ${profile?.name}, Ziel: ${profile?.goal}, Gewicht: ${profile?.weight}kg`)
          return lines.join('\n')
        }

        const runCorrelation = async () => {
          if (!apiKey) { toast.error('API Key fehlt → Profil → API Keys'); return }
          setCorrLoading(true)
          try { setCorrText(await analyzeCorrelations(buildInsightData(), apiKey)) }
          catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration: 5000 }) }
          setCorrLoading(false)
        }

        const runFingerprint = async () => {
          if (!apiKey) { toast.error('API Key fehlt → Profil → API Keys'); return }
          setFpLoading(true)
          try { setFingerprint(await generateBodyFingerprint(buildInsightData(), profile?.name ?? 'Nutzer', apiKey)) }
          catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler', { duration: 5000 }) }
          setFpLoading(false)
        }

        const maxCals = Math.max(...patterns.map((p) => p.avgCalories), 1)
        const ready   = muscles.filter((m) => m.ready)
        const notReady = muscles.filter((m) => !m.ready)

        return (
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 space-y-3 scroll-pb">

            {/* Energy Plan */}
            <div className="glass p-4">
              <p className="label mb-3">Dein Energie-Plan heute</p>
              {energyPlan.map((block) => {
                const now = new Date()
                const [startH] = block.time.split('–').map(Number)
                const isCurrent = now.getHours() >= startH && now.getHours() < startH + 2
                return (
                  <div key={block.time} className="flex items-start gap-3 mb-2.5">
                    <span className="text-lg flex-shrink-0"><Glyph e={block.icon} /></span>
                    <div className="flex-1" style={{ minWidth: 0 }}>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold tabular-nums" style={{ color: block.color }}>{block.time}</span>
                        {isCurrent && <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold"
                          style={{ background: `${block.color}22`, color: block.color }}>Jetzt</span>}
                      </div>
                      <p className="text-xs font-semibold" style={{ color: isCurrent ? 'var(--text-1)' : 'var(--text-2)' }}>{block.label}</p>
                      {block.tip && <p className="text-[10px]" style={{ color: 'var(--text-3)' }}>{block.tip}</p>}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Muscle Tracker */}
            {muscles.length > 0 && (
              <div className="glass p-4">
                <p className="label mb-3">Muskel-Regeneration</p>
                {notReady.length > 0 && notReady.map((m) => (
                  <div key={m.name} className="mb-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-2)' }}>{m.name}</span>
                      <span className="text-xs font-bold" style={{ color: m.pctRecovered >= 75 ? '#b08a4a' : '#b5655a' }}>{m.pctRecovered}%</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#f8faf8' }}>
                      <div className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${m.pctRecovered}%`, background: m.pctRecovered >= 75 ? '#b08a4a' : '#b5655a' }} />
                    </div>
                  </div>
                ))}
                {ready.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {ready.map((m) => (
                      <span key={m.name} className="text-xs px-2.5 py-1 rounded-full font-bold"
                        style={{ background: 'rgba(90,138,106,0.12)', color: '#5a8a6a', border: '1px solid rgba(90,138,106,0.2)' }}>
                        {m.name} bereit
                      </span>
                    ))}
                  </div>
                )}
                {notReady.length > 0 && (
                  <p className="text-[10px] mt-2" style={{ color: 'var(--text-3)' }}>
                    Heute trainieren: {ready.map((m) => m.name).join(', ') || 'Ruhetag empfohlen'}
                  </p>
                )}
              </div>
            )}

            {/* Wochentag-Muster */}
            {patterns.some((p) => p.entries > 0) && (
              <div className="glass p-4">
                <p className="label mb-3">Dein Wochentag-Rhythmus</p>
                <div className="flex items-end gap-1" style={{ height: 72 }}>
                  {patterns.map((p) => {
                    const barH = p.avgCalories > 0 ? Math.max(6, (p.avgCalories / maxCals) * 56) : 0
                    const isHighCal = p.avgCalories > (allFoodLogs.length > 0 ? maxCals * 0.9 : 0)
                    return (
                      <div key={p.day} className="flex-1 flex flex-col items-center gap-1">
                        <div className="w-full rounded-t-lg"
                          style={{ height: barH > 0 ? barH : 4, background: isHighCal ? '#b5655a' : p.workoutDays > 0 ? '#5a8a6a' : '#6886a3', opacity: p.entries > 0 ? 1 : 0.2 }} />
                        <span className="text-[9px] font-semibold" style={{ color: 'var(--text-3)' }}>{p.short}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="flex gap-3 mt-2">
                  <span className="text-[10px]" style={{ color: '#5a8a6a' }}>Sport-Tag</span>
                  <span className="text-[10px]" style={{ color: '#b5655a' }}>Höchste Kalorien</span>
                </div>
                {patterns.filter((p) => p.entries > 0).length > 0 && (() => {
                  const high = patterns.reduce((a, b) => (b.avgCalories > a.avgCalories && b.entries > 0) ? b : a)
                  const low  = patterns.reduce((a, b) => (b.avgCalories < a.avgCalories && a.avgCalories > 0 && b.entries > 0) ? b : a)
                  return (
                    <div className="space-y-1 mt-3">
                      {high.avgCalories > 0 && <p className="text-xs" style={{ color: 'var(--text-2)' }}>Meiste Kalorien: <span style={{ color: '#b08a4a', fontWeight: 700 }}>{high.day}</span> (⌀ {high.avgCalories} kcal)</p>}
                      {low.avgCalories > 0 && <p className="text-xs" style={{ color: 'var(--text-2)' }}>Wenigste Kalorien: <span style={{ color: '#5a8a6a', fontWeight: 700 }}>{low.day}</span> (⌀ {low.avgCalories} kcal)</p>}
                    </div>
                  )
                })()}
              </div>
            )}

            {/* Korrelations-Analyse */}
            <div className="glass p-5" style={{ background: 'rgba(90,138,106,0.05)', borderColor: 'rgba(90,138,106,0.18)' }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                  style={{ background: 'rgba(90,138,106,0.1)', border: '1px solid rgba(90,138,106,0.18)' }}><Microscope size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
                <div>
                  <p className="font-black" style={{ color: 'var(--text-1)' }}>Korrelations-Analyse</p>
                  <p className="text-xs" style={{ color: 'var(--text-3)' }}>Lebensmittel · Schlaf · Wochentage · Recovery</p>
                </div>
              </div>
              <button onClick={runCorrelation} disabled={corrLoading || !apiKey}
                className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight: 50 }}>
                {corrLoading
                  ? <><Loader size={16} className="animate-spin" />Analysiere Muster…</>
                  : <><TrendingUp size={16} />{corrText ? 'Neu analysieren' : 'Korrelationen finden'}</>}
              </button>
              {!apiKey && <p className="text-xs mt-2 text-center" style={{ color: '#b5655a' }}>API Key fehlt → Profil → API Keys</p>}
              {corrText && (
                <div className="mt-3 rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-1)' }}>{corrText}</p>
                </div>
              )}
            </div>

            {/* Körper-Fingerprint */}
            <div className="glass p-5" style={{ background: 'rgba(139,124,176,0.05)', borderColor: 'rgba(139,124,176,0.18)' }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-3xl flex-shrink-0"
                  style={{ background: 'rgba(139,124,176,0.1)', border: '1px solid rgba(139,124,176,0.18)' }}><Trophy size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
                <div>
                  <p className="font-black" style={{ color: 'var(--text-1)' }}>Dein Körper-Fingerprint</p>
                  <p className="text-xs" style={{ color: 'var(--text-3)' }}>Personalisierte Erkenntnisse nach 30+ Tagen</p>
                </div>
              </div>
              <button onClick={runFingerprint} disabled={fpLoading || !apiKey}
                className="btn-gold w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-40" style={{ minHeight: 50 }}>
                {fpLoading
                  ? <><Loader size={16} className="animate-spin" />Analysiere…</>
                  : <><Sparkles size={16} />{fingerprint ? 'Neu analysieren' : 'Fingerprint erstellen'}</>}
              </button>
              {fingerprint && (
                <div className="mt-3 space-y-2">
                  {[
                    { label: 'Optimaler Schlaf',   value: fingerprint.optimalSleep,   color: '#8b7cb0' },
                    { label: 'Bester Trainingstag', value: fingerprint.bestTrainingDay, color: '#5a8a6a' },
                    { label: 'Optimale Kalorien',   value: fingerprint.optimalCalories > 0 ? `${fingerprint.optimalCalories} kcal/Tag` : '–', color: '#b08a4a' },
                    { label: 'Protein-Bedarf',       value: fingerprint.proteinNeeds,   color: '#6886a3' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between rounded-2xl px-3 py-2"
                      style={{ background: 'rgba(255,255,255,0.03)' }}>
                      <span className="text-xs" style={{ color: 'var(--text-2)' }}>{row.label}</span>
                      <span className="text-xs font-bold" style={{ color: row.color }}>{row.value}</span>
                    </div>
                  ))}
                  {fingerprint.topRecoveryFoods.length > 0 && (
                    <div className="rounded-2xl p-3" style={{ background: 'rgba(90,138,106,0.07)', border: '1px solid rgba(90,138,106,0.15)' }}>
                      <p className="text-xs font-black mb-2" style={{ color: '#5a8a6a' }}>Top Recovery-Lebensmittel</p>
                      <div className="flex flex-wrap gap-1.5">
                        {fingerprint.topRecoveryFoods.map((f) => (
                          <span key={f} className="text-xs px-2 py-0.5 rounded-full"
                            style={{ background: 'rgba(90,138,106,0.12)', color: '#5a8a6a' }}>{f}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {fingerprint.worstRecoveryFoods.length > 0 && (
                    <div className="rounded-2xl p-3" style={{ background: 'rgba(181,101,90,0.07)', border: '1px solid rgba(181,101,90,0.12)' }}>
                      <p className="text-xs font-black mb-2" style={{ color: '#b5655a' }}>Schlechteste Recovery-Lebensmittel</p>
                      <div className="flex flex-wrap gap-1.5">
                        {fingerprint.worstRecoveryFoods.map((f) => (
                          <span key={f} className="text-xs px-2 py-0.5 rounded-full"
                            style={{ background: 'rgba(181,101,90,0.1)', color: '#b5655a' }}>{f}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {fingerprint.observations.length > 0 && (
                    <div className="rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
                      <p className="text-xs font-black mb-2" style={{ color: 'var(--text-3)' }}>Beobachtungen</p>
                      {fingerprint.observations.map((obs, i) => (
                        <p key={i} className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-2)' }}>• {obs}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        )
      })()}

      {/* ── Fridge ── */}
      {tab==='fridge' && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 space-y-3 scroll-pb">
          {fridgeStep==='scan' && (
            <>
              <div className="glass p-4" style={{ background:'rgba(104,134,163,0.06)', borderColor:'rgba(104,134,163,0.15)' }}>
                <p className="text-sm font-bold mb-2" style={{ color:'var(--text-1)' }}>Wie funktioniert's:</p>
                <ol className="text-sm space-y-1" style={{ color:'var(--text-2)' }}>
                  <li>1. Foto vom geöffneten Kühlschrank</li>
                  <li>2. KI erkennt automatisch alle Produkte</li>
                  <li>3. Rezept vorschlagen oder Einkaufsliste</li>
                </ol>
              </div>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFridgePhoto(e.target.files[0])}/>
              <button onClick={() => fileRef.current?.click()} disabled={fridgeLoading}
                className="w-full py-10 rounded-3xl flex flex-col items-center gap-3 glass-press disabled:opacity-50"
                style={{ border:'2px dashed rgba(104,134,163,0.3)', background:'rgba(104,134,163,0.04)' }}>
                {fridgeLoading
                  ? <><Loader size={32} className="animate-spin" style={{ color:'#6886a3' }}/><span style={{ color:'var(--text-2)' }}>KI analysiert…</span></>
                  : <><Refrigerator size={40} style={{ color:'#6886a3' }}/><span className="font-bold" style={{ color:'var(--text-1)' }}>Kühlschrank fotografieren</span></>}
              </button>
              {!apiKey && <p className="text-center text-xs" style={{ color:'#b5655a' }}>API Key fehlt</p>}
            </>
          )}
          {fridgeStep==='choose' && (
            <>
              {fridgePreview && <img src={fridgePreview} alt="" className="w-full h-40 object-cover rounded-2xl"/>}
              <div className="glass p-4">
                <p className="label mb-3">Erkannte Zutaten ({fridgeIngredients.length})</p>
                <div className="flex flex-wrap gap-2">
                  {fridgeIngredients.map((ing, i) => (
                    <span key={i} className="rounded-2xl px-3 py-1 text-sm font-medium"
                      style={{ background:'rgba(104,134,163,0.1)', border:'1px solid rgba(104,134,163,0.2)', color:'#6886a3' }}>{ing}</span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {([
                  { type:'recipe' as const, icon:'🍳', label:'Rezept vorschlagen' },
                  { type:'shopping' as const, icon:'🛒', label:'Einkaufsliste' },
                ]).map((opt) => (
                  <button key={opt.type} onClick={() => handleFridgeAction(opt.type)} disabled={fridgeLoading}
                    className="glass glass-press p-5 text-center disabled:opacity-50">
                    <p className="text-3xl mb-2"><Glyph e={opt.icon} size={28} /></p>
                    <p className="font-bold text-sm" style={{ color:'var(--text-1)' }}>{opt.label}</p>
                  </button>
                ))}
              </div>
              {fridgeLoading && <p className="text-center text-sm flex items-center justify-center gap-2" style={{ color:'var(--text-3)' }}><Loader size={14} className="animate-spin"/>KI denkt nach…</p>}
              <button onClick={() => { setFridgeStep('scan'); setFridgePreview(null); setFridgeIngredients([]) }}
                className="w-full text-sm glass-press py-2" style={{ color:'var(--text-3)' }}>Neu starten</button>
            </>
          )}
          {fridgeStep==='result' && (
            <>
              <div className="glass p-4">
                <p className="label mb-3">{fridgeType==='recipe'?'Rezeptvorschläge':'Einkaufsliste'}</p>
                <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed" style={{ color:'var(--text-2)' }}>{fridgeResult}</pre>
              </div>
              <button onClick={() => { setFridgeStep('scan'); setFridgePreview(null); setFridgeIngredients([]); setFridgeResult('') }}
                className="btn-gold w-full py-4 text-sm" style={{ minHeight:50 }}>Neuer Scan</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
