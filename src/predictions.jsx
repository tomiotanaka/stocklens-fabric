import {siteResult,selectedMode,candidates} from './fabricResults'
import {Choice} from './experiments'
import {methods,descriptions} from './adaptive'
import {Analysis,LocalAnalysis} from './explain'
import {cohorts} from './diagnosis'
import {DemoReview} from './reviewPanel'
import React,{useState,useEffect} from 'react'
import {catalog,offices,summary,label,num,pct,yen} from './data'
import {outlook,tally,models} from './forecast'
import {ArrowRight} from 'lucide-react'

const reports=new Map()
const rate=(h,n)=>pct(100*h/n)
function Compare({v,site=false}){
 const entries=[['auto',site?'従来の自動選択':'自動選択',v],...Object.entries(models).map(([k,name])=>[k,name,v.methods[k]])]
 return <div className="scroller"><table className="strategy"><thead><tr><th>方式</th><th>的中数</th><th>的中率</th><th>対象の絶対差異額</th></tr></thead>
 <tbody>{entries.map(([k,name,r])=><tr key={k} className={k==='auto'?'autoRule':''}><td>{name}</td><td>{num(r.hits)}</td><td>{rate(r.hits,v.size)}</td><td>{num(r.amount)}円</td></tr>)}</tbody></table></div>
}
function SiteAudit({m,select}){
 const [report,update]=useState(reports.get(m)??null)
 const [done,count]=useState(0)
 useEffect(()=>{
  if(reports.has(m))return
  let timer
  const results=[]
  function compute(){
   for(let j=0;j<3&&results.length<offices.length;j++)results.push(outlook(m,results.length))
   count(results.length)
   if(results.length<offices.length)timer=setTimeout(compute,5)
   else{const v={...tally(results),groups:cohorts(results),monthly:results.reduce((n,r)=>n+r.review.hits,0)};if(reports.size>=2)reports.delete(reports.keys().next().value);reports.set(m,v);update(v)}
  }
  timer=setTimeout(compute,10)
  return ()=>clearTimeout(timer)
 },[m])
 return <section className="siteAudit"><h3>営業所ごとの検証　<small>各拠点で毎月30商品</small></h3>
 {report?<><div className="amountMetrics">
 <div>従来の自動選択<strong>{rate(report.hits,report.size)}</strong><span>{num(report.hits)} / {num(report.size)}件</span></div>
 <div>毎月見直し<strong>{rate(report.monthly,report.size)}</strong><span>{num(report.monthly)} / {num(report.size)}件</span></div>
 <div>従来の確認対象額<strong>{num(report.amount)}円</strong><span>直近12か月方式との差 {yen(report.amount-report.prior)}</span></div></div>
 <Compare v={report} site/>
 <p>従来の自動選択で、直近12か月方式より的中数が増えた営業所 {report.win}、同数 {report.tie}、減った営業所 {report.loss}</p>
 <p>検証時の採用数　全期間 {report.allocation.long}拠点 ／ 加重 {report.allocation.weighted}拠点 ／ 直近12か月 {report.allocation.base}拠点</p>
 <p>金額は選んだ商品の翌月の差異を営業所別に絶対値で合計したもので、損失や削減額を表しません。</p><Analysis groups={report.groups} m={m} select={select}/></>:<p role="status">営業所を個別に検証中　{done} / {offices.length}</p>}</section>
}
export function Predictions({m,b,detail,select,go,audit,setAudit}){
 const [v,set]=useState(null)
 const [method,pick]=useState(b>=0?'adaptive':'auto')
 useEffect(()=>{
  const job=setTimeout(()=>set(outlook(m,b)),0)
  return ()=>clearTimeout(job)
 },[m,b])
 if(!v)return <section className="panel empty" role="status">翌月の候補を集計しています…</section>
 const delta=v.hits-v.base
 const cloud=siteResult(b,m)
 const next=cloud?selectedMode(cloud):v.review.next.mode
 const mode=method==='adaptive'?next:method==='auto'?v.next:method
 return <section className="panel improve">
 <div className="sectiontop"><h2>{label(m+1)}の重点確認 TOP30</h2><b className="scopeTag">{summary(m,b).name}</b></div>
 <div className="siteChips switchView">
 <button aria-pressed={!audit} onClick={()=>setAudit(false)}>点検する30商品</button>
 <button aria-pressed={audit} onClick={()=>setAudit(true)}>的中率・外れた理由</button>
 <button onClick={()=>go('variants')}>1,500万明細の比較</button>
 <button onClick={()=>go('savings')}>時間と人件費を試算</button></div>
 {!audit&&<DemoReview m={m} b={b} forecast/>}
 {cloud&&<div className="sourceLine">Fabricで計算済み · この営業所の5方式の順位と月別成績を照合済み</div>}
 {audit?<>
 {b>=0&&<div className="choice"><b>毎月見直し　{v.review.hits} / {v.size}件（{rate(v.review.hits,v.size)}）</b>
 <p>従来の自動選択との差 {v.review.hits-v.hits}件。期間内の方式変更は{v.review.changes}回です。{v.training<12?'判定材料が12か月未満の月は全期間を使用。':''}</p>
 <details><summary>月ごとの方式と的中数を見る</summary>
 {v.review.months.map(t=><div className="pointRow" key={t.target}><span>{label(t.target)} · {methods[t.mode]}</span><b>{t.hits}件</b></div>)}</details></div>}
 {v.training<12&&<p className="guidance">検証前の選択期間が12か月未満のため、過去成績の自動選択欄は直近12か月方式で代用します。</p>}
 {b<0&&<SiteAudit m={m} select={select}/>}
 {b<0&&<h3>参考 · 全国どこかで的中した場合（営業所別とは別集計）</h3>}
 {b>=0&&<h3>従来の自動選択の検証と外れた理由</h3>}
 <div className="validation"><div><h3>{b<0?'全国一括':'選択営業所'}の過去12か月</h3>
 <p>{label(m-11)}〜{label(m)}。{b<0?'どこか1拠点で':'選択した営業所で'}翌月に差異が出た商品を的中とします。検証時の採用方式は「{models[v.chosen]}」です。</p></div>
 <div><small>自動選択</small><strong>{rate(v.hits,v.size)}</strong><span>{v.hits} / {v.size}件</span></div>
 <div><small>直近12か月</small><strong>{rate(v.base,v.size)}</strong><span>{v.base} / {v.size}件</span></div></div>
 <Compare v={v}/>
 <p className="caption">直近12か月方式との差　{delta>0?'＋':''}{delta}件 ／ {yen(v.amount-v.prior)}　金額は確認対象の絶対差異額です。</p>
 <details className="audit"><summary>選択期間と月別の検証結果を見る</summary>
 <p className="caption">{v.training===12?label(m-23)+'〜'+label(m-12)+'の成績で方式を固定し、次の12か月で検証しました。':''}毎月、前月末までの履歴を使います。同点時は全期間、加重、直近12か月の順で優先します。</p>
 <div className="scroller"><table><thead><tr><th>対象月</th><th>自動選択</th><th>直近12か月</th><th>金額の差</th></tr></thead><tbody>{v.trials.map(t=><tr key={t.target}><td>{label(t.target)}</td><td>{t.hits} / {t.size}</td><td>{t.base} / {t.size}</td><td>{yen(t.amount-t.prior)}</td></tr>)}</tbody></table></div></details>
 {b>=0&&<LocalAnalysis v={v}/>}
 </>:<>
 <div className="methodLine"><label>順位の決め方<select aria-label="順位の決め方" value={method} onChange={e=>pick(e.target.value)}>{b>=0&&<option value="adaptive">毎月見直し（{methods[next]}）</option>}<option value="auto">従来の自動選択（{models[v.next]}）</option>{Object.entries(b<0?models:methods).map(([k,name])=><option key={k} value={k}>{name}</option>)}</select></label>
 {b<0&&<button className="link" onClick={()=>select(0)}>福岡営業所で試す <ArrowRight/></button>}</div>
 {method==='adaptive'&&<Choice decision={{...v.review.next,mode:next}} previous={cloud?Object.keys(methods)[cloud.choices[11][3]]:v.review.months.at(-1).mode}/>}
 <p className="caption">{b<0?'全国一括の30商品です。自分の営業所の点検には、上部で営業所を選んでください。':summary(m,b).name+'で翌月に先に点検する候補です。'}{method==='auto'?'直近12か月の的中数で方式を選びました。':method==='adaptive'?'':'順位だけを切り替えています。過去の検証結果は固定です。'}{descriptions[mode]}優先点は確率ではありません。</p>
 <div className="scroller"><table className="forecast"><thead><tr><th>順位</th><th>商品名</th><th>優先点</th><th>全期間</th><th>直近3か月</th><th>直近12か月</th></tr></thead>
 <tbody>{(cloud?candidates(cloud,mode):v.candidates[mode]).map((p,j)=><tr key={p.i} onClick={()=>detail(p.i,b)}>
 <td><span className="medal">{j+1}</span></td><td><button className="name">{catalog[p.i].name}<ArrowRight size={14}/></button><span className="miniStats">全期間 {num(p.history)}回 ・ 3か月 {p.recent}回 ・ 12か月 {p.year}回</span></td>
 <td><b>{num(p.score)}</b>{mode==='season'&&<small className="pointHint">同季 {p.season}回</small>}{mode==='trend'&&<small className="pointHint">半年 {p.half}回</small>}</td><td>{num(p.history)}回</td><td>{p.recent}回</td><td>{p.year}回</td>
 </tr>)}</tbody></table></div>
 </>}
 </section>
}
