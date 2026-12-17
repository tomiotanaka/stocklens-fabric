import { documents, types } from './documents.js'
import { catalog, offices } from './data.js'
import { reviewRows, priority } from './reviews.js'

export function sampleRows(m) {
  const docs = documents(m).filter((d) => d.match !== '計上済み'),
    counts = new Map()
  for (const d of docs)
    for (const s of [d.b, d.to]) if (s >= 0) counts.set(s + ':' + d.i, (counts.get(s + ':' + d.i) || 0) + 1)
  const rows = docs.map((d) => [
    d.match,
    d.id,
    types[d.k],
    d.i,
    offices[d.b],
    d.a.expected,
    d.a.observed,
    offices[d.to] ?? '',
    d.z?.expected ?? 0,
    d.z?.observed ?? 0,
    counts.get(d.b + ':' + d.i),
    counts.get(d.to + ':' + d.i) ?? 0,
    d.a.residual,
    d.z?.residual ?? 0,
    '個',
    d.physical,
    d.booked,
  ])
  return reviewRows('sample', m, rows).map((d, j) => ({
    ...d,
    product: catalog[d.sku].name,
    b: docs[j].b,
    to: docs[j].to,
  }))
}
export function checkRows(rows, marks) {
  return rows
    .map((d) => {
      const [, id, , , , a, b, , c, e] = d.row,
        s = marks.get(d.key)?.[0] ?? 0
      return [Number(id.slice(1)), a, b, c, e, Number(d.row[0] === '数量一致'), s, priority(s, d.signal)]
    })
    .sort((a, b) => a[0] - b[0])
}
