import { EXIDX, isAssisted } from './exercises.ts'
import { modeOf, workoutAt } from './history.ts'
import { MUSCLES, musclesOf } from './muscles.ts'
import { isWarmupRow, dropsOf, isSideSet } from './workout-model.ts'
import { estimate1RM, REP_CAP } from './onerm.ts'
import { rirOf, HARD_RIR } from './effort.ts'
import type { Entry, Millis, SetRow, Workout } from '../types/model.ts'
import type { CnsFatigueResult, CnsSessionContribution, Exercise, FatigueEvent, FatigueOpts, MuscleWeights, SetRir } from '../types/library.ts'

export type FatigueModel = 'regular' | 'literature'
export const FATIGUE_MODEL_DEFAULT: FatigueModel = 'regular'

/** Read the profile's chosen fatigue calculation model, defaulting to 'regular' when unknown. */
export function fatigueModelOf(S: { fatigueModel?: string } | null | undefined): FatigueModel {
  return S?.fatigueModel === 'literature' ? 'literature' : 'regular'
}

// Fatigue stimulus in effective hard sets, not tonnage: hypertrophy dose-response
// tracks sets near failure (~5-30 reps), while tonnage overweights heavy compounds
// (a 250x7 leg press counts ~50x a 5x12 fly for a comparable growth stimulus).
// One full session on a muscle (~8 hard sets, the per-session growth plateau)
// scores 1.0 raw unit; secondary movers count 0.4 via musclesOf weights.
export const FATIGUE_SETS_PER_UNIT = 8
// Cardio is continuous work, not one set per imported row. Keep a 30-minute row at the
// former one-row stimulus as a continuity anchor; duration then scales it linearly. This is
// an estimate for the fatigue map, not a claim that cardio minutes equal lifting sets.
export const CARDIO_MINUTES_PER_SET = 30
// Per-session cap per muscle: beyond ~10-12 sets the growth response plateaus,
// so extra junk volume must not extend the red tail linearly.
export const FATIGUE_MAX_SETS_PER_SESSION = 12
// Computational bound for the stimulus scan, not a semantic cliff: after 30 days
// even a 24h half-life muscle retains below 1e-9 of the stimulus.
export const FATIGUE_SCAN_MS = 30 * 24 * 60 * 60 * 1000
// Capacity anchors and chronic exposure look further back than the stimulus scan:
// a 90-day rolling best still knows the lifter's recent strength, and 28 days of
// exposure is the chronic side of the acute:chronic pair. Sessions older than the
// stimulus scan never emit stimulus themselves - they only inform these two.
export const FATIGUE_RIR_WINDOW_MS = 90 * 24 * 60 * 60 * 1000
export const FATIGUE_ACUTE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
export const FATIGUE_CHRONIC_WINDOW_MS = 28 * 24 * 60 * 60 * 1000
// A far-from-failure set still moves blood and practices the lift: it costs no less
// than this fraction of a hard set.
export const FATIGUE_RIR_FLOOR_WEIGHT = 0.3
// The acute:chronic gain is clamped: doubling volume at most doubles the scored
// stimulus, halving at most halves it. Maintenance (~1.0) reproduces phase-1 values.
export const FATIGUE_RATIO_MIN = 0.5
export const FATIGUE_RATIO_MAX = 2
// Prior weekly exposure for a muscle never trained in the chronic window: the novice
// anchor. A first session therefore scores amplified (unadapted), a maintained
// veteran scores ~1.0 (adapted) - the repeated-bout effect as arithmetic.
export const FATIGUE_NOVICE_WEEKLY_SETS = 4
// kg assumed for a bodyweight exercise's body mass when neither the workout nor the profile
// carries a bodyweight. Only the RIR estimate reads it (a load against the anchor), so a wrong
// guess shifts loaded and unloaded bodyweight sets together.
export const BODYWEIGHT_REF_LOAD = 75

// Exponential half-life for fatigue stimulus, per muscle. Lower body (heavier
// absolute loads, more damage) recovers slower than upper body: 10RM
// reproducibility data shows squat still down -6.6% at 36h while bench is -3.0%,
// both fully back by 48-72h. Small/core muscles share the fast 24h lane.
const FATIGUE_HL_24H = 24 * 60 * 60 * 1000
const FATIGUE_HL_30H = 30 * 60 * 60 * 1000
const FATIGUE_HL_48H = 48 * 60 * 60 * 1000
const FATIGUE_HL_BY_MUSCLE: Record<string, number> = {
  trapezius: FATIGUE_HL_30H, deltoids: FATIGUE_HL_24H, 'front-delts': FATIGUE_HL_24H, 'side-delts': FATIGUE_HL_24H, 'rear-delts': FATIGUE_HL_24H,
  chest: FATIGUE_HL_30H, lats: FATIGUE_HL_30H, 'upper-back': FATIGUE_HL_30H, serratus: FATIGUE_HL_24H,
  biceps: FATIGUE_HL_24H, triceps: FATIGUE_HL_24H, forearm: FATIGUE_HL_24H,
  abs: FATIGUE_HL_24H, obliques: FATIGUE_HL_24H, 'lower-back': FATIGUE_HL_48H,
  gluteal: FATIGUE_HL_48H, quadriceps: FATIGUE_HL_48H, hamstring: FATIGUE_HL_48H,
  adductors: FATIGUE_HL_48H, 'hip-flexors': FATIGUE_HL_24H,
  calves: FATIGUE_HL_48H, tibialis: FATIGUE_HL_24H,
}

// Literature approximation half-lives calibrated so time-to-Ready (~1.8 * halfLife after a full
// session) aligns with empirical MVC/torque recovery windows: ~36h small/postural muscles
// (including slow-twitch calves), ~50h torso/adductors, ~68h heavy lower-body & spinal erectors.
const FATIGUE_HL_20H = 20 * 60 * 60 * 1000
const FATIGUE_HL_28H = 28 * 60 * 60 * 1000
const FATIGUE_HL_38H = 38 * 60 * 60 * 1000
const FATIGUE_HL_LIT_BY_MUSCLE: Record<string, number> = {
  trapezius: FATIGUE_HL_28H, deltoids: FATIGUE_HL_20H, 'front-delts': FATIGUE_HL_20H, 'side-delts': FATIGUE_HL_20H, 'rear-delts': FATIGUE_HL_20H,
  chest: FATIGUE_HL_28H, lats: FATIGUE_HL_28H, 'upper-back': FATIGUE_HL_28H, serratus: FATIGUE_HL_20H,
  biceps: FATIGUE_HL_20H, triceps: FATIGUE_HL_20H, forearm: FATIGUE_HL_20H,
  abs: FATIGUE_HL_20H, obliques: FATIGUE_HL_20H, 'lower-back': FATIGUE_HL_38H,
  gluteal: FATIGUE_HL_38H, quadriceps: FATIGUE_HL_38H, hamstring: FATIGUE_HL_38H,
  adductors: FATIGUE_HL_28H, 'hip-flexors': FATIGUE_HL_20H,
  calves: FATIGUE_HL_20H, tibialis: FATIGUE_HL_20H,
}

