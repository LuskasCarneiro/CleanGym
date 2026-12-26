// Folder-based Workout Plans for CleanGym.
//
// Each Plan is a folder containing routines (workouts), with per-plan settings:
//   - scheduleMode: 'week' (strict weekday schedule) | 'rotation' (cyclic loop)
//   - days: { [0..6]: routineId[] }  (used when scheduleMode === 'week')
//   - sequence: (routineId | 'rest')[]  (used when scheduleMode === 'rotation')
//   - durationWeeks: number | null  (null = ongoing)
//   - deloadEvery: number | null  (e.g. 4 means every 4th week)
//   - deloadWeeks: number[]  (explicit 1-based week numbers)
//   - startedOn: 'YYYY-MM-DD' | null
//
// Setting a plan active writes its schedule into S.scheduleMode, S.week, or S.rotation/S.queue
// so existing helpers (effectiveRoutines, effectiveRoutineIds, weekTally, etc.) stay in sync.
import { isoOf, todayISO, uid, weekKey, weekStartOf } from './format.ts'
import { REST, saveRotation, chooseFixedWeek, stopPass } from './rotation.js'

const isISO = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const addDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return isoOf(d)
}
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)

export const plansOf = S => (Array.isArray(S?.plans) ? S.plans : [])

export const planById = (S, id) => plansOf(S).find(p => p.id === id) || null

export const activePlanOf = S => {
  const plans = plansOf(S)
  if (!plans.length) return null
  if (S?.activePlanId) {
    const found = plans.find(p => p.id === S.activePlanId)
    if (found) return found
  }
  return null
}

/** Standalone workouts that do not belong to any Plan folder. */
export const looseRoutinesOf = S => {
  const claimed = new Set(plansOf(S).flatMap(p => p.routineIds || []))
  return (Array.isArray(S?.routines) ? S.routines : []).filter(r => r && !claimed.has(r.id))
}

/**
 * Ensures S.plans exists when the user has routines from before folder plans.
 * Groups by r.folder when present; otherwise puts all routines into one plan folder.
 * Returns true if state was modified (safe to call inside store.update).
 */
export function ensurePlans(s, today = todayISO()) {
  if (Array.isArray(s.plans) && s.plans.length > 0) {
    // Keep routineIds pruned of deleted routines
    const have = new Set((s.routines || []).map(r => r.id))
    let changed = false
    for (const p of s.plans) {
      if (!Array.isArray(p.routineIds)) { p.routineIds = []; changed = true }
      const filtered = p.routineIds.filter(id => have.has(id))
      if (filtered.length !== p.routineIds.length) { p.routineIds = filtered; changed = true }
    }
    if (!s.activePlanId || !s.plans.some(p => p.id === s.activePlanId)) {
      s.activePlanId = s.plans[0].id
      if (!isISO(s.plans[0].startedOn)) s.plans[0].startedOn = today
      changed = true
    }
    return changed
  }
  const routines = s.routines || []
  if (!routines.length) {
    if (!Array.isArray(s.plans)) { s.plans = []; return true }
    return false
  }
  const groups = new Map()
  for (const r of routines) {
    const fname = (typeof r.folder === 'string' && r.folder.trim()) ? r.folder.trim() : 'My Plan'
    const key = fname.toLowerCase()
    if (!groups.has(key)) groups.set(key, { name: fname, ids: [] })
    groups.get(key).ids.push(r.id)
  }
  const isRot = s.scheduleMode === 'rotation' && Array.isArray(s.rotation?.sequence) && s.rotation.sequence.some(x => x !== REST)
  const plans = []
  let first = true
  for (const g of groups.values()) {
    const idSet = new Set(g.ids)
    const days = {}
    for (const [d, ids] of Object.entries(s.week || {})) {
      const matched = (Array.isArray(ids) ? ids : []).filter(rid => idSet.has(rid))
      if (matched.length) days[d] = matched
    }
    const seq = isRot
      ? s.rotation.sequence.filter(x => x === REST || idSet.has(x))
      : g.ids.slice()
    plans.push({
      id: uid(),
      name: g.name,
      routineIds: g.ids,
      scheduleMode: first && isRot ? 'rotation' : 'week',
      days,
      sequence: seq.some(x => x !== REST) ? seq : g.ids.slice(),
      durationWeeks: null,
      deloadEvery: null,
      deloadWeeks: [],
      startedOn: first ? today : null,
    })
    first = false
  }
  s.plans = plans
  s.activePlanId = plans[0]?.id || null
  return true
}

