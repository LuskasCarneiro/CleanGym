import { describe, expect, it } from 'vitest'
import {
  CNS_HALF_LIFE_MS,
  CNS_STATES,
  categoryFactorFor,
  cnsFatigueOf,
  exerciseCnsFactor,
  exerciseDemandOf,
  fatigueHalfLifeOf,
  fatigueModelOf,
  fatigueOf,
  rirWeightFor,
} from './recovery.ts'
import {
  CNS_FRESH_BELOW,
  CNS_PUSHABLE_BELOW,
  cnsRecoveryMs,
  cnsStateOf,
  fatigueRecoveryMs,
} from './recovery-view.js'
import { EXDB } from './exercises.ts'
import { musclesOf } from './muscles.ts'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = Date.UTC(2026, 6, 15, 12)

const byId = id => EXDB.find(e => e.id === id)
const STRETCH_CHEST = EXDB.find(e => e.cat === 'stretching' && musclesOf(e).chest)
const CALISTHENICS_PULL = EXDB.find(e => e.cat === 'calisthenics' && musclesOf(e).lats)
const BARBELL_SQUAT = EXDB.find(e => e.eq === 'barbell' && musclesOf(e).quadriceps && musclesOf(e).gluteal && Object.keys(musclesOf(e)).length >= 3)
const MACHINE_QUAD_ISO = EXDB.find(e => (e.eq === 'leverage machine' || e.eq === 'cable') && musclesOf(e).quadriceps === 1 && Object.keys(musclesOf(e)).length <= 2 && !musclesOf(e)['lower-back'])
const CABLE_ISO = EXDB.find(e => e.eq === 'cable' && Object.keys(musclesOf(e)).length <= 2 && !musclesOf(e)['lower-back'])

const makeWorkout = (entries, start = NOW, name = 'Session') => ({
  id: 'w-' + start,
  name,
  d: new Date(start).toISOString().slice(0, 10),
  start,
  entries,
})

describe('fatigueModelOf', () => {
  it('defaults to regular and accepts literature', () => {
    expect(fatigueModelOf(null)).toBe('regular')
    expect(fatigueModelOf({})).toBe('regular')
    expect(fatigueModelOf({ fatigueModel: 'regular' })).toBe('regular')
    expect(fatigueModelOf({ fatigueModel: 'literature' })).toBe('literature')
    expect(fatigueModelOf({ fatigueModel: 'unknown' })).toBe('regular')
  })
})

