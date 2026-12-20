import Link from 'next/link'
import type { ThiHuongTestPack } from '../_exam/test-packs'
import { TEST_PACK_DESCRIPTIONS, TEST_PACK_TITLES } from '../_exam/test-packs'

export default function TestPackIndex({ pack }: { pack: ThiHuongTestPack }) {
  const baseHref = `/game/lop-1/tieng-viet/trang-nguyen/thi-huong/${pack}`
  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10 text-slate-900">
    <nav className="flex flex-wrap gap-4 text-sm font-semibold text-blue-700">
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong">← Trở lại Thi Hương</Link>
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1">Test 1</Link>
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test2">Test 2</Link>
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test3">Test 3</Link>
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test4">Test 4</Link>
      <Link className="hover:underline" href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test5">Test 5</Link>
    </nav>
    <header className="mt-7 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-sm font-bold uppercase tracking-wide text-blue-700">Trạng Nguyên Tiếng Việt · Lớp 1</p>
      <h1 className="mt-2 text-3xl font-extrabold">{TEST_PACK_TITLES[pack]} · 30 câu hỏi</h1>
      <p className="mt-3 max-w-3xl text-slate-600">{TEST_PACK_DESCRIPTIONS[pack]} Mỗi câu có trang rà soát riêng với 10 lượt xáo trộn.</p>
      <Link href={`${baseHref}/lam-thu`} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-[#c72029] px-7 py-3 font-bold text-white shadow-sm transition hover:bg-[#ad1922]">Làm thử đề 30 câu</Link>
    </header>
    <ol className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 30 }, (_, index) => index + 1).map(number => <li key={number}>
        <Link className="flex min-h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition hover:border-blue-300 hover:shadow" href={`${baseHref}/cau-${number}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-50 font-bold text-blue-800">{number}</span>
          <span className="font-semibold">Câu {number}</span>
        </Link>
      </li>)}
    </ol>
  </main>
}
