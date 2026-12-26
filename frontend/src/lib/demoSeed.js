// CleanGym demo profile seed.
// Loads Luskas's real Fitness UP — Upper / Lower plan from LuskasSecondBrain,
// a fake FBEOD (Full Body Every Other Day) rotation plan, a Classic PPL plan,
// and 4 standalone loose workouts so every section of Plan/Home/Profile shows
// the full app vision immediately.
import { isoOf, uid } from './format.ts'
import { starterRoutines } from './starter.js'
import { emptyMeasurement } from './measurements.js'

const WEEKS = 12
const BW_FROM = 70.5, BW_TO = 72.4
const TARGET_W = 75.0

// Seed starting weight and weekly increment (kg) per exercise.
const PROG = {
  '0025': [85, 0.65], '0841': [10, 0.45], '0314': [28, 0.25], '1350': [55, 0.6],
  '1723': [17.5, 0.25], '0396': [10, 0.15], '0861': [60, 0.65], '0194': [27.5, 0.4],
  '0318': [12, 0.15], '0166': [22.5, 0.3],
  '0043': [120, 1.05], '0085': [110, 0.85], '0175': [35, 0.6], '0773': [70, 0.85],
  '0585': [42.5, 0.5], '4347': [32.5, 0.45], '0598': [60, 0.85],
  '1047': [65, 0.65], '1300': [65, 0.65], '0606': [45, 0.6], '0201': [30, 0.45],
  '0192': [7.5, 0.15], '0596': [55, 0.6], '0602': [40, 0.45], '0372': [12, 0.15],
  '0313': [14, 0.2], '5017': [100, 0.7], '0743': [95, 0.9],
}

// Barbell compounds use 1 RIR; machines/cables/isolations/pull-ups use 0 RIR (failure).
const ONE_RIR = new Set(['0025', '0043', '0085', '5017'])

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const round = (w, step) => Math.round(w / step) * step
const at = (date, h, m) => { const d = new Date(date); d.setHours(h, m, 0, 0); return d.getTime() }
const addDaysISO = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }

function slot(id, sets, repsMin, repsMax, restSec, warmupSets = 0, note = '') {
  return {
    id, sets, repsMin, reps: repsMax, restSec,
    ...(warmupSets > 0 ? { warmupSets } : {}),
    ...(note ? { note } : {}),
  }
}

