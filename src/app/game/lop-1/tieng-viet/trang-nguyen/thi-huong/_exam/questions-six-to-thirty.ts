import { createSeededRandom, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'
import { getClassificationSprite } from '../../thi-thu/_exam/classification-assets'
import { getQuestion25Visual, QUESTION_25_WORDS } from '../../thi-thu/_exam/question25-knowledge'
import type { ClassificationManifestId, ExamVisual } from '../../thi-thu/_exam/types'

export type QuestionMode = 'choice' | 'multiple' | 'matching' | 'sequence' | 'classify' | 'text'

export type QuestionPart = { id: string; text: string; visual?: ExamVisual }
export type QuestionField = { id: string; label: string; before?: string; after?: string; placeholder?: string; ariaLabel?: string }

export type ExpectedAnswer =
  | { choiceId: string }
  | { values: Record<string, string> }
  | { text: Record<string, string[]> }

export type GeneratedQuestionSixToThirty = {
  id: string
  number: number
  seed: string
  mode: QuestionMode
  prompt: string
  note?: string
  image?: string
  options?: Array<QuestionPart & { label?: string }>
  rows?: QuestionPart[]
  items?: QuestionPart[]
  categories?: QuestionPart[]
  fields?: QuestionField[]
  supportingText?: string
  fieldsLayout?: 'inline'
  expected: ExpectedAnswer
}

const QUESTION_IMAGES = '/games/lessons/lop-1/tieng-viet/trang-nguyen/images'
const choice = (id: string, text: string): QuestionPart => ({ id, text })

function classificationImage(id: string, groupId: ClassificationManifestId, text: string): QuestionPart {
  const sprite = getClassificationSprite(groupId, id)
  if (!sprite) throw new Error(`Missing classification image: ${groupId}/${id}`)
  return {
    id: `${groupId}-${id}`,
    text,
    visual: { type: 'image', value: sprite.spriteSheet, label: text, sprite },
  }
}

function withLabels(options: QuestionPart[]) {
  return options.map((option, index) => ({ ...option, label: String.fromCharCode(65 + index) }))
}

function build(seed: string, number: number, definition: Omit<GeneratedQuestionSixToThirty, 'id' | 'number' | 'seed'>) {
  return { ...definition, id: `q${number}-${stableHash(seed)}`, number, seed }
}

function makeChoice(seed: string, number: number, prompt: string, options: QuestionPart[], answerId: string, image?: string) {
  const random = createSeededRandom(seed)
  return build(seed, number, {
    mode: 'choice', prompt, image,
    options: number === 18 ? shuffle(options, random) : withLabels(shuffle(options, random)),
    expected: { choiceId: answerId },
  })
}

const QUESTION_SIX_DISTRACTORS = [
  choice('stomp', 'Giẫm chân mạnh.'),
  choice('drag', 'Kéo lê chân.'),
  choice('run', 'Chạy thật nhanh.'),
  choice('stamp', 'Dậm mạnh xuống sàn.'),
  choice('shuffle', 'Đi kéo dép loẹt quẹt.'),
]

function sample<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]
}

const MATCH_7_ROWS = [choice('cut-paper', 'cắt giấy'), choice('sweep-yard', 'quét sân')]
const MATCH_7_OPTIONS = [choice('broom', 'chổi'), choice('bowl', 'bát'), choice('scissors', 'kéo')]
const MATCH_21_ROWS = [choice('pot', 'Nồi nước'), choice('stove', 'Bếp than')]
const MATCH_21_OPTIONS = [choice('sing', 'hót líu lo.'), choice('boil', 'sôi ùng ục.'), choice('glow', 'đỏ rực.')]

