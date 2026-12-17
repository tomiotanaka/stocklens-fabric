import React, { useState, useEffect, useRef, useMemo } from 'react'
import { CloudCheck, Download } from 'lucide-react'
import { zipSync, strToU8 } from 'fflate'
import { plan, compare } from './reconcile'
import template from '../fabric/StockLens-import.dax?raw'
import { server } from './data'

function download(pages) {
  const parts = {}
  pages.forEach(({ input }, i) => {
    const literal = '{' + input.map((row) => '{' + row.join(',') + '}').join(',') + '}'
    parts['StockLens-' + String(i + 1).padStart(3, '0') + '.dax'] = strToU8(
      template.split('/*ROWS*/')[0] + literal + template.split('/*END*/')[1],
    )
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([zipSync(parts)], { type: 'application/zip' }))
  link.download = 'StockLens-DAX.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
function Run({ data, month }) {
  const [ready, setReady] = useState(false),
    [allowed, setAllowed] = useState(false),
    [busy, start] = useState(false)
  const [progress, note] = useState(''),
    [error, warn] = useState(''),
    [result, finish] = useState(null)
  const active = useRef(null)
  const prepared = useMemo(() => {
    try {
      const pages = plan(data, month)
      return {
        pages,
        count: pages.reduce((n, p) => n + p.expected.length, 0),
        rows: pages.reduce((n, p) => n + p.input.length, 0),
      }
    } catch (e) {
      return { error: e.message }
    }
  }, [data, month])
  useEffect(() => {
    if (!server) return
    let alive = true
    const check = () =>
      fetch('/api/connection', { cache: 'no-store' })
        .then((r) => r.json())
        .then((r) => {
          if (alive) setReady(!!r.ready)
        })
        .catch(() => {
          if (alive) setReady(false)
        })
    check()
    const timer = setInterval(check, 3500)
    return () => {
      alive = false
      clearInterval(timer)
      active.current?.abort()
    }
  }, [])
  if (prepared.error) return <p role="alert">{prepared.error}</p>
  const { pages, count, rows } = prepared
  async function run() {
    if (!server || !ready || busy || !allowed) return
    const request = new AbortController()
    active.current = request
    warn('')
    start(true)
    finish(null)
    let hits = 0,
      remaining = 0,
      docs = 0,
      total = 0,
      money = 0,
      net = 0,
      gross = 0
    try {
      for (const [i, page] of pages.entries()) {
        note('照合中　' + (i + 1) + ' / ' + pages.length)
        const response = await fetch('/api/import-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(page.input),
          signal: request.signal,
        })
        if (!response.ok)
          throw Error(
            response.status === 401
              ? '再接続してください。'
              : response.status === 422
                ? await response.text()
                : 'Power BI の照合に失敗しました。',
          )
        const values = await response.json()
        compare(page, values)
        for (const row of values) {
          if (row[4]) docs++
          hits += row[8]
          if (row[1] && row[4] && row[9]) remaining++
          total += row[1]
          money += row[7]
          net += row[5]
          gross += row[6]
        }
      }
      finish({
        hits,
        remaining,
        docs,
        net,
        gross,
        total,
        complete: total > 0 && total === money && Number.isSafeInteger(gross),
      })
    } catch (e) {
      warn(request.signal.aborted ? '照合を中止しました。' : e.message)
    } finally {
      setAllowed(false)
      start(false)
      note('')
    }
  }
  return (
    <div className="imStack">
      <p>
        <b>{month}・全営業所</b>　{count.toLocaleString()}組 ／ 数値{rows.toLocaleString()}行 ／{' '}
        {pages.length}
        回。月・営業所・商品ごとに端末内で連番を付けます。送るのは番号、入出庫区分、実績・計上・棚卸数量、金額、金額の有無です。名称・商品コード・伝票番号は含みません。数量や金額には業務情報が残ります。
      </p>
      <p>
        Power BI
        の一時表で未計上分を合算し、端末の計算と全組を突き合わせます。モデルへの保存・上書きは行いません。差異ゼロも含む10項目の検算です。小数対応単位の数量は1,000倍した整数、金額は円です。
      </p>
      {server ? (
        <>
          <div className="imActions">
            {ready ? (
              <>
                <strong>Microsoft 接続済み</strong>
                <button
                  disabled={busy}
                  className="link"
                  onClick={async () => {
                    const r = await fetch('/api/disconnect', { method: 'POST' })
                    if (r.ok) {
                      setReady(false)
                      setAllowed(false)
                    }
                  }}
                >
                  照合接続を解除
                </button>
              </>
            ) : (
              <form method="post" action="/connect" target="_blank" rel="noopener">
                <button className="secondary">Microsoft に接続</button>
              </form>
            )}
          </div>
          <label className="imCheck">
            <input
              type="checkbox"
              checked={allowed}
              disabled={busy || !ready}
              onChange={(e) => setAllowed(e.target.checked)}
            />
            この月の全拠点の数値を設定済みのPower BIモデルに送信して照合する
          </label>
          <div className="imActions">
            <button className="primary" disabled={!allowed || busy || !ready} onClick={run}>
              Fabricで照合を実行
            </button>
            {busy && <button onClick={() => active.current?.abort()}>照合を中止</button>}
            <span>{progress}</span>
          </div>
        </>
      ) : (
        <p>
          公開版からの自動送信はありません。接続版の「Microsoft に接続」で実行するか、下のDAXを自分のPower
          BIのDAXクエリビューで実行できます。Microsoftの環境と権限が必要です。
        </p>
      )}
      {result && (
        <div className="imNotice" role="status">
          <h3>Fabricと端末の計算が一致　{count.toLocaleString()}組</h3>
          <p>
            明細 {result.total.toLocaleString()}件　／　
            {result.docs ? (
              <>
                未計上のある組のうち棚卸と合計一致 {result.hits.toLocaleString()} /{' '}
                {result.docs.toLocaleString()}組
              </>
            ) : (
              '未計上の伝票はありません。棚卸し明細を検算しました。'
            )}
          </p>
          {result.docs > 0 && (
            <p>棚卸しと未計上の両方があり、残差のある組　{result.remaining.toLocaleString()}組</p>
          )}
          {result.complete && (
            <p>
              全拠点の差引額 {result.net.toLocaleString()}円　／　絶対差異額 {result.gross.toLocaleString()}円
            </p>
          )}
          {result.docs > 0 && (
            <p>
              計算方法が一致しても、すべての伝票が棚卸し差異と一致するとは限りません。「伝票照合」で両拠点の判定を確認してください。
            </p>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div>
        <button className="secondary" disabled={busy} onClick={() => download(pages)}>
          <Download size={16} />
          照合用DAXを保存
        </button>
      </div>
      <p>
        ZIPには上記の数値が含まれます。社内の規定に従って保管してください。列 k は一時番号、qty
        は棚卸差異、delta は未計上合計、docs は未計上件数、hit は非ゼロの合計一致、remaining は残差です。seen
        が0なら残差は判定対象外です。
      </p>
    </div>
  )
}
export function FabricCheck({ data, month }) {
  const [open, set] = useState(false)
  return (
    <section className="panel imCloud">
      <button className="imCloudButton" aria-expanded={open} onClick={() => set(!open)}>
        <CloudCheck size={19} />
        Fabric照合　{month}・全営業所<span>{open ? '閉じる' : server ? '接続と検算' : 'DAXを作成'}</span>
      </button>
      {open && <Run key={month} {...{ data, month }} />}
    </section>
  )
}
