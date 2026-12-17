import {DemoReview} from './reviewPanel'
import React,{useMemo,useState} from 'react'
import {Search,ArrowRight} from 'lucide-react'
import {catalog,offices,label,num,operationSource,operations} from './data'
import {documents,types,checks,describeQty,intervention} from './documents'

function Side({side,d,detail}){
 return <button className="ledgerSide" onClick={()=>detail(d.i,side.site)}>
 <b>{offices[side.site]}<ArrowRight size={13}/></b>
 <span>未計上の影響 {describeQty(side.expected)}　棚卸 {describeQty(side.observed)}</span>
 <span>残りの差 {describeQty(side.residual)}</span></button>
}
export function Ledger({m,b,detail,draft,matched=false}){
 const all=useMemo(()=>documents(m,b),[m,b])
 const [kind,setKind]=useState(-1),[term,setTerm]=useState(''),[mode,select]=useState(matched?'数量一致':'未計上あり'),[n,more]=useState(20)
 const words=term.normalize('NFKC').toLowerCase().trim().split(/\s+/)
 const results=all.filter(d=>{
  if(mode==='未計上あり'?d.match==='計上済み':mode!=='すべて'&&d.match!==mode)return false
  const text=[d.id,catalog[d.i].name,catalog[d.i].code,offices[d.b],offices[d.to]].join(' ').normalize('NFKC').toLowerCase()
  return words.every(w=>text.includes(w))
 })
 const filtered=kind<0?results:results.filter(x=>x.k===kind)
 return <section className="panel tablePanel ledger">
 <div className="sectiontop"><h2>棚卸と伝票の照合</h2>
 <label className="search"><Search size={16}/><input aria-label="伝票を検索" type="search" value={term} placeholder="伝票番号・商品・営業所" onChange={e=>{setTerm(e.target.value);more(20)}}/></label>
 <select aria-label="照合結果" value={mode} onChange={e=>{select(e.target.value);more(20)}}>{['未計上あり','数量一致','要確認','計上済み','すべて'].map(t=><option key={t}>{t}</option>)}</select></div>
 <p className="caption">{label(m)}　{b<0?'全営業所':offices[b]}　架空伝票 {num(all.length)}件</p>
 <div className="docOverview">
  <div><b>{operationSource}</b><span>{operations?(operations.source==='model'?'明細と同じモデルの伝票':'過去の伝票照合記録'):'ブラウザ内の架空伝票'}</span></div>
  <button aria-pressed={mode==='未計上あり'} onClick={()=>{select('未計上あり');setKind(-1);setTerm('');more(20)}}>未計上あり <b>{num(all.filter(x=>x.match!=='計上済み').length)}件</b></button>
  <button aria-pressed={mode==='数量一致'} onClick={()=>{select('数量一致');setKind(-1);setTerm('');more(20)}}>数量一致 <b>{num(all.filter(x=>x.match==='数量一致').length)}件</b></button>
  <button aria-pressed={mode==='要確認'} onClick={()=>{select('要確認');setKind(-1);setTerm('');more(20)}}>要確認 <b>{num(all.filter(x=>x.match==='要確認').length)}件</b></button>
 </div>
 <DemoReview m={m} b={b} results={filtered}/>
 <div className="kinds">{['全種類',...types].map((k,j)=><button key={k} aria-pressed={kind===j-1} onClick={()=>{setKind(j-1);more(20)}}>{k}<b>{j?results.filter(x=>x.k===j-1).length:results.length}</b></button>)}</div>
 <p className="caption">月末時点の実績と帳簿の差を、商品・営業所ごとに合算します。移動は両拠点で数量と符号が合う場合だけ「数量一致」です。返品は顧客からの返品を指します。原因の確定には現物と原票の確認が必要です。</p>
 {filtered.slice(0,n).map(d=><article className="paper" key={d.id}>
 <div className="sectiontop"><span className={'outcome '+(d.match==='数量一致'?'good':d.match==='要確認'?'review':'')}>{d.match}</span>
 <b>{types[d.k]}　{d.id}</b><small>{d.day}日　実績 {d.physical}個 ／ 計上 {d.booked}個</small></div>
 <button className="name" onClick={()=>detail(d.i,d.b)}>{catalog[d.i].name}　{catalog[d.i].code}</button>
 <div className="ledgerSides"><Side side={d.a} {...{d,detail}}/>{d.z&&<><ArrowRight size={15}/><Side side={d.z} {...{d,detail}}/></>}</div>
 {d.match==='数量一致'?<div className="docPlan">
 <div><strong>原因候補　{intervention(d).title}</strong><p>確認手順　{checks[d.k]}。</p>
 <p>改善案　{intervention(d).plan.split('｜')[1]}。</p></div>
 <button className="link" onClick={()=>draft(d.i,b<0?d.b:b,intervention(d).plan)}>対策案を開く <ArrowRight size={14}/></button>
 </div>:d.match==='要確認'&&<p>数量だけでは原因を特定できません。{checks[d.k]}。</p>}</article>)}
 {!filtered.length&&<p className="empty">{all.length?'該当する伝票はありません。':'この期間の伝票は未収録です。'}</p>}
 {filtered.length>n&&<button className="link more" onClick={()=>more(n+20)}>次の20件を表示（{n} / {filtered.length}）</button>}
 </section>
}
