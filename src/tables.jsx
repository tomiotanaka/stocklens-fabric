import React,{useState} from 'react'
import {Search,ChevronRight,ArrowDown,ArrowUp} from 'lucide-react'
import {summary,ranked,pct,num,yen,label,nationalRows,operationSource} from './data'
import {Spark,Delta} from './charts'
const match=(term,data)=>data.normalize('NFKC').toLowerCase().includes(term.normalize('NFKC').toLowerCase().trim())
function SearchBar({value,set,hint}){
 return <label className="search"><Search size={17}/><input type="search" placeholder={hint} aria-label={hint} value={value} onChange={e=>set(e.target.value)}/></label>
}
function Sort({k,sort,onSort,children}){
 const selected=sort.key===k
 return <th aria-sort={selected?(sort.dir===1?'ascending':'descending'):'none'}><button onClick={()=>onSort({key:k,dir:selected?-sort.dir:-1})}>{children}{selected&& (sort.dir===1?<ArrowUp size={13}/>:<ArrowDown size={13}/>)}</button></th>
}
function sorted(data,sort){return [...data].sort((a,b)=>(a[sort.key]-b[sort.key])*sort.dir)}
function Empty(){return <p className="empty">該当するデータがありません。検索条件を変更してください。</p>}
export function ProductTable({products,go,detail,page,m,b}){
 const [search,set]=useState(''),[sort,onSort]=useState({key:'count',dir:-1})
 const national=page==='national',preview=page==='home',focus=page==='focus'
 const data=national?nationalRows(m,products):products.filter(p=>focus?p.streak:true)
 const [limit,expand]=useState(30)
 const scoped=search.trim()?data.filter(p=>match(search,p.name+' '+p.code)):data
 const filtered=sort.key==='count'&&sort.dir===-1?scoped:sorted(scoped,sort)
 const rows=filtered.slice(0,preview?30:limit)
 const th={sort,onSort}
 return <section className="panel tablePanel">
 <div className="sectiontop"><h2>{national?'全100営業所の差異頻発商品':focus?'重点確認リスト':preview&&!search?'差異頻発商品 TOP30':'商品別の差異'} <small>{focus?'3か月連続':'直近12か月'}{national&&' · '+operationSource}</small></h2>
 <SearchBar value={search} set={s=>{set(s);expand(30)}} hint={national?"上位30商品の中から検索":"商品名・コードを3万点から検索"}/>
  {preview&&<div className="jumpLinks"><button className="link" onClick={()=>go('national')}>全社TOP30<ChevronRight/></button><button className="link" onClick={()=>go('similar')}>類似差異<ChevronRight/></button><button className="link" onClick={()=>go('products')}>商品一覧<ChevronRight/></button></div>}
 </div>
 {!preview&&<p className="caption">{national?label(m-11)+' 〜 '+label(m)+'の全社順位。営業所ごとに差異が残った月を1回と数え、発生回数で順位を付けています。':focus?'同じ営業所で3か月続けて差異が発生した商品です。商品を選ぶと対応を登録できます。':label(m-11)+' 〜 '+label(m)+'の営業所別・月別の発生回数順です。'}　{filtered.length}商品</p>}
 <div className="scroller"><table className="product"><thead><tr><th>順位</th><th>商品コード</th><th>商品名</th>
 
 <Sort {...th} k="count">発生回数</Sort>{b===-1&&<Sort {...th} k="sites">営業所数</Sort>}{national&&<Sort {...th} k="months">発生月数</Sort>}<Sort {...th} k="net">合計差異額</Sort>
 <Sort {...th} k="streak">連続拠点数</Sort><Sort {...th} k="change">前月比</Sort><th>推移（6か月）</th>
 </tr></thead><tbody>{rows.map(p=><tr key={p.i} onClick={()=>detail(p.i)}>
 <td><span className="medal">{p.rank}</span></td><td>{p.code}</td><td><button className="name">{p.name}</button></td>
 <td>{p.count}</td>{b===-1&&<td>{p.sites}</td>}{national&&<td>{p.months}</td>}<td>{yen(p.net)}</td><td>{p.streak}</td><td><Delta n={p.change} unit="件"/></td><td><Spark values={p.trend.slice(-6)} color={p.change>0?'#fa655e':p.change===0?'#62728f':'#00ae81'} h={23}/></td>
 </tr>)}</tbody></table></div>
 {!preview&&rows.length<filtered.length&&<button className="link more" onClick={()=>expand(n=>n+30)}>次の30件を表示（{num(rows.length)} / {num(filtered.length)}）</button>}
 {!rows.length&&<Empty/>}
 </section>
}
export function OfficeTable({m,b,select}){
 const [search,set]=useState(''),[sort,onSort]=useState({key:'rate',dir:-1})
 const data=ranked(m).map((r,i)=>({...r,rank:i+1,change:r.rate-summary(m-1,r.b).rate})).filter(r=>match(search,r.name))
 return <section className="panel tablePanel"><div className="sectiontop"><h2>全営業所の比較 <small>{data.length}営業所</small></h2><SearchBar value={search} set={set} hint="営業所を検索"/></div>
 <p className="caption">営業所を選ぶと、その営業所のダッシュボードに切り替わります。</p>
 <div className="scroller"><table><thead><tr><th>順位</th><th>営業所名</th>{Object.entries({items:'在庫品目数',count:'差異品目数',rate:'差異発生率',change:'前月比',net:'合計差異額'}).map(([k,n])=><Sort key={k} k={k} sort={sort} onSort={onSort}>{n}</Sort>)}</tr></thead><tbody>
 {sorted(data,sort).map(r=><tr key={r.b} className={b===r.b?'selected':''} onClick={()=>select(r.b)}><td>{r.rank}</td><td><button className="name">{r.name}</button></td><td>{num(r.items)}</td><td>{num(r.count)}</td><td>{pct(r.rate)}</td><td><Delta n={r.change} unit="pt"/></td><td>{yen(r.net)}</td></tr>)}
 </tbody></table></div>{!data.length&&<Empty/>}</section>
}
