import {reconcile} from './reconcile.js'
import {reviewRows} from './reviews.js'
import {textBook} from './importFiles.js'
import {emptyData,headerAt,detect,merge,convert} from './importModel.js'

export const walk={
 inventory:'月,営業所,品番,商品名,差異\n202609,福岡,001,片栗粉,-11\n202609,大阪,001,片栗粉,11\n202609,福岡,002,精米,-2\n202610,福岡,001,片栗粉,-1\n202610,大阪,001,片栗粉,1\n202610,福岡,002,精米,-2\n202610,神戸,003,小麦粉,5',
 ledger:'月,伝票番号,種別,営業所,移動先,品番,実績,計上\n202609,T01,移動,福岡,大阪,001,11,0\n202609,T02,売上,福岡,,002,2,0\n202610,T03,売上,福岡,,002,2,0\n202610,T04,仕入,神戸,,003,6,0',
 note:'9月は2拠点、10月は3拠点。9月の移動伝票を対策済みにして、11月の点検順を比べます。'
}
export function sampleData(example=walk){
 let data=emptyData()
 for(const type of ['inventory','ledger']){
  const book=textBook(example[type],'合成データ'),rows=book.sheet(),cfg=detect(headerAt(rows,0))
  if(type==='inventory'&&example.method)cfg.method=example.method
  data=merge(data,convert(rows,0,cfg,book,data),false)
 }
 return data
}
function ordinal(month){
 const [year,m]=month.split('-').map(Number)
 return year*12+m-1
}
export function flexPlan(data,marks=new Map(),company=''){
 const months=[...new Set([...data.inventory.values()].map(x=>x.month))].sort()
 if(!months.length||!data.ledger.size)throw Error('棚卸しと伝票を両方取り込んでください。')
 if([...data.ledger.values()].some(t=>!months.includes(t.month)))throw Error('伝票のある月の棚卸しが必要です。')
 const origin=ordinal(months[0]),last=ordinal(months.at(-1))-origin
 if(last>=60)throw Error('月次比較は最初の月から60か月以内に絞ってください。')
 const sites=new Map(),items=new Map(),names=new Map(),inv=[],docs=[],labels=[],balances=new Map(),legs=new Map()
 function id(map,x){if(!map.has(x))map.set(x,map.size+1);return map.get(x)}
 for(const r of data.inventory.values()){
  const m=ordinal(r.month)-origin,b=id(sites,r.site),k=id(items,r.sku)
  inv.push([m,b,k,r.qty]);balances.set([m,b,k].join(),r.qty);names.set(k,r.name||r.sku)
 }
 for(const month of months){
  const m=ordinal(month)-origin
  for(const d of reviewRows([company,data.source],month,reconcile(data,month,'',true))){
   const r=d.row,q=(r[15]-r[16])*(['売上','移動'].includes(r[2])?-1:1)
   if(!q)continue
   const a=id(sites,r[4]),b=r[7]?id(sites,r[7]):0,k=id(items,d.sku)
   names.set(k,names.get(k)||d.sku)
   docs.push([m,docs.length+1,k,a,b,q,marks.get(d.key)?.[0]??0])
   labels.push({...d,month})
   for(const [site,v] of [[a,q],[b,-q]])if(site){
    const key=[m,site,k].join()
    legs.set(key,(legs.get(key)||0)+v)
   }
  }
 }
 if(!docs.length)throw Error('実績と計上に差がある伝票がありません。')
 const input=JSON.stringify([1,inv,docs])
 if(input.length>4000000)throw Error('月次計算用の数値ファイルが4 MBを超えます。対象期間を短くしてください。')
 const totals=new Map()
 const rows=docs.map(([m,n,k,a,b,,state])=>{
  const keys=[a,b].filter(Boolean).map(s=>[m,s,k].join())
  const missing=keys.some(x=>!balances.has(x))
  const match=missing?-1:Number(keys.every(x=>legs.get(x)!==0&&legs.get(x)===balances.get(x)))
  const next=[a,b].filter(Boolean).map(s=>balances.get([m+1,s,k].join()))
  const follow=m===last?-2:next.includes(undefined)?-1:Number(next.some(x=>x!==0))
  const weight=state===2?3:state===1?2:state===3&&follow===1?1:0
  if(m>last-3){
   const t=totals.get(k)||{k,count:0,weight:0}
   t.count++;t.weight=Math.max(t.weight,weight);totals.set(k,t)
  }
  return [m,n,k,match,follow,weight]
 })
 const order=[...totals.values()].sort((a,b)=>b.weight-a.weight||b.count-a.count||a.k-b.k)
 const ranks=new Map(order.map((x,i)=>[x.k,i+1]))
 for(const r of rows)r.push(r[0]>last-3?ranks.get(r[2]):0)
 return {input,rows,labels,names,order,months,sites:sites.size,nextMonth:new Date(Date.UTC(Math.floor((origin+last)/12),(origin+last)%12+1,1)).toISOString().slice(0,7)}
}
export async function flexHash(input){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}
export function sameResult(rows,reply,key){
 return reply?.key===key && JSON.stringify(rows)===JSON.stringify(reply.rows)
}
