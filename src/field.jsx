import React,{useEffect,useMemo,useRef,useState} from 'react'
import {historyFor,evidence,asCSV,simulate} from './field.js'
import {flexHash,sameResult} from './flexLogic.js'
import {server} from './data'
import './field.css'

const num=n=>n.toLocaleString('ja-JP')
const pct=(n,d)=>d?(n/d*100).toFixed(1)+'%':'—'
const names=['出庫のみ','両側一致','両側＋追加確認']
const lab=new Map()
function scenario(rate,omit){
 const key=rate+'/'+omit
 if(!lab.has(key))lab.set(key,simulate(rate,omit))
 return lab.get(key)
}
export function Field(){
 const [rate,select]=useState(20),[omit,hide]=useState(false)
 const r=scenario(rate,omit)
 return <main className="prPage slField">
  <header><a href="#">Stock<span>Lens</span></a><a href="#monthly">月次の見本へ →</a></header>
  <section className="prCard">
   <small>調べ方の比較　／　架空の伝票 10万組・端末内で再計算</small>
   <h1>入庫先の行がない。何件、追加で調べますか？</h1>
   <p>出庫元の不足と未計上分が一致しても、入庫先の棚卸し行がなければ移動したか分かりません。取消の多い職場を想定して、移動の割合を下げてみてください。</p>
   <div className="fdControls">
    <div><b>実際に移動する割合の設定</b>
     <div className="prSwitch" role="group" aria-label="移動割合">{[1,5,20].map(n=><button key={n} aria-pressed={n===rate} onClick={()=>select(n)}>{n}%</button>)}</div>
    </div>
    <label><input type="checkbox" checked={omit} onChange={e=>hide(e.target.checked)}/>入庫側で差異ゼロの行を省く</label>
   </div>
   <div className="fdAnswer" aria-live="polite">
    <div><b>追加確認 {num(r.extra)}組のうち移動は {num(r.recovered)}組</b>
    <strong>{pct(r.recovered,r.extra)}</strong></div>
    <div className="fdBar"><i style={{width:pct(r.recovered,r.extra)}}/></div>
    <div><span>移動 {num(r.recovered)}組</span><span>取消 {num(r.extra-r.recovered)}組</span></div>
   </div>
   <p>{r.extra-r.recovered>r.recovered?'追加分は取消が過半数です。入庫側の出力条件や取消記録を先に確認します。':'追加分の過半数は移動です。受領記録も調べると見逃しを減らせます。'} この割合を自社の伝票に当てはめることはできません。</p>
   <h2>調べる枚数と見逃しの比較</h2>
   <p>同じ10万組のうち移動は{num(r.moves)}組、入庫行なしは{num(r.missing)}組。分割伝票はそれぞれ1枚と数えます。</p>
   <table className="fdTable"><thead><tr><th>調査方法</th><th>調べる伝票<br/>（枚）</th><th>見逃し<br/>（組）</th><th>誤検出<br/>（組）</th></tr></thead>
    <tbody>{r.counts.map((x,i)=><tr key={i}><th>{names[i]}</th><td>{num(x.docs)}</td><td>{num(x.miss)}</td><td>{num(x.falseAlarm)}</td></tr>)}</tbody>
   </table>
   <p>両側一致から追加確認へ移ると、調べる伝票は{num(r.counts[2].docs-r.counts[1].docs)}枚増え、見逃しは{num(r.recovered)}組減ります。人の作業時間や経験による差は測っていません。</p>
   <details><summary>生成条件と判定方法</summary>
    <p>乱数の種701〜800を固定。数量1〜12個、各側10%で±1個の誤差、入庫側5%が欠測、2個以上は15%で伝票を分割。取消時の過不足を別々に発生させます。設定間で同じ乱数を使います。</p>
    <p>出庫のみは出庫数量の一致、両側一致は入庫数量も一致、追加確認は出庫のみ一致して入庫先の行がない場合も候補です。正解は採点のみに使います。単一月の試験で、翌月の判定は月次フォローで別に扱います。</p>
   </details>
   <div className="prLinks"><a href="#proof">1,000組で4方式を比較 →</a><a href="#monthly">伝票ごとに過去の判定を見る →</a></div>
  </section>
 </main>
}

