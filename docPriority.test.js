import test from 'node:test'
import assert from 'node:assert/strict'
import {sampleData, flexPlan} from './src/flexLogic.js'
import {rankDocuments} from './src/docPriority.js'
import {reconcile,plan} from './src/reconcile.js'
import {inspectPaste} from './src/intake.js'
import {emptyData,convert,merge,detect} from './src/importModel.js'
import {packReviews} from './src/reviews.js'

function sale(delta,unit='pk',count=1,more=[],post=count,postUnit=unit,pack=24,ball=6){
  const data=sampleData({
    inventory:'月,営業所,品番,差異,単位,ケース入数,ボール入数\n202609,北店,K,'+delta+','+(unit==='g'?'g':'個')+','+pack+','+ball,
    ledger:['出荷日,伝票番号,種別,営業所,品番,実績,計上,実績単位,計上単位,得意先コード,得意先名',
      ['2026-09-13','S20','売上','北店','K',count,post,unit,postUnit,'ZZ100','架空商店'].join(','),...more].join('\n')
  })
  const month='2026-09',details=reconcile(data,month,'',true)
  return {data,details,...rankDocuments(data,month,details)}
}
const previous=(n,c='ZZ100',m='06',sku='K')=>['2026-'+m+'-01','P'+m,'売上','北店',sku,n,n,'pk','pk',c,'仮'].join(',')
const prior=['06','07','08'].map(m=>previous(10,'ZZ100',m))
for(const [from,to,d] of [['ケース','ボール',18],['ケース','pk',23],['ボール','ケース',-18],['ボール','pk',5],['pk','ケース',-23],['pk','ボール',-5]]){
  test(from+' → '+to+' respects inventory direction and per-product pack sizes',()=>{
    const {items}=sale(d,from)
    assert.ok(items[0].scenarios.some(v=>v.includes('1'+from+'を1'+to)))
    assert.equal(items[0].when,'2026-09-13')
    assert.match(items[0].customer,/架空商店/)
    assert.ok(!sale(-d,from).items[0].scenarios.some(v=>v.includes('1'+from+'を1'+to)))
    assert.ok(!sale(d,from,1,[],1,from,12,4).items[0].scenarios.some(v=>v.includes('1'+from+'を1'+to)))
  })
}
test('partial swap, multiple hypotheses, alternative measured units and strict conversion',()=>{
  assert.match(sale(18,'ケース',3).items[0].scenarios[0],/3ケースのうち1ケース/)
  assert.ok(sale(-9,'pk',1,prior,1,'pk',10,5).items[0].scenarios.length>=2)
  assert.equal(sale(18,'ボール',1,[],1,'ケース').items[0].level,1)
  assert.equal(sale(-23,'ケース',1,[],1,'pk').items[0].level,1)
  assert.equal(sale(-23,'g').all.length,0)
  assert.equal(sale(-23,'pk',1,[],1,'pk','','').all.length,0)
  assert.equal(sale(0,'pk',1,prior).all.length,0)
  assert.throws(()=>sale(1,'ボール',1,[],1,'ボール',24,''),/ボール入数/)
  assert.throws(()=>sale(1,'ボール',1,[],1,'ボール',24,25),/ボール入数/)
})
test('history uses past settled sales, within customer, branch and SKU only',()=>{
  const {items,all}=sale(-9,'pk',1,prior)
  assert.equal(items[0].level,3)
  assert.equal(all.length,1)
  assert.match(items[0].context,/普段10pk/)
  for(const third of [previous(10,'OTHER','08'),previous(10,'ZZ100','10'),previous(10,'ZZ100','08','B'),prior[2].replace('北店','南店'),prior[2].replace('10,10','9,10'),prior[2].replace('2026','2025')]){
    assert.equal(sale(-9,'pk',1,[...prior.slice(0,2),third]).items[0].context,'')
  }
  assert.equal(sale(-9,'pk',1,[...prior.slice(0,2),previous(6,'ZZ100','08'),previous(6,'ZZ100','05')]).items[0].context,'')
  assert.equal(sale(-9,'pk',10,prior,1).items[0].level,1)
})
test('resolved gap never counted twice, ties deterministic and closed last',()=>{
  const second='2026-09-22,S01,売上,北店,K,1,1,pk,pk,ZZ200,仮'
  const a=sale(-23,'pk',1,[second])
  assert.deepEqual(a.items.map(x=>x.row[1]),['S01','S20'])
  assert.equal(a.items[0].level,a.items[1].level)
  const b=rankDocuments(a.data,'2026-09',a.details,'',new Map([[a.items[0].doc.key,[4,0,5]]]))
  assert.equal(b.items[0].row[1],'S20')
  const c=sale(-9,'pk',1,[...prior,second.replace('1,1','10,1')])
  assert.equal(c.all.length,1)
  assert.equal(c.all[0].id,'S01')
})
test('no customer fields or shipment dates in Fabric inputs or review exports',()=>{
  const {data,all}=sale(-23,'pk',24,[],1)
  const file=packReviews(all,new Map([[all[0].key,[1,0,0]]]))
  assert.doesNotMatch(JSON.stringify([plan(data,'2026-09'),flexPlan(data).input,file]),/架空商店|ZZ100|2026-09-13/)
})
test('catalog ball and case counts, different actual and posted units, independent date',()=>{
  function importTable(text,data){
    const {book,index,cfg,error}=inspectPaste(text,data,[])
    assert.equal(error,undefined)
    return merge(data,convert(book.sheet(),index,detect(book.sheet()[index]),book,data),true)
  }
  const x=importTable('品番,ケース入数,ボール入数\nK,24,6',emptyData())
  const y=importTable('月,営業所,品番,差異\n202609,店,K,18',x)
  const z=importTable('月,出荷日,営業所,品番,種別,伝票番号,実績,計上,実績単位,計上単位\n202609,20260831,店,K,売上,S,1,1,ボール,ケース',y)
  assert.equal(z.error,undefined)
  const [t]=z.ledger.values()
  assert.deepEqual([t.month,t.shipped,t.done,t.posted],['2026-09','2026-08-31',6,24])
})