function shuffledQuestion(seed: string, number: number): GeneratedQuestionSixToThirty {
  const random = createSeededRandom(seed)
  switch (number) {
    case 6: {
      const distractors = shuffle(QUESTION_SIX_DISTRACTORS, random).slice(0, 2)
      return makeChoice(seed, number, 'Bé rón rén bước vào phòng. Bé đi thế nào? Khoanh một ý.',
        [choice('light-step', 'Đặt chân nhẹ.'), ...distractors], 'light-step')
    }
    case 7: {
      const rows = shuffle(MATCH_7_ROWS, random)
      return build(seed, number, {
        mode: 'matching', prompt: 'Nối mỗi việc với một đồ dùng phù hợp.', rows,
        options: shuffle(MATCH_7_OPTIONS, random), expected: { values: { 'cut-paper': 'scissors', 'sweep-yard': 'broom' } },
      })
    }
    case 8:
      return makeChoice(seed, number, 'Nhìn đôi tay trong tranh. Đôi tay đang làm gì với chiếc khăn?',
        [choice('hold', 'Giũ'), choice('fold', 'Gấp'), choice('wring', 'Vắt')], 'wring', `${QUESTION_IMAGES}/thi-huong/test1-cau8.png`)
    case 9:
      {
        const variant = sample([
          { before: 'Em treo áo lên m', after: '.', answer: 'óc' },
          { before: 'Bé lắng ng', after: ' bà kể.', answer: 'he' },
          { before: 'Bé ng', after: ' thật ngoan.', answer: 'ủ' },
          { before: 'Nam ng', after: ' bên bà.', answer: 'ồi' },
          { before: 'Bé ch', after: ' với bạn.', answer: 'ơi' },
          { before: 'Bé ng', after: ' hoa.', answer: 'ắm' },
        ] as const, random)
        const distractors = shuffle(
          ['óc', 'he', 'ủ', 'ồi', 'ơi', 'ắm'].filter(value => value !== variant.answer),
          random,
        ).slice(0, 3)
        return makeChoice(seed, number, `Điền phần còn thiếu vào câu: “${variant.before} …${variant.after}” Chọn đáp án.`, [
          choice(variant.answer, variant.answer),
          ...distractors.map(value => choice(value, value)),
        ], variant.answer)
      }
    case 10:
      return makeChoice(seed, number, 'Câu nào cho biết cả tiếng động và chỗ phát ra tiếng ấy?', [
        choice('cat', 'Ngoài hiên, mèo con nằm cuộn tròn.'),
        choice('water', 'Có tiếng nước chảy róc rách.'),
        choice('dog', 'Dưới gầm giường, chú chó sủa vang.'),
      ], 'dog')
    case 11:
      return build(seed, number, {
        mode: 'sequence', prompt: 'Nhìn ba tranh. Ghi 1, 2, 3 dưới tranh để xếp từ lúc giặt khăn đến khi khăn khô.',
        image: `${QUESTION_IMAGES}/thi-huong/test1-cau11.png`,
        items: shuffle([choice('left', 'Tranh bên trái'), choice('middle', 'Tranh ở giữa'), choice('right', 'Tranh bên phải')], random),
        expected: { values: { middle: '1', right: '2', left: '3' } },
      })
    case 12:
      {
        const promptVariant = sample([
          'Miếng bằng vải, có hai ống, bé mặc vào chân. Mình là gì? Viết một tiếng:',
          'Đồ bằng vải, thường có một đôi để xỏ vào chân. Đó là gì? Viết một tiếng:',
          'Trước khi mang giày, bé thường xỏ vật gì vào chân? Viết một tiếng:',
          'Mẹ giặt một đôi đồ vải bé mang ở chân. Đó là gì? Viết một tiếng:',
        ], random)
      return build(seed, number, {
        mode: 'text', prompt: promptVariant,
        fields: [{ id: 'word', label: 'Viết một tiếng', placeholder: 'Nhập tiếng' }],
        expected: { text: { word: ['tất', 'vớ'] } },
      })
      }
    case 13:
      return build(seed, number, {
        mode: 'classify', prompt: 'Kéo từng tiếng vào nhóm có vần tương ứng.',
        note: '(Lưu ý: Các tiếng có vần an xếp vào ô số 1. Các tiếng có vần ang xếp vào ô số 2.)',
        items: shuffle([choice('ban', 'bàn'), choice('thang', 'thang'), choice('man', 'màn'), choice('lang', 'làng')], random),
        categories: [choice('an', '1. Vần an'), choice('ang', '2. Vần ang')],
        expected: { values: { ban: 'an', man: 'an', thang: 'ang', lang: 'ang' } },
      })
    case 14:
      return makeChoice(seed, number, 'Điền ng hoặc ngh vào chỗ trống: Bé lắng … e bà kể.', [choice('ng', 'ng'), choice('ngh', 'ngh')], 'ngh')
    case 15:
      return makeChoice(seed, number, 'Quan sát chiếc ghế trong tranh. Thứ gì ở dưới ghế?', [
        choice('ball', 'Quả bóng'), choice('slippers', 'Đôi dép'), choice('cat', 'Con mèo'),
      ], 'cat', `${QUESTION_IMAGES}/thi-huong/test1-cau15.png`)
    case 16:
      {
        const questionEnding = sample([
          'Bé cần lấy thứ gì ra cho đúng lời mẹ? Viết một tiếng:',
          'Vậy bé cần lấy thứ gì ra khỏi ngăn kéo? Viết một tiếng:',
          'Bé nên lấy thứ nào ra để làm theo lời mẹ? Viết một tiếng:',
          'Bé phải lấy món nào ra khỏi ngăn kéo? Viết một tiếng:',
        ], random)
      return build(seed, number, {
        mode: 'text', prompt: `Bé bỏ thìa và đũa vào ngăn kéo. Mẹ nhắc: “Đũa để trên bàn, thìa để trong ngăn kéo.” ${questionEnding}`,
        fields: [{ id: 'word', label: 'Viết một tiếng', placeholder: 'Nhập tiếng' }], expected: { text: { word: ['đũa'] } },
      })
      }
    case 17:
      return makeChoice(seed, number, 'Nắng đã lên. Mẹ mở rèm rồi thổi tắt nến. Lúc này, thứ gì làm căn phòng sáng?', [
        choice('candle', 'Nến'), choice('sun', 'Nắng'), choice('flashlight', 'Đèn pin'),
      ], 'sun')
    case 18: {
      const objectWords = QUESTION_25_WORDS.filter(item => item.category === 'object'
        && item.word.trim().split(/\s+/).length === 1 && item.tone)
      const target = sample(objectWords.filter(item => item.tone === 'hỏi'), random)
      const distractors = shuffle(objectWords.filter(item => item.id !== target.id && item.tone !== 'hỏi'), random).slice(0, 3)
      const options = withLabels(shuffle([target, ...distractors], random).map(item => ({
        id: item.id,
        text: item.word,
        visual: getQuestion25Visual(item),
      })))
      return build(seed, number, {
        mode: 'choice',
        prompt: 'Quan sát bốn hình dưới đây. Tên vật nào có thanh hỏi? Khoanh chữ cái dưới hình đó.',
        options,
        expected: { choiceId: target.id },
      })
    }
    case 19:
      {
        const wordVariant = sample([
          { word: 'khung ảnh', onset: 'kh', rime: 'ung' },
          { word: 'khăn len', onset: 'kh', rime: 'ăn' },
          { word: 'khế chua', onset: 'kh', rime: 'ế' },
          { word: 'khỉ con', onset: 'kh', rime: 'ỉ' },
        ], random)
      return build(seed, number, {
        mode: 'text', prompt: `Tách tiếng ${wordVariant.word.split(' ')[0]} trong từ “${wordVariant.word}”.`,
        fields: [{ id: 'onset', label: 'Âm đầu', placeholder: 'Âm đầu' }, { id: 'rime', label: 'Vần', placeholder: 'Vần' }],
        expected: { text: { onset: [wordVariant.onset], rime: [wordVariant.rime] } },
      })
      }
    case 20:
      return makeChoice(seed, number, 'Chọn lau, gỗ hoặc úp để điền vào chỗ trống: Bát vừa rửa còn ướt. Bé lấy khăn … bát.', [
        choice('lau', 'lau'), choice('go', 'gỗ'), choice('up', 'úp'),
      ], 'lau')
    case 21:
      return build(seed, number, {
        mode: 'matching', prompt: 'Nối hai phần để được câu đúng.', rows: shuffle(MATCH_21_ROWS, random),
        options: shuffle(MATCH_21_OPTIONS, random), expected: { values: { pot: 'boil', stove: 'glow' } },
      })
    case 22:
      return makeChoice(seed, number, 'Quan sát bốn cánh cửa. Cửa nào hé mở? Khoanh hình nhỏ gắn trên cánh cửa đó.', [
        choice('star', 'Ngôi sao'), choice('heart', 'Trái tim'), choice('leaf', 'Chiếc lá'), choice('flower', 'Bông hoa'),
      ], 'leaf', `${QUESTION_IMAGES}/question-22-doors.svg`)
    case 23:
      {
        const side = random() < 0.5 ? 'nội' : 'ngoại'
        const relative = side === 'nội' ? 'Mẹ của bố bé Nam' : 'Mẹ của mẹ bé Nam'
      return build(seed, number, {
        mode: 'text', prompt: `${relative} đến chơi. Nam gọi bà là bà gì? Viết một tiếng:`,
        fields: [{ id: 'word', label: 'Bà …', placeholder: 'nội hoặc ngoại' }],
        expected: { text: { word: [side, `bà ${side}`] } },
      })
      }
    case 24:
      {
        const wordSet = sample([
          { options: [choice('can', 'can'), choice('can-dot', 'cạn'), choice('cat', 'cát'), choice('ban', 'bàn')], answer: 'cat' },
          { options: [choice('lan', 'lan'), choice('ban-dot', 'bạn'), choice('lat', 'lát'), choice('lan-grave', 'làn')], answer: 'lat' },
          { options: [choice('tan', 'tan'), choice('tan-grave', 'tàn'), choice('tat', 'tát'), choice('dan', 'đàn')], answer: 'tat' },
        ], random)
        return makeChoice(seed, number, 'Khoanh tiếng có vần khác với ba tiếng còn lại.', wordSet.options, wordSet.answer)
      }
    case 25:
      return build(seed, number, {
        mode: 'sequence', prompt: 'Xếp ba thẻ để kể việc bà làm. Ghi 1, 2, 3 trên các dòng trước thẻ:',
        items: shuffle([choice('cover', 'đậy'), choice('grandma', 'bà'), choice('pot-lid', 'nắp nồi')], random),
        expected: { values: { grandma: '1', cover: '2', 'pot-lid': '3' } },
      })
    case 26:
      {
        const sock = sample([
          { description: 'có các vạch ngang', choicePrompt: 'Bé chọn tất sọc hay tất trơn?', answer: 'sọc' },
          { description: 'có các vạch dọc', choicePrompt: 'Bé chọn tất sọc hay tất trơn?', answer: 'sọc' },
          { description: 'trơn, không có họa tiết', choicePrompt: 'Bé chọn tất trơn hay tất sọc?', answer: 'trơn' },
          { description: 'có các vạch ngang', choicePrompt: 'Bé chọn tất trơn hay tất sọc?', answer: 'sọc' },
        ], random)
      return build(seed, number, {
        mode: 'text', prompt: `Một chiếc tất của bé ${sock.description}. Bé muốn tìm chiếc cùng kiểu cho đủ đôi. ${sock.choicePrompt} Viết một tiếng:`,
        fields: [{ id: 'word', label: 'Viết một tiếng', placeholder: 'Nhập tiếng' }], expected: { text: { word: [sock.answer] } },
      })
      }
    case 27:
      return makeChoice(seed, number, 'Quan sát ba tranh dưới đây. Trong tranh có dấu sao, bạn nhỏ đang làm gì?', [
        choice('knock', 'Gõ cửa'), choice('open', 'Mở cửa'), choice('close', 'Khép cửa'),
      ], 'knock', `${QUESTION_IMAGES}/thi-huong/test1-cau27.png`)
    case 28:
      return makeChoice(seed, number, 'Chọn xới hoặc rót để điền vào chỗ trống: Bà … cơm vào bát.', [
        choice('xoi', 'xới'), choice('rot', 'rót'),
      ], 'xoi')
    case 29:
      return build(seed, number, {
        mode: 'classify', prompt: 'Kéo các hình vào nhóm thích hợp.',
        note: '(Lưu ý: Các loại rau xếp vào ô số 1. Các loại hoa xếp vào ô số 2.)',
        items: shuffle([
          classificationImage('bap-cai', 'vegetable', 'bắp cải'),
          classificationImage('can-tay', 'vegetable', 'cần tây'),
          classificationImage('rau-bina', 'vegetable', 'rau bina'),
          classificationImage('hoa-ly', 'flower', 'hoa ly'),
          classificationImage('hoa-huong-duong', 'flower', 'hoa hướng dương'),
          classificationImage('hoa-dam-but', 'flower', 'hoa dâm bụt'),
        ], random),
        categories: [choice('vegetable', '1. rau'), choice('flower', '2. hoa')],
        expected: { values: {
          'vegetable-bap-cai': 'vegetable', 'vegetable-can-tay': 'vegetable', 'vegetable-rau-bina': 'vegetable',
          'flower-hoa-ly': 'flower', 'flower-hoa-huong-duong': 'flower', 'flower-hoa-dam-but': 'flower',
        } },
      })
    case 30:
      return makeChoice(seed, number, 'Bố dặn: “Chỉ bật quạt khi có người trong nhà.” Cả nhà sắp ra sân. Bé nên làm gì với chiếc quạt đang chạy?', [
        choice('faster', 'Cho quay nhanh hơn.'), choice('stop', 'Cho ngừng quay.'), choice('slower', 'Cho quay chậm hơn.'),
      ], 'stop')
    default:
      throw new Error(`Unsupported question number: ${number}`)
  }
}

