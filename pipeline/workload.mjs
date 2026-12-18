// Run from the StockLens root with Node 22. No network and no live credentials.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { textBook } from '../src/importFiles.js'
import { convert, detect, emptyData, evaluate, headerAt, merge } from '../src/importModel.js'
import { reconcile } from '../src/reconcile.js'
import { reviewRows, queue, packReviews, mergeReviews } from '../src/reviews.js'
import { ready, units } from '../src/data.js'
import { sampleRows } from '../src/reviewDemo.js'
import { rankAt } from '../src/forecast.js'
await ready
const root = process.argv[2] || 'artifacts/qa/workload-20261218'
mkdirSync(root, { recursive: true })
const save = (name, s) => writeFileSync(join(root, name), s)
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
const design = digest(readFileSync(join(root, 'protocol.md')))
assert.equal(design, '373c26933d20169c8f4ec242ddabdb70f1f6881a78e3377025a4f4a03ae8cf5b')
const seq = (n) => Array.from({ length: n }, (_, i) => i)
function rng(seed) {
  let x = seed >>> 0
  return () => {
    x = (x + 0x6d2b79f5) >>> 0
    let z = Math.imul(x ^ (x >>> 15), x | 1)
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61)
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296
  }
}
function shuffle(list, r) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const sites = ['北倉庫', '南倉庫'],
  codes = seq(60).map((i) => 'K' + String(i + 1).padStart(3, '0'))
const cuts = [1, 3, 5, 10, 15, 20, 30],
  rates = [0, 25, 50, 75, 100],
  strategies = ['base', 'review', 'evidence', 'shuffled', 'manual']