/** Exponential half-life for fatigue stimulus of one muscle. */
export function fatigueHalfLifeOf(slug: string, model: FatigueModel = 'regular'): number {
  if (model === 'literature') return FATIGUE_HL_LIT_BY_MUSCLE[slug] || FATIGUE_HL_28H
  return FATIGUE_HL_BY_MUSCLE[slug] || FATIGUE_HL_30H
}

/** Separate systemic / CNS fatigue constants (never mixed into per-muscle local fatigue). */
export const CNS_HALF_LIFE_MS = 32 * 60 * 60 * 1000
export const CNS_UNITS_PER_SESSION = 18
export const CNS_NOVICE_WEEKLY_UNITS = 20
export const CNS_RATIO_MIN = 0.6
export const CNS_RATIO_MAX = 1.6
export const CNS_STATES = Object.freeze({
  FRESH: 'fresh',
  PUSHABLE: 'pushable',
  TAXED: 'taxed',
})

/** Period after training during which retained strength remains at full value. */
export const STRENGTH_FULL_MS = 1209600000

/** Exponential half-life for retained strength after the full-retention period. */
export const STRENGTH_HALF_LIFE_MS = 2419200000

/** Minimum retained-strength value for an untrained or fully detrained muscle. */
export const STRENGTH_FLOOR = 0.5

/**
 * Stable labels for consumer fatigue buckets: values below 0.25 are ready, values from 0.25
 * through 0.5 are recovering, and values above 0.5 are fatigued.
 */
export const FATIGUE_STATES = Object.freeze({
  READY: 'ready',
  RECOVERING: 'recovering',
  FATIGUED: 'fatigued',
})

/**
 * Return exponential decay expressed as a fraction of one half-life.
 *
 * @param {number} ageMs Elapsed age of the stimulus in milliseconds.
 * @param {number} halfLifeMs Duration of one half-life in milliseconds.
 * @returns {number} Remaining fraction, using the exact `0.5 ** (age / halfLife)` formula.
 */
export function halfLifeDecay(ageMs: number, halfLifeMs: number): number {
  return 0.5 ** (ageMs / halfLifeMs)
}

// The v2 data contract has one timestamp per workout, not per set. history.js owns the rule
// (workoutAt) so fatigue, strength, effort.js and Stats all read the same stimulus time: a
// start of 0 is a real timestamp, and a date-only workout is local noon rather than UTC
// midnight, which is the previous day west of Greenwich.
const workoutTimestamp = workoutAt

function emptyMuscleMap(value: number): MuscleWeights {
  return Object.fromEntries(MUSCLES.map(slug => [slug, value]))
}

// Current catalogue metadata stays authoritative. Finished entries retain a nested muscle
// snapshot specifically so deleted custom exercises can still contribute to recovery maps.
function exerciseFor(entry: Entry | null | undefined): Exercise | Entry | null | undefined {
  return EXIDX[entry?.id!] || entry
}

export const LB_TO_KG = 0.45359237

function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

// Unit stamps live on the set, the target, the entry, or the workout; profile unit
// comes through opts. The anchor compares loads across sessions (and mixed-unit
// imports alternate kg/lb rows), so every load is canonicalised to kg first -
// 176 lb must anchor like 80 kg, not like 176 kg.
// Stats reads every set of the whole history through these (estimated effort), so they stay
// plain loops over a fixed key list.
const UNIT_KEYS = ['unit', 'u', 'weightUnit', 'weight_unit', 'loadUnit']
const stamped = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== ''

function unitOf(...records: unknown[]): unknown {
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i]
    if (!record || typeof record !== 'object') continue
    for (let k = 0; k < UNIT_KEYS.length; k += 1) {
      if (stamped((record as Record<string, unknown>)[UNIT_KEYS[k]!])) return (record as Record<string, unknown>)[UNIT_KEYS[k]!]
    }
  }
  return 'kg'
}

function isPounds(unit: unknown): boolean {
  if (unit === 'kg' || unit === undefined || unit === null) return false
  if (unit === 'lb') return true
  return /^(?:lb|lbs|pound|pounds)$/i.test(String(unit).trim())
}

function kgOf(value: unknown, unit: unknown): number {
  const n = numeric(value)
  if (n === null) return 0
  return Math.max(0, n) * (isPounds(unit) ? LB_TO_KG : 1)
}

// A bodyweight value stamped on a workout is the best historical value. When old records do not
// carry one, use the current profile's canonical bodyweight supplied by Stats, then the stable
// fallback. `bodyweightKg` is already canonical; `bodyweight` is accepted for callers that
// provide a display-unit value explicitly.
function bodyweightKgFor(workout: Workout | null | undefined, opts: FatigueOpts = {}, stampedLoadUnit?: unknown): number {
  const stamped = numeric(workout?.bw) ?? numeric(workout?.bodyweight)
  if (stamped !== null) {
    return kgOf(stamped, unitOf(
      { unit: workout?.bwUnit },
      { unit: workout?.bodyweightUnit },
      workout,
      stampedLoadUnit && { unit: stampedLoadUnit },
      opts,
    ))
  }
  const canonical = numeric(opts.bodyweightKg)
  if (canonical !== null) return Math.max(0, canonical)
  const display = numeric(opts.bodyweight)
  if (display !== null) return kgOf(display, opts.bodyweightUnit || opts.unit || opts.profileUnit)
  return BODYWEIGHT_REF_LOAD
}

function bodyweightTarget(entry: Entry | null | undefined): boolean | null {
  const target = entry?.target
  if (target && Object.prototype.hasOwnProperty.call(target, 'bodyweight')) return !!target.bodyweight
  if (entry && Object.prototype.hasOwnProperty.call(entry, 'bodyweight')) return !!entry.bodyweight
  return null
}

