import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './src/variants.json' with {type:'json'}
import {review,rules,replay} from './src/adaptive.js'
import {summarize,decisionAt,conditions} from './src/experiment.js'
import {ready} from './src/data.js'
import {outlook} from './src/forecast.js'
await ready
const trial=(target,season)=>({target,...Object.fromEntries(rules.map(k=>[k,{hits:k==='season'?season:0,amount:0}]))})
test('recent scores double, ties and small differences prefer history, incomplete windows fall back',()=>{
 const months=Array.from({length:12},(_,j)=>trial(j,0))
 months[0]=trial(0,3)
 assert.equal(review(months).mode,'long')
 months[0]=trial(0,0)
 months[11]=trial(11,2)
 assert.equal(review(months).mode,'season')
 assert.equal(review(months.slice(1)).mode,'long')
 assert.equal(review([trial(-1,30),...months]).scores.season,4)
})
test('target and future results cannot choose the target method',()=>{
 const history=Array.from({length:24},(_,j)=>trial(j,0))
 history[12]=trial(12,30)
 const r=replay(history)
 assert.equal(r.months[0].mode,'long')
 assert.equal(r.months[1].mode,'season')
 assert.equal(r.months[0].hits,0)
 assert.equal(r.next.mode,'season')
})
test('the five 3M fixtures keep 36,000 slots each with independent SQL results',()=>{
 assert.deepEqual(cases.map(x=>x.key),Object.keys(conditions))
 assert.equal(cases.reduce((n,c)=>n+c.lines,0),15000000)
 const expected=[
  [10451,10412,9256,9158,6503,10397,10435,10435,115],
  [2924,2927,2898,3000,2939,2889,2989,3050,311],
  [3890,4629,2934,21130,2402,4564,21130,21130,0],
  [704,3496,3150,540,6657,3432,6657,6657,0],
  [8749,8893,9303,8173,7716,8966,8838,9117,193]]
 cases.forEach((c,i)=>{
  const r=summarize(c)
  assert.deepEqual([c.lines,c.balances,r.size],[3000000,2800460,36000])
  assert.deepEqual([...Object.values(r.hits),r.changes],expected[i])
  for(const [b,s] of c.sites.entries()){
   assert.equal(s.scores.length,24)
   assert.equal(s.months.length,12)
   assert.equal(new Set(s.list).size,30)
   assert.ok(s.list.every(i=>Number.isInteger(i)&&i>=0&&i<30000))
   assert.equal(s.next,decisionAt(s).mode)
   s.months.forEach((mode,j)=>assert.equal(mode,decisionAt(s,j+12).mode))
   const site=summarize(c,b)
   assert.equal(site.months.reduce((n,m)=>n+m.auto,0),site.hits.adaptive)
  }
 })
})
test('the dashboard and the verified original agree at all 100 branches',()=>{
 cases[0].sites.forEach((s,b)=>{
  const v=outlook(59,b)
  assert.equal(s.next,v.review.next.mode)
  assert.deepEqual(s.months,v.review.months.map(m=>m.mode))
  assert.equal(v.review.hits,summarize(cases[0],b).hits.adaptive)
  assert.deepEqual(s.list,v.candidates[s.next].map(p=>p.i))
  assert.equal(v.review.months[0].mode,outlook(47,b).review.next.mode)
 })
})
