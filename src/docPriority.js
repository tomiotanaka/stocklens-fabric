import {swapAnalysis} from './swaps.js'
import {displayQty,needsReceipt} from './reconcile.js'
import {key} from './importModel.js'
import {reviewRows,states} from './reviews.js'

const serial = s=>Number(s.slice(0,4))*12+Number(s.slice(5))
const group = t=>key(t.site,t.sku,t.customer,t.unit)

// One observation per settled sale. Don't let the selected month train its own baseline.
function typicalSales(data,month){
  const counts=new Map(), now=serial(month)
  for(const t of data.ledger.values()){
    const age=now-serial(t.month)
    if(t.kind!=='売上'||!t.customer||age<1||age>12||t.done!==t.posted||t.posted<=0)continue
    const k=group(t)
    if(!counts.has(k))counts.set(k,{freq:new Map(),total:0,hits:0})
    const stats=counts.get(k), n=(stats.freq.get(t.posted)||0)+1
    stats.freq.set(t.posted,n)
    stats.total++
    if(n>stats.hits){stats.hits=n;stats.usual=t.posted}
  }
  return counts
}
// All sizes are expressed as base pieces per package. One substitution per hypothesis.
function alternatives(t,sizes,left,baseUnit){
  if(t.kind!=='売上'||t.unit!=='個'||!t.done||!Number.isSafeInteger(left)||!left)return []
  const units={'ケース':sizes.pack,'ボール':sizes.ball,[baseUnit]:1}
  const from=['ケース','ボール'].includes(t.doneUnit)?t.doneUnit:baseUnit
  const size=units[from], count=t.done/size, result=[]
  if(!Number.isSafeInteger(count))return []
  for(const [to,n] of Object.entries(units)){
    if(!n||n===size)continue
    const swapped=left/(size-n)
    if(!Number.isInteger(swapped)||swapped<1||swapped>count)continue
    const q=swapped*n
    if(!Number.isSafeInteger(q)||!Number.isSafeInteger(t.done-left))continue
    const number=swapped===count?'':count+from+'のうち'
    result.push(number+swapped+from+'を'+swapped+to+'で出荷した場合（'+swapped*size+' → '+q+baseUnit+'）')
  }
  if(left===t.done)result.push('出荷されずに記録だけ残った場合')
  if(left===-t.done)result.push('同じ数量をもう一度出荷した場合')
  if(left===-9*t.done||left*10===9*t.done)result.push('実際の出荷数が記録の'+(left<0?'10倍':'10分の1')+'だった場合')
  return result
}
function evidence(t,row,history,sizes){
  const unit=t.unit==='個' && sizes.pk?'pk':t.unit
  const show=(n,k)=>['ボール','ケース'].includes(k)?n/(k==='ボール'?sizes.ball:sizes.pack)+k+'（'+n+unit+'）':qty(n)
  const qty=n=>displayQty(n,t.unit)+unit
  const diff=(t.done-t.posted)*(['売上','移動'].includes(t.kind)?-1:1)
  const base=t.customer && history.get(group(t))
  const eligible=base && base.total>=3 && base.hits*3>=base.total*2
  const change=eligible && t.posted!==base.usual
  const context=change?'普段'+qty(base.usual)+'（過去'+base.total+'件中'+base.hits+'件） → 今回の売上'+qty(t.posted):''
  const next=t.kind==='売上'?'注文書と出荷記録を確認':t.dest?'出庫日と受領日を確認':'原票と計上日を確認'
  const raw='実績'+show(t.done,t.doneUnit)+'・計上'+show(t.posted,t.postedUnit)
  const customer=[t.customerName,t.customer].filter(Boolean).join(' / ')
  const when=t.shipped||t.month+'（日付なし）'
  const sizesText=t.kind==='売上' && t.unit==='個' ?
    [sizes.pack&&'1ケース＝'+sizes.pack+unit,sizes.ball&&'1ボール＝'+sizes.ball+unit].filter(Boolean).join('　'):''
  const inventory=Number(row[6])
  const left=Number(row[12])
  // Compare the residual AFTER known movements. Don't count a posting gap twice.
  const estimate=change?displayQty(t.done-base.usual,t.unit):0
  const aligned=change && Number.isFinite(inventory) && inventory!==0 && Math.sign(estimate)===Math.sign(inventory) && Math.sign(left)===Math.sign(estimate)
  const possible=Number.isFinite(inventory)&&inventory!==0&&Math.sign(inventory)===Math.sign(left)
  const scenarios=possible?alternatives(t,sizes,left,unit):[]
  const remaining='残る'+Math.abs(left)+unit+'の'+(left<0?'不足':'過剰')
  const match=(level,label,reason)=>({row,level,label,reason,context,next,raw,customer,when,sizesText,scenarios,product:sizes.name})
  const differentUnits=t.kind==='売上' && t.doneUnit!==t.postedUnit && t.doneUnit && t.postedUnit
  if(row[0]==='数量一致')return match(1,differentUnits?'実績と計上の単位違い':'数量一致', '未計上分と棚卸し差異が一致（'+inventory+unit+'）'+(t.dest?'。移動先も一致':''))
  if(row[0].startsWith('合計一致'))return match(2,'複数で一致','複数の未計上分を合わせると差異に一致。各伝票を確認')
  if(aligned && estimate===left)return match(3,'普段との差が一致','普段と同じ出荷なら、'+remaining+'と一致')
  if(scenarios.length)return match(4,scenarios[0].includes('で出荷')?'単位違いの候補':'数量違いの候補',remaining+'と一致する仮説')
  if(needsReceipt(row))return match(4.5,'入庫側を確認','出庫側の合計は一致。移動先の棚卸し行がありません')
  if(aligned)return match(5,'普段と違う売上','数量の変化は残差と同じ方向。数量は一致しません')
  if(row[0]==='計上済み')return match(9,'計上済み','')
  if(Number.isFinite(inventory)&&inventory*diff>0)return match(6,'方向が一致','未計上分と棚卸し差異の増減が同じです')
  return match(7,'その他の確認',row[0]==='明細不足'?'棚卸し明細が足りません':'未計上分だけでは差異を説明できません')
}
export function rankDocuments(data,month,details,company='',marks=new Map()){
  const history=typicalSales(data,month)
  const products=new Map()
  for(const table of [data.catalog,data.inventory,data.ledger]){
    for(const t of table.values()){
      if(t.month && t.month>month)continue
      const info=products.get(t.sku)||{}
      if(t.name)info.name=t.name
      if(t.pack)info.pack=t.pack
      if(t.ball)info.ball=t.ball
      if(t.doneUnit==='pk'||t.postedUnit==='pk'||t.ball)info.pk=true
      products.set(t.sku,info)
    }
  }
  const swaps=swapAnalysis(data,month)
  const items=details.map(row=>{
    const t=data.ledger.get(key(month,row[1],row[3],row[4],row[7],row[2]))
    const item=evidence(t,row,history,products.get(row[3]))
    const pair=swaps.bySale.get(t)
    if(pair){
      const {a,b}=pair
      item.level=2.5
      item.label='商品取り違えの候補'
      item.swap=pair
      item.reason='計上 '+(b.name||b.sku)+' → 実際に出した可能性 '+(a.name||a.sku)+'（'+a.sku+'）'
      item.next='注文書・ピッキング記録・納品書の品番を確認'
    }
    return item
  })
  const flagged=new Set(items.filter(x=>[2.5,3,4,5].includes(x.level)).map(x=>x.row))
  const all=reviewRows([company,data.source],month,details,flagged)
  const lookup=new Map(all.map(d=>[d.row,d]))
  for(const x of items){
    x.doc=lookup.get(x.row)
    const state=x.doc && marks.get(x.doc.key)?.[0]
    if(state===3||state===4){x.level=8;x.label=states[state]}
  }
  const cmp=new Intl.Collator('ja',{numeric:true})
  items.sort((a,b)=>a.level-b.level||(a.level===2.5?b.swap.score-a.swap.score:0)||cmp.compare(a.row[1],b.row[1]))
  return {items,all,swaps}
}
