// A reserve is a minimum, not a prohibition on finding the same SKU by frequency.
export function allocate(items,reserve){
 if(!Number.isInteger(reserve)||reserve<0||reserve>5)throw Error('確保できる枠は0〜5品です。')
 const base=[...items].sort((a,b)=>b.count-a.count||a.k-b.k)
 if(new Set(base.map(x=>x.k)).size!==base.length)throw Error('商品が重複しています。')
 const first=base.filter(x=>x.weight>0).sort((a,b)=>b.weight-a.weight||b.count-a.count||a.k-b.k).slice(0,reserve)
 const selected=new Set(first.map(x=>x.k))
 return {held:first.length,rows:first.concat(base.filter(x=>!selected.has(x.k))).slice(0,5)}
}

export function monthlyFacts(docs,ledger){
 if(docs.length!==ledger?.length)throw Error('伝票と照合結果の行数が異なります。')
 const facts=Array.from({length:48},()=>new Map())
 docs.forEach(([m,,,,k,physical,booked],i)=>{
  if(m>=48)return
  const state=ledger[i]?.[4]
  if(![0,1,2].includes(state)||(state===0)!==(physical===booked))throw Error('伝票の計上状態が異なります。')
  if(!state)return
  const cell=facts[m].get(k)||{count:0,hits:0}
  cell.count++
  if(state===2)cell.hits++
  facts[m].set(k,cell)
 })
 return facts
}

export function forecastFive(history,reserve){
 if(history.length!==3)throw Error('直前の3か月が必要です。')
 const pool=new Map()
 for(const month of history)for(const [k,{count}] of month)pool.set(k,(pool.get(k)||0)+count)
 return allocate([...pool].map(([k,count])=>({k,count,weight:Number(history[2].get(k)?.hits>0)})),reserve)
}

export function backtest(months){
 return Array.from({length:6},(_,reserve)=>{
  const rows=[]
  for(let m=3;m<months.length;m++){
   const pick=forecastFive(months.slice(m-3,m),reserve)
   const ids=pick.rows.map(x=>x.k)
   const truth=[...months[m].values()].reduce((s,x)=>s+x.hits,0)
   const sum=field=>ids.reduce((s,k)=>s+(months[m].get(k)?.[field]||0),0)
   const hits=sum('hits')
   rows.push({m,reserve,held:pick.held,ids,hits,miss:truth-hits,checked:sum('count'),repeat:pick.rows.filter(x=>x.weight).length})
  }
  const sum=field=>rows.reduce((s,x)=>s+x[field],0)
  return {reserve,rows,hits:sum('hits'),miss:sum('miss'),checked:sum('checked'),held:sum('held'),repeat:sum('repeat')}
 })
}
export function signatures(results){
 return results.flatMap(x=>x.rows.map(r=>[r.reserve,r.m,...[...r.ids].sort((a,b)=>a-b),r.hits,r.checked,r.held]))
}

// Every qualifying voucher for a selected SKU in a given month is inspected.
export function overlap(base,picked,months){
 const changes=picked.rows.map((r,i)=>{
  const a=base.rows[i]
  if(a.m!==r.m)throw Error('対象月が異なります。')
  const exclusive=(x,y)=>x.ids.filter(k=>!y.ids.includes(k)&&months[r.m].get(k)?.hits>0)
  const added=exclusive(r,a),removed=exclusive(a,r)
  const shared=r.ids.reduce((s,k)=>s+(a.ids.includes(k)?months[r.m].get(k)?.hits||0:0),0)
  return {m:r.m,added,removed,shared}
 })
 const common=changes.reduce((s,r)=>s+r.shared,0)
 return {common,baseOnly:base.hits-common,pickedOnly:picked.hits-common,changes}
}
