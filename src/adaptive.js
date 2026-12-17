// Same rules at every site. Only use completed monthly trials, with no knowledge of scenario labels.
export const methods={long:'全期間',weighted:'直近3か月を加重',base:'直近12か月',season:'前年までの同季',trend:'直近6か月重視'}
export const rules=Object.keys(methods)
export const descriptions={
 long:'全履歴の発生回数です。',weighted:'全履歴の発生回数に直近3か月の回数を加えます。',
 base:'直近12か月の発生回数です。',season:'前年以前の予測対象月とその前後1か月の発生回数です。',
 trend:'直近6か月のうち、新しい3か月を3倍、前の3か月を1倍で集計します。'
}
export function review(past){
 const window=past.slice(-12)
 const scores=Object.fromEntries(rules.map(key=>[key,window.reduce((s,t,i)=>s+t[key].hits*(i>=9?2:1),0)]))
 const best=rules.reduce((a,k)=>scores[k]>scores[a]?k:a)
 const gap=scores[best]-scores.long
 return {scores,best,gap,mode:window.length===12&&gap>=4?best:'long',months:window.length}
}
export function replay(history){
 const start=history.length-12
 const months=history.slice(start).map((t,i)=>{
  const {mode,months}=review(history.slice(0,start+i))
  return {target:t.target,mode,months,...t[mode]}
 })
 const next=review(history)
 return {months,next,hits:months.reduce((n,t)=>n+t.hits,0),amount:months.reduce((n,t)=>n+t.amount,0),
  changes:months.filter((t,i)=>i&&t.mode!==months[i-1].mode).length}
}
