import type { Shape } from './types'

// Explicit, reviewed geometric diagrams. Counts include every small and large target shape.
// Squares are asked as squares; rectangle templates use non-square rectangles only.
export const SHAPE_TEMPLATES: { id: string; target: Shape; count: number; paths: string[]; explanation: string }[] = [
  { id: 'triangle-halves', target: 'triangle', count: 3,
    paths: ['M 120 20 L 220 180 L 20 180 Z', 'M 120 20 L 120 180'],
    explanation: 'Có 2 tam giác nhỏ và 1 tam giác lớn, tất cả là 3 tam giác.' },
  { id: 'triangle-fan', target: 'triangle', count: 6,
    paths: ['M 120 20 L 225 180 L 15 180 Z', 'M 120 20 L 85 180', 'M 120 20 L 155 180'],
    explanation: 'Có 3 tam giác nhỏ, 2 tam giác ghép từ hai phần và 1 tam giác lớn: 3 + 2 + 1 = 6.' },
  { id: 'square-grid', target: 'square', count: 5,
    paths: ['M 40 20 H 200 V 180 H 40 Z', 'M 120 20 V 180', 'M 40 100 H 200'],
    explanation: 'Có 4 hình vuông nhỏ và 1 hình vuông lớn, tất cả là 5 hình vuông.' },
  { id: 'rectangle-pair', target: 'rectangle', count: 3,
    paths: ['M 20 55 H 220 V 145 H 20 Z', 'M 120 55 V 145'],
    explanation: 'Có 2 hình chữ nhật nhỏ và 1 hình chữ nhật lớn, tất cả là 3 hình chữ nhật.' },
  { id: 'rectangle-triple', target: 'rectangle', count: 6,
    paths: ['M 15 60 H 225 V 140 H 15 Z', 'M 85 60 V 140', 'M 155 60 V 140'],
    explanation: 'Có 3 hình chữ nhật nhỏ, 2 hình ghép từ hai phần và 1 hình lớn: 3 + 2 + 1 = 6.' },
]
export const VISUAL_ITEMS: Record<string, { symbol: string; label: string }> = {
  apple: { symbol: '🍎', label: 'quả táo' }, orange: { symbol: '🍊', label: 'quả cam' },
  fish: { symbol: '🐟', label: 'con cá' }, bird: { symbol: '🐦', label: 'con chim' },
  flower: { symbol: '🌸', label: 'bông hoa' }, ball: { symbol: '⚽', label: 'quả bóng' },
  star: { symbol: '⭐', label: 'ngôi sao' },
}