describe('literature approximation local fatigue', () => {
  it('scales proximity to failure nonlinearly instead of flat RIR 0..3', () => {
    expect(rirWeightFor(0, 'literature')).toBeCloseTo(1.30, 5)
    expect(rirWeightFor(1, 'literature')).toBeCloseTo(1.00, 5)
    expect(rirWeightFor(2, 'literature')).toBeCloseTo(0.80, 5)
    expect(rirWeightFor(3, 'literature')).toBeCloseTo(0.65, 5)
    expect(rirWeightFor(5, 'literature')).toBeCloseTo(0.25, 5)
    expect(rirWeightFor(8, 'literature')).toBe(0)
    // Regular remains untouched
    expect(rirWeightFor(0, 'regular')).toBe(1)
    expect(rirWeightFor(3, 'regular')).toBe(1)

    const ex = CALISTHENICS_PULL || byId('0025')
    const slug = Object.keys(musclesOf(ex)).find(k => musclesOf(ex)[k] === 1)
    const failW = makeWorkout([{ id: ex.id, sets: Array.from({ length: 4 }, () => ({ done: true, w: 80, r: 8, failure: true, rir: 0 })) }])
    const rir3W = makeWorkout([{ id: ex.id, sets: Array.from({ length: 4 }, () => ({ done: true, w: 80, r: 8, rir: 3 })) }])
    const fFail = fatigueOf([failW], NOW, { model: 'literature' })[slug]
    const fRir3 = fatigueOf([rir3W], NOW, { model: 'literature' })[slug]
    expect(fFail).toBeGreaterThan(fRir3)
  })

  it('estimates warm-up fatigue from the top-set 1RM anchor (75kg x 5 vs 100kg x 1 = RIR 5)', () => {
    const ex = BARBELL_SQUAT
    const slug = 'quadriceps'
    const topOnly = makeWorkout([{
      id: ex.id,
      sets: [{ done: true, w: 100, r: 1, failure: true, rir: 0 }],
    }])
    const withEmptyBarWarmup = makeWorkout([{
      id: ex.id,
      sets: [
        { done: true, phase: 'warmup', w: 20, r: 10 },
        { done: true, phase: 'warmup', w: 50, r: 5 },
        { done: true, w: 100, r: 1, failure: true, rir: 0 },
      ],
    }])
    const withHeavyWarmup = makeWorkout([{
      id: ex.id,
      sets: [
        { done: true, phase: 'warmup', w: 75, r: 5 }, // estRIR = 30*(100/75 - 1) - 5 = 5 -> 0.25
        { done: true, w: 100, r: 1, failure: true, rir: 0 },
      ],
    }])

    const fTop = fatigueOf([topOnly], NOW, { model: 'literature' })[slug]
    const fLight = fatigueOf([withEmptyBarWarmup], NOW, { model: 'literature' })[slug]
    const fHeavy = fatigueOf([withHeavyWarmup], NOW, { model: 'literature' })[slug]

    // Light warm-ups (RIR 10+) add zero fatigue
    expect(fLight).toBeCloseTo(fTop, 8)
    // Heavy last warm-up (75kg x 5 @ est RIR 5) adds modest real fatigue
    expect(fHeavy).toBeGreaterThan(fTop)
    // Meanwhile regular model over-counted both light warm-ups by +0.6 full sets
    const rTop = fatigueOf([topOnly], NOW, { model: 'regular' })[slug]
    const rLight = fatigueOf([withEmptyBarWarmup], NOW, { model: 'regular' })[slug]
    expect(rLight).toBeGreaterThan(rTop)
  })

  it('zeroes unrated stretching/mobility while keeping calisthenics at full 1.0 credit', () => {
    expect(STRETCH_CHEST).toBeTruthy()
    expect(CALISTHENICS_PULL).toBeTruthy()
    expect(categoryFactorFor(STRETCH_CHEST, false)).toBe(0)
    expect(categoryFactorFor(CALISTHENICS_PULL, false)).toBe(1)

    const stretchW = makeWorkout([{ id: STRETCH_CHEST.id, sets: [{ done: true }, { done: true }, { done: true }] }])
    expect(fatigueOf([stretchW], NOW, { model: 'literature' }).chest).toBe(0)
    // Regular still counted stretches as full sets
    expect(fatigueOf([stretchW], NOW, { model: 'regular' }).chest).toBeGreaterThan(0)

    const pullW = makeWorkout([{ id: CALISTHENICS_PULL.id, sets: [{ done: true, r: 10, failure: true, rir: 0 }] }])
    expect(fatigueOf([pullW], NOW, { model: 'literature' }).lats).toBeGreaterThan(0)
  })

  it('scores pre-exhausted drop sets (isDrop rows & nested drops) without fresh-1RM dilution', () => {
    const ex = CABLE_ISO
    const slug = Object.keys(musclesOf(ex)).find(k => musclesOf(ex)[k] === 1)
    const noDrop = makeWorkout([{
      id: ex.id,
      sets: [{ done: true, w: 14, r: 12, failure: true, rir: 0 }],
    }])
    const withRowDrop = makeWorkout([{
      id: ex.id,
      sets: [
        { done: true, w: 14, r: 12, failure: true, rir: 0 },
        { done: true, isDrop: true, w: 8, r: 10 },
      ],
    }])
    const fBase = fatigueOf([noDrop], NOW, { model: 'literature' })[slug]
    const fDrop = fatigueOf([withRowDrop], NOW, { model: 'literature' })[slug]
    expect(fDrop).toBeGreaterThan(fBase + 0.05)
  })

  it('uses faster literature half-life for calves (20h) vs hamstrings (38h) and propagates to ETAs', () => {
    expect(fatigueHalfLifeOf('calves', 'literature')).toBe(20 * HOUR)
    expect(fatigueHalfLifeOf('hamstring', 'literature')).toBe(38 * HOUR)
    expect(fatigueHalfLifeOf('calves', 'regular')).toBe(48 * HOUR)

    const calfLitEta = fatigueRecoveryMs(0.6, 'calves', 'literature').toReadyMs
    const calfRegEta = fatigueRecoveryMs(0.6, 'calves', 'regular').toReadyMs
    expect(calfLitEta).toBeLessThan(calfRegEta)
  })

  it('applies Tier 2 compound demand and 28-day exercise novelty', () => {
    expect(BARBELL_SQUAT).toBeTruthy()
    expect(MACHINE_QUAD_ISO).toBeTruthy()
    expect(exerciseDemandOf(BARBELL_SQUAT)).toBe(1.15)
    expect(exerciseDemandOf(MACHINE_QUAD_ISO)).toBe(0.90)

    // Novelty: an active lifter doing an exercise not seen in the prior 28 days gets a 1.2x boost
    const prior = makeWorkout([{ id: MACHINE_QUAD_ISO.id, sets: [{ done: true, w: 50, r: 10, rir: 1 }] }], NOW - 10 * DAY)
    const repeatToday = makeWorkout([{ id: MACHINE_QUAD_ISO.id, sets: [{ done: true, w: 50, r: 10, rir: 1 }] }], NOW)
    const novelToday = makeWorkout([{ id: BARBELL_SQUAT.id, sets: [{ done: true, w: 100, r: 8, rir: 1 }] }], NOW)
    const familiarSquatPrior = makeWorkout([{ id: BARBELL_SQUAT.id, sets: [{ done: true, w: 100, r: 8, rir: 1 }] }], NOW - 10 * DAY)

    const fNovel = fatigueOf([prior, novelToday], NOW, { model: 'literature' }).quadriceps
    const fFamiliar = fatigueOf([familiarSquatPrior, novelToday], NOW, { model: 'literature' }).quadriceps
    expect(fNovel).toBeGreaterThan(fFamiliar)
    expect(fatigueOf([prior, repeatToday], NOW, { model: 'literature' }).quadriceps).toBeGreaterThan(0)
  })

  it('keeps fatigue rising past 12 sets (soft tail) instead of flat-capping at 12', () => {
    const ex = MACHINE_QUAD_ISO
    const s12 = makeWorkout([{ id: ex.id, sets: Array.from({ length: 12 }, () => ({ done: true, w: 60, r: 10, rir: 1 })) }])
    const s18 = makeWorkout([{ id: ex.id, sets: Array.from({ length: 18 }, () => ({ done: true, w: 60, r: 10, rir: 1 })) }])
    expect(fatigueOf([s18], NOW, { model: 'literature' }).quadriceps)
      .toBeGreaterThan(fatigueOf([s12], NOW, { model: 'literature' }).quadriceps)
  })

  it('uncouples ACWR so a sudden volume spike after a light 3-week history amplifies cleanly', () => {
    const ex = MACHINE_QUAD_ISO
    // 3 quiet weeks (days 8..28) with 2 sets/week, then a sudden 10-set spike today
    const lightPrior = [10, 17, 24].map(daysAgo => makeWorkout([
      { id: ex.id, sets: Array.from({ length: 2 }, () => ({ done: true, w: 60, r: 10, rir: 1 })) },
    ], NOW - daysAgo * DAY))
    const spikeToday = makeWorkout([
      { id: ex.id, sets: Array.from({ length: 10 }, () => ({ done: true, w: 60, r: 10, rir: 1 })) },
    ], NOW)
    const heavyPrior = [10, 17, 24].map(daysAgo => makeWorkout([
      { id: ex.id, sets: Array.from({ length: 10 }, () => ({ done: true, w: 60, r: 10, rir: 1 })) },
    ], NOW - daysAgo * DAY))

    const fSpike = fatigueOf([...lightPrior, spikeToday], NOW, { model: 'literature' }).quadriceps
    const fAdapted = fatigueOf([...heavyPrior, spikeToday], NOW, { model: 'literature' }).quadriceps
    expect(fSpike).toBeGreaterThan(fAdapted)
  })
})