export function History({labels,marks,selection}){
 const [limit,more]=useState(6)
 const {own,all,sites,group}=useMemo(()=>historyFor(labels,marks,selection),[labels,marks,selection])
 const available=evidence(own)==='参照可'
 const shown=[all,own,...sites.filter(x=>x!==own).slice(0,limit)]
 return <section className="fdHistory">
  <h3>この伝票に近い過去の判定</h3>
  <p>{selection.month} より前の「{selection.row[2]}・{group}」を出庫元または取引元ごとに集計。選択中の会社と読み込んだ期間だけが対象です。</p>
  <p className="fdAdvice"><b>{own.site}　{available?'判定済みの関連率 '+pct(own.related,own.done):evidence(own)+'のため判断保留'}</b>　{available?'過去の判定には偏りがあります。今回の原票を確認してください。':'過去の割合で判断せず、棚卸し行と原票を先に確認してください。'}</p>
  {all.total>0&&<><table className="fdTable">
   <thead><tr><th>営業所</th><th>判定済み<br/>／対象</th><th>関連あり</th><th>関連率</th></tr></thead>
   <tbody>{shown.map((x,i)=><tr key={i}><th>{x.site}</th><td>{x.done} / {x.total}</td><td>{x.related}件</td><td>{evidence(x)==='参照可'?pct(x.related,x.done):'保留'}</td></tr>)}</tbody></table>
   {sites.length>limit+1&&<button className="link" onClick={()=>more(limit+20)}>他の営業所を表示</button>}</>}
  <p>原因確認・未対応と対策済みを「関連あり」とし、関連なしを含む判定済み件数で割ります。未判定・原票待ちは分母に含めません。判定20件未満または判定済みが対象の半数未満なら非表示。これは表示の目安で、正解の確率ではありません。</p>
  <a href="#field" target="_blank" rel="noopener">架空の10万組で判定の違いを試す ↗</a>
 </section>
}

export function FieldCSV({plan}){
 const [consent,allow]=useState(null),[busy,wait]=useState(false),[notice,tell]=useState(null)
 const active=useRef(null)
 useEffect(()=>()=>{
  active.current?.abort()
  active.current=null
 },[plan])
 async function run(send){
  const controller=new AbortController()
  active.current=controller
  wait(true)
  const status=text=>{if(!controller.signal.aborted)tell({plan,text})}
  try{
   const key=await flexHash(plan.input),csv=asCSV(plan.input)
   if(!send){
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
    const a=document.createElement('a');a.href=url;a.download=key+'.csv';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),2000)
    status('CSVを保存しました。識別値 '+key.slice(0,12));return
   }
   if(server&&consent===plan){
    const signal=controller.signal
    status('OneLakeに配置しています…')
    const put=await fetch('/api/field-send',{method:'POST',headers:{'Content-Type':'application/json','X-StockLens':'send-csv'},body:plan.input,signal})
    if(!put.ok)throw Error(put.status===401?'先に OneLake に接続してください。':'配置できません。接続先・権限・重複を確認してください。')
    const result=await put.json()
    if(result.key!==key)throw Error('入力が一致しません。照合を停止しました。')
    allow(null)
    status((result.created?'配置済み。':'同一CSVを確認。')+'監視中でなければ StockLens-Field を起動してください。10秒おきに結果を確認します。')
    for(let i=0;i<19;i++){
     if(i)await new Promise(done=>setTimeout(done,10000))
     if(signal.aborted)return
     const res=await fetch('/api/flex',{method:'POST',headers:{'Content-Type':'text/plain'},body:key,signal})
     if(res.status===409||res.status===422)continue
     if(!res.ok)throw Error('接続を確認して「月次表を直接照合」で再確認してください。')
     if(!sameResult(plan.rows,await res.json(),key))throw Error('判定または順位が違います。結果の採用を保留します。')
     status('Delta 表の判定と順位が全'+plan.rows.length+'件一致しました。');return
    }
    status('照合を保留しました。Notebookの結果を確認後、「月次表を直接照合」を押してください。')
   }
  }catch(e){status(e.message)}finally{
   if(!active.current||active.current===controller)wait(false)
  }
 }
 return <details className="fdCSV"><summary>専用CSVで取り込みと順位計算をまとめる</summary>
  <p>棚卸し・伝票・判定を相対月、連番、数量、判定番号に変換します。名称を含まなくても業務情報です。許可された非公開 Lakehouse でのみ使用してください。</p>
  <button className="secondary" disabled={busy} onClick={()=>run(false)}>専用CSVを保存</button>
  <p>アプリとNotebookが同じLakehouseを指しているか確認してください。Files/stocklens_field/incoming にファイル名を変えずに配置し、StockLens-Field を起動。形式・重複・内容を検査し、翌月の点検順を計算してDelta表を検算します。初期設定は1回の実行です。</p>
  {server?<><label><input type="checkbox" disabled={busy} checked={consent===plan} onChange={e=>allow(e.target.checked?plan:null)}/>設定済みのOneLakeに今回の数値と判定を保存する</label>
  <button className="secondary" disabled={busy||consent!==plan} onClick={()=>run(true)}>CSVを配置して結果を待つ</button></>:<p>公開版は端末内での保存のみ。接続版では確認後に配置し、処理結果を自動で読み戻せます。</p>}
  <p aria-live="polite">{notice?.plan===plan?notice.text:''}</p>
  <a href="https://github.com/tomiotanaka/stocklens-fabric/blob/main/docs/FIELD.md" target="_blank" rel="noopener">Notebookの設定と運用手順 ↗</a>
 </details>
}
