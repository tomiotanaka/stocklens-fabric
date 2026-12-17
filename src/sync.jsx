import React,{useEffect,useState} from 'react'
import {Cloud,RefreshCw} from 'lucide-react'
import {originData,server} from './data'
export function rememberFilters(state){
 if(server)sessionStorage.setItem('stocklens-restore',JSON.stringify(state))
}
export const previous=server?JSON.parse(sessionStorage.getItem('stocklens-restore')||'{}'):{}
if(server)sessionStorage.removeItem('stocklens-restore')
export function Sync({remember}){
 const latest=React.useRef(remember)
 latest.current=remember
 const [state,set]=useState({})
 useEffect(()=>{
  if(!server)return
  let alive=true,timer
  async function poll(){
   try{
    const res=await fetch('/api/status',{cache:'no-store'})
    if(!res.ok)throw Error()
    const next=await res.json()
    if(!alive)return
    set(next)
    if(next.busy)timer=setTimeout(poll,1700)
    else if(next.available&&!next.error&&(!originData||next.at&&next.at!==originData.at||next.analysisAt&&next.analysisAt!==originData.audit?.at)) {latest.current();location.reload()}
   }catch{if(alive)set({error:'更新サーバーに接続できません'})}
  }
  poll()
  return ()=>{alive=false;clearTimeout(timer)}
 },[])
 const stamp=originData&&new Date(originData.at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
 return <div className="sync"><Cloud size={17}/><span>{originData?'Fabric  ·  '+originData.lines.toLocaleString('ja-JP')+'明細　'+stamp+' 取得':server?'ローカルの架空データ':'架空データ · Fabric実測記録'}</span>
 {!server&&import.meta.env.MODE==='publicdemo'&&location.protocol==='https:'&&<a className="sourceDownload" href="./StockLens-source.zip" download>ソースと再現手順</a>}
 {server&&<form method="post" action="/sync" onSubmit={remember}><button className="link" disabled={state.busy}><RefreshCw size={14}/>{state.busy?state.message:'Fabricから更新'}</button></form>}
 {server&&originData&&<form method="post" action="/analysis" onSubmit={remember}><button className="link" disabled={state.busy}>Fabricで再分析</button></form>}
 {server&&originData&&<details className="runOptions"><summary>実行方法</summary>
 <p>同じモデルの明細と伝票を毎回照合します。明細とルールが同じ場合は検算済みの過去23か月の成績を再利用します。</p>
 <form method="post" action="/full-analysis" onSubmit={remember}><button className="link" disabled={state.busy}>全期間を再計算</button></form>
 <p>全期間を選ぶと24か月分の予測成績も再計算します。接続には「明細」「伝票」の2表が必要です。アプリは読み取り専用です。</p></details>}
 {state.error&&<span role="alert">{state.error}。表示中のデータを維持しています。</span>}</div>
}