describe('separate systemic / CNS fatigue', () => {
  it('weights heavy axial barbell compounds far higher than single-joint cable isolations', () => {
    expect(exerciseCnsFactor(BARBELL_SQUAT)).toBe(1.5)
    expect(exerciseCnsFactor(CABLE_ISO)).toBe(0.35)

    const squatDay = makeWorkout([{
      id: BARBELL_SQUAT.id,
      sets: Array.from({ length: 5 }, () => ({ done: true, w: 140, r: 5, rir: 1 })),
    }], NOW, 'Heavy Lower')
    const isoDay = makeWorkout([{
      id: CABLE_ISO.id,
      sets: Array.from({ length: 5 }, () => ({ done: true, w: 15, r: 12, rir: 1 })),
    }], NOW, 'Arm Isolation')

    const cnsSquat = cnsFatigueOf([squatDay], NOW)
    const cnsIso = cnsFatigueOf([isoDay], NOW)
    expect(cnsSquat.value).toBeGreaterThan(cnsIso.value * 2)
    expect(cnsSquat.sessions).toHaveLength(1)
    expect(cnsSquat.sessions[0].name).toBe('Heavy Lower')
  })

  it('uses distinct CNS thresholds (Fresh < 35%, Pushable 35-65%, Taxed > 65%) and closed-form ETAs', () => {
    expect(cnsStateOf(0.20)).toBe(CNS_STATES.FRESH)
    expect(cnsStateOf(CNS_FRESH_BELOW)).toBe(CNS_STATES.PUSHABLE)
    expect(cnsStateOf(0.55)).toBe(CNS_STATES.PUSHABLE)
    expect(cnsStateOf(CNS_PUSHABLE_BELOW)).toBe(CNS_STATES.PUSHABLE)
    expect(cnsStateOf(0.70)).toBe(CNS_STATES.TAXED)

    expect(cnsRecoveryMs(0.20)).toEqual({ toPushableMs: null, toFreshMs: null })
    const mid = cnsRecoveryMs(0.50)
    expect(mid.toPushableMs).toBeNull()
    expect(mid.toFreshMs).toBeGreaterThan(0)
    const high = cnsRecoveryMs(0.75, CNS_HALF_LIFE_MS)
    expect(high.toPushableMs).toBeGreaterThan(0)
    expect(high.toFreshMs).toBeGreaterThan(high.toPushableMs)
  })
})
