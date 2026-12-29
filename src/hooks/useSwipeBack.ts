import { useCallback, useLayoutEffect, useRef } from 'react'
import { addLayer, type SwipeLayer } from '../lib/swipe'

interface Options {
  onBack: () => void
  /** Standard ist onBack. Nur nötig, wenn Zurück erst einen Schritt innerhalb der Ebene geht. */
  onClose?: () => void
  inner?: boolean
  locked?: boolean
  kind?: SwipeLayer['kind']
}

/** Meldet eine Seite oder ein Blatt fürs Wischen an. Den Rückgabewert als ref ans äußerste Element geben. */
export function useSwipeBack({ onBack, onClose = onBack, inner = false, locked = false, kind = 'page' }: Options) {
  const layer = useRef<SwipeLayer>({ el: null, kind, back: onBack, close: onClose, inner, locked })

  useLayoutEffect(() => { Object.assign(layer.current, { kind, back: onBack, close: onClose, inner, locked }) })
  useLayoutEffect(() => addLayer(layer.current), [])

  return useCallback((el: HTMLElement | null) => { layer.current.el = el }, [])
}
