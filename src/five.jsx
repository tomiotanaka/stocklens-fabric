import React,{useMemo,useState} from 'react'
import {allocate,monthlyFacts,backtest,overlap,signatures} from './five.js'
import {label,catalog,operations,server} from './data'
import docs from './documents.json'
import './five.css'

const quotas=[0,1,2,3,4,5]
function Reserve({value,set}){
 return <div className="fivePick" role="group" aria-label="先に確保する品数">
 {quotas.map(n=><button key={n} type="button" aria-pressed={value===n} onClick={()=>set(n)}>{n}品</button>)}
 </div>
}

export function WorkFive({items,name,source}){
 const [q,set]=useState(1)
 const plan=useMemo(()=>allocate(items,q),[items,q])
 if(!plan.rows.length)return null
 return <section className="fiveWork">
 <h3>朝の点検リストを作る</h3>
 <p>{source}。直近3か月の未計上から最大5品を選びます。未対応などの優先案件に、何品分を先に確保しますか？</p>
 <Reserve value={q} set={set}/>
 <p aria-live="polite">優先枠 {plan.held}品 ＋ 枚数順 {plan.rows.length-plan.held}品　{plan.rows.reduce((s,x)=>s+x.count,0)}枚が対象</p>
 <ol>{plan.rows.map(({k,count,weight},i)=><li key={k}><b>{name(k)}</b><span>{i<plan.held?'優先枠':weight?'枚数順・優先案件あり':'枚数順'} · {count}枚</span></li>)}</ol>
 <small>優先案件が少ないときは枚数順で補充します。同じ商品は一度だけ選びます。配分の変更は端末内の試算で、元の順位と判定は変わりません。</small>
 </section>
}

