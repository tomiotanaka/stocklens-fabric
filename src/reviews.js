// Review status only changes the inspection queue. It never changes a balance or a forecast.
export const states = ['未判定', '原票待ち', '原因確認・未対応', '対策済み', '関連なし']
export const reasons = ['未確定', '計上漏れ', '締め時刻のずれ', '入力数量の誤り', 'その他']
export const actions = [
  '原票を照合',
  '計上を依頼',
  '締め時刻を統一',
  '入力手順を見直す',
  '翌月に再確認',
  '対応不要',
]
export function confidence(row) {
  return row[0] === '数量一致' && row[7] && row[10] === 1 && row[11] === 1
    ? '両端・単独'
    : row[0].includes('一致')
      ? '一致のみ'
      : '未照合・不一致'
}
export function reviewRows(scope, month, rows, flagged = new Set()) {
  return rows
    .filter((r) => r[0] !== '計上済み' || flagged.has(r))
    .map((r) => ({
      key: JSON.stringify([scope, month, ...r]),
      sku: r[3],
      id: r[1],
      row: r,
      signal: r[0] === '計上済み' ? '売上の再確認' : confidence(r),
    }))
}
export function mergeReviews(text, rows, current) {
  const parsed = JSON.parse(text),
    known = new Set(rows.map((d) => d.key))
  if (parsed?.version !== 1 || !Array.isArray(parsed.entries) || !parsed.entries.length)
    throw Error('確認ファイルの形式を確認してください')
  const out = new Map(current)
  for (const entry of parsed.entries) {
    if (!Array.isArray(entry) || entry.length !== 4 || !known.has(entry[0]))
      throw Error('対象月か伝票の内容が異なります。全拠点で同じ帳票を開いてください')
    const [key, s, r, a] = entry
    if (
      ![s, r, a].every(Number.isInteger) ||
      !s ||
      !states[s] ||
      !reasons[r] ||
      !actions[a] ||
      ([2, 3].includes(s) && !r) ||
      ([1, 4].includes(s) && r) ||
      (s === 4) !== (a === 5)
    )
      throw Error('判定・原因・対策が不正です')
    if (out.has(key) && String(out.get(key)) !== String([s, r, a]))
      throw Error('判定が競合しています。原票を確認してから手動で統一してください')
    out.set(key, [s, r, a])
  }
  return out
}
export function packReviews(rows, marks) {
  return JSON.stringify({
    version: 1,
    entries: rows.filter((d) => marks.has(d.key)).map((d) => [d.key, ...marks.get(d.key)]),
  })
}
export function priority(status, signal) {
  return status === 2 ? 3 : status === 1 ? 2 : status === 0 && signal === '両端・単独' ? 1 : 0
}
export function queue(base, docs, marks, automatic = false) {
  const ranked = docs
    .map((d) => ({ ...d, weight: priority(marks.get(d.key)?.[0] ?? 0, d.signal) }))
    .filter((d) => d.weight >= (automatic ? 1 : 2))
    .sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id, 'ja'))
  const forced = new Map()
  for (const d of ranked) {
    if (!forced.has(d.sku)) forced.set(d.sku, d)
    if (forced.size === 3) break
  }
  return [...new Set([...forced.keys(), ...base])].slice(0, 30).map((sku) => ({ sku, doc: forced.get(sku) }))
}
