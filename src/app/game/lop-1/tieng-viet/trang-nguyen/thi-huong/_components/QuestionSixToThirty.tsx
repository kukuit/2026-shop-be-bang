'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import Image from 'next/image'
import type { ExpectedAnswer, GeneratedQuestionSixToThirty, QuestionPart } from '../_exam/questions-six-to-thirty'
import type { ExamVisual } from '../../thi-thu/_exam/types'
import { expectedAnswerText, isExpectedAnswer } from '../_exam/questions-six-to-thirty'
import { checkQuestionSixToThirtyAnswer } from '../_lib/question-six-to-thirty-actions'
import TestQuestionShell from './TestQuestionShell'
import { useLocalExamHistory } from './LocalExamHistory'
import styles from './question-one.module.css'

type QuestionView = Omit<GeneratedQuestionSixToThirty, 'seed' | 'expected'>
export type SubmittedAnswer = { choiceId?: string; values?: Record<string, string>; text?: Record<string, string> }

type DragMatchPoint = { rowId: string; optionId: string; x1: number; y1: number; x2: number; y2: number }

function TextDragMatchBoard({ question, values, disabled, onConnect, onDisconnect }: {
  question: QuestionView
  values: Record<string, string>
  disabled: boolean
  onConnect(rowId: string, optionId: string): void
  onDisconnect(rowId: string): void
}) {
  const boardRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ rowId: string; x: number; y: number } | null>(null)
  const suppressNextClickRef = useRef(false)
  const [selectedRow, setSelectedRow] = useState<string | null>(null)
  const [dragging, setDragging] = useState<{ rowId: string; x: number; y: number } | null>(null)
  const [lines, setLines] = useState<DragMatchPoint[]>([])
  const onConnectRef = useRef(onConnect)
  const disabledRef = useRef(disabled)
  onConnectRef.current = onConnect
  disabledRef.current = disabled

  useLayoutEffect(() => {
    const board = boardRef.current
    if (!board) return
    const measure = () => {
      const bounds = board.getBoundingClientRect()
      const next = Object.entries(values).flatMap(([rowId, optionId]) => {
        const source = board.querySelector<HTMLElement>('[data-match-row="' + CSS.escape(rowId) + '"]')
        const target = board.querySelector<HTMLElement>('[data-match-option="' + CSS.escape(optionId) + '"]')
        if (!source || !target) return []
        const sourceBounds = source.getBoundingClientRect()
        const targetBounds = target.getBoundingClientRect()
        return [{
          rowId,
          optionId,
          x1: sourceBounds.right - bounds.left,
          y1: sourceBounds.top + sourceBounds.height / 2 - bounds.top,
          x2: targetBounds.left - bounds.left,
          y2: targetBounds.top + targetBounds.height / 2 - bounds.top,
        }]
      })
      setLines(next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    window.addEventListener('resize', measure)
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [question.options, question.rows, values])

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const board = boardRef.current
      const active = dragRef.current
      if (!board || !active) return
      const bounds = board.getBoundingClientRect()
      const next = { ...active, x: event.clientX - bounds.left, y: event.clientY - bounds.top }
      dragRef.current = next
      setDragging(next)
    }
    const end = (event: PointerEvent) => {
      const active = dragRef.current
      if (!active) return
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-match-option]')
      const optionId = target?.dataset.matchOption
      if (optionId && !disabledRef.current) {
        onConnectRef.current(active.rowId, optionId)
        suppressNextClickRef.current = true
        window.setTimeout(() => { suppressNextClickRef.current = false }, 0)
      }
      setDragging(null)
      dragRef.current = null
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])

  const board = boardRef.current
  const width = board?.clientWidth ?? 0
  const height = board?.clientHeight ?? 0
  const activeLine = dragging && board ? (() => {
    const source = board.querySelector<HTMLElement>('[data-match-row="' + CSS.escape(dragging.rowId) + '"]')
    if (!source) return null
    const bounds = board.getBoundingClientRect()
    const sourceBounds = source.getBoundingClientRect()
    return { x1: sourceBounds.right - bounds.left, y1: sourceBounds.top + sourceBounds.height / 2 - bounds.top, x2: dragging.x, y2: dragging.y }
  })() : null

  return <div className={styles.textDragMatchBoard} ref={boardRef}>
    <svg className={styles.textDragMatchLines} width={width} height={height} aria-hidden="true">
      {lines.map(line => <g key={line.rowId + '-' + line.optionId}>
        <path d={'M ' + line.x1 + ' ' + line.y1 + ' C ' + (line.x1 + 44) + ' ' + line.y1 + ', ' + (line.x2 - 44) + ' ' + line.y2 + ', ' + line.x2 + ' ' + line.y2} />
        <circle cx={line.x1} cy={line.y1} r="7" />
        <circle cx={line.x2} cy={line.y2} r="7" />
      </g>)}
      {activeLine && <path className={styles.textDragMatchPreview} d={'M ' + activeLine.x1 + ' ' + activeLine.y1 + ' C ' + (activeLine.x1 + 44) + ' ' + activeLine.y1 + ', ' + (activeLine.x2 - 44) + ' ' + activeLine.y2 + ', ' + activeLine.x2 + ' ' + activeLine.y2} />}
    </svg>
    <div className={styles.textDragMatchColumn}>
      {question.rows?.map(row => <button key={row.id} type="button" data-match-row={row.id} className={styles.textDragMatchCard}
        disabled={disabled} onPointerDown={event => {
          if (disabled || event.button !== 0) return
          setSelectedRow(null)
          const bounds = boardRef.current?.getBoundingClientRect()
          const next = { rowId: row.id, x: event.clientX - (bounds?.left ?? 0), y: event.clientY - (bounds?.top ?? 0) }
          dragRef.current = next
          setDragging(next)
        }} onClick={() => setSelectedRow(row.id)}>
        <span>{row.text}</span><i aria-hidden="true" />
      </button>)}
    </div>
    <div className={styles.textDragMatchColumn}>
      {question.options?.map(option => <button key={option.id} type="button" data-match-option={option.id}
        className={styles.textDragMatchCard} disabled={disabled} onClick={() => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false
            return
          }
          if (selectedRow) onConnect(selectedRow, option.id)
          else {
            const connectedRow = Object.entries(values).find(([, value]) => value === option.id)?.[0]
            if (connectedRow) onDisconnect(connectedRow)
          }
          setSelectedRow(null)
        }}>
        <i aria-hidden="true" /><span>{option.text}</span>
        {Object.values(values).includes(option.id) && <b aria-hidden="true">×</b>}
      </button>)}
    </div>
    <p className={styles.textDragMatchHint}>Kéo từ một việc đến đồ dùng phù hợp, hoặc chạm lần lượt hai ô để nối.</p>
  </div>
}

