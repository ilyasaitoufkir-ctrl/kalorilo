import { Barcode, Camera, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { calculateMacros } from '../data/foodDatabase'
import type { RecentScan } from '../types'

function scanCalories(scan: RecentScan): number {
  return scan.kind === 'product'
    ? calculateMacros(scan.food, scan.amount).calories
    : Math.round(scan.items.reduce((sum, i) => sum + i.calories, 0))
}

function scanDetail(scan: RecentScan): string {
  if (scan.kind === 'product') return [scan.food.brand, `${scan.amount} g`].filter(Boolean).join(' · ')
  return scan.items.length === 1 ? 'Gericht vom Foto' : `${scan.items.length} Zutaten vom Foto`
}

export default function RecentScanList({ limit, onPick }: { limit?: number; onPick: (scan: RecentScan) => void }) {
  const scans      = useStore((s) => s.recentScans)
  const removeScan = useStore((s) => s.removeRecentScan)

  if (scans.length === 0) {
    return (
      <p className="text-center py-8 text-sm" style={{ color: 'var(--text-3)' }}>
        Noch nichts gescannt. Barcodes und Teller Fotos landen automatisch hier.
      </p>
    )
  }

  return (
    <div className="space-y-1.5">
      {scans.slice(0, limit).map((scan) => {
        const Icon = scan.kind === 'product' ? Barcode : Camera
        return (
          <div key={scan.key} className="glass flex items-center" style={{ minWidth: 0 }}>
            <button onClick={() => onPick(scan)} className="glass-press flex-1 flex items-center gap-3 p-3 text-left" style={{ minWidth: 0 }}>
              <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--gold-dim)' }}>
                <Icon size={17} strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
              </span>
              <span className="flex-1 block" style={{ minWidth: 0 }}>
                <span className="block text-sm font-semibold truncate" style={{ color: 'var(--text-1)' }}>{scan.name}</span>
                <span className="block text-xs truncate" style={{ color: 'var(--text-3)' }}>{scanDetail(scan)}</span>
              </span>
              <span className="text-sm font-black flex-shrink-0" style={{ color: 'var(--gold)' }}>{scanCalories(scan)} kcal</span>
            </button>
            <button onClick={() => removeScan(scan.key)} aria-label={`${scan.name} aus der Liste entfernen`}
              className="glass-press flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44 }}>
              <X size={15} style={{ color: 'var(--text-3)' }} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
