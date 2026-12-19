import React,{useMemo,useState} from 'react'
import {WorkFive} from './five.jsx'
import {label,catalog} from './data'
import {docId,causes,remedies} from './cycleLogic'
import {rankNext,outcomes} from './priorityLogic'

const levels=['伝票枚数順','翌月待ち','再確認','対策待ち']
export function Priority({batches,events,cloud,all,open}){
 const [expanded,toggle]=useState(false)
 const calculated=useMemo(()=>rankNext(batches,events),[batches,events])
 const stats=useMemo(()=>outcomes(batches,events),[batches,events])
 const feed=cloud?.priority
 const verified=feed?.status==='verified'&&feed.asOf===batches.at(-1)[0]&&JSON.stringify(feed.rows)===JSON.stringify(calculated)
 const rows=verified?feed.rows:calculated
 const top=rows.slice(0,expanded?30:5)
 const total=rows.slice(0,3).filter(x=>x[2]).length
 return <section className="panel cyPrior">
  <div className="cyRow"><h2>{label(batches.at(-1)[0]+1)}の点検順</h2><b className="cyTag">{verified?'Fabric 集計・全順位一致':cloud?'端末の仮順位':'端末で試算'}</b></div>
  {verified?<p>OneLake から {rows.length} 商品を取得して照合しました。入力の識別値　<code>{feed.key.slice(0,12)}</code></p>:cloud&&<p className="cyResult">{feed?.status==='pending'?'最新の判定を反映したFabric集計を待っています。':'最新のFabric集計を照合できません。'} 画面では現在の判定から仮計算しています。</p>}
  <p>全拠点の未計上伝票を直近3か月以内で商品別に集計。対策待ち、再確認、翌月待ちの順に最大3品を先に点検します。</p>
  <div className="cyRow"><b>優先 {total}品 ／ 全{rows.length}品</b><button className="link" onClick={()=>toggle(!expanded)}>{expanded?'上位5品に戻す':'上位30品を見る'}</button></div>
  <div className="slRank"><strong>点検順</strong><strong>商品</strong><strong>枚数順</strong><strong>優先理由</strong></div>
  {top.map(([sku,n,k,,,,base],i)=><div key={sku} className={'slRank '+(i<total?'slHot':'')}><b>{i+1}位</b><span>{catalog[sku].name}<small>　{n}枚</small></span><span>{base}位</span><span>{i<total?levels[k]:'通常'}</span></div>)}
  <WorkFive items={rows.map(([k,count,weight])=>({k,count,weight}))} name={k=>catalog[k].name} source={verified?"OneLake の照合済み順位から配分":"端末の仮順位から配分"}/>
  <h3>原因と対策別に翌月を確認</h3>
  {stats.length?stats.map(([c,r,again,clear,wait])=><p className="slStat" key={c+':'+r}><b>{causes[c]} ／ {remedies[r]}</b><br/>差異あり {again}件　差異なし {clear}件　未着 {wait}件</p>):<p>対策を記録すると、翌月の結果をここに集計します。</p>}
  <p>集計単位は伝票です。同じ商品の差異が残っても、原因が同じか、対策が効いたかは原票で確認してください。</p>
  <h3>順位に関わる案件を開く</h3>
  <div className="cyButtons">{all.filter(c=>c.mark?.[3]).slice(-30).map(c=><button key={c.id} onClick={()=>open(c.id)}>{docId(c.row)} · {c.stage}</button>)}</div>
  {!all.some(c=>c.mark?.[3])&&<p>「担当と再確認」から原因を登録してください。原票待ちの段階では順位は変わりません。</p>}
  <details><summary>順位の決め方と制限</summary><p>同じ優先区分なら対策待ち、再確認、翌月待ちの件数が多い順、次に伝票枚数順、最後に商品番号順です。優先枠の残りは枚数順。再確認を記録した案件や翌月差異なしの案件は優先理由から外れます。原因・対策別の結果は全期間、判定は現在の登録状態です。月を戻すと翌月の数量は隠れますが、当時の判定を復元する機能はありません。従来の全社TOP30とは集計対象が異なります。</p></details>
 </section>
}

import sample from './priorityRecord.json'
import months from './cycleRecord.json'
import {cards,record} from './cycleLogic'
export function PriorityStory(){
 const [done,setDone]=useState(false)
 const original=sample.events
 const cases=cards(months,original)
 const july=cases.find(c=>c.id==='58:70811')
 const august=cases.find(c=>c.id==='59:72012')
 const rebuilt=rankNext(months,original)
 const matches=JSON.stringify(rebuilt)===JSON.stringify(sample.snapshot.rows)
 if(!matches||!july||!august)return <section className="panel">収録した順位と再計算が一致しません。</section>
 const result=done?rankNext(months,record(original,july,1)):sample.snapshot.rows
 const pos=result.findIndex(r=>r[0]===july.row[4])+1
 const base=rebuilt.find(r=>r[0]===july.row[4])[6]
 return <section className="panel cyPrior slStory">
  <div className="cyRow"><h2>片栗粉を次の棚卸しで先に調べる理由</h2><span className="cyTag">{done?'端末で再計算':'Fabricの実行記録'}</span></div>
  <p>7〜9月の片栗粉の未計上伝票は2枚。枚数だけでは見えない、対策後の差を追います。</p>
  <div className="slCompare" aria-live="polite"><div>枚数順<strong>{base}位</strong></div><div>10月の点検順<strong>{pos}位</strong></div><div>要再確認<strong>{done?0:1}件</strong></div></div>
  {[july,august].map((c,i)=><div key={c.id} className="slStat"><b>{label(c.m)}　{docId(c.row)}　{!i&&done?'再確認済み':c.stage}</b><p>出荷担当が計上漏れを確認 → 計上を確認</p><span>{label(c.m+1)}の差異　福岡 {c.next[1]}個 ／ 大阪 {c.next[2]>0?'+':''}{c.next[2]}個</span></div>)}
  <p>{done?'7月分の再確認を記録すると、優先理由がなくなり枚数順に戻ります。再確認済みでも、差異の解消は未確定です。':'8月分の翌月は両拠点とも0でした。7月分の翌月には差異が残ったため、片栗粉を優先します。'}</p>
  <button className="primary" onClick={()=>setDone(!done)}>{done?'実行時の順位に戻す':'7月分を再確認済みにして比較'}</button>
  <details><summary>Fabricでの計算と検算</summary><p>22時42分（日本時間）に予約起動したNotebookの結果を収録。月次表と確認履歴を読み、直近3か月をSpark SQLで商品別に集計。端末の計算と{rebuilt.length}商品の全順位が一致しました。入力の識別値　<code>{sample.snapshot.key.slice(0,12)}</code></p><p>9月は差異がゼロの例を確認するための架空データです。画面での比較は端末内に限られ、OneLakeの保存内容は変更しません。</p></details>
 </section>
}
