import {docEvidence} from './documents.js'
import {catalog,similar,offices,units,span,facts} from './data.js'

const rules=[
 ['規格の取り違え','棚札を規格別に色分けし、保管場所を分ける'],
 ['移動伝票の未処理・計上先違い','両営業所で移動伝票と入出庫日を突き合わせる'],
 ['ケース・バラの換算違い','ケース入数を棚札に明記し、入力単位を統一する'],
 ['計数手順や定期処理のずれ','別の担当者が再計数し、締め時刻と伝票を照合する']
]
const fallback='現物を再計数し、入出庫伝票と照合する'
const memo=new Map()
export function causes(i,b,m){
 const key=m+':'+b
 if(!memo.has(key)){
  const index=new Map()
  for(const r of similar(m,b)){
   for(const side of [r.a,r.d]){
    if(!side||(b>=0&&side.b!==b))continue
    if(!index.has(side.i))index.set(side.i,new Map())
    const byType=index.get(side.i)
    if(!byType.has(r.kind))byType.set(r.kind,r)
   }
  }
  if(memo.size>=3)memo.delete(memo.keys().next().value)
  memo.set(key,index)
 }
 const matches=[...(memo.get(key).get(i)?.values()??[])]
 const describe=x=>offices[x.b]+'の'+catalog[x.i].name+'が'+Math.abs(x.q)+'個'+(x.q<0?'不足':'過剰')
 const patterns=matches.map(({kind,a,d,months})=>{
  const [title,plan]=rules[kind]
  const pack=kind===2?'。'+catalog[a.i].pack+'個入で'+Math.abs(a.q)/catalog[a.i].pack+'ケース分':''
  return {title,plan,kind,months,site:a.i===i?a.b:d.b,
   evidence:describe(a)+(d?'、'+describe(d):'')+pack+'。直近12か月で'+months+'か月一致。'}
 })
 const docs=docEvidence(i,b,m)
 return docs.length?[docs[0],...patterns]:patterns
}
export function advice(i,b,m){
 const lead=causes(i,b,m)[0]
 return lead?lead.title+'の可能性。'+lead.evidence+' '+lead.plan+'。':fallback+'。この月の情報では原因を絞れません。'
}
export function defaultSite(i,b,m){
 return b>=0?b:causes(i,b,m)[0]?.site??facts(i,-1,m)[0]?.b??-1
}
export function recommended(i,b,m){return causes(i,b,m)[0]?.plan??fallback}

// Interventions are applied after the selected count. No future periods are consulted.
export function evaluatePlan(record,m){
 const {i,b,when,stage}=record
 if(m<when)return {state:'対象月より後',before:null,after:null}
 function sample(first,n){
  const rows=Array.from({length:n},(_,k)=>{
   const month=first+k,q=units(i,b,month)
   return {month,q,yen:Math.abs(q)*catalog[i].price}
  })
  return {rows,n,hits:rows.filter(r=>r.q!==0).length,amount:rows.reduce((a,x)=>a+x.yen,0)}
 }
 const before=sample(when-2,3)
 if(stage!=='対応済み')return {state:stage,before,after:null}
 const after=sample(when+1,Math.min(3,m-when))
 const later=sample(when+4,Math.max(0,m-when-3))
 const state=after.n<3?'観察中':
  !before.hits?'比較対象なし':
  after.hits<before.hits&&after.amount<before.amount?
   (later.hits?'再発を確認':'改善傾向'):
  after.hits>before.hits||after.amount>before.amount?'再点検':'横ばい'
 return {state,before,after,later}
}
export function recommendations(records,m,scope=-1){
 const out=[]
 for(const source of records){
  const effect=evaluatePlan(source,m)
  if(effect.state!=='改善傾向')continue
  const {i,b}=source
  const targets=[]
  for(let site=0;site<offices.length;site++){
   if(site===b||(scope>=0&&b!==scope&&site!==scope))continue
   if(records.some(r=>r.i===i&&r.b===site&&r.when<=m&&
      (r.stage!=='対応済み'||r.plan===source.plan)))continue
   const values=span(m,3).map(d=>units(i,site,d))
   const hits=values.filter(Boolean).length
   if(hits>=2)targets.push({site,hits,amount:values.reduce((a,v)=>a+Math.abs(v),0)*catalog[i].price})
  }
  targets.sort((x,y)=>y.hits-x.hits||y.amount-x.amount||x.site-y.site)
  if(targets.length)out.push({source,targets,effect})
 }
 return out
}

export const examples=[
 {i:2,b:2,when:53,stage:'対応済み',plan:'棚札に規格と単位を併記する',demo:true},
 {i:2,b:3,when:53,stage:'対応済み',plan:'棚卸し前に担当者へ注意を呼びかける',demo:true}
]
export const planKey=x=>[x.b,x.i,x.when].join('-')
export function usable(x,last){
 return x&&Number.isInteger(x.i)&&!!catalog[x.i]&&Number.isInteger(x.b)&&!!offices[x.b]&&
  Number.isInteger(x.when)&&x.when>=2&&x.when<=last&&typeof x.plan==='string'&&x.plan.trim().length>0&&x.plan.length<=200&&
  ['未対応','対応中','対応済み'].includes(x.stage)
}
