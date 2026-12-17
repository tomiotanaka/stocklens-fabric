import React,{useState} from 'react'
import {ArrowRight,Cloud,Monitor,Database,Clock3} from 'lucide-react'
import {originData,server,num,offices,summary,label,operations,audit} from './data'
import record from './benchmark.json'
import {estimate,defaults,fields,median3} from './scenario'

const hours=min=>(Math.abs(min)/60).toLocaleString('ja-JP',{maximumFractionDigits:2})+'時間'
export function Savings({m,b,go}){
 const [inputs,set]=useState(defaults)
 const sites=b<0?offices.length:1
 const v=estimate(inputs,sites)
 return <section className="panel study">
 <div className="sectiontop"><h2>30商品の点検にかかる時間</h2><button className="link" onClick={()=>set(defaults)}>初期値に戻す</button></div>
 <p>{summary(m,b).name} · {sites}拠点　{label(m+1)}から1年間、各拠点で同じ30枠を点検する想定です。初期値は説明用の仮定です。</p>
 <div className="assumptions">{fields.map(([id,title,unit,max])=><label key={id}>{title}
 <span><input type="number" inputMode="numeric" min={id==='rounds'?1:0} max={max} step="1" required value={inputs[id]} aria-label={title} onChange={e=>set({...inputs,[id]:e.target.value})}/>{unit}</span></label>)}</div>
 <div aria-live="polite">{!v?<p role="alert">各欄に範囲内の整数を入力してください。作成時間は0〜1,440分、点検は0〜480分、時間単価は0〜100万円、実施回数は1〜366回です。</p>:
 <><div className={'resultStrip '+(v.saved<0?'increase':'')}>
 <div><Clock3 size={17}/> 年間の作業時間{v.saved>0?'削減':v.saved<0?'増加':'の差'}<strong>{hours(v.saved)}</strong></div>
 <div>年間の人件費換算{v.saved<0?'増加':'差額'}<strong>{num(Math.abs(v.cost))}円</strong></div>
 <div>年間の点検数<strong>{num(v.count*30)}商品</strong></div></div>
 <h3>年間の作業時間</h3>
 {[[v.current,'現在'],[v.planned,'導入後']].map(([value,name])=><div className="timeBar" key={name}><span>{name}</span><div><i style={{width:100*value/Math.max(1,v.current,v.planned)+'%'}}/></div><b>{hours(value)}</b></div>)}
 <p>1回の作業はリスト作成と30商品の点検（{v.inspection}分）です。作成時間の差 {Number(inputs.before)-Number(inputs.after)}分 × {sites}拠点 × 年{inputs.rounds}回を時間に換算し、時間単価を掛けます。</p></>}</div>
 <p>試算には初期設定費や保守費を含めていません。実際の支出削減額や防げた棚卸損失は未測定です。通常の棚卸しは別途行います。</p>
 <button className="link" onClick={()=>go('forecast')}>翌月の30商品へ <ArrowRight/></button>
 </section>
}
const sec=ms=>(ms/1000).toFixed(3)+'秒'
const seconds=n=>n.toFixed(2)+'秒'
function ReplayProof({report}){
 const {full,fast,runs}=report
 const diff=full.total.median-fast.total.median
 const range=v=>seconds(v.min)+' 〜 '+seconds(v.max)
 return <section className="replayProof">
 <h3>過去23か月の成績を再利用すると、結果は変わるか</h3>
 <p>開発時の計測 · 2026年12月17日　同一モデルで全計算と再利用を交互に各3回実行。6回とも伝票、月別集計、全社順位、予測成績と候補、方式の比較結果が一致しました。</p>
 <div className="resultStrip">
 {[[full,'全期間を再計算'],[fast,'過去の成績を再利用']].map(([v,label])=><div key={label}>{label} · 中央値<strong>{seconds(v.total.median)}</strong><span>{range(v.total)}</span></div>)}
 <div>中央値の差<strong>{seconds(Math.abs(diff))}{diff>=0?'短縮':'増加'}</strong><span>伝票と全社順位は毎回再計算</span></div>
 </div>
 <details><summary>6回の計測値と検算の範囲</summary>
 <div className="scroller"><table className="strategy"><thead><tr><th>実行順</th><th>集計・照合・順位</th><th>過不足・予測取得</th><th>全体</th></tr></thead>
 <tbody>{runs.map((r,i)=><tr key={r.at}><td>{i+1} · {r.reuse?'再利用':'全計算'}</td><td>{seconds(r.operations)}</td><td>{seconds(r.forecast)}</td><td>{seconds(r.total)}</td></tr>)}</tbody></table></div>
 <p>72,016伝票の全8列と照合結果、月別6,000組、全社順位1,110枠、翌月候補15,000枠、24か月の成績、15試行の比較を確認。全体には通信、手元の検算、方式選択と反復試験を含み、認証・初回取込・保存を除きます。</p>
 <p>再利用で過去の採点要求を減らした場合の所要時間です。混雑やキャッシュの影響は分離していません。</p>
 </details></section>
}
export function Performance(){
 const data=server?originData:record
 const v=data?.measurement
 const step=v?.batchMonths??2
 const matched=v?.state==='matched'
 return <section className="panel study">
 <div className="sectiontop"><h2>30商品を選ぶための集計基盤</h2><b className="scopeTag">全拠点・全期間</b></div>
 <p>営業所ごとに集計ルールが違うと、移動元の不足と移動先の過剰を比較できません。明細と伝票を一つのPower BIモデルに置き、同じ月・営業所・商品の単位で照合します。</p>
 {operations&&<div className="opsRibbon"><b>{operations.source==='model'?'モデル内の伝票 · 8列照合済み':'過去の実行記録'}</b><span>{num(operations.ledger.length)}件中、数量一致 {num(operations.matches)}件</span><span>全社順位 {Object.keys(operations.ranks).length}か月</span><span>{server?'直近の実行':'収録した実行'} {audit.totalSeconds}秒（過去成績の再利用 {audit.reused}か月）</span></div>}
 <div className="flowMap">
 <div><Database/> <b>Fabric で集計</b><span>棚卸し300万明細と伝票72,016件を保存。DAX で訂正を相殺し、移動の両端を照合。全社順位と営業所別の候補・成績を計算。</span></div>
 <div><Cloud/> <b>Mac で検算</b><span>読み取り専用で取得。伝票の全列、月次集計、順位、的中数を確認し、一致した結果を保存。追加試験の明細生成と採点も担当。</span></div>
 <div><Monitor/> <b>ブラウザで確認</b><span>{operations?'照合した結果から伝票と商品を確認。':'現在は手元で伝票と全社順位を計算。'}類似差異を探し、対策を端末に記録。帳簿は変更しません。</span></div>
 </div>
 {record.replay?.runs&&<ReplayProof report={record.replay}/>}
 <h3>同じ明細から月別・営業所別に集計する時間</h3>
 {!v?<p>まだ計測記録がありません。上部の「Fabricから更新」で測定できます。</p>:<>
 <p>{server?'最新の取得時に計測':'開発時の実測記録・再接続なし'}　{new Date(data.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}（日本時間）</p>
 <div className="resultStrip"><div>入力明細<strong>{num(data.lines)}行</strong></div><div>集計結果<strong>{num(data.groups)}組</strong></div><div>DuckDB との照合<strong>{matched?'全件一致':v.state==='different'?'差異あり':'未実施'}</strong></div></div>
 {(!matched)&&<p role="status">手元の元データがないか、集計結果が異なるため速度比較は非表示です。</p>}
 <div className="scroller"><table className="strategy"><thead><tr><th>取得方法</th><th>1回目</th><th>2回目</th><th>3回目</th><th>中央値</th></tr></thead><tbody>
 {[[v.fabricMs,'Fabric API'],...(matched?[[v.localMs,'DuckDB']]:[])].map(([a,name])=><tr key={name}><td>{name}</td>{a.map((ms,i)=><td key={i}>{sec(ms)}</td>)}<td><b>{sec(median3(a))}</b></td></tr>)}
 </tbody></table></div>
 <p>Fabric は取込済みモデルへの DAX 要求から応答の受信・解析まで。通信と再試行を含みます。{matched&&<>DuckDB {v.version} は手元の Parquet から SQL 実行・取得まで（4スレッド）。各回でキー・明細数・在庫品目数・差異品目数・純額・絶対額を照合しました。</>}キャッシュは消去していません。エンジン単体の速度比較には使えません。</p>
 <h3>全体の取得・照合　{sec(v.readMs)}</h3>
 <p>上の集計3回とマスター確認、相殺後の{num(data.balances)}件の取得・照合を含みます。サインイン、モデル取込、DuckDB 検算と保存は除きます。</p>
 {step===1&&<p>月ごとに取得し、営業所別の件数・純額・絶対額を照合。最大でも1回あたり{num(Math.max(...v.batches.map(x=>x[0])))}行（行数上限の{(Math.max(...v.batches.map(x=>x[0]))/1000).toFixed(1)}%）でした。行数のほかに応答サイズと値の数にも制限があります。</p>}
 <details><summary>商品別の取得 {v.batches.length}回を見る（最大{num(Math.max(...v.batches.map(x=>x[0])))}行）</summary>
 <div className="scroller"><table className="strategy"><thead><tr><th>対象月</th><th>取得行数</th><th>応答時間</th></tr></thead><tbody>{v.batches.map(([n,ms],j)=><tr key={j}><td>{label(j*step)}{step>1&&j*step+1<data.groups/100?' 〜 '+label(j*step+1):''}</td><td>{num(n)}</td><td>{sec(ms)}</td></tr>)}</tbody></table></div></details>
 </>}
 <h3>無料環境の制約と拡張時の課題</h3>
 <p>試用容量が使えず、クラウドの Lakehouse と Spark は未使用です。Power BI のインポートモデルを利用しています。規模が増えると取込時間、API の行数制限、ブラウザのメモリが課題になります。商品別明細は月単位に分割しています。伝票の全件読み戻しは固定見本の検算用です。実務では取込IDを使った差分更新や、営業所ごとのアクセス制御も必要です。</p>
 {server&&<p>「Fabricから更新」を押すと再計測し、検証に通った最新の取得結果に切り替わります。</p>}
 </section>
}
