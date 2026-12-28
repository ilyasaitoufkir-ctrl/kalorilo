import { useEffect, useState } from 'react'
import { Archive, Loader, Share } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../store/useStore'
import { archiveFile, backUpWhoop, loadArchive, type WhoopArchiveData } from '../lib/whoopArchive'
import { errorText } from '../lib/whoopSync'

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const de  = (n: number) => n.toLocaleString('de-DE')

export default function WhoopArchive() {
  const connected = useStore((s) => !!s.whoopTokens)
  const [archive, setArchive] = useState<WhoopArchiveData>()
  const [count, setCount]     = useState<number | null>(null)

  useEffect(() => { loadArchive().then(setArchive).catch(() => {}) }, [])

  const start = async () => {
    setCount(0)
    try {
      setArchive(await backUpWhoop(setCount))
      toast.success('Alle Whoop Daten gesichert')
    } catch (e) { toast.error(errorText(e), { duration: 5000 }) }
    setCount(null)
  }

  const share = async () => {
    const file = archiveFile(archive!)
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }) }
      catch (e) { if ((e as Error).name !== 'AbortError') toast.error('Die Datei ließ sich nicht speichern.') }
      return
    }
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  if (!connected && !archive) return null
  const busy = count !== null

  return (
    <section style={{ background: '#fff', border: '1px solid #e8f0ea', borderRadius: 20, padding: 18, marginBottom: 12 }}>
      <h2 className="flex items-center gap-2" style={{ color: 'var(--text-1)', fontSize: 16, fontWeight: 600 }}>
        <Archive size={18} strokeWidth={1.7} style={{ color: 'var(--primary)' }} /> Deine Whoop Daten sichern
      </h2>
      <p aria-live="polite" style={{ color: 'var(--text-2)', fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>
        {busy ? `${de(count)} Einträge geladen. Lass die App offen, das kann ein paar Minuten dauern.`
          : archive ? `${de(archive.cycles.length)} Tage, ${de(archive.sleeps.length)} Schlafphasen und ${de(archive.workouts.length)} Trainings seit ${day(archive.cycles[0]?.start)}. Stand ${day(archive.savedAt)}.`
          : 'Holt deinen ganzen Verlauf von Whoop auf dieses Handy. Mach das, solange dein Abo läuft.'}
      </p>
      {connected && (
        <button onClick={start} disabled={busy} className={`${archive ? 'glass-press' : 'btn-gold'} w-full flex items-center justify-center gap-2`}
          style={{ minHeight: 50, marginTop: 14, borderRadius: 16, fontSize: 15, fontWeight: 600, ...(archive && { background: 'var(--primary-light)', color: 'var(--primary)' }) }}>
          {busy && <Loader size={17} className="animate-spin" />}{busy ? 'Wird gesichert' : archive ? 'Neu sichern' : 'Alles sichern'}
        </button>
      )}
      {archive && !busy && (
        <button onClick={share} className="btn-gold w-full flex items-center justify-center gap-2" style={{ minHeight: 50, marginTop: 8, borderRadius: 16, fontSize: 15, fontWeight: 600 }}>
          <Share size={17} /> Als Datei speichern
        </button>
      )}
    </section>
  )
}
