import React,{useMemo,useState} from 'react'
import {ArrowRight,ClipboardCheck,Lightbulb,Plus} from 'lucide-react'
import {catalog,latest,label,offices,span,summary,num,yen,sign,originData} from './data'
import {causes,defaultSite,recommended,evaluatePlan,recommendations,examples,planKey,usable} from './insights'

const storageKey='stocklens-actions-v1-'+(originData?'fabric':'sample')
export function loadPlans(){
 try{
  const records=JSON.parse(localStorage.getItem(storageKey)??'[]')
  if(!Array.isArray(records)||!records.every(x=>usable(x,latest)))throw Error()
  return {records,error:false}
 }catch{return {records:[],error:true}}
}
export function persistPlans(records){
 if(!records.every(x=>usable(x,latest)))throw Error('内容を確認してください')
 localStorage.setItem(storageKey,JSON.stringify(records))
}
export function Evidence({i,b,m}){
 const list=causes(i,b,m)
 return <section className="evidence"><h3>原因候補と確認方法</h3>
 {list.slice(0,2).map(x=><div key={x.kind}><b>{x.title}の可能性</b><p>{x.evidence}</p><span>{x.plan}。</span></div>)}
 {!list.length&&<div>この月の差異からは原因を絞れません。現物を再計数し、入出庫伝票と照合してください。</div>}
 <small>棚卸数量と同梱の架空伝票から推定した候補です。現物と伝票をご確認ください。</small></section>
}

