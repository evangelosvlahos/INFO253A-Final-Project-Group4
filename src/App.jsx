import Home from './components/Home.jsx'
import Nav from './components/Nav.jsx'
import { MoonIcon, SettingsIcon, SunIcon } from './components/Icons.jsx'

import { useState, useEffect } from 'react'
import Workouts from './components/Workouts.jsx'
import Log from './components/Log.jsx'
import WorkoutDetail from './components/WorkoutDetail.jsx'
import Settings from './components/Settings.jsx'
import Stats from './components/Stats.jsx'
import { ENV_API_KEY } from './services/gemini.jsx'
import { addDays, today } from './utils/dates.jsx'
import { isValidTime } from './utils/time.jsx'

/**
 * @typedef {Object} BaseWorkout
 * @property {string} id
 * @property {string} name Non-empty workout title.
 * @property {string} date YYYY-MM-DD (local date).
 * @property {string} time Workout start time, HH:mm (24-hour local time).
 * @property {number} durationMinutes
 * @property {1 | 2 | 3 | 4} feeling 1 = drained, 4 = good.
 * @property {string} [notes]
 */

/** @typedef {{ reps: number, weightKg: number }} WorkoutSet */
/** @typedef {{ name: string, sets: WorkoutSet[] }} WorkoutExercise */

/**
 * @typedef {BaseWorkout & (
 *   { type: 'running', data: { distanceKm: number } } |
 *   { type: 'lifting', data: { exercises: WorkoutExercise[] } } |
 *   { type: 'yoga', data: Record<string, never> } |
 *   { type: 'walking', data: { distanceKm?: number } } |
 *   { type: 'other', data: Record<string, never> }
 * )} Workout
 */

const STORAGE_KEY = 'fitness-log-workouts-v2'
const SAMPLE_VERSION_KEY = 'fitness-log-sample-version'
const SAMPLE_VERSION = '2'
const PREFERENCES_KEY = 'fitness-log-preferences'
const sampleDay = today()
const legacySampleDates = new Map([
  ['1', '2026-11-04'],
  ['2', '2026-11-03'],
  ['3', '2026-11-02'],
])

/** @type {Workout[]} */
const sampleWorkouts = [
  {
    id: '1',
    name: 'Morning run',
    date: sampleDay,
    time: '07:30',
    durationMinutes: 30,
    feeling: 4,
    notes: 'Easy run around campus.',
    type: 'running',
    data: { distanceKm: 5 },
  },
  {
    id: '2',
    name: 'Strength training',
    date: addDays(sampleDay, -1),
    time: '17:45',
    durationMinutes: 45,
    feeling: 3,
    type: 'lifting',
    data: {
      exercises: [
        {
          name: 'Squat',
          sets: [
            { reps: 8, weightKg: 40 },
            { reps: 8, weightKg: 40 },
          ],
        },
      ],
    },
  },
  {
    id: '3',
    name: 'Yoga',
    date: addDays(sampleDay, -1),
    time: '18:00',
    durationMinutes: 20,
    feeling: 4,
    notes: 'A short stretch after class.',
    type: 'yoga',
    data: {},
  },
  {
    id: '4',
    name: 'Hill walk',
    date: addDays(sampleDay, -4),
    time: '12:10',
    durationMinutes: 55,
    feeling: 2,
    notes: 'The last uphill stretch felt tougher than usual.',
    type: 'walking',
    data: { distanceKm: 4.2 },
  },
  {
    id: '5',
    name: 'Long trail run',
    date: addDays(sampleDay, -8),
    time: '08:15',
    durationMinutes: 68,
    feeling: 1,
    notes: 'Low energy on the way back. Walked the last hill.',
    type: 'running',
    data: { distanceKm: 9.4 },
  },
  {
    id: '6',
    name: 'Bike ride',
    date: addDays(sampleDay, -38),
    time: '16:30',
    durationMinutes: 25,
    feeling: 3,
    notes: 'A steady loop on the bike path.',
    type: 'other',
    data: {},
  },
  {
    id: '7',
    name: 'Upper-body strength',
    date: addDays(sampleDay, -74),
    time: '11:00',
    durationMinutes: 50,
    feeling: 4,
    type: 'lifting',
    data: {
      exercises: [
        {
          name: 'Bench press',
          sets: [
            { reps: 8, weightKg: 25 },
            { reps: 8, weightKg: 30 },
            { reps: 6, weightKg: 35 },
          ],
        },
      ],
    },
  },
]

