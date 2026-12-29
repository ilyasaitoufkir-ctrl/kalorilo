import { useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Search, Camera, Trash2, X, ScanLine, Plus, ArrowLeft, Mic, Loader, BookOpen, CircleCheck, CircleX } from 'lucide-react'
import { useStore } from '../store/useStore'
import Glyph from './Glyph'
import { ALL_FOODS, FOOD_CATEGORIES, BRANDED_PRODUCTS, calculateMacros } from '../data/foodDatabase'
import { formatDate, getMacroTargets, uid } from '../utils/calculations'
import { useSwipeBack } from '../hooks/useSwipeBack'
import { fetchByBarcode, searchUSDA, getAINutrients } from '../utils/api'

import VoiceInput from './VoiceInput'
import { lazy, Suspense } from 'react'
const BarcodeScanner = lazy(() => import('./BarcodeScanner'))
import PhotoFoodScanner from './PhotoFoodScanner'
import { useProductSearch } from '../hooks/useProductSearch'
import RecentScanList from './RecentScanList'
import type { FoodItem, MealType, RecentScan, ScannedMealItem } from '../types'
import toast from 'react-hot-toast'
import MenuScanner from './MenuScanner'

const today = formatDate()

const MEALS: { id: MealType; emoji: string; label: string }[] = [
  { id: 'breakfast', emoji: '🌅', label: 'Frühstück'   },
  { id: 'lunch',     emoji: '☀️', label: 'Mittagessen' },
  { id: 'dinner',    emoji: '🌙', label: 'Abendessen'  },
  { id: 'snack',     emoji: '🍎', label: 'Snack'       },
]


type SheetView = 'main'|'search'|'barcode'|'manual'|'voice'|'recent'|'meal'