function hasUnitStamp(...records: unknown[]): boolean {
  return records.some(record => record && typeof record === 'object'
    && UNIT_KEYS.some(key => Object.prototype.hasOwnProperty.call(record, key) && stamped((record as Record<string, unknown>)[key])))
}

function bodyweightConfigured(ex: Exercise | Entry | null | undefined, entry: Entry | null | undefined, set: SetRow | null | undefined, workout: Workout | null | undefined, opts: FatigueOpts = {}): boolean {
  const configured = bodyweightTarget(entry)
  if (configured !== null) return configured
  // Only a catalogue bodyweight exercise can count body mass by default; nothing below matters
  // for the rest, and Stats asks this for every set in the history.
  if (ex?.eq !== 'body weight') return false
  // Before target.bodyweight was persisted, a positive `w` on a catalogue bodyweight exercise
  // already meant an explicitly entered load. Keep those rows compatible when no body-mass
  // context is available; a stamped workout or a profile bodyweight makes the intended total-load
  // semantics unambiguous even for old entries.
  const added = kgOf(set?.w, unitOf(set, entry?.target, entry, workout, opts))
  const hasBodyweightContext = numeric(workout?.bw) !== null
    || numeric(workout?.bodyweight) !== null
    || numeric(opts.bodyweightKg) !== null
    || numeric(opts.bodyweight) !== null
    || hasUnitStamp(set, entry?.target, entry, workout)
  return ex?.eq === 'body weight' && (added === 0 || hasBodyweightContext)
}

// The load a row actually moved, in kg: its own `w` canonicalised from whatever unit is stamped
// nearest, plus the body mass when the exercise is configured as bodyweight. `row` is the set
// itself, one side of a side set, or a drop; whether the exercise counts body mass is decided by
// the parent set so a drop never flips the semantics of its own row. Without the body mass a
// weighted dip's back-off (+10 kg after +20 kg) would read as RIR 10 against a 20 kg "max".
function loadKgFor(ex: Exercise | Entry | null | undefined, entry: Entry | null | undefined, set: SetRow | null | undefined, workout: Workout | null | undefined, opts: FatigueOpts = {}, row: SetRow | null | undefined = set): number {
  const rowUnit = unitOf(row, set, entry?.target, entry, workout, opts)
  const addedKg = kgOf(row?.w, rowUnit)
  if (!bodyweightConfigured(ex, entry, set, workout, opts)) return addedKg
  const loadUnit = hasUnitStamp(row, set, entry?.target, entry) ? rowUnit : undefined
  return bodyweightKgFor(workout, opts, loadUnit) + addedKg
}

// Literature nonlinear proximity-to-failure curve (Refalo/Helms et al.): failure (0 RIR) carries
// ~2x the acute neuromuscular cost of 3 RIR, and easy sets taper cleanly to 0 past RIR 8 so
// light warm-ups estimated from the top set contribute negligible fatigue.
const LIT_RIR_CURVE: readonly [number, number][] = [
  [0, 1.30],
  [1, 1.00],
  [2, 0.80],
  [3, 0.65],
  [4, 0.45],
  [5, 0.25],
  [6, 0.12],
  [7, 0.05],
  [8, 0.00],
]

// CNS-specific proximity-to-failure curve: slightly steeper jump at 0 RIR and faster drop-off
// for submaximal sets (central drive is taxed primarily near failure or very high %1RM).
const CNS_RIR_CURVE: readonly [number, number][] = [
  [0, 1.35],
  [1, 1.00],
  [2, 0.72],
  [3, 0.50],
  [4, 0.30],
  [5, 0.15],
  [6, 0.06],
  [7, 0.00],
]

function interpolateCurve(curve: readonly [number, number][], rir: number): number {
  if (rir <= curve[0]![0]) return curve[0]![1]
  const last = curve[curve.length - 1]!
  if (rir >= last[0]) return last[1]
  for (let i = 1; i < curve.length; i += 1) {
    const [x0, y0] = curve[i - 1]!
    const [x1, y1] = curve[i]!
    if (rir <= x1) return y0 + (y1 - y0) * (rir - x0) / (x1 - x0)
  }
  return last[1]
}

/**
 * How much of a hard set a proximity-to-failure reading is worth. Logged effort
 * (`rir`/`rpe` via effort.js) always wins; otherwise the RIR is estimated against
 * the exercise's 90-day rolling best (see `estimateSetRir`).
 *
 * - `'regular'`: flat 1.0 for RIR <= 3, linear down to 0.3 at RIR >= 6, 1.0 when unknown.
 * - `'literature'`: nonlinear curve (0->1.30, 1->1.00, 2->0.80, 3->0.65, ..., 8+->0.00), 0.85 when unknown.
 */
export function rirWeightFor(rir: number | null | undefined, model: FatigueModel = 'regular'): number {
  if (model === 'literature') {
    if (rir == null) return 0.85
    return interpolateCurve(LIT_RIR_CURVE, rir)
  }
  if (rir == null) return 1
  if (rir <= HARD_RIR) return 1
  if (rir >= 6) return FATIGUE_RIR_FLOOR_WEIGHT
  return 1 - (1 - FATIGUE_RIR_FLOOR_WEIGHT) * (rir - HARD_RIR) / (6 - HARD_RIR)
}

// Warm-up RIR estimation for the literature model: compares the warm-up load & reps against the
// exercise's 1RM anchor (which includes the session's top set) using inverse Epley up to 30 reps,
// so light warm-ups (e.g. 40kg x 15 vs 100kg 1RM) estimate RIR 10 -> 0.0, while a heavy last
// warm-up (75kg x 5 vs 100kg 1RM) estimates RIR 5 -> ~0.25.
function estimateWarmupRir(set: { w?: unknown; r?: unknown; unit?: unknown } | null | undefined, anchorKg: number | null | undefined, unit?: unknown): number | null {
  const w = numeric(set?.w)
  const r = numeric(set?.r)
  if (!(anchorKg! > 0) || !(w! > 0) || !(r! >= 1) || r! > 30) return null
  const wKg = kgOf(w, unit ?? set?.unit)
  if (!(wKg > 0)) return null
  const maxReps = 30 * (anchorKg! / wKg - 1)
  return Math.min(10, Math.max(0, maxReps - r!))
}

