import {rules,review} from './adaptive.js'
export const conditions={
 original:['従来データ','共通の30品に個別の発生確率を設定。一部に連続発生や伝票照合の例があります。'],
 random:['ランダム','各営業所の取扱商品の中から毎月均等に抽出。わずかな成績差は偶然でも生じます。'],
 season:['季節変動','3か月ごとに発生しやすい40品を交代。各品の月間発生確率は65%で、同じ季節に毎年戻ります。営業所ごとに開始月が異なります。'],
 rotation:['商品入れ替え','半年ごとに取扱商品の約2割を入れ替えます。同時に頻発する40品も交代し、旧グループは取扱対象から外れます。'],
 action:['改善対策','頻発40品中30品の月間発生確率を58%から2.5%に変更。対策開始は営業所ごとに2025年3月〜2026年3月。差異品目数は他商品で補い、選び方への影響を調べます。']
}
export const strategies=[...rules,'fixed','locked','adaptive']
export function summarize(data,b=-1){
 const sites=b<0?data.sites:[data.sites[b]]
 const hits=Object.fromEntries(strategies.map(k=>[k,0]))
 const usage=Object.fromEntries(rules.map(k=>[k,0]))
 const months=Array.from({length:12},()=>({auto:0,locked:0,mode:null,changes:0}))
 for(const site of sites){
  const locked=site.months[0]
  for(let j=0;j<12;j++){
   const mode=site.months[j],scores=site.scores[j+12]
   const score=key=>scores[rules.indexOf(key)]
   for(const k of rules)hits[k]+=score(k)
   hits.fixed+=score(site.fixed)
   hits.locked+=score(locked)
   hits.adaptive+=score(mode)
   usage[mode]++
   const m=months[j]
   m.auto+=score(mode)
   m.locked+=score(locked)
   if(b>=0)m.mode=mode
   if(j&&mode!==site.months[j-1])m.changes++
  }
 }
 const top=Math.max(...rules.map(k=>hits[k]))
 return {key:data.key,hits,usage,months,size:sites.length*360,
  changes:months.reduce((n,m)=>n+m.changes,0),best:rules.filter(k=>hits[k]===top)}
}
export function decisionAt(site,end=24){
 return review(site.scores.slice(end-12,end).map(row=>Object.fromEntries(rules.map((k,j)=>[k,{hits:row[j]}]))))
}
