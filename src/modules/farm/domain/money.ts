export class FarmValueError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'FarmValueError' }
}

/** Parse Vietnamese numbers without floating point rounding during input. */
export function parseLocalizedNumber(input: string | number, options: { integer?: boolean; min?: number; max?: number } = {}) {
  if (typeof input === 'number') return validate(input, options)
  const raw = input.trim().replace(/[\s\u00a0\u202f]/g, '')
  if (!raw || !/^-?[\d.,]+$/.test(raw)) throw new FarmValueError('INVALID_NUMBER', 'Hãy nhập số hợp lệ.')
  let normalized = raw
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.')
  else if ((raw.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(raw)) normalized = raw.replace(/\./g, '')
  const value = Number(normalized)
  if (!Number.isFinite(value)) throw new FarmValueError('INVALID_NUMBER', 'Hãy nhập số hợp lệ.')
  return validate(value, options)
}

function validate(value: number, options: { integer?: boolean; min?: number; max?: number }) {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    throw new FarmValueError('NUMBER_OUT_OF_RANGE', 'Số vượt giới hạn có thể tính chính xác.')
  if (options.integer && !Number.isInteger(value)) throw new FarmValueError('INTEGER_REQUIRED', 'Giá trị này phải là số nguyên.')
  if (options.min !== undefined && value < options.min) throw new FarmValueError('NUMBER_TOO_SMALL', `Giá trị không được nhỏ hơn ${options.min}.`)
  if (options.max !== undefined && value > options.max) throw new FarmValueError('NUMBER_TOO_LARGE', `Giá trị không được lớn hơn ${options.max}.`)
  return value
}

export function parseVnd(input: string | number, options: { allowZero?: boolean } = {}) {
  const value = parseLocalizedNumber(input, { integer: true, min: options.allowZero ? 0 : 1, max: Number.MAX_SAFE_INTEGER })
  return value
}

export function roundSafeRatio(numerator: number, denominator: number) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0)
    throw new FarmValueError('INVALID_RATIO', 'Không thể tính tỷ lệ với dữ liệu này.')
  const result = Math.round(numerator / denominator)
  if (!Number.isSafeInteger(result)) throw new FarmValueError('NUMBER_OUT_OF_RANGE', 'Kết quả vượt giới hạn tính toán.')
  return result
}

export function roundProductRatio(left: number, right: number, denominator: number) {
  if (![left, right, denominator].every(Number.isSafeInteger) || left < 0 || right < 0 || denominator <= 0)
    throw new FarmValueError('INVALID_RATIO', 'Không thể tính tỷ lệ với dữ liệu này.')
  const product = BigInt(left) * BigInt(right)
  const divisor = BigInt(denominator)
  const result = (product + divisor / BigInt(2)) / divisor
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new FarmValueError('NUMBER_OUT_OF_RANGE', 'Kết quả vượt giới hạn tính toán.')
  return Number(result)
}

export function moneyForQuantity(qty: number, unitPrice: number, unitsPerPackage = 1) {
  if (![qty, unitPrice, unitsPerPackage].every(Number.isSafeInteger) || qty < 0 || unitPrice < 0 || unitsPerPackage <= 0)
    throw new FarmValueError('INVALID_MONEY_LINE', 'Dòng tiền hoặc số lượng chưa hợp lệ.')
  return roundProductRatio(qty, unitPrice, unitsPerPackage)
}

export function formatVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} ₫`
}
