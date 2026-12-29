import { TIENG_ANH_1_BAI_1_IMAGES } from '@/app/game/lop-1/tieng-anh/bai-1/images'
import { TIENG_ANH_1_BAI_2_IMAGES } from '@/app/game/lop-1/tieng-anh/bai-2/images'
import type { GameImage } from '@/components/games/general/game-image'
import { VOCABULARY_BY_ID } from './data'
import type { VocabularySnapshot } from './types'

const reused: Record<string, GameImage> = {
  ball: TIENG_ANH_1_BAI_1_IMAGES['⚽'], bike: TIENG_ANH_1_BAI_1_IMAGES['🚲'],
  book: TIENG_ANH_1_BAI_1_IMAGES['📘'], bill: TIENG_ANH_1_BAI_1_IMAGES['👦'],
  cat: TIENG_ANH_1_BAI_2_IMAGES['🐱'], car: TIENG_ANH_1_BAI_2_IMAGES['🚗'],
  cup: TIENG_ANH_1_BAI_2_IMAGES['☕'], cake: TIENG_ANH_1_BAI_2_IMAGES['🧁'],
}
const atlasIds = ['apple', 'hat', 'bag', 'can', 'dog', 'duck', 'desk', 'door', 'fish', 'chips',
  'chicken', 'milk', 'bell', 'pencil', 'pen', 'girl', 'gate', 'garden', 'goat', 'head', 'horse', 'hair', 'hand']

export function getVocabularyImage(id: string): GameImage {
  if (reused[id]) return { ...reused[id] }
  const index = atlasIds.indexOf(id)
  if (index < 0) throw new Error(`Thiếu ảnh từ vựng: ${id}`)
  return { src: '/images/exam/english/grade-1/vocabulary-atlas.png', sourceWidth: 1254, sourceHeight: 1254,
    key: id, alt: VOCABULARY_BY_ID[id].meaning,
    frame: { x: index % 5 * 250.8, y: Math.floor(index / 5) * 250.8, width: 250.8, height: 250.8 } }
}
export function getVocabularyAudio(id: string): string | undefined {
  if (['ball', 'bike', 'book', 'bill'].includes(id)) return `/games/lessons/lop-1/tieng-anh/bai-1/voices/${id}.mp3`
  if (['cat', 'car', 'cake', 'cup'].includes(id)) return `/games/lessons/lop-1/tieng-anh/bai-2/voices/${id}.wav`
  if (atlasIds.includes(id)) return `/images/exam/english/grade-1/voices/${id}.wav`
  return undefined
}
export function snapshotVocabulary(id: string): VocabularySnapshot {
  const v = VOCABULARY_BY_ID[id]
  if (!v) throw new Error(`Từ vựng không hợp lệ: ${id}`)
  return { id, word: v.word, meaning: v.meaning, image: getVocabularyImage(id), audio: getVocabularyAudio(id) }
}