export function PlanEditor({draft,m,records,save}){
 const {i,editing}=draft
 const [b,setB]=useState(draft.b)
 const [when,pick]=useState(draft.when)
 const [stage,setStage]=useState(draft.stage)
 const [plan,change]=useState(draft.plan)
 const [error,fail]=useState('')
 const [custom,mark]=useState(!!editing||draft.transfer)
 function adjust(site,month){
  setB(site);pick(month)
  if(!custom)change(site<0?'':recommended(i,site,month))
 }
 function submit(e){
  e.preventDefault()
  const record={i,b,when,stage,plan:plan.trim()}
  if(!usable(record,m))return fail('営業所と対策内容を確認してください。')
  if(records.some(r=>planKey(r)!==editing&&planKey(r)===planKey(record)))return fail('同じ営業所・商品・月の記録があります。改善管理から編集してください。')
  try{save(record,editing)}catch{fail('このブラウザに保存できませんでした。保存領域と設定をご確認ください。')}
 }
 return <form onSubmit={submit} className="planForm">
 <strong>{catalog[i].name}　{catalog[i].code}</strong>
 {draft.document&&<span className="guidance">数量一致から作った下書きです。原票を確認してから登録してください。</span>}
 {draft.transfer&&<span className="guidance">他営業所で改善傾向が見られた対策です。適用できるか確認してください。</span>}
 <label>営業所<select required value={b} onChange={e=>adjust(+e.target.value,when)}>
 <option value={-1} disabled>営業所を選択</option>{offices.map((x,j)=><option value={j} key={j}>{x}</option>)}</select></label>
 <label>対策月（棚卸し後）<select value={when} onChange={e=>adjust(b,+e.target.value)}>
 {span(m,m-1).reverse().map(t=><option key={t} value={t}>{label(t)}</option>)}</select></label>
 <label>対応状況<select value={stage} onChange={e=>setStage(e.target.value)}>
 {['未対応','対応中','対応済み'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>対策内容<textarea value={plan} maxLength={200} required rows={3} onChange={e=>{change(e.target.value);mark(true)}}/></label>
 <p>対応済みにすると、{label(when+1)}から3か月間の差異を自動で追跡します。このブラウザ内に保存します。</p>
 {error&&<span role="alert">{error}</span>}
 <button className="primary"><ClipboardCheck size={17}/>{editing?'変更を保存':'対策を保存'}</button></form>
}
export function createDraft(i,site,m,plan){
 const b=defaultSite(i,site,m)
 return {id:'edit',b,i,when:m,stage:'未対応',transfer:!!plan,plan:plan??(b<0?'':recommended(i,b,m))}
}
function Comparison({group,title}){
 return <div><small>{title}</small>
 {group?.n?<><strong>{group.hits} / {group.n}か月</strong><span>{num(group.amount)}円</span></>:<strong>集計待ち</strong>}</div>
}
function PlanCard({record,m,detail,edit}){
 const {state,before,after,later}=evaluatePlan(record,m)
 const {i,b,when,plan,stage}=record
 return <article className="planCard">
 <div className="sectiontop"><span className={'outcome '+(state==='改善傾向'?'good':state==='再点検'||state==='再発を確認'?'review':'')}>{state}</span>
 <span>{record.demo?'検証例　':''}{offices[b]} · {label(when)}</span></div>
 <button className="name" onClick={()=>detail(i,b)}>{catalog[i].name}</button>
 <p>{plan}</p><div className="compare"><Comparison group={before} title="対策前"/><ArrowRight size={15}/><Comparison group={after} title="対策後"/></div>
 {after&&<details><summary>月別の明細を確認</summary>{[...before.rows,...after.rows,...later.rows].map(x=><div className="money" key={x.month}><span>{label(x.month)} {x.month===when?'対策月':''}</span><b>{sign(x.q)+Math.abs(x.q)}個　{yen(x.q*catalog[i].price)}</b></div>)}</details>}
 <div className="sectiontop"><span>{stage}{state==='観察中'?' · '+label(when+3)+'に判定予定':''}</span>
 {!record.demo&&<button className="link" onClick={()=>edit({...record,editing:planKey(record),id:'edit'})}>対策を編集</button>}</div>
 </article>
}

function Transfer({entry,m,edit}){
 const {source,targets}=entry
 const [selected,choose]=useState(targets[0].site)
 const t=targets.find(x=>x.site===selected)??targets[0]
 return <div className="transfer">
 <h3><Lightbulb size={19}/>{catalog[source.i].name}　{source.demo?'検証例からの提案':'他営業所への提案'}</h3>
 <p>{offices[source.b]}で改善傾向が見られた対策「{source.plan}」</p>
 <div><select aria-label="提案先の営業所" value={t.site} onChange={e=>choose(+e.target.value)}>{targets.map(x=><option key={x.site} value={x.site}>{offices[x.site]}（{x.hits} / 3か月）</option>)}</select>
 <span>直近3か月の絶対差異額 {num(t.amount)}円</span>
 <button className="link" onClick={()=>edit(createDraft(source.i,t.site,m,source.plan))}>対策案を使う<ArrowRight/></button></div>
 </div>
}
export function Improvements({records,m,b,edit,detail,error,go}){
 const [demo,setDemo]=useState(false)
 const list=useMemo(()=>demo?examples:records,[demo,records])
 const visible=list.filter(x=>(b<0||x.b===b)&&x.when<=m).sort((x,y)=>y.when-x.when)
 const transfers=useMemo(()=>recommendations(list,m,b),[list,b,m])
 const count=state=>visible.filter(x=>evaluatePlan(x,m).state===state).length
 return <section className="panel improve">
 <div className="sectiontop"><h2>対策の効果を追跡</h2><div className="kinds">
 <button aria-pressed={!demo} onClick={()=>setDemo(false)}>登録した対策</button>
 <button aria-pressed={demo} onClick={()=>setDemo(true)}>検証例を見る</button></div></div>
 {error&&<p role="alert">保存内容を読み取れません。上書きを停止しました。</p>}
 <p className="caption">{demo?'架空の対策例です。2026年2月以降の名古屋・東京営業所で比較できます。':'対策はこのブラウザに保存されます。商品詳細から登録できます。'}</p>
 <div className="outcomes">{[['対策数',visible.length],['観察中',count('観察中')],['改善傾向',count('改善傾向')],['要確認',count('再点検')+count('横ばい')+count('再発を確認')]].map(([title,n])=><div key={title}>{title}<b>{n}</b></div>)}</div>
 <p className="caption">対策月を含む直前3か月と翌月からの3か月を比較します。差異が出た月数と絶対差異額の両方が減れば「改善傾向」です。因果関係は未確認です。</p>
 <div className="planGrid">{visible.map(r=><PlanCard key={planKey(r)} record={r} {...{m,detail,edit}}/>)}</div>
 {!visible.length&&<div className="empty">この月・営業所に表示できる対策はありません。{!demo&&<button className="link" onClick={()=>go('similar')}><Plus/>類似差異から対策を選ぶ</button>}</div>}
 {transfers.map(x=><Transfer entry={x} key={planKey(x.source)} {...{m,edit}}/>)}
 </section>
}
