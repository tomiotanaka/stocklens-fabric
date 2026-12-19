import React,{useState} from 'react'
import {FiveReplay} from './five.jsx'
import {catalog} from './data'
import {docId} from './cycleLogic'
import {rankNext} from './priorityLogic'
import {freezeOrder,scoreMonth} from './monthScore'
import prior from './cycleRecord.json'
import record from './priorityRecord.json'
import october from './octoberRecord.json'
import control from './monthControl.json'

function template(){
 try{
  const lists=freezeOrder(prior,record)
  if(october.snapshot.asOf!==61||JSON.stringify(rankNext([...prior,october.month],record.events))!==JSON.stringify(october.snapshot.rows))return null
  return lists
 }catch{return null}
}
const lists=template()
const names=['枚数順','再確認を優先']
export function MonthCompare({cloud}){
 const [budget,setBudget]=useState(5)
 const [past,toggle]=useState(false)
 if(!lists)return <section className="panel" role="alert">保存した順位を検算できないため、比較を停止しました。</section>
 const results=scoreMonth(lists,october.month,control,budget)
 const [base,ranked]=results
 const counts=results.map(v=>past?v.history:v.matches.length)
 const change=counts[1]-counts[0]
 const swapped=results.map((r,i)=>r.ids.filter(id=>!results[1-i].ids.includes(id)))
 const connected=cloud?.batches.find(x=>x[0]===61)?.[3]===october.month[3]
 const current=connected&&cloud.priority?.status==='verified'&&cloud.priority.key===october.snapshot.key
 return <section className="panel cyPrior monthAudit">
  <FiveReplay/>
  <div className="cyRow"><h2>朝の{budget}品で、どの伝票を拾えるか</h2><span className="cyTag">{current?'接続中の記録と一致':'Fabricの検証記録'}</span></div>
  <p>9月までの情報で点検順を固定し、選んだ商品の未計上伝票を調べます。優先枠には再確認が残った片栗粉が入ります。</p>
  <div className="cyRow monthPick"><div className="cyButtons" role="group" aria-label="照合するデータ">
   <button aria-pressed={!past} onClick={()=>toggle(false)}>10月分</button>
   <button aria-pressed={past} onClick={()=>toggle(true)}>片栗粉の例を除いた48か月</button>
  </div><label>点検枠 <select value={budget} onChange={e=>setBudget(+e.target.value)}>{[1,3,5,10,30].map(n=><option key={n} value={n}>{n}品</option>)}</select></label></div>
  <div aria-live="polite">
   <div className="monthScore">{results.map((r,i)=><div key={i}><b>{names[i]}</b><strong>{counts[i]}枚</strong><span>{past?'48か月の一致合計':r.checked+'枚を照合 · 一致の見逃し '+r.missed+'枚'}</span></div>)}</div>
   <p className="monthNote"><b>{change===0?'一致数は同じ':change>0?'優先すると'+change+'枚増':'優先すると'+(-change)+'枚減'}</b>　{past?'片栗粉の移動を入れる前の48か月で、同じ商品リストを試しました。この期間に片栗粉の未計上伝票はありません。':'10月は架空の5月を再利用。片栗粉の移動を毎月入れたため、優先順に有利な例です。'}</p>
  </div>
  {swapped[0].length?<p>点検枠の入れ替え　{catalog[swapped[0][0]].name} → <b>{catalog[swapped[1][0]].name}</b></p>:<p>同じ商品を別の順に確認します。</p>}
  <details><summary>選んだ商品と一致した伝票を確認</summary>
  {results.map((v,i)=><div key={i}><h3>{names[i]}</h3><p>{v.ids.map(id=>catalog[id].name).join(' ／ ')}</p>
   {!past&&<p>{v.matches.map(r=>docId(r)+' '+catalog[r[4]].name).join('、')||'数量一致なし'}</p>}</div>)}
   <p>移動伝票は出庫・入庫の両方で未計上合計が0以外で棚卸しの数量と合う場合に1枚とします。ほかは対象拠点で照合します。数量一致は調査候補です。見逃しは全商品で一致したうち枠外の枚数です。</p>
  </details>
  <h3>{past?'別の試験 ｜ 10月分をFabricで処理した記録':'10月分をFabricで処理した記録'}</h3>
  {past&&<p>上の48か月は端末で検算した結果です。下の処理時間と順位は10月分だけを対象にしています。</p>}
  <ol className="monthFlow"><li>月次集計<b>5万行を追加集計</b></li><li>Delta v4<b>未計上 {october.month[1].length}枚を追記</b></li><li>11月の点検順<b>{october.snapshot.rows.length}品を照合</b></li></ol>
  <p>月次処理が成功したときだけ順位を計算。10月の点検に使った順位は、10月を取り込む前に保存したものです。比較は画面内で完結し、保存済みの判定は変わりません。</p>
  <details><summary>独立予約とパイプラインの実行時間</summary>
   <p>12月18日の試用環境で、同じ4か月の月次集計と順位計算を独立に予約すると、個別の実行時間は38秒と22秒でした。順位が先に起動し、順序は保証されません。</p>
   <p>成功時だけ次に進む方式では、先頭処理の開始から末尾処理の終了まで約216秒。10月分を追加した回は約197秒でした。いずれも容量制限で順位計算が一度止まり、90秒待って自動復旧しました。手動で順に起動するなら2回、連結後は1回。予約時はどちらも起動操作が不要です。</p>
   <p>別の空のワークスペースでは、月次72秒、順位35秒で再試行せず完了しました。入力や開始条件が違うため、速度の比較には使えません。</p>
   <p>月次追記後、対応する順位が届くまでは「端末の仮順位」と表示します。処理をつなぐ利点は実行順の保証で、この試験で高速化は確認できませんでした。</p>
  </details>
  <details><summary>検算方法と比較の限界</summary>
   <p>Fabricで算出した10月・11月の全順位を端末で再計算しました。10月のDelta識別値 <code>{october.month[3].slice(0,12)}</code>。{cloud&&!current?'現在の接続データとは別の固定記録です。':''}</p>
   <p>48か月は過去の架空データを使った感度分析です。将来の予測精度や作業時間は測っていません。原因の特定には人による原票確認が必要です。</p>
  </details>
 </section>
}
