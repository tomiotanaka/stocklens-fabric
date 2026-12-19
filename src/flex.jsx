import React,{useMemo,useState} from 'react'
import {ArrowRight,Database,FileSpreadsheet,ListOrdered} from 'lucide-react'
import {flexPlan,flexHash,sameResult} from './flexLogic'
import {WorkFive} from './five.jsx'
import {FabricRoute} from './fabricRoute'
import {server} from './data'
import {Verdict} from './reviewPanel'
import {needsReceipt} from './reconcile'
import {FieldCSV,History} from './field.jsx'
import {states} from './reviews'
import verified from './flexRecord.json'
import './flex.css'

const weights=['未計上の件数順','対策後も差異あり','原票待ち','原因確認・未対応']
const status=['翌月待ち','翌月の明細不足','翌月差異なし','翌月も差異あり']
export function Flex({data,marks,company,update}){
 const result=useMemo(()=>{
  try{return flexPlan(data,marks,company)}catch(e){return {error:e.message}}
 },[data,marks,company])
 const [pick,select]=useState(''),[limit,more]=useState(5)
 if(result.error)return <p className="imNotice">{result.error}</p>
 const {labels,rows,order,names,sites,months,nextMonth}=result
 const ix=Math.max(0,labels.findIndex(x=>x.key===pick))
 const d=labels[ix],r=d.row,x=rows[ix],flag=marks.get(d.key)?.[0]??0
 function save(key,entry){
  const next=new Map(marks)
  if(entry[0])next.set(key,entry)
  else next.delete(key)
  update(next)
 }
 const demo=data.source==='example'&&d.id==='T01'&&d.month==='2026-09'
 return <section className="panel slFlex">
  <div className="flTitle"><h2>伝票から翌月の点検順へ</h2><span>{sites}拠点　{months.length}か月　未計上 {rows.length.toLocaleString('ja-JP')}件</span></div>
  <p>取り込んだ全拠点・全期間が対象です。移動は出庫元と入庫先で同じ月の未計上合計と棚卸差異を比べます。</p>
  <div className="flGrid">
   <div><h3><FileSpreadsheet size={18}/>1　伝票を照合</h3>
    <select aria-label="月次確認する伝票" value={d.key} onChange={e=>select(e.target.value)}>
     {labels.slice(Math.max(0,ix-50),ix+51).map(v=><option key={v.key} value={v.key}>{v.month} · {v.id} · {v.sku} · {v.row[4]} {v.row[7]}</option>)}
    </select>
    {labels.length>51&&<label>伝票番号で移動<input type="search" onChange={e=>{const found=labels.find(v=>v.id===e.target.value);if(found)select(found.key)}}/></label>}
    <p>{names.get(x[2])}　{r[2]}<br/>未計上合計 ／ 棚卸差異</p>
    {[4,7].filter(i=>r[i]).map(i=><div key={i} className="flRow"><span>{r[i]}</span><b>{r[i+1]} ／ {r[i+2]} {r[14]}</b></div>)}
    <strong>{needsReceipt(r)?'追加確認・入庫明細なし':r[0]}</strong>
    {needsReceipt(r)&&<p>出庫側は一致しています。入庫先の棚卸し行と受領記録を確認してください。</p>}
   </div>
   <div><h3><Database size={18}/>2　翌月の差異を確認</h3>
    <p>原票の判定　{states[flag]}</p>
    <strong>{status[x[4]+2]}</strong>
    {demo?<><p>計上漏れを直した想定です。10月は福岡 −1個、大阪 ＋1個が残ります。</p>
     <button className="secondary" onClick={()=>save(d.key,flag===3?[0,0,0]:[3,1,4])}>{flag===3?'未判定に戻す':'対策済みにして比べる'}</button>
     <button className="link" onClick={()=>save(d.key,[2,1,1])}>原因確認・未対応で試す</button></>:<><p>原票を確認して選択してください。明細がなければ判定を保留します。</p><Verdict key={d.key+':'+marks.get(d.key)} d={d} save={save} mark={marks.get(d.key)}/></>}
   </div>
   <div><h3><ListOrdered size={18}/>3　{nextMonth} の点検順</h3>
    <div aria-live="polite">{order.slice(0,limit).map(({k,weight,count},i)=><div className="flItem" key={k}><b>{i+1}　{names.get(k)}</b><span>{weights[weight]} · {count}件</span></div>)}</div>
    {!order.length&&<p>直近3か月に未計上伝票はありません。</p>}
    {order.length>limit&&<button className="link" onClick={()=>more(limit+20)}>続きを表示</button>}
   </div>
  </div>
  <p>直近3か月で未対応、原票待ち、対策後も差異が残る商品の順に優先。同じ条件は未計上の件数順、同数は入力時の商品登録順です。数量の一致だけでは原因を確定できません。</p>
  <History labels={labels} marks={marks} selection={d}/>
  <WorkFive items={order} name={k=>names.get(k)} source="この帳票の判定を使った試算"/>
  <FieldCSV plan={result}/>
  <FabricRoute/>
  <FlexCheck plan={result} sample={data.source==='example'&&['T01','F101'].includes(labels[0]?.id)}/>
 </section>
}

