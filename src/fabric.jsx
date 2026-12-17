import React,{useState} from 'react'
import {ArrowRight,CloudCheck} from 'lucide-react'
import {catalog,offices,num,pct,yen,label,latest,server} from './data'
import {documents} from './documents'
import {operations,operationSource} from './data'
import {methods} from './adaptive'
import {audit,aggregate,selectedMode,candidates} from './fabricResults'
const signed=x=>(x>0?'+':'')+num(x)
const rate=v=>pct(v/1080)
const labels=[...Object.values(methods),'従来の3方式・固定','5方式・従来ルール','5方式・新ルール固定','5方式・毎月見直し']
const keys=['従来データ','ランダム','季節変動','商品入れ替え','改善対策']
const timestamp=()=>new Date(audit.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})
export function Lead({b,open}){
 if(!audit)return <button className="link" onClick={open}>Fabric分析の準備状況を見る <ArrowRight/></button>
 const site=b<0?0:b,s=audit.sites[site]
 return <button className="fabricLead" onClick={open}>
 <CloudCheck size={20}/><span><b>{offices[site]}</b>　差引 {yen(s.net)}　商品別の絶対差異額 <b>{num(s.gross)}円</b></span>
 <strong>Fabricで相殺の内訳を見る <ArrowRight size={16}/></strong></button>
}
export function FabricAnalysis({b,detail,forecast,ledger,national}){
 const [site,set]=useState(b<0?0:b)
 const [limit,change]=useState(true)
 if(!audit)return <section className="panel study"><h2>分析結果は未取得です</h2><p>最新データを取得後、「Fabricで再分析」を実行してください。処理中も通常の分析を利用できます。</p></section>
 const s=audit.sites[site],sum=aggregate(audit),mode=selectedMode(s)
 const list=candidates(s,mode)
 const matches=documents(latest,site).filter(d=>d.match==='数量一致')
 const branches=audit.sites.map((row,i)=>({...row,i})).filter(x=>!limit||x.flag).sort((a,b)=>b.hidden-a.hidden||a.i-b.i)
 const correct=s.choices.slice(0,12).reduce((n,r)=>n+r[7],0)
 return <section className="panel study dax">
 <div className="labHeader"><div><h2>差し引くと見えなくなる過不足</h2>
 <p>{label(latest)} · {server?'Fabric 実行結果':'開発時の Fabric 実測記録'}　{timestamp()}（日本時間）</p></div>
 <label>分析する営業所<select aria-label="分析する営業所" value={site} onChange={e=>set(+e.target.value)}>{offices.map((name,i)=><option value={i} key={i}>{name}</option>)}</select></label></div>
 <div className="resultStrip"><div>差引額<strong>{yen(s.net)}</strong></div><div>商品別の絶対差異額<strong>{num(s.gross)}円</strong></div><div>相殺で見えない額<strong>{num(s.hidden)}円</strong></div></div>
 <div className="netBar" aria-label="過剰額と不足額の内訳"><i style={{width:100*s.positive/Math.max(s.gross,1)+'%'}}/></div>
 <div className="netLabels"><b>過剰 {num(s.positive)}円</b><b>不足 {num(s.negative)}円</b></div>
 <p>{offices[site]}では{num(s.count)}品に差異があります。商品ごとに訂正を相殺した後、過剰額と不足額の大きさを合計し、差引額の絶対値を引いた分を「相殺で見えない額」と表示します。損失額とは限りません。</p>
 <div className="docBridge">
 <div><strong>{offices[site]}で数量が一致した伝票　{matches.length}件</strong>
 <p>{operationSource}　{matches.length?matches[0].id+'　'+catalog[matches[0].i].name+' など。原票で原因を確認できます。':'未計上の影響だけで説明できる伝票はありません。'}</p></div>
 <div>{matches.length>0&&<button className="link" onClick={()=>ledger(site)}>一致した伝票と改善案 <ArrowRight size={14}/></button>}
 <button className="link" onClick={national}>全社TOP30へ <ArrowRight size={14}/></button></div>
 </div>
 <div className="actionSplit"><section><h3>3か月連続の差異　{s.repeat.length}品</h3>
 <p>{label(latest-2)}から毎月差異が残った商品。商品名から履歴を確認できます。</p>
 <div className="recurList">{s.repeat.map(i=><button key={i} onClick={()=>detail(i,site)}>{catalog[i].name}<ArrowRight size={14}/></button>)}{!s.repeat.length&&<p>該当なし</p>}</div></section>
 <section><h3>{label(latest+1)}に点検する30品</h3><p>採用方式は「{methods[mode]}」。毎月見直しの直近12か月は {correct} / 360件的中。</p>
 <ol className="nextFew">{list.slice(0,3).map(p=><li key={p.i}>{catalog[p.i].name}　<b>{p.score}点</b></li>)}</ol>
 <button className="link" onClick={()=>forecast(site)}>30品と選定の根拠を見る <ArrowRight/></button></section></div>
 <div className="labHeader"><h3>全社で確認する営業所</h3>
 <div className="siteChips"><button aria-pressed={limit} onClick={()=>change(true)}>相殺が大きい {sum.flagged}拠点</button><button aria-pressed={!limit} onClick={()=>change(false)}>全100拠点</button></div></div>
 <p>差引額の大きさが商品別の絶対差異額の1%以下の拠点を抽出。1%は検証用の目安です。全社の3か月連続は延べ{num(sum.repeat)}品です。</p>
 <div className="scroller compact"><table className="strategy"><thead><tr><th>営業所</th><th>差引額</th><th>絶対差異額</th><th>相殺で見えない額</th><th>連続</th></tr></thead>
 <tbody>{branches.map(r=><tr key={r.i} className={site===r.i?'autoRule':''}><td><button className="link" onClick={()=>{set(r.i);window.scrollTo(0,0)}}>{offices[r.i]}</button></td><td>{yen(r.net)}</td><td>{num(r.gross)}円</td><td>{num(r.hidden)}円</td><td>{r.repeat.length}品</td></tr>)}</tbody></table></div>
 <details><summary>どこまでFabricで計算したか</summary>
 <p>営業所によって判定が変わらないよう、共通のPower BIモデルで月・営業所・商品別の訂正を相殺。DAXで過不足、連続発生、各営業所の5方式の順位と24か月分の的中数を算出しました。予測と過不足の取得は通信込みで{audit.seconds}秒です。{audit.reused>0&&"同じ明細で検算済みの過去23か月分の成績を再利用し、全期間を手元で再検算しました。"}方式の比較には月別成績だけをDAXの一時表に渡し、採用方式と的中数を算出しました。Macで全件検算し、一致した結果だけを表示します。</p>
 {operations?<p>{operations.source==='model'&&"棚卸し明細と同じモデルに保存した伝票の8列を全件確認しました。"}伝票 {num(operations.ledger.length)}件のうち数量一致は {num(operations.matches)}件。全社順位は{Object.keys(operations.ranks).length}か月分。伝票・順位・月次集計の取得と検算は{operations.seconds}秒、分析全体は{audit.totalSeconds}秒でした。</p>:<p>伝票照合・全社順位は手元で計算しています。この2項目のFabric実行結果は未取得です。</p>}
 <p>5条件の反復試験は別の検証です。Macで作った成績表を使い、Fabricで方式を比較しました。{server?'再実行は「Fabricで再分析」から。':'配布版は保存済みの結果を表示し、通信しません。'}</p></details>
 </section>
}
export function Trials(){
 const [i,set]=useState(4)
 const [mode,select]=useState('avg')
 if(!audit?.experiments)return <p>反復試験の結果は未取得です。Fabricで再分析すると表示されます。</p>
 const data=audit.experiments.conditions
 const active=data[i],entry=active.summary
 const points=key=>{
  const delta=data.reduce((n,d)=>n+d.summary[key][1],0)/5400
  return (delta>0?'+':'')+delta.toFixed(2)+'ポイント'
 }
 const diff=(v,key)=>{const [lo,sum,hi]=v[key];return <>{signed(Math.round(sum/3*10)/10)}件<small>{signed(lo)} 〜 {signed(hi)}</small></>}
 return <section className="panel study dax"><h2>同じ条件で乱数を変えても、結果は続くか</h2>
 <p>補足試験 · 全100営業所・5条件 × 各3回 × 300万明細。最初の1,500万明細を含む計4,500万明細をMacで処理し、月別の的中数をFabricのDAXで比較しました。モデルに保存した棚卸し明細は基本条件の300万行です。各試行36,000枠です。</p>
 <div className="resultStrip"><div>候補方式の追加<strong>{points('extra')}</strong></div><div>選択ルールの変更<strong>{points('rule')}</strong></div><div>毎月の見直し<strong>{points('reviewed')}</strong></div></div>
 <p>5条件を同じ重みで平均した的中率の差です。最も大きく効いたのは、季節変動と商品入れ替えに対応する方式を加えたことです。</p>
 <div className="labNote"><CloudCheck size={17}/>毎月見直す効果だけを測るため、同じ5方式と同じ選択ルールで固定した場合を基準にしています。</div>
 <div className="scroller"><table className="labTable"><thead><tr><th>条件を選択</th><th>従来3方式<br/>平均</th><th>5方式固定<br/>平均</th><th>毎月見直し<br/>平均</th><th>見直しの差<br/>平均・範囲</th></tr></thead>
 <tbody>{data.map(({key,summary:v},j)=><tr key={key} className={i===j?'current':''} onClick={()=>set(j)}><td><button aria-pressed={i===j}>{keys[j]}<ArrowRight size={14}/></button></td>
 {[5,7,8].map(k=><td key={k}>{rate(v['k'+k][1])}</td>)}<td>{diff(v,'reviewed')}</td></tr>)}</tbody></table></div>
 <h3>{keys[i]}で一つずつ条件を変えた結果</h3>
 <div className="labSplit"><div>
 {[['extra','① 候補を3方式から5方式へ'],['rule','② 5方式のまま選択ルールを変更'],['reviewed','③ 年間固定から毎月見直しへ']].map(([key,title])=><div className="pointRow" key={key}><span>{title}</span><b>{diff(entry,key)}</b></div>)}
 <p>上段は平均の的中数の差、下段は最小〜最大。③の差は{entry.reviewed[0]>0?'3回ともプラスです。':entry.reviewed[2]===0&&entry.reviewed[0]===0?'3回ともゼロでした。':'常にプラスとはいえません。'}</p>
 <p>季節変動・入れ替えは強い設定です。無作為なデータでも差が出るため、3回の結果で実務上の優位性は断定できません。</p>
 </div><div><div className="siteChips"><button aria-pressed={mode==='avg'} onClick={()=>select('avg')}>3回平均</button>{active.runs.map((run,k)=><button key={k} aria-pressed={mode===k} onClick={()=>select(k)}>試行{k+1}</button>)}</div>
 <p>{mode==='avg'?'各方式の平均的中率':'乱数シード '+active.runs[mode].seed}</p>
 {labels.map((name,k)=><div className="pointRow" key={name}><span>{name}</span><b>{mode==='avg'?rate(entry['k'+k][1]):pct(active.runs[mode].hits[k]/360)}</b></div>)}</div></div>
 <details><summary>どの条件でも大きく外しにくい方式は？</summary>
 <p>5条件を同じ重みで比較。各条件の3回平均を使っています。</p>
 <div className="scroller"><table className="strategy"><thead><tr><th>方式</th><th>5条件平均</th><th>最も低い条件</th></tr></thead><tbody>
 {labels.map((name,k)=>{const values=data.map(x=>x.summary['k'+k][1]);return <tr key={k}><td>{name}</td><td>{rate(values.reduce((a,b)=>a+b)/5)}</td><td>{rate(Math.min(...values))}</td></tr>})}</tbody></table></div></details>
 </section>
}
