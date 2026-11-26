import { useEffect, useState } from 'react'
import VoiceNote from './VoiceNote.jsx'

const BAR_COUNT = 40
const FLAT_BARS = Array(BAR_COUNT).fill(0.14)

/** Sample the waveform from the clip itself, including quiet sections. */
function waveform(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  const peaks = Array.from({ length: BAR_COUNT }, (_, i) => {
    const from = Math.floor(i * buffer.length / BAR_COUNT)
    const to = Math.floor((i + 1) * buffer.length / BAR_COUNT)
    const step = Math.max(1, Math.floor((to - from) / 256))
    let peak = 0
    for (const channel of channels) {
      for (let sample = from; sample < to; sample += step) {
        peak = Math.max(peak, Math.abs(channel[sample]))
      }
    }
    return peak
  })
  const scale = Math.max(0.1, ...peaks)
  return peaks.map(peak => Math.max(0.12, peak / scale))
}

/** Give the Rare UI player a local clip and its actual audio levels. */
export default function RecordingPlayback({ clip }) {
  const [url, setUrl] = useState('')
  const [decoded, setDecoded] = useState(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(clip)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [clip])

  useEffect(() => {
    setDecoded(null)
    const AudioContext = window.AudioContext ?? window.webkitAudioContext
    if (!AudioContext) return

    let context
    let cancelled = false
    const closeContext = () => {
      if (context && context.state !== 'closed') void context.close().catch(() => {})
    }

    async function decode() {
      try {
        const bytes = await clip.arrayBuffer()
        if (cancelled) return
        context = new AudioContext()
        const buffer = await context.decodeAudioData(bytes)
        if (!cancelled && buffer.duration > 0) {
          setDecoded({ duration: buffer.duration, bars: waveform(buffer) })
        }
      } catch {
        // The audio element can still play formats that Web Audio can't decode.
      } finally {
        closeContext()
      }
    }

    void decode()
    return () => {
      cancelled = true
      closeContext()
    }
  }, [clip])

  if (!url) return null
  return (
    <div className="voice-playback">
      <VoiceNote
        key={url}
        src={url}
        duration={decoded?.duration ?? 0}
        waveform={decoded?.bars ?? FLAT_BARS}
        accent="var(--accent)"
      />
      <p className="voice-playback-error" role="status">Couldn’t play this recording.</p>
    </div>
  )
}
