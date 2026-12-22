// Similar-product evidence never changes a balance or the recorded sale.
import {key} from './importModel.js'
import {groupBalances,displayQty} from './reconcile.js'

const serial = s=>Number(s.slice(0,4))*12+Number(s.slice(5))
const clean = x=>String(x??'').normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g,x=>String.fromCharCode(x.charCodeAt(0)-96))
  .replace(/[\s・（）()【】._／/ー-]/g,'')
const nameOf = x=>clean(x).replace(/(?:鶏|とり)?(?:唐|から)(?:揚げ?|あげ)/g,'からあげ')
  .replace(/(?:ぎゅうにく|びーふ|びふ)/g,'牛肉').replace(/やさい/g,'野菜').replace(/ころっけ/g,'コロッケ')
const weight=/\d+(?:kg|g|ml|l|本|袋|個|枚|pk|ぱっく|入)/g
const bigrams=s=>new Set(Array.from({length:Math.max(0,s.length-1)},(_,i)=>s.slice(i,i+2)))
function profile(g,info){
  const v=g.inventory,name=nameOf(v.name)
  const root=name.replace(weight,'')
  const norms={}
  for(const k of ['maker','brand','category','spec'])norms[k]=clean(v[k])
  return {...v,...norms,root,grams:bigrams(root),spec:norms.spec||name.match(weight)?.join('/')||'',
    shelf:v.shelf||'',pack:v.pack||info?.pack,ball:v.ball||info?.ball,left:v.qty-g.delta}
}
function similarity(a,b){
  if(!a.root||!b.root)return 0
  if(a.root===b.root)return 2
  let n=0
  for(const gram of a.grams)if(b.grams.has(gram))n++
  return n>=2 && 4*n>=a.grams.size+b.grams.size?1:0
}
function near(a,b){
  const lex=shelfCode
  if(!a||!b)return false
  const x=lex(a),y=lex(b)
  if(x===y)return false
  const i=x.match(/^(.*?)(\d{1,12})$/),j=y.match(/^(.*?)(\d{1,12})$/)
  return !!(i&&j&&i[1]===j[1]&&i[2].length===j[2].length&&Math.abs(+i[2]-Number(j[2]))===1)
}
const shelfCode=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s/g,'')
const hasShelf=v=>!['','-','未設定','不明','なし','未登録','n/a','null'].includes(shelfCode(v))
export function shelfRelation(a,b){
  if(!hasShelf(a)||!hasShelf(b))return 'unknown'
  if(shelfCode(a)===shelfCode(b))return 'same'
  return near(a,b)?'adjacent':'other'
}
const incidentKey=(site,x,y)=>x<y?key(site,x,y):key(site,y,x)

// Use the selected month's shelf positions even for an earlier incident.
// The prevention step is independent of the direction and amount of a new discrepancy.
export function shelfReview(data,month){
  const recorded=new Map(),occupied=new Set()
  for(const v of data.inventory.values()){
    if(v.month===month&&hasShelf(v.shelf))occupied.add(key(v.site,shelfCode(v.shelf)))
  }
  for(const t of data.ledger.values()){
    if(t.kind!=='売上'||!t.confirmedSku||t.sku===t.confirmedSku||t.month>month||serial(month)-serial(t.month)>12)continue
    const a=data.inventory.get(key(month,t.site,t.sku))
    const b=data.inventory.get(key(month,t.site,t.confirmedSku))
    if(!a||!b)continue
    const id=incidentKey(t.site,a.sku,b.sku)
    const item=recorded.get(id)||{id,site:t.site,a,b,count:0,current:0,last:t.month,latest:[]}
    item.count++
    if(t.month===month)item.current++
    if(t.month>item.last){item.last=t.month;item.latest=[]}
    if(t.month===item.last)item.latest.push(key(t.shipped,t.id,t.sku))
    recorded.set(id,item)
  }
  const notices=new Map()
  for(const item of recorded.values()){
    const {a,b,current}=item
    if(!current&&!a.qty&&!b.qty)continue
    const relation=shelfRelation(a.shelf,b.shelf)
    if(relation!=='same'&&relation!=='adjacent')continue
    // Same risk across reporting months, fresh review for a new position or confirmation.
    const positions=[a,b].map(v=>key(v.sku,shelfCode(v.shelf))).sort()
    const proposalId=key(item.site,positions,item.last,item.latest.sort())
    const {latest,...notice}=item
    notices.set(item.id,{...notice,relation,proposalId})
  }
  return {notices,occupied}
}
export function checkShelf(item,moving,target,occupied){
  if(!hasShelf(target))return 'unknown'
  const from=item.a.sku===moving?item.a:item.b
  const other=from===item.a?item.b:item.a
  if(shelfRelation(from.shelf,target)==='same')return 'unchanged'
  const result=shelfRelation(other.shelf,target)
  if(result!=='other')return result
  if(occupied.has(key(item.site,shelfCode(target))))return 'occupied'
  return 'check'
}

