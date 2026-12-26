import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import Elapsed from './Elapsed.jsx'
import { useConnectionTrouble } from './SyncBanner.jsx'
import { retapTab } from '../lib/scroll-top.js'

function Tab({ active, icon, label, onClick, dot, tour }) {
  return (
    <button type="button" className={active ? 'on' : ''} onClick={onClick} data-tour={tour} aria-label={dot ? label + ', ' + t('Connection problem') : undefined}>
      <span className="tab-ic"><Icon name={icon} />{dot && <span className="tab-dot" aria-hidden="true" />}</span>
      <span>{label}</span>
    </button>
  )
}

export const START_HOLD_MS = 450

export function ActiveWorkoutBar() {
  const nav = useNavigate()
  const loc = useLocation()
  const S = useStore(s => s.S)
  const cur = loc.pathname.split('/')[1] || 'home'
  const showing = !!(S.active && cur !== 'workout')
  useEffect(() => {
    document.body.classList.toggle('has-resume-bar', showing)
    return () => document.body.classList.remove('has-resume-bar')
  }, [showing])
  if (!showing) return null
  const editing = !!S.active.editingWorkoutId
  const running = !editing && !S.active.backfill && S.active.start > 0
  return (
    <button type="button" className="wk-resume-bar" onClick={() => nav('/workout')} aria-label={editing ? t('Edit workout') : t('Resume workout')}>
      <span className="wk-resume-dot" aria-hidden="true" />
      <span className="wk-resume-text">
        <span className="wk-resume-title">{S.active.name || t('Workout in progress')}</span>
        <span className="wk-resume-sub">{editing ? t('Editing workout') : t('Workout in progress')}</span>
      </span>
      {running && <span className="wk-resume-time"><Elapsed start={S.active.start} pausedAt={S.active.pausedAt} /></span>}
      <span className="wk-resume-cta">{editing ? t('Edit') : t('Resume')}</span>
    </button>
  )
}

export default function TabBar() {
  const nav = useNavigate()
  const loc = useLocation()
  const user = useStore(s => s.user)
  const isGuest = useStore(s => s.isGuest())
  const trouble = useConnectionTrouble()
  if (!user && !isGuest) return null
  const cur = loc.pathname.split('/')[1] || 'home'
  const PARENT = {
    stats: 'profile',
    history: 'profile',
    'structural-balance': 'profile',
    tools: 'profile',
    'progress-photos': 'profile',
    measurements: 'profile',
    settings: 'profile',
    muscles: 'profile',
    journal: 'profile',
    checkin: 'home',
    library: 'plan',
    trainer: 'profile',
  }
  const parent = PARENT[cur]
  const on = k => cur === k || parent === k

  const switchTab = path => {
    if (loc.pathname !== path || loc.search) nav(path, { replace: true })
    else retapTab(path)
  }

  return (
    <>
      <ActiveWorkoutBar />
      <nav id="tabbar" className="tabbar-3">
        <div className="tabbar-inner">
          <Tab active={on('home')} icon="house" label={t('Home')} onClick={() => switchTab('/home')} tour="tab-home" />
          <Tab active={on('plan')} icon="calendar" label={t('Plan')} onClick={() => switchTab('/plan')} tour="tab-plan" />
          <Tab active={on('profile')} icon="person" label={t('Profile')} dot={trouble} onClick={() => switchTab('/profile')} tour="tab-profile" />
        </div>
      </nav>
    </>
  )
}
