import { useEffect, useRef, useState } from 'react'
import { extractWorkout } from '../services/gemini.jsx'
import { useRecorder } from '../utils/useRecorder.jsx'
import { fmtPace, shortDescription } from '../utils/workout.jsx'
import { fmtMinutes, today } from '../utils/dates.jsx'
import { endDayLabel, formatEndTime, formatWorkoutTime, nowMinutes, toClock, toMinutes } from '../utils/time.jsx'
import { EndTimeSheet, TimeSheet } from './TimeSheet.jsx'
import NumInput, { decimal, digits } from './NumInput.jsx'
import DateField from './DateField.jsx'
import FeelingField from './FeelingField.jsx'
import FluidOrb from './FluidOrb.jsx'
import RecordingPlayback from './RecordingPlayback.jsx'
import {
  CheckIcon, ChevronLeft, ChevronRight, ClockEndIcon, ClockIcon, DistanceIcon, DurationIcon, PaceIcon, PlusIcon, RepsIcon, SetsIcon,
} from './Icons.jsx'
import './WorkoutDetail.css'
import './Log.css'

/** How long the "Workout saved" confirmation stays up before going home. */
const SAVED_MS = 1800

/** Without a key, voice is a step of setting up rather than something that went wrong. */
const NEEDS_KEY = 'Add a Gemini API key in Settings to log by voice. Or fill in the form below.'

/** The types on offer. Each opens its own rows. */
const KINDS = [
  { id: 'running', label: 'Running' },
  { id: 'lifting', label: 'Lifting' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'walking', label: 'Walking' },
  { id: 'other', label: 'Other' },
]

/* Numbers are held as text while typing, so a field can be emptied and retyped. */
const blankExercise = () => ({ name: '', sets: [{ kg: '', reps: '' }] })
const blankForm = () => ({
  name: '',
  description: '',
  type: 'other',
  date: today(),
  time: '',
  duration: '',
  distance: '',
  feeling: null,
  exercises: [blankExercise()],
})

/**
 * Log a workout by filling in the form, laid out like the edit screen. Voice is a
 * shortcut on top of it: the round button in the nav records, Gemini works out
 * what was said, and the fields fill in. The form stays on screen throughout.
 *
 * onOpenSettings opens Settings over the form, for when voice needs a key.
 * onDone is called once the save has been confirmed on screen.
 * registerMic hands the nav's round button its role: { mode, onPress }, or null on leaving.
 */
