import { useRef, useState } from 'react'
import { ALL_FEELS, FEEL_LABELS } from '../utils/workout.jsx'
import { CheckIcon, ChevronRight, FlameIcon } from './Icons.jsx'
import FieldDialog from './FieldDialog.jsx'
import './FeelingField.css'

const TITLE = 'How did it feel?'

/** missing: the form was sent off without a feeling, so the row is marked as still needed. */
export default function FeelingField({ value, missing = false, onChange }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const dialog = useRef(null)
  const initial = ALL_FEELS.includes(value) ? value : ALL_FEELS[0]

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="prop"
        data-missing={missing ? '' : undefined}
        aria-label={missing ? `${TITLE} Choose a feeling, required` : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <FlameIcon className="prop-icon feeling-icon" data-feeling={value} />
        <span className="k">{TITLE}</span>
        <span className="v">{FEEL_LABELS[value] ?? 'Choose a feeling'}</span>
        <ChevronRight className="prop-chev" />
      </button>
      {open && (
        <FieldDialog
          dialogRef={dialog}
          title={TITLE}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        >
          {ALL_FEELS.map(feeling => (
            <button
              type="button"
              key={feeling}
              className="feeling-option"
              aria-pressed={value === feeling}
              data-initial-focus={feeling === initial ? '' : undefined}
              onClick={() => {
                onChange(feeling)
                dialog.current.close()
              }}
            >
              <FlameIcon className="prop-icon feeling-icon" data-feeling={feeling} />
              <span>{FEEL_LABELS[feeling]}</span>
              {value === feeling && <CheckIcon className="feeling-check" />}
            </button>
          ))}
        </FieldDialog>
      )}
    </>
  )
}
