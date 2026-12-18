import React,{useState} from 'react'
import {Database,GitBranch,ListChecks} from 'lucide-react'
import {FabricRoute} from './fabricRoute'
import {server} from './data'
import {checkRebuild} from './rebuildLogic'

const steps=[
 [Database,'初期集計','StockLens-Lab','3本とも同じ Lakehouse を既定にする','初期3ファイルを置き、Lab を実行。4表を確認してセッションを停止する'],
 [GitBranch,'月次追加','AppendMonth','9月・10月の各フォルダに明細と伝票を置き、最後に READY を置く','StockLens-Cycle を指定し、緑の「成功」から次へ結ぶ'],
 [ListChecks,'翌月の点検順','RankNext','架空の判定6操作を用意し、StockLens-Priority を指定する','再試行を固定90秒、最大2回に設定。検証と保存の後、1回実行する']
]
export function Rebuild(){
 const [checked,set]=useState([]),[result,show]=useState(null),[busy,wait]=useState(false)
 async function compare(){
  if(!server||busy)return
  wait(true);show(null)
  try{
   const read=async url=>{
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(!r.ok)throw Error(r.status===401?'先に OneLake に接続してください。':'取得できません。接続先、権限、処理の完了を確認してください。')
    return r.json()
   }
   const totals=checkRebuild(await read('/api/delta'),await read('/api/cycle'))
   show({ok:true,message:'OneLake 取得時点で全件一致　'+totals.map((n,i)=>n.toLocaleString('ja-JP')+['行','枚','操作','品'][i]).join(' ／ ')})
  }catch(e){show({message:e instanceof SyntaxError?'取得形式を確認してください。':e.message})}
  finally{wait(false)}
 }
 return <section className="panel replay">
  <div className="cyRow"><h2>Fabric で月次更新を再現する</h2><strong aria-live="polite">手順の確認　{checked.length} / 6</strong></div>
  <p>空の検証環境で始めます。チェックは手元のメモです。画面を離れると消えます。</p>
  <FabricRoute/>
  <div className="reSteps">{steps.map(([Icon,title,name,...items],i)=>
   <div key={name}><b><Icon size={18}/>0{i+1}　{title}</b><h3>{name}</h3>
   {items.map(text=><label key={text}><input type="checkbox" checked={checked.includes(text)} onChange={e=>set(e.target.checked?[...checked,text]:checked.filter(t=>t!==text))}/>{text}</label>)}
   {i<2&&<span>{i?'成功時のみ':'初回のみ'} →</span>}</div>)}</div>
  <div className="reRecord"><h3>別ワークスペースでの再現記録</h3>
  <p>同じアカウントの試用容量で、公開コードから架空の300万明細を再生成。元の出力と照合しました。</p>
  <dl>{[['初期4表','6,265行'],['6〜10月の未計上','826枚'],['判定履歴','6操作'],['11月の順位','135品']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </div>
  {server?<><div className="cyButtons">
   <form method="post" action="/connect-delta" target="_blank" rel="noopener"><button disabled={busy}>OneLake に接続</button></form>
   <button onClick={compare} disabled={busy}>{busy?'照合中…':'接続先と全件照合'}</button></div>
   <p role="status" className={result?.ok?'reOk':''}>{result?.message}</p></>:<p>公開デモでは保存済みの結果を表示します。自分の OneLake との照合には接続版を使います。</p>}
  <details><summary>結果が合わないとき</summary><p>更新の成功だけで判断せず、最新月が10月、月次表が v4 まであるかを確認します。順位だけが遅れていれば RankNext の再試行を待ちます。重複実行は避けてください。</p></details>
 </section>
}
