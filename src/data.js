import recorded from './fabricRecord.json' with {type:'json'}
import sample from './packed.json' with {type:'json'}
export const server=import.meta.env?.MODE!=='publicdemo'&&typeof location!=='undefined'&&location.origin==='http://localhost:8765'
let data=sample
if(server){
 const res=await fetch('/api/data',{cache:'no-store'})
 if(res.ok)data=await res.json()
 else if(res.status!==404)throw Error('集計データを取得できませんでした')
}
export const originData=data.fabric
export const audit=server?(originData?.audit??null):recorded
export const operations=audit?.operations??null
export const operationSource=operations?(server?'Fabricで照合済み':'Fabric実測記録'):'手元で照合'
export const offices=data.offices
export const catalog=data.prods.map(([code,name,price,pack],i)=>({i,code,name,price,pack}))
export const names=catalog.map(p=>p.name)
export const num=x=>x.toLocaleString('ja-JP')
export const pct=x=>x.toFixed(2)+'%'
export const sign=x=>x>0?'+':x<0?'−':''
export const yen=x=>sign(x)+num(Math.abs(x))+'円'
export const man=x=>sign(x)+(Math.abs(x)/10000).toFixed(1)+'万円'
export const month=i=>new Date(2021,8+i,1)
export const label=i=>month(i).getFullYear()+'年'+(month(i).getMonth()+1)+'月'
export const span=(end,n)=>Array.from({length:n},(_,i)=>end-n+i+1)
export const latest=data.summary.length/offices.length-1

const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0)
let start=0
const ledgers=span(latest,latest+1).map(m=>offices.map((name,b)=>{
 const [items,count,net,gross]=operations?.periods[m*offices.length+b]??data.summary[m*offices.length+b]
 const lo=start
 start+=count
 return {m,b,name,items,count,net,...(gross!=null?{gross}:{}),rate:count*100/items,lo,hi:start}
}))
async function decode(str,Type){
 const raw=Uint8Array.fromBase64?Uint8Array.fromBase64(str):Uint8Array.from(atob(str),ch=>ch.charCodeAt(0))
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Type(await new Response(stream).arrayBuffer())
}
let ids,qty
export const ready=Promise.all([decode(data.sku,Uint16Array),decode(data.qty,Int8Array)]).then(([a,b])=>{
 if(a.length!==start||b.length!==start)throw Error('明細数が集計と一致しません')
 ids=a;qty=b
})
export function summary(m,b=-1){
 const all=ledgers[m]
 if(b>=0)return all[b]
 const count=sum(all,r=>r.count),items=sum(all,r=>r.items)
 return {b,name:'全営業所',items,count,rate:count*100/items,net:sum(all,r=>r.net)}
}
export function periodTotals(m,b){
 const all=operations?.periods
 if(!all)return null
 const rows=b<0?all.slice(m*100,m*100+100):[all[m*100+b]]
 const net=sum(rows,r=>r[2]),gross=sum(rows,r=>r[3])
 return {net,gross,hidden:sum(rows,r=>r[3]-Math.abs(r[2]))}
}
export function ranked(m){return [...ledgers[m]].sort((a,b)=>b.rate-a.rate)}
export function units(i,b,m){
 const block=ledgers[m][b]
 let l=block.lo,h=block.hi
 while(l<h){
  const k=(l+h)>>>1
  if(ids[k]<i) l=k+1
  else h=k
 }
 return l<block.hi&&ids[l]===i?qty[l]:0
}
export function facts(i,b,m){
 const branches=b<0?ledgers[m]:[ledgers[m][b]]
 return branches.map(({b,name})=>({b,name,net:units(i,b,m)*catalog[i].price})).filter(x=>x.net).sort((a,b)=>Math.abs(b.net)-Math.abs(a.net))
}
const cache=new Map()
export function products(m,b){
 const key=1000*m+b
 if(cache.has(key))return cache.get(key)
 const selected=b<0?ledgers[m]:[ledgers[m][b]]
 const n=catalog.length
 const totals=new Float64Array(n),sites=new Uint16Array(n),count=new Uint16Array(n),streak=new Uint16Array(n)
 const recent=new Int32Array(n).fill(-1),masks=new Uint16Array(n),trend=new Uint8Array(n*12)
 for(const {b:site} of selected){
  for(let t=0;t<12;t++){
   const {lo,hi}=ledgers[m-11+t][site]
   for(let k=lo;k<hi;k++){
    const i=ids[k]
    if(recent[i]!==site){recent[i]=site;sites[i]++;masks[i]=0}
    count[i]++
    masks[i]|=1<<t
    if((masks[i]&3584)===3584)streak[i]++
    trend[i*12+t]++
    totals[i]+=qty[k]*catalog[i].price
   }
  }
 }
 const rows=catalog.map(({i,code,name})=>{
  const values=trend.subarray(i*12,i*12+12)
  let months=0
  for(const c of values)if(c)months++
  return {i,code,name,count:count[i],sites:sites[i],months,net:totals[i],streak:streak[i],trend:values,change:values[11]-values[10]}
 }).sort((x,y)=>y.count-x.count||y.sites-x.sites||y.months-x.months||x.code.localeCompare(y.code))
 rows.forEach((p,j)=>p.rank=j+1)
 if(cache.size>=4)cache.delete(cache.keys().next().value)
 cache.set(key,rows)
 return rows
}
export function nationalRows(m,local,report=operations){
 const cloud=report?.ranks?.[m]
 if(!cloud)return local.slice(0,30)
 const lookup=new Map(local.map(p=>[p.i,p]))
 return cloud.map(([i,count,sites,months,net],j)=>({...lookup.get(i),rank:j+1,count,sites,months,net}))
}
const priorityCache=new Map()
export function priorityCount(m,b){
 const key=m*1000+b
 if(priorityCache.has(key))return priorityCache.get(key)
 const found=new Set()
 for(const {b:site,lo,hi} of b<0?ledgers[m]:[ledgers[m][b]]){
  let a=ledgers[m-1][site].lo,c=ledgers[m-2][site].lo
  const endA=ledgers[m-1][site].hi,endC=ledgers[m-2][site].hi
  for(let k=lo;k<hi;k++){
   while(a<endA&&ids[a]<ids[k])a++
   while(c<endC&&ids[c]<ids[k])c++
   if(a<endA&&c<endC&&ids[a]===ids[k]&&ids[c]===ids[k])found.add(ids[k])
  }
 }
 priorityCache.set(key,found.size)
 return found.size
}

