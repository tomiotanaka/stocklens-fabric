import {methods} from './adaptive'
import {advice} from './insights'
import {outlook,models} from './forecast'
import React,{useState,useRef} from 'react'
import {Sparkles,X,ChevronRight,ArrowRight,Send} from 'lucide-react'
import {label,pct,num,summary,ranked,products,offices,yen} from './data'
export function Assistant({m,b,detail,close}){
 const r=b<0?ranked(m)[0]:summary(m,b),all=summary(m),prev=summary(m-1,r.b)
 const [entry,set]=useState(''),[history,add]=useState([])
 const bottom=useRef(null)
 const rows=products(m,r.b),first=rows[0],gap=r.rate-all.rate
 function respond(q){
  const office=offices.findIndex(s=>q.includes(s)||s.length>4&&q.startsWith(s.slice(0,-3)))
  const site=office<0?r:summary(m,office)
  const list=office<0?rows:products(m,office)
  const p=list.find(p=>q.includes(p.code)||q.includes(p.name))||list.find(p=>q.includes(p.name.split(' ')[0]))
  if(/外れ|はずれ|的中しな/.test(q)){
    if(office<0&&b<0)return '営業所ごとに検証します。「翌月予測」の「的中率・外れた理由」から営業所を選ぶか、営業所名を含めて質問してください。'
    const v=outlook(m,site.b)
    const labels={quiet:'直近3か月に差異なし',border:'直近に発生し30位と同点',active:'直近に発生し30位より高得点'}
    return '従来の自動選択で、'+site.name+'の評価期間で外れた枠は'+(v.size-v.hits)+'件。'+v.misses.map(({key,rows})=>labels[key]+'が'+rows.length+'件').join('、')+'。予測時点の特徴で分類しています。'
  }
  if(/予測|来月|翌月/.test(q)){
    const scope=office>=0?office:b
    const v=outlook(m,scope)
    if(scope>=0){
     const key=v.review.next.mode
     return label(m+1)+'の'+offices[scope]+'では毎月見直しで「'+methods[key]+'」を採用。先頭の3品は'+v.candidates[key].slice(0,3).map(x=>products(m,scope).find(t=>t.i===x.i).name).join('、')+'です。過去12か月の毎月見直しは'+v.review.hits+' / '+v.size+'件的中しました。'
    }
    return label(m+1)+'の'+summary(m,scope).name+'で「'+models[v.next]+'」を使って優先的に確認する商品は、'+v.rows.slice(0,3).map(x=>products(m,scope).find(t=>t.i===x.i).name).join('、')+'です。'+(scope<0?'全国のどこかで発生した場合の':'営業所内の')+'過去12か月の的中数（検証時は'+models[v.chosen]+'）は'+v.hits+' / '+v.size+'件です。'
  }
  if(/原因|なぜ/.test(q))return advice((p||list[0]).i,site.b,m)
  if(/他に|ほか|他の|注意すべき/.test(q)){
    const a=list.filter(x=>x.streak&&x.i!==list[0].i).slice(0,3)
    return a.length?site.name+'でほかに3か月連続で差異が出たのは、'+a.map(x=>x.name).join('、')+'などです。':'ほかに3か月連続の差異はありません。'
  }
  if(p||/対策|商品|確認方法/.test(q)){
   const item=p||list[0]
   return site.name+'の'+item.name+'は、直近12か月で'+item.count+'回の差異がありました。'+advice(item.i,site.b,m)
  }
  if(office>=0||/原因|なぜ|前月|差異|金額|全社|営業所/.test(q)){
    const x=/全社|全営業所/.test(q)?all:site
    return x.name+'の差異発生率は'+pct(x.rate)+'、前月は'+pct(summary(m-1,x.b).rate)+'です。差異品目数は'+num(x.count)+'、合計差異額は'+yen(x.net)+'です。原因の特定には入出庫伝票と現物の照合が必要です。'
  }
  return '試作版では営業所の差異、商品名、対策の質問に対応しています。下の質問例からも選べます。'
 }
 function ask(q){
  if(!q.trim())return
  add(h=>[...h,{q,a:respond(q.trim())}]);set('')
  requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}))
 }
 return <aside className="assistant panel" aria-label="AIアシスタント">
 <div className="assistantHead"><Sparkles className="blue" size={27} fill="currentColor"/><h2>AIアシスタント</h2><button onClick={close} aria-label="アシスタントを閉じる"><X size={19}/></button></div>
 <div className="chatScroll">
 <div className="intro"><span>デモ</span>架空のデータをもとに集計結果と確認のヒントを表示します。回答は定型文です。</div>
 <div className="chatText">
 <p>{label(m)}の<b>{r.name}</b>の差異発生率は<b>{pct(r.rate)}</b>で、{b<0?'全営業所で最も高く、':''}全社平均（{pct(all.rate)}）{Math.abs(gap)<.005?'と同じです。':<>より<b>{Math.abs(gap).toFixed(2)}ポイント{gap>0?'高く':'低く'}</b>なっています。</>}</p>
 <p>合計差異額は<b>{yen(r.net)}</b>です。金額は過不足で相殺されるため、差異のある品目数も確認しましょう。前月の{num(prev.count)}品目から今月は<b>{num(r.count)}品目</b>になりました。</p>
 <div className="callout">{r.name}の「{first.name}」は、直近12か月で{first.count}回の差異が発生しています。{advice(first.i,r.b,m)}</div>
 <button className="link" onClick={()=>detail(first.i,r.b)}>該当データの詳細を見る<ChevronRight/></button>
 <div aria-live="polite">{history.map((item,i)=><div key={i}><p className="prompt">{item.q}</p><p>{item.a}</p></div>)}</div>
 <div className="questions"><h3>こんな質問はいかがですか？</h3>{[r.name+'の差異の主な原因は？',first.name+'の確認方法は？','来月の確認候補は？'].map(q=><button key={q} onClick={()=>ask(q)}>{q}<ArrowRight size={16}/></button>)}</div>
 <div ref={bottom}/></div></div>
 <form onSubmit={e=>{e.preventDefault();ask(entry)}}><input value={entry} onChange={e=>set(e.target.value)} placeholder="質問を入力してください" maxLength={180} aria-label="分析への質問"/><button className="primary" aria-label="質問を送信"><Send size={18}/></button></form></aside>
}
