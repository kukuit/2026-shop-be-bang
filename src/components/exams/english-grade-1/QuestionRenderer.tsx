'use client'

import { useEffect, useState } from 'react'
import GameImageView from '@/components/games/general/GameImageView'
import type { GameImage } from '@/components/games/general/game-image'
import type { ArrangeQuestion, ExamAnswer, ExamQuestion, MatchingQuestion } from '@/lib/exams/english-grade-1-unit-1-8/types'
import { AudioButton } from './ExamAudio'
import styles from './exam.module.css'

export function ExamImage({ image, label = 'Hình minh họa' }: { image: GameImage; label?: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let mounted = true
    const resource = new Image()
    resource.onerror = () => { if (mounted) setFailed(true) }
    resource.src = image.src
    return () => { mounted = false; resource.onerror = null }
  }, [image.src])
  return <span className={styles.image}>{failed ? <span role="alert">Chưa tải được hình. Hãy kiểm tra kết nối và tải lại trang.</span>
    : <GameImageView image={{ ...image, alt: label, caption: undefined }} />}</span>
}

function Matching({ q, answer, onChange, disabled }: { q: MatchingQuestion; answer?: ExamAnswer; onChange: (a: ExamAnswer) => void; disabled: boolean }) {
  const [selected, setSelected] = useState<string | null>(null)
  const pairs = answer?.kind === 'matching' ? answer.pairs : {}
  function connect(wordId: string, targetId: string) {
    if (disabled || !q.words.some(w => w.id === wordId)) return
    const next = { ...pairs }
    Object.entries(next).forEach(([word, target]) => { if (target === targetId) delete next[word] })
    next[wordId] = targetId
    onChange({ kind: 'matching', pairs: next }); setSelected(null)
  }
  return <div>
    <div className={styles.matchWords} aria-label="Các từ cần nối">{q.words.map(w => <button type="button" key={w.id} disabled={disabled}
      data-word-id={w.id} aria-pressed={selected === w.id} className={`${styles.tile} ${selected === w.id ? styles.selected : ''}`}
      draggable={!disabled} onDragStart={event => { event.dataTransfer.setData('text/plain', w.id); setSelected(w.id) }}
      onClick={() => setSelected(selected === w.id ? null : w.id)}>{w.text}
      {pairs[w.id] && <small>→ Hình {q.targets.findIndex(t => t.id === pairs[w.id]) + 1}</small>}</button>)}</div>
    <div className={styles.matchTargets}>{q.targets.map((target, index) => {
      const word = q.words.find(w => pairs[w.id] === target.id)
      return <button type="button" key={target.id} disabled={disabled} data-target-id={target.id}
        className={`${styles.matchTarget} ${word ? styles.filled : ''}`} aria-label={`Hình ${index + 1}${word ? `, đã nối ${word.text}` : ', chưa nối'}`}
        onDragOver={e => { if (!disabled) e.preventDefault() }} onDrop={e => { e.preventDefault(); connect(e.dataTransfer.getData('text/plain'), target.id) }}
        onClick={() => { if (selected) connect(selected, target.id); else if (word) { const next = { ...pairs }; delete next[word.id]; onChange({ kind: 'matching', pairs: next }) } }}>
        <span className={styles.optionLabel}>Hình {index + 1}</span><ExamImage image={target.image} label={`Hình ${index + 1}`} />
        <span className={styles.matchLabel}>{word?.text ?? 'Chọn từ để nối'}</span></button>
    })}</div>
    {!disabled && <button type="button" className={styles.reset} onClick={() => { setSelected(null); onChange({ kind: 'matching', pairs: {} }) }}>Xóa các cặp nối</button>}
  </div>
}
function Arrange({ q, answer, onChange, disabled }: { q: ArrangeQuestion; answer?: ExamAnswer; onChange: (a: ExamAnswer) => void; disabled: boolean }) {
  const ids = answer?.kind === 'arrange' ? answer.tileIds : []
  function add(id: string, index = ids.length) {
    if (disabled || ids.includes(id) || !q.tiles.some(t => t.id === id)) return
    const next = [...ids]; next.splice(index, 0, id)
    onChange({ kind: 'arrange', tileIds: next })
  }
  return <div>
    <div className={styles.promptImages}><ExamImage image={q.image} /></div>
    <div className={styles.letterRow} aria-label="Từ bé đã ghép">{q.tiles.map((_, i) => <button type="button" key={i} disabled={disabled}
      aria-label={`Ô chữ ${i + 1}${ids[i] ? ', bấm để bỏ chữ' : ', còn trống'}`} className={styles.letterSlot}
      onDragOver={e => { if (!disabled) e.preventDefault() }} onDrop={e => { e.preventDefault(); add(e.dataTransfer.getData('text/plain'), i) }}
      onClick={() => onChange({ kind: 'arrange', tileIds: ids.filter((_, j) => j !== i) })}>{q.tiles.find(t => t.id === ids[i])?.letter ?? '·'}</button>)}</div>
    <div className={styles.letterRow} aria-label="Các chữ cái để chọn">{q.tiles.map(tile => <button type="button" className={styles.letterTile} key={tile.id}
      data-tile-id={tile.id} aria-label={`Chữ ${tile.letter}`} disabled={disabled || ids.includes(tile.id)} draggable={!disabled && !ids.includes(tile.id)}
      onDragStart={event => event.dataTransfer.setData('text/plain', tile.id)} onClick={() => add(tile.id)}>{tile.letter}</button>)}</div>
    {!disabled && <button type="button" className={styles.reset} onClick={() => onChange({ kind: 'arrange', tileIds: [] })}>Xếp lại từ đầu</button>}
  </div>
}
export default function QuestionRenderer({ question: q, answer, onChange, disabled = false }: {
  question: ExamQuestion; answer?: ExamAnswer; onChange: (answer: ExamAnswer) => void; disabled?: boolean
}) {
  if (q.type === 'MATCH_WORD_IMAGE') return <Matching q={q} answer={answer} onChange={onChange} disabled={disabled} />
  if (q.type === 'ARRANGE_LETTERS') return <Arrange q={q} answer={answer} onChange={onChange} disabled={disabled} />
  if (q.type === 'FILL_FIRST_LETTER' || q.type === 'FILL_MISSING_LETTER') return <div>
    <div className={styles.promptImages}><ExamImage image={q.image} /></div>
    <label className={styles.fillWord}><span lang="en">{q.word.slice(0, q.missingIndex)}</span><input type="text" aria-label="Chữ cái còn thiếu" autoComplete="off" autoCorrect="off"
      autoCapitalize="none" spellCheck={false} maxLength={1} disabled={disabled} value={answer?.kind === 'fill' ? answer.value : ''}
      onChange={e => onChange({ kind: 'fill', value: e.target.value.replace(/[^a-zA-Z]/g, '').toLowerCase() })} />
      <span lang="en">{q.word.slice(q.missingIndex + 1)}</span></label>
  </div>
  if (q.type === 'TRUE_FALSE') return <div>
    <div className={styles.promptImages}><ExamImage image={q.image} /></div><p className={styles.questionText} lang="en">{q.text}</p>
    <div className={styles.options} role="group" aria-label="Đúng hay sai">{[true, false].map(value => <button type="button" key={String(value)} disabled={disabled}
      className={`${styles.option} ${answer?.kind === 'boolean' && answer.value === value ? styles.selected : ''}`}
      aria-pressed={answer?.kind === 'boolean' && answer.value === value} onClick={() => onChange({ kind: 'boolean', value })}>{value ? '✓ Tick' : '✕ Cross'}</button>)}</div>
  </div>
  if (!('options' in q)) return null
  return <div>
    {q.audio && <AudioButton id={q.id} request={q.audio} />}
    {q.text && <p className={styles.questionText} lang="en">{q.text}</p>}
    {q.images && <div className={styles.promptImages}>{q.images.map((image, i) => <ExamImage key={i} image={image} />)}</div>}
    <div className={styles.options} role="group" aria-label="Chọn đáp án">{q.options.map((option, index) => <button type="button" key={option.id}
      data-option-id={option.id} disabled={disabled} className={`${styles.option} ${answer?.kind === 'choice' && answer.optionId === option.id ? styles.selected : ''}`}
      aria-pressed={answer?.kind === 'choice' && answer.optionId === option.id} onClick={() => onChange({ kind: 'choice', optionId: option.id })}
      aria-label={`Đáp án ${String.fromCharCode(65 + index)}${option.text ? `: ${option.text}` : `, hình ${index + 1}`}`}>
      <span className={styles.optionLabel}>{String.fromCharCode(65 + index)}</span>
      {option.text ? <span lang="en">{option.text}</span> : <span className={styles.optionImages}>{option.images!.map((image, i) => <ExamImage key={i} image={image} label={`Đáp án hình ${index + 1}`} />)}</span>}
    </button>)}</div>
  </div>
}
