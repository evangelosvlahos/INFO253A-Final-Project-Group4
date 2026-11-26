import { useEffect, useRef } from 'react'
import { ChartIcon, DumbbellIcon, HomeIcon, MicIcon, PlusIcon } from './Icons.jsx'
import './Nav.css'

const ITEMS = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'workouts', label: 'Workouts', Icon: DumbbellIcon },
  { id: 'stats', label: 'Stats', Icon: ChartIcon },
]

const isSpeakKey = key => key === ' ' || key === 'Enter'

function Nav({ tab, onChange, mic }) {
  const onLog = tab === 'log'
  const mode = onLog ? mic?.mode : undefined
  const hold = useRef(null)
  const canStart = onLog && mode === 'idle'
  const active = mode === 'requesting' || mode === 'listening'

  useEffect(() => {
    if (!onLog) hold.current = null
  }, [onLog])

  useEffect(() => {
    if (!onLog || !mic) return
    const cancelOnBlur = () => {
      if (hold.current === null && !active) return
      hold.current = null
      mic.onCancel()
    }
    window.addEventListener('blur', cancelOnBlur)
    return () => window.removeEventListener('blur', cancelOnBlur)
  }, [onLog, mic, active])

  function endHold(cancel = false) {
    if (hold.current === null) return
    hold.current = null
    if (cancel) mic?.onCancel()
    else mic?.onFinish()
  }

  return (
    <nav className="nav" aria-label="Primary">
      <div className="nav-pill">
        {ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className="nav-item"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`nav-log ${onLog ? 'has-label' : ''} ${active ? 'is-listening' : ''} ${onLog && mode === 'disabled' ? 'is-disabled' : ''}`}
        aria-label={onLog ? 'Hold to speak, release to finish' : 'Log a workout'}
        disabled={onLog && mode === 'disabled'}
        onPointerDown={event => {
          if (!canStart || hold.current !== null || event.button !== 0 || !event.isPrimary) return
          event.currentTarget.setPointerCapture(event.pointerId)
          hold.current = event.pointerId
          mic.onStart()
        }}
        onPointerUp={event => {
          if (hold.current === event.pointerId) endHold()
        }}
        onPointerCancel={event => {
          if (hold.current === event.pointerId) endHold(true)
        }}
        onLostPointerCapture={event => {
          if (hold.current === event.pointerId) endHold(true)
        }}
        onContextMenu={event => { if (onLog) event.preventDefault() }}
        onKeyDown={event => {
          if (!onLog) return
          if (event.key === 'Escape' && active) {
            if (hold.current !== null) endHold(true)
            else mic.onCancel()
          }
          if (!isSpeakKey(event.key)) return
          event.preventDefault()
          if (!event.repeat && canStart && hold.current === null) {
            hold.current = event.key
            mic.onStart()
          }
        }}
        onKeyUp={event => {
          if (!onLog || !isSpeakKey(event.key)) return
          event.preventDefault()
          if (hold.current === event.key) endHold()
        }}
        onBlur={() => {
          if (typeof hold.current === 'string') endHold(true)
        }}
        onClick={event => {
          if (!onLog) onChange('log')
          // Assistive technology can activate without pointer or key events.
          else if (event.detail === 0 && hold.current === null) {
            if (active) mic.onFinish()
            else if (canStart) mic.onStart()
          }
        }}
      >
        {onLog ? <MicIcon /> : <PlusIcon />}
        {onLog && <span className="nav-log-label" aria-hidden="true">{active ? 'Release' : 'Speak'}</span>}
      </button>
    </nav>
  )
}

export default Nav
