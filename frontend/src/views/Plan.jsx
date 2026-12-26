import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { DAYS, exCount, todayISO, uid, weekOrder, weekStartOf } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import { confirmSheet, startFlow, starterPlanSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { Button, Segmented } from '../components/ui.jsx'
import SwipeRow from '../components/SwipeRow.jsx'
import MiniBodyMap from '../components/MiniBodyMap.jsx'
import { glyphOf, DEFAULT_GLYPH } from '../lib/glyphs.js'
import { deleteRoutine, restoreRoutine, routineSnapshot } from '../lib/routines.ts'
import { markUndone, undoMarks } from '../lib/sync-merge.ts'
import { REST } from '../lib/rotation.js'
import {
  activePlanOf, activatePlan, addRoutineToPlan, createPlan, deletePlan,
  ensurePlans, looseRoutinesOf, planSummaryLine, plansOf, removeRoutineFromPlan, updatePlan,
} from '../lib/plans.js'

const OPEN_KEY = 'cg_plan_folders_open'
const readOpenMap = () => {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}
const writeOpenMap = m => {
  try { localStorage.setItem(OPEN_KEY, JSON.stringify(m)) } catch { /* ignore */ }
}

export function deleteRoutineWithUndo(id) {
  const st = useStore.getState()
  const snap = routineSnapshot(st.S, id)
  if (!snap) return false
  const before = st.S
  st.update(s => {
    deleteRoutine(s, id)
    for (const p of s.plans || []) removeRoutineFromPlan(s, p.id, id)
  })
  snap.marks = undoMarks(before, useStore.getState().S)
  useUI.getState().toast(t('“{0}” gone.', snap.routine.name), {
    action: t('Undo'),
    onAction: () => undoDeleteRoutine(snap),
  })
  return true
}

export function undoDeleteRoutine(snap) {
  let ok = false
  useStore.getState().update(s => {
    ok = restoreRoutine(s, snap)
    if (ok && snap.marks) markUndone(s, snap.marks)
  })
  if (!ok) useUI.getState().toast(t('It’s already back.'))
  return ok
}

function PlanSettingsSheet({ planId, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const plan = plansOf(S).find(p => p.id === planId)
  if (!plan) return null

  const [name, setName] = useState(plan.name || '')
  const [scheduleMode, setScheduleMode] = useState(plan.scheduleMode || 'week')
  const [days, setDays] = useState(() => ({ ...(plan.days || {}) }))
  const [sequence, setSequence] = useState(() => (Array.isArray(plan.sequence) && plan.sequence.length ? [...plan.sequence] : [...(plan.routineIds || [])]))
  const [hasDuration, setHasDuration] = useState(!!plan.durationWeeks)
  const [durationWeeks, setDurationWeeks] = useState(plan.durationWeeks || 8)
  const [deloadMode, setDeloadMode] = useState(plan.deloadEvery ? 'every' : (plan.deloadWeeks?.length ? 'picks' : 'none'))
  const [deloadEvery, setDeloadEvery] = useState(plan.deloadEvery || 4)
  const [deloadWeeks, setDeloadWeeks] = useState(() => [...(plan.deloadWeeks || [])])

  const planRoutines = (plan.routineIds || [])
    .map(id => (S.routines || []).find(r => r.id === id))
    .filter(Boolean)
  const byId = new Map(planRoutines.map(r => [r.id, r]))
  const ws = weekStartOf(S)
  const orderedDays = weekOrder(ws)

  const toggleDayRoutine = (wd, rid) => {
    setDays(prev => {
      const cur = Array.isArray(prev[wd]) ? prev[wd] : []
      const next = cur.includes(rid) ? cur.filter(x => x !== rid) : [...cur, rid]
      const out = { ...prev }
      if (next.length) out[wd] = next
      else delete out[wd]
      return out
    })
  }

  const toggleDeloadWeek = wk => {
    setDeloadWeeks(prev => (prev.includes(wk) ? prev.filter(x => x !== wk) : [...prev, wk].sort((a, b) => a - b)))
  }

  const save = () => {
    update(s => {
      updatePlan(s, planId, {
        name: name.trim() || 'Plan',
        scheduleMode,
        days,
        sequence,
        durationWeeks: hasDuration ? Math.max(1, Math.min(52, Number(durationWeeks) || 4)) : null,
        deloadEvery: deloadMode === 'every' ? Math.max(2, Math.min(16, Number(deloadEvery) || 4)) : null,
        deloadWeeks: deloadMode === 'picks' ? deloadWeeks : [],
      })
    })
    close()
    useUI.getState().toast(t('Plan saved'))
  }

  const remove = () => {
    close()
    confirmSheet({
      title: t('Delete “{0}”?', plan.name),
      message: t('Deletes this plan folder and all workouts inside it.'),
      confirmText: t('Delete plan'),
      danger: true,
      onConfirm: () => {
        update(s => { deletePlan(s, planId, { deleteRoutines: true }) })
        useUI.getState().toast(t('Plan deleted'))
      },
    })
  }

  const weekChipsCount = hasDuration ? Math.min(16, Math.max(1, Number(durationWeeks) || 8)) : 12

  return (
    <div className="plan-settings">
      <h3 style={{ marginBottom: 12 }}>{t('Plan settings')}</h3>

      <label className="small muted" style={{ display: 'block', marginBottom: 4 }}>{t('Plan name')}</label>
      <input
        className="input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder={t('e.g. All Mighty Upper Lower')}
        style={{ marginBottom: 14 }}
      />

      <label className="small muted" style={{ display: 'block', marginBottom: 6 }}>{t('Schedule type')}</label>
      <Segmented
        options={[
          { value: 'week', label: t('Fixed week') },
          { value: 'rotation', label: t('Rotation') },
        ]}
        value={scheduleMode}
        onChange={setScheduleMode}
      />

      {scheduleMode === 'week' ? (
        <div className="ps-block">
          <div className="small muted" style={{ marginBottom: 8 }}>{t('Assign workouts to weekdays')}</div>
          {orderedDays.map(wd => {
            const assigned = Array.isArray(days[wd]) ? days[wd] : []
            return (
              <div key={wd} className="ps-day-row">
                <span className="ps-day-lbl">{t(DAYS[wd])}</span>
                <div className="ps-day-chips">
                  {planRoutines.length ? planRoutines.map(r => (
                    <button
                      key={r.id}
                      type="button"
                      className={'chip' + (assigned.includes(r.id) ? ' on' : '')}
                      onClick={() => toggleDayRoutine(wd, r.id)}
                    >
                      {r.name}
                    </button>
                  )) : <span className="small dim">{t('Add workouts first')}</span>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="ps-block">
          <div className="small muted" style={{ marginBottom: 8 }}>{t('Workouts cycle in this order')}</div>
          <div className="ps-seq">
            {sequence.map((id, i) => (
              <div key={i} className="ps-seq-item">
                <span className="ps-seq-num">{i + 1}</span>
                <span className="grow">{id === REST ? t('Rest day') : (byId.get(id)?.name || t('Workout'))}</span>
                <button type="button" className="iconbtn" onClick={() => setSequence(s => s.filter((_, j) => j !== i))} aria-label={t('Remove')}>
                  <Icon name="xmark" />
                </button>
              </div>
            ))}
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {planRoutines.map(r => (
              <button key={r.id} type="button" className="chip add" onClick={() => setSequence(s => [...s, r.id])}>
                + {r.name}
              </button>
            ))}
            <button type="button" className="chip add" onClick={() => setSequence(s => [...s, REST])}>
              + {t('Rest day')}
            </button>
          </div>
        </div>
      )}

      <div className="ps-block">
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="small muted">{t('Plan duration')}</span>
          <Segmented
            className="seg-inline"
            options={[
              { value: 'ongoing', label: t('Ongoing') },
              { value: 'fixed', label: t('Set weeks') },
            ]}
            value={hasDuration ? 'fixed' : 'ongoing'}
            onChange={v => setHasDuration(v === 'fixed')}
          />
        </div>
        {hasDuration && (
          <div className="row between" style={{ gap: 8 }}>
            <span className="small">{t('Duration (weeks)')}</span>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="iconbtn" onClick={() => setDurationWeeks(w => Math.max(1, w - 1))}><Icon name="minus" /></button>
              <strong style={{ minWidth: 32, textAlign: 'center' }}>{durationWeeks}</strong>
              <button type="button" className="iconbtn" onClick={() => setDurationWeeks(w => Math.min(52, w + 1))}><Icon name="plus" /></button>
            </div>
          </div>
        )}
      </div>

      <div className="ps-block">
        <div className="small muted" style={{ marginBottom: 6 }}>{t('Deload weeks')}</div>
        <Segmented
          options={[
            { value: 'none', label: t('None') },
            { value: 'every', label: t('Every N wk') },
            { value: 'picks', label: t('Pick weeks') },
          ]}
          value={deloadMode}
          onChange={setDeloadMode}
        />
        {deloadMode === 'every' && (
          <div className="row between" style={{ marginTop: 10 }}>
            <span className="small">{t('Deload every')}</span>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="iconbtn" onClick={() => setDeloadEvery(n => Math.max(2, n - 1))}><Icon name="minus" /></button>
              <strong style={{ minWidth: 64, textAlign: 'center' }}>{t('{0} weeks', deloadEvery)}</strong>
              <button type="button" className="iconbtn" onClick={() => setDeloadEvery(n => Math.min(16, n + 1))}><Icon name="plus" /></button>
            </div>
          </div>
        )}
        {deloadMode === 'picks' && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {Array.from({ length: weekChipsCount }, (_, i) => i + 1).map(wk => (
              <button
                key={wk}
                type="button"
                className={'chip' + (deloadWeeks.includes(wk) ? ' on' : '')}
                onClick={() => toggleDeloadWeek(wk)}
              >
                {t('W{0}', wk)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="row" style={{ gap: 8, marginTop: 18 }}>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save plan')}</Button>
      </div>
      <div style={{ height: 8 }} />
      <Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Delete plan')}</Button>
    </div>
  )
}

function openPlanSettings(planId) {
  useUI.getState().openSheet(close => <PlanSettingsSheet planId={planId} close={close} />)
}

export default function Plan() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [openMap, setOpenMap] = useState(readOpenMap)
  const [looseExpanded, setLooseExpanded] = useState(false)
  const [plansExpanded, setPlansExpanded] = useState(false)

  // Migrate legacy routines/schedules into Plan folders automatically once.
  useEffect(() => {
    const st = useStore.getState().S
    if (!Array.isArray(st.plans) || (st.routines?.length && !st.plans.length)) {
      update(s => { ensurePlans(s) })
    }
  }, [update])

  const plans = plansOf(S)
  const active = activePlanOf(S)
  const orderedPlans = active
    ? [active, ...plans.filter(p => p.id !== active.id)]
    : plans
  const loose = looseRoutinesOf(S)
  const routinesById = new Map((S.routines || []).map(r => [r.id, r]))

  // Default only the active plan expanded so the 2nd plan & faded 3rd plan stay clean and visible
  const isFolderOpen = id => (typeof openMap[id] === 'boolean' ? openMap[id] : id === active?.id)
  const toggleFolder = id => {
    const next = { ...openMap, [id]: !isFolderOpen(id) }
    setOpenMap(next)
    writeOpenMap(next)
  }

  const handleNewPlan = () => {
    let createdId = null
    update(s => {
      const p = createPlan(s, t('New Plan'))
      createdId = p.id
      if (!s.activePlanId) activatePlan(s, p.id, todayISO())
    })
    if (createdId) {
      const next = { ...openMap, [createdId]: true }
      setOpenMap(next)
      writeOpenMap(next)
      openPlanSettings(createdId)
    }
  }

  const handleNewLooseWorkout = () => {
    const rid = uid()
    update(s => {
      s.routines.push({
        id: rid,
        name: t('Workout {0}', (s.routines?.length || 0) + 1),
        emoji: DEFAULT_GLYPH,
        ex: [],
      })
    })
    nav('/plan/r/' + rid)
  }

  const handleAddWorkout = plan => {
    const rid = uid()
    update(s => {
      const r = {
        id: rid,
        name: t('Workout {0}', (plan.routineIds?.length || 0) + 1),
        emoji: DEFAULT_GLYPH,
        folder: plan.name,
        ex: [],
      }
      s.routines.push(r)
      addRoutineToPlan(s, plan.id, rid)
      if (s.activePlanId === plan.id && plan.scheduleMode === 'rotation') {
        activatePlan(s, plan.id, todayISO())
      }
    })
    nav('/plan/r/' + rid)
  }

  const handleSetActive = plan => {
    update(s => { activatePlan(s, plan.id, todayISO()) })
    useUI.getState().toast(t('“{0}” is now active', plan.name))
  }

  const renderLooseCard = (r, isPeek = false) => {
    const inner = (
      <div className="loose-card">
        <button type="button" className="loose-main" onClick={() => nav('/plan/r/' + r.id)}>
          <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
          <span className="loose-text">
            <span className="pf-item-name">{r.name}</span>
            <span className="pf-item-sub">{exCount((r.ex || []).length)}</span>
          </span>
          <MiniBodyMap routines={[r]} body={S.body} />
        </button>
        <button
          type="button"
          className="iconbtn loose-play"
          aria-label={t('Start {0}', r.name)}
          onClick={() => startFlow([r.id])}
        >
          <Icon name="play" />
        </button>
      </div>
    )
    if (isPeek) return inner
    return (
      <SwipeRow
        key={r.id}
        className="swrow-card"
        canDelete={true}
        deleteName={t('Delete {0}', r.name)}
        onDelete={() => deleteRoutineWithUndo(r.id)}
        closeKey={r.id}
      >
        {inner}
      </SwipeRow>
    )
  }

  const renderPlanFolder = (plan, isPeek = false) => {
    const isActive = active?.id === plan.id
    const open = isPeek ? false : isFolderOpen(plan.id)
    const workouts = (plan.routineIds || []).map(id => routinesById.get(id)).filter(Boolean)
    const workoutNames = workouts.map(r => r.name).join(', ')
    return (
      <section key={plan.id} className={'card cg-plan-folder' + (isActive ? ' active' : '') + (open ? ' open' : '')}>
        <div className="pf-head" onClick={() => { if (!isPeek) toggleFolder(plan.id) }}>
          <span className="pf-ico">
            <Icon name="folder" />
          </span>
          <div className="pf-main">
            <div className="pf-title-row">
              <span className="pf-title">{plan.name}</span>
              {isActive && <span className="tag acc pf-active-tag">{t('Active')}</span>}
            </div>
            <div className="pf-sub">
              {workoutNames ? workoutNames : t('No workouts yet')}
            </div>
            <div className="pf-meta">{planSummaryLine(plan)}</div>
          </div>
          <div className="row" style={{ gap: 6, flex: 'none' }} onClick={e => e.stopPropagation()}>
            <button type="button" className="iconbtn pf-iconbtn" onClick={() => openPlanSettings(plan.id)} aria-label={t('Plan settings')}>
              <Icon name="gear" />
            </button>
            <button type="button" className="iconbtn pf-iconbtn" onClick={() => toggleFolder(plan.id)} aria-label={open ? t('Collapse') : t('Expand')}>
              <Icon name={open ? 'chevronUp' : 'chevronDown'} />
            </button>
          </div>
        </div>

        {open && (
          <div className="pf-body">
            {workouts.length > 0 ? (
              <div className="pf-list">
                {workouts.map(r => {
                  const assignedDays = plan.scheduleMode === 'week'
                    ? weekOrder(weekStartOf(S))
                        .filter(wd => (plan.days?.[wd] || []).includes(r.id))
                        .map(wd => t(DAYS[wd]))
                        .join(', ')
                    : ''
                  return (
                    <SwipeRow
                      key={r.id}
                      className="pf-swrow"
                      canDelete={true}
                      deleteName={t('Delete {0}', r.name)}
                      onDelete={() => deleteRoutineWithUndo(r.id)}
                      closeKey={r.id}
                    >
                      <button type="button" className="pf-item" onClick={() => nav('/plan/r/' + r.id)}>
                        <span className="lrow-i"><Icon name={glyphOf(r.emoji)} /></span>
                        <span className="grow" style={{ minWidth: 0, textAlign: 'start' }}>
                          <span className="pf-item-name">{r.name}</span>
                          <span className="pf-item-sub">
                            {exCount((r.ex || []).length)}{assignedDays ? ` · ${assignedDays}` : ''}
                          </span>
                        </span>
                        <MiniBodyMap routines={[r]} body={S.body} />
                        <Icon name="chevronRight" className="chev" />
                      </button>
                    </SwipeRow>
                  )
                })}
              </div>
            ) : (
              <div className="small muted" style={{ padding: '10px 4px' }}>{t('Add your first workout to this plan folder.')}</div>
            )}

            <div className="pf-actions">
              <Button size="sm" variant="secondary" icon="plus" onClick={() => handleAddWorkout(plan)}>{t('Add workout')}</Button>
              {!isActive && (
                <Button size="sm" variant="primary" icon="check" onClick={() => handleSetActive(plan)}>{t('Set active')}</Button>
              )}
              {isActive && (
                <Button size="sm" variant="tinted" icon="gear" onClick={() => openPlanSettings(plan.id)}>{t('Schedule & deload')}</Button>
              )}
            </div>
          </div>
        )}
      </section>
    )
  }

  const showLoosePeek = !looseExpanded && loose.length > 2
  const visibleLoose = showLoosePeek ? loose.slice(0, 2) : loose

  const showPlansPeek = !plansExpanded && orderedPlans.length > 2
  const visiblePlans = showPlansPeek ? orderedPlans.slice(0, 2) : orderedPlans

  return (
    <div className="narrow">
      <div className="hdr">
        <div>
          <h1>{t('Plan')}</h1>
          <div className="sub">{active ? t('Active: {0}', active.name) : t('Organize your training plans')}</div>
        </div>
      </div>

      {/* LOOSE WORKOUTS SECTION */}
      <section className="plan-section">
        <div className="plan-sec-head">
          <div className="row" style={{ gap: 8, minWidth: 0 }}>
            <h2 className="plan-sec-title">{t('Loose workouts')}</h2>
            {loose.length > 0 && <span className="plan-sec-count">{loose.length}</span>}
          </div>
          <Button size="sm" variant="secondary" icon="plus" onClick={handleNewLooseWorkout}>{t('New')}</Button>
        </div>

        {loose.length === 0 ? (
          <div className="card small muted" style={{ padding: '14px 16px', margin: 0 }}>
            {t('Quick standalone workouts outside your plans live here.')}
          </div>
        ) : (
          <div className="loose-list">
            {visibleLoose.map(r => renderLooseCard(r, false))}
            {showLoosePeek && (
              <div
                className="fade-peek"
                role="button"
                tabIndex={0}
                onClick={() => setLooseExpanded(true)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLooseExpanded(true) } }}
                aria-label={t('See {0} more loose workouts', loose.length - 2)}
              >
                <div className="fade-peek-inner" aria-hidden="true">
                  <div className="swrow swrow-card">{renderLooseCard(loose[2], true)}</div>
                </div>
                <div className="fade-peek-veil">
                  <span className="fade-more-btn">
                    {t('See more (+{0})', loose.length - 2)}
                    <Icon name="chevronDown" />
                  </span>
                </div>
              </div>
            )}
            {looseExpanded && loose.length > 2 && (
              <button type="button" className="fade-less-btn" onClick={() => setLooseExpanded(false)}>
                <Icon name="chevronUp" />
                <span>{t('Show less')}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* PLANS SECTION */}
      <section className="plan-section">
        <div className="plan-sec-head">
          <div className="row" style={{ gap: 8, minWidth: 0 }}>
            <h2 className="plan-sec-title">{t('Plans')}</h2>
            {orderedPlans.length > 0 && <span className="plan-sec-count">{orderedPlans.length}</span>}
          </div>
          <Button size="sm" variant="primary" icon="plus" onClick={handleNewPlan}>{t('New plan')}</Button>
        </div>

        {!orderedPlans.length ? (
          <EmptyState
            icon="folder"
            title={t('No plans yet')}
            sub={t('Create a plan folder like Upper / Lower and add your workouts inside it.')}
            action={
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button variant="primary" icon="plus" onClick={handleNewPlan}>{t('Create plan')}</Button>
                <Button variant="tinted" icon="clipboard" onClick={starterPlanSheet}>{t('Load starter plan')}</Button>
              </div>
            }
          />
        ) : (
          <div className="plan-folders">
            {visiblePlans.map(p => renderPlanFolder(p, false))}
            {showPlansPeek && (
              <div
                className="fade-peek fade-peek-plan"
                role="button"
                tabIndex={0}
                onClick={() => setPlansExpanded(true)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlansExpanded(true) } }}
                aria-label={t('See {0} more plans', orderedPlans.length - 2)}
              >
                <div className="fade-peek-inner" aria-hidden="true">
                  {renderPlanFolder(orderedPlans[2], true)}
                </div>
                <div className="fade-peek-veil">
                  <span className="fade-more-btn">
                    {t('See more (+{0})', orderedPlans.length - 2)}
                    <Icon name="chevronDown" />
                  </span>
                </div>
              </div>
            )}
            {plansExpanded && orderedPlans.length > 2 && (
              <button type="button" className="fade-less-btn" onClick={() => setPlansExpanded(false)}>
                <Icon name="chevronUp" />
                <span>{t('Show less')}</span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
