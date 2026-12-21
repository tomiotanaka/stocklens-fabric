import React, { useMemo, useState } from 'react'
import { states, actions, reasons, mergeReviews, packReviews, queue } from './reviews'
import { checkRows, sampleRows } from './reviewDemo'
import { server, label, catalog, units, latest, offices } from './data'
import { rankAt } from './forecast'
import {needsReceipt} from './reconcile'
import stats from './reviewStats.json'
import control from './controlStats.json'
import { ShareReview } from './shareReview'
import { ShareExample } from './shareExample'
import './review.css'

function Evidence() {
  const { scores, matrix, groups } = stats
  return (
    <details className="rvProof">
      <summary>数量一致はどこまで信じられる？　検証結果</summary>
      <p>
        架空の未計上伝票 {control.active.toLocaleString()}件で、同月の一致は <b>{control.actual}件</b>
        。棚卸しだけを1〜59か月ずらすと {Math.min(...control.controls)}〜{Math.max(...control.controls)}
        件（中央値 {control.median}件）。一致だけでは原因を判定できません。
      </p>
      <h4>正解を設定した移動8例（原因あり4例）</h4>
      {matrix.map(({ tp, fp, fn }, i) => (
        <div className="rvLine" key={i}>
          <b>{['出庫側だけ', '両側の合計', '両側で各1枚', '両側＋入庫明細なし'][i]}</b>
          <span>
            正検出 {tp}　誤検出 {fp}　見逃し {fn}
          </span>
          <span>
            適合率 {Math.round((tp / (tp + fp)) * 100)}%　再現率 {tp * 25}%
          </span>
        </div>
      ))}
      <p>
        取消伝票と無関係な過不足が重なると、両側が合っても誤検出します。8例は境界条件の試験で、現場の精度推定には使えません。
      </p>
      <h4>別の合成月で移動1,000件を再試験</h4>
      <p>
        約2割を実際の移動、残りを取消と仮定。別の数え間違いや入庫側の欠測も加えています。設定に依存する参考値です。
      </p>
      {stats.holdout.map(({ tp, fp, fn }, i) => (
        <div key={i} className="rvLine">
          <b>{['出庫側だけ', '両側の合計', '両側で各1枚', '両側＋入庫明細なし'][i]}</b>
          <span>
            正検出 {tp}　誤検出 {fp}　見逃し {fn}
          </span>
          <span>
            適合率 {((100 * tp) / (tp + fp)).toFixed(1)}%　再現率 {((100 * tp) / (tp + fn)).toFixed(1)}%
          </span>
        </div>
      ))}
      <h4>同じ36,000枠で翌月の差異を発見した数</h4>
      {Object.entries(scores).map(([key, n], j) => (
        <div className="rvLine" key={key}>
          <span>
            {['前月の絶対差異額', '全期間の発生回数', '全期間 ＋ 両端・単独', '全期間 ＋ 模擬の確認結果'][j]}
          </span>
          <b>{n.toLocaleString()}件</b>
        </div>
      ))}
      <p>
        100拠点 × 12か月 ×
        30品。追加対象は元の30品に含まれ、順序だけが変わり得ます。模擬判定は仕込んだ移動の確認のみ。的中数の改善は未確認です。
      </p>
      <h4>朝の5品で変わる、見つけやすい差異</h4>
      <p>別の合成実験600組で、継続確率を50%と仮定。判定を優先すると継続差異の発見は722件増え、その他は658件減りました。合計の増減は条件によって逆転します。</p>
      <p><a href="https://stocklens-fabric-demo.rinenqa.workers.dev/inspection/" target="_blank" rel="noopener noreferrer">点検する品数と継続確率を変えて比較する ↗</a></p>
      {groups
        .filter((g) => g.delta < 0)
        .map((g) => (
          <p key={g.key}>
            {g.key === 'base' ? '直近12か月' : '直近3か月を加重'}を自動選択した{g.sites}
            拠点は、全期間と入れ替わった{g.changed.toLocaleString()}枠で {g.baseline} → {g.selected}件（
            {g.delta}件）。
          </p>
        ))}
    </details>
  )
}
function Recheck({ month, all, marks }) {
  const [result, show] = useState(''),
    [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    show('再計算しています…')
    try {
      const expected = checkRows(all, marks)
      const res = await fetch('/api/review-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([month, expected.filter((r) => r[6]).map((r) => [r[0], r[6]])]),
      })
      if (!res.ok) throw Error(await res.text())
      if (JSON.stringify(await res.json()) !== JSON.stringify(expected))
        throw Error('計算が異なります。接続先のデータと対象月を確認してください。')
      show(
        'Fabricと一致 ・ 全拠点 ' +
          expected.length +
          '伝票 × 8項目 ／ 判定済み ' +
          expected.filter((r) => r[6]).length +
          '件',
      )
    } catch (e) {
      show(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <details>
      <summary>接続版で全拠点の優先度を検算</summary>
      <p>
        実験用モデル専用。対象月と架空伝票の番号・判定番号だけをPower
        BIに送り、DAXで再計算します。書き込みはありません。
      </p>
      <div className="rvTools">
        <form method="post" action="/connect" target="_blank" rel="noopener">
          <button>Microsoft に接続</button>
        </form>
        <button disabled={busy} onClick={run}>
          Fabricで優先度を再計算
        </button>
      </div>
      <p role="status">{result}</p>
    </details>
  )
}
export function Verdict({ d, mark, save }) {
  const [s, r, a] = mark ?? [0, 0, 0]
  const [status, set] = useState(s),
    [why, cause] = useState(r),
    [act, action] = useState(a)
  const opts = (list) =>
    list.map((v, i) => (
      <option key={i} value={i}>
        {v}
      </option>
    ))
  return (
    <div className="rvForm">
      <label>
        原票の確認結果
        <select
          value={status}
          onChange={(e) => {
            const n = +e.target.value
            set(n)
            cause(0)
            action([0, 0, 1, 4, 5][n])
          }}
        >
          {opts(states)}
        </select>
      </label>
      {[2, 3].includes(status) && (
        <label>
          確認した原因
          <select value={why} onChange={(e) => cause(+e.target.value)}>
            {opts(reasons)}
          </select>
        </label>
      )}
      {status > 0 && status !== 4 && (
        <label>
          次の対応
          <select value={act} onChange={(e) => action(+e.target.value)}>
            {opts(actions.slice(0, 5))}
          </select>
        </label>
      )}
      <button
        disabled={([2, 3].includes(status) && !why) || (!status && !s)}
        onClick={() => save(d.key, [status, why, act])}
      >
        {status ? '判定を反映' : '判定を解除'}
      </button>
    </div>
  )
}
export function ReviewPanel({ all, rows, marks, update, month, demo = false, follow, keep }) {
  const [pick, select] = useState(''),
    [msg, tell] = useState('')
  const d = rows.find((x) => x.key === pick) ?? (demo ? rows.find((x) => x.signal === '両端・単独') : null) ?? rows[0]
  if (!d) return null
  const r = d.row,
    done = all.filter((x) => marks.has(x.key))
  const side = (i) => r[i] + '　未計上合計 ' + r[i + 1] + ' ／ 棚卸 ' + r[i + 2] + (r[i+2]==='不明'?'':r[14])
  function save(key, v) {
    const next = new Map(marks)
    if (v[0]) next.set(key, v)
    else next.delete(key)
    tell(update(next) || '反映しました。未対応と原票待ちは翌月の点検で優先します。')
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([packReviews(all, marks)], { type: 'application/json' }))
    a.download = 'StockLens-reviews-' + month + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  async function read(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > 16777216) throw Error('ファイルが16MBを超えています')
      const next = mergeReviews(await f.text(), all, marks)
      tell(update(next) || '確認結果を統合しました')
    } catch (err) {
      tell(err instanceof SyntaxError ? '確認ファイルを選んでください' : err.message)
    }
  }
  const packed = packReviews(all, marks)
  return (
    <section className="rvBox">
      <div className="rvLine">
        <h3>原票確認と引き継ぎ</h3>
        <b>
          全拠点　判定済み {done.length} / {all.length}
        </b>
      </div>
      <label>
        対象の伝票
        <select
          aria-label="確認する伝票"
          value={d.key}
          onChange={(e) => {
            select(e.target.value)
            tell('')
          }}
        >
          {rows.map((x) => (
            <option key={x.key} value={x.key}>
              {marks.has(x.key) ? '✓ ' : ''}
              {x.id} ｜ {x.product ?? x.sku} ｜ {x.row[4]}
            </option>
          ))}
        </select>
      </label>
      <div className="rvEvidence">
        <b>
          {!demo && needsReceipt(r)?'追加確認・入庫明細なし':d.signal}　·　{r[2]}
        </b>
        <span>{side(4)}</span>
        {r[7] && <span>{side(7)}</span>}
      </div>
      <p>
        {d.signal === '売上の再確認' ? '実績と計上は一致しています。注文書と出荷記録で、数量と荷姿を確認してください。' : !demo && needsReceipt(r) ? '出庫側の合計は一致。入庫先の棚卸し明細と受領記録を確認してください。移動や計上漏れは未確定です。' : d.signal === '両端・単独'
          ? '出庫・入庫の未計上が各1枚。両拠点の受領記録と取消の有無を確認してください。'
          : '数量だけで判断せず、元の伝票・実績・締め時刻を確認してください。'}
      </p>
      <Verdict key={d.key + ':' + marks.get(d.key)} d={d} mark={marks.get(d.key)} save={save} />
      <p role="status">{msg}</p>
      {demo && !server && d.id === 'T72012' && <ShareExample />}
      {demo && server && <ShareReview d={d} month={month} mark={marks.get(d.key)} save={save} />}
      {!!done.length && (
        <details open>
          <summary>全拠点の対応一覧（{done.length}件）</summary>
          <div className="rvScroll">
            {done.map((x) => {
              const [s, c, a] = marks.get(x.key)
              return (
                <div className="rvLine" key={x.key}>
                  <b>
                    {x.id}　{x.row[4]} {x.row[7] && '→ ' + x.row[7]}
                  </b>
                  <span>
                    {states[s]} ／ {reasons[c]} ／ {actions[a]}
                  </span>
                  {follow && <span>{follow(x)}</span>}
                </div>
              )
            })}
          </div>
        </details>
      )}
      <details>
        <summary>営業所の確認ファイルをまとめる</summary>
        <p>
          全拠点の同じ月・同じ帳票を使用。伝票番号・拠点・商品・数量・判定を含む平文JSONです。社内で許可された場所だけで共有してください。競合時は全件取り込みを止めます。
        </p>
        <div className="rvTools">
          <button disabled={!done.length} onClick={download}>
            確認ファイルを保存
          </button>
          <label>
            他の判定を統合
            <input type="file" accept=".json" onChange={read} />
          </label>
        </div>
      </details>
      <p>
        {demo
          ? '架空の判定をこのブラウザに保存します。'
          : keep ? '判定は明細と一緒にこのブラウザに保存されます。' : '判定はこの画面のメモリのみ。データを消去する前に確認ファイルを保存してください。'}{' '}
        自動同期・帳簿の変更はありません。
      </p>
      {demo && <Evidence />}
      {demo && server && <Recheck key={packed} month={month} all={all} marks={marks} />}
    </section>
  )
}
function demoState(m, b) {
  const all = sampleRows(m),
    rows = all.filter((d) => b < 0 || b === d.b || b === d.to)
  const key = 'sl:review:v1:' + m
  let values = new Map()
  try {
    const old = localStorage.getItem(key)
    if (old) values = mergeReviews(old, all, values)
  } catch {}
  return { all, rows, key, values }
}
function Queue({ marks, rows, m, b }) {
  const base = useMemo(() => rankAt(m, b).choices.long.map((d) => d.i), [m, b])
  const list = queue(base, rows, marks),
    forced = list.filter((x) => x.doc)
  return (
    <details className="rvQueue" open={!!forced.length}>
      <summary>
        {label(m + 1)}の確認順　優先 {forced.length}品 ／ {list.length}品
      </summary>
      <p>
        原因確認・未対応 → 原票待ち →
        全期間の発生回数。同順位は伝票番号順で最大3品を先頭に配置。対策済み・関連なしは加点しません。予測値は元のままです。
      </p>
      <ol>
        {list.map(({ sku, doc }) => (
          <li key={sku}>
            {catalog[sku].name}{' '}
            {doc && (
              <b>
                {doc.id} · {states[marks.get(doc.key)[0]]}
              </b>
            )}
          </li>
        ))}
      </ol>
    </details>
  )
}
export function DemoReview({ m, b, forecast = false, results }) {
  const { rows, all, key, values } = useMemo(() => demoState(m, b), [m, b])
  const [marks, set] = useState(values)
  function update(next) {
    set(next)
    try {
      if (next.size) localStorage.setItem(key, packReviews(all, next))
      else localStorage.removeItem(key)
    } catch {
      return 'この端末に保存できません。確認ファイルを保存してください。'
    }
  }
  const follow = (x) =>
    m >= latest
      ? '翌月未集計'
      : label(m + 1) +
        'の同一商品差異　' +
        [x.b, x.to]
          .filter((t) => t >= 0)
          .map((t) => offices[t] + ' ' + units(x.sku, t, m + 1) + '個')
          .join(' ／ ')
  const ids = results && new Set(results.map((d) => d.id))
  const visible = ids ? rows.filter((d) => ids.has(d.id)) : rows
  if (!rows.length || (forecast && !rows.some((x) => marks.has(x.key)))) return null
  return (
    <>
      {!forecast && <ReviewPanel {...{ all, rows: visible, marks, update, month: m, follow }} demo />}
      <Queue {...{ marks, rows, m, b }} />
    </>
  )
}
