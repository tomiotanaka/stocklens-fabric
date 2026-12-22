import test from 'node:test'
import assert from 'node:assert/strict'
import {shelfRelation,checkShelf,swapAnalysis,swapInput,swapChecks,verifySwaps} from './src/swaps.js'
import {rankDocuments} from './src/docPriority.js'
import {sampleData} from './src/flexLogic.js'
import {reconcile} from './src/reconcile.js'
import {sampleSwaps,sampleMonth as month,swapSample} from './src/swapSample.js'
import {emptyData,headerAt,detect,convert,merge} from './src/importModel.js'
import {textBook} from './src/importFiles.js'

function rank(d){
  return rankDocuments(d,month,reconcile(d,month,'',true))
}
function example(a,b,n='6',unit='pk',site='福岡',day='202609',leg=''){
  return sampleData({inventory:'月,営業所,品番,商品名,差異,単位\n202609,福岡,A01,'+a+',-6,pk\n'+[day,site,'A02',b,n,unit].join(','),
    ledger:'月,営業所,品番,種別,伝票番号,実績,計上,単位\n202609,福岡,A02,売上,S01,6,6,'+unit+leg})
}
for(const [a,b] of [['鶏の唐揚げ500g','鶏のからあげ500g'],['コロッケ牛肉60g','コロッケ野菜60g'],['冷凍枝豆10pk','冷凍枝豆20pk'],['唐揚げ500g','唐揚げ1kg'],['カレー','かれー']]){
  test('name normalization '+a+' / '+b,()=>{
    assert.equal(swapAnalysis(example(a,b),month).pairs.length,1)
  })
}
test('quantities, office, unit, month and unexplained movement matter',()=>{
  const a='コロッケ牛肉',b='コロッケ野菜'
  for(const d of [example('食塩','砂糖'),example('',''),example(a,b,5),example(a,b,-6),
    example(a,b,6,'kg'),example(a,b,6,'pk','東京'),example(a,b,6,'pk','福岡','202608'),
    example(a,b,6,'pk','福岡','202609','\n202609,福岡,A02,仕入,P01,6,0,pk')]){
    assert.equal(swapAnalysis(d,month).pairs.length,0)
  }
  assert.equal(swapAnalysis(example(a,b,8,'pk','福岡','202609','\n202609,福岡,A02,仕入,P01,2,0,pk'),month).pairs.length,1)
})
test('prior purchases rerank the exact sale and confirmed directional mistakes count separately',()=>{
  const r=rank(sampleSwaps())
  assert.deepEqual(r.items.map(x=>x.row[1]),['S203','S101','S208'])
  assert.deepEqual(r.items.map(x=>x.swap.score),[29,23,15])
  assert.deepEqual(r.items[0].swap.flags,[1,1,1,1,1,1,1,1,1,1,1])
  assert.equal(r.items[0].swap.visits,12)
  assert.equal(r.items[0].swap.normal,0)
  assert.equal(r.items[0].swap.prior,1)
  assert.equal(r.swaps.pairs.length,2)
  assert.equal(r.swaps.pairs[1].label,'ケース')
  assert.deepEqual(rank(sampleSwaps(1)).items.map(x=>x.swap.score),[16,16,15])
  assert.equal(rank(sampleSwaps(2)).swaps.pairs.length,1)
})
test('never infer purchase habit from other accounts, sites, unsettled sales or later months',()=>{
  for(const [a,b] of [['2026-08','2026-10'],['2026-08','2025-08'],['2026-08','2026-09'],['福岡,K101,10,10,pk,C01','福岡,K101,10,10,pk,C09'],['福岡,K101,10,10,pk,C01','神戸,K101,10,10,pk,C01'],['福岡,K101,10,10,pk,C01','福岡,K101,10,1,pk,C01']]){
    const f=swapSample()
    f.ledger=f.ledger.replaceAll(a,b)
    const hit=rank(sampleData(f)).items.find(x=>x.row[1]==='S203')
    assert.ok(!hit.swap?.flags[10])
  }
})
test('category and maker from a master, adjacent bins, pack counts and inner cartons',()=>{
  let data=emptyData()
  for(const csv of ['品番,商品名,カテゴリー,メーカー,ブランド,ロケーション,ケース入数,ボール入数\n001,洋梨,果物,北,山,A-12,24,6\n002,林檎,果物,北,山,A-13,30,5',
    '月,品番,営業所,差異\n202609,001,北店,-6\n202609,002,北店,5']){
    const book=textBook(csv,'合成データ'),rows=book.sheet()
    data=merge(data,convert(rows,0,detect(headerAt(rows,0)),book,data),false)
  }
  const [pair]=swapAnalysis(data,month).pairs
  assert.equal(pair.label,'ボール')
  assert.deepEqual(pair.flags,[0,1,1,1,0,1,1,0,0,0,0])
  assert.equal(pair.sale,undefined)
  assert.equal(swapChecks([pair])[0][2],0)
})
test('numeric cross-check rejects wrong pages, totals, ordering and duplicate rows',()=>{
  const {pairs}=swapAnalysis(sampleSwaps(),month)
  const input=swapInput(pairs)
  assert.ok(input.every(row=>row.length===17&&row.every(Number.isSafeInteger)))
  const output=swapChecks(pairs)
  assert.deepEqual(output,[[1,1,1,29],[2,1,1,15]])
  assert.ok(verifySwaps(pairs,output))
  for(const rows of [[],output.slice(0,1),output.slice().reverse(),[output[0],output[0]],[[1,1,1,30],output[1]]])assert.throws(()=>verifySwaps(pairs,rows))
})
test('closed review drops below new candidates without changing inventory',()=>{
  const d=sampleSwaps(),r=rank(d),prev=structuredClone(d)
  const updated=rankDocuments(d,month,reconcile(d,month,'',true),'',new Map([[r.items[0].doc.key,[4,0,5]]]))
  assert.equal(updated.items.at(-1).row[1],'S203')
  assert.deepEqual(d,prev)
})

