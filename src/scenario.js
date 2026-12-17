export const defaults={before:45,after:10,minutes:3,wage:1800,rounds:12}
export const fields=[
 ['before','現在のリスト作成','分',1440],
 ['after','導入後のリスト作成','分',1440],
 ['minutes','1商品を点検','分',480],
 ['wage','時間単価','円',1000000],
 ['rounds','年間の実施回数','回',366]
]
export function estimate(inputs,sites){
 const parsed={}
 for(const [id,,,max] of fields){
  const raw=String(inputs[id])
  if(!/^\d+$/.test(raw)||Number(raw)>max||(id==='rounds'&&Number(raw)===0))return null
  parsed[id]=Number(raw)
 }
 const {before,after,minutes,wage,rounds}=parsed
 const count=sites*rounds,inspection=30*minutes
 const saved=(before-after)*count
 return {count,inspection,saved,cost:Math.round(saved*wage/60),
   current:(before+inspection)*count,planned:(after+inspection)*count}
}
export function median3(values){
 return [...values].sort((a,b)=>a-b)[1]
}
