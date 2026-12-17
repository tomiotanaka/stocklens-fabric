import React,{useState} from 'react'
import {catalog,label,num,offices,pct} from './data'
import {models} from './forecast'
import {combine} from './diagnosis'

const sign=x=>(x>0?'+':'')+x
const success=v=>v.slots?pct(v.hits*100/v.slots):'—'
const mean=(v,key)=>v.slots?(v[key]/v.slots).toFixed(2):'—'
function Breakdown({stats,method}){
 const {long,other}=stats
 if(!long.slots&&!other.slots)return <p>毎月の30商品が一致し、入れ替わった商品はありません。</p>
 const bias=long.coreHits-other.coreHits
 const rest=long.hits-other.hits-bias
 return <>
 <p>両方式に共通する商品を除き、各月・各営業所で片方だけが選んだ商品を比較しました。件数は延べ数です。</p>
 <div className="scroller"><table className="strategy"><thead><tr><th>比較項目</th><th>全期間のみ</th><th>{models[method]}のみ</th></tr></thead><tbody>
 {[['選んだ枠',v=>num(v.slots)],['的中',v=>num(v.hits)+'件'],['的中率',success],['直近12か月の平均発生回数',v=>mean(v,'year')+'回'],['それ以前の平均発生回数',v=>mean(v,'older')+'回'],['特別設定の30品で的中',v=>v.coreHits+'件'],['その他の商品で的中',v=>v.hits-v.coreHits+'件']].map(([name,fn])=><tr key={name}><td>{name}</td><td>{fn(long)}</td><td>{fn(other)}</td></tr>)}
 </tbody></table></div>
 <div className="noteBox"><b>どこで差がついたか</b>
 <p>全期間方式は、発生傾向を個別に設定した30品で {sign(bias)}件、残りの商品で {sign(rest)}件、計 {sign(bias+rest)}件の差です。{bias>0&&rest<0?'特別設定の30品を除くと的中数の優劣が逆転します。':''}</p>
 <p>合成データの設定が結果に影響します。平均は各予測時点の過去の発生月数です。実際の欠品や作業ミスの原因は特定できません。</p></div>
 </>
}
export function Analysis({groups,m,select}){
 const [key,set]=useState(groups[0].key)
 const group=groups.find(g=>g.key===key)
 const total=groups.reduce((n,x)=>n+x.delta,0)
 return <div className="study breakdown">
 <h3>予測の差を自動分析</h3>
 <p>{label(m-11)}〜{label(m)}の的中数は、従来の自動選択が全期間方式に対して {sign(total)}件。{m<35?'選択期間が不足するため直近12か月方式で代用しました。':'方式を決めた前年と、翌年の成績を比べます。'}</p>
 <div className="scroller"><table className="strategy"><thead><tr><th>採用方式</th><th>拠点数</th><th>前年の差</th><th>評価年の差</th></tr></thead><tbody>
 {groups.map(g=><tr key={g.key} className={key===g.key?'autoRule':''}><td><button className="link" aria-pressed={g.key===key} onClick={()=>set(g.key)}>{models[g.key]}</button></td><td>{g.sites.length}</td><td>{m>=35?sign(g.train):'—'}</td><td>{sign(g.delta)}</td></tr>)}
 </tbody></table></div>
 <h3>{models[key]}を使った{group.sites.length}営業所</h3>
 <div className="siteChips">{group.sites.map(({b,delta})=><button key={b} onClick={()=>select(b)}>{offices[b]}　{sign(delta)}件</button>)}</div>
 {key==='long'?<p>比較対象と同じ方式です。営業所を選ぶと直近12か月方式との差を確認できます。</p>:<Breakdown stats={group} method={key}/>}
 </div>
}
export function LocalAnalysis({v}){
 const [choice,set]=useState('long')
 const examples=v.differences.flatMap(x=>x.examples).filter(x=>x.name===choice).sort((a,b)=>b.amount-a.amount)
 return <div className="study breakdown">
 <h3>予測の差を自動分析</h3>
 <p>自動選択の{v.size}枠中、翌月に差異が出なかったのは{v.size-v.hits}枠。{v.chosen==='long'?'採用方式が全期間のため直近12か月と比較します。':'全期間方式で拾えた商品も調べます。'}</p>
 <Misses v={v}/>
 <Breakdown stats={combine(v.differences)} method={v.alternative}/>
 <h3>片方の方式だけで的中した商品</h3>
 <div className="siteChips">{['long','other'].map(k=><button key={k} aria-pressed={choice===k} onClick={()=>set(k)}>{models[k==='long'?k:v.alternative]}のみ</button>)}</div>
 {examples.length?<div className="scroller compact"><table className="strategy"><thead><tr><th>商品</th><th>対象月</th><th>直近12か月</th><th>それ以前</th><th>絶対差異額</th></tr></thead><tbody>
 {examples.map(x=><tr key={x.target+'-'+x.i}><td>{catalog[x.i].name}</td><td>{label(x.target)}</td><td>{x.year}回</td><td>{x.history-x.year}回</td><td>{num(x.amount)}円</td></tr>)}</tbody></table></div>:<p>該当する商品はありません。</p>}
 </div>
}

const bucketLabels={
 quiet:['直近3か月に差異なし','古い履歴で上位に残った商品です。現在も取り扱っているか確認してください。'],
 border:['直近に発生・30位と同点','順位の境目にある商品です。同点時の並べ方で候補が変わる可能性があります。'],
 active:['直近に発生・30位より高得点','最近も差異がありました。対策や取扱量の変化を確認してください。']
}
function Misses({v}){
 const [index,set]=useState(0)
 if(!v.misses.length)return null
 const group=v.misses[index]
 return <div className="noteBox">
 <b>外れた枠の内訳 · {models[v.chosen]}</b>
 <div className="siteChips">{v.misses.map(({key,rows},i)=><button key={key} aria-pressed={i===index} onClick={()=>set(i)}>{bucketLabels[key][0]}　{rows.length}件</button>)}</div>
 <p>{bucketLabels[group.key][1]} 分類は予測時点の状況に基づく調査の手がかりです。</p>
 <details><summary>該当商品と選定時の点数を見る（{group.rows.length}件）</summary>
 <div className="scroller compact"><table className="strategy"><thead><tr><th>商品名</th><th>対象月</th><th>直近3か月</th><th>優先点</th><th>30位</th></tr></thead>
 <tbody>{group.rows.map(p=><tr key={p.target+'-'+p.i}><td>{catalog[p.i].name}</td><td>{label(p.target)}</td><td>{p.recent}回</td><td>{p.score}</td><td>{p.cutoff}</td></tr>)}</tbody></table></div></details>
 </div>
}
