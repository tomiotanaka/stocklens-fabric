import test from 'node:test'
import assert from 'node:assert/strict'
import {register,respond,pending,statusOf} from './src/proposals.js'
import {shelfReview,swapAnalysis} from './src/swaps.js'
import {sampleMonth as month,sampleSwaps} from './src/swapSample.js'
import {key} from './src/importModel.js'

const get=(d,m=month)=>[...shelfReview(d,m).notices.values()]
const time='2026-10-01T10:00:00Z'
test('proposal snapshots are immutable across import edits and log every answer and reversal',()=>{
  const d=sampleSwaps(),[item]=get(d),id=item.proposalId
  const log=register(new Map(),[item],month,time)
  assert.equal(log.get(id).at,time)
  assert.equal(statusOf(log.get(id)),'open')
  assert.equal(register(log,get(d),month),log)
  const closed=respond(log,id,'keep',time)
  assert.equal(pending(closed,item),false)
  assert.equal(respond(closed,id,'keep'),closed)
  assert.equal(respond(closed,id,'bad'),closed)
  assert.equal(respond(closed,'missing','open'),closed)
  const reopened=respond(closed,id,'open',time)
  assert.ok(pending(reopened,item))
  const done=structuredClone(respond(reopened,id,'done',time))
  assert.equal(pending(done,item),false)
  assert.equal(log.get(id).events.length,0)
  assert.deepEqual(done.get(id).events.map(x=>x.status),['keep','open','done'])
  item.a.name='変化後'
  assert.notEqual(done.get(id).products[0].name,item.a.name)
  assert.doesNotMatch(JSON.stringify([...done]),/食堂|C03|山の家/)
})
test('changing reporting month, formats, or quantity does not undo a decision',()=>{
  const d=sampleSwaps(),[item]=get(d)
  const log=respond(register(new Map(),[item],month),item.proposalId,'done')
  const next='2026-10'
  for(const v of [...d.inventory.values()]){
    d.inventory.set(key(next,v.site,v.sku),{...v,month:next,qty:1,shelf:v.sku==='K102'?' ｆ－０２ ':v.shelf})
  }
  assert.equal(get(d,next).length,1)
  assert.equal(register(log,get(d,next),next),log)
  assert.equal(pending(log,get(d,next)[0]),false)
  assert.equal(pending(log,get(sampleSwaps(2))[0]),false)
  assert.equal(swapAnalysis(d,month).pairs[0].sale.id,'S203')
})
test('a new confirmed shipment, even in the same month, starts a separate review',()=>{
  const d=sampleSwaps(),[item]=get(d)
  const log=respond(register(new Map(),[item],month),item.proposalId,'keep')
  const incident=[...d.ledger.values()].find(x=>x.confirmedSku)
  d.ledger.set('new',{...incident,id:'B89',sku:incident.confirmedSku,confirmedSku:incident.sku})
  const [again]=get(d)
  assert.ok(pending(log,again))
  d.ledger=new Map([...d.ledger].reverse())
  assert.equal(get(d)[0].proposalId,again.proposalId)
  const next=register(log,[again],month)
  assert.equal(next.size,2)
  assert.equal(statusOf(next.get(item.proposalId)),'keep')
  d.ledger.get('new').month=month
  assert.ok(pending(next,get(d)[0]))
})
test('suppress only the reviewed location and office, never infer an improvement',()=>{
  const d=sampleSwaps(),[item]=get(d)
  const log=respond(register(new Map(),[item],month),item.proposalId,'keep')
  assert.equal(register(log,get(sampleSwaps(3)),month),log)
  for(const v of [...d.inventory.values()]){
    d.inventory.set(key(month,'大阪',v.sku),{...v,site:'大阪'})
    if(v.sku==='K102')v.shelf='F-00'
  }
  const incident=[...d.ledger.values()].find(x=>x.confirmedSku)
  d.ledger.set('other',{...incident,site:'大阪'})
  const entries=get(d)
  assert.equal(entries.length,2)
  assert.ok(entries.every(e=>pending(log,e)))
  assert.equal(register(log,entries,month).size,3)
})
