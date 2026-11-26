import { useLayoutEffect, useRef, useState } from 'react'
import {
  MONTHS_LONG, WEEKDAYS, addDays, daysInMonth, fmtDayTitle, fmtDayTitleShort, fmtMonthDay,
  fromISODate, monthCells, startOfMonth, today, toISODate,
} from '../utils/dates.jsx'
import { CalendarIcon, ChevronLeft, ChevronRight } from './Icons.jsx'
import FieldDialog from './FieldDialog.jsx'
import './DateField.css'

const TITLE = 'Choose a date'
const DAY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function fieldLabel(value, now) {
  if (value === now) return `Today, ${fmtMonthDay(value)}`
  if (value === addDays(now, -1)) return `Yesterday, ${fmtMonthDay(value)}`
  const year = fromISODate(value).getFullYear()
  return year === fromISODate(now).getFullYear() ? fmtDayTitleShort(value) : `${fmtMonthDay(value)}, ${year}`
}

function shiftMonth(value, offset) {
  const date = fromISODate(value)
  const first = toISODate(new Date(date.getFullYear(), date.getMonth() + offset, 1))
  return addDays(first, Math.min(date.getDate(), daysInMonth(first)) - 1)
}

export default function DateField({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const dialog = useRef(null)
  const now = today()

  return (
    <>
      <button type="button" ref={trigger} className="prop" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <CalendarIcon className="prop-icon" />
        <span className="k">Date</span>
        <span className="v">{fieldLabel(value, now)}</span>
        <ChevronRight className="prop-chev" />
      </button>
      {open && (
        <FieldDialog
          title={TITLE}
          dialogRef={dialog}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        >
          <DateCalendar
            value={value}
            now={now}
            onPick={date => {
              onChange(date)
              dialog.current.close()
            }}
          />
        </FieldDialog>
      )}
    </>
  )
}

function DateCalendar({ value, now, onPick }) {
  const [activeDay, setActiveDay] = useState(() => value <= now ? value : now)
  const focusDay = useRef(false)
  const grid = useRef(null)
  const month = startOfMonth(activeDay)
  const first = fromISODate(month)
  const year = first.getFullYear()
  const monthLabel = `${MONTHS_LONG[first.getMonth()]} ${year}`

  useLayoutEffect(() => {
    if (!focusDay.current) return
    focusDay.current = false
    grid.current.querySelector('[tabindex="0"]')?.focus()
  }, [activeDay])

  function move(target, focus = false) {
    const next = target > now ? now : target
    if (next === activeDay) return
    focusDay.current = focus
    setActiveDay(next)
  }

  function handleCalendarKey(event) {
    let target
    if (Object.hasOwn(DAY_STEPS, event.key)) {
      target = addDays(activeDay, DAY_STEPS[event.key])
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      target = shiftMonth(activeDay, event.key === 'PageUp' ? -1 : 1)
    } else {
      return
    }
    event.preventDefault()
    move(target, true)
  }

  return (
    <>
      <div className="date-shortcuts">
        <button type="button" onClick={() => onPick(now)}>Today</button>
        <button type="button" onClick={() => onPick(addDays(now, -1))}>Yesterday</button>
      </div>
      <div className="date-month-head">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(shiftMonth(activeDay, -1))}>
          <ChevronLeft />
        </button>
        <h3 aria-live="polite">{monthLabel}</h3>
        <button
          type="button"
          className="icon-btn"
          aria-label="Next month"
          disabled={month >= startOfMonth(now)}
          onClick={() => move(shiftMonth(activeDay, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="date-grid" role="group" aria-label={monthLabel} ref={grid} onKeyDown={handleCalendarKey}>
        {WEEKDAYS.map(day => <span key={day} aria-hidden="true">{day.slice(0, 2)}</span>)}
        {monthCells(month).map((date, index) => date === null ? <span key={index} /> : (
          <button
            type="button"
            key={date}
            disabled={date > now}
            aria-label={`${fmtDayTitle(date)}, ${year}`}
            aria-pressed={date === value}
            aria-current={date === now ? 'date' : undefined}
            tabIndex={date === activeDay ? 0 : -1}
            data-initial-focus={date === activeDay ? '' : undefined}
            onFocus={() => setActiveDay(date)}
            onClick={() => onPick(date)}
          >
            {Number(date.slice(-2))}
          </button>
        ))}
      </div>
    </>
  )
}