function Log({ timeFormat = '12', autoProcessRecording = false, apiKey, onOpenSettings, onSave, onDone, registerMic }) {
  const [phase, setPhase] = useState('form')
  const [form, setForm] = useState(blankForm)
  /** Extra detail Gemini picked up from the recording, kept with the workout. */
  const [heardNotes, setHeardNotes] = useState(null)
  /** The recording is with Gemini. */
  const [filling, setFilling] = useState(false)
  /** The last thing voice had to say: why it didn't work. */
  const [voice, setVoice] = useState(null)
  const request = useRef(null)
  /** A finished recording, kept for playback or automatic processing. */
  const [clip, setClip] = useState(null)
  const recorder = useRecorder({
    onAudio: audio => {
      setClip(audio)
      if (autoProcessRecording) fillFrom(audio)
    },
    onError: text => setVoice({ ok: false, text }),
  })
  const recording = recorder.status === 'recording'
  /** While voice is at work the form stays on screen, but can't be typed into. */
  const busy = recorder.status !== 'idle' || filling
  /** Which wheels are open, if any, and the row they belong to. */
  const [picking, setPicking] = useState(null)
  const [anchor, setAnchor] = useState(null)
  /** The field Save was last refused for, and how many times it has been refused. */
  const [flagged, setFlagged] = useState(null)
  const [attempts, setAttempts] = useState(0)
  const fields = useRef(null)
  const set = patch => setForm(previous => ({ ...previous, ...patch }))
  const fmtTime = value => formatWorkoutTime(value, timeFormat)

  function pick(which, event) {
    setAnchor(event.currentTarget.closest('.prop'))
    setPicking(which)
  }

  const isRun = form.type === 'running'
  /** Runs and walks both cover ground; only a run has to say how far. */
  const hasDistance = isRun || form.type === 'walking'
  const isLift = form.type === 'lifting'
  const duration = Number(form.duration)
  const distance = Number(form.distance)
  const allSets = form.exercises.flatMap(exercise => exercise.sets)
  const startMin = form.time ? toMinutes(form.time) : null
  /** When it ended, in minutes from midnight; null until there's a start and a length. */
  const endMin = startMin !== null && Number.isFinite(duration) && duration > 0 ? startMin + duration : null
  const keepEnd = endMin !== null && !endDayLabel(endMin)

  function setExercise(exerciseIndex, patch) {
    set({ exercises: form.exercises.map((exercise, index) => (index === exerciseIndex ? { ...exercise, ...patch } : exercise)) })
  }

  function setCell(exerciseIndex, setIndex, patch) {
    setExercise(exerciseIndex, {
      sets: form.exercises[exerciseIndex].sets.map((item, index) => (index === setIndex ? { ...item, ...patch } : item)),
    })
  }

  /** Start recording. Without a key there's nowhere to send it, so say so instead. */
  function beginListening() {
    setVoice(null)
    setClip(null)
    setPicking(null)
    if (!apiKey.trim()) {
      setVoice({ ok: false, needsKey: true, text: NEEDS_KEY })
      return
    }
    recorder.start()
  }

  function finishListening() {
    if (recorder.finish() === false) {
      setVoice({ text: 'Once microphone access is allowed, hold Speak again.' })
    }
  }

  /** Send the recording to Gemini and fill in what it heard. Anything it missed is left as it was. */
  async function fillFrom(audio) {
    const controller = new AbortController()
    request.current = controller
    const timeout = setTimeout(() => controller.abort(), 60_000)
    setFilling(true)
    setVoice(null)
    try {
      const draft = await extractWorkout({ audio, apiKey, localDate: today(), signal: controller.signal })
      if (request.current !== controller) return
      const heard = draft.data.exercises ?? []
      setForm(previous => ({
        ...previous,
        name: draft.name,
        type: draft.type,
        date: draft.date ?? previous.date,
        time: draft.time ?? previous.time,
        duration: draft.durationMinutes !== null ? String(draft.durationMinutes) : previous.duration,
        distance: draft.data.distanceKm != null ? String(draft.data.distanceKm) : previous.distance,
        feeling: draft.feeling ?? previous.feeling,
        description: draft.notes ? shortDescription(draft.notes) : previous.description,
        exercises: heard.length
          ? heard.map(exercise => ({
              name: exercise.name,
              sets: exercise.sets.length
                ? exercise.sets.map(item => ({
                    kg: item.weightKg !== null ? String(item.weightKg) : '',
                    reps: item.reps !== null ? String(item.reps) : '',
                  }))
                : [{ kg: '', reps: '' }],
            }))
          : previous.exercises,
      }))
      setHeardNotes(draft.notes)
      // The filled-in form is the confirmation; nothing more to say about it.
      setClip(null)
    } catch (cause) {
      if (request.current !== controller) return
      setClip(null)
      const text = controller.signal.aborted ? 'That took too long. Try again.' : cause instanceof Error ? cause.message : 'Something went wrong. Try again.'
      // A problem with the key is fixed in Settings, so the card offers the way there.
      setVoice({ ok: false, needsKey: /API key/i.test(text), text })
    } finally {
      clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setFilling(false)
      }
    }
  }

  /** Stop listening or waiting, and leave the form as it is. */
  function cancelVoice() {
    recorder.cancel()
    request.current?.abort()
    request.current = null
    setFilling(false)
  }

  // Back from Settings with a different key: the complaint about the old one no longer applies.
  useEffect(() => {
    setVoice(current => (current?.needsKey ? null : current))
  }, [apiKey])

  // Leaving the screen drops any request still in flight.
  useEffect(() => () => request.current?.abort(), [])

  /**
   * Every field the form needs, in the order it reads, and whether each is still unanswered.
   * Those in the set tables say which exercise and set they belong to.
   */
  function required() {
    const list = [
      { field: 'name', empty: !form.name.trim() },
      { field: 'type', empty: !form.type },
      { field: 'start', empty: !form.time },
      { field: 'end', empty: !Number.isFinite(duration) || duration <= 0 },
      { field: 'feeling', empty: !form.feeling },
    ]
    if (isRun) list.push({ field: 'distance', empty: !(distance > 0) })
    if (isLift) {
      form.exercises.forEach(({ name, sets }, exercise) => {
        list.push({ field: 'exercise', exercise, empty: !name.trim() })
        sets.forEach((item, set) => {
          list.push({ field: 'kg', exercise, set, empty: item.kg === '' })
          list.push({ field: 'reps', exercise, set, empty: !(Number(item.reps) >= 1) })
        })
      })
    }
    return list
  }
  const sameField = (a, b) => a.field === b.field && a.exercise === b.exercise && a.set === b.set
  const needed = required()
  /** The first field still unanswered; null once the form can be saved. */
  const needs = needed.find(item => item.empty) ?? null
  /** A field is marked only by trying to save without it, and only until it's answered. */
  const marked = flagged && needed.some(item => item.empty && sameField(item, flagged)) ? flagged : null
  const isMarked = (field, exercise, set) => marked !== null && sameField(marked, { field, exercise, set })
  /** The attribute that marks a field; absent when it isn't the one. */
  const mark = (...where) => (isMarked(...where) ? '' : undefined)

  // Answering the marked field ends the warning. The next one waits for the next try at saving.
  useEffect(() => {
    if (flagged && !marked) setFlagged(null)
  }, [flagged, marked])

  function save() {
    // Not ready: point at the first thing missing instead.
    if (needs) {
      setFlagged(needs)
      setAttempts(count => count + 1)
      return
    }
    const description = form.description.trim()
    // What was said in full is kept, unless the short line it became has been rewritten since.
    const notes = heardNotes && description === shortDescription(heardNotes) ? heardNotes : description
    onSave({
      name: form.name.trim(),
      date: form.date,
      time: form.time,
      durationMinutes: duration,
      feeling: form.feeling,
      ...(notes ? { notes } : {}),
      type: form.type,
      data: isLift
        ? {
            exercises: form.exercises.map(exercise => ({
              name: exercise.name.trim(),
              sets: exercise.sets.map(item => ({ reps: Number(item.reps), weightKg: Number(item.kg) || 0 })),
            })),
          }
        : hasDistance && distance > 0
          ? { distanceKm: distance }
          : {},
    })
    setPhase('saved')
  }

  // Each try at saving too early brings the missing field into view, ready to fill, with a small nudge.
  useEffect(() => {
    const field = attempts > 0 && fields.current?.querySelector('[data-missing]')
    if (!field) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const control = field.matches('input, button') ? field : field.querySelector('input, button')
    control?.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
    if (!still) {
      const moved = field.querySelector('.v') ?? field
      moved.animate?.({ transform: ['none', 'translateX(-4px)', 'translateX(3px)', 'translateX(-2px)', 'none'] }, { duration: 320, easing: 'ease-out' })
    }
  }, [attempts])

  // Close the loop: confirm the save, then hand back to Home.
  useEffect(() => {
    if (phase !== 'saved') return
    const id = setTimeout(onDone, SAVED_MS)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function reset() {
    cancelVoice()
    setClip(null)
    setForm(blankForm())
    setFlagged(null)
    setAttempts(0)
    setHeardNotes(null)
    setVoice(null)
    setPicking(null)
    setPhase('form')
  }

  // Keep the nav control active during the hold, including the permission wait.
  useEffect(() => {
    const mode = phase === 'saved' || filling ? 'disabled' : recording ? 'listening' : recorder.status
    registerMic({ mode, onStart: beginListening, onFinish: finishListening, onCancel: recorder.cancel })
    return () => registerMic(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, filling, recorder.status, apiKey])

  // ---------- render ----------

  if (phase === 'saved') {
    return (
      <section className="screen log-screen">
        <div className="saved rise" role="status" aria-live="polite">
          <span className="saved-mark" aria-hidden="true">
            <CheckIcon />
          </span>
          <h1 className="home-title">Workout saved</h1>
        </div>
      </section>
    )
  }

  const dirty = JSON.stringify(form) !== JSON.stringify(blankForm())

  return (
    <section className="screen log-screen edit">
      <div className="edit-bar">
        <button type="button" className="detail-back" aria-label="Back" onClick={onDone}>
          <ChevronLeft />
        </button>
        <h1 className="edit-bar-title">Log workout</h1>
        {/* Dimmed until the form is complete, but still answers a tap by marking what's missing. */}
        <button type="button" className="edit-save" disabled={busy} aria-disabled={needs !== null || undefined} onClick={save}>
          Save
        </button>
      </div>

      {/* Voice, above the form it fills in. A blank form opens with the invitation to speak;
          after that the card shows what voice is doing, or what went wrong. The form stays where it is. */}
      {(busy || clip || voice || !dirty) && (
        <div className="vc-said rise">
          <div className="vc-said-top">
            <span className="vc-label">
              {recording ? 'Listening' : busy ? 'One moment' : clip ? 'Recording ready' : voice && !voice.needsKey ? 'Voice' : 'Log by voice'}
            </span>
            {busy ? (
              <button type="button" className="vc-rerecord" onClick={cancelVoice}>
                Cancel
              </button>
            ) : (
              clip && (
                <button type="button" className="vc-rerecord" onClick={() => setClip(null)}>
                  Discard
                </button>
              )
            )}
          </div>
          <div className="vc-listening">
            {recording && <FluidOrb size={44} color="#1a73f2" />}
            <p className="vc-quote" role={voice?.ok === false && !voice.needsKey ? 'alert' : 'status'}>
              {recorder.status === 'requesting'
                ? 'Waiting for the microphone…'
                : recording
                  ? 'Say what you did. Release Speak to finish.'
                  : filling
                    ? 'Filling in the form…'
                    : voice?.needsKey
                      ? linkSettings(voice.text, onOpenSettings)
                      : voice
                        ? voice.text
                        : clip
                          ? 'Choose Fill form from recording to send it to Google Gemini.'
                          : apiKey.trim()
                            ? 'Hold Speak and describe your workout, then release to finish. You can also fill in the form below.'
                            : linkSettings(NEEDS_KEY, onOpenSettings)}
            </p>
          </div>
          {clip && (
            <>
              <RecordingPlayback clip={clip} />
              {!busy && !autoProcessRecording && (
                <div className="vc-actions">
                  <button type="button" className="vc-save" onClick={() => fillFrom(clip)}>
                    Fill form from recording
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* The form itself. It can't be typed into while voice is at work. */}
      <div ref={fields} className={`log-fields ${busy ? 'is-busy' : ''}`} inert={busy ? '' : undefined}>
        <input
          className="detail-title edit-name"
          value={form.name}
          onChange={event => set({ name: event.target.value })}
          placeholder="Workout name"
          aria-label="Workout name"
          aria-invalid={isMarked('name') || undefined}
          data-missing={mark('name')}
          autoComplete="off"
        />
        <input
          className="detail-desc edit-desc"
          value={form.description}
          maxLength={60}
          onChange={event => set({ description: event.target.value })}
          placeholder="Add a short description"
          aria-label="Short description"
          autoComplete="off"
        />

        <div className="period-toggle log-kind" role="group" aria-label="Type" data-missing={mark('type')}>
          {KINDS.map(kind => (
            <button key={kind.id} type="button" aria-pressed={form.type === kind.id} onClick={() => set({ type: kind.id })}>
              {kind.label}
            </button>
          ))}
        </div>

        {/* The common fields are followed by any fields this type needs. */}
        {form.type && (
          <div className="props rise">
            <DateField value={form.date} onChange={date => set({ date })} />

            {/* The time frame, one row for each thing asked: when it started, then when
                it ended. The end waits for a start to count from. */}
            <button
              type="button"
              className="prop"
              aria-haspopup="dialog"
              aria-expanded={picking === 'start'}
              aria-label={form.time ? `Start time, ${fmtTime(form.time)}` : isMarked('start') ? 'Add a start time, required' : 'Add a start time'}
              data-missing={mark('start')}
              onClick={event => pick('start', event)}
            >
              <ClockIcon className="prop-icon" />
              <span className="k">Start time</span>
              <span className="v">{form.time ? fmtTime(form.time) : 'Add a start time'}</span>
              <ChevronRight className="prop-chev" />
            </button>
            <button
              type="button"
              className="prop"
              disabled={startMin === null}
              aria-haspopup="dialog"
              aria-expanded={picking === 'end'}
              aria-label={endMin !== null ? `End time, ${formatEndTime(endMin, timeFormat)}` : isMarked('end') ? 'Add an end time, required' : 'Add an end time'}
              data-missing={mark('end')}
              onClick={event => pick('end', event)}
            >
              <ClockEndIcon className="prop-icon" />
              <span className="k">End time</span>
              <span className="v">{endMin !== null ? formatEndTime(endMin, timeFormat) : 'Add an end time'}</span>
              <ChevronRight className="prop-chev" />
            </button>
            {/* Worked out from the two times above, like the pace below. */}
            <div className="prop">
              <DurationIcon className="prop-icon" aria-hidden="true" />
              <span className="k">Duration</span>
              <span className="v">{duration > 0 ? fmtMinutes(duration) : '–'}</span>
            </div>

            <FeelingField value={form.feeling} missing={isMarked('feeling')} onChange={feeling => set({ feeling })} />

            {hasDistance && (
              <>
                <label className="prop" data-missing={mark('distance')}>
                  <DistanceIcon className="prop-icon" aria-hidden="true" />
                  <span className="k">Distance</span>
                  <span className="v">
                    <NumInput
                      label="Distance in kilometres"
                      value={form.distance}
                      unit="km"
                      invalid={isMarked('distance')}
                      onChange={value => set({ distance: decimal(value) })}
                    />
                  </span>
                  <ChevronRight className="prop-chev" aria-hidden="true" />
                </label>
                <div className="prop">
                  <PaceIcon className="prop-icon" aria-hidden="true" />
                  <span className="k">Pace</span>
                  <span className="v">{duration > 0 && distance > 0 ? fmtPace(duration, distance) : '–'}</span>
                </div>
              </>
            )}

            {/* Counted from the set table below. */}
            {isLift && (
              <>
                <div className="prop">
                  <SetsIcon className="prop-icon" aria-hidden="true" />
                  <span className="k">Sets</span>
                  <span className="v">{allSets.length}</span>
                </div>
                <div className="prop">
                  <RepsIcon className="prop-icon" aria-hidden="true" />
                  <span className="k">Reps</span>
                  <span className="v">{allSets.reduce((count, item) => count + (Number(item.reps) || 0), 0)}</span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Strength: every exercise, set by set, in the same table as the edit screen. */}
        {isLift &&
          form.exercises.map((exercise, exerciseIndex) => (
            <div className="log-exercise" key={exerciseIndex}>
              <table className="sets">
                <caption>
                  <input
                    className="log-ex-name"
                    value={exercise.name}
                    onChange={event => setExercise(exerciseIndex, { name: event.target.value })}
                    placeholder="Exercise name"
                    aria-label={`Exercise ${exerciseIndex + 1} name`}
                    aria-invalid={isMarked('exercise', exerciseIndex) || undefined}
                    data-missing={mark('exercise', exerciseIndex)}
                    autoComplete="off"
                  />
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Set</th>
                    <th scope="col">Kg</th>
                    <th scope="col">Reps</th>
                  </tr>
                </thead>
                <tbody>
                  {exercise.sets.map((item, setIndex) => (
                    <tr key={setIndex}>
                      <th scope="row">{setIndex + 1}</th>
                      <td data-missing={mark('kg', exerciseIndex, setIndex)}>
                        <NumInput
                          label={`Exercise ${exerciseIndex + 1}, set ${setIndex + 1}, kilograms`}
                          value={item.kg}
                          invalid={isMarked('kg', exerciseIndex, setIndex)}
                          onChange={value => setCell(exerciseIndex, setIndex, { kg: decimal(value) })}
                        />
                      </td>
                      <td data-missing={mark('reps', exerciseIndex, setIndex)}>
                        <NumInput
                          label={`Exercise ${exerciseIndex + 1}, set ${setIndex + 1}, reps`}
                          value={item.reps}
                          invalid={isMarked('reps', exerciseIndex, setIndex)}
                          onChange={value => setCell(exerciseIndex, setIndex, { reps: digits(value) })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="log-row-actions">
                {/* A new set starts as a copy of the last one: most sets repeat. */}
                <button
                  type="button"
                  className="vc-add"
                  onClick={() => setExercise(exerciseIndex, { sets: [...exercise.sets, { ...exercise.sets[exercise.sets.length - 1] }] })}
                >
                  <PlusIcon aria-hidden="true" />
                  Add set
                </button>
                {exercise.sets.length > 1 && (
                  <button type="button" className="vc-add" onClick={() => setExercise(exerciseIndex, { sets: exercise.sets.slice(0, -1) })}>
                    Remove last set
                  </button>
                )}
                {form.exercises.length > 1 && (
                  <button
                    type="button"
                    className="vc-add"
                    onClick={() => set({ exercises: form.exercises.filter((_, index) => index !== exerciseIndex) })}
                  >
                    Remove exercise
                  </button>
                )}
              </div>
            </div>
          ))}
        {isLift && (
          <button type="button" className="vc-add log-add-exercise" onClick={() => set({ exercises: [...form.exercises, blankExercise()] })}>
            <PlusIcon aria-hidden="true" />
            Add exercise
          </button>
        )}
      </div>

      <div style={{ flex: 1 }} />

      {dirty && (
        <div className="vc-actions">
          <button type="button" className="vc-discard" onClick={reset}>
            Discard
          </button>
        </div>
      )}

      {/* Keep a same-day end fixed. For overnight workouts, keep the duration instead. */}
      {picking === 'start' && (
        <TimeSheet
          title="Start time"
          anchor={anchor}
          timeFormat={timeFormat}
          value={startMin ?? Math.max(0, nowMinutes() - (duration > 0 ? Math.round(duration) : 0))}
          check={minutes =>
            !keepEnd || minutes < endMin
              ? { ok: true, text: '' }
              : { ok: false, text: `Has to be before the ${formatEndTime(endMin, timeFormat)} end` }
          }
          onDone={minutes => {
            set(
              keepEnd && minutes !== startMin
                ? { time: toClock(minutes), duration: String(duration + (startMin - minutes)) }
                : { time: toClock(minutes) },
            )
            setPicking(null)
          }}
          onClose={() => setPicking(null)}
        />
      )}

      {/* The end. The start stays where it is, and the length follows. */}
      {picking === 'end' && startMin !== null && (
        <EndTimeSheet
          anchor={anchor}
          timeFormat={timeFormat}
          start={startMin}
          end={endMin}
          onDone={minutes => set({ duration: String(minutes) })}
          onClose={() => setPicking(null)}
        />
      )}

    </section>
  )
}

/**
 * A message that mentions Settings, with that word made into the way there.
 * The form and any recording stay as they are while Settings is open.
 */
function linkSettings(text, onOpen) {
  const [before, ...rest] = text.split('Settings')
  if (!rest.length) return text
  return (
    <>
      {before}
      <button type="button" className="vc-link" onClick={onOpen}>
        Settings
      </button>
      {rest.join('Settings')}
    </>
  )
}

export default Log
