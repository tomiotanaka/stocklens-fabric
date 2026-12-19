import {needsReceipt} from './reconcile.js'
import {inspect} from './proof.js'

export const band = row => needsReceipt(row) ? '入庫明細なし' :
 row[0].includes('一致') ? '数量一致' : 'その他の不一致'

// Prior months only. A repeated SKU with multiple vouchers is counted per voucher.
// States 2 and 3 are evidence of a related case, 4 is unrelated.
export function historyFor(labels,marks,selection) {
 const sites=new Map(), group=band(selection.row)
 const empty=site=>({site,related:0,done:0,total:0})
 const all=empty('全営業所')
 for(const d of labels){
  if(d.month>=selection.month||d.row[2]!==selection.row[2]||band(d.row)!==group)continue
  const site=d.row[4], stat=sites.get(site)||empty(site)
  sites.set(site,stat)
  const flag=marks.get(d.key)?.[0]
  for(const x of [all,stat]){
   x.total++
   if([2,3,4].includes(flag))x.done++
   if(flag===2||flag===3)x.related++
  }
 }
 const own=sites.get(selection.row[4])||empty(selection.row[4])
 sites.set(own.site,own)
 return {group,own,all,sites:[...sites.values()].sort((a,b)=>b.total-a.total||a.site.localeCompare(b.site,'ja'))}
}

export function evidence(x){
 if(!x.done)return '判定なし'
 if(x.done<20)return '判定20件未満'
 if(x.done*2<x.total)return '判定が半数未満'
 return '参照可'
}

export function asCSV(input){
 const [,inv,docs]=JSON.parse(input)
 const csv=['kind,period,site,item,balance,doc,destination,gap,decision',
  ...inv.map(([m,a,k,q])=>[0,m,a,k,q,0,0,0,0].join(',')),
  ...docs.map(([m,d,k,a,b,q,s])=>[1,m,a,k,0,d,b,q,s].join(','))].join('\n')+'\n'
 if(csv.length>6000000)throw Error('CSVが6 MBを超えます。対象月を絞ってください。')
 return csv
}

// Keep all nuisance variables identical across scenarios, including the split flag.
// Unlike the original 1,000-case test, this generator consumes both decoy draws every time.
export function simulate(rate,omitZero=false){
 if(![1,5,20].includes(rate))throw Error('Unknown scenario')
 const counts=Array.from({length:3},()=>({picked:0,miss:0,falseAlarm:0,docs:0}))
 let moves=0,missing=0
 for(let seed=701;seed<=800;seed++){
  let state=seed
  const rand=()=> (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296
  const units=()=>1+Math.floor(rand()*12)
  const error=()=>rand()<.1?(rand()<.5?-1:1):0
  for(let i=1;i<=1000;i++){
   const truth=rand()<rate/100,n=units(),split=n>1&&rand()<.15,f=units(),t=units()
   const left=(truth?-n:-f)+error(),right=(truth?n:t)+error(),absent=rand()<.05||(omitZero&&right===0)
   const docs=split?[1,n-1]:[n]
   const result=inspect([i,truth,left,absent?null:right,docs])
   if(truth)moves++
   if(absent)missing++
   for(const [j,k] of ['source','both','withMissing'].entries()){
    const row=counts[j]
    if(result[k]){
     row.picked++
     row.docs+=docs.length
     if(!truth)row.falseAlarm++
    }else if(truth)row.miss++
   }
  }
 }
 const extra=counts[2].picked-counts[1].picked,recovered=counts[1].miss-counts[2].miss
 return {rate,omitZero,moves,missing,extra,recovered,counts}
}
