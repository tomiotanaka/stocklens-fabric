import test from 'node:test'
import assert from 'node:assert/strict'
import {historyFor,evidence,simulate,asCSV} from './src/field.js'
import {flexPlan,sampleData} from './src/flexLogic.js'

test('Prior evidence is local to matching transaction type and excludes open and future decisions',()=>{
 const selected={month:'2026-10',row:['数量一致','X','移動','a','福岡']}
 const labels=[],marks=new Map()
 function add(site,state,month='2026-09',kind='移動',type='数量一致'){
  const key=String(labels.length)
  labels.push({month,key,row:[type,'X',kind,'a',site]})
  marks.set(key,[state])
 }
 for(let i=0;i<20;i++)add('福岡',i%2?2:4)
 add('大阪',3);add('大阪',1);add('大阪',0)
 add('福岡',2,'2026-10');add('福岡',3,'2026-11');add('福岡',2,undefined,'売上')
 add('福岡',2,undefined,undefined,'要確認')
 const h=historyFor(labels,marks,selected)
 assert.deepEqual(h.own,{site:'福岡',related:10,done:20,total:20})
 assert.equal(evidence(h.own),'参照可')
 assert.equal(evidence(h.sites[1]),'判定20件未満')
 assert.deepEqual([h.all.related,h.all.done,h.all.total],[11,21,23])
 assert.equal(evidence({...h.own,total:41}),'判定が半数未満')
 assert.equal(evidence(historyFor([],marks,selected).own),'判定なし')
})
test('Paired scenarios use the same actual movements with and without omitted zeros',()=>{
 for(const [rate,base,omit] of [[1,[482,45],[513,48]],[5,[655,239],[704,260]],[20,[1243,895],[1336,966]]]){
  const x=simulate(rate), y=simulate(rate,true)
  assert.equal(x.moves,y.moves)
  assert.deepEqual(x.counts.slice(0,2),y.counts.slice(0,2))
  assert.deepEqual([x.extra,x.recovered],base)
  assert.deepEqual([y.extra,y.recovered],omit)
  for(const row of x.counts)assert.equal(row.picked-row.falseAlarm+row.miss,x.moves)
 }
})
test('Numeric export does not reveal labels and covers exactly the selected snapshot',()=>{
 const plan=flexPlan(sampleData())
 const csv=asCSV(plan.input)
 assert.equal(csv.trim().split('\n').length,12)
 assert.match(csv,/\n1,0,1,1,0,1,2,-11,0\n/)
 assert.doesNotMatch(csv,/福岡|大阪|T01|片栗粉/)
})
