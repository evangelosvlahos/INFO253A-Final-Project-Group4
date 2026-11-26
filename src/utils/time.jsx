export function isValidTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function formatWorkoutTime(value, timeFormat = '12') {
  if (!isValidTime(value)) throw new Error('Workout time must be HH:mm.')
  if (timeFormat === '24') return value
  const [hour, minute] = value.split(':')
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) >= 12 ? 'PM' : 'AM'}`
}

/** The time without AM or PM, for tight spots: "6:12" in 12-hour, "18:12" in 24-hour. */
export function formatShortTime(value, timeFormat = '12') {
  return formatWorkoutTime(value, timeFormat).replace(/ [AP]M$/, '')
}

/* Minutes from midnight, for doing sums on times. */

export const MINUTES_PER_DAY = 24 * 60

export function toMinutes(value) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
}

export function toClock(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Right now, in minutes from midnight. */
export function nowMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

/** The day of the displayed end time relative to the workout's start date. */
export function endDayLabel(endMinutes) {
  const days = Math.floor(Math.round(endMinutes) / MINUTES_PER_DAY)
  if (days === 0) return ''
  return days === 1 ? 'next day' : `${days} days later`
}

export function formatEndTime(endMinutes, timeFormat, short = false) {
  const format = short ? formatShortTime : formatWorkoutTime
  const clock = format(toClock(Math.round(endMinutes) % MINUTES_PER_DAY), timeFormat)
  const day = endDayLabel(endMinutes)
  return day ? `${clock} ${day}` : clock
}