function SpriteCrop({ visual, className }: { visual: ExamVisual; className?: string }) {
  const crop = visual.sprite
  if (!crop) {
    if (visual.type === 'image') return <Image src={visual.value} alt={visual.label ?? 'Hình minh họa'} width={112} height={104} unoptimized className={className} />
    return <span className={className}>{visual.label ?? visual.value}</span>
  }
  const scale = Math.min(112 / crop.width, 104 / crop.height)
  const style = {
    width: crop.width * scale,
    height: crop.height * scale,
    backgroundImage: `url("${crop.spriteSheet}")`,
    backgroundSize: `${crop.sheetWidth * scale}px ${crop.sheetHeight * scale}px`,
    backgroundPosition: `${-crop.x * scale}px ${-crop.y * scale}px`,
  } as CSSProperties
  return <span className={className} role="img" aria-label={visual.label ?? 'Hình minh họa'} style={style} />
}

function ClassificationDragDropBoard({ question, values, disabled, onPlace, onReturn }: {
  question: QuestionView
  values: Record<string, string>
  disabled: boolean
  onPlace(itemId: string, groupId: string): void
  onReturn(itemId: string): void
}) {
  const items = question.items ?? []
  const groups = question.categories ?? []
  const dragRef = useRef<{ itemId: string; pointerId: number; startX: number; startY: number; moved: boolean } | null>(null)
  const suppressClickRef = useRef(false)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [dragPreview, setDragPreview] = useState<{ itemId: string; x: number; y: number } | null>(null)
  const [hoverGroupId, setHoverGroupId] = useState<string | null>(null)

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, item: QuestionPart) {
    if (disabled || event.button !== 0) return
    event.preventDefault()
    dragRef.current = { itemId: item.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }
    setSelectedItemId(item.id)
    setDragPreview({ itemId: item.id, x: event.clientX, y: event.clientY })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const active = dragRef.current
    if (!active || active.pointerId !== event.pointerId) return
    active.moved ||= Math.hypot(event.clientX - active.startX, event.clientY - active.startY) >= 5
    setDragPreview({ itemId: active.itemId, x: event.clientX, y: event.clientY })
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-classify-group]')
    setHoverGroupId(target?.dataset.classifyGroup ?? null)
  }

  function finishDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const active = dragRef.current
    if (!active || active.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragPreview(null)
    setHoverGroupId(null)
    suppressClickRef.current = active.moved
    if (active.moved) window.setTimeout(() => { suppressClickRef.current = false }, 0)
    if (!active.moved) return
    const target = document.elementFromPoint(event.clientX, event.clientY)
    const groupId = target?.closest<HTMLElement>('[data-classify-group]')?.dataset.classifyGroup
    if (groupId) onPlace(active.itemId, groupId)
    else if (target?.closest('[data-classify-source]')) onReturn(active.itemId)
    setSelectedItemId(null)
  }

  function handleTokenClick(itemId: string) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (!disabled) setSelectedItemId(current => current === itemId ? null : itemId)
  }

  function renderToken(item: QuestionPart, placed = false) {
    return <button key={item.id} type="button" data-classify-token aria-label={item.text}
      aria-pressed={selectedItemId === item.id} disabled={disabled}
      className={`${styles.classifyToken} ${item.visual ? styles.classifyTokenImage : styles.classifyTokenText} ${selectedItemId === item.id ? styles.classifyTokenSelected : ''} ${dragPreview?.itemId === item.id ? styles.classifyTokenDragging : ''} ${placed ? styles.classifyTokenPlaced : ''}`}
      onPointerDown={event => startDrag(event, item)} onPointerMove={moveDrag} onPointerUp={finishDrag}
      onPointerCancel={event => {
        if (dragRef.current?.pointerId !== event.pointerId) return
        dragRef.current = null
        setDragPreview(null)
        setHoverGroupId(null)
      }} onClick={() => handleTokenClick(item.id)}>
      {item.visual ? <SpriteCrop visual={item.visual} className={styles.classifySprite} /> : <span>{item.text}</span>}
    </button>
  }

  return <div className={styles.classifyQuestion}>
    {question.note && <p className={styles.classifyNote}>{question.note}</p>}
    <div className={styles.classifySource} data-classify-source aria-label="Các thẻ cần xếp"
      onClick={event => {
        if (event.target !== event.currentTarget || !selectedItemId || disabled) return
        onReturn(selectedItemId)
        setSelectedItemId(null)
      }}>
      {items.filter(item => !values[item.id]).map(item => renderToken(item))}
    </div>
    <div className={styles.classifyGroups}>
      {groups.map(group => <section key={group.id} data-classify-group={group.id} role="group" aria-label={group.text} tabIndex={disabled ? -1 : 0}
        className={`${styles.classifyGroup} ${hoverGroupId === group.id ? styles.classifyGroupHover : ''}`}
        onClick={event => {
          if ((event.target as HTMLElement).closest('[data-classify-token]')) return
          if (selectedItemId && !disabled) {
            onPlace(selectedItemId, group.id)
            setSelectedItemId(null)
          }
        }}
        onKeyDown={event => {
          if (selectedItemId && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            onPlace(selectedItemId, group.id)
            setSelectedItemId(null)
          }
        }}>
        <span className={styles.classifyGroupLabel}>{group.text}</span>
        <div className={styles.classifyPlacedItems}>{items.filter(item => values[item.id] === group.id).map(item => renderToken(item, true))}</div>
      </section>)}
    </div>
    {dragPreview && (() => {
      const item = items.find(candidate => candidate.id === dragPreview.itemId)
      return item ? <div aria-hidden="true" className={styles.classifyDragPreview} style={{ left: dragPreview.x, top: dragPreview.y }}>
        {item.visual ? <span className={`${styles.classifyToken} ${styles.classifyTokenImage}`}><SpriteCrop visual={item.visual} className={styles.classifySprite} /></span>
          : <span className={`${styles.classifyToken} ${styles.classifyTokenText}`}>{item.text}</span>}
      </div> : null
    })()}
  </div>
}