function FlexCheck({plan,sample}){
 const [last,show]=useState(null),[busy,wait]=useState(false)
 async function run(mode){
  wait(true);show(null)
  try{
   const key=await flexHash(plan.input)
   if(mode==='save'){
    const url=URL.createObjectURL(new Blob([plan.input],{type:'application/json'}))
    const a=document.createElement('a');a.href=url;a.download=key+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),2000)
    show({plan,text:'数値ファイルを出力しました。入力識別値 '+key.slice(0,12)})
    return
   }
   let record=verified[key]
   if(server&&mode==='live'){
    const res=await fetch('/api/flex',{method:'POST',headers:{'Content-Type':'text/plain'},body:key})
    if(res.status===409)throw Error('別のOneLake照合が進行中です。完了後にもう一度照合してください。')
    if(!res.ok)throw Error(res.status===401?'先に OneLake に接続してください。':res.status===422?await res.text():'取得できません。設定と接続を確認してください。')
    record=await res.json()
   }
   if(!record)throw Error('この判定の保存記録はありません。初期状態か見本の対策済みで試してください。')
   if(!sameResult(plan.rows,record,key))throw Error('不一致のため結果を採用しません。対象の入力と表を確認してください。')
   show({plan,text:(mode==='live'?'OneLake から取得':'Fabric の保存記録')+' · '+plan.rows.length+'件の照合結果と順位が全件一致'})
  }catch(e){show({plan,text:e.message})}finally{wait(false)}
 }
 return <><div className="flActions">
  {sample&&<button className="secondary" disabled={busy} onClick={()=>run('record')}>Fabric の記録と比べる <ArrowRight size={15}/></button>}
  {server&&<><form action="/connect-delta" method="post" target="_blank" rel="noopener"><button className="link">OneLake に接続</button></form>
   <button className="secondary" disabled={busy} onClick={()=>run('live')}>月次表を直接照合</button></>}
  <span role="status">{busy?'処理中…':last?.plan===plan?last.text:''}</span>
 </div>
 <details><summary>自分の Fabric で再現する</summary>
  <p>数値ファイルに相対月、拠点・商品・伝票行の連番、数量、判定を含みます。社内の許可がある場合だけ専用 Lakehouse に手動で配置してください。ここから自動送信されません。</p>
  <button className="secondary" disabled={busy} onClick={()=>run('save')}>月次用の数値ファイルを保存</button>
  <p>Files/stocklens_flex/incoming にファイル名を変えずに置き、StockLens-Flex を実行。接続版で「月次表を直接照合」を押します。判定を変えた場合は再出力が必要です。最大60か月、数値ファイル4 MBまで。</p>
 </details></>
}
