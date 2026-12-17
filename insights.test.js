import test from 'node:test'
import assert from 'node:assert/strict'
import {ready,products,span,visitBalances,units} from './src/data.js'
import {causes,evaluatePlan,recommendations,examples,usable} from './src/insights.js'
import {rankAt,outlook} from './src/forecast.js'
await ready
test('explanations use measured quantities and opposite sides, never hard-coded product hints',()=>{
 const rules=causes(0,0,59)
 assert.match(rules[0].evidence,/200gが12個不足.*250gが12個過剰.*12か月一致/)
 assert.match(causes(1,0,59)[0].evidence,/福岡.*11個不足.*大阪.*11個過剰/)
 assert(rules.some(x=>x.kind===2)&&rules.some(x=>x.kind===3))
 assert.deepEqual(causes(2,2,59),[])
})
test('no premature improvement, equal periods, no missing months treated as 0',()=>{
 const [ok,unchanged]=examples
 assert.equal(evaluatePlan(ok,52).state,'対象月より後')
 assert.equal(evaluatePlan(ok,53).after.n,0)
 assert.equal(evaluatePlan(ok,55).state,'観察中')
 assert.equal(evaluatePlan({...ok,stage:'対応中'},59).state,'対応中')
 const result=evaluatePlan(ok,59)
 assert.deepEqual([result.state,result.before.hits,result.after.hits,result.later.n],['改善傾向',3,0,3])
 assert.equal(result.before.amount,Array.from([51,52,53],m=>Math.abs(units(2,2,m))*1650).reduce((a,b)=>a+b))
 assert.equal(evaluatePlan(unchanged,59).state,'横ばい')
 assert.equal(evaluatePlan({...ok,when:59},59).state,'観察中')
 assert.equal(usable({...ok,b:-1},59),false)
})
test('recommend only to other branches with repeated issues and no equivalent intervention',()=>{
 const [good,bad]=examples
 assert.equal(recommendations([good],55).length,0)
 assert.equal(recommendations([bad],59).length,0)
 const list=recommendations(examples,59)
 assert.equal(list.length,1)
 assert(list[0].targets.every(t=>t.site!==2&&t.hits>=2))
 assert.equal(recommendations(examples,59,2).length,1)
 assert.equal(recommendations(examples,59,3)[0].targets[0].site,3)
 assert.equal(recommendations([...examples,{...good,b:3,when:59}],59,3).length,0)
})
test('time cutoff, historical window and exact existing ranking comparator',()=>{
 for(const b of [-1,0,99])for(const m of [22,47,58]){
  const seen=[]
  const {baseline,predicted}=rankAt(m,b,(t,b,fn)=>{assert(t<=m);seen.push(t);visitBalances(t,b,fn)})
  assert.deepEqual(seen,span(m,m+1))
  assert.deepEqual(baseline,products(m,b).slice(0,30).map(x=>x.i))
  assert.equal(new Set(predicted.map(x=>x.i)).size,30)
  for(const p of predicted)assert.equal(p.history+p.recent,p.score)
 }
})
test('rolling test evaluates actual future balances with an independent count',()=>{
 const result=outlook(59,0)
 assert.equal(result.trials.length,12)
 assert.deepEqual([result.hits,result.base,result.size],[127,106,360])
 for(const r of result.trials){
  const preds=rankAt(r.target-1,0).choices[result.chosen]
  assert.equal(r.hits,preds.filter(({i})=>!!units(i,0,r.target)).length)
  assert.equal(r.base,products(r.target-1,0).slice(0,30).filter(x=>!!units(x.i,0,r.target)).length)
 }
})
