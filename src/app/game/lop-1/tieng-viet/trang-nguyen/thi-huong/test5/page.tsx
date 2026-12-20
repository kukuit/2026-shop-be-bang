import type { Metadata } from 'next'
import TestPackIndex from '../_components/TestPackIndex'

export const metadata: Metadata = { title: 'Test 5 · Thi Hương Tiếng Việt lớp 1', robots: { index: false, follow: false } }
export default function Test5IndexPage() { return <TestPackIndex pack="test5" /> }
