import {Evidence} from './improvements'
import React,{useRef,useEffect} from 'react'
import {X,Printer,Download,ClipboardCheck} from 'lucide-react'
import {originData,latest,label,summary,facts,products,pct,num,yen,span} from './data'
export function Modal({close,title,children}){
 const ref=useRef()
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog aria-label={title} ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><div className="dialogBody">
 <div className="sectiontop"><h2>{title}</h2><button onClick={close} aria-label="閉じる"><X/></button></div>
 {children}</div></dialog>
}
export function Item({b,m,i,save}){
 const p=products(m,b).find(x=>x.i===i),sites=facts(i,b,m)
 const months=span(m,12).reverse()
 return <><p className="caption">{p.code}　{summary(m,b).name}　{label(m-11)} 〜 {label(m)}</p>
 <div className="facts"><div>発生回数<b>{p.count}回</b></div><div>発生営業所<b>{p.sites}拠点</b></div><div>合計差異額<b>{yen(p.net)}</b></div></div>
 <Evidence {...{i,b,m}}/>
 <h3>{b<0?label(m)+'の差異明細（'+sites.length+'拠点）':'直近12か月の差異'}</h3>
 <div className="scroller compact"><table><thead><tr><th>{b<0?'営業所':'対象月'}</th><th>差異金額</th></tr></thead><tbody>
 {(b<0?sites:months.map(d=>({name:label(d),net:facts(i,b,d)[0]?.net||0}))).map(r=><tr key={r.name}><td>{r.name}</td><td>{yen(r.net)}</td></tr>)}
 </tbody></table>{b<0&&!sites.length&&<p>対象月の差異はありません。</p>}</div>
 <button className="primary" onClick={()=>save(i)}><ClipboardCheck size={17}/>対策を登録</button></>
}
export function Rules(){
 return <div className="rules"><p>試作版の対象は架空の100営業所、3万商品、5年間の300万明細です。会社の実データは含みません。</p>
 <h3>月別の全社・営業所集計</h3><p>差異が出た品目数を在庫品目数で割ります。全社は各営業所の品目数を足してから計算します。合計差異額は過剰をプラス、不足をマイナスとして合算した金額です。</p>
 <h3>差異頻発商品 TOP30</h3><p>3万商品の直近12か月を集計します。同じ営業所・商品・月の金額を合算し、ゼロ以外を1回とします。順位は回数順です。前月比は当月と前月の発生件数の差です。商品名・コードで全3万商品を検索できます。全社・営業所別の明細と商品表は同じデータを使っています。</p>
 <h3>類似差異</h3><p>対象月の相殺後の数量を使います。規格違いは同じ営業所で商品名から重量・容量を除いた文字列が一致し、過不足が同数の組。営業所間は同一商品の過不足が同数の組です。ケース入数の倍数や、直近12か月で同じ数量と符号が3回以上出た商品も抽出します。同じ明細が複数の候補に入る場合があります。候補の金額を合算しないでください。</p><h3>重点確認商品</h3><p>同じ営業所で直近3か月すべてに差異が発生した商品です。連続拠点数はその条件を満たした営業所数です。</p>
 <h3>試作の範囲</h3><p>選択できるのは2023年8月から{label(latest)}までです。比較用に過去の集計も使用しています。対策は営業所・商品・月ごとにこのブラウザに保存します。営業所の翌月予測は過去成績で5方式から毎月見直します。全国一括と従来の自動選択は3方式です。5条件比較はローカルで検算した合成データの固定記録です。伝票は同梱の架空データです。外部AIは使用していません。{originData?'Fabricの明細モデルから取得した時点のデータです。更新時には全期間を再取得します。':'ローカルの架空データを使用しています。'}</p></div>
}
export function Report({m,b,rows}){
 const r=summary(m,b)
 function download(){
  const data=[['試作サンプル',r.name,label(m)],['在庫品目数','差異品目数','差異発生率','合計差異額（円）'],[r.items,r.count,pct(r.rate),r.net],[],[label(m-11)+'〜'+label(m)],['商品コード','商品名','発生回数','営業所数','合計差異額（円）','連続拠点数'],...rows.map(p=>[p.code,p.name,p.count,p.sites,p.net,p.streak])]
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+data.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download='StockLens_'+r.name+'_'+label(m)+'_サンプル.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 return <><p className="caption">架空データ　{r.name}　{label(m)}</p>
 <p>在庫{num(r.items)}品目のうち、{num(r.count)}品目で差異が発生しました。差異発生率は{pct(r.rate)}、合計差異額は{yen(r.net)}です。</p>
 <h3>差異頻発商品 TOP30 <small>{label(m-11)} 〜 {label(m)}</small></h3>
 <div className="scroller compact"><table><thead><tr><th>商品名</th><th>発生回数</th><th>営業所数</th><th>合計差異額</th></tr></thead><tbody>{rows.map(p=><tr key={p.i}><td>{p.name}</td><td>{p.count}</td><td>{p.sites}</td><td>{yen(p.net)}</td></tr>)}</tbody></table></div>
 <div className="buttons"><button className="secondary" onClick={download}><Download size={17}/>CSVを保存</button><button className="primary" onClick={()=>window.print()}><Printer size={17}/>印刷・PDF保存</button></div></>
}
