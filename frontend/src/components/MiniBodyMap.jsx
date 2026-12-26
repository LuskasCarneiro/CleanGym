import { useMemo } from 'react'
import BodyMap from './BodyMap.jsx'
import { loadOfRoutine, loadOfWorkouts } from '../lib/muscles.ts'

// A thumbnail of what one or more routines or workouts hit (Plan's routines, Home's hero & past cards).
// Decoration beside the name: the row itself is the button, so the map is hidden from screen
// readers and takes no taps. Pass `showEmpty` to keep the unshaded silhouette on rest days.
export default function MiniBodyMap({ routines = [], workouts = null, body, tour, showEmpty = false }) {
  const load = useMemo(() => {
    if (Array.isArray(workouts) && workouts.length > 0) {
      const wl = loadOfWorkouts(workouts)
      if (Object.values(wl).some(v => v > 0)) return wl
      return loadOfRoutine({
        ex: workouts.flatMap(w => (w?.entries || []).map(e => ({ id: e.id, sets: Math.max(1, (e.sets || []).length) }))),
      })
    }
    if (Array.isArray(routines) && routines.length > 0) {
      return loadOfRoutine({ ex: routines.flatMap(r => r?.ex || []) })
    }
    return {}
  }, [routines, workouts])
  if (!showEmpty && !Object.values(load).some(v => v > 0)) return null
  return <span className="bm-mini-wrap" aria-hidden="true" data-tour={tour}><BodyMap className="bm-mini" load={load} body={body} /></span>
}
