import {reconcile,needsReceipt} from './reconcile.js'
import {confidence} from './reviews.js'

// Fixed evaluation set. Never use the cause label to choose a candidate.
export function fixtures(seed=20261218){
 const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 const qty=()=>1+Math.floor(random()*12)
 const noise=()=>random()<.1?(random()<.5?-1:1):0
 return Array.from({length:1000},(_,j)=>{
  const truth=random()<.2,amount=qty(),split=amount>1&&random()<.15
  const from=truth?-amount:-qty(),to=truth?amount:qty()
  return [j+1,truth,from+noise(),random()<.05?null:to+noise(),split?[1,amount-1]:[amount]]
 })
}
export function inspect([name,truth,left,right,docs]){
 const inventory=[left,right].flatMap((qty,i)=>qty==null?[]:[{site:String(i),month:'08',sku:'A',qty}])
 const ledger=docs.map((done,i)=>({site:'0',dest:'1',month:'08',id:String(i),sku:'A',done,posted:0,kind:'移動',unit:'個'}))
 const row=reconcile({inventory,ledger},'08','',true)[0]
 return {name,truth,source:+row[5]===left,both:row[0].includes('一致'),single:confidence(row)==='両端・単独',withMissing:row[0].includes('一致')||needsReceipt(row)}
}
export const methods=['source','both','single','withMissing']
export function confusion(examples){
 return methods.map(key=>{
  const cells={tp:0,fp:0,fn:0,tn:0}
  for(const r of examples)cells[r[key]?(r.truth?'tp':'fp'):(r.truth?'fn':'tn')]++
  return cells
 })
}
export function flags(rows){
 return rows.map(r=>[r.name,+r.truth,...methods.map(k=>+r[k])])
}
