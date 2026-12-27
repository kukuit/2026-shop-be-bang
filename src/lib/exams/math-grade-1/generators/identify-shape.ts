import { SHAPES, SHAPE_NAMES } from '../config'
import { base, type Generator } from './shared'
export const identifyShape: Generator = random => {
  const target = random.pick(SHAPES)
  return { ...base('IDENTIFY_SHAPE', `Bé hãy chọn hình ${SHAPE_NAMES[target]}.`, target, `Đáp án là hình ${SHAPE_NAMES[target]}.`),
    type: 'IDENTIFY_SHAPE', answerType: 'shape', payload: { target, colors: random.shuffle(['#3b82f6', '#e87924', '#8b5cf6', '#0d9488']) },
    options: random.shuffle(SHAPES), correctAnswer: target }
}
