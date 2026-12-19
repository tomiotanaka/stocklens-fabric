import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { ready, visitBalances, units, offices, catalog } from '../src/data.js'
import { documents } from '../src/documents.js'
import { rankAt, outlook } from '../src/forecast.js'
import { cohorts } from '../src/diagnosis.js'
import { queue, confidence } from '../src/reviews.js'
import {fixtures, inspect, confusion} from '../src/proof.js'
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
const checks = cases.map(inspect)
const matrix = confusion(checks)
const holdout = confusion(fixtures().map(inspect))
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
