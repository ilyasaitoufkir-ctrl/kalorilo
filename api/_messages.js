/** Texte der Erinnerungen. Reine Funktionen, damit sie sich prüfen lassen. */
const DAY = 86_400_000
const at  = (date) => new Date(`${date}T12:00:00Z`)

export function berlin(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
}

export function slotFor(hour) {
  if (hour === 7 || hour === 8)   return 'morning'
  if (hour === 19 || hour === 20) return 'evening'
  return null
}

export function weekStart(date) {
  const d = at(date)
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10)
}

export function messageFor(slot, s, date) {
  const sunday   = at(date).getUTCDay() === 0
  const nextWeek = weekStart(new Date(at(date).getTime() + DAY).toISOString().slice(0, 10))

  if (slot === 'morning') {
    const sessions = s.week === weekStart(date) ? s.sessions : 0
    const focus    = s.focus && s.focusWeek === weekStart(date) ? ` Wichtig diese Woche: ${s.focus}` : ''
    const body     = sessions >= s.perWeek
      ? `${s.proteinGoal} g Protein. Dein Training für diese Woche ist geschafft.`
      : `${s.proteinGoal} g Protein und dein Training. Diese Woche ${sessions} von ${s.perWeek} Einheiten.`
    return { title: 'Heute zählt', body: body + focus, url: '/' }
  }

  if (sunday && s.planned !== nextWeek) {
    return { title: 'Zeit für dein Sonntagsgespräch', body: 'Drei kurze Fragen, dann steht deine neue Woche.', url: '/?open=gespraech' }
  }
  if (s.date !== date) {
    return { title: 'Wie war dein Tag?', body: 'Heute steht noch nichts drin. Trag kurz ein, was du gegessen hast.', url: '/' }
  }
  const open = [
    !s.food  && `${Math.max(1, s.proteinGoal - s.protein)} g Protein`,
    !s.sport && s.sportText,
  ].filter(Boolean)
  return open.length ? { title: 'Noch offen', body: `${open.join(' und ')}.`, url: '/' } : null
}
