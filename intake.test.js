import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {exampleWorkbook} from './src/exampleWorkbook.js'
import {exampleFor,inspectPaste,exampleSheet,analysisStatus} from './src/intake.js'
import {emptyData,evaluate,detect,profileKey} from './src/importModel.js'
import {overview} from './src/workbook.js'
import {sampleData} from './src/flexLogic.js'

const preview=(text,data=emptyData())=>inspectPaste(text,data,[])
for(const [role,method] of [['inventory','signed'],['inventory','stock'],['inventory','split'],['catalog'],['ledger']]){
  test('paste and workbook for '+role+' '+method,()=>{
    const eg=exampleFor(role,method)
    const r=inspectPaste(eg.text,emptyData(),[],role,true,method)
    assert.equal(r.error,undefined);assert.equal(r.count,2)
    assert.equal(r.role,role)
    const sheet=strFromU8(unzipSync(exampleWorkbook(role,method))['xl/worksheets/sheet1.xml'])
    assert.match(sheet,/<t>001<\/t>/)
    assert.ok(exampleSheet('見本・架空',eg.rows))
    assert.throws(()=>exampleSheet('見本・架空',eg.rows.slice(0,2)),/見本の行/)
    assert.equal(exampleSheet('通常の帳票',eg.rows),false)
    if(role==='inventory'){
      assert.equal(r.quick.next.source,'example')
      const totals=evaluate(r.quick.next,'2026-09','')
      assert.equal(totals.gross,6600);assert.equal(totals.net,0)
    }
  })
}
test('missing conditional and required fields, stock without book, invalid numbers, overlong input',()=>{
  const header='月,伝票番号,種別,営業所,品番,実績,計上\n202609,T1,'
  assert.match(preview(header+'移動,A,1,3,0').error,/列/)
  assert.equal(preview(header+'売上,A,1,3,0').count,1)
  assert.match(preview('月,営業所,差異\n202609,A,1').error,/列/)
  assert.ok(inspectPaste('月,営業所,商品コード,実棚数\n202609,A,1,1',emptyData(),[],'inventory',false,'stock').checks.some(x=>x.field==='帳簿数'&&!x.name))
  assert.match(preview('月,営業所,商品コード,差異\n202609,A,1,X').error,/2行目/)
  assert.match(preview('a'.repeat(500001)).error,/50万文字/)
})
test('no quick path for ambiguous extra columns, a profile or a duplicate',()=>{
  const {rows,text}=exampleFor('inventory')
  const p={...detect(rows[0]),method:'reverse',signature:profileKey(rows[0])}
  const result=inspectPaste(text,emptyData(),[p])
  assert.equal(result.method,'reverse');assert.equal(result.quick,undefined)
  const a=preview(text)
  assert.equal(a.quick.next.source,'local')
  assert.match(preview(text,a.quick.next).error,/重複/)
  assert.equal(preview('月,営業所,品番,差異,独自列\n202609,A,1,4,7').quick,undefined)
})
test('analysis availability follows month, site, history and price coverage',()=>{
  const data=sampleData()
  function states(d,m,site=''){
    return Object.fromEntries(analysisStatus(d,m,site,evaluate(d,m,site),overview(d,m,site)).map(([id,,ok])=>[id,ok]))
  }
  assert.equal(states(data,'2026-09').docs,true)
  assert.equal(states(data,'2026-09','神戸').docs,false)
  assert.equal(states(data,'2026-09').items,false)
  const t=preview('月,営業所,品番,差異,単価\n202607,A,1,-1,200\n202608,A,1,1,200\n202609,A,1,1,200').quick.next
  assert.deepEqual(states(t,'2026-09'),{top:true,similar:true,branches:true,items:true,docs:false,next:true})
  assert.equal(states(t,'2026-08').next,false)
})