/** Creates a new empty plan folder and saves it into s.plans. Returns the created plan. */
export function createPlan(s, name = 'New Plan', opts = {}) {
  if (!Array.isArray(s.plans)) s.plans = []
  const plan = {
    id: uid(),
    name: String(name || 'New Plan').trim().slice(0, 60) || 'New Plan',
    routineIds: Array.isArray(opts.routineIds) ? opts.routineIds : [],
    scheduleMode: opts.scheduleMode === 'rotation' ? 'rotation' : 'week',
    days: opts.days && typeof opts.days === 'object' ? { ...opts.days } : {},
    sequence: Array.isArray(opts.sequence) ? opts.sequence.slice() : [],
    durationWeeks: Number.isFinite(opts.durationWeeks) && opts.durationWeeks > 0 ? Math.min(52, Math.round(opts.durationWeeks)) : null,
    deloadEvery: Number.isFinite(opts.deloadEvery) && opts.deloadEvery >= 2 ? Math.min(16, Math.round(opts.deloadEvery)) : null,
    deloadWeeks: Array.isArray(opts.deloadWeeks) ? [...new Set(opts.deloadWeeks.filter(n => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b) : [],
    startedOn: opts.startedOn || null,
  }
  s.plans.push(plan)
  return plan
}

/** Updates a plan's fields and re-syncs the global schedule if this plan is active. */
export function updatePlan(s, planId, patch, today = todayISO(), now = Date.now()) {
  const p = (s.plans || []).find(x => x.id === planId)
  if (!p) return null
  Object.assign(p, patch)
  if (typeof p.name === 'string') p.name = p.name.trim().slice(0, 60) || 'Plan'
  if (p.durationWeeks != null) {
    const d = Math.round(Number(p.durationWeeks))
    p.durationWeeks = d > 0 ? Math.min(52, d) : null
  }
  if (p.deloadEvery != null) {
    const e = Math.round(Number(p.deloadEvery))
    p.deloadEvery = e >= 2 ? Math.min(16, e) : null
  }
  if (Array.isArray(p.deloadWeeks)) {
    p.deloadWeeks = [...new Set(p.deloadWeeks.map(n => Math.round(Number(n))).filter(n => n >= 1 && n <= 52))].sort((a, b) => a - b)
  }
  if (s.activePlanId === p.id) applyPlanSchedule(s, p, today, now)
  return p
}

/** Removes a plan folder (optionally keeping routines in another plan, or deleting them). */
export function deletePlan(s, planId, { deleteRoutines = false } = {}) {
  if (!Array.isArray(s.plans)) return
  const idx = s.plans.findIndex(x => x.id === planId)
  if (idx < 0) return
  const [removed] = s.plans.splice(idx, 1)
  if (deleteRoutines && removed?.routineIds?.length) {
    const drop = new Set(removed.routineIds)
    s.routines = (s.routines || []).filter(r => !drop.has(r.id))
    for (const d of Object.keys(s.week || {})) {
      s.week[d] = (s.week[d] || []).filter(id => !drop.has(id))
    }
  }
  if (s.activePlanId === planId) {
    s.activePlanId = s.plans[0]?.id || null
  }
}

/** Adds an existing routine id to a plan folder. */
export function addRoutineToPlan(s, planId, routineId) {
  const p = (s.plans || []).find(x => x.id === planId)
  if (!p) return false
  if (!Array.isArray(p.routineIds)) p.routineIds = []
  if (!p.routineIds.includes(routineId)) p.routineIds.push(routineId)
  if (p.scheduleMode === 'rotation') {
    if (!Array.isArray(p.sequence)) p.sequence = []
    if (!p.sequence.includes(routineId)) p.sequence.push(routineId)
  }
  return true
}

/** Removes a routine id from a plan folder (also cleans its schedule slots). */
export function removeRoutineFromPlan(s, planId, routineId) {
  const p = (s.plans || []).find(x => x.id === planId)
  if (!p) return
  p.routineIds = (p.routineIds || []).filter(id => id !== routineId)
  if (p.days) {
    for (const d of Object.keys(p.days)) {
      p.days[d] = (p.days[d] || []).filter(id => id !== routineId)
      if (!p.days[d].length) delete p.days[d]
    }
  }
  if (Array.isArray(p.sequence)) {
    p.sequence = p.sequence.filter(id => id !== routineId)
  }
}

function applyPlanSchedule(s, p, today = todayISO(), now = Date.now()) {
  const have = new Set((s.routines || []).map(r => r.id))
  if (p.scheduleMode === 'rotation') {
    const seq = (p.sequence || []).filter(id => id === REST || have.has(id))
    const fallback = (p.routineIds || []).filter(id => have.has(id))
    const useSeq = seq.some(id => id !== REST) ? seq : fallback
    if (useSeq.some(id => id !== REST)) {
      stopPass(s, today)
      s.rotation = null
      saveRotation(s, useSeq, p.name || '', today, now)
      s.scheduleMode = 'rotation'
      return
    }
  }
  chooseFixedWeek(s, today)
  const week = {}
  for (const [d, ids] of Object.entries(p.days || {})) {
    const kept = (Array.isArray(ids) ? ids : []).filter(id => have.has(id))
    if (kept.length) week[d] = kept
  }
  s.week = week
}

/** Sets a plan active, recording its start date (if fresh or restart requested) and syncing schedule. */
export function activatePlan(s, planId, today = todayISO(), now = Date.now(), { restart = false } = {}) {
  const p = (s.plans || []).find(x => x.id === planId)
  if (!p) return false
  s.activePlanId = p.id
  if (restart || !isISO(p.startedOn)) p.startedOn = today
  applyPlanSchedule(s, p, today, now)
  return true
}

/**
 * Returns week/deload status for a plan on calendar date `iso`.
 * weekNum is 1-based starting from the calendar week of plan.startedOn.
 */
export function planWeekInfo(plan, iso, weekStart = 1) {
  if (!plan || !isISO(plan.startedOn) || !isISO(iso)) {
    return { weekNum: null, inPlan: false, isDeload: false, durationWeeks: plan?.durationWeeks || null }
  }
  const wk0 = weekKey(plan.startedOn, weekStart)
  const wk = weekKey(iso, weekStart)
  const weekNum = Math.floor(daysBetween(wk0, wk) / 7) + 1
  if (weekNum < 1) {
    return { weekNum, inPlan: false, isDeload: false, durationWeeks: plan.durationWeeks || null }
  }
  const dur = Number.isFinite(plan.durationWeeks) && plan.durationWeeks > 0 ? plan.durationWeeks : null
  const inPlan = dur == null || weekNum <= dur
  const explicitDeload = Array.isArray(plan.deloadWeeks) && plan.deloadWeeks.includes(weekNum)
  const periodicDeload = Number.isFinite(plan.deloadEvery) && plan.deloadEvery >= 2 && weekNum % plan.deloadEvery === 0
  const isDeload = inPlan && (explicitDeload || periodicDeload)
  return { weekNum, inPlan, isDeload, durationWeeks: dur }
}

/**
 * Projects the active plan onto any calendar date `iso`, combining completed workouts
 * with scheduled routines (fixed weekly schedule or projected rotation sequence).
 */
export function planCalendarDay(S, iso) {
  const plan = activePlanOf(S)
  const routines = Array.isArray(S?.routines) ? S.routines : []
  const byId = new Map(routines.map(r => [r.id, r]))
  const workoutsDone = (Array.isArray(S?.workouts) ? S.workouts : []).filter(w => w && w.d === iso)
  if (!plan) {
    return { plan: null, workoutsDone, scheduledRoutines: [], isDeload: false, inPlan: false, weekNum: null, isRest: false }
  }
  const ws = weekStartOf(S)
  const info = planWeekInfo(plan, iso, ws)
  let scheduledRoutines = []
  let isRest = false
  if (info.inPlan) {
    if (plan.scheduleMode === 'rotation') {
      const seq = (Array.isArray(plan.sequence) && plan.sequence.length ? plan.sequence : plan.routineIds || [])
        .filter(id => id === REST || byId.has(id))
      if (seq.length && isISO(plan.startedOn)) {
        const offset = daysBetween(plan.startedOn, iso)
        if (offset >= 0) {
          const item = seq[offset % seq.length]
          if (item === REST) isRest = true
          else if (byId.has(item)) scheduledRoutines = [byId.get(item)]
        }
      }
    } else {
      const wd = new Date(iso + 'T12:00:00').getDay()
      const ids = Array.isArray(plan.days?.[wd]) ? plan.days[wd] : []
      scheduledRoutines = ids.map(id => byId.get(id)).filter(Boolean)
      isRest = scheduledRoutines.length === 0
    }
  }
  return { plan, workoutsDone, scheduledRoutines, isDeload: info.isDeload, inPlan: info.inPlan, weekNum: info.weekNum, durationWeeks: info.durationWeeks, isRest }
}

/** Human-readable summary of a plan's schedule settings. */
export function planSummaryLine(plan) {
  if (!plan) return ''
  const parts = [plan.scheduleMode === 'rotation' ? 'Rotation' : 'Fixed week']
  if (plan.durationWeeks) parts.push(`${plan.durationWeeks} wk`)
  else parts.push('Ongoing')
  if (plan.deloadEvery) parts.push(`Deload every ${plan.deloadEvery} wk`)
  else if (Array.isArray(plan.deloadWeeks) && plan.deloadWeeks.length) {
    parts.push(`Deload wk ${plan.deloadWeeks.join(', ')}`)
  }
  return parts.join(' · ')
}