export function generateQuestionSixToThirty(questionNumber: number, seed: string): GeneratedQuestionSixToThirty {
  return shuffledQuestion(seed, questionNumber)
}

export function generateQuestionSixToThirtyTestSet(questionNumber: number, seed: string, count = 10) {
  return Array.from({ length: count }, (_, index) => generateQuestionSixToThirty(questionNumber, `${seed}:${index}`))
}

export function isExpectedAnswer(question: GeneratedQuestionSixToThirty, submitted: { choiceId?: string; values?: Record<string, string>; text?: Record<string, string> }) {
  const expected = question.expected
  if ('choiceId' in expected) return submitted.choiceId === expected.choiceId
  if ('values' in expected) {
    return Object.entries(expected.values).every(([key, value]) => submitted.values?.[key] === value)
  }
  return Object.entries(expected.text).every(([key, accepted]) => {
    const normalized = (submitted.text?.[key] ?? '').normalize('NFC').trim().toLocaleLowerCase('vi')
    return accepted.some(answer => answer.normalize('NFC').trim().toLocaleLowerCase('vi') === normalized)
  })
}

export function expectedAnswerText(question: GeneratedQuestionSixToThirty) {
  const expected = question.expected
  if ('choiceId' in expected) return question.options?.find(option => option.id === expected.choiceId)?.text ?? ''
  if ('values' in expected) {
    if (question.mode === 'multiple') {
      return Object.entries(expected.values)
        .filter(([, value]) => value === 'selected')
        .map(([id]) => question.options?.find(option => option.id === id)?.text ?? id)
        .join(', ')
    }
    return Object.entries(expected.values).map(([id, value]) => {
      const label = question.items?.find(item => item.id === id)?.text ?? question.rows?.find(item => item.id === id)?.text ?? id
      const answer = question.options?.find(item => item.id === value)?.text ?? question.categories?.find(item => item.id === value)?.text ?? value
      return `${label}: ${answer}`
    }).join(' · ')
  }
  return Object.entries(expected.text).map(([id, accepted]) => {
    const field = question.fields?.find(candidate => candidate.id === id)
    return `${field?.label || field?.ariaLabel || id}: ${accepted[0]}`
  }).join(' · ')
}
