import React,{useMemo,useState} from 'react'
import {ArrowRight,CheckCircle2,FlaskConical} from 'lucide-react'
import data from './variants.json'
import {catalog,offices,label,num,pct} from './data'
import {methods,rules,descriptions} from './adaptive'
import {conditions,summarize,decisionAt} from './experiment'

const signed=n=>(n>0?'+':'')+num(n)
const rate=(n,d)=>pct(n*100/d)
const total=data.reduce((n,d)=>n+d.lines,0)
export function Choice({decision,previous}){
 const {mode,months,scores,gap,best}=decision
 return <div className="choice">
 <b>次の30商品には「{methods[mode]}」を採用</b>
 {previous&&<span>{previous===mode?'前月と同じ':methods[previous]+'から変更'}</span>}
 <p>{months<12?'成績が12か月分に満たないため全期間を使用します。':best==='long'?'全期間が最高点です。同点なら全期間を優先します。':methods[best]+'が全期間を'+gap+'点上回りました。'+(gap<4?'差が4点未満なので全期間を使います。':'4点以上の差があるため採用します。')}</p>
 <details><summary>選定の根拠と各方式の点数</summary>
 <p>営業所ごとに、直近12か月の的中数に直近3か月分をもう一度加算します。4点は試作用に決めた基準です。各商品の優先点とは別です。</p>
 {rules.map(k=><div className="pointRow" key={k}><span>{methods[k]}</span><b>{scores[k]}点</b></div>)}</details>
 </div>
}
export function Experiments({initial,back,repeat}){
 const [site,setSite]=useState(initial)
 const [index,pick]=useState(0)
 const results=useMemo(()=>data.map(d=>summarize(d,site)),[site])
 const d=data[index],v=results[index],local=site>=0?d.sites[site]:null
 const {hits:h}=v
 const maximum=Math.max(...rules.map(k=>h[k]),1)
 return <>
 <section className="panel study lab">
 <div className="labHeader"><div><h2>条件が変わると、どの選び方が強い？</h2>
 <p>架空の{num(total/10000)}万明細をMacで検証 · 各条件300万明細</p></div>
 <label>検証する営業所<select aria-label="検証する営業所" value={site} onChange={e=>setSite(Number(e.target.value))}>
 <option value="-1">全100営業所</option>{offices.map((name,b)=><option key={b} value={b}>{name}</option>)}</select></label></div>
 <button className="link" onClick={repeat}>3回ずつの反復試験を見る <ArrowRight/></button>
 <div className="labNote"><CheckCircle2 size={17}/>2025年9月〜2026年8月 · 毎月30商品 · 各条件 {num(v.size)}枠。翌月、同じ営業所で差異が出た商品を的中とします。</div>
 <div className="scroller">
 <table className="labTable"><thead><tr><th>条件を選択</th><th>従来の3方式<br/>年初に固定</th><th>新しい5方式<br/>年初に固定</th><th>5方式<br/>毎月見直し</th><th>見直し効果<br/>固定との差</th></tr></thead>
 <tbody>{results.map(({key,hits,size},i)=><tr key={key} className={i===index?'current':''} onClick={()=>pick(i)}>
 <td><button aria-pressed={i===index}>{conditions[key][0]}<ArrowRight size={14}/></button></td>
 {['fixed','locked','adaptive'].map(k=><td key={k}><b>{rate(hits[k],size)}</b><small>{num(hits[k])}件</small></td>)}
 <td>{signed(hits.adaptive-hits.locked)}件</td></tr>)}</tbody></table></div>
 <p>「年初」は評価を始める9月です。固定では最初に選んだ方式を12か月使い、順位は毎月更新します。右端は同じ5方式で選び直す効果だけを比べています。</p>
 </section>
 <section className="panel study lab" key={d.key+'-'+site}>
 <div className="sectiontop"><h2>{conditions[d.key][0]}の内訳</h2><b className="scopeTag">{site<0?'全100営業所':offices[site]}</b></div>
 <p>{conditions[d.key][1]}</p>
 <div className="labSplit"><div><h3>1方式だけを使った場合の的中率</h3>
 {rules.map(k=><div className={'ruleBar '+(v.best.includes(k)?'winning':'')} key={k}>
 <span>{methods[k]}</span><div><i style={{width:100*h[k]/maximum+'%'}}/></div><b>{rate(h[k],v.size)}</b></div>)}
 <p>単独で最多の「{v.best.map(k=>methods[k]).join('・')}」と比べ、毎月見直しは {signed(h.adaptive-h[v.best[0]])}件。最多の方式は評価後に判明したものです。</p>
 </div><div><h3>毎月見直しで採用した回数</h3>
 {rules.map(k=><div key={k} className="pointRow"><span>{methods[k]}</span><b>{num(v.usage[k])}回</b></div>)}
 <p>評価期間内の前月からの変更は延べ{num(v.changes)}回。最初の月を除きます。</p></div></div>
 {local?<><Choice decision={decisionAt(local)} previous={local.months.at(-1)}/>
 <details><summary>{offices[site]}の2026年9月の候補30商品</summary>
 <p>この条件での予測リストです。9月の実績はありません。</p>
 <ol className="simList">{local.list.map(i=><li key={i}>{catalog[i].name} <small>{catalog[i].code}</small></li>)}</ol></details></>:
 <button className="link" onClick={()=>setSite(0)}>福岡営業所の方式と候補30商品を見る <ArrowRight/></button>}
 <details><summary>月別の的中数と方式の変更を見る</summary>
 <div className="scroller"><table className="strategy"><thead><tr><th>対象月</th><th>5方式固定</th><th>毎月見直し</th><th>{local?'採用方式':'変更拠点数'}</th></tr></thead>
 <tbody>{v.months.map((m,j)=><tr key={j}><td>{label(48+j)}</td><td>{num(m.locked)}</td><td>{num(m.auto)}</td><td>{local?methods[m.mode]:j?m.changes:'—'}</td></tr>)}</tbody></table></div></details>
 <details><summary>条件の作り方と検証の限界</summary>
 <p>乱数シード {d.seed}。各条件は100拠点 × 60か月 × 500行。営業所と月ごとの相殺後の差異品目数をそろえ、各条件で{num(d.balances)}件を照合しました。データごとに乱数も変えているため発生条件だけの効果とは限りません。</p>
 <p>各月の予測は前月末までの履歴を使用。従来は3方式の過去12か月の的中数で決定。新方式は直近3か月を二重に数え、全期間より4点以上高いときだけ別の方式を選びます。</p>
 {rules.map(k=><p key={k}><b>{methods[k]}　</b>{descriptions[k]}</p>)}
 <p>各条件1回の合成データ実験です。季節変動・入れ替えは意図的に強くしています。無作為な結果の差を一般化できません。比較は開発時の固定記録で、通常画面のFabric更新とは独立しています。</p>
 </details>
 <button className="link" onClick={()=>back(site)}><FlaskConical/>通常データの翌月予測に戻る</button>
 </section>
 </>
}