function save(results){
 const rows=results.flatMap(v=>v.rows.map(r=>[label(r.m),r.reserve,r.held,r.repeat,r.checked,r.hits,r.miss,...r.ids.map(i=>catalog[i].code)]))
 const csv=['対象月,確保上限,確保数,前月一致品数,点検枚数,数量一致,枠外,商品1,商品2,商品3,商品4,商品5',...rows.map(x=>x.join(','))].join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
 a.download='stocklens-five.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
export function FiveReplay(){
 const [q,set]=useState(1),[month,select]=useState(47)
 const [busy,wait]=useState(false),[message,tell]=useState('')
 const [months,results]=useMemo(()=>{
  try{const facts=monthlyFacts(docs,operations.ledger);return [facts,backtest(facts)]}
  catch{return []}
 },[])
 if(!results)return <p role="alert">検算済みの伝票が必要です。Fabricの再分析を実行してください。</p>
 async function check(){
  wait(true);tell('')
  try{
   const r=await fetch('/api/five',{method:'POST'})
   if(!r.ok)throw Error(await r.text())
   if(JSON.stringify(await r.json())!==JSON.stringify(signatures(results)))throw Error('選んだ商品か枚数が異なるため、照合を保留しました。')
   tell('Power BI と270通り一致 · 5品の組み合わせ、確保数、点検枚数、数量一致枚数を確認')
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 const base=results[0],picked=results[q],row=picked.rows[month-3]
 const gain=picked.rows.filter((r,i)=>r.hits>base.rows[i].hits)
 const loss=picked.rows.filter((r,i)=>r.hits<base.rows[i].hits)
 const wins=gain.length
 const losses=loss.length
 const shift=(a,b)=>a===b?'同じ':Math.abs(a-b)+'枚'+(a>b?'増':'減')
 const original=base.rows[month-3]
 const diff=overlap(base,picked,months)
 const changed=diff.changes.find((d,i)=>d.added.length&&base.rows[i].hits===picked.rows[i].hits)
 const swap=diff.changes[month-3]
 return <section className="fiveBox">
 <div className="cyRow"><h2>毎月5品を選び直すと、何枚拾える？</h2><span className="cyTag">45か月 × 6配分</span></div>
 <p><b>{q?<>枚数順との差　数量一致は{shift(picked.hits,base.hits)}、点検枚数は{shift(picked.checked,base.checked)}</>:<>基準　3か月の未計上が多い順に5品を選びます。</>}</b></p>
 <p>前月に数量が一致した商品のうち、先に確認する品数を選びます。残りは直前3か月の未計上枚数順です。0品なら全枠が枚数順です。</p>
 <Reserve value={q} set={set}/>
 <div aria-live="polite">
 <div className="fiveStats">{[['一致した伝票',picked.hits],['枠外の一致',picked.miss],['調べる伝票',picked.checked]].map(([title,x])=><div key={title}>{title}<strong>{x.toLocaleString()}枚</strong></div>)}</div>
 <p>枚数順だけのときと比べて、拾えた枚数が増えた月は <b>{wins}回</b>、減った月は <b>{losses}回</b>、同じ月は {45-wins-losses}回です。</p>
 {q>0&&<p>月と商品で比べると、両方式で共通 {diff.common}枚分 ／ 枚数順だけ {diff.baseOnly}枚分 ／ 今の配分だけ {diff.pickedOnly}枚分。枚数が同じでも対象が入れ替わる場合があります。</p>}
 </div>
 <div className="fiveGrid"><div>確保上限</div><div>一致</div><div>枠外</div><div>点検</div></div>
 {results.map(v=><button className="fiveGrid" key={v.reserve} aria-pressed={v.reserve===q} onClick={()=>set(v.reserve)}><b>{v.reserve}品</b><span>{v.hits}枚</span><span>{v.miss}枚</span><span>{v.checked.toLocaleString()}枚</span></button>)}
 <p>架空の48か月のうち最初の3か月は準備期間です。未解決の履歴がないため、前月一致を再確認の目安にしました。実際の未解決件数や損失額は示していません。</p>
 <details><summary>月を選んで、5品の内訳を確かめる</summary>
 <div className="cyButtons">{[gain,loss].map((list,i)=>list.length>0&&<button key={i} onClick={()=>select(list[0].m)}>{i?'減った月の例':'増えた月の例'} · {label(list[0].m)}</button>)}{changed&&<button onClick={()=>select(changed.m)}>同数で入れ替わった月 · {label(changed.m)}</button>}</div>
 <label>比較する月<select value={month} onChange={e=>select(+e.target.value)}>{picked.rows.map(r=><option value={r.m} key={r.m}>{label(r.m)}</option>)}</select></label>
 <p>{label(month-3)}〜{label(month-1)}の伝票だけで選択。優先枠は上から{row.held}品。対象月の一致は{row.hits}枚、枠外は{row.miss}枚。</p>
 <p>枚数順だけなら一致 {original.hits}枚 ／ 点検 {original.checked}枚。今の配分なら一致 {row.hits}枚 ／ 点検 {row.checked}枚。</p>
 {(!!swap.added.length||!!swap.removed.length)&&<p>一致した商品の変化　外れた商品は{swap.removed.map(k=>catalog[k].name).join('、')||'なし'}、新たに拾えた商品は{swap.added.map(k=>catalog[k].name).join('、')||'なし'}。</p>}
 <ol>{row.ids.map((k,i)=><li key={k}>{catalog[k].name}（{catalog[k].code}） · {i<row.held?'優先枠':'枚数順'}{!original.ids.includes(k)?' · 追加':''}</li>)}</ol>
 <p>枠から外れた商品　{original.ids.filter(k=>!row.ids.includes(k)).map(k=>catalog[k].name).join('、')||'なし'}</p>
 <p>候補が少ない場合は残りを枚数順で補充。同数は商品IDの小さい順です。枚数順で前月一致品が追加されることもあります。数量が一致しても原因の確定には原票が必要です。</p>
 </details>
 <div className="cyRow"><button className="secondary" onClick={()=>save(results)}>全270通りをCSVで保存</button><a href="#study" target="_blank" rel="noopener">点検時間と見逃しを測る</a></div>
 <h3>Fabricと端末の役割</h3>
 <p>Power BI は伝票と棚卸しを照合。ここでは取得済みの結果を端末で集計します。接続版はモデル上の伝票と固定の数量一致表から、DAXで5品を選び直して全月を検算できます。</p>
 <p>別の月次試験では、OneLake に判定を残し、月次処理が成功したときだけ次の順位を計算します。自社帳票は手動で連携します。</p>
 {server&&<><div className="cyRow"><form method="post" action="/connect" target="_blank" rel="noopener"><button className="link">Power BI に接続</button></form>
 <button className="primary" disabled={busy} onClick={check}>Power BI で270通りを照合</button></div><p role="status">{busy?'伝票と全月の配分を確認中…':message}</p></>}
 </section>
}
