import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Test câu hỏi Thi Hương · Trạng Nguyên',
  description: 'Danh sách route kiểm tra generator từng câu của đề Thi Hương.',
  robots: { index: false, follow: false },
}

const TEST_ROUTES = [
  {
    href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-1',
    title: 'Câu 1 · Tìm vật có vần',
    description: 'Sinh 10 bộ hình ngẫu nhiên từ object-name, fruit và tag-name.',
  },
  {
    href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-2',
    title: 'Câu 2 · Điền g hoặc gh',
    description: 'Sinh 10 câu ngẫu nhiên, cân bằng đáp án g và gh.',
  },
  {
    href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-3',
    title: 'Câu 3 · Chọn đồ dùng phù hợp',
    description: 'Hỏi về chải tóc, quét nhà, lau mặt và ăn canh; có đủ 4 biến thể.',
  },
  {
    href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-4',
    title: 'Câu 4 · Xếp từ thành câu',
    description: 'Nhập số 1, 2, 3 trước ba cụm từ để xếp thành câu.',
  },
  {
    href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-5',
    title: 'Câu 5 · Tìm vị trí chìa khóa',
    description: 'Sinh 10 bộ đáp án khác nhau cho hình hai chiếc giỏ.',
  },
  ...[
    'Bé bước nhẹ', 'Nối việc với đồ dùng', 'Hành động với khăn', 'Điền tiếng còn thiếu', 'Tiếng động và nơi phát ra',
    'Xếp trình tự giặt khăn', 'Đoán tên đồ vật', 'Phân loại vần an, ang', 'Điền ng hoặc ngh', 'Tìm vật dưới ghế',
    'Đọc hiểu lời nhắc', 'Chọn nguồn sáng', 'Nhận biết thanh hỏi', 'Tách âm đầu và vần', 'Chọn từ điền vào câu',
    'Nối hai phần câu', 'Tìm cửa hé mở', 'Trả lời về bà nội hoặc bà ngoại', 'Tìm tiếng khác vần', 'Xếp thẻ thành câu',
    'Chọn tất cùng kiểu', 'Nhận biết hành động gõ cửa', 'Chọn động từ phù hợp', 'Phân loại dấu thanh', 'Đọc hiểu lời dặn',
  ].map((title, index) => {
    const questionNumber = index + 6
    return {
      href: `/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/cau-${questionNumber}`,
      title: `Câu ${questionNumber} · ${title}`,
      description: 'Tạo 10 biến thể ngẫu nhiên và hiển thị đáp án để rà soát.',
    }
  }),
]

export default function ThiHuongTestIndexPage() {
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10 text-slate-900">
    <Link className="text-sm font-semibold text-blue-700 hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong">
      ← Trở lại Thi Hương
    </Link>
    <header className="mt-6">
      <p className="text-sm font-bold uppercase tracking-wide text-blue-700">Trang Nguyên Tiếng Việt · Lớp 1</p>
      <h1 className="mt-2 text-3xl font-extrabold">Test 1 · Làm thử đề Thi Hương</h1>
      <p className="mt-3 text-slate-600">Mở lại nguyên đề cũ gồm 30 câu. Mỗi câu bên dưới cũng có route kiểm tra riêng với 10 biến thể ngẫu nhiên.</p>
    </header>
    <Link href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1/lam-thu" className="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-[#c72029] px-7 py-3 font-bold text-white shadow-sm transition hover:bg-[#ad1922]">
      Làm thử đề Test 1 · 30 câu
    </Link>
    <nav className="mt-5 flex flex-wrap gap-3" aria-label="Chọn bộ đề">
      {['test2', 'test3', 'test4', 'test5'].map(test => <Link key={test} className="rounded-full border border-blue-200 bg-white px-4 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50" href={`/game/lop-1/tieng-viet/trang-nguyen/thi-huong/${test}`}>
        {test.toUpperCase()} · 30 câu
      </Link>)}
    </nav>
    <ul className="mt-8 grid gap-4">
      {TEST_ROUTES.map(route => <li key={route.href}>
        <Link className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow" href={route.href}>
          <span className="text-lg font-bold text-slate-900">{route.title}</span>
          <span className="mt-1 block text-sm text-slate-600">{route.description}</span>
        </Link>
      </li>)}
    </ul>
  </main>
}
