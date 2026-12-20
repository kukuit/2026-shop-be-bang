import type { Metadata } from 'next'
import TestPackIndex from '../_components/TestPackIndex'

export const metadata: Metadata = { title: 'Test 4 · Thi Hương Tiếng Việt lớp 1', robots: { index: false, follow: false } }
export default function Test4IndexPage() { return <TestPackIndex pack="test4" /> }
