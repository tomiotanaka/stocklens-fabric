import raw from './documents.json' with {type:'json'}
import {catalog,offices,units,sign,operations} from './data.js'

export const types=['売上','仕入','返品','在庫移動']
export const checks=['出荷記録と売上計上日を照合する','検品票と仕入計上日を照合する','返品受領票と在庫戻しの記録を確認する','両営業所で移動伝票と入出庫日を突き合わせる']
export const describeQty=q=>sign(q)+Math.abs(q)+'個'
const records=new Map(),cache=new Map()
raw.forEach(([m,k,b,to,i,physical,booked,day],index)=>{
 if(!records.has(m))records.set(m,[])
 records.get(m).push({m,k,b,to,i,physical,booked,day,id:['S','P','R','T'][k]+String(index+1).padStart(5,'0')})
})
// Signed stock difference = physical stock minus book stock. Each transfer
// is a single document, requiring corroboration at both ends.
export function reconcile(docs,balance){
 const total=new Map()
 const sum=(site,i,q)=>total.set(site+':'+i,(total.get(site+':'+i)||0)+q)
 for(const d of docs){
  const q=(d.physical-d.booked)*([0,3].includes(d.k)?-1:1)
  sum(d.b,d.i,q)
  if(d.k===3)sum(d.to,d.i,-q)
 }
 return docs.map(d=>{
  const side=site=>{
   const observed=balance(d.i,site,d.m),expected=total.get(site+':'+d.i)
   return {site,observed,expected,residual:observed-expected,agrees:expected!==0&&observed===expected}
  }
  const a=side(d.b),z=d.k===3?side(d.to):null
  const match=d.physical===d.booked?'計上済み':a.agrees&&(!z||z.agrees)?'数量一致':'要確認'
  return {...d,a,z,match}
 }).sort((x,y)=>order[x.match]-order[y.match]||Math.abs(y.physical-y.booked)-Math.abs(x.physical-x.booked)||x.id.localeCompare(y.id))
}
const order={'数量一致':0,'要確認':1,'計上済み':2}
export function fromFabric(docs,ledger){
 return docs.map(d=>{
  const [e,o,f,p,state]=ledger[Number(d.id.slice(1))-1]
  const side=(site,expected,observed)=>({site,expected,observed,residual:observed-expected,agrees:expected!==0&&expected===observed})
  return {...d,a:side(d.b,e,o),z:d.k===3?side(d.to,f,p):null,match:['計上済み','要確認','数量一致'][state]}
 }).sort((x,y)=>order[x.match]-order[y.match]||Math.abs(y.physical-y.booked)-Math.abs(x.physical-x.booked)||x.id.localeCompare(y.id))
}
const fixes=[
 '出荷完了と売上計上の件数を締め前に突合し、未計上分を担当者へ戻す',
 '検品完了の記録と仕入計上を日次で照合し、未処理分を翌朝確認する',
 '返品受領時に在庫への戻しを記録し、締め前に受領票と照合する',
 '出庫側と入庫側で同じ伝票番号を記録し、月末に双方の計上完了を確認する'
]
export function intervention(d){
 if(d.match!=='数量一致')return null
 const plan=d.id+'｜'+fixes[d.k]
 return {title:types[d.k]+'の計上ずれ',plan,check:checks[d.k]}
}
export function documents(m,b=-1){
 if(!cache.has(m)){
  if(cache.size>=4)cache.delete(cache.keys().next().value)
  const docs=records.get(m)??[]
  cache.set(m,operations?fromFabric(docs,operations.ledger):reconcile(docs,units))
 }
 return cache.get(m).filter(d=>b<0||d.b===b||d.to===b)
}
export function docEvidence(i,b,m){
 return documents(m,b).filter(d=>d.i===i&&d.match==='数量一致').map(d=>{
  const sku=catalog[i].name
  const explain=side=>offices[side.site]+'で'+Math.abs(side.observed)+'個'+(side.observed<0?'不足':'過剰')
  return {kind:4+d.k,title:types[d.k]+'の計上ずれ',site:b>=0?b:d.b,plan:intervention(d).plan,
   evidence:d.id+'（'+sku+'）は実績'+d.physical+'個、計上'+d.booked+'個。未計上分の合計と棚卸差異が一致。'+explain(d.a)+(d.z?'、'+explain(d.z):'')+'。'}
 })
}
