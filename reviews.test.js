import test from 'node:test'
import assert from 'node:assert/strict'
import stats from './src/reviewStats.json' with { type: 'json' }
import ctrl from './src/controlStats.json' with { type: 'json' }
import { checkRows, sampleRows } from './src/reviewDemo.js'
import { reviewRows, queue, mergeReviews, packReviews, confidence } from './src/reviews.js'
import { ready } from './src/data.js'
await ready
const rows = sampleRows(59)
const example = rows.find((d) => d.id === 'T72012')
const marks = new Map([[example.key, [2, 1, 1]]])
test('both ends of the same transfer and numeric projection for DAX', () => {
  assert.equal(rows.length, 171)
  assert.equal(example.signal, '両端・単独')
  assert.deepEqual(
    checkRows(rows, marks).find((r) => r[0] === 72012),
    [72012, -11, -11, 11, 11, 1, 2, 3],
  )
  assert.equal(checkRows(rows, new Map()).filter((r) => r[5]).length, 8)
  assert.notEqual(confidence(['合計一致（複数伝票）', , , , , , , '大阪', , , 2, 2]), example.signal)
})
test('one file is idempotent, changed quantities, month, company and conflicts reject atomically', () => {
  const json = packReviews(rows, marks)
  assert.deepEqual(mergeReviews(json, rows, marks), marks)
  assert.throws(() => mergeReviews(json, sampleRows(58), marks))
  const fileRow = (name, qty) => reviewRows(name, '2026-08', [[...example.row, qty]])
  const a = fileRow('A', 1)
  const f = packReviews(a, new Map([[a[0].key, [1, 0, 0]]]))
  for (const x of [fileRow('A', 2), fileRow('B', 1)]) assert.throws(() => mergeReviews(f, x, marks))
  for (const v of [
    [4, 0, 5],
    [2, 0, 1],
    [1, 0, 5],
    [true, 0, 0],
    [3, 9, 4],
    [2, 2, -1],
  ]) {
    const entries = [
      [rows[1].key, 1, 0, 0],
      [example.key, ...v],
    ]
    assert.throws(() => mergeReviews(JSON.stringify({ version: 1, entries }), rows, marks))
    assert.equal(marks.size, 1)
  }
})
test('reserve at most three slots, prefer confirmed, ignore cleared, deduplicate', () => {
  const docs = [31, 32, 33, 34, 34, 35, 36].map((sku, i) => ({ id: 'T' + i, key: i, sku }))
  const v = new Map([1, 1, 1, 2, 2, 3, 4].map((s, i) => [i, [s, 0, 0]]))
  const base = Array.from({ length: 30 }, (_, i) => i + 1)
  assert.deepEqual(
    queue(base, docs, v).map((x) => x.sku),
    [34, 31, 32, ...base.slice(0, 27)],
  )
  assert.deepEqual(
    queue(base, docs, new Map()).map((x) => x.sku),
    base,
  )
})
test('all controls, counterexamples and equal-budget comparison', () => {
  assert.equal(ctrl.controls.length, 59)
  assert.deepEqual([ctrl.actual, ctrl.median, ctrl.atLeast], [208, 183, 1])
  assert.equal(
    stats.groups.reduce((s, x) => s + x.delta, 0),
    -54,
  )
  assert.equal(stats.scores.long, 10451)
  assert.deepEqual(stats.matrix[2], { tp: 1, fp: 1, fn: 3, tn: 3 })
})
test('synthetic holdout: both ends reduce false alarms but miss more real cases', () => {
  const [left, both, single] = stats.holdout
  for (const m of stats.holdout) {
    assert.equal(m.tp + m.fn, 194)
    assert.equal(m.fp + m.tn, 806)
  }
  assert.deepEqual([left.fp, both.fp, single.fp], [80, 8, 8])
  assert.deepEqual([left.fn, both.fn, single.fn], [19, 48, 69])
})
