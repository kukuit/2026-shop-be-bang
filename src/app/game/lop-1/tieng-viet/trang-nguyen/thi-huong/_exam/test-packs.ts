import { createSeededRandom, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'
import { getQuestion25Visual, QUESTION_25_WORDS } from '../../thi-thu/_exam/question25-knowledge'
import type { ExamVisual } from '../../thi-thu/_exam/types'
import type { ExpectedAnswer, GeneratedQuestionSixToThirty, QuestionField, QuestionPart } from './questions-six-to-thirty'

export type ThiHuongTestPack = 'test2' | 'test3' | 'test4' | 'test5'
type Definition = Omit<GeneratedQuestionSixToThirty, 'id' | 'number' | 'seed'>

const imageRoot = '/games/lessons/lop-1/tieng-viet/trang-nguyen/images/thi-huong'
const c = (id: string, text: string, visual?: ExamVisual): QuestionPart => ({ id, text, visual })
const field = (id: string, label = '', before?: string, after?: string, placeholder = 'Nhập câu trả lời', ariaLabel?: string): QuestionField => ({ id, label, before, after, placeholder, ariaLabel })

function wordVisual(id: string): ExamVisual {
  const item = QUESTION_25_WORDS.find(candidate => candidate.id === id)
  return item ? getQuestion25Visual(item)! : { type: 'image', value: '', label: id }
}

function option(id: string, text: string, imageId?: string) {
  return c(id, text, imageId ? wordVisual(imageId) : undefined)
}

function choice(prompt: string, options: QuestionPart[], answer: string, image?: string): Definition {
  return { mode: 'choice', prompt, image, options, expected: { choiceId: answer } }
}

function multiple(prompt: string, options: QuestionPart[], answers: string[]): Definition {
  return { mode: 'multiple', prompt, options, expected: { values: Object.fromEntries(options.map(item => [item.id, answers.includes(item.id) ? 'selected' : 'not-selected'])) } }
}

function sequence(prompt: string, items: QuestionPart[], order: Record<string, string>, image?: string): Definition {
  return { mode: 'sequence', prompt, items, image, expected: { values: order } }
}

function classify(prompt: string, note: string, items: QuestionPart[], categories: QuestionPart[], assignments: Record<string, string>): Definition {
  return { mode: 'classify', prompt, note, items, categories, expected: { values: assignments } }
}

function matching(prompt: string, rows: QuestionPart[], options: QuestionPart[], pairs: Record<string, string>, image?: string): Definition {
  return { mode: 'matching', prompt, rows, options, image, expected: { values: pairs } }
}

function text(prompt: string, fields: QuestionField[], answers: Record<string, string[]>, image?: string, fieldsLayout?: 'inline', supportingText?: string): Definition {
  return { mode: 'text', prompt, fields, image, fieldsLayout, supportingText, expected: { text: answers } }
}

function classified(items: Array<[string, string]>) {
  return items.map(([id, label]) => c(id, label))
}

function test2(number: number): Definition {
  switch (number) {
    case 1: return text('Vật gì có thể nói lời này? “Mình có bìa, có nhiều trang. Bạn nhỏ mở mình ra để đọc.” Viết tên vật bằng một tiếng:', [field('word', 'Tên vật')], { word: ['sách'] })
    case 2: return choice('Quan sát hai chiếc kệ. Hộp bút ở đâu?', [c('top', 'Ở kệ phía trên.'), c('between', 'Ở dưới cả hai kệ.'), c('bottom', 'Ở kệ phía dưới.')], 'bottom', `${imageRoot}/test2-cau2.png`)
    case 3: return sequence('Xếp ba thẻ để kể việc Lan làm. Bắt đầu bằng Lan. Ghi 1, 2, 3 trên các dòng trước thẻ.', [c('put-away', 'cất vở'), c('lan', 'Lan'), c('bag', 'vào cặp')], { lan: '1', 'put-away': '2', bag: '3' })
    case 4: return text('Điền e hoặc ê vào chỗ trống.', [field('vowel', '', 'Bé m', ' đọc sách.')], { vowel: ['ê'] })
    case 5: return classify('Kéo số của mỗi thẻ vào đúng nhóm.', '(Lưu ý: Đồ dùng để viết xếp vào ô số 1. Đồ dùng để đựng xếp vào ô số 2.)', classified([['card1', '1. cặp'], ['card2', '2. bút'], ['card3', '3. phấn'], ['card4', '4. hộp']]), [c('write', '1. Dùng để viết'), c('hold', '2. Dùng để đựng')], { card1: 'hold', card2: 'write', card3: 'write', card4: 'hold' })
    case 6: return choice('Khoanh chữ cái dưới hình có tên mang vần ươc.', [option('scissors', 'cái kéo', 'keo'), option('ruler', 'thước kẻ', 'thuoc'), option('book', 'quyển sách', 'sach'), option('notebook', 'quyển vở', 'vo')], 'ruler')
    case 7: return text('Bi và Hà cùng làm bài. Hà vừa xong bài, Bi chưa xong bài. Ai có thể nộp vở ngay? Viết tên bạn:', [field('word', 'Tên bạn')], { word: ['Hà', 'Ha'] })
    case 8: return choice('Thêm một dấu thanh vào tiếng “ve” để điền vào câu: Bé dùng bút màu để … một chú mèo.', [c('ve-ngang', 've'), c('ve-sac', 'vé'), c('ve-huyen', 'vè'), c('ve-hoi', 'vẻ'), c('ve-nga', 'vẽ')], 've-nga')
    case 9: return choice('Nhìn hai bàn tay của bạn nhỏ trong tranh. Bạn nhỏ đang làm gì?', [c('fold', 'Gấp tờ giấy.'), c('rule', 'Kẻ một nét thẳng.'), c('write', 'Viết tên mình.')], 'rule', `${imageRoot}/test2-cau9.png`)
    case 10: return matching('Nối mỗi thứ với đồ dùng phù hợp.', [c('chalk', 'phấn'), c('ink', 'mực')], [c('board', 'bảng'), c('fan', 'quạt'), c('pen', 'bút máy')], { chalk: 'board', ink: 'pen' })
    case 11: return choice('Điền o hoặc ô vào chỗ trống: Bé t… màu bông hoa.', [c('o', 'o'), c('circumflex', 'ô')], 'circumflex')
    case 12: return choice('Nga muốn gắn lại bức tranh bị bong. Nga cần thứ gì?', [c('chalk', 'Viên phấn'), c('paint', 'Hộp màu'), c('eraser', 'Cái tẩy'), c('glue', 'Lọ hồ')], 'glue')
    case 13: return sequence('Từ một tờ giấy phẳng, bé gấp đôi rồi cắt một góc. Ghi 1, 2, 3 dưới tranh theo thứ tự đó.', [c('flat', 'Tờ giấy phẳng'), c('fold', 'Gấp đôi tờ giấy'), c('cut', 'Cắt một góc')], { flat: '1', fold: '2', cut: '3' }, `${imageRoot}/test2-cau13.png`)
    case 14: return text('Đọc: “Kì kê lại bàn. Ba lau bàn.” Chép tiếng bắt đầu bằng k và mang thanh ngang:', [field('word', 'Tiếng cần chép')], { word: ['kê'] })
    case 15: return choice('An mượn bút của Mai. Khoanh câu kể đúng việc ấy.', [c('an-lent', 'An cho Mai mượn bút.'), c('mai-lent', 'Mai cho An mượn bút.')], 'mai-lent')
    case 16: return text('Quan sát ba móc treo và tên dưới mỗi móc. Chiếc khăn ở móc của bạn nào? Viết tên bạn:', [field('word', 'Tên bạn')], { word: ['Ly'] }, `${imageRoot}/test2-cau16.png`)
    case 17: return choice('Hà cầm thẻ cá, Tú cầm thẻ thỏ. Hai bạn đổi thẻ cho nhau. Sau khi đổi, Hà cầm thẻ nào?', [c('rabbit', 'Thẻ thỏ.'), c('fish', 'Thẻ cá.')], 'rabbit')
    case 18: return choice('Bạn hỏi: “Chiều nay mình tập hát ở đâu?” Lời nào cho biết địa điểm buổi tập?', [c('snack', 'Sau giờ ăn nhẹ.'), c('ha', 'Cùng với bạn Hà.'), c('music-room', 'Trong phòng nhạc.')], 'music-room')
    case 19: return choice('Quan sát tờ giấy có dấu sao. Tờ giấy đó thế nào?', [c('rolled', 'Cuộn tròn.'), c('torn', 'Rách góc.'), c('flat', 'Phẳng.'), c('crumpled', 'Nhàu.')], 'crumpled', `${imageRoot}/test2-cau19.png`)
    case 20: return choice('Hà và Tú đang bàn với nhau bên sân bóng. Hai bạn đang làm gì?', [c('kick', 'Đá bóng qua lại.'), c('talk', 'Nói cho nhau nghe ý của mình.')], 'talk')
    case 21: return choice('Khoanh tiếng có cùng vần với “Tết”.', [c('net', 'nét'), c('nen', 'nến'), c('net-dot', 'nết'), c('nen-grave', 'nền')], 'net-dot')
    case 22: return choice('Chọn “trong” hoặc “qua” để điền câu: Hộp màu nằm … ngăn bàn.', [c('inside', 'trong'), c('through', 'qua')], 'inside')
    case 23: return choice('Nhìn tranh. Bàn nào ở ngay dưới tranh cá?', [c('left', 'Bàn bên trái.'), c('middle', 'Bàn ở giữa.'), c('right', 'Bàn bên phải.')], 'middle', `${imageRoot}/test2-cau23.png`)
    case 24: return text('Đọc hai câu dưới đây. Câu nào là lời rủ bạn?', [field('number', 'Số câu', 'Viết số câu em chọn:')], { number: ['1'] }, undefined, undefined, '1. Lan hát cùng mình nhé.     2. Lan hát cùng cả lớp.')
    case 25: return sequence('Viết 1, 2, 3 trên các dòng trước thẻ để kể thứ tự làm bài vào một quyển vở.', [c('put-away', 'cất vở'), c('write', 'viết bài'), c('open', 'mở vở')], { open: '1', write: '2', 'put-away': '3' })
    case 26: return matching('Nối mỗi đồ dùng với việc phù hợp.', [c('eraser', 'tẩy'), c('scissors', 'kéo')], [c('color', 'tô màu'), c('cut', 'cắt tờ bìa'), c('erase', 'xóa nét chì')], { eraser: 'erase', scissors: 'cut' })
    case 27: return choice('Tìm chiếc nhãn nằm ở chính giữa bìa. Trên nhãn đó có hình gì?', [c('flower', 'Bông hoa.'), c('moon', 'Mặt trăng.'), c('star', 'Ngôi sao.')], 'flower', `${imageRoot}/test2-cau27.png`)
    case 28: return multiple('Khoanh tất cả các tiếng có vần iên.', [c('lien', 'liền'), c('bien', 'biển'), c('tien', 'tiên'), c('biec', 'biếc')], ['lien', 'bien', 'tien'])
    case 29: return text('Điền g hoặc gh vào chỗ trống.', [field('initial', '', 'Cô ', 'é thăm lớp em.')], { initial: ['gh'] })
    case 30: return text('Điền một tiếng cùng vần với “linh” để hoàn thành hai dòng thơ: “Sân trường nắng sớm lung linh / Chúng em chụp một tấm …”', [field('word', 'Tiếng cần điền')], { word: ['hình'] })
    default: throw new Error(`Question ${number} is outside test2`)
  }
}

function test3(number: number): Definition {
  switch (number) {
    case 1: return choice('Gà đang làm gì?', [c('crow', 'gáy'), c('peck', 'mổ'), c('run', 'chạy'), c('scratch', 'bới')], 'peck', `${imageRoot}/test3-cau1.png`)
    case 2: return classify('Viết số của từng thẻ vào đúng nhóm.', '(Lưu ý: Các loại cây xếp vào ô số 1. Các con vật xếp vào ô số 2.)', classified([['card1', '1. bí'], ['card2', '2. bò'], ['card3', '3. cà'], ['card4', '4. cá']]), [c('plant', '1. Cây'), c('animal', '2. Con vật')], { card1: 'plant', card2: 'animal', card3: 'plant', card4: 'animal' })
    case 3: return choice('Khoanh tiếng cùng vần với “cam”.', [c('tam', 'tằm'), c('lam', 'lam'), c('cam-grave', 'cầm'), c('com', 'cơm')], 'lam')
    case 4: return text('Mẹ hái hai quả. Bé hái một quả. Ai hái ít hơn? Viết một tiếng:', [field('word', 'Ai hái ít hơn?')], { word: ['bé', 'Bé'] })
    case 5: return text('Chọn ng hoặc ngh để điền vào câu.', [field('prefix', '', 'Làm cỏ xong, bà ', 'ỉ tay.')], { prefix: ['ngh'] })
    case 6: return choice('Khoanh lời nói đúng của giọt nước.', [c('under', 'Ở dưới lá.'), c('beside', 'Ở cạnh lá.'), c('on', 'Ở trên lá.')], 'on', `${imageRoot}/test3-cau6.png`)
    case 7: return matching('Nối mỗi con vật với tiếng kêu của nó.', [c('cow', 'bò'), c('duck', 'vịt')], [c('quack', 'cạp cạp'), c('meow', 'meo meo'), c('moo', 'ò ò')], { cow: 'moo', duck: 'quack' })
    case 8: return text('Chọn “đàn” hoặc “chùm”. Điền tiếng hợp với mỗi chỗ trống.', [field('bees', 'Một … ong'), field('grapes', 'Một … nho')], { bees: ['đàn'], grapes: ['chùm'] })
    case 9: return choice('Trong bốn tên quả, tìm tên mang thanh huyền. Khoanh chữ cái dưới hình đó.', [option('mango', 'xoài', 'xoai'), option('apple', 'táo', 'tao'), option('grapes', 'nho', 'nho'), option('pineapple', 'dứa', 'dua')], 'mango')
    case 10: return text('Chọn hai tiếng ghép sau tiếng cây để gọi tên hai loại cây.', [field('tree1', 'Tên cây thứ nhất', 'Tên hai loại cây:', ' và ', 'Nhập tên cây thứ nhất', 'Tên cây thứ nhất'), field('tree2', '', undefined, undefined, 'Nhập tên cây thứ hai', 'Tên cây thứ hai')], { tree1: ['ngô'], tree2: ['ổi'] }, undefined, 'inline', 'ngô   non   cao   ổi')
    case 11: return choice('Sau mưa, dấu hiệu nào cho thấy đường đất còn lầy?', [c('dry', 'Đất ẩm, chân bước vẫn chắc.'), c('muddy', 'Đất mềm, chân bước bị lún.'), c('hard', 'Đất cứng, nước đọng trên mặt.')], 'muddy')
    case 12: return sequence('Ghi 1, 2, 3 vào các ô theo thứ tự cây lớn lên.', [c('flowering', 'Cây lớn, ra hoa'), c('seed', 'Hạt nảy mầm'), c('sprout', 'Cây non mọc lên')], { seed: '1', sprout: '2', flowering: '3' }, `${imageRoot}/test3-cau12.png`)
    case 13: return choice('Chọn giàn, chuồng hoặc ốc để điền vào câu: Bí leo lên …', [c('trellis', 'giàn'), c('stable', 'chuồng'), c('snail', 'ốc')], 'trellis')
    case 14: return text('Con gì bò chậm, mang vỏ xoắn trên lưng? Viết tên con vật:', [field('animal', 'Tên con vật')], { animal: ['ốc sên'] })
    case 15: return choice('Khoanh lá có sao.', [c('one-hole', 'Một lỗ, mép nhẵn.'), c('two-smooth', 'Hai lỗ, mép nhẵn.'), c('toothed', 'Hai lỗ, mép răng cưa.')], 'two-smooth', `${imageRoot}/test3-cau15.png`)
    case 16: return text('Điền phần còn thiếu để được “chồi non”.', [field('ending', '', 'Bên gốc chuối mọc một ch', ' non.')], { ending: ['ồi'] })
    case 17: return choice('Khoanh cặp có cả hai tiếng bắt đầu bằng kh.', [c('ke-khe', 'kẻ – khẽ'), c('khe-ca', 'khe – cá'), c('khe-khi', 'khế – khỉ')], 'khe-khi')
    case 18: return text('Đọc: “cảnh, cúc, trúc, búp”. Trong các tiếng bắt đầu bằng c, chép tiếng kết thúc bằng c:', [field('word', 'Tiếng cần chép')], { word: ['cúc'] })
    case 19: return choice('Bé đang làm gì?', [c('pull', 'Nhổ cây.'), c('pick', 'Hái lá.'), c('tie', 'Buộc cây.')], 'tie', `${imageRoot}/test3-cau19.png`)
    case 20: return choice('Nước mưa cuốn đất quanh gốc cây. Rễ cây lộ ra ngoài. Để che kín rễ, bé nên làm gì?', [c('cover', 'Vun đất vào gốc cây.'), c('dig', 'Bới đất quanh gốc cây.')], 'cover')
    case 21: return text('Thêm một dấu thanh vào tiếng “la” để được câu đúng: Mẹ dùng liềm cắt … ngoài đồng.', [field('word', 'Tiếng cần viết')], { word: ['lúa'] })
    case 22: return choice('Khoanh sọt có quả dài nằm giữa hai quả tròn.', [c('first', 'Sọt bên trái'), c('second', 'Sọt ở giữa'), c('third', 'Sọt bên phải')], 'first', `${imageRoot}/test3-cau22.png`)
    case 23: return choice('Sẻ đậu trên cành cây. Nó bay sang bờ rào rồi quay lại chỗ cũ. Bây giờ sẻ ở đâu?', [c('fence', 'Ở bờ rào.'), c('branch', 'Trên cành cây.')], 'branch')
    case 24: return choice('Khoanh tiếng có dấu nặng.', [c('cho', 'chợ'), c('cho-grave', 'chờ'), c('cho-acute', 'chó'), c('cho-level', 'cho')], 'cho')
    case 25: return text('Chọn “hát” hoặc “hạt” để điền vào câu.', [field('sing', 'Lan … một bài về vườn cây.'), field('seed', 'Ông gieo … cải xuống đất.')], { sing: ['hát'], seed: ['hạt'] })
    case 26: return matching('Nối hai phần để được ý đúng.', [c('lotus', 'lá sen'), c('bamboo', 'thân tre')], [c('segments', 'có nhiều đốt'), c('umbrella', 'xòe như chiếc ô'), c('wings', 'có hai cánh')], { lotus: 'umbrella', bamboo: 'segments' })
    case 27: return text('Đọc: “rễ, lá, rẻ, lợn”. Chép tiếng vừa chỉ bộ phận của cây vừa mang thanh sắc:', [field('word', 'Tiếng cần chép')], { word: ['lá'] })
    case 28: return choice('Khoanh hình đúng với lời: “Chim nằm gọn trong tổ.”', [c('bird-branch', 'Chim đậu trên cành.'), c('bird-ground', 'Chim đứng dưới đất.'), c('bird-nest', 'Chim nằm trong tổ.')], 'bird-nest', `${imageRoot}/test3-cau28.png`)
    case 29: return classify('Viết số của từng thẻ vào đúng nhóm dấu thanh.', '(Lưu ý: Tiếng có dấu hỏi xếp vào ô số 1. Tiếng có dấu ngã xếp vào ô số 2.)', classified([['word1', '1. rễ'], ['word2', '2. cỏ'], ['word3', '3. củ'], ['word4', '4. đỗ']]), [c('hoi', '1. Dấu hỏi'), c('nga', '2. Dấu ngã')], { word1: 'nga', word2: 'hoi', word3: 'hoi', word4: 'nga' })
    case 30: return text('Chọn ch hoặc tr rồi viết phần còn thiếu.', [field('initial', '', 'Bé ', 'ăm luống rau.')], { initial: ['ch'] })
    default: throw new Error(`Question ${number} is outside test3`)
  }
}

function test4(number: number): Definition {
  switch (number) {
    case 1: return choice('Hôm qua, giọt nước gõ trên ô cửa của bà. Hôm nay, bóng ô của mẹ in trên sân khô. Ai dùng ô để che nắng?', [c('grandma', 'Bà.'), c('mother', 'Mẹ.')], 'mother')
    case 2: return text('Điền từ còn thiếu vào hai câu.', [field('thunder', 'Mây đen kéo tới, trời tối … lại.'), field('shadow', 'Mây tan, trời … sáng.')], { thunder: ['sầm'], shadow: ['hửng'] })
    case 3: return choice('Khoanh lời nói đúng của chiếc khăn.', [c('fence', 'Khăn mắc ở hàng rào.'), c('branch', 'Khăn mắc trên cành.'), c('ground', 'Khăn nằm dưới đất.')], 'fence', `${imageRoot}/test4-cau3.png`)
    case 4: return text('Đọc hai tiếng rét và rết. Viết vần của mỗi tiếng.', [field('ret', 'rét:'), field('ret2', 'rết:')], { ret: ['et'], ret2: ['êt'] })
    case 5: return text('Chọn gi hoặc d. Viết phần còn thiếu.', [field('initial', '', 'Bé xỏ chân vào đôi ', 'ày.')], { initial: ['gi'] })
    case 6: return choice('Bạn nhỏ đang làm gì?', [c('shake', 'Giương ô.'), c('hold', 'Phơi áo.'), c('fold', 'Gấp ô.')], 'fold', `${imageRoot}/test4-cau6.png`)
    case 7: return text('Chọn “rát” hoặc “rách” để điền cho đúng.', [field('wind', 'Gió tạt cát vào má làm bé thấy …'), field('branch', 'Cành nhọn móc vào áo làm áo …')], { wind: ['rát'], branch: ['rách'] })
    case 8: return matching('Nối mỗi việc với đồ dùng phù hợp.', [c('rain', 'đi dưới trời mưa'), c('dark', 'soi đường lúc tối'), c('hot', 'làm mát khi trời nóng')], [c('flashlight', 'đèn pin'), c('raincoat', 'áo mưa có mũ'), c('fan', 'quạt')], { rain: 'raincoat', dark: 'flashlight', hot: 'fan' })
    case 9: return choice('Sương đọng trên mặt lá. Bé vuốt nhẹ mặt lá ấy. Đầu ngón tay bé sẽ thế nào?', [c('dry', 'Dính đất.'), c('wet', 'Ướt nước.'), c('green', 'Dính màu xanh.')], 'wet')
    case 10: return choice('Khoanh con diều nối với cuộn dây có sọc.', [c('kite-left', 'Con diều bên trái.'), c('kite-right', 'Con diều bên phải.')], 'kite-right', `${imageRoot}/test4-cau10.png`)
    case 11: return classify('Viết số của từng tiếng vào đúng nhóm.', '(Lưu ý: Các tiếng có vần ai xếp vào ô số 1. Các tiếng có vần ay xếp vào ô số 2.)', classified([['word1', '1. mai'], ['word2', '2. tay'], ['word3', '3. tai'], ['word4', '4. bay']]), [c('ai', '1. Vần ai'), c('ay', '2. Vần ay')], { word1: 'ai', word2: 'ay', word3: 'ai', word4: 'ay' })
    case 12: return choice('Chọn “bay”, “phành phạch” hoặc “rũ xuống” để hoàn thành câu: Gió đã lặng. Lá cờ trên cột …', [c('fly', 'bay'), c('flap', 'phành phạch'), c('shake', 'rũ xuống')], 'shake')
    case 13: return choice('Vật nào lúc đầu ở ngoài chậu, lúc sau ở trong chậu? Khoanh hình vật đó ở tranh bên phải.', [c('towel', 'Khăn mặt'), c('slippers', 'Đôi dép'), c('mug', 'Cái cốc')], 'slippers', `${imageRoot}/test4-cau13.png`)
    case 14: return choice('Ngoài hiên có tiếng mưa tí tách. Mưa đang rơi thế nào?', [c('drizzle', 'Từng giọt nhỏ.'), c('heavy', 'Ào xuống rất mạnh.')], 'drizzle')
    case 15: return text('Vừa mưa vừa nắng, có dải cong nhiều màu trên trời. Viết tên dải ấy:', [field('word', 'Tên dải màu')], { word: ['cầu vồng'] })
    case 16: return sequence('Mưa xuống, vũng nước dâng lên. Ghi 1, 2, 3 vào các ô theo thứ tự đó.', [c('dry', 'Mặt đất khô'), c('small', 'Vũng nước nhỏ'), c('full', 'Vũng nước rộng')], { dry: '1', small: '2', full: '3' }, `${imageRoot}/test4-cau16.png`)
    case 17: return text('Dùng dấu cách (space) để tách các tiếng trong dòng chữ: “Mưa rơi lộp bộp.”', [field('words', 'Tách các tiếng', undefined, undefined, 'mưarơilộpbộp')], { words: ['Mưa rơi lộp bộp', 'mưa rơi lộp bộp', 'Mưa rơi lộp bộp.', 'mưa rơi lộp bộp.'] })
    case 18: return choice('Chòi tre gần ao bị dột. Chòi gỗ gần sân. Lan nên rủ Hà trú ở đâu?', [c('bamboo', 'Mình trú ở chòi tre nhé!'), c('wood', 'Mình trú ở chòi gỗ nhé!')], 'wood')
    case 19: return choice('Gió thổi rơi mũ. Anh nhặt giúp bé. Khi nhận lại mũ, bé nói gì?', [c('borrow', 'Anh cho em mượn mũ nhé.'), c('thanks', 'Em cảm ơn anh nhiều ạ.'), c('request', 'Anh nhặt mũ giúp em nhé.')], 'thanks')
    case 20: return choice('Khoanh hình hợp với lời “Gió mạnh.”', [c('bent', 'Cây nghiêng vì gió mạnh.'), c('still', 'Cây đứng yên trong gió nhẹ.')], 'bent', `${imageRoot}/test4-cau20.png`)
    case 21: return choice('Khoanh lời tả đúng ô cửa sau mưa.', [c('dry', 'Kính đã khô.'), c('streak', 'Kính có một vệt nước dài.'), c('drops', 'Kính có nhiều giọt nước tròn.')], 'drops', `${imageRoot}/test4-cau21.png`)
    case 22: return text('Điền phần còn thiếu.', [field('ending', '', 'Gió rét. Hai tay bé l', ' buốt.')], { ending: ['ạnh'] })
    case 23: return sequence('Xếp thẻ để nói vì sao nắng tắt đi. Ghi 1, 2, 3 trước các thẻ.', [c('sun', 'mặt trời'), c('cloud', 'mây'), c('cover', 'che')], { cloud: '1', cover: '2', sun: '3' })
    case 24: return choice('Khoanh tiếng có dấu nặng.', [c('cho', 'chợ'), c('cho-hoi', 'chở'), c('cho-sac', 'chó'), c('cho-ngang', 'cho')], 'cho')
    case 25: return text('Bé khát, mẹ rót nước mát. Bé uống cạn cốc. Chép tiếng có nghĩa là đã hết nước:', [field('word', 'Tiếng cần chép')], { word: ['cạn'] })
    case 26: return choice('Đôi ủng ở dưới bậc có hoa văn nào?', [c('stripes', 'Có sọc.'), c('dots', 'Có chấm tròn.'), c('plain', 'Không có hoa văn.')], 'dots', `${imageRoot}/test4-cau26.png`)
    case 27: return matching('Nối mỗi tiếng động với nơi phát ra tiếng ấy.', [c('thunder', 'sấm ầm vang'), c('waves', 'sóng vỗ oạp')], [c('beach', 'ở bờ biển'), c('tree', 'trên cành cây'), c('sky', 'trên trời')], { thunder: 'sky', waves: 'beach' })
    case 28: return text('Chọn tr hoặc ch rồi viết phần còn thiếu.', [field('initial', '', 'Trời ', 'ở rét.')], { initial: ['tr'] })
    case 29: return classify('Viết số của từng thẻ vào đúng nhóm.', '(Lưu ý: Các tiếng có vần at xếp vào ô số 1. Các tiếng có vần ăt xếp vào ô số 2.)', classified([['word1', '1. cát'], ['word2', '2. mát'], ['word3', '3. hạt'], ['word4', '4. mắt']]), [c('at', '1. Vần at'), c('at-breve', '2. Vần ăt')], { word1: 'at', word2: 'at', word3: 'at', word4: 'at-breve' })
    case 30: return text('Nam chơi trò nghe mưa. Khi còn mưa, Nam rung chuông. Khi hết mưa, Nam gõ trống. Mưa ngớt, vài hạt vẫn rơi. Nam dùng vật gì? Viết một tiếng:', [field('word', 'Tên vật')], { word: ['chuông'] })
    default: throw new Error(`Question ${number} is outside test4`)
  }
}

function test5(number: number): Definition {
  switch (number) {
    case 1: return text('Chọn ch hoặc k. Viết phần còn thiếu lên dòng dưới câu.', [field('initial', '', 'Bé ', 'ẹp túi bánh lại.')], { initial: ['k'] })
    case 2: return choice('Thứ nào nằm ngoài làn?', [c('radish', 'Củ cải'), c('greens', 'Bó rau')], 'greens', `${imageRoot}/test5-cau2.png`)
    case 3: return text('Mẹ mua một con cá và một con cua. Mẹ cho bà xem con cua rồi đưa con cá cho bà. Mẹ còn con gì? Viết một tiếng:', [field('animal', 'Con vật')], { animal: ['cua'] })
    case 4: return text('Chọn sỏi hoặc sợi cho từng chỗ trống.', [field('stone', 'Bé nhặt một viên …'), field('yarn', 'Bà cuộn một … len.')], { stone: ['sỏi'], yarn: ['sợi'] })
    case 5: return choice('Cô đang làm gì với những quả cam?', [c('wash', 'Rửa cam.'), c('peel', 'Gọt cam.'), c('weigh', 'Cân cam.')], 'weigh', `${imageRoot}/test5-cau5.png`)
    case 6: return matching('Nối mỗi việc với dụng cụ phù hợp.', [c('pick-greens', 'gắp rau'), c('slice-meat', 'thái thịt')], [c('knife', 'dao'), c('spoon', 'thìa'), c('chopsticks', 'đũa')], { 'pick-greens': 'chopsticks', 'slice-meat': 'knife' })
    case 7: return sequence('Bữa trưa đã dọn xong. Em nói gì với bà? Xếp thẻ thành lời mời. Ghi 1, 2, 3 trước các thẻ.', [c('eat', 'ăn cơm'), c('grandma', 'bà'), c('invite', 'Mời')], { invite: '1', grandma: '2', eat: '3' })
    case 8: return text('Đọc câu: “Bé bỏ rau vào rổ.” Chép tiếng có thanh hỏi và bắt đầu bằng r:', [field('word', 'Tiếng cần chép')], { word: ['rổ'] })
    case 9: return text('Gọi tên mỗi quả bằng một tiếng. Từ trái sang, viết vần trong tên quả thứ nhất và quả thứ ba.', [field('first-rime', 'Quả thứ nhất'), field('third-rime', 'Quả thứ ba')], { 'first-rime': ['oai', 'oài'], 'third-rime': ['am'] }, `${imageRoot}/test5-cau9.png`)
    case 10: return choice('Chọn bóc, đắp hoặc mặc để điền vào câu: Mẹ … vỏ chuối cho em.', [c('peel', 'bóc'), c('cover', 'đắp'), c('wear', 'mặc')], 'peel')
    case 11: return choice('Bé muốn hỏi giá trứng. Bé nên nói gì với cô bán hàng?', [c('quantity', 'Một vỉ có mấy quả ạ?'), c('price', 'Một vỉ bao nhiêu tiền ạ?'), c('stock', 'Cô còn mấy vỉ trứng ạ?')], 'price')
    case 12: return text('Viết số của từng thẻ vào đúng nhóm: 1. mận, 2. tôm, 3. cua, 4. lê.', [field('fruit-numbers', 'Trái cây'), field('animal-numbers', 'Con vật')], {
      'fruit-numbers': ['1, 4', '1,4', '1 và 4', '1 4'],
      'animal-numbers': ['2, 3', '2,3', '2 và 3', '2 3'],
    })
    case 13: return sequence('Ghi 1, 2, 3 vào các ô theo thứ tự làm nước cam, bắt đầu từ lúc quả còn nguyên.', [c('whole', 'Quả cam còn nguyên'), c('halved', 'Cam đã cắt đôi'), c('juice', 'Đang vắt cam lấy nước')], { whole: '1', halved: '2', juice: '3' }, `${imageRoot}/test5-cau13.png`)
    case 14: return text('Chọn âm hoặc ấm. Viết phần còn thiếu lên dòng dưới câu.', [field('ending', '', 'Cả nhà ngồi quanh m', ' cơm.')], { ending: ['âm'] })
    case 15: return text('Ngoài xanh, ruột đỏ, hạt đen. Quả gì? Viết hai tiếng:', [field('fruit', 'Tên quả')], { fruit: ['dưa hấu'] })
    case 16: return choice('Khoanh lọ có nắp tròn và có quai.', [c('one', 'Lọ A'), c('two', 'Lọ B'), c('three', 'Lọ C'), c('four', 'Lọ D')], 'four', `${imageRoot}/test5-cau16.png`)
    case 17: return text('Chọn hai tiếng ghép lại để gọi người đến mua đồ: cửa, khách, bán, hàng. Viết hai tiếng:', [field('phrase', 'Hai tiếng')], { phrase: ['khách hàng'] })
    case 18: return choice('Bé định nấu chè vào ngày mai. Chọn đã, đang hoặc sẽ: Bé … nấu chè.', [c('past', 'đã'), c('present', 'đang'), c('future', 'sẽ')], 'future')
    case 19: return choice('Bát có dấu sao thế nào?', [c('low', 'Vơi'), c('upside-down', 'Úp'), c('full', 'Đầy')], 'low', `${imageRoot}/test5-cau19.png`)
    case 20: return text('Gói tròn trên đĩa được buộc bằng chỉ. Gói dài ở trong làn. Gói dài buộc bằng gì? Viết một tiếng:', [field('tie', 'Vật dùng để buộc')], { tie: ['lạt'] })
    case 21: return choice('Mẹ nhờ bé khuấy cốc sữa. Bé dùng thìa thế nào?', [c('tap', 'Gõ nhẹ vào thành cốc.'), c('scoop', 'Múc sữa ra khỏi cốc.'), c('stir', 'Đảo sữa vòng quanh cốc.')], 'stir')
    case 22: return text('Chọn một tiếng dùng được ở cả hai chỗ trống: bẻ, chia, tặng. Mẹ … cái bánh làm đôi. Bé … quà cho hai bạn. Viết tiếng em chọn:', [field('word', 'Tiếng cần viết')], { word: ['chia'] })
    case 23: return choice('Khoanh đĩa có cả hai thứ quả.', [c('bananas', 'Đĩa thứ nhất'), c('mixed', 'Đĩa thứ hai'), c('longans', 'Đĩa thứ ba')], 'mixed', `${imageRoot}/test5-cau23.png`)
    case 24: return text('Ghép âm đầu của tiếng “cho” với vần và thanh của tiếng “báo”. Em được tiếng gì?', [field('syllable', 'Tiếng mới')], { syllable: ['cháo'] })
    case 25: return matching('Nối mỗi thứ với vị của nó.', [c('salt', 'muối'), c('ginger', 'gừng')], [c('spicy', 'cay'), c('salty', 'mặn'), c('sour', 'chua')], { salt: 'salty', ginger: 'spicy' })
    case 26: return choice('Thứ gì nằm ngay dưới cái ca?', [c('pot', 'Nồi'), c('basket', 'Rổ'), c('cup', 'Ca')], 'basket', `${imageRoot}/test5-cau26.png`)
    case 27: return choice('Khoanh tiếng có thanh ngang.', [c('ran', 'rán'), c('rang', 'rang'), c('rang2', 'rạng'), c('rang3', 'rặng')], 'rang')
    case 28: return choice('Bé vừa múc canh ra bát. Mẹ dặn: “Giữ canh nóng nhé con!” Bé nên … bát canh.', [c('wait', 'thôi'), c('cover', 'đậy')], 'cover')
    case 29: return text('Điền dấu chấm hoặc dấu hỏi vào cuối lời từng người.', [field('mother', '', 'Mẹ: “Con lấy sữa chưa ', '”'), field('child', '', 'Bé lắc đầu: “Con chưa lấy sữa ', '”')], { mother: ['?'], child: ['.'] })
    case 30: return text('Bà Tú đi chợ với bé Sen. Một người hỏi: “Bà có mời cháu không ạ?” Ai vừa hỏi? Viết tên người hỏi:', [field('speaker', 'Tên người')], { speaker: ['Sen'] })
    default: throw new Error(`Question ${number} is outside test5`)
  }
}

function getDefinition(pack: ThiHuongTestPack, number: number): Definition {
  if (!Number.isInteger(number) || number < 1 || number > 30) throw new Error(`Unsupported question number: ${number}`)
  if (pack === 'test2') return test2(number)
  if (pack === 'test3') return test3(number)
  if (pack === 'test4') return test4(number)
  return test5(number)
}

export function generateTestPackQuestion(pack: ThiHuongTestPack, number: number, seed: string): GeneratedQuestionSixToThirty {
  const random = createSeededRandom(seed)
  const definition = getDefinition(pack, number)
  const labels = ['A', 'B', 'C', 'D', 'E', 'F']
  const keepPrintedChoiceLabels = pack === 'test5' && number === 16
  const options = definition.options
    ? (keepPrintedChoiceLabels ? definition.options : shuffle(definition.options, random)).map((item, index) => ({ ...item, label: labels[index] }))
    : undefined
  return {
    ...definition,
    options,
    rows: definition.rows ? shuffle(definition.rows, random) : undefined,
    items: definition.items ? shuffle(definition.items, random) : undefined,
    id: `${pack}-q${number}-${stableHash(seed)}`,
    number,
    seed,
  }
}

export function generateTestPackSet(pack: ThiHuongTestPack, number: number, seed: string, count = 10) {
  return Array.from({ length: count }, (_, index) => generateTestPackQuestion(pack, number, `${seed}:${index}`))
}

export function getTestPackExpected(pack: ThiHuongTestPack, number: number): ExpectedAnswer {
  return getDefinition(pack, number).expected
}

export const TEST_PACK_TITLES: Record<ThiHuongTestPack, string> = {
  test2: 'Test 2',
  test3: 'Test 3',
  test4: 'Test 4',
  test5: 'Test 5',
}

export const TEST_PACK_DESCRIPTIONS: Record<ThiHuongTestPack, string> = {
  test2: 'Đề gồm đọc hiểu, điền tiếng, nối, xếp thứ tự và phân loại theo ảnh đã gửi.',
  test3: 'Đề gồm nhận biết con vật, cây cối, dấu thanh, từ ngữ và tranh theo ảnh đã gửi.',
  test4: 'Đề gồm các câu về mưa nắng, đồ dùng, vần, dấu thanh, nối và xếp thứ tự theo ảnh đã gửi.',
  test5: 'Đề gồm đọc hiểu, điền tiếng, phân loại, nối, xếp thứ tự và nhận biết đồ vật theo ảnh đã gửi.',
}
