// [document, kind, source, destination, sku, expected, observed, expected at destination, observed there]
export const teams=['すべて','出荷担当','入荷担当','在庫管理']
export const causes=['未確認','計上漏れ','締め時刻のずれ','入力数量の誤り','別の原因']
export const remedies=['未対応','計上を確認','締め時刻を統一','入力手順を修正','再計数を実施']
export const docId=r=>'SPRT'[r[1]]+String(r[0]).padStart(5,'0')
export const same=r=>r[5]!==0&&r[5]===r[6]&&(r[1]!==3||(r[7]!==0&&r[7]===r[8]))
export function resultOf(mark,observed){
 if(!mark)return '未依頼'
 if(!mark[3])return '原票待ち'
 if(!mark[4])return '対策待ち'
 if(!observed)return '翌月待ち'
 if(mark[5])return '再確認済み'
 return observed[1]||observed[2]?'再確認':'翌月差異なし'
}
export function cards(batches,events){
 const states=new Map(events.map(v=>[v[0]+':'+v[1],v]))
 return batches.flatMap(([m,docs],index)=>{
  const follow=new Map((batches[index+1]?.[2]||[]).map(r=>[r[0],r]))
  return docs.map(row=>{
   const id=m+':'+row[0],mark=states.get(id),next=follow.get(row[0])
   return {m,row,id,mark,next,stage:resultOf(mark,next)}
  })
 })
}
export function record(events,card,value){
 if(!Number.isInteger(value)||value<1||value>(card.mark?4:3))throw Error('区分を選んでください。')
 const v=card.mark?[...card.mark]:[card.m,card.row[0],value,0,0]
 if(card.mark){
  if(card.stage==='再確認'&&value===1)return [...events,[...v,1]]
  if(v[4])throw Error('登録済みです。')
  v[v[3]?4:3]=value
 }
 return [...events,v]
}
export function grade(rows,picked){
 const truth=rows.filter(same),hits=truth.filter(r=>picked.has(r[0])).length
 return {hits,misses:truth.length-hits,falsePositives:picked.size-hits}
}
export function exercise(batches){
 // Two disjoint six-document sets. One real two-sided match per set.
 return batches.slice(0,2).map(([,docs])=>{
  const pool=docs.filter(r=>r[1]===3)
  return [pool.find(same),...pool.filter(r=>!same(r)&&(r[6]||r[8])).slice(0,5)]
 })
}
export function trialSummary(runs){
 const paired=runs.map(pair=>pair.find(x=>!x.aided).ms-pair.find(x=>x.aided).ms).sort((a,b)=>a-b)
 if(!paired.length)return null
 const n=paired.length
 return (paired[Math.floor((n-1)/2)]+paired[Math.floor(n/2)])/2
}