const ZERO_FATIGUE_CATS = new Set(['stretching', 'mobility', 'rehab'])
/**
 * Category multiplier for the literature model. Calisthenics (pull-ups, dips, push-ups), strength,
 * olympic, plyometrics, isometric, cardio and combat stay at 1.0; stretching/mobility/rehab score 0
 * unless the lifter explicitly logged RIR/Failure.
 */
export function categoryFactorFor(ex: Exercise | Entry | null | undefined, hasLoggedEffort = false): number {
  if (hasLoggedEffort) return 1
  const cat = typeof (ex as Exercise)?.cat === 'string' ? (ex as Exercise).cat!.toLowerCase() : ''
  if (!cat) return 1
  if (ZERO_FATIGUE_CATS.has(cat)) return 0
  if (cat === 'yoga') return 0.2
  if (cat === 'pilates') return 0.4
  return 1
}

const AXIAL_EQ = new Set(['barbell', 'olympic barbell', 'trap bar', 'ez barbell', 'kettlebell'])
const SUPPORTED_EQ = new Set(['cable', 'leverage machine', 'smith machine', 'band', 'resistance band', 'sled machine'])
const LOWER_AXIAL_MUSCLES = new Set(['lower-back', 'quadriceps', 'hamstring', 'gluteal'])

/**
 * Local-demand multiplier (Tier 2, literature model): heavy free-weight axial compounds carry a
 * modest local/structural premium (1.15x), supported single-joint isolations a slight discount (0.90x).
 */
export function exerciseDemandOf(ex: Exercise | Entry | null | undefined, weights: MuscleWeights = musclesOf(ex)): number {
  const eq = typeof (ex as Exercise)?.eq === 'string' ? (ex as Exercise).eq!.toLowerCase() : ''
  const slugs = Object.keys(weights).filter(s => (weights[s] || 0) > 0)
  const count = slugs.length
  const hasLowerAxial = slugs.some(s => LOWER_AXIAL_MUSCLES.has(s))
  const hasSpine = slugs.includes('lower-back')
  if (AXIAL_EQ.has(eq) && ((hasLowerAxial && count >= 3) || count >= 4)) return 1.15
  if (SUPPORTED_EQ.has(eq) && count <= 2 && !hasSpine) return 0.90
  return 1
}

/**
 * Systemic / CNS demand factor per exercise (separate from local muscle fatigue):
 * heavy axial/olympic free-weight compounds (1.5) >> multi-joint compounds (1.0) >> isolations (0.35).
 */
export function exerciseCnsFactor(ex: Exercise | Entry | null | undefined, weights: MuscleWeights = musclesOf(ex)): number {
  const eq = typeof (ex as Exercise)?.eq === 'string' ? (ex as Exercise).eq!.toLowerCase() : ''
  const cat = typeof (ex as Exercise)?.cat === 'string' ? (ex as Exercise).cat!.toLowerCase() : ''
  const slugs = Object.keys(weights).filter(s => (weights[s] || 0) > 0)
  const count = slugs.length
  const hasLowerAxial = slugs.some(s => LOWER_AXIAL_MUSCLES.has(s))
  if (cat === 'olympic') return 1.5
  if (AXIAL_EQ.has(eq) && ((hasLowerAxial && count >= 3) || count >= 4)) return 1.5
  if (cat === 'plyometrics' || count >= 3 || (AXIAL_EQ.has(eq) && count >= 2) || (eq === 'sled machine' && count >= 2)) return 1.0
  return 0.35
}

const isDropRow = (row: SetRow | null | undefined): boolean => !!(row as { isDrop?: unknown } | null | undefined)?.isDrop

// Soft tail past 12 sets in the literature model: hypertrophy plateaus around 10-12 sets,
// NOT fatigue, so junk volume continues adding recovery cost (diminished slightly, capped at 20).
const softCapSessionSets = (s: number): number =>
  s <= FATIGUE_MAX_SETS_PER_SESSION
    ? s
    : Math.min(20, FATIGUE_MAX_SETS_PER_SESSION + (s - FATIGUE_MAX_SETS_PER_SESSION) * 0.6)

/**
 * Estimate a set's reps in reserve from a capacity anchor (Epley inverse, both in
 * kg so mixed-unit histories anchor correctly). The anchor is the exercise's recent
 * best 1RM estimate, so `80x8` against a 110 max reads ~RIR 3 while the same set
 * against a 100 max reads failure. Returns null wherever an honest answer is
 * impossible: no anchor, no load, no reps, or above the rep cap (where estimators
 * diverge past 10%).
 *
 * @param {{w?: number, r?: number}} set A completed set with load and reps.
 * @param {number|null} anchorKg Recent best 1RM estimate for the exercise, in kg.
 * @returns {{rir: number, source: 'estimated'}|null} Clamped RIR in [0, 10].
 */
export function estimateSetRir(set: { w?: unknown; r?: unknown; unit?: unknown } | null | undefined, anchorKg: number | null | undefined, unit?: unknown): { rir: number; source: 'estimated' } | null {
  const w = numeric(set?.w)
  const r = numeric(set?.r)
  if (!(anchorKg! > 0) || !(w! > 0) || !(r! >= 1) || r! > REP_CAP) return null
  const wKg = kgOf(w, unit ?? set?.unit)
  if (!(wKg > 0)) return null
  const maxReps = 30 * (anchorKg! / wKg - 1)
  const rir = Math.min(10, Math.max(0, maxReps - r!))
  return { rir, source: 'estimated' }
}

