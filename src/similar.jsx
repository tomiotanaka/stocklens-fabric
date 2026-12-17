import React,{useMemo,useState} from 'react'
import {Download,Search} from 'lucide-react'
import {similar,catalog,kinds,offices,num,yen,label,sign} from './data'

const descriptions=[
 '同じ営業所で、商品名とブランドが同じで規格が異なり、過不足の数量が一致した組です。棚札と規格を照合してください。',
 '同じ商品で、一方の不足と別の営業所の過剰が同数です。営業所間の移動伝票を確認してください。複数の相手候補がある場合もあります。',
 '差異数量がケース入数の整数倍です。ケースとバラの入力単位を確認してください。',
 '同じ営業所・商品で同じ向きと数量の差異が、対象月を含む直近12か月で3回以上あります。計数方法や入出庫の記録を確認してください。'
]
const terms=x=>x?[offices[x.b],catalog[x.i].code,catalog[x.i].name].join(' '):''
const norm=s=>s.normalize('NFKC').toLowerCase()
const info=x=>x?[offices[x.b],catalog[x.i].code,catalog[x.i].name,x.q,x.q*catalog[x.i].price]:['','','','','']
function save(rows,m,kind){
 const headers=['営業所','商品コード','商品名','差異数量','差異額（円）']
 const data=[['対象月','候補',...headers,...headers.map(h=>'比較先'+h),'直近12か月の一致月数','ケース入数'],
 ...rows.map(({a,d,months})=>[label(m),kinds[kind],...info(a),...info(d),months,catalog[a.i].pack])]
 const cell=v=>typeof v==='number'?v:'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 const blob=new Blob(['\uFEFF'+data.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
 const link=document.createElement('a');link.href=URL.createObjectURL(blob)
 link.download='StockLens_類似差異_'+kinds[kind]+'_'+label(m)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
function Side({x,detail}){
 const p=catalog[x.i]
 return <div className="candidate"><button className="name" onClick={()=>detail(x.i,x.b)}>{p.name}</button>
 <span>{offices[x.b]}　{p.code}</span><strong className={x.q>0?'over':'short'}>{sign(x.q)+Math.abs(x.q)} 個　{yen(x.q*p.price)}</strong></div>
}
export function Similar({m,b,detail}){
 const all=useMemo(()=>similar(m,b),[m,b])
 const [kind,choose]=useState(0),[search,set]=useState(''),[limit,more]=useState(30)
 const words=norm(search).trim().split(/\s+/)
 const matches=all.filter(({a,d})=>words.every(w=>!w||norm(terms(a)+' '+terms(d)).includes(w)))
 const rows=matches.filter(r=>r.kind===kind)
 return <section className="panel tablePanel similar">
 <div className="sectiontop"><h2>差異の候補 <small>{label(m)}　{b<0?'全営業所':offices[b]}</small></h2>
 <label className="search"><Search size={16}/><input type="search" value={search} onChange={e=>{set(e.target.value);more(30)}} placeholder="商品・コード・営業所で検索" aria-label="類似差異を検索"/></label>
 <button className="link" disabled={!rows.length} onClick={()=>save(rows,m,kind)}><Download/>候補をCSV保存</button></div>
 <div className="kinds">{kinds.map((k,i)=><button key={k} aria-pressed={i===kind} onClick={()=>{choose(i);more(30)}}>{k} <b>{num(matches.filter(r=>r.kind===i).length)}</b></button>)}</div>
 <p className="caption">{descriptions[kind]}<br/>一致月数は直近12か月で同じ組み合わせ・数量・符号が出た月数です。原因は未確定です。</p>
 <div className="pairs">{rows.slice(0,limit).map(({a,d,months})=><article key={[a.i,a.b,d?.b,d?.i].join('-')}>
 <Side x={a} detail={detail}/>{d?<Side x={d} detail={detail}/>:<span>{kind===2?catalog[a.i].pack+'個入 × '+Math.abs(a.q/catalog[a.i].pack)+'ケース':'同じ差異が3回以上'}</span>}
 <span className="months">一致月数 <b>{months}</b> / 12</span></article>)}</div>
 {rows.length===0&&<p className="empty">該当する候補はありません。検索条件や分類、対象月を変更してください。</p>}
 {rows.length>limit&&<button className="link more" onClick={()=>more(limit+30)}>次の30件を表示（{limit} / {num(rows.length)}）</button>}
 </section>
}