function App() {
  const [activeView, setActiveView] = useState('home');
  const [workoutType, setWorkoutType] = useState('all')
  const [workoutPeriod, setWorkoutPeriod] = useState('all')
  // What the nav's round button does while the Log screen is open.
  const [mic, setMic] = useState(null)
  // The workout opened on its own screen, if any.
  const [openId, setOpenId] = useState(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [preferences, setPreferences] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY))
      return {
        theme: saved?.theme === 'light' ? 'light' : 'dark',
        timeFormat: saved?.timeFormat === '24' ? '24' : '12',
        autoProcessRecording: saved?.autoProcessRecording === true,
      }
    } catch {
      return { theme: 'dark', timeFormat: '12', autoProcessRecording: false }
    }
  })
  const [workouts, setWorkouts] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === null) return sampleWorkouts

      const entries = JSON.parse(saved)
      if (!Array.isArray(entries) || !entries.every(workout => workout && isValidTime(workout.time))) {
        return sampleWorkouts
      }

      // Good is the top rating on the new four-point scale.
      const parsed = entries.map(workout => workout.feeling === 5 ? { ...workout, feeling: 4 } : workout)

      // Add the new examples once for browsers that still have the older starter set.
      const hasLegacySamples = parsed.some(workout =>
        legacySampleDates.has(workout.id) && legacySampleDates.get(workout.id) === workout.date,
      )
      if (!hasLegacySamples || localStorage.getItem(SAMPLE_VERSION_KEY) === SAMPLE_VERSION) return parsed

      const savedIds = new Set(parsed.map(workout => workout.id))
      const newSamples = sampleWorkouts.filter(workout => !legacySampleDates.has(workout.id) && !savedIds.has(workout.id))
      return [...parsed, ...newSamples]
    } catch {
      return sampleWorkouts
    }
  })

  useEffect(() => {
    try {
      localStorage.removeItem('fitness-log-workouts')
    } catch {
      console.warn('Could not remove old workout data.')
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts))
      localStorage.setItem(SAMPLE_VERSION_KEY, SAMPLE_VERSION)
    } catch {
      console.warn('Could not save workouts.')
    }
  }, [workouts])

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme
  }, [preferences.theme])

  useEffect(() => {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({
        theme: preferences.theme,
        timeFormat: preferences.timeFormat,
        autoProcessRecording: preferences.autoProcessRecording,
      }))
    } catch {
      console.warn('Could not save display preferences.')
    }
  }, [preferences])

  function handleSaveWorkout(entry) {
    const workout = { ...entry, id: crypto.randomUUID() }
    setWorkouts(previous => [workout, ...previous])
  }

  function handleUpdateWorkout(id, patch) {
    setWorkouts(previous => previous.map(workout => (workout.id === id ? { ...workout, ...patch } : workout)))
  }

  function handleDeleteWorkout(id) {
    setWorkouts(previous => previous.filter(workout => workout.id !== id))
  }

  function goTo(view) {
    setOpenId(null)
    setIsSettingsOpen(false)
    setActiveView(view)
    window.scrollTo(0, 0)
  }

  function openWorkout(id) {
    setOpenId(id)
    window.scrollTo(0, 0)
  }

  function openSettings() {
    setIsSettingsOpen(true)
    window.scrollTo(0, 0)
  }

  function closeSettings() {
    setIsSettingsOpen(false)
    window.scrollTo(0, 0)
  }

  const openedWorkout = openId ? workouts.find(workout => workout.id === openId) : undefined
  /** One of the tabs is showing, rather than a screen pushed over them. */
  const onTab = !openedWorkout && !isSettingsOpen

  const isDark = preferences.theme === 'dark'

  // Theme and settings. Each screen places them at the right end of its title row.
  const tools = (
    <div className="head-tools">
      {/* One tap flips the theme; the icon shows the theme it will switch to. */}
      <button
        className="icon-btn"
        type="button"
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        onClick={() => setPreferences(previous => ({ ...previous, theme: isDark ? 'light' : 'dark' }))}
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>
      <button className="icon-btn" type="button" aria-label="Settings" onClick={openSettings}>
        <SettingsIcon />
      </button>
    </div>
  )

  return (
    <div className="app">
      <div className="frame">
        {isSettingsOpen && (
          <Settings
            apiKey={apiKey}
            preferences={preferences}
            onSave={settings => {
              setApiKey(settings.apiKey)
              setPreferences(settings.preferences)
              closeSettings()
            }}
            onClose={closeSettings}
          />
        )}
        {openedWorkout && !isSettingsOpen && (
          <WorkoutDetail
            workout={openedWorkout}
            timeFormat={preferences.timeFormat}
            onBack={() => openWorkout(null)}
            onUpdate={patch => handleUpdateWorkout(openedWorkout.id, patch)}
            onDelete={() => {
              handleDeleteWorkout(openedWorkout.id)
              openWorkout(null)
            }}
          />
        )}
        {onTab && activeView === 'home' && (
          <Home
            workouts={workouts}
            timeFormat={preferences.timeFormat}
            tools={tools}
            onOpen={openWorkout}
            onAll={() => goTo('workouts')}
          />
        )}
        {onTab && activeView === 'workouts' && (
          <Workouts
            workouts={workouts}
            tools={tools}
            onOpen={openWorkout}
            filter={workoutType}
            setFilter={setWorkoutType}
            periodId={workoutPeriod}
            setPeriodId={setWorkoutPeriod}
          />
        )}
        {onTab && activeView === 'stats' && <Stats workouts={workouts} tools={tools} />}
        {/* The Log form stays in place, out of sight, while Settings is open over it,
            so nothing typed or recorded is lost on the way to adding a key. */}
        {!openedWorkout && activeView === 'log' && (
          <div className="screen-keep" hidden={isSettingsOpen}>
            <Log
              timeFormat={preferences.timeFormat}
              autoProcessRecording={preferences.autoProcessRecording}
              // The key typed in Settings comes first; .env.local is the fallback for local development.
              apiKey={apiKey.trim() || ENV_API_KEY}
              onOpenSettings={openSettings}
              onSave={handleSaveWorkout}
              onDone={() => goTo('home')}
              registerMic={setMic}
            />
          </div>
        )}
        {/* A workout and Settings are pushed screens: back button, no tab bar. */}
        {onTab && <Nav tab={activeView} onChange={goTo} mic={mic} />}
      </div>
    </div>
  )
}

export default App