function ImageChoiceOptions({ options }: { options: NonNullable<QuestionView['options']> }) {
  return <div className={styles.imageOptionBoard} aria-label="Các hình và tên đồ vật">
    {options.map(option => <div key={option.id} className={styles.imageOptionCard}>
      <div className={styles.imageOptionFrame}>
        {option.visual && <SpriteCrop visual={option.visual} className={styles.imageOptionSprite} />}
      </div>
      <span className={styles.imageOptionWord}>{option.text}</span>
      <span className={styles.imageOptionLetter}>{option.label}.</span>
    </div>)}
  </div>
}

export function QuestionSixToThirtyCard({ question, questionSeed, testAnswer, showDebug = false, onAnswerChange, gradedResult, hideActions = false, locked = false }: {
  question: QuestionView
  questionSeed?: string
  testAnswer?: ExpectedAnswer
  showDebug?: boolean
  onAnswerChange?: (questionNumber: number, answer: SubmittedAnswer) => void
  gradedResult?: { isCorrect: boolean; correctAnswer: ExpectedAnswer }
  hideActions?: boolean
  locked?: boolean
}) {
  const { recordAttempt, clearAttempt, saveResponse, statusByQuestion, responsesByQuestion, examGrades, examActive, reviewWrongOnly } = useLocalExamHistory()
  const saved = responsesByQuestion[question.number]
  const savedStructured = saved?.kind === 'structured' ? saved.value : undefined
  const [choiceId, setChoiceId] = useState(savedStructured?.choiceId ?? '')
  const [values, setValues] = useState<Record<string, string>>(savedStructured?.values ?? {})
  const [text, setText] = useState<Record<string, string>>(savedStructured?.text ?? {})
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; correctAnswer: ExpectedAnswer } | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState(false)
  const examGrade = examGrades[question.number]
  const submitted: SubmittedAnswer = { choiceId, values, text }
  const answerForDisplay = gradedResult?.correctAnswer ?? feedback?.correctAnswer
  const expectedText = answerForDisplay
    ? expectedAnswerText({ ...question, seed: questionSeed ?? '', expected: answerForDisplay })
    : examGrade?.correctText ?? ''

  useEffect(() => {
    onAnswerChange?.(question.number, { choiceId, values, text })
  }, [choiceId, onAnswerChange, question.number, text, values])

  if (reviewWrongOnly && examGrade?.isCorrect !== false) return null

  function isComplete() {
    if (question.mode === 'choice') return Boolean(choiceId)
    if (question.mode === 'multiple') return Boolean(question.options?.length && question.options.every(option => values[option.id] === 'selected' || values[option.id] === 'not-selected'))
    if (question.mode === 'matching' || question.mode === 'sequence' || question.mode === 'classify') {
      const parts = question.mode === 'matching' ? question.rows : question.items
      return Boolean(parts?.length && parts.every(part => values[part.id]))
    }
    return Boolean(question.fields?.length && question.fields.every(field => text[field.id]?.trim()))
  }

  async function checkAnswer() {
    if (!isComplete()) return
    setChecking(true)
    try {
      if (showDebug && testAnswer) {
        const isCorrect = isExpectedAnswer({ ...question, seed: questionSeed ?? '', expected: testAnswer }, submitted)
        setFeedback({ isCorrect, correctAnswer: testAnswer })
      } else if (questionSeed) {
        const result = await checkQuestionSixToThirtyAnswer(question.number, questionSeed, submitted)
        setFeedback(result)
        const response = question.mode === 'choice'
          ? question.options?.find(option => option.id === choiceId)?.text ?? choiceId
          : question.mode === 'text'
            ? Object.values(text).join(' · ')
            : Object.entries(values).map(([id, value]) => {
              const prompt = question.items?.find(item => item.id === id)?.text ?? question.rows?.find(item => item.id === id)?.text ?? id
              const answer = question.options?.find(option => option.id === value)?.text ?? question.categories?.find(category => category.id === value)?.text ?? value
              return `${prompt}: ${answer}`
            }).join(' · ')
        recordAttempt(question.number, result.isCorrect, response, expectedAnswerText({ ...question, seed: questionSeed, expected: result.correctAnswer }))
      }
      setCheckError(false)
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  function updateValue(id: string, value: string) {
    const nextValues = { ...values }
    if (question.mode === 'matching' && value) {
      for (const [otherId, otherValue] of Object.entries(nextValues)) {
        if (otherId !== id && otherValue === value) delete nextValues[otherId]
      }
    }
    if (value) nextValues[id] = value
    else delete nextValues[id]
    setValues(nextValues)
    setFeedback(null)
    setCheckError(false)
    clearAttempt(question.number)
    saveResponse(question.number, { kind: 'structured', value: { choiceId, values: nextValues, text } })
  }

  function updateText(id: string, value: string) {
    const nextText = { ...text, [id]: value }
    setText(nextText)
    setFeedback(null)
    setCheckError(false)
    clearAttempt(question.number)
    saveResponse(question.number, { kind: 'structured', value: { choiceId, values, text: nextText } })
  }

  return <article id={`question-${question.number}`} data-question-number={question.number} data-exam-status={statusByQuestion[question.number] ?? 'unanswered'} className={styles.questionCard}>
    <div className={styles.prompt}>
      <p><strong>Câu {question.number}.</strong> {question.prompt}</p>
    </div>
    {question.supportingText && <p className={styles.questionSupportingText}>{question.supportingText}</p>}
    {question.image && <div className={`${styles.questionImageFrame} ${styles.questionImageFrameWide}`}>
      <Image src={question.image} alt={`Hình minh họa câu ${question.number}`} width={900} height={420} unoptimized />
    </div>}

    {question.mode === 'choice' && <>
      {question.options?.some(option => option.visual) && <ImageChoiceOptions options={question.options ?? []} />}
      <div className={styles.answerGroup} role="radiogroup" aria-label={`Đáp án câu ${question.number}`}>
        {question.options?.map(option => <label key={option.id} className={styles.answerRow}>
          <input type="radio" name={`answer-${question.id}`} value={option.id} checked={choiceId === option.id} disabled={checking || locked}
            onChange={() => { setChoiceId(option.id); setFeedback(null); setCheckError(false); clearAttempt(question.number); saveResponse(question.number, { kind: 'structured', value: { choiceId: option.id, values, text } }) }} className={styles.answerRadio}
            aria-label={`${option.label ? `Đáp án ${option.label}: ` : ''}${option.text}`} />
          {option.label && <span className={styles.choiceLabel}>{option.label}.</span>}
          {!option.visual && <span>{option.text}</span>}
        </label>)}
      </div>
    </>}

    {question.mode === 'multiple' && <>
      {question.options?.some(option => option.visual) && <ImageChoiceOptions options={question.options ?? []} />}
      <div className={styles.answerGroup} aria-label={`Chọn tất cả đáp án đúng cho câu ${question.number}`}>
        {question.options?.map(option => <label key={option.id} className={styles.answerRow}>
          <input type="checkbox" name={`answer-${question.id}`} checked={values[option.id] === 'selected'} disabled={checking || locked}
            onChange={event => {
              const nextValues = Object.fromEntries((question.options ?? []).map(item => [
                item.id,
                item.id === option.id
                  ? event.currentTarget.checked ? 'selected' : 'not-selected'
                  : values[item.id] ?? 'not-selected',
              ]))
              setValues(nextValues)
              setFeedback(null)
              setCheckError(false)
              clearAttempt(question.number)
              saveResponse(question.number, { kind: 'structured', value: { choiceId, values: nextValues, text } })
            }} className={styles.answerCheckbox} aria-label={option.text} />
          {option.label && <span className={styles.choiceLabel}>{option.label}.</span>}
          <span>{option.text}</span>
        </label>)}
      </div>
    </>}

    {question.mode === 'matching' && <TextDragMatchBoard question={question} values={values} disabled={checking || locked || Boolean(examGrade)}
      onConnect={(rowId, optionId) => updateValue(rowId, optionId)} onDisconnect={rowId => updateValue(rowId, '')} />}

    {question.mode === 'sequence' && <div className={styles.sequenceGrid}>
      {question.items?.map(item => <label key={item.id} className={styles.sequenceRow}>
        <input type="text" inputMode="numeric" pattern="[1-3]" maxLength={1} placeholder="—" autoComplete="off"
          value={values[item.id] ?? ''} disabled={checking || locked} aria-label={`Thứ tự của ${item.text}`}
          onChange={event => {
            const value = event.currentTarget.value
            if (value !== '' && !/^[1-3]$/.test(value)) return
            updateValue(item.id, value)
          }} className={styles.sequenceInput} />
        <span>{item.text}</span>
      </label>)}
    </div>}

    {question.mode === 'classify' && <ClassificationDragDropBoard question={question} values={values} disabled={checking || locked || Boolean(examGrade)}
      onPlace={(itemId, groupId) => updateValue(itemId, groupId)} onReturn={itemId => updateValue(itemId, '')} />}

    {question.mode === 'text' && <div className={`${styles.textFields} ${question.fieldsLayout === 'inline' ? styles.textFieldsInline : ''}`}>
      {question.fields?.map((field, index) => <label key={field.id} className={styles.textField}>
        {(field.before || field.label) && <span>{field.before || field.label}</span>}
        <input aria-label={field.ariaLabel || field.label || field.before?.trim() || `Câu ${question.number}, ô ${index + 1}`} value={text[field.id] ?? ''} disabled={checking || locked} placeholder={field.placeholder ?? 'Nhập câu trả lời'} onChange={event => updateText(field.id, event.target.value)} />
        {field.after && <span>{field.after}</span>}
      </label>)}
    </div>}

    {!hideActions && <div className={styles.actions}>
      {!examActive && !examGrade && <>
      <button type="button" className={styles.checkButton} disabled={!isComplete() || checking} onClick={checkAnswer}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
      </button>
      {checkError && <p className={styles.retry} role="status">Chưa kiểm tra được. Hãy thử lại.</p>}
      {feedback && <p className={feedback.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {feedback.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án: ${expectedText}`}
      </p>}
      </>}
      {examGrade && <p className={examGrade.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {!examGrade.answered ? `Chưa trả lời. Đáp án: ${examGrade.correctText}` : examGrade.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án: ${examGrade.correctText}`}
      </p>}
    </div>}
    {gradedResult && <p className={gradedResult.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
      {gradedResult.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án: ${expectedText}`}
    </p>}
    {showDebug && testAnswer && <details className={styles.debug}>
      <summary>Thông tin để rà generator</summary>
      <p>Đáp án: <strong>{expectedAnswerText({ ...question, seed: questionSeed ?? '', expected: testAnswer })}</strong></p>
    </details>}
  </article>
}

export default function QuestionSixToThirtyQuiz({ questions, testAnswers, testName = 'Test 1', listHref, description }: {
  questions: QuestionView[]
  testAnswers: Record<string, ExpectedAnswer>
  testName?: string
  listHref?: string
  description?: string
}) {
  const questionNumber = questions[0]?.number ?? 6
  return <TestQuestionShell questionNumber={questionNumber} description={description ?? `Mười lượt xáo trộn cho câu ${questionNumber}, giữ nguyên dạng bài trong đề.`} testName={testName} listHref={listHref}>
    {questions.map(question => <QuestionSixToThirtyCard key={question.id} question={question} testAnswer={testAnswers[question.id]} showDebug />)}
  </TestQuestionShell>
}