// ── Add Sheet ──────────────────────────────────────────────────────────────
export function AddSheet({ mealType: initialMeal, chooseMeal = false, onClose }: { mealType: MealType; chooseMeal?: boolean; onClose: () => void }) {
  const [mealType, setMealType] = useState(initialMeal)
  const [view, setView]         = useState<SheetView>('main')
  const [pickedMeal, setPickedMeal] = useState<{ name: string; items: ScannedMealItem[] }|null>(null)
  const [portion, setPortion]   = useState(1)
  const [query, setQuery]       = useState('')
  const [selected, setSelected] = useState<FoodItem|null>(null)
  const [amount, setAmount]     = useState('100')
  const [loading, setLoading]   = useState(false)
  const [showPhotoScanner, setShowPhotoScanner] = useState(false)
  const [barcodeVal, setBarcodeVal]       = useState('')
  const [barcodeStatus, setBarcodeStatus] = useState<'idle'|'found'|'notfound'>('idle')
  const [productNameSuggestion, setProductNameSuggestion] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const [showCameraScanner, setShowCameraScanner] = useState(false)
  const [manualForm, setManualForm] = useState({ name:'', cal:'', protein:'', fat:'', carbs:'' })
  const [activeCategory, setActiveCategory] = useState(BRANDED_PRODUCTS[0].category)
  const addFoodLog = useStore((s) => s.addFoodLog)
  const recentScans    = useStore((s) => s.recentScans)
  const saveRecentScan = useStore((s) => s.saveRecentScan)
  const apiKeys    = useStore((s) => s.apiKeys)


  const search = useProductSearch(query)
  const pick = (f: FoodItem) => { setSelected(f); setAmount(String(f.serving??100)) }

  const saveProduct = (food: FoodItem, barcode?: string) => {
    saveRecentScan({ kind:'product', key:`p-${food.id}`, name:food.name, barcode, food, amount:food.serving??100, scannedAt:Date.now() })
  }

  const pickRecent = (scan: RecentScan) => {
    if (scan.kind === 'product') {
      setSelected(scan.food); setAmount(String(scan.amount)); setView('search')
    } else {
      setPickedMeal(scan); setPortion(1); setView('meal')
    }
  }

  const logMealItems = (items: ScannedMealItem[]) => items.forEach((item) => {
    const m = { calories: item.calories, protein: item.protein, fat: item.fat, carbs: item.carbs, fiber: 0 }
    addFoodLog({ id: uid(), date: today, mealType, foodItem: { id: uid(), name: item.name, category: 'KI-Schätzung', macros: m }, amount: item.amount, macros: m, timestamp: Date.now(), aiEstimated: true })
  })

  const portionItems = (pickedMeal?.items ?? []).map((i) => ({
    ...i,
    amount:   Math.round(i.amount * portion * 10) / 10,
    calories: Math.round(i.calories * portion),
    protein:  Math.round(i.protein * portion * 10) / 10,
    fat:      Math.round(i.fat * portion * 10) / 10,
    carbs:    Math.round(i.carbs * portion * 10) / 10,
  }))

  const addPickedMeal = () => {
    if (!pickedMeal) return
    logMealItems(portionItems)
    toast.success(`${pickedMeal.name} hinzugefügt!`)
    onClose()
  }

  // Schon gescannte Produkte kommen ohne Internet aus der Liste
  const lookupBarcode = async (code: string): Promise<boolean> => {
    const saved = recentScans.find((r) => r.kind === 'product' && r.barcode === code)
    if (saved?.kind === 'product') {
      setSelected(saved.food); setAmount(String(saved.amount))
      saveRecentScan({ ...saved, scannedAt: Date.now() })
      return true
    }
    const f = (await fetchByBarcode(code)) ?? (await searchUSDA(code))
    if (!f) return false
    pick(f)
    saveProduct(f, code)
    return true
  }

  const macro = selected ? calculateMacros(selected, parseFloat(amount)||100) : null

  const addSelected = () => {
    if (!selected||!macro) return
    addFoodLog({ id:uid(), date:today, mealType, foodItem:selected, amount:parseFloat(amount)||100, macros:macro, timestamp:Date.now() })
    // Gescannte Produkte merken sich die zuletzt genutzte Menge
    const scan = recentScans.find((r) => r.key === `p-${selected.id}`)
    if (scan?.kind === 'product') saveRecentScan({ ...scan, amount:parseFloat(amount)||100, scannedAt:Date.now() })
    toast.success(`${selected.name} hinzugefügt!`)
    onClose()
  }

  const handleBarcode = async () => {
    if (!barcodeVal) return
    setLoading(true)
    setBarcodeStatus('idle')
    setSelected(null)
    const found = await lookupBarcode(barcodeVal)
    setLoading(false)
    setBarcodeStatus(found ? 'found' : 'notfound')
  }

  // Called when ZXing camera scanner detects a barcode
  const handleCameraScan = async (code: string) => {
    setShowCameraScanner(false)
    setBarcodeVal(code)
    setBarcodeStatus('idle')
    setLoading(true)
    toast.loading(`Suche Produkt ${code}…`, { id: 'barcode-lookup' })
    setSelected(null)
    const found = await lookupBarcode(code)
    setLoading(false)
    toast.dismiss('barcode-lookup')
    if (found) {
      setBarcodeStatus('found')
      setView('barcode')     // show the result view
    } else {
      setBarcodeStatus('notfound')
      setView('barcode')
      toast.error('Produkt nicht gefunden – manuell eingeben?')
    }
  }

  const estimateWithAI = async (name: string) => {
    if (!name || !apiKeys.anthropic) return
    setLoading(true)
    try {
      const nutrients = await getAINutrients(name, apiKeys.anthropic)
      if (nutrients?.calories !== undefined) {
        const food: FoodItem = {
          id: uid(), name, category: 'KI-Schätzung',
          macros: nutrients, serving: 100,
        }
        pick(food)
        saveProduct(food, barcodeVal || undefined)
        setBarcodeStatus('found')
        toast.success(`KI-Schätzung für „${name}“ geladen`)
      } else {
        toast.error('KI konnte keine Nährwerte finden')
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Fehler') }
    setLoading(false)
  }

  const handlePhotoScannerConfirm = (items: ScannedMealItem[], description: string) => {
    logMealItems(items)
    saveRecentScan({ kind:'meal', key:`m-${description.trim().toLowerCase()}`, name:description, items, scannedAt:Date.now() })
    toast.success(`${items.length} Zutaten aus „${description}" gespeichert!`)
    onClose()
  }

  const saveManual = () => {
    if (!manualForm.name||!manualForm.cal) { toast.error('Name und Kalorien erforderlich'); return }
    const m = { calories:parseInt(manualForm.cal), protein:parseFloat(manualForm.protein)||0, fat:parseFloat(manualForm.fat)||0, carbs:parseFloat(manualForm.carbs)||0 }
    addFoodLog({ id:uid(), date:today, mealType, foodItem:{ id:uid(), name:manualForm.name, category:'Manuell', macros:m }, amount:100, macros:m, timestamp:Date.now() })
    toast.success('Eingetragen!'); onClose()
  }

  const categoryFoods = ALL_FOODS.filter((f) => f.category === activeCategory)

  const inputStyle = { background:'rgba(255,255,255,0.05)', border:'1px solid rgba(90,138,106,0.1)', borderRadius: 16, color:'var(--text-1)', padding:'12px 16px', width:'100%', fontSize:14, fontWeight:600 } as const
  const btnStyle   = { minHeight: 50 } as const

  const stepBack = () => {
    // Von der Menge zurück zur Trefferliste, sonst zum Anfang
    if (!(view === 'search' && selected && query)) setView('main')
    setSelected(null); setPickedMeal(null)
  }
  const swipeRef = useSwipeBack({ kind: 'sheet', onBack: view === 'main' ? onClose : stepBack, onClose, inner: view !== 'main' })

  if (showMenu) return createPortal(<MenuScannerToday onClose={onClose} />, document.body)

  // Portal, sonst liegt die Navigation über den Buttons am unteren Rand
  return createPortal(
    <>
    {/* ── Camera Barcode Scanner overlay (lazy – loads @zxing only on demand) ── */}
    {showCameraScanner && (
      <Suspense fallback={null}>
        <BarcodeScanner
          onDetected={handleCameraScan}
          onClose={() => setShowCameraScanner(false)}
        />
      </Suspense>
    )}

    {/* ── Precise Photo Scanner overlay ── */}
    {showPhotoScanner && (
      <PhotoFoodScanner
        mealType={mealType}
        onConfirm={handlePhotoScannerConfirm}
        onClose={() => setShowPhotoScanner(false)}
      />
    )}

    <div ref={swipeRef} className="fixed inset-0 z-[110] flex items-end" onClick={onClose}>
      <div className="sheet-overlay absolute inset-0" />
      <div className="sheet-bg relative w-full max-w-[480px] mx-auto max-h-[93dvh] overflow-hidden flex flex-col anim-up"
        // Suche in fester Höhe: das Feld bleibt oben, über der Tastatur
        style={view === 'search' && !selected ? { height:'93dvh' } : undefined}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0"><div className="sheet-handle"/></div>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 pb-4 pt-1 flex-shrink-0">
          {view !== 'main' && (
            <button onClick={stepBack} aria-label="Zurück"
              className="glass-sm glass-press w-10 h-10 flex items-center justify-center flex-shrink-0">
              <ArrowLeft size={17} style={{ color:'var(--text-2)' }} />
            </button>
          )}
          <h2 className="flex-1 text-lg font-black" style={{ color:'var(--text-1)' }}>
            {{ main:'Essen hinzufügen', search:'Suchen', barcode:'Barcode', manual:'Manuell', voice:'Sprechen', recent:'Zuletzt gescannt', meal:'Portion wählen' }[view]}
          </h2>
          <button onClick={onClose} className="glass-sm glass-press w-10 h-10 flex items-center justify-center flex-shrink-0">
            <X size={17} style={{ color:'var(--text-2)' }} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden px-5 pt-1 space-y-3" style={{ paddingBottom:'calc(max(env(safe-area-inset-bottom),20px) + 48px)' }}>

          {/* Von der Startseite geöffnet: Mahlzeit ist nur geraten, daher änderbar */}
          {chooseMeal && (
            <div className="flex gap-1.5">
              {MEALS.map((m) => (
                <button key={m.id} onClick={() => setMealType(m.id)}
                  className="flex-1 py-2.5 rounded-2xl text-xs font-bold glass-press truncate"
                  style={mealType===m.id
                    ? { background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.25)', color:'var(--gold)' }
                    : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }
                  }>{m.label}</button>
              ))}
            </div>
          )}

          {/* Main view */}
          {view === 'main' && (
            <>
              <button onClick={() => setView('search')} className="glass-press w-full flex items-center gap-3 text-left"
                style={{ height:56, padding:'0 18px', borderRadius:18, background:'var(--bg)', color:'var(--text-2)', fontSize:16 }}>
                <Search size={20} strokeWidth={1.75} style={{ color:'var(--primary)' }} /> Was hast du gegessen?
              </button>

              <div className="grid grid-cols-4 gap-2">
                {[
                  { icon:ScanLine, label:'Scannen',  action:()=>setShowCameraScanner(true) },
                  { icon:Camera,   label:'Foto',     action:()=>setShowPhotoScanner(true) },
                  { icon:Mic,      label:'Sprechen', action:()=>setView('voice') },
                  { icon:BookOpen, label:'Karte',    action:()=>setShowMenu(true) },
                ].map(({ icon: Icon, label, action }) => (
                  <button key={label} onClick={action} className="glass-press flex flex-col items-center justify-center gap-2"
                    style={{ height:84, borderRadius:18, background:'var(--primary-light)', color:'var(--text-1)', fontSize:13, fontWeight:550 }}>
                    <Icon size={24} strokeWidth={1.6} style={{ color:'var(--primary)' }} />{label}
                  </button>
                ))}
              </div>

              {recentScans.length > 0 && (
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-2">
                    <p className="label">Zuletzt gescannt</p>
                    {recentScans.length > 4 && (
                      <button onClick={() => setView('recent')} className="glass-press text-sm font-semibold py-1" style={{ color:'var(--gold)' }}>Alle</button>
                    )}
                  </div>
                  <RecentScanList limit={4} onPick={pickRecent} />
                </div>
              )}

              <button onClick={() => setView('manual')} className="glass-press w-full text-center" style={{ minHeight:44, color:'var(--text-2)', fontSize:15, fontWeight:550 }}>
                Selbst eintragen
              </button>
            </>
          )}

          {/* Zuletzt gescannt, ganze Liste */}
          {view === 'recent' && <RecentScanList onPick={pickRecent} />}

          {/* Gescanntes Gericht erneut eintragen */}
          {view === 'meal' && pickedMeal && (
            <div className="space-y-4">
              <div className="glass p-4">
                <p className="font-black" style={{ color:'var(--text-1)' }}>{pickedMeal.name}</p>
                <div className="space-y-1.5 mt-3">
                  {portionItems.map((i, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate" style={{ color:'var(--text-2)' }}>{i.name}</span>
                      <span className="flex-shrink-0 font-semibold" style={{ color:'var(--text-1)' }}>{i.calories} kcal</span>
                    </div>
                  ))}
                </div>
                <p className="text-right font-black mt-3" style={{ color:'var(--gold)' }}>
                  {portionItems.reduce((s, i) => s + i.calories, 0)} kcal · {Math.round(portionItems.reduce((s, i) => s + i.protein, 0))} g Eiweiß
                </p>
              </div>
              <div className="flex gap-2">
                {[[0.5,'½'],[1,'1'],[1.5,'1½'],[2,'2']].map(([v,l]) => (
                  <button key={l} onClick={() => setPortion(Number(v))} aria-label={`${l} Portionen`}
                    className="flex-1 py-3 rounded-2xl text-sm font-bold glass-press transition-all"
                    style={portion===v
                      ? { background:'var(--grad-gold)', color:'#fff' }
                      : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }
                    }>{l}</button>
                ))}
              </div>
              <button onClick={addPickedMeal} className="btn-gold w-full py-4 text-base" style={btnStyle}>Hinzufügen</button>
            </div>
          )}

          {/* Voice view */}
          {view === 'voice' && (
            <div className="py-8 flex flex-col items-center">
              <VoiceInput defaultMealType={mealType} onDone={onClose} />
            </div>
          )}

          {/* Search */}
          {view === 'search' && !selected && (
            <>
              <input autoFocus value={query} onChange={(e)=>setQuery(e.target.value)}
                style={inputStyle} placeholder="Lebensmittel oder Marke…" />
              {!query && (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth:'none' }}>
                    {FOOD_CATEGORIES.map((cat) => (
                      <button key={cat} onClick={() => setActiveCategory(cat)}
                        className="flex-shrink-0 glass-press rounded-2xl px-3 py-2 text-xs font-bold whitespace-nowrap transition-all"
                        style={activeCategory===cat
                          ? { background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.25)', color:'var(--gold)' }
                          : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }
                        }>{cat}</button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {categoryFoods.slice(0,20).map((f) => (
                      <button key={f.id} onClick={()=>pick(f)}
                        className="w-full flex items-center justify-between glass glass-press p-3.5"
                        style={{ minWidth:0 }}>
                        <div style={{ minWidth:0 }}>
                          <p className="text-sm font-semibold text-left truncate" style={{ color:'var(--text-1)' }}>{f.name}</p>
                          <p className="text-xs text-left" style={{ color:'var(--text-3)' }}>{f.brand?`${f.brand} · `:''}pro 100g</p>
                        </div>
                        <span className="text-sm font-black flex-shrink-0 ml-2" style={{ color:'var(--gold)' }}>{f.macros.calories} kcal</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {query && (
                <div className="space-y-1.5">
                  {search.results.map((f) => (
                    <button key={f.id} onClick={()=>pick(f)}
                      className="w-full flex items-center justify-between glass glass-press p-3.5"
                      style={{ minWidth:0 }}>
                      <div style={{ minWidth:0 }}>
                        <p className="text-sm font-semibold text-left truncate" style={{ color:'var(--text-1)' }}>{f.name}</p>
                        <p className="text-xs text-left truncate" style={{ color:'var(--text-3)' }}>{f.brand ?? 'Allgemein'}</p>
                      </div>
                      <div className="flex-shrink-0 ml-3 text-right">
                        <p className="text-sm font-black" style={{ color:'var(--gold)' }}>{f.macros.calories} kcal</p>
                        <p className="text-xs" style={{ color:'var(--text-3)' }}>{Math.round(f.macros.protein)} g P pro 100 g</p>
                      </div>
                    </button>
                  ))}

                  {search.loading && (
                    <p className="flex items-center justify-center gap-2 py-4 text-sm" style={{ color:'var(--text-2)' }}>
                      <Loader size={15} className="animate-spin" /> Suche in der Produktdatenbank
                    </p>
                  )}
                  {search.error && (
                    <p className="text-center py-4 text-sm" style={{ color:'var(--text-2)' }}>
                      Die Produktdatenbank antwortet gerade nicht. Versuch es gleich nochmal oder scanne den Barcode.
                    </p>
                  )}
                  {search.active && !search.loading && (
                    <div className="pt-3 space-y-2">
                      <p className="text-center text-sm" style={{ color:'var(--text-2)' }}>
                        {search.results.length ? 'Nicht dabei?' : `Kein Produkt zu „${query.trim()}“ gefunden.`}
                      </p>
                      <div className="flex gap-2">
                        {apiKeys.anthropic && (
                          <button onClick={() => estimateWithAI(query.trim())} disabled={loading} className="btn-ghost flex-1 flex items-center justify-center gap-2" style={{ padding:'12px 8px', fontSize:14 }}>
                            {loading && <Loader size={15} className="animate-spin" />}Von KI schätzen
                          </button>
                        )}
                        <button onClick={() => { setManualForm({ ...manualForm, name:query.trim() }); setView('manual') }} className="btn-ghost flex-1" style={{ padding:'12px 8px', fontSize:14 }}>
                          Selbst eintragen
                        </button>
                      </div>
                    </div>
                  )}
                  {search.results.length > 0 && (
                    <p className="text-center text-xs pt-2" style={{ color:'var(--text-3)' }}>Produktdaten: Open Food Facts</p>
                  )}
                </div>
              )}
            </>
          )}

          {/* Amount picker */}
          {view === 'search' && selected && macro && (
            <div className="space-y-4">
              <div className="glass p-4" style={{ background:'rgba(176,138,74,0.05)', borderColor:'rgba(90,138,106,0.15)' }}>
                <p className="font-black" style={{ color:'var(--text-1)' }}>{selected.name}</p>
                {selected.brand && <p className="text-xs mt-0.5" style={{ color:'var(--gold)' }}>{selected.brand}</p>}
                <div className="grid grid-cols-4 gap-2 mt-3">
                  {[['kcal',macro.calories],['E',`${macro.protein}g`],['KH',`${macro.carbs}g`],['F',`${macro.fat}g`]].map(([l,v])=>(
                    <div key={String(l)} className="rounded-2xl py-3 text-center" style={{ background:'var(--glass)', border:'1px solid var(--glass-border)' }}>
                      <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>{v}</p>
                      <p className="text-[10px]" style={{ color:'var(--text-3)' }}>{l}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="label mb-2">Menge</p>
                <div className="flex gap-2 mb-2">
                  {[50,100,150,200,250].map((g)=>(
                    <button key={g} onClick={()=>setAmount(String(g))}
                      className="flex-1 py-3 rounded-2xl text-sm font-bold glass-press transition-all"
                      style={amount===String(g)
                        ? { background:'var(--grad-gold)', color:'#fff' }
                        : { background:'var(--glass)', border:'1px solid var(--glass-border)', color:'var(--text-2)' }
                      }>{g}g</button>
                  ))}
                </div>
                <input type="number" inputMode="decimal" value={amount} onChange={(e)=>setAmount(e.target.value)}
                  style={{ ...inputStyle, textAlign:'center', fontSize:18, fontWeight:800 }} />
              </div>
              <button onClick={addSelected} className="btn-gold w-full py-4 text-base" style={btnStyle}>Hinzufügen</button>
            </div>
          )}

          {/* Barcode */}
          {view === 'barcode' && (
            <div className="space-y-3">
              {/* Camera scan button */}
              <button onClick={() => setShowCameraScanner(true)}
                className="w-full py-5 rounded-3xl flex items-center justify-center gap-3 glass-press"
                style={{ background:'rgba(90,138,106,0.1)', border:'2px solid rgba(90,138,106,0.3)' }}>
                <ScanLine size={28} style={{ color:'#5a8a6a' }}/>
                <div className="text-left">
                  <p className="font-black text-sm" style={{ color:'var(--text-1)' }}>Kamera-Scanner öffnen</p>
                  <p className="text-xs" style={{ color:'var(--text-3)' }}>Halte Barcode vor die Kamera</p>
                </div>
              </button>

              {/* Status indicator */}
              {loading && (
                <div className="flex items-center justify-center gap-2 py-2">
                  <Loader size={16} className="animate-spin" style={{ color:'#5a8a6a' }}/>
                  <span className="text-sm" style={{ color:'var(--text-2)' }}>Produkt wird gesucht…</span>
                </div>
              )}

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px" style={{ background:'#222' }}/>
                <span className="text-xs font-semibold" style={{ color:'var(--text-3)' }}>oder manuell</span>
                <div className="flex-1 h-px" style={{ background:'#222' }}/>
              </div>

              <div className="flex gap-2">
                <input type="number" inputMode="numeric" value={barcodeVal}
                  onChange={(e)=>{ setBarcodeVal(e.target.value); setBarcodeStatus('idle') }}
                  style={{ ...inputStyle, flex:1 }} placeholder="Barcode-Nummer eingeben…" />
                <button onClick={handleBarcode} disabled={loading||!barcodeVal} className="btn-gold px-5" style={btnStyle}>
                  {loading ? <Loader size={16} className="animate-spin"/> : 'Suchen'}
                </button>
              </div>

              {/* Found */}
              {barcodeStatus==='found' && selected && macro && (
                <div className="glass p-4 space-y-3" style={{ background:'rgba(90,138,106,0.06)', borderColor:'rgba(90,138,106,0.2)' }}>
                  <div className="flex items-center gap-2">
                    <span className="text-lg"><CircleCheck size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></span>
                    <p className="font-black" style={{ color:'var(--text-1)' }}>{selected.name}</p>
                  </div>
                  {selected.brand && <p className="text-xs" style={{ color:'var(--gold)' }}>{selected.brand}</p>}
                  <div className="flex items-center gap-2">
                    <input type="number" inputMode="decimal" value={amount} onChange={(e)=>setAmount(e.target.value)}
                      className="w-24 text-center" style={{ ...inputStyle, width:96 }} />
                    <span style={{ color:'var(--text-3)' }}>g</span>
                    <span className="ml-auto font-black text-lg" style={{ color:'var(--gold)' }}>{macro.calories} kcal</span>
                  </div>
                  <button onClick={addSelected} className="btn-gold w-full py-3 text-sm" style={btnStyle}>Hinzufügen</button>
                </div>
              )}

              {/* Not found – AI fallback */}
              {barcodeStatus==='notfound' && !selected && (
                <div className="glass p-4 space-y-3" style={{ background:'rgba(181,101,90,0.06)', borderColor:'rgba(181,101,90,0.15)' }}>
                  <div className="flex items-center gap-2">
                    <span><CircleX size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></span>
                    <p className="text-sm font-bold" style={{ color:'var(--text-1)' }}>Produkt nicht gefunden</p>
                  </div>
                  <p className="text-xs" style={{ color:'var(--text-3)' }}>
                    Gib den Produktnamen ein – die KI schlägt Nährwerte vor:
                  </p>
                  <div className="flex gap-2">
                    <input value={productNameSuggestion}
                      onChange={(e)=>setProductNameSuggestion(e.target.value)}
                      onKeyDown={(e)=>e.key==='Enter'&&estimateWithAI(productNameSuggestion.trim())}
                      style={{ ...inputStyle, flex:1 }} placeholder="z.B. Haribo Goldbären 200g" />
                    <button onClick={() => estimateWithAI(productNameSuggestion.trim())}
                      disabled={loading||!productNameSuggestion.trim()||!apiKeys.anthropic}
                      className="btn-gold px-4 text-xs disabled:opacity-40" style={btnStyle}>
                      {loading ? <Loader size={14} className="animate-spin"/> : 'KI'}
                    </button>
                  </div>
                  {!apiKeys.anthropic && <p className="text-xs" style={{ color:'#b5655a' }}>API Key für KI-Vorschläge fehlt</p>}
                  <button onClick={() => setView('manual')}
                    className="w-full py-2.5 rounded-2xl text-sm font-bold glass-press"
                    style={{ color:'var(--text-2)', background:'var(--glass)', border:'1px solid var(--glass-border)' }}>
                    Manuell eingeben
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Manual */}
          {view === 'manual' && (
            <div className="space-y-3">
              <input value={manualForm.name} onChange={(e)=>setManualForm({...manualForm,name:e.target.value})}
                style={inputStyle} placeholder="Name des Lebensmittels" />
              <div className="grid grid-cols-2 gap-2">
                {[['Kalorien (kcal) *','cal'],['Eiweiß (g)','protein'],['Kohlenhydrate (g)','carbs'],['Fett (g)','fat']].map(([label,key])=>(
                  <div key={key}>
                    <p className="label mb-1.5">{label}</p>
                    <input type="number" inputMode="decimal"
                      value={manualForm[key as keyof typeof manualForm]}
                      onChange={(e)=>setManualForm({...manualForm,[key]:e.target.value})}
                      style={inputStyle} />
                  </div>
                ))}
              </div>
              <button onClick={saveManual} className="btn-gold w-full py-4 text-base" style={btnStyle}>Eintragen</button>
            </div>
          )}

        </div>
      </div>
    </div>
    </>,
    document.body,
  )
}

function MenuScannerToday({ onClose }: { onClose: () => void }) {
  const foodLogs = useStore((s) => s.foodLogs)
  const target   = useStore((s) => s.getDailyCalorieTarget())
  const protein  = useStore((s) => s.getProteinTarget())
  const logs     = foodLogs.filter((l) => l.date === today)
  const sum      = (key: 'calories' | 'protein') => logs.reduce((s, l) => s + (l.macros?.[key] ?? 0), 0)
  return <MenuScanner onClose={onClose} remainingCalories={Math.round(target - sum('calories'))} remainingProtein={Math.round(protein - sum('protein'))} calorieTarget={target} />
}

// ── Main FoodTracker ───────────────────────────────────────────────────────
export default function FoodTracker() {
  const [addingMeal, setAddingMeal]       = useState<MealType|null>(null)
  const [expandedMeal, setExpandedMeal]   = useState<MealType|null>(null)
  const allFoodLogs   = useStore((s) => s.foodLogs)
  const removeFoodLog = useStore((s) => s.removeFoodLog)
  const getDailyCalorieTarget = useStore((s) => s.getDailyCalorieTarget)

  const foodLogs   = useMemo(()=>allFoodLogs.filter((l)=>l.date===today),[allFoodLogs])
  const totalCals  = useMemo(()=>foodLogs.reduce((s,f)=>s+(f.macros?.calories??0),0),[foodLogs])
  const totalProt  = useMemo(()=>foodLogs.reduce((s,f)=>s+(f.macros?.protein??0),0),[foodLogs])
  const totalCarbs = useMemo(()=>foodLogs.reduce((s,f)=>s+(f.macros?.carbs??0),0),[foodLogs])
  const totalFat   = useMemo(()=>foodLogs.reduce((s,f)=>s+(f.macros?.fat??0),0),[foodLogs])

  const calorieTarget   = getDailyCalorieTarget()
  const proteinTarget   = useStore((s) => s.getProteinTarget())
  const macroT          = getMacroTargets(calorieTarget, proteinTarget)
  const remainingCals   = Math.round(calorieTarget - totalCals)

  return (
    <div className="h-dvh overflow-y-auto overflow-x-hidden pb-nav anim-fade" style={{ background:'var(--bg)' }}>
      <header className="pt-safe px-5 flex items-baseline justify-between">
        <h1 style={{ color:'var(--text-1)', fontSize:26, letterSpacing:'-0.03em' }}>Essen</h1>
        <p style={{ color:'var(--text-2)', fontSize:15 }}>{Math.abs(remainingCals).toLocaleString('de')} {remainingCals >= 0 ? 'übrig' : 'drüber'}</p>
      </header>

      <div className="px-4 py-4 space-y-3">
        {MEALS.map((meal) => {
          const logs = foodLogs.filter((l)=>l.mealType===meal.id)
          const cals = logs.reduce((s,l)=>s+(l.macros?.calories??0),0)
          const open = expandedMeal===meal.id
          return (
            <div key={meal.id} className="glass overflow-hidden">
              <button className="w-full flex items-center gap-3 p-4 glass-press"
                onClick={()=>setExpandedMeal(open?null:meal.id)}>
                <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background:'var(--primary-light)' }}><Glyph e={meal.emoji} /></span>
                <div className="flex-1 text-left" style={{ minWidth:0 }}>
                  <p className="text-sm font-black" style={{ color:'var(--text-1)' }}>{meal.label}</p>
                  <p className="text-xs" style={{ color:'var(--text-3)' }}>{logs.length ? `${Math.round(cals).toLocaleString('de')} kcal` : 'Noch leer'}</p>
                </div>
                <button onClick={(e)=>{ e.stopPropagation(); setAddingMeal(meal.id) }}
                  className="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{ background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.18)' }}>
                  <Plus size={17} style={{ color:'var(--gold)' }} />
                </button>
              </button>
              {open && (
                <div className="px-4 pb-3 space-y-2" style={{ borderTop:'1px solid var(--glass-border)' }}>
                  {logs.length>0 ? logs.map((log)=>(
                    <div key={log.id} className="flex items-center gap-3 py-2">
                      <div className="flex-1" style={{ minWidth:0 }}>
                        <p className="text-sm font-semibold truncate" style={{ color:'var(--text-1)' }}>{log.foodItem.name}</p>
                        <p className="text-xs" style={{ color:'var(--text-3)' }}>{log.amount}g{log.aiEstimated?' ·':''}</p>
                      </div>
                      <p className="text-sm font-black flex-shrink-0 mr-2" style={{ color:'var(--gold)' }}>{log.macros.calories} kcal</p>
                      <button onClick={()=>removeFoodLog(log.id)} className="glass-press p-1 flex-shrink-0">
                        <Trash2 size={14} style={{ color:'var(--text-3)' }} />
                      </button>
                    </div>
                  )) : (
                    <div className="py-4 text-center">
                      <p className="text-sm mb-2" style={{ color:'var(--text-3)' }}>Noch nichts</p>
                      <button onClick={()=>setAddingMeal(meal.id)}
                        className="text-sm font-bold px-4 py-2 rounded-2xl glass-press"
                        style={{ color:'var(--gold)', background:'var(--gold-dim)', border:'1px solid rgba(90,138,106,0.18)' }}>
                        + Hinzufügen
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        <div className="glass p-5 space-y-4">
          {[{ l:'Protein', v:totalProt, max:macroT.protein },{ l:'Kohlenhydrate', v:totalCarbs, max:macroT.carbs },{ l:'Fett', v:totalFat, max:macroT.fat }].map((m)=>(
            <div key={m.l}>
              <div className="flex justify-between" style={{ fontSize:15 }}>
                <span style={{ color:'var(--text-1)' }}>{m.l}</span>
                <span style={{ color:'var(--text-2)' }}>{Math.round(m.v)} von {m.max} g</span>
              </div>
              <div style={{ height:5, borderRadius:3, background:'var(--primary-light)', marginTop:8, overflow:'hidden' }}>
                <div style={{ height:'100%', width:`${Math.min(100, m.max ? m.v/m.max*100 : 0)}%`, borderRadius:3, background:'var(--primary)' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {addingMeal && <AddSheet mealType={addingMeal} onClose={()=>setAddingMeal(null)} />}
    </div>
  )
}