// Compare only non-zero balances after corrections within the same SKU/site/month.
const family=catalog.map(p=>p.name.normalize('NFKC').replace(/\s*\d+(?:\.\d+)?\s*(?:kg|g|ml|l)(?=\s|\(|$)/gi,'').trim())
export const kinds=['規格違い','営業所間の過不足','ケース単位','同じ差異の反復']
export function similar(m,b=-1){
 const found=[]
 function add(kind,a,d){
  let months=1
  for(let t=m-1;t>=m-11;t--){
   if(units(a.i,a.b,t)===a.q&&(!d||units(d.i,d.b,t)===d.q))months++
  }
  if(kind===3&&months<3)return
  found.push({kind,a,d,months,impact:Math.abs(a.q*catalog[a.i].price)+(d?Math.abs(d.q*catalog[d.i].price):0)})
 }
 const other=new Map()
 for(const {b:site,lo,hi} of ledgers[m]){
  const local=new Map()
  const scoped=b===-1||b===site
  for(let k=lo;k<hi;k++){
   const i=ids[k],q=qty[k],a={i,q,b:site}
   if(scoped){
    if(Math.abs(q)%catalog[i].pack===0)add(2,a)
    add(3,a)
    const name=family[i]
    if(name){
     for(const d of local.get(name+'|'+(-q))||[]){
      if(catalog[i].name!==catalog[d.i].name)add(0,d,a)
     }
     const key=name+'|'+q
     if(!local.has(key))local.set(key,[])
     local.get(key).push(a)
    }
   }
   // Each signed balance is in [-127,127]. A stride of 256 keeps different SKUs disjoint.
   if(b!==-1&&site>b&&!other.has(i*256-q))continue
   for(const d of other.get(i*256-q)||[]){
    if(scoped||d.b===b)add(1,d.b===b||b===-1?d:a,d.b===b||b===-1?a:d)
   }
   if(b!==-1&&site>b)continue
   const key=i*256+q
   if(!other.has(key))other.set(key,[])
   other.get(key).push(a)
  }
 }
 return found.sort((x,y)=>y.months-x.months||y.impact-x.impact||x.a.b-y.a.b||x.a.i-y.a.i)
}

// Iterate only through balances actually observed in the requested month.
export function visitBalances(m,b,visit){
 for(const row of b<0?ledgers[m]:[ledgers[m][b]]){
  for(let j=row.lo;j<row.hi;j++)visit(ids[j],row.b)
 }
}
