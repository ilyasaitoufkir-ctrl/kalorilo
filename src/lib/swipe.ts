/**
 * Wischen wie in einer echten iPhone App. Eine Stelle hört auf Berührungen und bewegt immer nur
 * die oberste Ebene: offene Seite, offenes Blatt oder, wenn nichts offen ist, die Tabs.
 */
export interface SwipeLayer {
  el: HTMLElement | null
  /** page gleitet nach rechts weg, sheet zusätzlich nach unten */
  kind: 'page' | 'sheet'
  /** Zurück. Bei inner bleibt die Ebene offen und zeigt den vorigen Schritt. */
  back: () => void
  inner: boolean
  /** Ganz schließen, beim Ziehen nach unten */
  close: () => void
  /** Bezahlte KI Ergebnisse und laufende Analysen gehen nicht durch Wischen verloren */
  locked: boolean
}

export interface TabSwipe {
  el: HTMLElement | null
  /** Wechselt den Tab. false, wenn es in diese Richtung nichts gibt. */
  can: (dir: 1 | -1) => boolean
  go: (dir: 1 | -1) => void
}

const layers: SwipeLayer[] = []
export function addLayer(layer: SwipeLayer) {
  layers.push(layer)
  return () => { layers.splice(layers.indexOf(layer), 1) }
}

const DECIDE   = 8                     // px bis die Richtung feststeht
const EASE     = 'cubic-bezier(0.2,0.8,0.2,1)'
const duration = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240)
const later    = (run: () => void, ms: number) => { setTimeout(run, ms) }

type Mode = 'idle' | 'watch' | 'layerX' | 'layerY' | 'tabs'

function scrollsSideways(target: Element) {
  for (let n: Element | null = target; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX) && !/auto|scroll/.test(getComputedStyle(n).overflowY)) return true
  }
  return false
}

function scrolledDown(target: Element, root: Element) {
  for (let n: Element | null = target; n && n !== root; n = n.parentElement) if (n.scrollTop > 0) return true
  return false
}