test('only confirmed mistakes justify location advice, independent of a quantity match',()=>{
  const r=swapAnalysis(sampleSwaps(),month)
  assert.equal(r.advice.length,1)
  assert.equal(r.advice[0].count,1)
  assert.equal(r.advice[0].last,'2026-07')
  assert.equal(r.pairs[0].shelfNotice,r.advice[0])
  assert.equal(r.pairs[1].shelfNotice,undefined)
  assert.equal(swapAnalysis(sampleSwaps(1),month).advice.length,0)
  assert.equal(swapAnalysis(sampleSwaps(2),month).advice.length,1)
  const moved=swapAnalysis(sampleSwaps(3),month)
  assert.equal(moved.advice.length,0)
  assert.equal(moved.pairs[0].sale.id,'S203')
})
test('location advice supports both directions, excludes other sites and future or expired confirmations',()=>{
  const d=sampleSwaps()
  const record=[...d.ledger.values()].find(t=>t.confirmedSku)
  for(const [when,office,count] of [['2025-08','福岡',0],['2025-09','福岡',1],['2026-07','大阪',0],['2026-10','福岡',0],['2026-09','福岡',1]]){
    record.month=when
    record.site=office
    assert.equal(swapAnalysis(d,month).advice.length,count)
  }
  const t=[...d.ledger.values()].find(x=>x.id==='S203')
  Object.assign(record,{month:'2026-08',sku:'K101',confirmedSku:'K102'})
  t.confirmedSku='K101'
  const result=swapAnalysis(d,month)
  assert.deepEqual(result.advice.map(v=>[v.count,v.current]),[[2,1]])
  for(const v of d.inventory.values())v.qty=0
  assert.equal(swapAnalysis(d,month).advice.length,1)
  delete t.confirmedSku
  assert.equal(swapAnalysis(d,month).advice.length,0)
})
test('shelf codes use real prefixes, fixed width and explicit positions',()=>{
  for(const [from,to,result] of [['Ｆ－０１','f-01','same'],['A-10-02','A-10-03','adjacent'],
    ['A-09','A-10','adjacent'],['A-9','A-10','other'],['F-01','G-02','other'],
    ['','A','unknown'],['未設定','未設定','unknown'],['不明','不明','unknown']]){
    assert.equal(shelfRelation(from,to),result)
  }
  const d=sampleSwaps()
  const file=[...d.inventory.values()].find(x=>x.sku==='K101')
  file.shelf='F-02'
  assert.equal(swapAnalysis(d,month).advice[0].relation,'same')
  file.shelf=''
  assert.equal(swapAnalysis(d,month).advice.length,0)
})
test('trial positions are read-only and checked against this month and warehouse',()=>{
  const d=sampleSwaps(),original=structuredClone(d)
  const {advice,occupied}=swapAnalysis(d,month)
  const check=target=>checkShelf(advice[0],'K102',target,occupied)
  assert.deepEqual(['','F-02','F-01','F-00','C-11','F-08'].map(check),['unknown','unchanged','same','adjacent','occupied','check'])
  assert.deepEqual(d,original)
  const next=structuredClone(d)
  for(const v of d.inventory.values()){
    const t={...v,month:'2026-10',shelf:v.sku==='K102'?'F-08':v.shelf}
    next.inventory.set(JSON.stringify([t.month,t.site,t.sku]),t)
  }
  assert.equal(swapAnalysis(next,month).advice.length,1)
  assert.equal(swapAnalysis(next,'2026-10').advice.length,0)
})
