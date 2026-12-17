// Compare two 30-slot lists for the SAME office and month. Outcomes never affect ranking.
function side(){
 return {slots:0,hits:0,older:0,year:0,recent:0,core:0,coreHits:0,amount:0}
}
export function substitutions(trial,method){
 const {choices,amounts,target}=trial
 const result={target,method,long:side(),other:side(),examples:[]}
 for(const [key,rival,name] of [['long',method,'long'],[method,'long','other']]){
  const selected=new Set(choices[rival].map(p=>p.i))
  const v=result[name]
  for(const p of choices[key]){
   if(selected.has(p.i))continue
   const amount=amounts.get(p.i)??0
   v.slots++
   v.year+=p.year
   v.recent+=p.recent
   v.older+=p.history-p.year
   v.hits+=Number(amount>0)
   v.amount+=amount
   // The synthetic generator assigns a separate recurrence process to the first 30 SKUs.
   if(p.i<30){v.core++;v.coreHits+=Number(amount>0)}
   if(amount)result.examples.push({...p,amount,name,target})
  }
 }
 return result
}
export function combine(rows){
 const result={long:side(),other:side()}
 for(const r of rows)for(const name of ['long','other']){
  for(const k in result[name])result[name][k]+=r[name][k]
 }
 return result
}
export function cohorts(results){
 return ['base','weighted','long'].map(key=>{
  const sites=results.map((r,b)=>({r,b,delta:r.hits-r.methods.long.hits})).filter(s=>s.r.chosen===key)
    .sort((a,b)=>a.delta-b.delta||a.b-b.b)
  return {key,sites,delta:sites.reduce((n,s)=>n+s.delta,0),
   train:sites.reduce((n,{r})=>n+r.methods[key].train-r.methods.long.train,0),
   ...combine(key==='long'?[]:sites.flatMap(s=>s.r.differences))}
 }).filter(x=>x.sites.length).sort((a,b)=>a.delta-b.delta)
}

// Only use prior counts to describe a miss. A zero balance is not proof of a root cause.
export function missed(test,chosen){
 const buckets=new Map()
 for(const {target,choices,amounts} of test){
  const list=choices[chosen]
  const cutoff=list.at(-1).score
  for(const p of list){
   if(amounts.has(p.i))continue
   const key=p.recent===0?'quiet':p.score===cutoff?'border':'active'
   if(!buckets.has(key))buckets.set(key,[])
   buckets.get(key).push({i:p.i,target,year:p.year,recent:p.recent,score:p.score,cutoff})
  }
 }
 return Array.from(buckets,([key,rows])=>({key,rows})).sort((a,b)=>b.rows.length-a.rows.length)
}