// One session's per-muscle stimulus in quality-weighted effective sets. Every
// completed set counts (warm-ups included: mechanical work is mechanical work, but a
// row flagged as warm-up without a logged effort is far from failure by definition and
// costs the floor weight even when no anchor exists yet to estimate it from);
// drop-set drops count as extra sets; rest-pause `clusters` are NOT extra because
// the row's own set already totals every burst (see applyIntensifierPlan/history.js).
// Cardio rows scale by duration; timed holds still count as one set. Each set is
// scaled by its RIR weight: logged effort first, estimated RIR second, full credit
// when intensity is unknowable (rings, load-less imports). Anchors come
// from the 90-day window ending at this session, never from its future.
function sessionEffSets(
  workout: Workout,
  anchors: Map<string, number> | undefined,
  opts: FatigueOpts = {},
  novelExercises: Set<string> | null = null,
): MuscleWeights {
  const model = opts.model === 'literature' ? 'literature' : 'regular'
  const sums = emptyMuscleMap(0)
  const score = (row: SetRow, set: SetRow, entry: Entry, ex: Exercise | Entry | null | undefined, weights: MuscleWeights, requireDone = true, forceDrop = false) => {
    if (requireDone && row?.done !== true) return
    let count: number
    if (model === 'literature') {
      const logged = rirOf(row)
      const catFactor = categoryFactorFor(ex, logged != null)
      if (!(catFactor > 0)) return
      const isDrop = forceDrop || isDropRow(row)
      if (isDrop) {
        // Drop sets happen immediately after failure with zero rest; comparing their lighter weight
        // to a fresh 1RM reads them as "easy RIR 10", so score them directly as pre-exhausted work.
        count = logged != null ? Math.min(0.95, rirWeightFor(logged, 'literature')) : 0.80
      } else if (isWarmupRow(set)) {
        // Warm-ups estimate their RIR against the exercise's 1RM anchor (including today's top set):
        // empty bar -> RIR 10 -> 0.0, while a heavy last warm-up (e.g. 75% x 5) -> RIR 5 -> ~0.25.
        if (logged != null) {
          count = rirWeightFor(logged, 'literature')
        } else {
          const anchor = anchors?.get(entry?.id!)
          const loadKg = loadKgFor(ex, entry, set, workout, opts, row)
          const est = estimateWarmupRir({ w: loadKg, r: row?.r }, anchor, 'kg')
          count = est != null ? rirWeightFor(est, 'literature') : 0
        }
      } else {
        const resolved = resolveSetRir(row, set, entry, workout, anchors, opts)
        count = rirWeightFor(resolved?.rir, 'literature')
      }
      const demand = exerciseDemandOf(ex, weights)
      const novelty = novelExercises && entry?.id && novelExercises.has(entry.id) ? 1.20 : 1
      count *= catFactor * demand * novelty
    } else {
      const resolved = resolveSetRir(row, set, entry, workout, anchors, opts)
      count = resolved?.source !== 'logged' && isWarmupRow(set)
        ? FATIGUE_RIR_FLOOR_WEIGHT
        : rirWeightFor(resolved?.rir, 'regular')
    }
    if (!(count > 0)) return
    const mode = modeOf({ ...(entry?.target || {}), id: entry?.id })
    const minutes = Number(row?.min)
    const durationScale = mode === 'cardio' && Number.isFinite(minutes)
      ? Math.max(0, minutes) / CARDIO_MINUTES_PER_SET
      : 1
    for (const [slug, weight] of Object.entries(weights)) {
      if (Object.prototype.hasOwnProperty.call(MUSCLES_BY_SLUG, slug)) sums[slug]! += count * durationScale * weight
    }
  }
  for (const entry of workout?.entries || []) {
    const ex = exerciseFor(entry)
    const weights = musclesOf(ex)
    for (const set of entry.sets || []) {
      score(set, set, entry, ex, weights)
      // Drop-set drops carry their own load against the same anchor - extra work at
      // a discount, never double-counted. Drops carry no done flag of their own;
      // performed as part of a done set, they count unconditionally.
      if (set?.done === true) for (const drop of dropsOf(set)) score(drop as SetRow, set, entry, ex, weights, false, true)
    }
  }
  for (const slug of MUSCLES) {
    sums[slug] = model === 'literature'
      ? softCapSessionSets(sums[slug]!)
      : Math.min(sums[slug]!, FATIGUE_MAX_SETS_PER_SESSION)
  }
  return sums
}

// Best Epley estimate per exercise inside one session, in kg (body mass included for
// bodyweight work, see loadKgFor). Epley on purpose, not onerm's weighted blend: the RIR
// estimate inverts this same formula, so the set that set the anchor reads RIR 0. Session-local, so a
// 90-day-old import can never reweight today's anchor - only sessions inside the
// anchor window ending at the scored session contribute. Assistance work has no
// 1RM (the load is help received) and stays out, matching onerm.js.
//
// A logged rating calibrates the anchor: done plus left is the set's true rep
// capacity, so the estimate runs on effective reps (a set taken to failure adds
// nothing; an unrated set keeps its raw reps, exactly as before). The inversion
// stays consistent, so the set that set the anchor reads its logged RIR back -
// and an unrated twin of a rated set reads the same RIR. Past the rep cap an
// easy rated set anchors nothing, which is the honest answer (work capacity,
// not strength), matching estimate1RM.
function sessionBests(workout: Workout, opts: FatigueOpts = {}): Map<string, number> {
  const best = new Map<string, number>()
  const consider = (ex: Exercise | Entry | null | undefined, set: SetRow, entry: Entry, exId: string) => {
    if (set?.done !== true) return
    const sides = isSideSet(set) ? [set.sides.L, set.sides.R].filter(s => s?.done === true) : [set]
    for (const side of sides) {
      const reps = numeric(side?.r)
      const logged = rirOf(side) ?? rirOf(set)
      const effective = reps != null && logged != null ? reps + logged : reps
      const est = estimate1RM(loadKgFor(ex, entry, set, workout, opts, side), effective)
      if (est !== null && (!best.has(exId) || est > best.get(exId)!)) best.set(exId, est)
    }
  }
  for (const entry of workout?.entries || []) {
    if (isAssisted(entry?.id ? { id: entry.id } : entry)) continue
    const ex = exerciseFor(entry)
    for (const set of entry.sets || []) consider(ex, set, entry, entry.id)
  }
  return best
}

/**
 * Capacity anchors per workout: the 90-day rolling best 1RM estimate per exercise,
 * in kg, keyed by the workout object. One chronological pass - later sessions never
 * leak into earlier anchors. Powers both fatigue scoring and estimated-effort stats;
 * unrated histories without any estimable set simply get empty maps (full credit).
 *
 * @param {Array<object>} workouts Workout history.
 * @param {{unit?: string, bodyweightKg?: number}} opts Profile unit for unstamped loads and the
 * profile bodyweight for bodyweight exercises (the same options fatigueOf takes).
 * @returns {Map<object, Map<string, number>>} Workout -> exercise id -> anchor.
 */