export function buildDemoState() {
  const rnd = rng(20261226)
  const mrnd = rng(20261227)

  // --- PLAN 1 (ACTIVE): Luskas's real Fitness UP — Upper / Lower ---
  const upperA = {
    id: 'cg_up_a',
    name: 'Upper A',
    emoji: 'dumbbell',
    folder: 'Fitness UP — Upper / Lower',
    ex: [
      slot('0025', 3, 6, 7, 210, 3, '1 RIR · Top 6–7 + 2 back-offs -10%'),
      slot('0841', 3, 5, 7, 180, 1, '0 RIR · Top 5–7 + 2 back-offs -10–15%'),
      slot('0314', 2, 6, 8, 150, 1, '0 RIR · Top 6–8 + back-off'),
      slot('1350', 3, 7, 9, 150, 1, '0 RIR · Chest supported, elbows tucked'),
      slot('1723', 3, 8, 10, 105, 1, '0 RIR · Lateral head focus'),
      slot('0396', 4, 8, 10, 90, 1, '0 RIR · 3D delts priority'),
      slot('0861', 3, 7, 9, 150, 1, '0 RIR · Straps, wide grip bar'),
      slot('0194', 3, 8, 10, 105, 0, '0 RIR · Long + medial head'),
      slot('0318', 3, 8, 10, 105, 1, '0 RIR · Stretched long head'),
      slot('0166', 2, 8, 10, 90, 0, '0 RIR · Cable hammer curl'),
    ],
  }

  const lowerA = {
    id: 'cg_low_a',
    name: 'Lower A · Pesado',
    emoji: 'legs',
    folder: 'Fitness UP — Upper / Lower',
    ex: [
      slot('0043', 3, 4, 5, 240, 3, '1 RIR · Stop just below parallel, keep tension'),
      slot('0085', 3, 5, 6, 210, 3, '1 RIR · Straps'),
      slot('0175', 4, 8, 10, 90, 1, '0 RIR · Abs priority'),
      slot('0773', 3, 8, 10, 90, 1, '0 RIR · 2s pause in the stretch'),
      slot('0585', 2, 8, 10, 105, 1, '0 RIR · Recline seat ~40°'),
      slot('4347', 3, 7, 9, 105, 2, '0 RIR · Lean torso ~25° forward'),
      slot('0598', 3, 7, 9, 105, 2, '0 RIR'),
    ],
  }

  const upperB = {
    id: 'cg_up_b',
    name: 'Upper B',
    emoji: 'pullup',
    folder: 'Fitness UP — Upper / Lower',
    ex: [
      slot('0025', 3, 4, 5, 240, 3, '1 RIR · Heavy day, goal 120×5'),
      slot('1047', 3, 6, 8, 150, 2, '0 RIR · Close grip'),
      slot('1300', 2, 6, 8, 150, 1, '0 RIR'),
      slot('0606', 3, 6, 8, 150, 2, '0 RIR · Chest supported, straps'),
      slot('0201', 3, 8, 10, 105, 1, '0 RIR · Straight/V bar'),
      slot('0192', 4, 8, 10, 90, 1, '0 RIR · 3D delts priority'),
      slot('0596', 2, 8, 10, 105, 0, '0 RIR'),
      slot('0602', 2, 10, 12, 90, 0, '0 RIR'),
      slot('0194', 3, 8, 10, 105, 0, '0 RIR'),
      slot('0372', 3, 7, 9, 105, 1, '0 RIR'),
      slot('0313', 2, 7, 9, 90, 0, '0 RIR'),
    ],
  }

  const lowerB = {
    id: 'cg_low_b',
    name: 'Lower B · Pós-FEUP',
    emoji: 'legs',
    folder: 'Fitness UP — Upper / Lower',
    ex: [
      slot('0773', 3, 8, 10, 90, 1, '0 RIR · 2s pause at bottom'),
      slot('5017', 3, 5, 5, 210, 3, '1 RIR · Fixed 3×5 @ 75–80% Tue squat, 1–2s pause'),
      slot('0743', 2, 6, 8, 180, 1, '0 RIR'),
      slot('0175', 4, 8, 10, 90, 1, '0 RIR'),
      slot('0585', 3, 8, 10, 105, 1, '0 RIR · Recline seat ~40°'),
      slot('4347', 3, 7, 9, 105, 1, '0 RIR'),
    ],
  }

  // --- PLAN 2 (FAKE FBEOD — Full Body Every Other Day) ---
  const fbA = {
    id: 'cg_fb_a',
    name: 'Full Body A',
    emoji: 'bolt',
    folder: 'FBEOD — Full Body Rotation',
    ex: [
      slot('0043', 3, 5, 6, 210, 2),
      slot('0025', 3, 6, 8, 180, 2),
      slot('1350', 3, 8, 10, 120, 1),
      slot('0396', 3, 10, 12, 90, 0),
      slot('1723', 3, 10, 12, 90, 0),
      slot('0175', 3, 10, 12, 90, 0),
    ],
  }
  const fbB = {
    id: 'cg_fb_b',
    name: 'Full Body B',
    emoji: 'bolt',
    folder: 'FBEOD — Full Body Rotation',
    ex: [
      slot('0085', 3, 6, 8, 210, 2),
      slot('0314', 3, 6, 8, 150, 1),
      slot('0841', 3, 6, 8, 150, 1),
      slot('0585', 3, 10, 12, 90, 0),
      slot('0318', 3, 10, 12, 90, 0),
      slot('0773', 3, 10, 12, 90, 0),
    ],
  }
  const fbC = {
    id: 'cg_fb_c',
    name: 'Full Body C',
    emoji: 'bolt',
    folder: 'FBEOD — Full Body Rotation',
    ex: [
      slot('0743', 3, 6, 8, 180, 1),
      slot('1300', 3, 6, 8, 150, 1),
      slot('0606', 3, 8, 10, 120, 1),
      slot('0192', 3, 10, 12, 90, 0),
      slot('0194', 3, 10, 12, 90, 0),
      slot('0313', 3, 10, 12, 90, 0),
    ],
  }

  // --- PLAN 3: Classic Push / Pull / Legs ---
  const [pplPush, pplPull, pplLegs] = starterRoutines()
  pplPush.folder = 'Classic Push / Pull / Legs'
  pplPull.folder = 'Classic Push / Pull / Legs'
  pplLegs.folder = 'Classic Push / Pull / Legs'

  // --- 4 LOOSE WORKOUTS (outside any plan folder) ---
  const looseWorkouts = [
    {
      id: 'cg_loose_arms',
      name: 'Arms & 3D Delts Pump',
      emoji: 'flame',
      ex: [
        slot('1723', 3, 10, 12, 90),
        slot('0194', 3, 10, 12, 90),
        slot('0396', 4, 12, 15, 75),
        slot('0192', 3, 12, 15, 75),
        slot('0318', 3, 10, 12, 90),
        slot('0313', 3, 10, 12, 75),
      ],
    },
    {
      id: 'cg_loose_core',
      name: 'Core & Calves Express',
      emoji: 'target',
      ex: [
        slot('0175', 4, 10, 15, 75),
        slot('0773', 4, 10, 15, 75),
        slot('0598', 3, 10, 12, 90),
      ],
    },
    {
      id: 'cg_loose_hotel',
      name: 'Hotel Bodyweight Quickie',
      emoji: 'figureRun',
      ex: [
        slot('0662', 4, 12, 20, 75),
        slot('0652', 3, 6, 12, 120),
        slot('0043', 3, 15, 20, 90),
      ],
    },
    {
      id: 'cg_loose_prehab',
      name: 'Shoulder Prehab & Flush',
      emoji: 'heart',
      ex: [
        slot('11060', 3, 12, 15, 60),
        slot('0602', 3, 12, 15, 60),
        slot('0192', 2, 15, 20, 60),
        slot('0201', 2, 15, 20, 60),
      ],
    },
  ]

  const today = new Date(); today.setHours(12, 0, 0, 0)
  const todayStr = isoOf(today)
  const start = new Date(today); start.setDate(start.getDate() - WEEKS * 7)

  const plans = [
    {
      id: 'cg_plan_fitup',
      name: 'Fitness UP — Upper / Lower',
      routineIds: [upperA.id, lowerA.id, upperB.id, lowerB.id],
      scheduleMode: 'week',
      days: {
        1: [upperA.id],
        2: [lowerA.id],
        4: [upperB.id],
        5: [lowerB.id],
      },
      sequence: [upperA.id, lowerA.id, 'rest', upperB.id, lowerB.id, 'rest', 'rest'],
      durationWeeks: 12,
      deloadEvery: null,
      deloadWeeks: [8],
      startedOn: addDaysISO(todayStr, -21), // Currently Week 4 of 12
    },
    {
      id: 'cg_plan_fbeod',
      name: 'FBEOD — Full Body Rotation',
      routineIds: [fbA.id, fbB.id, fbC.id],
      scheduleMode: 'rotation',
      days: {},
      sequence: [fbA.id, 'rest', fbB.id, 'rest', fbC.id, 'rest'],
      durationWeeks: 8,
      deloadEvery: 4,
      deloadWeeks: [],
      startedOn: null,
    },
    {
      id: 'cg_plan_ppl',
      name: 'Classic Push / Pull / Legs',
      routineIds: [pplPush.id, pplPull.id, pplLegs.id],
      scheduleMode: 'week',
      days: {
        1: [pplPush.id],
        3: [pplPull.id],
        5: [pplLegs.id],
      },
      sequence: [pplPush.id, pplPull.id, pplLegs.id],
      durationWeeks: 6,
      deloadEvery: null,
      deloadWeeks: [6],
      startedOn: null,
    },
  ]

  const byWeekday = { 1: upperA, 2: lowerA, 4: upperB, 5: lowerB }
  const nowH = new Date().getHours()

  const workouts = []
  const bodyweight = []
  const measurements = []
  const exWeights = {}
  const best = {}

  for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    const day = new Date(d)
    const iso = isoOf(day)
    const weekIdx = Math.floor((day - start) / (7 * 86400000))
    const p = Math.min(1, weekIdx / WEEKS)

    // Weigh-ins: Monday and Thursday mornings (controlled bulk ~70.5 -> 72.4 kg)
    if (day.getDay() === 1 || day.getDay() === 4) {
      const w = BW_FROM + (BW_TO - BW_FROM) * p + (rnd() - 0.5) * 0.4
      bodyweight.push({ d: iso, w: Math.round(w * 10) / 10, t: at(day, 7, 30) })
    }

    // Fortnightly body measurements matching Luskas's note (arm ~38.8 cm)
    if (day.getDay() === 0 && weekIdx % 2 === 0) {
      const e = emptyMeasurement(iso)
      e.t = at(day, 8, 10)
      e.waist = Math.round((78.5 + p * 0.9 + (mrnd() - 0.5) * 0.3) * 10) / 10
      e.chest = Math.round((99.0 + p * 1.4 + (mrnd() - 0.5) * 0.3) * 10) / 10
      e.upperArmLeft = Math.round((38.1 + p * 0.6 + (mrnd() - 0.5) * 0.1) * 10) / 10
      e.upperArmRight = Math.round((38.3 + p * 0.5 + (mrnd() - 0.5) * 0.1) * 10) / 10
      e.thighLeft = Math.round((58.5 + p * 0.8) * 10) / 10
      e.thighRight = Math.round((58.8 + p * 0.8) * 10) / 10
      e.calfLeft = Math.round((37.6 + p * 0.4) * 10) / 10
      e.calfRight = Math.round((37.9 + p * 0.4) * 10) / 10
      measurements.push(e)
    }

    const routine = byWeekday[day.getDay()]
    if (!routine) continue
    if (rnd() < 0.06) continue
    if (iso === todayStr && nowH < 20) continue // keep today's workout ready to start

    const prs = []
    const startMs = at(day, 18, 10 + Math.floor(rnd() * 20))
    let clock = startMs

    const entries = routine.ex.map(cfg => {
      const [base, inc] = PROG[cfg.id] || [20, 0.5]
      const step = base >= 40 ? 2.5 : 1.25
      const isDeload = weekIdx === 7
      const back = isDeload ? 0.9 : 1
      const topW = Math.max(step, round((base + inc * weekIdx) * back, step))
      const sets = []
      const count = isDeload ? Math.max(1, Math.ceil(cfg.sets / 2)) : cfg.sets
      for (let i = 0; i < count; i++) {
        clock += Math.round((115 + rnd() * 65) * 1000) // ~2m–3m between sets
        const isTop = i === 0
        const w = isTop ? topW : Math.max(step, round(topW * 0.88, step))
        const r = isTop ? cfg.repsMin + (rnd() > 0.5 ? 1 : 0) : cfg.reps
        const compound = ONE_RIR.has(cfg.id)
        const s = compound
          ? { w, r, done: true, rir: 1, rirSet: true, at: clock }
          : { w, r, done: true, failure: true, rir: 0, at: clock }
        sets.push(s)
      }
      if (topW > (best[cfg.id] || 0)) { best[cfg.id] = topW; prs.push(cfg.id) }
      exWeights[cfg.id] = { w: Math.max(topW, exWeights[cfg.id]?.w || 0), d: iso }
      return { id: cfg.id, sets, topW }
    })

    const bw = bodyweight.length ? bodyweight[bodyweight.length - 1].w : BW_FROM
    const w = {
      id: uid(),
      d: iso,
      start: startMs,
      end: clock + 120000,
      routineId: routine.id,
      routineIds: [routine.id],
      name: routine.name,
      location: (day.getDay() === 4 && weekIdx % 4 === 2) ? 'Other Gym' : 'Fitness UP da Trofa',
      bw,
      entries,
      prs: weekIdx === 0 ? [] : prs,
    }
    w.vol = entries.reduce((v, e) => v + e.sets.reduce((n, s) => n + s.w * s.r, 0), 0)
    workouts.push(w)
  }

  return {
    theme: 'light',
    accent: 'brand',
    weekStart: 0,
    workoutView: 'list',
    defaultLocation: 'Fitness UP da Trofa',
    savedLocations: ['Fitness UP da Trofa', 'Home', 'Other Gym'],
    routines: [upperA, lowerA, upperB, lowerB, fbA, fbB, fbC, pplPush, pplPull, pplLegs, ...looseWorkouts],
    plans,
    activePlanId: 'cg_plan_fitup',
    week: { 1: [upperA.id], 2: [lowerA.id], 4: [upperB.id], 5: [lowerB.id] },
    dayPlan: {},
    workouts,
    bodyweight,
    measurements,
    exWeights,
    targetW: TARGET_W,
    effort: 'rir',
  }
}
