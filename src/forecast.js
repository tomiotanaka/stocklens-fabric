import {rules,replay} from './adaptive.js'
import {substitutions,missed} from './diagnosis.js'
import {catalog,span,visitBalances,units,offices} from './data.js'

export const models={base:'直近12か月',long:'全期間',weighted:'直近3か月を加重'}
const n=catalog.length
const byCode=(i,j)=>catalog[i].code.localeCompare(catalog[j].code)
const ordered=(list,fn)=>list.slice().sort(fn).slice(0,30)
function options(cutoff,b,visit){
 const season=new Uint16Array(n),half=new Uint16Array(n)
 const history=new Uint32Array(n),year=new Uint16Array(n),sites=new Uint16Array(n)
 const months=new Uint8Array(n),recent=new Uint16Array(n),last=new Int32Array(n).fill(-1)
 const flags=b<0?new Uint8Array(offices.length*n):null
 const seen=[],annual=[]
 for(let t=0;t<=cutoff;t++){
  const lag=cutoff+1-t
  const sameSeason=lag>=11&&((lag+1)%12<=2)
  visit(t,b,(i,site)=>{
   if(sameSeason)season[i]++
   if(lag<=6)half[i]++
   if(!history[i]++)seen.push(i)
   if(t<=cutoff-12)return
   if(!year[i]++)annual.push(i)
   if(t>cutoff-3)recent[i]++
   if(last[i]!==t){months[i]++;last[i]=t}
   if(b>=0)sites[i]=1
   else{
    const key=site*n+i
    if(!flags[key]){flags[key]=1;sites[i]++}
   }
  })
 }
 // Only candidates tied at or above the 30th score need secondary ranking.
 function top(pool,score,tie){
  const best=Array(30).fill(0)
  for(const i of pool){
   const v=score(i)
   if(v<=best[0])continue
   let k=0
   while(k<29&&best[k+1]<v){best[k]=best[k+1];k++}
   best[k]=v
  }
  return ordered(pool.filter(i=>score(i)>=best[0]),(i,j)=>score(j)-score(i)||tie(i,j)).map(i=>({
   i,history:history[i],year:year[i],recent:recent[i],season:season[i],half:half[i],score:score(i)
  }))
 }
 const tie=(i,j)=>year[j]-year[i]||byCode(i,j)
 return {
  base:top(annual,i=>year[i],(i,j)=>sites[j]-sites[i]||months[j]-months[i]||byCode(i,j)),
  long:top(seen,i=>history[i],tie),
  weighted:top(seen,i=>history[i]+recent[i],tie),
  season:top(seen,i=>season[i],tie),
  trend:top(annual,i=>half[i]+2*recent[i],tie)
 }
}
export function rankAt(cutoff,b,visit=visitBalances){
 const choices=options(cutoff,b,visit)
 return {predicted:choices.weighted,baseline:choices.base.map(x=>x.i),choices}
}
const cache=new Map()
const keys=Object.keys(models)
export function choose(trials){
 // Fixed tie order. Do not use future amounts to resolve ties.
 const order=['long','weighted','base']
 const total=k=>trials.reduce((s,t)=>s+t[k].hits,0)
 return order.reduce((a,k)=>total(k)>total(a)?k:a)
}
export function scoreTrial(target,b,visit=visitBalances){
 const choices=options(target-1,b,visit)
 const wanted=new Set(rules.flatMap(k=>choices[k].map(x=>x.i)))
 const amounts=new Map()
 visit(target,b,(i,site,quantity)=>{
  if(wanted.has(i))amounts.set(i,(amounts.get(i)??0)+Math.abs(quantity??units(i,site,target))*catalog[i].price)
 })
 const row=b<0?{target}:{target,choices,amounts}
 for(const key of rules){
  const amountsOf=choices[key].map(({i})=>amounts.get(i)??0)
  row[key]={hits:amountsOf.filter(Boolean).length,amount:amountsOf.reduce((x,y)=>x+y,0)}
 }
 return row
}
export function outlook(m,b){
 const key=m+':'+b
 if(cache.has(key))return cache.get(key)
 const history=span(m,Math.min(24,m-11)).map(target=>scoreTrial(target,b))
 const training=history.slice(0,-12),test=history.slice(-12)
 // Use a conservative baseline if a full selection window isn't yet available.
 const chosen=training.length===12?choose(training):'base'
 const next=choose(test)
 const trials=test.map(t=>({target:t.target,hits:t[chosen].hits,base:t.base.hits,
   amount:t[chosen].amount,prior:t.base.amount,size:30}))
 const candidates=options(m,b,visitBalances)
 const alternative=chosen==='long'?'base':chosen
 const differences=b<0?[]:test.map(t=>substitutions(t,alternative))
 const result={review:replay(history),misses:b<0?[]:missed(test,chosen),rows:candidates[next],candidates,differences,alternative,trials,chosen,next,training:training.length,
    size:30*trials.length,methods:{}}
 for(const col of ['hits','base','amount','prior'])result[col]=trials.reduce((s,t)=>s+t[col],0)
 for(const k of keys)result.methods[k]={
  train:training.reduce((s,t)=>s+t[k].hits,0),hits:test.reduce((s,t)=>s+t[k].hits,0),
  amount:test.reduce((s,t)=>s+t[k].amount,0)}
 if(cache.size>=210)cache.delete(cache.keys().next().value)
 cache.set(key,result)
 return result
}
export function tally(reports){
 const result={hits:0,base:0,amount:0,prior:0,size:0,win:0,tie:0,loss:0,allocation:{base:0,long:0,weighted:0},methods:{}}
 for(const k of keys)result.methods[k]={hits:0,amount:0}
 for(const r of reports){
  for(const col of ['hits','base','size','amount','prior'])result[col]+=r[col]
  result[r.hits>r.base?'win':r.hits===r.base?'tie':'loss']++
  result.allocation[r.chosen]++
  for(const k of keys)for(const col of ['hits','amount'])result.methods[k][col]+=r.methods[k][col]
 }
 return result
}
