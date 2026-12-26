import { useMemo, useState } from 'react'
import { activePlanOf, planCalendarDay, planSummaryLine } from '../lib/plans.js'
import { DAYS, fmtDate, isoOf, todayISO, weekDayOffset, weekStartOf } from '../lib/format.ts'
import { dateLocale, t } from '../lib/i18n.js'
import { menuSheet, workoutDetailSheet } from '../sheets.jsx'
import { startFlow } from '../sheets.jsx'
import Icon from './Icon.jsx'

export default function WorkoutCalendar({ S, embedded = false, selectedIso = null, onSelectDay = null }) {
  const today = todayISO()
  const [monthOffset, setMonthOffset] = useState(0)
  const plan = activePlanOf(S)
  const ws = weekStartOf(S)
  const showTodayBtn = monthOffset !== 0 || (selectedIso != null && selectedIso !== today)

  const { year, month, label, weeks } = useMemo(() => {
    const base = new Date()
    base.setDate(1)
    base.setMonth(base.getMonth() + monthOffset)
    const y = base.getFullYear()
    const m = base.getMonth()
    const first = new Date(y, m, 1, 12)
    const startPad = weekDayOffset(first.getDay(), ws)
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const cells = []
    for (let i = 0; i < startPad; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(isoOf(new Date(y, m, d, 12)))
    }
    while (cells.length % 7 !== 0) cells.push(null)
    const rows = []
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
    return {
      year: y,
      month: m,
      label: first.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }),
      weeks: rows,
    }
  }, [monthOffset, ws])

  const dayHeaders = useMemo(() => {
    const out = []
    for (let i = 0; i < 7; i++) {
      out.push(t(DAYS[(ws + i) % 7]))
    }
    return out
  }, [ws])

  const openDay = (iso, info) => {
    if (info.workoutsDone.length === 1 && !info.scheduledRoutines.length) {
      workoutDetailSheet(info.workoutsDone[0])
      return
    }
    const items = []
    for (const w of info.workoutsDone) {
      items.push({
        icon: 'checkCircle',
        label: w.name || t('Workout'),
        sub: t('Completed'),
        onClick: () => workoutDetailSheet(w),
      })
    }
    for (const r of info.scheduledRoutines) {
      items.push({
        icon: 'play',
        label: t('Start {0}', r.name),
        sub: info.isDeload ? t('Deload week') : t('Scheduled'),
        onClick: () => startFlow([r.id]),
      })
    }
    if (!items.length) {
      items.push({
        icon: 'plus',
        label: t('Start empty workout'),
        onClick: () => startFlow([]),
      })
    }
    menuSheet({
      title: fmtDate(iso, true),
      subtitle: info.weekNum && info.inPlan
        ? `${info.plan?.name || ''} · ${t('Week {0}', info.weekNum)}${info.durationWeeks ? ` / ${info.durationWeeks}` : ''}${info.isDeload ? ' · ' + t('Deload') : ''}`
        : info.isRest ? t('Rest day') : undefined,
      items,
    })
  }

  return (
    <div className={embedded ? 'wcal wcal-embedded' : 'card wcal'}>
      {embedded ? (
        <div className="wcal-emb-hd">
          <div className="wcal-month wcal-month-emb">{label}</div>
          <div className="row" style={{ gap: 4 }}>
            {showTodayBtn && (
              <button
                type="button"
                className="wcal-today-btn"
                onClick={() => { setMonthOffset(0); onSelectDay?.(today) }}
              >
                {t('Today')}
              </button>
            )}
            <button type="button" className="iconbtn wcal-nav" onClick={() => setMonthOffset(o => o - 1)} aria-label={t('Previous month')}>
              <Icon name="chevronLeft" />
            </button>
            <button type="button" className="iconbtn wcal-nav" onClick={() => setMonthOffset(o => o + 1)} aria-label={t('Next month')}>
              <Icon name="chevronRight" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="wcal-hd">
            <div className="wcal-title-wrap">
              <h3 className="wcal-title">{t('Workout calendar')}</h3>
              {plan && <div className="wcal-sub">{plan.name} · {planSummaryLine(plan)}</div>}
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="iconbtn wcal-nav" onClick={() => setMonthOffset(o => o - 1)} aria-label={t('Previous month')}>
                <Icon name="chevronLeft" />
              </button>
              <button type="button" className="iconbtn wcal-nav" onClick={() => setMonthOffset(o => o + 1)} aria-label={t('Next month')}>
                <Icon name="chevronRight" />
              </button>
            </div>
          </div>

          <div className="wcal-month">{label}</div>
        </>
      )}

      <div className="wcal-grid wcal-days" aria-hidden="true">
        {dayHeaders.map((h, i) => <div key={i} className="wcal-dow">{h}</div>)}
      </div>

      <div className="wcal-body" key={`${year}-${month}`}>
        {weeks.map((row, wi) => {
          const sampleIso = row.find(Boolean)
          const rowInfo = sampleIso ? planCalendarDay(S, sampleIso) : null
          const isDeloadWeek = !!(rowInfo && rowInfo.inPlan && rowInfo.isDeload)
          return (
            <div key={wi} className={'wcal-week' + (isDeloadWeek ? ' deload' : '')}>
              {isDeloadWeek && <span className="wcal-deload-tag">{t('Deload')}</span>}
              <div className="wcal-grid">
                {row.map((iso, di) => {
                  if (!iso) return <div key={di} className="wcal-cell wcal-cell-blank" />
                  const info = planCalendarDay(S, iso)
                  const done = info.workoutsDone.length > 0
                  const scheduled = info.scheduledRoutines.length > 0
                  const isToday = iso === today
                  const isSelected = selectedIso === iso
                  const dayNum = Number(iso.slice(8, 10))
                  return (
                    <button
                      key={iso}
                      type="button"
                      className={
                        'wcal-cell' +
                        (isToday ? ' today' : '') +
                        (isSelected ? ' selected' : '') +
                        (done ? ' done' : '') +
                        (!done && scheduled ? ' scheduled' : '') +
                        (info.inPlan ? ' in-plan' : '')
                      }
                      aria-pressed={onSelectDay ? isSelected : undefined}
                      onClick={() => (onSelectDay ? onSelectDay(iso) : openDay(iso, info))}
                      aria-label={`${fmtDate(iso, true)}${done ? ', ' + t('Completed') : scheduled ? ', ' + info.scheduledRoutines.map(r => r.name).join(' + ') : ''}`}
                    >
                      <span className="wcal-num">{dayNum}</span>
                      <span className="wcal-dots">
                        {done && <span className="wcal-dot done" />}
                        {!done && scheduled && <span className="wcal-dot sched" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