export function anchorsByWorkout(workouts: Workout[] | null | undefined, opts: FatigueOpts = {}): Map<Workout, Map<string, number>> {
  const ordered = (workouts || [])
    .map((workout, index) => ({ workout, index, timestamp: workoutTimestamp(workout) }))
    .filter(item => Number.isFinite(item.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index)
  const bests = ordered.map(item => sessionBests(item.workout, opts))
  const out = new Map<Workout, Map<string, number>>()
  // `ordered` is sorted by time, so the window's first workout only ever moves forward: each
  // workout looks back over its own 90 days instead of visiting the whole history to skip it.
  let lo = 0
  ordered.forEach((item, i) => {
    const anchors = new Map<string, number>()
    while (lo < i && ordered[lo]!.timestamp <= item.timestamp - FATIGUE_RIR_WINDOW_MS) lo += 1
    for (let j = lo; j <= i; j += 1) {
      if (ordered[j]!.timestamp <= item.timestamp - FATIGUE_RIR_WINDOW_MS) continue
      for (const [exId, est] of bests[j]!) {
        if (!anchors.has(exId) || est > anchors.get(exId)!) anchors.set(exId, est)
      }
    }
    out.set(item.workout, anchors)
  })
  return out
}

/**
 * One set's RIR with its provenance: logged effort first, Epley-inverse estimate
 * against the workout's anchors second, null when intensity is unknowable. The same
 * precedence fatigue scoring uses, so stats and the map never disagree about a set.
 */
export function resolveSetRir(row: SetRow | null | undefined, set: SetRow | null | undefined, entry: Entry | null | undefined, workout: Workout | null | undefined, anchors: Map<string, number> | null | undefined, opts: FatigueOpts = {}): SetRir | null {
  const logged = rirOf(row)
  if (logged != null) return { rir: logged, source: 'logged' }
  const anchor = anchors?.get(entry?.id!)
  if (!(anchor! > 0)) return null
  // Same load rule as the anchor: canonical kg, body mass included for bodyweight work.
  const loadKg = loadKgFor(exerciseFor(entry), entry, set || row, workout, opts, row)
  return estimateSetRir({ w: loadKg, r: row?.r }, anchor, 'kg')
}

// Build normalised stimuli in workout order. Each session is scored from its own
// quality-weighted sets against the fixed full-session unit, multiplied by the
// acute:chronic gain left by strictly earlier exposure: a session that doubles the
// recent weekly rate scores up to twice, a deload down to half, maintenance
// reproduces phase-1 values. Stimuli stay non-negative and every window is
// causal, so rest still never increases fatigue and out-of-scan imports stay
// irrelevant - but deleting a mid-history workout can now re-score later sessions
// through their anchors and gains (adaptation is history-dependent by design).
// Deleting the latest session still never increases anything: earlier windows end
// before it.
function workoutDoneExIds(workout: Workout): Set<string> {
  const ids = new Set<string>()
  for (const entry of workout?.entries || []) {
    if (!entry?.id) continue
    if ((entry.sets || []).some(set => set?.done === true && !isWarmupRow(set))) ids.add(entry.id)
  }
  return ids
}

function fatigueStimuli(workouts: Workout[] | null | undefined, current: number, opts: FatigueOpts = {}): Record<string, FatigueEvent[]> {
  const model = opts.model === 'literature' ? 'literature' : 'regular'
  const scanCutoff = current - FATIGUE_SCAN_MS
  // The pool covers every window a scored session can read: its anchor reaches 90d
  // back from its own timestamp, and the oldest scored session is 30d old, so the
  // pool spans 120d. Narrower would let sessions age out of anchors as `now' advances
  // and fatigue would rise during rest.
  const poolCutoff = current - (FATIGUE_SCAN_MS + FATIGUE_RIR_WINDOW_MS)
  const pool = (workouts || [])
    .map((workout, index) => ({ workout, index, timestamp: workoutTimestamp(workout) }))
    .filter(item => Number.isFinite(item.timestamp) && item.timestamp > poolCutoff)
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index)
  const scored = pool.filter(item => item.timestamp > scanCutoff)
  const byWorkout = anchorsByWorkout(pool.map(item => item.workout), opts)
  const doneExPerWorkout = model === 'literature' ? pool.map(item => workoutDoneExIds(item.workout)) : null
  const effSets = pool.map((item, idx) => {
    if (model !== 'literature') return sessionEffSets(item.workout, byWorkout.get(item.workout), opts)
    // Repeated-bout novelty: for active lifters (at least 1 prior workout in the past 28 days),
    // flag any exercise not performed in those prior 28 days for a 1.20x EIMD multiplier.
    let hasPrior = false
    const seen = new Set<string>()
    for (let j = idx - 1; j >= 0; j -= 1) {
      const age = item.timestamp - pool[j]!.timestamp
      if (age > FATIGUE_CHRONIC_WINDOW_MS) break
      if (age <= 0) continue
      hasPrior = true
      for (const id of doneExPerWorkout![j]!) seen.add(id)
    }
    let novel: Set<string> | null = null
    if (hasPrior) {
      novel = new Set<string>()
      for (const id of doneExPerWorkout![idx]!) {
        if (!seen.has(id)) novel.add(id)
      }
    }
    return sessionEffSets(item.workout, byWorkout.get(item.workout), opts, novel)
  })
  const byMuscle: Record<string, FatigueEvent[]> = Object.fromEntries(MUSCLES.map(slug => [slug, []]))

  for (const item of scored) {
    const i = pool.indexOf(item)
    const acute = emptyMuscleMap(0)
    const chronic = emptyMuscleMap(0)
    for (let j = 0; j <= i; j += 1) {
      const age = item.timestamp - pool[j]!.timestamp
      if (age < 0 || age > FATIGUE_CHRONIC_WINDOW_MS) continue
      for (const slug of MUSCLES) {
        if (age <= FATIGUE_ACUTE_WINDOW_MS) {
          acute[slug]! += effSets[j]![slug]!
          // Regular mode keeps coupled ACWR (acute inside chronic); literature uncouples chronic
          // to strictly prior weeks (days 8-28) per Impellizzeri et al.
          if (model !== 'literature') chronic[slug]! += effSets[j]![slug]!
        } else {
          chronic[slug]! += effSets[j]![slug]!
        }
      }
    }
    const chronicWeeks = model === 'literature' ? 3 : 4
    for (const slug of MUSCLES) {
      const stimulus = effSets[i]![slug]!
      if (!(stimulus > 0)) continue
      const gain = Math.min(
        FATIGUE_RATIO_MAX,
        Math.max(
          FATIGUE_RATIO_MIN,
          (acute[slug]! + FATIGUE_NOVICE_WEEKLY_SETS) / (chronic[slug]! / chronicWeeks + FATIGUE_NOVICE_WEEKLY_SETS),
        ),
      )
      byMuscle[slug]!.push({ slug, timestamp: item.timestamp, stimulus: stimulus / FATIGUE_SETS_PER_UNIT * gain })
    }
  }
  // Sport outside the gym (lib/activities.js activityStimuli: a run, a football match), already in
  // hard-set equivalents per muscle. No acute:chronic gain (there is no lifting history to adapt
  // against), the same per-session cap as a workout, the same causal window.
  for (const a of opts.activities || []) {
    const ts = Number(a?.timestamp)
    if (!(ts > scanCutoff) || ts > current || !a!.sets) continue
    for (const [slug, v] of Object.entries(a!.sets)) {
      if (!Object.prototype.hasOwnProperty.call(MUSCLES_BY_SLUG, slug) || !(v > 0)) continue
      byMuscle[slug]!.push({ slug, timestamp: ts, stimulus: Math.min(v, FATIGUE_MAX_SETS_PER_SESSION) / FATIGUE_SETS_PER_UNIT })
    }
  }
  return byMuscle
}

