// Pure helper: computes average time (ms) between consecutive completed sets in a workout.
// Includes the time spent performing each set, giving a practical pace insight after finishing.
const MAX_GAP_MS = 15 * 60 * 1000 // ignore extreme pauses (>15 min) when computing typical pace

export function avgTimeBetweenSets(workout) {
  const times = []
  for (const entry of workout?.entries || []) {
    for (const s of entry?.sets || []) {
      if (s?.done && typeof s.at === 'number' && Number.isFinite(s.at) && s.at > 0) {
        times.push(s.at)
      }
      if (s?.sides) {
        for (const side of ['L', 'R']) {
          const sr = s.sides[side]
          if (sr?.done && typeof sr.at === 'number' && Number.isFinite(sr.at) && sr.at > 0) {
            times.push(sr.at)
          }
        }
      }
    }
  }
  if (times.length < 2) return null
  times.sort((a, b) => a - b)
  const allDiffs = []
  const normalDiffs = []
  for (let i = 1; i < times.length; i++) {
    const d = times[i] - times[i - 1]
    if (d <= 0) continue
    allDiffs.push(d)
    if (d <= MAX_GAP_MS) normalDiffs.push(d)
  }
  const used = normalDiffs.length ? normalDiffs : allDiffs
  if (!used.length) return null
  return Math.round(used.reduce((a, b) => a + b, 0) / used.length)
}

export function fmtSetPace(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null
  const sec = Math.round(ms / 1000)
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m === 0) return `${s}s`
  return `${m}m ${String(s).padStart(2, '0')}s`
}
