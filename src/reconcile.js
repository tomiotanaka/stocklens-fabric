// The tuple never leaves the browser. Zero sign denotes a balance, +/-1 a movement leg.
const tuple = (month, site, sku) => JSON.stringify([month, site, sku])
const guard = (ok, message) => {
  if (!ok) throw Error(message)
}
export function groupBalances(data, month) {
  const groups = new Map()
  function group(site, sku) {
    const id = tuple(month, site, sku)
    if (!groups.has(id))
      groups.set(id, { id, n: groups.size + 1, site, sku, inventory: null, legs: [], delta: 0, docs: 0 })
    return groups.get(id)
  }
  for (const r of data.inventory.values()) if (r.month === month) group(r.site, r.sku).inventory = r
  const movements = []
  for (const t of data.ledger.values()) {
    if (t.month !== month) continue
    const sign = ['売上', '移動'].includes(t.kind) ? -1 : 1
    const a = group(t.site, t.sku),
      b = t.dest ? group(t.dest, t.sku) : null
    function leg(g, d) {
      const q = d * (t.done - t.posted)
      g.legs.push([d, t.done, t.posted])
      g.delta += q
      if (q) g.docs++
      guard(Number.isSafeInteger(g.delta), '同一商品の合計数量が大きすぎます。')
    }
    leg(a, sign)
    if (b) leg(b, -sign)
    movements.push({ t, a, b })
  }
  return { groups: [...groups.values()], movements }
}
function matched(g) {
  return g.delta !== 0 && g.inventory?.qty === g.delta
}
export const displayQty = (n, unit) => (unit && unit !== '個' ? n / 1000 : n)
function residual(g) {
  if (!g.inventory) return 0
  const n = g.inventory.qty - g.delta
  guard(Number.isSafeInteger(n), '残差が数値の上限を超えました')
  return n
}
const plus = (n) => (n > 0 ? '+' + n : String(n))
export function reconcile(data, month, site = '', details = false) {
  const { movements } = groupBalances(data, month)
  return movements
    .filter(({ t }) => !site || t.site === site || t.dest === site)
    .map(({ t, a, b }) => {
      const value = (n) => displayQty(n, t.unit)
      const observed = (g) => (g.inventory ? value(g.inventory.qty) : '不明')
      const left = (g) => (g.inventory ? plus(value(residual(g))) : '不明')
      const many = a.docs > 1 || b?.docs > 1
      const same = matched(a) && (!b || matched(b))
      const match =
        !a.inventory || (b && !b.inventory)
          ? '明細不足'
          : t.done === t.posted
            ? '計上済み'
            : many
              ? same
                ? '合計一致（複数伝票）'
                : '要確認（複数伝票）'
              : same
                ? '数量一致'
                : '要確認'
      return [
        match,
        t.id,
        t.kind,
        t.sku,
        t.site,
        plus(value(a.delta)),
        observed(a),
        t.dest,
        b ? plus(value(b.delta)) : '',
        b ? observed(b) : '',
        a.docs,
        b ? b.docs : '',
        left(a),
        b ? left(b) : '',
        t.unit || '個',
        ...(details ? [t.done,t.posted] : []),
      ]
    })
}
export function plan(data, month, max = 2000) {
  const { groups } = groupBalances(data, month)
  const pages = []
  let page
  for (const g of groups) {
    const r = g.inventory
    const size = g.legs.length + Number(!!r)
    guard(size <= max, '同じ月・営業所・商品に伝票が集中し、照合上限を超えました。')
    if (!page || page.input.length + size > max) {
      page = { input: [], expected: [] }
      pages.push(page)
    }
    if (r) page.input.push([g.n, 0, r.qty, 0, r.amount ?? 0, Number(r.amount != null)])
    for (const leg of g.legs) page.input.push([g.n, ...leg, 0, 0])
    page.expected.push([
      g.n,
      Number(!!r),
      r?.qty ?? 0,
      g.delta,
      g.docs,
      r?.amount ?? 0,
      Math.abs(r?.amount ?? 0),
      Number(r?.amount != null),
      Number(matched(g)),
      residual(g),
    ])
  }
  return pages
}
export function compare(page, rows) {
  guard(
    Array.isArray(rows) &&
      rows.length === page.expected.length &&
      page.expected.every(
        (r, i) =>
          Array.isArray(rows[i]) && rows[i].length === r.length && r.every((x, j) => x === rows[i][j]),
      ),
    '端末とFabricの計算が一致しません。帳票と結果を確認してください。',
  )
}
export function signSummary(table) {
  const s = { positive: 0, negative: 0, zero: 0, missing: 0 }
  for (const row of table.values()) {
    s[row.qty > 0 ? 'positive' : row.qty < 0 ? 'negative' : 'zero']++
    if (row.amount == null) s.missing++
  }
  return s
}

// The query ends in ORDER BY [k]. Never accept missing, coerced or reordered cells.
export const resultColumns = ['k','seen','qty','delta','docs','amt','gross','priced','hit','remaining']
export function verifyPaste(page, text) {
  guard(text.length <= 500000, '1ファイル分だけ貼り付けてください。')
  const lines = text.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r\n?|\n/)
  const split = lines[0].includes('\t') ? '\t' : ','
  const fields = lines[0].split(split)
  if (fields.length === resultColumns.length &&
      fields.every((v,i) => v === resultColumns[i] || v === '[' + resultColumns[i] + ']')) lines.shift()
  guard(lines.length === page.expected.length, '結果の行数が違います。対象の番号とコピー範囲を確認してください。')
  const rows = lines.map((line) => {
    const cells = line.split(split)
    guard(cells.length === resultColumns.length && cells.every(x => /^-?\d+$/.test(x) && Number.isSafeInteger(Number(x))),
      '結果の10列を整数のままコピーしてください。空欄・桁区切りは使えません。')
    return cells.map(Number)
  })
  compare(page, rows)
  return rows.length
}

// Inspect the existing detailed tuple without changing the persisted review key.
// An absent inventory line is not an observed zero, or proof of a transfer.
export function needsReceipt(row) {
  return row[2] === '移動' && !!row[7] && row[15] > row[16] &&
    Number(row[5]) < 0 && Number(row[5]) === Number(row[6]) && row[9] === '不明'
}

// Only use after compare() has verified every Power BI page. Join the endpoints
// on the client so no additional identifiers are sent to the service.
export function receiptCount(data, month, byGroup) {
  const { movements } = groupBalances(data, month)
  return movements.filter(({t,a,b}) => {
    if (t.kind !== '移動' || !b || t.done <= t.posted) return false
    const source = byGroup.get(a.n), dest = byGroup.get(b.n)
    guard(source && dest, '出庫元または入庫先の照合結果がありません。')
    return source[8] === 1 && source[3] < 0 && dest[1] === 0
  }).length
}
