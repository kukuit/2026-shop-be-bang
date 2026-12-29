'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Volume2 } from 'lucide-react'
import styles from './exam.module.css'

type AudioRequest = { text: string; src?: string }
type Playback = { id: string; state: 'loading' | 'playing' | 'error' | 'idle' }
type AudioContextValue = { playback: Playback; play: (id: string, request: AudioRequest) => void; stop: () => void }
const ExamAudioContext = createContext<AudioContextValue | null>(null)
export function audioSupported(): boolean {
  if (typeof window === 'undefined') return false
  return (typeof Audio !== 'undefined' && Boolean(new Audio().canPlayType('audio/wav')))
    || ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined')
}
export function ExamAudioProvider({ children }: { children: React.ReactNode }) {
  const [playback, setPlayback] = useState<Playback>({ id: '', state: 'idle' })
  const active = useRef<HTMLAudioElement>(), utterance = useRef<SpeechSynthesisUtterance>()
  const generation = useRef(0), timeout = useRef<ReturnType<typeof setTimeout>>()
  const cancel = useCallback(() => {
    generation.current += 1
    clearTimeout(timeout.current)
    if (active.current) {
      active.current.onended = active.current.onerror = active.current.onplaying = null
      active.current.pause()
      active.current.removeAttribute('src')
      active.current.load()
      active.current = undefined
    }
    if (utterance.current) {
      utterance.current.onend = utterance.current.onerror = utterance.current.onstart = null
      window.speechSynthesis.cancel()
      utterance.current = undefined
    }
  }, [])
  const stop = useCallback(() => { cancel(); setPlayback({ id: '', state: 'idle' }) }, [cancel])
  const play = useCallback((id: string, request: AudioRequest) => {
    cancel()
    const token = generation.current
    let usingFallback = false
    setPlayback({ id, state: 'loading' })
    const update = (state: Playback['state']) => { if (generation.current === token) setPlayback({ id, state }) }
    const fallback = () => {
      clearTimeout(timeout.current)
      if (generation.current !== token || usingFallback) return
      usingFallback = true
      if (active.current) { active.current.onended = active.current.onerror = active.current.onplaying = null; active.current.pause(); active.current = undefined }
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { update('error'); return }
      const speech = new SpeechSynthesisUtterance(request.text)
      speech.lang = 'en-GB'; speech.rate = 0.85; speech.pitch = 1
      const voices = window.speechSynthesis.getVoices()
      const voice = voices.find(v => v.lang.toLowerCase() === 'en-gb') ?? voices.find(v => /^en[-_]/i.test(v.lang))
      if (voice) speech.voice = voice
      utterance.current = speech
      speech.onstart = () => { clearTimeout(timeout.current); update('playing') }
      speech.onend = () => { utterance.current = undefined; update('idle') }
      speech.onerror = () => { utterance.current = undefined; update('error') }
      timeout.current = setTimeout(() => {
        if (generation.current === token) { speech.onend = speech.onerror = null; window.speechSynthesis.cancel(); update('error') }
      }, 10000)
      window.speechSynthesis.speak(speech)
    }
    if (!request.src || typeof Audio === 'undefined') { fallback(); return }
    const audio = new Audio(request.src)
    active.current = audio
    audio.onplaying = () => { clearTimeout(timeout.current); update('playing') }
    audio.onended = () => { active.current = undefined; update('idle') }
    audio.onerror = fallback
    timeout.current = setTimeout(fallback, 10000)
    void audio.play().catch(fallback)
  }, [cancel])
  useEffect(() => {
    const hide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); cancel() }
  }, [cancel, stop])
  return <ExamAudioContext.Provider value={{ playback, play, stop }}>{children}</ExamAudioContext.Provider>
}
export function useExamAudio() {
  const context = useContext(ExamAudioContext)
  if (!context) throw new Error('ExamAudioProvider is required')
  return context
}
export function AudioButton({ id, request, label = 'Nghe câu hỏi' }: { id: string; request: AudioRequest; label?: string }) {
  const { playback, play } = useExamAudio()
  const state = playback.id === id ? playback.state : 'idle'
  return <div className={styles.audioControl}>
    <button type="button" className={styles.audioButton} onClick={() => play(id, request)} aria-label={label}>
      <Volume2 size={25} aria-hidden="true" />{state === 'loading' ? 'Đang tải…' : state === 'playing' ? 'Đang phát · Nghe lại' : label}
    </button>
    {state === 'error' && <p role="alert" className={styles.audioError}>Chưa phát được âm thanh. Bé bấm loa để thử lại nhé.</p>}
  </div>
}
