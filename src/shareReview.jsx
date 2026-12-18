import React, { useState } from 'react'
import { states, reasons, actions } from './reviews'

const empty = [0, 0, 0]
function description([s, r, a]) {
  return s ? [states[s], reasons[r], actions[a]].join(' ／ ') : states[0]
}

function Comparison({ azure, d, month, mark = empty, save }) {
  const [remote, set] = useState(null)
  const [message, show] = useState('')
  const [busy, wait] = useState(false)
  const [confirm, ask] = useState('')
  const same = remote && String(remote[1]) === String(mark)
  const label = [d.id, description(mark), remote?.[0]].join(' ')
  async function request(action) {
    wait(true)
    ask('')
    show('処理中…')
    try {
      if (action === 'disconnect') {
        const res = await fetch('/api/storage-disconnect', { method: 'POST' })
        if (!res.ok) throw Error('接続を解除できません。')
        set(null)
        return show('Azure 共有の接続を解除しました。')
      }
      const body = [month, Number(d.id.slice(1))]
      if (action === 'save') body.push(remote[0], mark)
      const res = await fetch(azure ? '/api/review-blob' : '/api/review-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw Error(await res.text())
      const result = await res.json()
      set(result)
      show(action === 'save' ? '共有先に保存しました。' : '取得しました。端末の判定はそのままです。')
    } catch (e) {
      set(null)
      show(e.message || '通信を確認してください。')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="rvShare">
      {azure ? (
        <>
          <p>
            非公開の Azure Blob に対象の架空伝票の版番号と判定・原因・対策の番号を保存します。Power BI
            の明細は変更しません。
          </p>
          <div className="rvTools">
            <form method="post" action="/connect-storage" target="_blank" rel="noopener">
              <button disabled={busy}>Azure 共有に接続</button>
            </form>
            <button disabled={busy} onClick={() => request('disconnect')}>
              共有の接続を解除
            </button>
          </div>
        </>
      ) : (
        <p>
          このPCの別のブラウザでも同じ架空伝票を開いて試せます。判定はこのPCの検証用データベースに残ります。他のPCには届きません。
        </p>
      )}
      <p>
        <b>
          {d.id}　{d.row[4]}
          {d.row[7] && ' → ' + d.row[7]}
        </b>
      </p>
      <p>端末の判定　{description(mark)}</p>
      {remote && (
        <p>
          <b>共有先　{remote[0] ? '第' + remote[0] + '版' : '未登録'}</b>　{description(remote[1])}
        </p>
      )}
      <div className="rvTools">
        <button disabled={busy} onClick={() => request('read')}>
          共有結果を取得
        </button>
        {remote && !same && (
          <>
            {!!remote[0] && (
              <button
                disabled={busy}
                onClick={() => {
                  save(d.key, remote[1])
                  ask('')
                  show('共有結果を端末に反映しました。下の「全拠点の優先度を検算」から再計算できます。')
                }}
              >
                {remote[1][0] ? '共有結果を端末に反映' : '共有に合わせて端末の判定を解除'}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => (remote[0] && confirm !== label ? ask(label) : request('save'))}
            >
              {confirm === label ? '変更を確定' : mark[0] ? '端末の判定を共有' : '共有先の判定を解除'}
            </button>
          </>
        )}
      </div>
      {confirm === label && (
        <p>
          共有先の第{remote[0]}版を「{description(mark)}」に変更します。原票と照らし合わせてください。
          <button onClick={() => ask('')}>やめる</button>
        </p>
      )}
      <p role="status">
        {message} {same && '取得した判定と端末の判定は一致しています。'}
      </p>
    </div>
  )
}

export function ShareReview(props) {
  const [configured, configure] = useState(null)
  const [azure, choose] = useState(false)
  async function open(e) {
    if (!e.currentTarget.open || configured !== null) return
    try {
      const r = await fetch('/api/review-config')
      const { configured } = await r.json()
      configure(!!configured)
      choose(!!configured)
    } catch {
      configure(false)
    }
  }
  return (
    <details onToggle={open}>
      <summary>営業所間で判定を共有する（架空伝票）</summary>
      {configured === false && <p>Azure は未設定です。今はこのPCだけで試せます。</p>}
      {configured && (
        <label>
          共有先
          <select value={azure ? 'azure' : 'lab'} onChange={(e) => choose(e.target.value === 'azure')}>
            <option value="azure">Azure ／ 営業所間の検証</option>
            <option value="lab">このPCだけで練習</option>
          </select>
        </label>
      )}
      {configured !== null && <Comparison key={String(azure) + props.d.key} {...props} azure={azure} />}
    </details>
  )
}
