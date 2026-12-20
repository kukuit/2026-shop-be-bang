import { FarmValueError, roundProductRatio } from './money'

export function allocateLots<T extends { id: string; remainingQty: number; expiresOn?: string | null; receivedAt?: string | null }>(
  lots: T[], requestedQty: number, occurredOn: string,
) {
  if (!Number.isSafeInteger(requestedQty) || requestedQty <= 0) throw new FarmValueError('INVALID_STOCK_QTY', 'Lượng dùng phải lớn hơn 0.')
  const ordered = [...lots].filter(lot => lot.remainingQty > 0 && (!lot.expiresOn || lot.expiresOn >= occurredOn))
    .sort((a, b) => (a.expiresOn || '9999-12-31').localeCompare(b.expiresOn || '9999-12-31') || (a.receivedAt || '').localeCompare(b.receivedAt || '') || a.id.localeCompare(b.id))
  const available = ordered.reduce((sum, lot) => sum + lot.remainingQty, 0)
  if (available < requestedQty) throw new FarmValueError('INSUFFICIENT_STOCK', `Cần ${requestedQty}, hiện chỉ còn ${available}.`)
  let remaining = requestedQty
  const allocations: Array<{ lot: T; qty: number }> = []
  for (const lot of ordered) {
    if (!remaining) break
    const qty = Math.min(remaining, lot.remainingQty)
    allocations.push({ lot, qty })
    remaining -= qty
  }
  return allocations
}

export function valueOfStockIssue(remainingQty: number, remainingValueVnd: number, qtyOut: number) {
  if (![remainingQty, remainingValueVnd, qtyOut].every(Number.isSafeInteger) || remainingQty <= 0 || remainingValueVnd < 0 || qtyOut <= 0 || qtyOut > remainingQty)
    throw new FarmValueError('INVALID_STOCK_ISSUE', 'Lượng xuất không phù hợp với tồn của lô.')
  return qtyOut === remainingQty ? remainingValueVnd : roundProductRatio(remainingValueVnd, qtyOut, remainingQty)
}

export function assertStockReconciles(onHand: number, lots: Array<{ remainingQty: number }>, movements: Array<{ qtyDelta: number }>) {
  const lotTotal = lots.reduce((sum, lot) => sum + lot.remainingQty, 0)
  const movementTotal = movements.reduce((sum, movement) => sum + movement.qtyDelta, 0)
  return { valid: onHand === lotTotal && onHand === movementTotal, onHand, lotTotal, movementTotal }
}
