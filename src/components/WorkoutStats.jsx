import { Flame } from 'lucide-react'
import { FEEL_LABELS, statsOf } from '../utils/workout.jsx'

/** Up to three headline numbers: big label, small value. */
export function WorkoutStats({ workout }) {
  return (
    <span className="day-stats">
      {statsOf(workout).map(stat => (
        <span key={stat.k}>
          <span className="k">{stat.k}</span>
          <span className="v">{stat.v}</span>
        </span>
      ))}
    </span>
  )
}

/**
 * The feeling label with overlapping flames, or a dot in compact rows.
 */
export function FeelScore({ workout, compact = false }) {
  const label = FEEL_LABELS[workout.feeling]
  if (!label) return null
  const felt = label.toLowerCase()
  return (
    <span
      className={compact ? 'feel-score is-compact' : 'feel-score'}
      data-feeling={workout.feeling}
      role="img"
      aria-label={`Felt ${felt}`}
    >
      {compact ? (
        <span className="feel-dot" aria-hidden="true" />
      ) : (
        <span className="flames" aria-hidden="true">
          <Flame className="back" strokeWidth={2} />
          <Flame className="front" strokeWidth={2} />
        </span>
      )}
      <span className="n" aria-hidden="true">Felt {felt}</span>
    </span>
  )
}
