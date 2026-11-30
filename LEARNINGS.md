# INFO 253A Final Project Learnings

## Team

- **Team name:** Group 4
- **Members:** Ernest Makaika, Riska Ardilla Putri, Evan Vlahos, and Chengyi Zhang
- **Course:** INFO 253A, Fall 2026

## Original Goal

Our original goal was to build a browser-based fitness logger that makes it easy
to record completed workouts easily immediately after the exercise.
Instead of requiring a typing session, the project was meant to accept voice
descriptions and use Google Gemini to convert each recording into a structured
workout.

We proposed a calendar view, browsing filters, a summary dashboard, and a Google Gemini API for speech-based workout extraction. We achieved
all of these core goals:

- Users can add, edit, view, and delete workouts.
- Workouts are organized by calendar and type/period filters.
- The app provides summary statistics.
- Workouts persist in browser `localStorage`.
- Gemini processes voice recordings and populates the workout form.
- Users can choose automatic processing or manually confirm processing in
  Settings.

The app is a browser-only demo rather than a hosted production service. API
keys are kept in memory or entered by local developers, and there is no backend
proxy or shared database.

## What the Project Does

The project is a responsive fitness logging app built with React and Vite.
It provides:

- A Home screen with today's workouts and a month calendar.
- A Workouts screen with month grouping and filters for time period and
  workout type.
- A Stats screen with weekly totals, a workout streak, lifting volume, and
  top lifting sets.
- A workout editor for names, descriptions, dates, start times, durations,
  feelings, distances, exercises, and sets.
- Support for running, walking, lifting, yoga, and other workout types.
- Light and dark themes.
- A 12-hour or 24-hour time display.
- Browser-local persistence for workouts and display preferences.
- Voice recording through the browser `MediaRecorder` API.
- Gemini transcription and structured workout extraction from an uploaded
  audio recording.
- Two voice-processing modes: automatic processing after the recording finishes,
  or manual processing through **Fill form from recording**.
- Microphone, API-key, processing, and recording error feedback.

After the user records a workout description, Gemini returns a validated JSON
draft. The app fills the form with the result, while missing required details
remain available for manual review before saving.

## What We Learned

### Building with React

We learned how to divide a single application into reusable screens and
components, including Home, Workouts, Stats, Settings, and the workout log
form. React state made it possible to keep navigation, editing, recordings,
loading states, and saved workouts synchronized.

We also learned to separate state with different lifetimes: React state for the
API key and active UI, and `localStorage` for workouts and preferences that
should reload properly. Since the app is browser-only, the Gemini API key should not be persisted in `localStorage`.

### Working with voice and external AI

Integrating `MediaRecorder`, `getUserMedia`, and Gemini required us to handle microphone permission, become
unavailable while permission is pending, stop recording unexpectedly, or
produce an audio file with an unsupported MIME type. We learned to expose clear
errors and keep the form usable instead of losing the user's manually entered
data.

We also learned that an AI response should never be trusted directly. The
Gemini service validates the response, required names, dates, times,
numbers, workout types, and workout-specific data before it updates the form.
This prevented malformed JSON from directly corrupting the workout state.

### Important learnings, challenges, and mistakes

- Studying familiar workout apps showed us the patterns users already know, which we used for both the interface and the workout schema. That shaped how we designed and built the app.
- We first used `react-calendar` for a month view. We later replaced it with a calendar view on the home screen that toggles with the list and shows one week at a time, with a month picker for jumping between months.
- At first, a finished recording waited for a separate button press to fill the
  form. We then made processing automatic, and finally added a Settings option
  to choose between manual and automatic.
- Voice processing and form editing needed different busy states. We learned to
  disable inputs while Gemini was working and allow cancellation or a retry
  without clearing existing form data.
- Browser microphone access required HTTPS or localhost and an explicit
  permission flow. Handling blur, pointer cancellation, and keyboard activation
  also helped make the Speak control reliable beyond a simple mouse click.
- Schema changes and old localStorage data can break an app after a release.
  We had to account for older workout formats and sample data while preserving
  valid entries.
- API keys in a browser-only app have security limitations. We learned that
  localStorage is not secret storage and that a deployed shared-key application
  should use a backend proxy rather than exposing a key in the client.
- Keeping UI and data consistent required careful handling of relative dates,
  local time formats, optional fields, and workout-specific structures such as
  lifting exercises and sets.

### Tools and technologies learned

- React and Vite for application structure and development.
- JSX and CSS for component layout and responsive behavior.
- Native browser APIs: `MediaRecorder`, `getUserMedia`, `localStorage`,
  `fetch`, and `AbortController`.
- Google Gemini API `generateContent` endpoint with JSON response mode, using
the `gemini-3.5-flash-lite` model.
- Motion, Lucide icons, and adapted Rare UI components for interaction and
  visual feedback.
- Prompt design and validation of structured JSON responses.
- Git and GitHub for collaboration, commits, and pull request workflows.


