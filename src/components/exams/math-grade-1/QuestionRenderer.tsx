'use client'

import { SHAPE_TEMPLATES, VISUAL_ITEMS } from '@/lib/exams/math-grade-1/assets'
import { SHAPE_NAMES } from '@/lib/exams/math-grade-1/config'
import type { Answer, EquationAnswer, ImageQuestion, Question, Shape } from '@/lib/exams/math-grade-1/types'
import styles from './exam.module.css'

export function ShapeIcon({ shape, color = '#3b82f6' }: { shape: Shape; color?: string }) {
  return <svg viewBox="0 0 100 100" className={styles.shape} role="img" aria-label={`Hình ${SHAPE_NAMES[shape]}`}>
    <g fill={color} stroke={color} strokeWidth="3" strokeLinejoin="round">
      {shape === 'triangle' && <path d="M50 12 L91 85 H9 Z" />}
      {shape === 'square' && <rect x="15" y="15" width="70" height="70" rx="2" />}
      {shape === 'circle' && <circle cx="50" cy="50" r="36" />}
      {shape === 'rectangle' && <rect x="5" y="26" width="90" height="48" rx="2" />}
    </g>
  </svg>
}

export function NumberInput({ value, onChange, label, disabled = false }: {
  value: string; onChange: (value: string) => void; label: string; disabled?: boolean
}) {
  return <input className={styles.numberInput} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
    maxLength={2} aria-label={label} placeholder="?" value={value} disabled={disabled}
    onChange={event => { if (/^(?:|[0-9]|10)$/.test(event.target.value)) onChange(event.target.value) }} />
}

function VisualItems({ question }: { question: ImageQuestion }) {
  const { a, b, operator, item } = question.payload, visual = VISUAL_ITEMS[item]
  const group = (count: number, cross = 0) => <div className={styles.objectGroup}>
    {Array.from({ length: count }, (_, i) => <span key={i} className={`${styles.object} ${i >= count - cross ? styles.crossed : ''}`} role="img"
      aria-label={`${visual.label}${i >= count - cross ? ' đã bớt đi' : ''}`}>{visual.symbol}</span>)}
  </div>
  return <div className={styles.visualGroups} aria-label={operator === '+' ? 'Hai nhóm đồ vật để gộp lại' : 'Nhóm đồ vật với các hình đã gạch bỏ'}>
    {operator === '+' ? <>{group(a)}<span className={styles.groupDivider}>và</span>{group(b)}</> : group(a, b)}
  </div>
}

export default function QuestionRenderer({ question: q, answer, onChange, disabled = false }: {
  question: Question; answer?: Answer; onChange: (answer: Answer) => void; disabled?: boolean
}) {
  const stringValue = typeof answer === 'string' ? answer : ''
  switch (q.answerType) {
    case 'choice': case 'comparison': case 'shape':
      return <div className={`${styles.choices} ${q.answerType === 'comparison' ? styles.compareChoices : ''}`} role="group" aria-label="Chọn đáp án">
        {q.options.map((option, index) => <button type="button" key={option} disabled={disabled} aria-pressed={answer === option}
          aria-label={q.answerType === 'shape' ? `Chọn hình ${SHAPE_NAMES[option as Shape]}` : `Chọn ${option}`}
          className={`${styles.choice} ${answer === option ? styles.selected : ''}`} onClick={() => onChange(option)}>
          {q.answerType === 'shape' ? <ShapeIcon shape={option as Shape} color={q.payload.colors[index]} />
            : <><span className={styles.choiceLetter}>{String.fromCharCode(65 + index)}</span><span>{option}</span></>}
        </button>)}
      </div>
    case 'number':
      return <div className={styles.center}><label className={styles.inputLabel}>Số cần điền
        <NumberInput value={stringValue} onChange={onChange} label="Số cần điền" disabled={disabled} /></label></div>
    case 'sort': {
      const values = Array.isArray(answer) ? answer : []
      return <div className={styles.sortArea}>
        <div className={styles.sortSlots} aria-label="Thứ tự bé đã chọn">{Array.from({ length: 4 }, (_, i) => <span key={i}>{values[i] ?? '□'}</span>)}</div>
        <p>Bấm lần lượt 4 số. Bấm số đã chọn để bỏ số đó.</p>
        <div className={styles.sortChoices}>{q.payload.numbers.map(n => <button type="button" key={n} disabled={disabled}
          aria-pressed={values.includes(n)} className={`${styles.choice} ${values.includes(n) ? styles.selected : ''}`}
          onClick={() => onChange(values.includes(n) ? values.filter(value => value !== n) : [...values, n])}>{n}</button>)}</div>
        {!disabled && <button type="button" className={styles.textButton} onClick={() => onChange([])}>Làm lại thứ tự</button>}
      </div>
    }
    case 'equation': {
      const value: EquationAnswer = answer && typeof answer === 'object' && !Array.isArray(answer) ? answer : { a: '', b: '', operator: '', result: '' }
      const update = (key: keyof EquationAnswer, next: string) => onChange({ ...value, [key]: next })
      return <div><VisualItems question={q} />
        <div className={styles.equation} role="group" aria-label="Viết đầy đủ phép tính">
          <NumberInput value={value.a} onChange={n => update('a', n)} label="Số thứ nhất" disabled={disabled} />
          <select aria-label="Dấu phép tính" className={styles.numberInput} value={value.operator} disabled={disabled} onChange={e => update('operator', e.target.value)}>
            <option value="">?</option><option value="+">+</option><option value="−">−</option>
          </select>
          <NumberInput value={value.b} onChange={n => update('b', n)} label="Số thứ hai" disabled={disabled} />
          <span>=</span><NumberInput value={value.result} onChange={n => update('result', n)} label="Kết quả" disabled={disabled} />
        </div>
      </div>
    }
    case 'count': {
      const template = SHAPE_TEMPLATES.find(t => t.id === q.payload.templateId)
      return <div>
        {template ? <svg viewBox="0 0 240 200" role="img" aria-label={`Hình ghép để đếm hình ${SHAPE_NAMES[q.payload.target]}`} className={styles.composite}>
          {template.paths.map((d, i) => <path key={i} d={d} fill={i === 0 ? '#e0f2fe' : 'none'} stroke="#2563eb" strokeWidth="3" strokeLinejoin="round" />)}
        </svg> : <div className={styles.shapeCollection}>{q.payload.shapes.map((shape, i) => <ShapeIcon key={i} shape={shape} color={['#3b82f6', '#e87924', '#8b5cf6', '#0d9488'][i % 4]} />)}</div>}
        <div className={styles.center}><label className={styles.inputLabel}>Số hình bé đếm được
          <NumberInput value={stringValue} onChange={onChange} label="Số hình bé đếm được" disabled={disabled} /></label></div>
      </div>
    }
  }
}
