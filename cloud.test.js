import test from 'node:test'
import assert from 'node:assert/strict'
import {audit,siteResult,aggregate,candidates,selectedMode} from './src/fabricResults.js'
import {latest,ready,units,catalog,summary,visitBalances} from './src/data.js'
import {outlook} from './src/forecast.js'
import {rules} from './src/adaptive.js'
import cases from './src/variants.json' with {type:'json'}
import trials from './pipeline/replicates.json' with {type:'json'}
await ready
test('recorded DAX offsets and 3-month recurrence match every site',()=>{
 assert.equal(siteResult(-1,latest),null)
 assert.equal(siteResult(0,latest-1),null)
 assert.deepEqual(aggregate(audit),{net:-82230,gross:89648670,hidden:85823260,repeat:482,flagged:16})
 for(const [b,site] of audit.sites.entries()){
  let gross=0
  const repeat=[]
  visitBalances(latest,b,i=>{
   gross+=Math.abs(units(i,b,latest))*catalog[i].price
   if(units(i,b,latest-2)&&units(i,b,latest-1))repeat.push(i)
  })
  assert.deepEqual(site.repeat,repeat)
  assert.equal(site.net,summary(latest,b).net)
  assert.equal(site.gross,gross)
  assert.equal(site.hidden,gross-Math.abs(site.net))
  assert.equal(site.positive-site.negative,site.net)
  assert.equal(site.flag,Math.abs(site.net)*100<=gross&&gross>0)
 }
})
test('all 15,000 DAX candidate ranks and 12,000 hit scores match the dashboard',()=>{
 for(const [b,site] of audit.sites.entries()){
  const local=outlook(latest,b)
  assert.deepEqual(site.scores,cases[0].sites[b].scores)
  assert.equal(selectedMode(site),local.review.next.mode)
  for(const key of rules)assert.deepEqual(candidates(site,key),local.candidates[key])
  assert.deepEqual(site.choices.slice(0,12).map(r=>rules[r[3]]),local.review.months.map(t=>t.mode))
 }
})
test('all 15 experiments: DAX choices and controlled comparisons match separate replay',()=>{
 assert.equal(trials.length,15)
 assert.equal(new Set(trials.map(x=>x.seed)).size,15)
 const best=arr=>arr.indexOf(Math.max(...arr))
 for(const c of audit.experiments.conditions){
  for(const {seed,hits} of c.runs){
   const source=trials.find(x=>x.seed===seed&&x.key===c.key)
   const out=Array(9).fill(0)
   for(const history of source.scores){
    const total=rows=>rules.map((_,j)=>rows.reduce((n,r)=>n+r[j],0))
    const first=total(history.slice(0,12))
    const select=t=>{
     const points=total([...history.slice(t-12,t),...history.slice(t-3,t)])
     return Math.max(...points)-points[0]>=4?best(points):0
    }
    for(let t=12;t<24;t++){
     const row=history[t]
     const picks=[best(first.slice(0,3)),best(first),select(12),select(t)]
     ;[...row,...picks.map(i=>row[i])].forEach((v,k)=>out[k]+=v)
    }
   }
   assert.deepEqual(out,hits)
  }
  for(const [name,i] of [['extra',6],['rule',7],['reviewed',8]]){
   const changes=c.runs.map(r=>r.hits[i]-r.hits[i-1])
   assert.deepEqual(c.summary[name],[Math.min(...changes),changes.reduce((x,y)=>x+y),Math.max(...changes)])
  }
 }
})
