// Workout location helpers: a plain gym/place name stored on each workout (`w.location`),
// with a default location (`S.defaultLocation`) and quick-pick history (`S.savedLocations`).
// Falls back cleanly to existing equipment profile names (lib/gym-inventory.ts) when no
// standalone location string is set.
import { activeGym, gymsOf, gymLabel, workoutGymLabel } from './gym-inventory.ts'

export const LOCATION_MAX = 80
const SAVED_MAX = 20

/** Collapse whitespace, trim, and cap a location string. Non-strings become ''. */
export function cleanLocation(v) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, LOCATION_MAX) : ''
}

/** Location displayed for a saved or active workout, falling back to its gym profile label. */
export function workoutLocation(S, w) {
  return cleanLocation(w?.location) || workoutGymLabel(S, w) || ''
}

/** Default location seeded onto newly started workouts. */
export function defaultLocationOf(S) {
  const own = cleanLocation(S?.defaultLocation)
  if (own) return own
  const gym = activeGym(S)
  return gym ? cleanLocation(gymLabel(gym)) : ''
}

/**
 * Deduplicated (case-insensitive) list of suggested locations in priority order:
 * default location, saved locations, configured equipment gyms, and recent workouts.
 */
export function savedLocationsOf(S) {
  const out = []
  const seen = new Set()
  const add = raw => {
    const clean = cleanLocation(raw)
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key) || out.length >= SAVED_MAX) return
    seen.add(key)
    out.push(clean)
  }

  add(S?.defaultLocation)
  if (Array.isArray(S?.savedLocations)) {
    for (const loc of S.savedLocations) add(loc)
  }
  for (const g of gymsOf(S)) add(gymLabel(g))

  if (Array.isArray(S?.workouts)) {
    for (let i = S.workouts.length - 1; i >= 0 && out.length < SAVED_MAX; i--) {
      add(S.workouts[i]?.location)
    }
  }
  return out
}

/** Add a location to `s.savedLocations` (deduped, capped) and optionally set as default. */
export function rememberLocation(s, loc, { setDefault = false } = {}) {
  const clean = cleanLocation(loc)
  if (!clean) return
  const key = clean.toLowerCase()
  const prev = Array.isArray(s.savedLocations) ? s.savedLocations.map(cleanLocation).filter(Boolean) : []
  const rest = prev.filter(x => x.toLowerCase() !== key)
  s.savedLocations = (setDefault ? [clean, ...rest] : prev.some(x => x.toLowerCase() === key) ? prev : [...rest, clean]).slice(0, SAVED_MAX)
  if (setDefault) s.defaultLocation = clean
}

/** Set or clear `s.defaultLocation`. When setting a name, also remember it at the front. */
export function setDefaultLocation(s, loc) {
  const clean = cleanLocation(loc)
  if (!clean) {
    s.defaultLocation = null
    return
  }
  s.defaultLocation = clean
  rememberLocation(s, clean, { setDefault: true })
}

/** Remove a location from `s.savedLocations` (and clear `s.defaultLocation` if it matches). */
export function removeSavedLocation(s, loc) {
  const key = cleanLocation(loc).toLowerCase()
  if (!key) return
  if (Array.isArray(s.savedLocations)) {
    s.savedLocations = s.savedLocations.filter(x => cleanLocation(x).toLowerCase() !== key)
  }
  if (cleanLocation(s.defaultLocation).toLowerCase() === key) {
    s.defaultLocation = null
  }
}
