import React,{useState} from 'react'
import {CheckCircle2,Database,RefreshCw} from 'lucide-react'
import {server,catalog,offices,label,num,yen} from './data'
import recording from './deltaRecord.json'
import './delta.css'

const methods={base:'履歴順',review:'判定優先',evidence:'両端一致',manual:'上限なし',shuffled:'判定入替'}
const names={monthly:'営業所別月次',top30:'全国TOP30',controls:'月別の対照',scores:'点検順の比較'}

function Field({name,choices,value,set}){
 return <label>{name}<select aria-label={name} value={value} onChange={e=>set(Number(e.target.value))}>
 {choices.map(([n,text])=><option key={n} value={n}>{text}</option>)}</select></label>
}
function Inspection({scores}){
 const [rate,prob]=useState(50),[k,limit]=useState(5)
 const selected=scores.filter(r=>r[0]===rate&&r[2]===k)
 const base=selected.find(r=>r[1]==='base'), review=selected.find(r=>r[1]==='review')
 const diff=review[4]-base[4]
 return <section className="panel"><h3>翌月、どの伝票を先に確認する？</h3>
 <p>別実験の架空600組。2拠点で同じ移動を見つけても、伝票は1枚と数えます。</p>
 <div className="dlFields">
 <Field name="継続確率" choices={[0,25,50,75,100].map(i=>[i,i+'%'])} value={rate} set={prob}/>
 <Field name="各拠点の点検枠" choices={[1,3,5,10,15,20,30].map(i=>[i,i+'品'])} value={k} set={limit}/>
 </div>
 <div className="dlPair"><div>履歴順<strong>{num(base[15])}枚</strong></div><div>判定優先<strong>{num(review[15])}枚</strong></div></div>
 <p>通常の差異も含む拠点別の発見数は、判定優先で <b>{diff===0?'同じ':num(Math.abs(diff))+'件'+(diff>0?'増':'減')}</b>。実際の原因確定数や削減額とは異なります。</p>
 <details><summary>5方式の内訳</summary>{selected.map(r=><div className="dlLine" key={r[1]}><b>{methods[r[1]]}</b><span>伝票 {num(r[15])}枚 · 発見 {num(r[4])}件</span></div>)}</details></section>
}
function Offsets({controls}){
 const [lag,change]=useState(15)
 const n=controls[0][1], counts=controls.slice(1).map(r=>r[1]).sort((a,b)=>a-b)
 return <section className="panel"><h3>数量が合えば、原因は確定？</h3>
 <p>未計上分のある{num(controls[0][2])}枚の伝票を固定し、棚卸月をずらして数量を照合しました。</p>
 <div className="dlFields"><Field name="棚卸月のずれ" choices={controls.slice(1).map(r=>[r[0],r[0]+'か月'])} value={lag} set={change}/></div>
 <div className="dlPair"><div>同じ月<strong>{n}件</strong></div><div>{lag}か月後<strong>{controls[lag][1]}件</strong></div></div>
 <p>月をずらしても{counts[0]}〜{counts.at(-1)}件が一致しました。中央値は{counts[29]}件です。数量の一致は原票を調べる手がかりです。</p>
 </section>
}
export function Delta({live,setLive,detail,open}){
 const [busy,lock]=useState(false),[notice,say]=useState(''),[b,office]=useState(0),[m,month]=useState(59)
 const data=live||recording
 const {monthly,controls,scores,top30}=data.tables
 const row=monthly[100*m+b]
 async function read(disconnect=false){
  lock(true);say('')
  try{
   const r=await fetch(disconnect?'/api/delta-disconnect':'/api/delta',{method:'POST',cache:'no-store'})
   if(!r.ok){say((await r.text())+' 表示は変更していません。');return}
   if(disconnect){setLive(null);say('切断しました。検証記録を表示しています。');return}
   const next=await r.json()
   if(next.version!==0||Object.keys(names).some(k=>next.hashes[k]!==recording.hashes[k]||next.tables[k].length!==recording.tables[k].length))throw Error()
   setLive(next);say('4表すべての検算に合格しました。')
  }catch{say('受信を完了できませんでした。表示は変更していません。')}
  finally{lock(false)}
 }
 return <div className="dl">
 <section className="panel dlHead"><div className="dlRow"><h2><Database size={21}/>OneLake の検算結果</h2><b className="dlStatus"><CheckCircle2 size={16}/>{live?'直接取得済み':'取得記録'} · 4表一致</b></div>
 <p>{live?'この画面で取得した架空データです。':server?'検証記録を表示中です。本人のアカウントで接続し、更新してください。':'公開デモでは、Fabricから取得・検算した架空データを再生します。外部接続はありません。'}</p>
 {server&&<div className="dlRow dlActions"><form method="post" action="/connect-delta" target="_blank" rel="noopener">
 <button className="primary" disabled={busy}>OneLake に接続</button></form>
 <button className="link" disabled={busy} onClick={()=>read()}><RefreshCw size={15}/>{busy?'処理中…':'4表を更新'}</button>
 <button className="link" disabled={busy} onClick={()=>read(true)}>接続を解除</button></div>}
 <div role="status">{notice}</div>
 <details><summary>取得日時と検算の根拠</summary>
 <p>取得 {new Date(data.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}（日本時間） · {num(data.elapsedMs)} ms · Delta v{data.version} · SHA-256の先頭16桁</p>
 {Object.entries(names).map(([key,n])=><div key={key} className="dlLine"><span>{n} · {num(data.tables[key].length)}行</span><code>{data.hashes[key].slice(0,16)}</code></div>)}
 <p>各表の初版で有効なParquetを取得。月次・順位・照合数・採点結果を別系統の検算値と比較します。金額の絶対値は損失額を示すものではありません。</p></details></section>
 <section className="panel"><div className="dlRow"><h3>営業所の棚卸し</h3>
 <div className="dlFields"><Field name="営業所を選択" value={b} set={office} choices={offices.map((name,i)=>[i,name])}/>
 <Field name="棚卸月" value={m} set={month} choices={Array.from({length:60},(_,i)=>[59-i,label(59-i)])}/></div></div>
 <div className="dlMetrics"><div>差異品目<strong>{num(row[3])} / {num(row[2])}品</strong></div><div>差引額<strong>{yen(row[4])}</strong></div><div>商品別の絶対差異額<strong>{num(row[5])}円</strong></div></div>
 {m>=37&&<button className="link" onClick={()=>open(b,m)}>この営業所と月をダッシュボードで詳しく見る →</button>}</section>
 <div className="dlGrid"><Offsets controls={controls}/><Inspection scores={scores}/></div>
 <section className="panel"><h3>全国TOP30 · {label(48)}〜{label(59)}</h3><p>全100営業所で相殺後も差異が残った営業所・月の数。商品名から詳細を開けます。</p>
 {top30.map(([i,n,sites,months],pos)=><div className="dlLine" key={i}><button className="link" onClick={()=>detail(i,-1)}>{pos+1}. {catalog[i].name}</button><span>{num(n)}回 · {sites}拠点 · {months}か月</span></div>)}</section></div>
}
