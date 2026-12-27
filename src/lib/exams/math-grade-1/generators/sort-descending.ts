import { sorting } from './sort-ascending'
import type { Generator } from './shared'
export const sortDescending: Generator = random => sorting(random, true)
