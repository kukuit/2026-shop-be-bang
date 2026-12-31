// In-memory Firestore double with atomic commits and serialized transactions.
// Never reads environment variables or opens a Firebase connection.
module.exports = function createFarmTestDb() {
  const documents = new Map()
  let tail = Promise.resolve()
  const clone = (value) => (value === undefined ? undefined : structuredClone(value))
  const snapshot = (path) => ({
    id: path.split('/').at(-1),
    exists: documents.has(path),
    ref: reference(path),
    data: () => clone(documents.get(path)),
  })
  function reference(path) {
    return {
      path,
      id: path.split('/').at(-1),
      firestore: db,
      collection: (name) => query(`${path}/${name}`),
      get: async () => snapshot(path),
      set: async (value, options) =>
        documents.set(
          path,
          options?.merge ? { ...documents.get(path), ...clone(value) } : clone(value)
        ),
      create: async (value) => {
        if (documents.has(path)) throw new Error('exists')
        documents.set(path, clone(value))
      },
      delete: async () => documents.delete(path),
    }
  }
  function query(path, filters = [], fields = null, limit = Infinity) {
    return {
      path,
      firestore: db,
      doc: (id) => reference(`${path}/${id}`),
      where: (key, op, value) => query(path, [...filters, { key, op, value }], fields, limit),
      select: (...next) => query(path, filters, next, limit),
      limit: (next) => query(path, filters, fields, next),
      get: async () => {
        const rows = Array.from(documents.entries())
          .filter(
            ([key, data]) =>
              key.startsWith(`${path}/`) &&
              !key.slice(path.length + 1).includes('/') &&
              filters.every(({ key, op, value }) =>
                op === '==' ? data[key] === value : op === '<=' ? data[key] <= value : false
              )
          )
          .slice(0, limit)
        const docs = rows.map(([key, value]) => ({
          ...snapshot(key),
          data: () =>
            fields
              ? Object.fromEntries(
                  fields
                    .filter((field) => field in value)
                    .map((field) => [field, clone(value[field])])
                )
              : clone(value),
        }))
        return { docs, empty: !docs.length, size: docs.length }
      },
    }
  }
  const db = {
    collection: (path) => query(path),
    runTransaction(fn) {
      const run = async () => {
        const writes = []
        const tx = {
          get: async (ref) => {
            if (writes.length) throw new Error('Firestore read after write')
            return ref.get()
          },
          getAll: (...refs) => Promise.all(refs.map((ref) => tx.get(ref))),
          set: (ref, value, options) => writes.push({ method: 'set', ref, value, options }),
          create: (ref, value) => {
            if (documents.has(ref.path)) throw new Error('Document exists')
            writes.push({ method: 'create', ref, value })
          },
          delete: (ref) => writes.push({ method: 'delete', ref }),
        }
        const result = await fn(tx)
        for (const { method, ref, value, options } of writes) {
          if (method === 'delete') documents.delete(ref.path)
          else
            documents.set(
              ref.path,
              options?.merge ? { ...documents.get(ref.path), ...clone(value) } : clone(value)
            )
        }
        return result
      }
      const result = tail.then(run, run)
      tail = result.catch(() => {})
      return result
    },
  }
  return { db, documents }
}
