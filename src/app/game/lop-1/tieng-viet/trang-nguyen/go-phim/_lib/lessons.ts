export type TypingQuestion = {
  id: number
  texts: [string, string, string]
}

export type TypingLesson = {
  id: number
  title: string
  topic: string
  questions: TypingQuestion[]
}

function createLesson(id: number, title: string, topic: string, source: string): TypingLesson {
  const texts = source.trim().split('\n').map(text => text.trim())
  if (texts.length !== 30 || texts.some(text => !text)) {
    throw new Error(`Bài gõ phím ${id} cần đúng 30 nội dung.`)
  }

  return {
    id,
    title,
    topic,
    questions: Array.from({ length: 10 }, (_, questionIndex) => ({
      id: questionIndex + 1,
      texts: texts.slice(questionIndex * 3, questionIndex * 3 + 3) as [string, string, string],
    })),
  }
}

export const TYPING_LESSONS: TypingLesson[] = [
  createLesson(1, 'Bài 1', 'Dấu sắc và dấu huyền', `
cá
lá
bé
ghế
táo
chú
bà
bò
cò
mèo
chè
nhà
bé vẽ
bà kể
cá bơi
cô bé
bà và bé
lá me
bó hoa
nhà bà
quả lê
áo đỏ
chú dê
bé đi
cá nhỏ
bà bế bé
bé vẽ cá
cô kể chuyện
lá rơi nhẹ
bé chào bà`),
  createLesson(2, 'Bài 2', 'Dấu hỏi và dấu ngã', `
thỏ
củ
hổ
gỗ
ngõ
võ
sữa
nghĩ
ngã
ở
khỉ
mũ
con thỏ
củ cà rốt
con hổ
khúc gỗ
đầu ngõ
võ sĩ
cốc sữa
bé suy nghĩ
chiếc võng
cô ở nhà
bé ngủ trưa
mẹ bế bé
gỗ quý
ngõ nhỏ
thỏ ăn cỏ
khỉ trèo cây
bà kể chuyện
bé ngồi võng`),
  createLesson(3, 'Bài 3', 'Dấu nặng và dấu ngang', `
vịt
mật
mực
nặng
bậc
đẹp
ba
ca
cô
tre
đê
ve
con vịt
lọ mật
bút mực
bước chân
bậc thềm
đẹp quá
ba đi câu
cô giáo
khóm tre
con đê
ve kêu
vịt bơi
mật ong
mực tím
bé tập viết
ba và cô
đi trên đê
tre xanh`),
  createLesson(4, 'Bài 4', 'Chữ ă và â', `
ăn
ấm
khăn
mắt
trăng
sân
chân
cân
chăn
thẳng
đất
bận
ăn cơm
khăn mặt
đôi mắt
trăng sáng
sân nhà
bàn chân
cái cân
chăn ấm
đường thẳng
đất nâu
bận học
bé ăn cá
khăn màu đỏ
mắt bé sáng
trăng lên cao
sân có cây
chân đi dép
cân quả bí`),
  createLesson(5, 'Bài 5', 'Chữ ê và ô', `
bê
ghế
bế
thế
quê
cô
bố
tổ
tốt
tối
ô tô
đồ
con bê
cái ghế
mẹ bế bé
thế giới
quê nhà
cô giáo
bố đi làm
tổ chim
bạn tốt
buổi tối
ô tô đỏ
đồ chơi
bé về quê
cô kể chuyện
bố mua ô tô
chim về tổ
bé học rất tốt
trời đã tối`),
  createLesson(6, 'Bài 6', 'Chữ ơ và ư', `
cờ
bờ
mơ
ở
chờ
thư
tư
giữ
mưa
vừa
nhớ
đưa
lá cờ
bờ hồ
giấc mơ
ở nhà
chờ mẹ
lá thư
thứ tư
giữ gìn
trời mưa
vừa đủ
bạn nhớ
đưa thư
cờ đỏ bay
bờ hồ xanh
bé mơ đẹp
em ở lớp
chờ xe buýt
thư của bà`),
  createLesson(7, 'Bài 7', 'Luyện đủ các dấu thanh', `
ma
mà
mả
mã
mạ
má
ba
bà
bả
bã
bạ
bá
lá
là
lạ
lả
lã
bé
bè
bẻ
bẽ
bẹ
bê
bề
bể
bễ
bệ
bế
Mẹ và bé
Bà kể chuyện`),
  createLesson(8, 'Bài 8', 'Luyện khoảng trắng giữa các từ', `
ba đi
bà về
mẹ cười
bố đọc
cá bơi
chim hót
trời mưa
gió thổi
bé ăn
em ngủ
con dê
quả lê
hoa sen
lá tre
xe đạp
ô tô
cái ghế
cốc sữa
đôi dép
áo mới
ba đi câu cá
bà kể chuyện hay
mẹ mua quả lê
bố đọc sách mới
bé chơi với mèo
chim bay trên trời
trời mưa rất to
gió thổi qua nhà
em bé chăm học
con dê ăn cỏ`),
  createLesson(9, 'Bài 9', 'Luyện gõ câu ngắn', `
Bé đi học.
Bà ở nhà.
Mẹ mua cá.
Bố đọc sách.
Cô giáo cười.
Con mèo ngủ.
Chim hót trên cây.
Trời mưa rất to.
Bé vẽ một bông hoa.
Ba và bé đi bộ.
Mẹ kể chuyện cho bé.
Bà chăm đàn gà nhỏ.
Chú dê ăn lá tre.
Con thỏ ở trong vườn.
Cô giáo viết chữ đẹp.
Bố mua cho bé đôi dép.
Mặt trời lên sau núi.
Bé giữ gìn sách vở.
Em bé giúp mẹ quét nhà.
Đàn cá bơi dưới hồ.
Chiếc khăn màu đỏ.
Quả táo ở trên bàn.
Cánh cửa đã mở.
Con vịt đi lạch bạch.
Mưa rơi trên mái nhà.
Bạn nhỏ đang đọc sách.
Bà đưa bé đến lớp.
Bố trồng cây bên bờ hồ.
Mẹ mua một bó hoa.
Em chào cô giáo.`),
  createLesson(10, 'Bài 10', 'Tổng hợp chữ, dấu và khoảng trắng', `
Ăn
Ấm
Ước
Êm
Ô cửa
Ở nhà
Mẹ
Bà
Bố
Cô
Mắt sáng
Chăm chỉ
Ngã rẽ
Thỏ trắng
Ngõ nhỏ
Mũ đỏ
Khăn ấm
Chim sẻ
Giữ gìn
Lớp học
Bé ăn quả táo.
Bà và mẹ cùng đọc.
Chú thỏ ở bên bờ hồ.
Cô giáo viết chữ rất đẹp.
Trăng sáng trên sân nhà.
Mẹ mua cho bé chiếc ô.
Bố đưa em đến trường.
Con vịt bơi dưới mưa.
Em chăm chỉ tập gõ phím.
Nhớ đặt một dấu cách giữa các từ.`),
]

export function getTypingLesson(id: number) {
  return TYPING_LESSONS.find(lesson => lesson.id === id)
}