const MUSCLES_BY_SLUG = Object.fromEntries(MUSCLES.map(slug => [slug, true]))

function fatigueValue(events: FatigueEvent[], now: number, slug: string, model: FatigueModel = 'regular'): number {
  if (!events.length) return 0
  const halfLife = fatigueHalfLifeOf(slug, model)
  events.sort((a, b) => a.timestamp - b.timestamp)

  let value = 0
  let lastTimestamp = events[0]!.timestamp
  for (const event of events) {
    value *= halfLifeDecay(event.timestamp - lastTimestamp, halfLife)
    value += event.stimulus
    lastTimestamp = event.timestamp
  }
  value *= halfLifeDecay(Math.max(0, now - lastTimestamp), halfLife)
  // Normalise the accumulated stimulus to a saturating fatigue level: more sets start
  // higher but never pin, and the value fades asymptotically - no window-edge cliff.
  return 1 - Math.exp(-value)
}

export function fatigueOf(workouts: Workout[] | null | undefined, now: Millis, opts: FatigueOpts = {}): MuscleWeights {
  const current = Number(now)
  const result = emptyMuscleMap(0)
  if (!Number.isFinite(current)) return result
  const model = opts.model === 'literature' ? 'literature' : 'regular'
  const byMuscle = fatigueStimuli(workouts, current, opts)
  for (const slug of MUSCLES) result[slug] = fatigueValue(byMuscle[slug]!, current, slug, model)
  return result
}

// Weighted CNS units generated by a single workout (completely separate from local muscle fatigue).
function sessionCnsUnits(workout: Workout, anchors: Map<string, number> | undefined, opts: FatigueOpts = {}): number {
  let total = 0
  const score = (row: SetRow, set: SetRow, entry: Entry, ex: Exercise | Entry | null | undefined, weights: MuscleWeights, requireDone = true, forceDrop = false) => {
    if (requireDone && row?.done !== true) return
    const logged = rirOf(row)
    const catFactor = categoryFactorFor(ex, logged != null)
    if (!(catFactor > 0)) return
    const cnsFactor = exerciseCnsFactor(ex, weights)
    const isDrop = forceDrop || isDropRow(row)
    let rirMult: number
    if (isDrop) {
      rirMult = logged != null ? Math.min(0.85, interpolateCurve(CNS_RIR_CURVE, logged)) : 0.70
    } else if (isWarmupRow(set)) {
      if (logged != null) {
        rirMult = interpolateCurve(CNS_RIR_CURVE, logged)
      } else {
        const anchor = anchors?.get(entry?.id!)
        const loadKg = loadKgFor(ex, entry, set, workout, opts, row)
        const est = estimateWarmupRir({ w: loadKg, r: row?.r }, anchor, 'kg')
        rirMult = est != null ? interpolateCurve(CNS_RIR_CURVE, est) : 0
      }
    } else {
      const resolved = resolveSetRir(row, set, entry, workout, anchors, opts)
      rirMult = resolved ? interpolateCurve(CNS_RIR_CURVE, resolved.rir) : 0.80
    }
    if (!(rirMult > 0)) return
    // Heavy low-rep compounds (1-5 reps near failure) carry extra central/neural demand.
    const reps = numeric(row?.r)
    const resolvedRir = logged ?? (isWarmupRow(set) || isDrop ? null : resolveSetRir(row, set, entry, workout, anchors, opts)?.rir ?? null)
    const heavyBonus = !isWarmupRow(set) && !isDrop && cnsFactor >= 1.0 && reps != null && reps >= 1 && reps <= 5 && (resolvedRir == null || resolvedRir <= 2)
      ? 1.15
      : 1
    const mode = modeOf({ ...(entry?.target || {}), id: entry?.id })
    const minutes = Number(row?.min)
    const durationScale = mode === 'cardio' && Number.isFinite(minutes)
      ? Math.max(0, minutes) / CARDIO_MINUTES_PER_SET
      : 1
    total += cnsFactor * rirMult * heavyBonus * catFactor * durationScale
  }
  for (const entry of workout?.entries || []) {
    const ex = exerciseFor(entry)
    const weights = musclesOf(ex)
    for (const set of entry.sets || []) {
      score(set, set, entry, ex, weights)
      if (set?.done === true) for (const drop of dropsOf(set)) score(drop as SetRow, set, entry, ex, weights, false, true)
    }
  }
  return total
}

/**
 * Separate whole-body systemic / CNS fatigue (0..1), independent of per-muscle local fatigue.
 * Driven primarily by heavy axial/multi-joint compounds, sets near/at failure, and low-rep
 * heavy neural work, with uncoupled systemic ACWR and a 32h half-life. Also returns recent
 * contributing sessions so both local and CNS calculations can be inspected independently.
 */
