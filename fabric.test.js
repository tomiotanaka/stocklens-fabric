import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {ready,similar,products,units,catalog} from './src/data.js'
import expected from './pipeline/expected.json' with {type:'json'}
await ready
test('all four candidate types reflect signed, SKU-specific balances',()=>{
 const all=similar(59)
 assert.deepEqual([0,1,2,3].map(i=>all.filter(x=>x.kind===i).length),[6922,10312,2,858])
 const seen=new Set()
 for(const {kind,a,d,months} of all){
  const key=[kind,a.b,a.i,d?.b,d?.i].join()
  assert(!seen.has(key));seen.add(key)
  assert.equal(a.q,units(a.i,a.b,59))
  assert(months>=1&&months<=12)
  if(d){
   assert.equal(d.q,units(d.i,d.b,59))
   assert.equal(a.q,-d.q)
   assert.equal(kind===1,a.i===d.i)
   assert.equal(kind===0,a.b===d.b)
  }
  if(kind===2)assert.equal(Math.abs(a.q)%catalog[a.i].pack,0)
  if(kind===3)assert(months>=3)
 }
 for(const site of [0,1,99]){
  const local=similar(59,site)
  assert.equal(local.length,all.filter(x=>x.a.b===site||x.d?.b===site).length)
  assert(local.every(x=>x.a.b===site))
 }
 const f=similar(59,0)
 assert(f.some(x=>x.kind===0&&x.a.i===0&&x.d.i===10&&x.months===12))
 assert(f.some(x=>x.kind===1&&x.a.i===1&&x.d.b===1&&x.months===12))
 assert(f.some(x=>x.kind===2&&x.a.i===0))
 assert(f.some(x=>x.kind===3&&x.a.i===1&&x.months===12))
})
test('national 30 are independent of local scope and follow the month',()=>{
 const get=()=>products(59,-1).slice(0,30).map(p=>[p.i,p.count,p.sites,p.months,p.net])
 assert.deepEqual(get(),expected.rank)
 assert.notEqual(products(59,0)[0].count,get()[0][1])
 assert.notEqual(products(58,-1)[0].count,get()[0][1])
 assert.deepEqual(get(),expected.rank)
})
const file='artifacts/dashboard/snapshot.json'
test('entire live Fabric snapshot agrees with original Spark output',{skip:!existsSync(file)},()=>{
 const cloud=JSON.parse(readFileSync(file))
 const sample=JSON.parse(readFileSync('src/packed.json'))
 assert.equal(cloud.fabric.lines,3000000)
 assert.equal(cloud.fabric.balances,expected.count)
 for(const key of Object.keys(sample))assert(JSON.stringify(cloud[key])===JSON.stringify(sample[key]),key)
})
