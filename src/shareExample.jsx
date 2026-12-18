import React, { useState } from 'react'

// Fixed synthetic transfer. No browser storage, account or actual review is touched.
export function ShareExample() {
  const [version, commit] = useState(0)
  const [seen, refresh] = useState(0)
  const [conflict, warn] = useState(false)
  const [accepted, accept] = useState(false)
  const saved = version > 0
  function saveOsaka() {
    if (version !== seen) warn(true)
  }
  function reset() {
    commit(0)
    refresh(0)
    warn(false)
    accept(false)
  }
  return (
    <details className="rvExample">
      <summary>福岡と大阪の同時更新を試す</summary>
      <p>架空伝票 T72012 の練習です。画面内だけで再現し、入力中の判定は変更しません。</p>
      <div className="rvOffices">
        <div>
          <b>福岡　出庫 −11個</b>
          <p>計上漏れを確認</p>
          <button disabled={saved} onClick={() => commit(1)}>
            {saved ? '第1版を保存済み' : '福岡の判定を保存'}
          </button>
        </div>
        <div>
          <b>大阪　入庫 ＋11個</b>
          <p>{accepted ? '計上漏れを反映済み' : '原票待ちを入力中'}</p>
          {seen ? (
            <button disabled={accepted} onClick={() => accept(true)}>
              {accepted ? '両拠点で一致' : '照合して計上漏れを採用'}
            </button>
          ) : conflict ? (
            <button onClick={() => refresh(version)}>最新の判定を取得</button>
          ) : (
            <button disabled={!saved} onClick={saveOsaka}>
              大阪の判定を保存
            </button>
          )}
        </div>
      </div>
      <p role="status">
        {accepted
          ? '両拠点の判定が一致しました。翌月の点検では片栗粉を優先します。'
          : seen
            ? '福岡の第1版は「計上漏れ」です。大阪の原票と照合してから採用します。'
            : conflict
              ? '更新が競合しました。福岡の判定は上書きせず、大阪の入力も残します。'
              : saved
                ? '大阪の画面は更新前のままです。大阪からも保存を試してください。'
                : 'まず福岡の担当者として、判定を保存してください。'}
      </p>
      <div className="rvLine">
        <button disabled={!saved} onClick={reset}>
          練習をやり直す
        </button>
        <a
          href="https://github.com/tomiotanaka/stocklens-fabric/blob/main/docs/REVIEWS.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          接続版の手順と実測結果 ↗
        </a>
      </div>
      <p>
        接続版では非公開のAzure Blobに保存。1台のMacで2つのブラウザを使い、競合防止とPower
        BIでの171伝票×8項目の一致を確認しました。
      </p>
    </details>
  )
}