function history(data,month){
  const purchases=new Map(),confirmed=new Map(),sizes=new Map()
  for(const t of data.ledger.values()){
    if(t.month>month)continue
    if(t.month===month && (t.pack||t.ball)) {
      const v=sizes.get(t.sku)||{}
      if(t.pack)v.pack=t.pack
      if(t.ball)v.ball=t.ball
      sizes.set(t.sku,v)
    }
    if(t.kind!=='売上'||t.month===month||serial(month)-serial(t.month)>12)continue
    if(t.confirmedSku&&t.confirmedSku!==t.sku){
      const k=key(t.site,t.sku,t.confirmedSku)
      confirmed.set(k,(confirmed.get(k)||0)+1)
    }else if(t.customer && t.posted>0 && t.done===t.posted){
      const k=key(t.site,t.customer,t.sku)
      purchases.set(k,(purchases.get(k)||0)+1)
    }
  }
  return {purchases,confirmed,sizes}
}
function units(v){
  const list=[['バラ',1]]
  if(v.unit==='個'){
    if(v.pack>1)list.push(['ケース',v.pack])
    if(v.ball>1)list.push(['ボール',v.ball])
  }
  return list.filter(([,n])=>v.left%n===0)
}
const bucket=(v,label,n)=>key(v.site,v.unit,label,Math.abs(v.left)/n)
const same=(a,b,k)=>!!a[k]&&a[k]===b[k]
const names=['商品名','メーカー','ブランド','カテゴリー','規格','品番が隣接','棚が同じか隣接','ケース入数','ボール入数','確認済みの取違','得意先の購入傾向']
function compare(a,b,confirmed){
  return [similarity(a,b),same(a,b,'maker'),same(a,b,'brand'),same(a,b,'category'),same(a,b,'spec'),
    near(a.sku,b.sku),['adjacent','same'].includes(shelfRelation(a.shelf,b.shelf)),same(a,b,'pack'),same(a,b,'ball'),confirmed>0].map(Number)
}
function supported([n,m,b,c,s,,,p,h,f,u]){
  // Never infer product identity from quantities, location or similar codes alone.
  return n>0 || f>0 || u>0 || (c>0 && (m+b+s+p+h)>0) || (m&&b&&s)
}
const weights=[3,2,2,2,2,1,2,1,1,7,6]
export const scoreFlags=flags=>flags.reduce((v,x,i)=>v+x*weights[i],0)
function entry(a,b,label,f1,f2,flags,prior,sale,visits,normal){
  const reasons=names.flatMap((text,i)=>flags[i]?[i===0?(flags[0]===2?'商品名の表記・規格違い':'商品名が類似'):
    i===9?'過去の取違 '+prior+'件':i===10?'同じ得意先の過去の売上　'+a.sku+' が'+visits+'件、'+b.sku+' が'+normal+'件':
    i===6?'棚 '+a.shelf+'・'+b.shelf:i===7?'ケース入数 '+a.pack:i===8?'ボール入数 '+a.ball:text]:[])
  const unit=a.unit==='個'?(a.isPk&&b.isPk?'pk':'個'):a.unit
  const qty=n=>displayQty(n,a.unit)+unit
  const quantity='不足 '+qty(-a.left)+' ／ 過剰 '+qty(b.left)+(label==='バラ'?'':'（各'+b.left/f2+label+'分）')
  return {a,b,flags,prior,sale,visits,normal,score:scoreFlags(flags),reasons,quantity,label,f1,f2}
}
const compareCode=new Intl.Collator('ja',{numeric:true})
export function swapAnalysis(data,month){
  const {groups}=groupBalances(data,month)
  const {purchases,confirmed,sizes}=history(data,month)
  const shortages=new Map(),surplus=[],pairs=[],bySale=new Map()
  let limited=false,budget=600000
  for(const g of groups){
    if(!g.inventory?.qty)continue
    const v=profile(g,sizes.get(g.sku))
    if(!v.left||Math.sign(v.left)!==Math.sign(v.qty))continue
    if(v.left>0){surplus.push(v);continue}
    for(const [label,n] of units(v)){
      const k=bucket(v,label,n)
      if(!shortages.has(k))shortages.set(k,[])
      shortages.get(k).push([v,n])
    }
  }
  const sales=new Map()
  for(const t of data.ledger.values())if(t.month===month&&t.kind==='売上'&&t.done===t.posted&&t.done>0){
    const k=key(t.site,t.sku,t.done)
    if(!sales.has(k))sales.set(k,[])
    sales.get(k).push(t)
  }
  outer:for(const b of surplus){
    const docs=sales.get(key(b.site,b.sku,b.left))||[]
    const visited=new Set()
    for(const [label,f2] of units(b)){
      const choices=shortages.get(bucket(b,label,f2))||[]
      for(const [a,f1] of choices){
        if(visited.has(a.sku))continue
        visited.add(a.sku)
        if(--budget<0 || pairs.length>=20000){limited=true;break outer}
        const prior=confirmed.get(key(b.site,b.sku,a.sku))||0
        const base=compare(a,b,prior)
        let best=supported(base)?entry(a,b,label,f1,f2,[...base,0],prior):null
        for(const t of docs){
          if(--budget<0){limited=true;break}
          const count=sku=>t.customer && purchases.get(key(b.site,t.customer,sku))||0
          const visits=count(a.sku),normal=count(b.sku)
          const flags=[...base,Number(visits>=3&&visits>=3*(normal+1))]
          if(!supported(flags))continue
          const candidate=entry(a,b,label,f1,f2,flags,prior,t,visits,normal)
          if(!best||candidate.score>best.score||candidate.score===best.score&&(!best.sale||compareCode.compare(t.id,best.sale.id)<0))best=candidate
          const current=bySale.get(t)
          if(!current||candidate.score>current.score)bySale.set(t,candidate)
        }
        if(best)pairs.push(best)
      }
    }
  }
  pairs.sort((x,y)=>y.score-x.score||compareCode.compare(x.b.sku,y.b.sku)||compareCode.compare(x.a.sku,y.a.sku))
  const {notices,occupied}=shelfReview(data,month)
  const attach=x=>{x.shelfNotice=notices.get(incidentKey(x.b.site,x.a.sku,x.b.sku))}
  pairs.forEach(attach)
  bySale.forEach(attach)
  const advice=[...notices.values()].sort((a,b)=>b.current-a.current||b.count-a.count||b.last.localeCompare(a.last))
  return {pairs,bySale,limited,advice,occupied}
}
export function swapInput(pairs){
  return pairs.map((v,i)=>[i+1,v.a.left,v.b.left,v.f1,v.f2,v.sale?.posted||0,...v.flags])
}
export function swapChecks(pairs){
  return pairs.map((v,i)=>[i+1,Number(-v.a.left/v.f1===v.b.left/v.f2),Number(v.sale?.posted===v.b.left),v.score])
}
export function verifySwaps(pairs,values){
  if(!pairs.length||JSON.stringify(swapChecks(pairs))!==JSON.stringify(values))throw Error('数量・伝票・根拠点のいずれかが一致しません。対象月、行順と全4列を確認してください。')
  return true
}
