import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import {
  effectiveRoutines, effectiveRoutineIds, sessionVolume,
  setsDone, workoutDay, workoutDuration,
} from '../lib/history.ts'
import { fmtDate, fmtDur, fmtVol, todayISO } from '../lib/format.ts'
import { dateLocale, t, tn } from '../lib/i18n.js'
import { startFlow, starterPlanSheet, workoutDetailSheet } from '../sheets.jsx'
import { startPickerSheet } from '../components/StartSheets.jsx'
import { activePlanOf, ensurePlans, planCalendarDay } from '../lib/plans.js'
import { workoutLocation } from '../lib/location.js'
import Icon from '../components/Icon.jsx'
import Elapsed from '../components/Elapsed.jsx'
import MiniBodyMap from '../components/MiniBodyMap.jsx'
import WorkoutCalendar from '../components/WorkoutCalendar.jsx'
import { Button } from '../components/ui.jsx'

export default function Home() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)

  useEffect(() => {
    const st = useStore.getState().S
    if (!Array.isArray(st.plans) || (st.routines?.length && !st.plans.length)) {
      update(s => { ensurePlans(s) })
    }
  }, [update])

  const todayKey = todayISO()
  const [selectedDay, setSelectedDay] = useState(todayKey)
  const [pastExpanded, setPastExpanded] = useState(false)
  const isSelectedToday = selectedDay === todayKey
  const plan = activePlanOf(S)
  const selCal = useMemo(() => planCalendarDay(S, selectedDay), [S, selectedDay])

  const selRoutines = selCal.scheduledRoutines.length
    ? selCal.scheduledRoutines
    : isSelectedToday
      ? effectiveRoutines(S, todayKey)
      : []
  const selIds = selRoutines.length
    ? selRoutines.map(r => r.id)
    : isSelectedToday
      ? effectiveRoutineIds(S, todayKey)
      : []
  const selPrimary = selRoutines[0] || null
  const selName = selRoutines.map(r => r.name).join(' + ')
  const selDone = selCal.workoutsDone || []

  const selectedDateLabel = useMemo(() => {
    const d = new Date(selectedDay + 'T12:00:00')
    return d.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })
  }, [selectedDay])

  const editingSaved = !!S.active?.editingWorkoutId

  const pastWorkouts = useMemo(() => {
    return (Array.isArray(S.workouts) ? [...S.workouts] : [])
      .filter(w => w && w.d)
      .sort((a, b) => (workoutDay(b) || '').localeCompare(workoutDay(a) || '') || ((b.end || b.start || 0) - (a.end || a.start || 0)))
      .slice(0, 10)
  }, [S.workouts])

  const visiblePast = pastExpanded ? pastWorkouts : pastWorkouts.slice(0, 2)
  const showPastPeek = !pastExpanded && pastWorkouts.length > 2

  const renderPastCard = (w, preview = false) => {
    const dur = workoutDuration(w)
    const vol = sessionVolume(w, S)
    const nSets = setsDone(w)
    const loc = workoutLocation(S, w)
    const body = (
      <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="row between" style={{ gap: 8 }}>
            <span className="past-name">{w.name || t('Workout')}</span>
            <span className="past-date">{fmtDate(w.d, true)}</span>
          </div>
          <div className="past-meta">
            {dur > 0 && <span>{fmtDur(dur)}</span>}
            {nSets > 0 && <span>{tn('{0} set', '{0} sets', nSets)}</span>}
            {vol > 0 && <span>{fmtVol(vol, S.unit)}</span>}
          </div>
          {loc && (
            <div className="past-loc">
              <Icon name="mapPin" />
              <span>{loc}</span>
            </div>
          )}
        </div>
        <MiniBodyMap workouts={[w]} body={S.body} showEmpty />
      </div>
    )
    if (preview) return <div className="card past-card">{body}</div>
    return (
      <button
        key={w.id}
        type="button"
        className="card past-card"
        onClick={() => workoutDetailSheet(w)}
      >
        {body}
      </button>
    )
  }

  return (
    <div className="narrow home-clean">
      <header className="home-topbar">
        <h1 className="home-topbar-title">CleanGym</h1>
      </header>

      {/* UNIFIED HERO: Selected-day status header + embedded Workout Calendar (no buttons inside) */}
      <div className={'card home-hero' + (S.active && isSelectedToday ? ' home-hero-active' : '')}>
        <div className="home-hero-top">
          {S.active && isSelectedToday ? (
            <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="home-hero-eyebrow">
                  <span className="wk-resume-dot" aria-hidden="true" />
                  {selectedDateLabel}
                </div>
                <div className="home-hero-title">{S.active.name || t('Workout')}</div>
                {!editingSaved && S.active.start > 0 && (
                  <div className="home-hero-sub">
                    <Elapsed start={S.active.start} pausedAt={S.active.pausedAt} />
                  </div>
                )}
              </div>
              <MiniBodyMap workouts={[S.active]} body={S.body} showEmpty />
            </div>
          ) : selDone.length > 0 ? (
            (() => {
              const w0 = selDone[0]
              const dur = workoutDuration(w0)
              const vol = sessionVolume(w0, S)
              const nSets = setsDone(w0)
              const loc = workoutLocation(S, w0)
              return (
                <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="home-hero-eyebrow">
                      {selectedDateLabel}
                    </div>
                    <div className="home-hero-title">{selDone.map(w => w.name || t('Workout')).join(' + ')}</div>
                    <div className="past-meta" style={{ marginTop: 4 }}>
                      {dur > 0 && <span>{fmtDur(dur)}</span>}
                      {nSets > 0 && <span>{tn('{0} set', '{0} sets', nSets)}</span>}
                      {vol > 0 && <span>{fmtVol(vol, S.unit)}</span>}
                    </div>
                    {loc && (
                      <div className="past-loc" style={{ marginTop: 6 }}>
                        <Icon name="mapPin" />
                        <span>{loc}</span>
                      </div>
                    )}
                  </div>
                  <MiniBodyMap workouts={selDone} body={S.body} showEmpty />
                </div>
              )
            })()
          ) : selPrimary ? (
            <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="home-hero-eyebrow">
                  {selCal.isDeload ? `${selectedDateLabel} · ${t('Deload')}` : selectedDateLabel}
                </div>
                <div className="home-hero-title">{selName}</div>
              </div>
              <MiniBodyMap routines={selRoutines} body={S.body} showEmpty />
            </div>
          ) : plan ? (
            <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="home-hero-eyebrow">{selectedDateLabel}</div>
                <div className="home-hero-title">{t('Rest day')}</div>
              </div>
              <MiniBodyMap body={S.body} showEmpty />
            </div>
          ) : (
            <div className="row between" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="home-hero-eyebrow">{selectedDateLabel}</div>
                <div className="home-hero-title">{t('No active plan yet')}</div>
              </div>
              <MiniBodyMap body={S.body} showEmpty />
            </div>
          )}
        </div>

        {(plan || S.workouts.length > 0) && (
          <>
            <div className="home-hero-cal-sep" />
            <WorkoutCalendar S={S} embedded selectedIso={selectedDay} onSelectDay={setSelectedDay} />
          </>
        )}
      </div>

      {/* STANDALONE ACTION BUTTONS */}
      <div className="home-actions">
        {S.active && isSelectedToday ? (
          <Button variant="primary" icon="play" className="home-start-btn" onClick={() => nav('/workout')}>
            {editingSaved ? t('Continue editing') : t('Resume workout')}
          </Button>
        ) : selDone.length > 0 ? (
          <Button variant="primary" icon="checkCircle" className="home-start-btn" onClick={() => workoutDetailSheet(selDone[0])}>
            {t('View workout')}
          </Button>
        ) : selPrimary && !S.active ? (
          <Button variant="primary" icon="play" className="home-start-btn" onClick={() => startFlow(selIds)}>
            {isSelectedToday ? t('Start Workout') : t('Start {0}', selName)}
          </Button>
        ) : plan && !S.active ? (
          <Button variant="primary" icon="swap" className="home-start-btn" onClick={startPickerSheet}>
            {t('Choose a workout')}
          </Button>
        ) : !plan && !S.active ? (
          <>
            <Button variant="primary" icon="clipboard" className="home-start-btn" onClick={starterPlanSheet}>
              {t('Load starter plan')}
            </Button>
            <Button variant="secondary" className="home-empty-btn" onClick={() => nav('/plan')}>
              {t('Create plan')}
            </Button>
          </>
        ) : null}

        {!S.active && (
          <button type="button" className="btn home-empty-btn" onClick={() => startFlow([])}>
            <Icon name="plus" />
            <span>{t('Start Empty Workout')}</span>
          </button>
        )}

        {!S.active && selDone.length > 0 && isSelectedToday && (
          <button type="button" className="home-swap-link" onClick={startPickerSheet}>
            {t('Start another workout')}
          </button>
        )}

        {!S.active && selDone.length === 0 && selPrimary && (
          <button type="button" className="home-swap-link" onClick={startPickerSheet}>
            {t('Pick another workout')}
          </button>
        )}
      </div>

      {/* PAST WORKOUTS PREVIEW */}
      <section className="home-past">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 className="home-past-h">{t('Past workouts')}</h2>
          {S.workouts.length > 0 && (
            <Button size="sm" variant="ghost" trailingIcon="chevronRight" onClick={() => nav('/history')}>
              {t('See all')}
            </Button>
          )}
        </div>

        {pastWorkouts.length > 0 ? (
          <div className="home-past-list">
            {visiblePast.map(w => renderPastCard(w, false))}
            {showPastPeek && (
              <div
                className="fade-peek fade-peek-past"
                role="button"
                tabIndex={0}
                onClick={() => setPastExpanded(true)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPastExpanded(true) } }}
                aria-label={t('See {0} more past workouts', pastWorkouts.length - 2)}
              >
                <div className="fade-peek-inner" aria-hidden="true">
                  {renderPastCard(pastWorkouts[2], true)}
                </div>
                <div className="fade-peek-veil">
                  <span className="fade-more-btn">
                    {t('See more (+{0})', pastWorkouts.length - 2)}
                    <Icon name="chevronDown" />
                  </span>
                </div>
              </div>
            )}
            {pastExpanded && pastWorkouts.length > 2 && (
              <button type="button" className="fade-less-btn" onClick={() => setPastExpanded(false)}>
                <Icon name="chevronUp" />
                <span>{t('Show less')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="card small muted" style={{ textAlign: 'center', padding: 20 }}>
            {t('Your completed workouts will appear here.')}
          </div>
        )}
      </section>
    </div>
  )
}