export function startSwipe(tabs: TabSwipe): () => void {
  let mode: Mode = 'idle', busy = false
  let x0 = 0, y0 = 0, lastPos = 0, lastTime = 0, speed = 0
  let layer: SwipeLayer | undefined
  let moved: HTMLElement | null = null
  let target: Element

  const overlay = () => (layer?.kind === 'sheet' ? layer.el?.querySelector<HTMLElement>('.sheet-overlay') : null)

  const clear = (el: HTMLElement | null) => {
    if (!el) return
    el.style.transform = el.style.transition = el.style.opacity = el.style.boxShadow = ''
  }
  const place = (transform: string, fade = 0) => {
    if (!moved) return
    moved.style.transform = transform
    const o = overlay()
    if (o) o.style.opacity = String(1 - fade)
  }
  const animate = (transform: string, fade: number, done: () => void) => {
    const ms = duration()
    busy = true
    for (const el of [moved, overlay()]) if (el) el.style.transition = `transform ${ms}ms ${EASE}, opacity ${ms}ms ease`
    place(transform, fade)
    later(() => { busy = false; done() }, ms)
  }
  const settle = () => {
    const el = moved, o = overlay() ?? null
    animate('translate(0,0)', 0, () => { clear(el); clear(o) })
  }
  /** Nach dem Schließen ist das Element weg. Bleibt es doch, muss es wieder sichtbar sein. */
  const leave = (transform: string, run: () => void) => {
    const el = moved, o = overlay() ?? null
    animate(transform, 1, () => {
      run()
      later(() => { if (el?.isConnected) { clear(el); clear(o) } }, 60)
    })
  }
  const slideIn = (el: HTMLElement | null | undefined, from: number) => {
    el?.animate([{ transform: `translateX(${from}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: duration(), easing: EASE })
  }

  const onStart = (e: TouchEvent) => {
    if (mode !== 'idle' && mode !== 'watch') return
    mode = 'idle'
    if (busy || e.touches.length !== 1 || !(e.target instanceof Element)) return
    target = e.target
    if (target.closest('input[type="range"]') || target === document.activeElement) return
    layer = layers.at(-1)
    if (layer && !layer.el?.contains(target)) return
    if (!layer && !tabs.el?.contains(target)) return
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY
    speed = 0
    mode = 'watch'
  }

  const decide = (dx: number, dy: number): Mode => {
    const down = dy > 0 && dy > Math.abs(dx)
    if (layer?.kind === 'sheet' && down && dy > 4 && !scrolledDown(target, layer.el!)) return 'layerY'
    if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return 'watch'
    if (Math.abs(dx) < Math.abs(dy) * 1.3 || (x0 > 24 && scrollsSideways(target))) return 'idle'
    if (!layer) return 'tabs'
    return dx > 0 ? 'layerX' : 'idle'
  }

  const onMove = (e: TouchEvent) => {
    if (mode === 'idle') return
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0
    if (mode === 'watch') {
      mode = decide(dx, dy)
      if (mode === 'watch' || mode === 'idle') return
      if (!e.cancelable) { mode = 'idle'; return }   // Der Browser scrollt schon
      moved = !layer ? tabs.el : layer.kind === 'sheet' ? layer.el!.querySelector<HTMLElement>('.sheet-bg') : layer.el
      if (moved) {
        moved.style.animation  = 'none'
        moved.style.transition = 'none'
        if (mode === 'layerX' && layer?.kind === 'page') moved.style.boxShadow = '-10px 0 40px rgba(31,58,44,0.22)'
      }
      lastPos = mode === 'layerY' ? dy : dx; lastTime = e.timeStamp
    }
    if (e.cancelable) e.preventDefault()

    const pos = mode === 'layerY' ? dy : dx
    if (e.timeStamp > lastTime) speed = 0.4 * speed + 0.6 * (pos - lastPos) / (e.timeStamp - lastTime)
    lastPos = pos; lastTime = e.timeStamp

    if (mode === 'tabs') {
      const free = tabs.can(dx > 0 ? -1 : 1)
      place(`translateX(${dx * (free ? 0.55 : 0.12)}px)`)
      if (free) moved!.style.opacity = String(1 - Math.min(0.6, Math.abs(dx) / innerWidth))
      return
    }
    const p = Math.max(0, pos)
    if (layer!.locked)         place(mode === 'layerY' ? `translateY(${p * 0.12}px)` : `translateX(${p * 0.12}px)`)
    else if (mode === 'layerY') place(`translateY(${p}px)`, Math.min(1, p / moved!.offsetHeight))
    else if (layer!.inner)     place(`translateX(${p * 0.35}px)`)
    else                       place(`translateX(${p}px)`, Math.min(1, p / innerWidth))
  }

  const onEnd = (e: TouchEvent) => {
    const was = mode
    if (e.touches.length && was !== 'idle' && was !== 'watch') return
    mode = 'idle'
    if (was === 'idle' || was === 'watch' || !moved) return
    if (e.timeStamp - lastTime > 80) speed = 0       // Finger lag still
    const cancelled = e.type === 'touchcancel'

    if (was === 'tabs') {
      const dir = lastPos > 0 ? -1 : 1
      const go  = !cancelled && tabs.can(dir) && (Math.abs(lastPos) > innerWidth * 0.25 || (Math.abs(lastPos) > 30 && speed * -dir > 0.35))
      if (!go) { moved.style.opacity = '1'; settle(); return }
      const el = moved
      clear(el)
      tabs.go(dir)
      slideIn(el, dir * 70)
      navigator.vibrate?.(8)
      return
    }

    const l    = layer!
    const size = was === 'layerY' ? moved.offsetHeight : innerWidth
    const go   = !cancelled && !l.locked && (lastPos > size * 0.33 || (lastPos > 30 && speed > 0.35))
    if (!go) { settle(); return }
    if (was === 'layerY') { leave('translateY(100%)', l.close); return }
    if (!l.inner)         { leave('translateX(100%)', l.back); return }
    clear(moved)
    l.back()
    requestAnimationFrame(() => slideIn(l.kind === 'sheet' ? l.el?.querySelector<HTMLElement>('.sheet-bg > :last-child') : l.el, -50))
  }

  document.addEventListener('touchstart', onStart, { passive: true })
  document.addEventListener('touchmove', onMove, { passive: false })
  document.addEventListener('touchend', onEnd)
  document.addEventListener('touchcancel', onEnd)
  return () => {
    document.removeEventListener('touchstart', onStart)
    document.removeEventListener('touchmove', onMove)
    document.removeEventListener('touchend', onEnd)
    document.removeEventListener('touchcancel', onEnd)
  }
}
