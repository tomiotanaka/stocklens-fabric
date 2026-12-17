import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { ready, visitBalances, units, offices, catalog } from '../src/data.js'
import { documents } from '../src/documents.js'
import { rankAt, outlook } from '../src/forecast.js'
import { cohorts } from '../src/diagnosis.js'
import { queue, confidence } from '../src/reviews.js'
import { reconcile } from '../src/reconcile.js'
await ready
// Independent labeled transfer fixtures. All labels describe the cause of the discrepancy,
// not just the existence of a delayed entry. Neither classifier receives the labels.
const cases = [
  ['実際の計上漏れ', true, -11, 11, [11]],
  ['計上漏れと別の紛失', true, -12, 11, [11]],
  ['片側だけ一致', false, -11, 4, [11]],
  ['取消伝票と無関係な過不足', false, -11, 11, [11]],
  ['二重取込と別の棚卸誤り', false, -22, 22, [11, 11]],
  ['複数伝票の計上漏れ', true, -11, 11, [6, 5]],
  ['入庫側が欠損', true, -11, null, [11]],
  ['逆符号', false, 11, -11, [11]],
]
function inspect([name, truth, left, right, docs]) {
  const inventory = [left, right].flatMap((qty, i) =>
    qty == null ? [] : [{ site: String(i), month: '08', sku: 'A', qty }],
  )
  const ledger = docs.map((done, i) => ({
    site: '0',
    dest: '1',
    month: '08',
    id: String(i),
    sku: 'A',
    done,
    posted: 0,
    kind: '移動',
    unit: '個',
  }))
  const row = reconcile({ inventory, ledger }, '08')[0]
  return {
    name,
    truth,
    source: +row[5] === left,
    both: row[0].includes('一致'),
    single: confidence(row) === '両端・単独',
  }
}
const checks = cases.map(inspect)
const confusion = (examples) =>
  ['source', 'both', 'single'].map((key) =>
    Object.fromEntries(
      ['tp', 'fp', 'fn', 'tn'].map((cell, i) => [
        cell,
        examples.filter((c) => c[key] === Boolean(i < 2) && c.truth === (i % 2 === 0)).length,
      ]),
    ),
  )
const matrix = confusion(checks)
// Separate month with a fixed generator. Freeze the three rules before generating labels.
// 1 in 5 unposted records reflect a real transfer. Remaining records are canceled.
let seed = 20261218
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const qty = () => 1 + Math.floor(rand() * 12)
const holdout = confusion(
  Array.from({ length: 1000 }, (_, j) => {
    const truth = rand() < 0.2,
      amount = qty(),
      split = amount > 1 && rand() < 0.15
    const source = truth ? -amount : -qty(),
      dest = truth ? amount : qty()
    const noise = () => (rand() < 0.1 ? (rand() < 0.5 ? -1 : 1) : 0)
    return inspect([
      j,
      truth,
      source + noise(),
      rand() < 0.05 ? null : dest + noise(),
      split ? [1, amount - 1] : [amount],
    ])
  }),
)
const scores = { amount: 0, long: 0, signal: 0, review: 0 },
  swaps = { signal: 0, review: 0 }
for (let m = 47; m < 59; m++) {
  const all = documents(m).filter((x) => x.match !== '計上済み')
  const n = new Map()
  for (const d of all)
    for (const s of [d.b, d.to]) if (s >= 0) n.set(s + ':' + d.i, (n.get(s + ':' + d.i) || 0) + 1)
  for (let b = 0; b < offices.length; b++) {
    const rows = []
    visitBalances(m, b, (i) => rows.push([i, Math.abs(units(i, b, m)) * catalog[i].price]))
    const amount = rows
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 30)
      .map((x) => x[0])
    const long = rankAt(m, b).choices.long.map((x) => x.i)
    const docs = all
      .filter((d) => d.b === b || d.to === b)
      .map((d) => ({
        id: d.id,
        key: d.id,
        sku: d.i,
        signal: confidence([
          d.match,
          ,
          ,
          ,
          ,
          ,
          ,
          d.z ? 'dest' : '',
          ,
          ,
          n.get(d.b + ':' + d.i),
          n.get(d.to + ':' + d.i),
        ]),
      }))
    // Simulated operator: flag only the scripted +/-11 recurring case after checking a mock receipt.
    const marks = new Map(
      all
        .filter(
          (d) => d.k === 3 && d.b === 0 && d.to === 1 && d.physical === 11 && d.booked === 0 && d.i === 1,
        )
        .map((d) => [d.id, [2, 1, 1]]),
    )
    const signal = queue(long, docs, new Map(), true).map((d) => d.sku)
    const review = queue(long, docs, marks).map((d) => d.sku)
    for (const [key, list] of Object.entries({ amount, long, signal, review })) {
      assert.equal(new Set(list).size, 30)
      scores[key] += list.filter((i) => units(i, b, m + 1) !== 0).length
      if (key in swaps) swaps[key] += list.filter((i) => !long.includes(i)).length
    }
  }
}
const groups = cohorts(offices.map((_, b) => outlook(59, b))).map((g) => ({
  key: g.key,
  sites: g.sites.length,
  delta: g.delta,
  changed: g.long.slots,
  baseline: g.long.hits,
  selected: g.other.hits,
}))
const output = { scores, swaps, groups, checks, matrix, holdout }
console.log(scores, swaps, groups, matrix, holdout)
writeFileSync('src/reviewStats.json', JSON.stringify(output, null, 2) + '\n')