const period = '2026-12'
function original() {
  const prior = [],
    signal = [],
    counts = { base: 0, review: 0 }
  for (let m = 47; m < 59; m++) {
    const all = sampleRows(m)
    for (const b of seq(100)) {
      const docs = all.filter((d) => d.b === b || d.to === b)
      const base = rankAt(m, b).choices.long.map((d) => d.i)
      const trigger = docs.find(
        (d) => d.b === 0 && d.to === 1 && d.sku === 1 && d.row[15] === 11 && d.row[16] === 0,
      )
      const marked = trigger ? new Map([[trigger.key, [2, 1, 1]]]) : new Map()
      const review = queue(base, docs, marked).map((d) => d.sku)
      const auto = queue(base, docs, new Map(), true).map((d) => d.sku)
      if (trigger) prior.push([base.indexOf(1) + 1, review.indexOf(1) + 1])
      for (const d of docs.filter((x) => x.signal === '両端・単独'))
        signal.push([d.id, base.indexOf(d.sku) + 1, auto.indexOf(d.sku) + 1, units(d.sku, b, m + 1)])
      for (const [name, a] of Object.entries({ base, review }))
        counts[name] += a.filter((i) => units(i, b, m + 1) !== 0).length
      assert.deepEqual(base, review, 'original comparison changed')
    }
  }
  assert.equal(prior.length, 22)
  assert(prior.every(([x, y]) => x === 1 && y === 1))
  assert.equal(counts.base, 10451)
  return { prior, signal, counts }
}
function generate(r) {
  const rates = sites.map(() => codes.map(() => 0.05 + 0.5 * r()))
  const quantity = () => 1 + Math.floor(r() * 12)
  const noise = () => (r() < 0.1 ? (r() < 0.5 ? -1 : 1) : 0)
  const movements = shuffle(codes, r)
    .slice(0, 12)
    .map((sku, i) => {
      const open = r() < 0.2,
        qty = quantity(),
        draw = r()
      const status = draw < (open ? 0.65 : 0.1) ? 2 : draw < (open ? 0.85 : 0.25) ? 1 : 0
      const balance = [-(open ? qty : quantity()) + noise(), (open ? qty : quantity()) + noise()]
      return { id: 'T' + String(101 + i), sku, qty, open, status, balance }
    })
  const inventory = ['締め月,営業所,商品コード,差異数量,単価']
  for (let m = 1; m <= 12; m++)
    for (const site of [0, 1])
      for (const i of seq(60)) {
        const sku = codes[i],
          d = m === 12 && movements.find((o) => o.sku === sku)
        const qty = d ? d.balance[site] : r() < rates[site][i] ? (r() < 0.5 ? -1 : 1) * quantity() : 0
        inventory.push(['2026-' + String(m).padStart(2, '0'), sites[site], sku, qty, 100].join(','))
      }
  const ledger = [
    '伝票番号,締め月,種別,移動元,移動先,商品コード,実績数量,計上数量',
    ...movements.map((d) => [d.id, period, '移動', ...sites, d.sku, d.qty, 0].join(',')),
  ]
  // Only inputs allowed across the ranking boundary. No outcome or truth attached.
  return {
    visible: {
      inventory: inventory.join('\n'),
      ledger: ledger.join('\n'),
      labels: movements.map((d) => d.status),
    },
    hidden: { movements, rates },
  }
}
function read(visible) {
  let data = emptyData()
  for (const role of ['inventory', 'ledger']) {
    const book = textBook(visible[role], 'UTF-8'),
      rows = book.sheet(),
      cfg = detect(headerAt(rows, 0))
    assert.equal(cfg.role, role)
    data = merge(data, convert(rows, 0, cfg, book, data), false)
  }
  assert.equal(data.inventory.size, 1440)
  assert.equal(data.ledger.size, 12)
  return data
}
function rank(visible, rand, example) {
  const data = read(visible)
  const docs = reviewRows(['', 'local'], period, reconcile(data, period, '', true))
  assert.equal(docs.length, 12)
  function marksFor(labels) {
    const marks = new Map()
    for (const d of docs) {
      const v = labels[Number(d.id.slice(1)) - 101]
      assert([0, 1, 2].includes(v))
      if (v) marks.set(d.key, v === 2 ? [2, 1, 1] : [1, 0, 0])
    }
    if (!marks.size) return marks
    return mergeReviews(packReviews(docs, marks), docs, new Map())
  }
  const marks = marksFor(visible.labels),
    random = marksFor(shuffle(visible.labels, rand))
  if (example) {
    save('inventory.csv', '\ufeff' + visible.inventory)
    save('ledger.csv', '\ufeff' + visible.ledger)
    save('reviews.json', packReviews(docs, marks))
  }
  return sites.map((site) => {
    const result = evaluate(data, period, site)
    const pool = new Set(result.priorityPool.map((d) => d[0]))
    const list = docs.filter((d) => pool.has(d.sku))
    const base = result.priority.map((d) => d[0])
    const call = (map, auto = false) => queue(base, list, map, auto).map((x) => x.sku)
    const priority = list
      .filter((x) => marks.has(x.key))
      .sort((x, y) => marks.get(y.key)[0] - marks.get(x.key)[0] || x.id.localeCompare(y.id, 'ja'))
      .map((x) => x.sku)
    const manual = Array.from(new Set([...priority, ...base])).slice(0, 30)
    const output = {
      base,
      review: call(marks),
      evidence: call(new Map(), true),
      shuffled: call(random),
      manual,
    }
    assert.deepEqual(call(new Map()), base)
    assert.deepEqual(output.review, [...new Set([...priority.slice(0, 3), ...base])].slice(0, 30))
    for (const values of Object.values(output)) {
      assert.equal(values.length, 30)
      assert.equal(new Set(values).size, 30)
    }
    return output
  })
}
// Disjoint RNG stream; this is called only after the two sets of rankings are frozen.
function outcomes(hidden, r) {
  const ordinary = hidden.rates.map((site) => new Set(codes.filter((_, i) => r() < site[i])))
  const threshold = hidden.movements.map((d) => [d, r()])
  return rates.map((p) => {
    const ongoing = new Set(threshold.filter(([d, u]) => d.open && u < p / 100).map(([d]) => d.sku))
    return { ongoing, all: ordinary.map((other) => new Set([...ongoing, ...other])) }
  })
}
function empty() {
  return {
    found: 0,
    unique: 0,
    miss: 0,
    all: 0,
    first: 0,
    spent: 0,
    spentEligible: 0,
    examinedDocs: 0,
    added: 0,
    lost: 0,
    otherGained: 0,
    otherLost: 0,
    firstDocs: 0,
  }
}
const results = Object.fromEntries(
  rates.map((p) => [
    p,
    {
      positiveCases: 0,
      events: 0,
      differences: 0,
      methods: Object.fromEntries(
        strategies.map((s) => [s, Object.fromEntries(cuts.map((k) => [k, empty()]))]),
      ),
    },
  ]),
)
const checks = {
  tp: 0,
  fp: 0,
  fn: 0,
  tn: 0,
  waiting: 0,
  open: 0,
  first: 0,
  top5: 0,
  top30: 0,
  outside: 0,
  changed: 0,
  identical: 0,
  aboveCap: 0,
}
const trialRows = [
  'seed,case,site,mode,continued,totalDifference,firstPositionOr0,continuedAt5,allAt5,continuedAt30,allAt30',
]
const scorePair = (trial, seed, stage, lists, hidden, world, splits) => {
  const p = rates[stage],
    score = results[p],
    { ongoing, all } = world
  score.events += ongoing.size
  score.positiveCases += Number(ongoing.size > 0)
  const current = new Set(hidden.movements.map((d) => d.sku))
  const diff = Object.fromEntries(strategies.map((s) => [s, [0, 0, 0, 0]]))
  for (const name of strategies) {
    const seen = cuts.map(() => new Set())
    for (const site of [0, 1]) {
      const actual = all[site],
        order = lists[site][name],
        base = lists[site].base
      if (name === 'base') score.differences += actual.size
      const pos = order.findIndex((sku) => ongoing.has(sku)) + 1
      const a = []
      cuts.forEach((k, j) => {
        const selected = order.slice(0, k),
          earlier = base.slice(0, k),
          stop = pos ? Math.min(pos, k) : k
        const successes = selected.filter((x) => ongoing.has(x)),
          hits = selected.filter((x) => actual.has(x))
        for (const x of successes) seen[j].add(x)
        const bucket = score.methods[name][k]
        bucket.found += successes.length
        bucket.miss += ongoing.size - successes.length
        bucket.all += hits.length
        bucket.first += Number(pos > 0 && pos <= k)
        bucket.spent += stop
        bucket.spentEligible += ongoing.size ? stop : 0
        bucket.examinedDocs += selected.filter((x) => current.has(x)).length
        bucket.firstDocs += selected.slice(0, stop).filter((x) => current.has(x)).length
        const gained = hits.filter((x) => !earlier.includes(x)),
          lost = earlier.filter((x) => actual.has(x) && !selected.includes(x))
        bucket.added += gained.length
        bucket.lost += lost.length
        bucket.otherGained += gained.filter((x) => !ongoing.has(x)).length
        bucket.otherLost += lost.filter((x) => !ongoing.has(x)).length
        if (k === 5 || k === 30) a.push(successes.length, hits.length)
      })
      if (p === 50) {
        trialRows.push([seed, trial, site, name, ongoing.size, actual.size, pos, ...a].join(','))
        a.forEach((x, i) => (diff[name][i] += x))
      }
    }
    cuts.forEach((k, j) => (score.methods[name][k].unique += seen[j].size))
  }
  if (p === 50) splits.push(diff.review.map((x, i) => x - diff.base[i]))
}
const splits = [],
  originalReplay = original(),
  log = []