export function cnsFatigueOf(workouts: Workout[] | null | undefined, now: Millis, opts: FatigueOpts = {}): CnsFatigueResult {
  const current = Number(now)
  if (!Number.isFinite(current)) {
    return { value: 0, raw: 0, halfLifeMs: CNS_HALF_LIFE_MS, sessions: [] }
  }
  const scanCutoff = current - FATIGUE_SCAN_MS
  const poolCutoff = current - (FATIGUE_SCAN_MS + FATIGUE_RIR_WINDOW_MS)
  const pool = (workouts || [])
    .map((workout, index) => ({ workout, index, timestamp: workoutTimestamp(workout) }))
    .filter(item => Number.isFinite(item.timestamp) && item.timestamp > poolCutoff && item.timestamp <= current)
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index)
  const byWorkout = anchorsByWorkout(pool.map(item => item.workout), opts)
  const units = pool.map(item => sessionCnsUnits(item.workout, byWorkout.get(item.workout), opts))

  const events: { id?: string; name?: string; timestamp: number; rawUnits: number; gain: number; stimulus: number }[] = []
  for (let i = 0; i < pool.length; i += 1) {
    const item = pool[i]!
    if (item.timestamp <= scanCutoff) continue
    const rawUnits = units[i]!
    if (!(rawUnits > 0)) continue
    let acute = 0
    let chronic = 0
    for (let j = 0; j <= i; j += 1) {
      const age = item.timestamp - pool[j]!.timestamp
      if (age < 0 || age > FATIGUE_CHRONIC_WINDOW_MS) continue
      if (age <= FATIGUE_ACUTE_WINDOW_MS) acute += units[j]!
      else chronic += units[j]!
    }
    const gain = Math.min(
      CNS_RATIO_MAX,
      Math.max(CNS_RATIO_MIN, (acute + CNS_NOVICE_WEEKLY_UNITS) / (chronic / 3 + CNS_NOVICE_WEEKLY_UNITS)),
    )
    const rawName = item.workout?.name ?? item.workout?.rname
    events.push({
      id: typeof item.workout?.id === 'string' ? item.workout.id : undefined,
      name: typeof rawName === 'string' && rawName ? rawName : undefined,
      timestamp: item.timestamp,
      rawUnits,
      gain,
      stimulus: (rawUnits / CNS_UNITS_PER_SESSION) * gain,
    })
  }
  // Outside sport activities add modest systemic load proportional to their total muscle load.
  for (const a of opts.activities || []) {
    const ts = Number(a?.timestamp)
    if (!(ts > scanCutoff) || ts > current || !a!.sets) continue
    const sumSets = Object.values(a!.sets).reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
    const rawUnits = Math.min(12, sumSets * 0.6)
    if (!(rawUnits > 0)) continue
    events.push({ timestamp: ts, rawUnits, gain: 1, stimulus: rawUnits / CNS_UNITS_PER_SESSION })
  }

  events.sort((a, b) => a.timestamp - b.timestamp)
  let raw = 0
  const sessions: CnsSessionContribution[] = []
  for (const ev of events) {
    const remaining = ev.stimulus * halfLifeDecay(Math.max(0, current - ev.timestamp), CNS_HALF_LIFE_MS)
    raw += remaining
    if (remaining >= 0.01) {
      sessions.push({ ...ev, remaining })
    }
  }
  sessions.sort((a, b) => b.timestamp - a.timestamp)
  return {
    value: 1 - Math.exp(-raw),
    raw,
    halfLifeMs: CNS_HALF_LIFE_MS,
    sessions: sessions.slice(0, 6),
  }
}

/**
 * Calculate retained per-muscle strength from the latest completed stimulus in all history.
 *
 * A muscle with no completed set starts at the 0.5 floor. After a completed set, strength is
 * 1.0 through 14 days old, then decays toward the floor with a 28-day half-life. Any later
 * completed set becomes the new latest stimulus and resets the 14-day full-retention period.
 * The result always contains every drawable muscle slug.
 *
 * @param {Array<object>} workouts Workout history with `start`/`d` and entry set arrays.
 * @param {number} now Current time in milliseconds; injected to keep this function deterministic.
 * @returns {Record<string, number>} Retained-strength values keyed by every drawable muscle slug.
 */
export function strengthOf(workouts: Workout[] | null | undefined, now: Millis, opts: FatigueOpts = {}): MuscleWeights {
  const current = Number(now)
  const latest: MuscleWeights = Object.fromEntries(MUSCLES.map(slug => [slug, -Infinity]))
  for (const workout of workouts || []) {
    const timestamp = workoutTimestamp(workout)
    if (!Number.isFinite(timestamp)) continue
    for (const entry of workout.entries || []) {
      if (!(entry.sets || []).some(set => set?.done === true && !isWarmupRow(set))) continue
      for (const slug of Object.keys(musclesOf(exerciseFor(entry)))) {
        if (Object.prototype.hasOwnProperty.call(MUSCLES_BY_SLUG, slug) && timestamp > latest[slug]!) {
          latest[slug] = timestamp
        }
      }
    }
  }

  const result = emptyMuscleMap(STRENGTH_FLOOR)
  if (!Number.isFinite(current)) return result
  for (const slug of MUSCLES) {
    const lastTimestamp = latest[slug]!
    if (!Number.isFinite(lastTimestamp)) continue
    const age = current - lastTimestamp
    if (age <= STRENGTH_FULL_MS) {
      result[slug] = 1
    } else {
      result[slug] = Math.max(
        STRENGTH_FLOOR,
        halfLifeDecay(age - STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS),
      )
    }
  }
  return result
}

/**
 * List muscles currently above the fatigued threshold.
 *
 * @param {Array<object>} workouts Workout history passed to {@link fatigueOf}.
 * @param {number} now Current time in milliseconds passed to {@link fatigueOf}.
 * @returns {string[]} Muscle slugs whose fatigue value is greater than 0.5, in `MUSCLES`
 * head-to-toe order.
 * @example
 * const avoid = fatiguedMuscles(workouts, now)
 */
export function fatiguedMuscles(workouts: Workout[] | null | undefined, now: Millis, opts: FatigueOpts = {}): string[] {
  return Object.entries(fatigueOf(workouts, now, opts))
    .filter(([, value]) => value > 0.5)
    .map(([slug]) => slug)
}

/**
 * List muscles whose retained strength is below full retention.
 *
 * @param {Array<object>} workouts Workout history passed to {@link strengthOf}.
 * @param {number} now Current time in milliseconds passed to {@link strengthOf}.
 * @returns {string[]} Muscle slugs whose retained strength is less than 1.0, in `MUSCLES`
 * head-to-toe order; never-trained muscles are included at the 0.5 floor.
 * @example
 * const targets = detrainedMuscles(workouts, now)
 */
export function detrainedMuscles(workouts: Workout[] | null | undefined, now: Millis, opts: FatigueOpts = {}): string[] {
  return Object.entries(strengthOf(workouts, now, opts))
    .filter(([, value]) => value < 1)
    .map(([slug]) => slug)
}
