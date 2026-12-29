import { Salad } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { startSwipe } from './lib/swipe'
import { Toaster } from 'react-hot-toast'
import { useStore } from './store/useStore'
import { useDarkMode } from './hooks/useDarkMode'
import { useWhoopSync } from './hooks/useWhoopSync'
import { useFirestoreSync } from './hooks/useFirestoreSync'
import { useBroadcasts } from './hooks/useBroadcasts'
import { useReminderSync } from './hooks/useReminders'
import Navigation from './components/Navigation'
import ErrorBoundary from './components/ErrorBoundary'
import { formatDate } from './utils/calculations'
import type { TabId } from './types'

const LOADED_ON = formatDate()

// ── Lazy-loaded route components ──────────────────────────────────────────────
// Each tab is its own chunk — only loaded when first visited.
const Dashboard    = lazy(() => import('./components/Dashboard'))
const FoodTracker  = lazy(() => import('./components/FoodTracker'))
const SportTracker = lazy(() => import('./components/SportTracker'))
const AIAdvisor    = lazy(() => import('./components/AIAdvisor'))
const Profile      = lazy(() => import('./components/Profile'))
const Statistics   = lazy(() => import('./components/Statistics'))
const Friends      = lazy(() => import('./components/Friends'))
const Onboarding   = lazy(() => import('./components/Onboarding'))
const WhoopCallback = lazy(() => import('./components/WhoopCallback'))

// ── Shared loading spinner ────────────────────────────────────────────────────
function Spinner() {
  return (
    <div className="h-dvh flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <div className="text-center anim-fade">
        <div style={{ fontSize: 56, marginBottom: 16 }}><Salad size="1em" strokeWidth={1.5} style={{ display:'inline-block', color:'#5a8a6a' }} /></div>
        <div className="w-8 h-8 rounded-full border-2 mx-auto"
          style={{ borderColor: 'rgba(90,138,106,0.3)', borderTopColor: '#5a8a6a', animation: 'spin 0.8s linear infinite' }} />
      </div>
    </div>
  )
}

// ── Lightweight tab fallback (keeps nav visible while tab chunk loads) ────────
function TabFallback() {
  return (
    <div className="flex items-center justify-center" style={{ height: 'calc(100dvh - 80px)', background: 'var(--bg)' }}>
      <div className="w-6 h-6 rounded-full border-2"
        style={{ borderColor: 'rgba(90,138,106,0.3)', borderTopColor: '#5a8a6a', animation: 'spin 0.8s linear infinite' }} />
    </div>
  )
}

const TAB_ORDER: TabId[] = ['home', 'food', 'sport', 'ai', 'profile']

function MainApp() {
  const profile            = useStore((s) => s.profile)
  const activeTab          = useStore((s) => s.activeTab)
  const setActiveTab       = useStore((s) => s.setActiveTab)

  useDarkMode()
  useWhoopSync()
  useFirestoreSync(null)
  useBroadcasts(null)
  useReminderSync()

  // Erinnerung angetippt: beim Start über die Adresse, bei offener App als Nachricht vom Service Worker
  useEffect(() => {
    if (window.location.search.includes('open=')) setActiveTab('home')
    const onMessage = (e: MessageEvent) => { if (e.data?.type === 'open') window.location.assign(e.data.url) }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [setActiveTab])

  // Bleibt die App über Nacht offen, zählen neue Einträge sonst noch zum Vortag
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && formatDate() !== LOADED_ON) window.location.reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Wischen: Tabs wechseln oder offene Seiten schließen (src/lib/swipe.ts)
  const contentRef = useRef<HTMLDivElement>(null)
  const ready      = !!profile
  useEffect(() => {
    if (!ready) return
    const next = (dir: 1 | -1): TabId | undefined => {
      const now = useStore.getState().activeTab as TabId
      const idx = TAB_ORDER.indexOf(now)
      return idx === -1 ? (dir === -1 ? 'home' : undefined) : TAB_ORDER[idx + dir]
    }
    return startSwipe({
      get el() { return contentRef.current },
      can: (dir) => !!next(dir),
      go: (dir) => { const t = next(dir); if (t) flushSync(() => setActiveTab(t)) },
    })
  }, [ready, setActiveTab])

  const handleTap = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement
    if (!t.closest('input, textarea, [contenteditable]'))
      (document.activeElement as HTMLElement)?.blur()
  }

  if (!profile) {
    return (
      <Suspense fallback={<Spinner />}>
        <Onboarding />
      </Suspense>
    )
  }

  const tab = activeTab as string

  return (
    <div
      className="min-h-dvh overflow-x-hidden"
      style={{ background: 'var(--bg)' }}
      onClick={handleTap}
    >
      <div ref={contentRef}>
      <Suspense fallback={<TabFallback />}>
        {tab === 'home'     && <Dashboard />}
        {tab === 'food'     && <FoodTracker />}
        {tab === 'sport'    && <SportTracker />}
        {tab === 'ai'       && <AIAdvisor />}
        {tab === 'profile'  && <Profile />}
        {tab === 'stats'    && <Statistics />}
        {tab === 'friends'  && <Friends />}
      </Suspense>
      </div>
      <Navigation />
    </div>
  )
}

export default function App() {
  const isWhoopCallback = window.location.pathname.includes('whoop-callback')

  return (
    <ErrorBoundary>
      <Suspense fallback={<Spinner />}>
        {isWhoopCallback ? (
          <WhoopCallback />
        ) : (
          <MainApp />
        )}
      </Suspense>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 2800,
          style: {
            borderRadius: '16px',
            background: '#ffffff',
            color: 'var(--text-1)',
            border: '1px solid rgba(90,138,106,0.2)',
            fontSize: '14px',
            fontWeight: '600',
            padding: '12px 18px',
            boxShadow: '0 8px 28px -6px rgba(31,58,44,0.25)',
          },
        }}
      />
    </ErrorBoundary>
  )
}
