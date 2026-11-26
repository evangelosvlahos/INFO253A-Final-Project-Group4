import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_AUDIO_BYTES } from '../services/gemini.jsx'

/** Recordings stop by themselves after this long. */
const MAX_MS = 120_000

/**
 * Record a short clip from the microphone. `start` asks for the mic and begins;
 * `stop` ends it and hands the audio to `onAudio`; `cancel` throws it away.
 * Problems arrive through `onError`, worded for the user.
 * `status` is 'idle', 'requesting' or 'recording'.
 */
export function useRecorder({ onAudio, onError }) {
  const [status, setStatus] = useState('idle')
  const session = useRef({ active: true, attempt: null, stream: null, recorder: null, timer: undefined })
  // The latest callbacks, so a recording started earlier still reports to the current screen.
  const handlers = useRef({ onAudio, onError })
  handlers.current = { onAudio, onError }

  const release = useCallback(() => {
    const current = session.current
    current.attempt = null
    clearTimeout(current.timer)
    current.stream?.getTracks().forEach(track => track.stop())
    current.stream = null
    current.recorder = null
  }, [])

  const stop = useCallback(() => {
    const recorder = session.current.recorder
    if (recorder?.state === 'recording') recorder.stop()
  }, [])

  const cancel = useCallback(() => {
    const recorder = session.current.recorder
    if (recorder) {
      recorder.onstop = null
      recorder.onerror = null
      if (recorder.state !== 'inactive') recorder.stop()
    }
    release()
    if (session.current.active) setStatus('idle')
  }, [release])

  // Releasing the button before permission arrives invalidates that attempt.
  const finish = useCallback(() => {
    const current = session.current
    if (!current.attempt) return
    if (!current.recorder) {
      cancel()
      return false
    }
    stop()
  }, [cancel, stop])

  const start = useCallback(async () => {
    const current = session.current
    if (!current.active || current.attempt) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      handlers.current.onError('This browser can’t record. Fill the form in by hand instead.')
      return
    }
    const attempt = Symbol()
    current.attempt = attempt
    setStatus('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (current.attempt !== attempt) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      current.stream = stream
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {})
      current.recorder = recorder
      const chunks = []
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onstop = () => {
        if (current.attempt !== attempt) return
        release()
        setStatus('idle')
        const audio = new Blob(chunks, { type: recorder.mimeType })
        if (!audio.size || audio.size > MAX_AUDIO_BYTES) handlers.current.onError('The recording is empty or too long. Try a shorter one.')
        else handlers.current.onAudio(audio)
      }
      recorder.onerror = () => {
        if (current.attempt !== attempt) return
        recorder.onstop = null
        if (recorder.state !== 'inactive') recorder.stop()
        release()
        setStatus('idle')
        handlers.current.onError('Recording failed. Try again, or fill the form in by hand.')
      }
      recorder.start()
      setStatus('recording')
      current.timer = setTimeout(stop, MAX_MS)
    } catch (cause) {
      if (current.attempt !== attempt) return
      release()
      setStatus('idle')
      handlers.current.onError(
        cause instanceof DOMException && cause.name === 'NotAllowedError'
          ? 'Microphone is off. Allow it in your browser settings to fill this in by voice.'
          : 'Couldn’t start recording. Try again, or fill the form in by hand.',
      )
    }
  }, [release, stop])

  // Leaving the screen ends any recording and lets go of the microphone.
  useEffect(() => {
    const current = session.current
    current.active = true
    return () => {
      current.active = false
      cancel()
    }
  }, [cancel])

  return { status, start, finish, cancel }
}