let firstExample
for (const seed of seq(10).map((i) => 20261218 + i)) {
  const r = rng(seed),
    future = rng(seed + 100000),
    random = rng(seed + 200000)
  for (const trial of seq(60)) {
    const { visible, hidden } = generate(r)
    const example = trial === 0 && seed === 20261218
    const lists = rank(visible, random, example)
    const worlds = outcomes(hidden, future)
    log.push(
      JSON.stringify({
        seed,
        trial,
        lists,
        documents: hidden.movements.map((d) => [d.sku, d.open, d.status]),
        continued: worlds.map((world) => [...world.ongoing]),
        ordinary: worlds[0].all.map((rows) => [...rows]),
      }),
    )
    if (example)
      firstExample = {
        lists,
        labels: visible.labels,
        truth: hidden.movements.map((d) => [d.id, d.sku, d.open, worlds[2].ongoing.has(d.sku)]),
      }
    for (const d of hidden.movements) {
      checks[d.open ? (d.status === 2 ? 'tp' : 'fn') : d.status === 2 ? 'fp' : 'tn']++
      if (d.status === 1) checks.waiting++
      if (d.open) checks.open++
      if (d.open)
        for (const s of lists) {
          const n = s.base.indexOf(d.sku) + 1
          if (n === 1) checks.first++
          if (n && n <= 5) checks.top5++
          if (n) checks.top30++
          else checks.outside++
        }
    }
    for (const l of lists) {
      if (!l.review.every((x, i) => l.base[i] === x)) checks.changed++
      if (l.review.every((x, i) => l.manual[i] === x)) checks.identical++
    }
    if (visible.labels.filter(Boolean).length > 3) checks.aboveCap++
    worlds.forEach((w, i) => scorePair(trial, seed, i, lists, hidden, w, splits))
  }
}
const boot = rng(90863),
  draws = seq(2000).map(() => {
    const a = [0, 0, 0, 0]
    for (let i = 0; i < splits.length; i++) {
      const one = splits[Math.floor(boot() * splits.length)]
      for (let j = 0; j < 4; j++) a[j] += one[j]
    }
    return a
  })
const bands = seq(4).map((i) => {
  const a = draws.map((z) => z[i]).sort((a, b) => a - b)
  return [a[49], a[1949]]
})
assert.equal(checks.tp + checks.fp + checks.tn + checks.fn, 7200)
assert.equal(checks.top30 + checks.outside, checks.open * 2)
assert.equal(results[0].events, 0)
assert.equal(results[100].events, checks.open)
for (const g of Object.values(results))
  for (const n of strategies)
    for (const k of cuts) {
      const row = g.methods[n][k]
      assert.equal(row.all - g.methods.base[k].all, row.added - row.lost)
      assert.equal(row.found + row.miss, g.events * 2)
      assert(row.found <= row.all && row.unique <= row.found && row.unique <= g.events)
      assert(row.spent <= 1200 * k && row.spent >= 1200)
    }
const summary = { design, checks, bands, results, originalReplay }
save('cases.jsonl', log.join('\n') + '\n')
save('results.json', JSON.stringify(summary, null, 2) + '\n')
save('paired.csv', trialRows.join('\n') + '\n')
save('example.json', JSON.stringify(firstExample, null, 2) + '\n')
console.log(checks, bands, 'primary events', results[50].events)
for (const n of strategies)
  console.log(
    n,
    [5, 30].map((k) => {
      const x = results[50].methods[n][k]
      return [x.found, x.miss, x.all, x.first, x.spent, x.firstDocs]
    }),
  )
