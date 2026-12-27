import { SHAPE_TEMPLATES } from '../assets'
import { SHAPES, SHAPE_NAMES } from '../config'
import { base, type Generator } from './shared'
export const countShapes: Generator = (random, index) => {
  if (index % 2 === 1) {
    const template = random.pick(SHAPE_TEMPLATES)
    return { ...base('COUNT_SHAPES', `Có tất cả bao nhiêu hình ${SHAPE_NAMES[template.target]}? Đếm cả hình nhỏ và hình lớn.`,
      template.id, template.explanation, 2), type: 'COUNT_SHAPES', answerType: 'count',
      payload: { target: template.target, shapes: [], templateId: template.id }, correctAnswer: template.count }
  }
  const target = random.pick(SHAPES)
  const shapes = random.shuffle([target, ...Array.from({ length: random.int(3, 8) }, () => random.pick(SHAPES))])
  const count = shapes.filter(s => s === target).length
  return { ...base('COUNT_SHAPES', `Có bao nhiêu hình ${SHAPE_NAMES[target]} trong nhóm hình dưới đây?`,
    `${target}:${[...shapes].sort().join(',')}`, `Đếm riêng các hình ${SHAPE_NAMES[target]}: có ${count} hình.`),
    type: 'COUNT_SHAPES', answerType: 'count', payload: { target, shapes }, correctAnswer: count }
}
