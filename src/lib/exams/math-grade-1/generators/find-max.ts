import { findExtreme } from './find-min'
import type { Generator } from './shared'
export const findMax: Generator = random => findExtreme(random, true)
