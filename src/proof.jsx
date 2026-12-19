import React,{useMemo,useState} from 'react'
import {ArrowRight,FileSpreadsheet,Database,NotebookText,ListChecks} from 'lucide-react'
import {server} from './data'
import {fixtures,inspect,confusion,flags,methods} from './proof.js'
import './proof.css'

const labels=['出庫側だけ','両側の合計','両側で各1枚','入庫明細なしも確認']
const steps=[
 [FileSpreadsheet,'帳票を整える','月次フォローから数値ファイルを保存'],
 [Database,'OneLake に配置','許可済みの非公開領域に手動で置く'],
 [NotebookText,'Flex を実行','月ごとの照合結果と点検順を Delta 表に保存'],
 [ListChecks,'アプリで検算','接続版で「月次表を直接照合」を押す']
]
export function Flow(){
 return <section className="prFlow">
  <h3>自社の帳票を Fabric で照合する手順</h3>
  <ol>{steps.map(([Icon,title,help],i)=><li key={title}>
   <Icon size={21}/><b>{i+1}　{title}</b><span>{help}</span>{i<3&&<ArrowRight className="prNext" size={16}/>}
  </li>)}</ol>
  <p>公開版では端末内で分析できます。Fabric を使う場合は利用権限と容量が必要です。接続版では専用CSVの配置と結果の読み戻しをまとめられます。Notebookの起動は別途必要です。架空データの月次自動処理は別の試験です。</p>
 </section>
}
function Check({rows}){
 const [status,tell]=useState(''),[busy,wait]=useState(false)
 async function check(){
  wait(true);tell('')
  try{
   const r=await fetch('/api/proof',{method:'POST'})
   if(!r.ok)throw Error(await r.text())
   if(JSON.stringify(await r.json())!==JSON.stringify(flags(rows)))throw Error('判定に相違があります。結果の採用を保留してください。')
   tell('Power BI と全1,000組一致。4方式の判定を1組ずつ確認しました。')
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <div className="prCheck"><form method="post" action="/connect" target="_blank" rel="noopener"><button className="link">Power BI に接続</button></form>
 <button disabled={busy} className="primary" onClick={check}>Power BI で1,000組を検算</button>
 <span role="status">{busy?'4方式を照合中…':status}</span></div>
}
const percent=(n,d)=>(100*n/d).toFixed(1)+'%'
export function Proof(){
 const [mode,set]=useState(1)
 const {examples,rows,scores}=useMemo(()=>{
  const examples=fixtures(),rows=examples.map(inspect)
  return {examples,rows,scores:confusion(rows)}
 },[])
 const base=scores[mode===3?1:0],chosen=scores[mode]
 const fields=[
  ['誤検出','取消を候補にした',r=>r.fp+'件'],
  ['見逃し','移動を拾えなかった',r=>r.fn+'件'],
  ['適合率','候補のうち正解の割合',r=>percent(r.tp,r.tp+r.fp)],
  ['再現率','実際の移動を拾えた割合',r=>percent(r.tp,r.tp+r.fn)]
 ]
 return <main className="prPage">
 <header><a href="#">Stock<span>Lens</span></a><a href="#monthly">見本を開く →</a></header>
 <section className="prCard">
 <small>照合方法の比較　／　架空の移動伝票 1,000組</small>
 <h1>出庫と入庫、両方を見るとどう変わる？</h1>
 <p>実際に移動した194組と、取り消した806組。移動の有無を正解として、原票を調べる候補の選び方を比べます。</p>
 <div className="prSwitch" role="group" aria-label="照合条件">{[1,2,3].map(i=><button key={i} aria-pressed={i===mode} onClick={()=>set(i)}>{labels[i]}</button>)}</div>
 <div aria-live="polite">
 <div className={mode===3?"prCompare prExtra":"prCompare"}>{fields.map(([title,desc,get],i)=><div key={title}>
 <strong>{title}</strong><span>{desc}</span><div>{get(base)} <ArrowRight size={15}/> <b>{get(chosen)}</b></div>
 <small>{i===0?mode===3?'誤検出が'+(chosen.fp-base.fp)+'件増加':'誤検出を'+Math.round(100*(base.fp-chosen.fp)/base.fp)+'%削減':i===1?mode===3?'見逃しが'+(base.fn-chosen.fn)+'件減少':'見逃しが'+(chosen.fn-base.fn)+'件増加':i===2?'候補 '+(chosen.tp+chosen.fp)+'組':'正しく検出 '+chosen.tp+'組'}</small></div>)}</div>
 {mode===3?<div className="prNote">
 <p>左は両側の合計が一致した{base.tp+base.fp}組、右は追加確認を含む{chosen.tp+chosen.fp}組です。追加した{chosen.tp+chosen.fp-base.tp-base.fp}組の内訳は<b>移動{chosen.tp-base.tp}組、取消{chosen.fp-base.fp}組</b>でした。</p>
 <p>出庫側の合計が一致し、入庫先の棚卸し行がない場合は「伝票照合」で絞り込めます。差異ゼロの行は除きます。移動を確定する前に、入庫先の原票を確認してください。</p>
 </div>:<p className="prNote">左が出庫側だけ、右が{labels[mode]}です。{mode===2?'複数伝票を除くと、まとめて移動した分も見逃します。':'両側の合計が一致すれば、複数伝票も候補に含めます。'}一致は原票を開く目安です。不一致も確認対象に残します。</p>}
 </div>
 <details><summary>誤検出と見逃しを実例で確認</summary>
 {['誤検出','見逃し'].map((label,i)=>{
 const n=rows.findIndex(x=>x.truth===!!i&&x[methods[mode]]!==x.truth&&(mode!==3||i||!x.both))
 const [id,,a,b,docs]=examples[n],total=docs.reduce((s,x)=>s+x,0)
 return <p key={i}><b>{label}　#{id}</b>　未計上 {docs.join('＋')}個 ／ 出庫 {a}（期待 −{total}）、入庫 {b??'欠測'}（期待 ＋{total}）。{i?'実際に移動しましたが、条件から外れました。':b==null?'取消でしたが、出庫側が一致し、入庫先の棚卸し行がありませんでした。':'取り消した伝票ですが、数え間違いで両側が一致しました。'}</p>
 })}
 {mode===3&&<p>同じ生成条件で乱数を変えた別の10万組では、追加候補1,231組のうち移動889組、取消342組でした。端末での追加試験です。差異ゼロを省く帳票では割合が変わり得ます。</p>}
 <p>未計上の約2割が移動済みと仮定し、棚卸しの数え間違い、入庫情報の欠落、分割伝票を加えた固定試験です。300万明細の集計や自社の検出精度とは別です。</p></details>
 <details className="prCost"><summary>Fabric の検証範囲と試用容量の制限を見る</summary>
 <p><b>全社で同じ候補を選べるか。</b> 100営業所・60か月分の架空の300万明細を使い、Power BI と OneLake 上のデータを使った Spark の計算を照合しました。同月の一致は208件。棚卸月をずらした59通りでも159〜216件が一致しました。別の空のワークスペースからも再構築しました。</p>
 <p><b>翌月の順位が届くまで。</b> 別の月次試験（5か月で25万明細）では、試用容量の制限で順位計算が停止しました（HTTP 430）。90秒間隔で最大2回再試行し、完了までは端末の仮順位を表示します。</p>
 <table><thead><tr><th>月次試験</th><th>順位計算</th><th>全体の経過</th></tr></thead><tbody>
 <tr><th>4か月分</th><td>20秒で停止 → 45秒で成功</td><td>約216秒</td></tr>
 <tr><th>10月追加</th><td>19秒で停止 → 36秒で成功</td><td>約197秒</td></tr>
 <tr><th>空の環境で5か月分</th><td>初回35秒で成功</td><td>個別に計測</td></tr>
 </tbody></table>
 <p>経過時間には月次追加と再試行の待ち時間を含みます。公開版の比較は端末内で完結します。検証には期限付きの試用容量を使いました。継続運用の料金と処理時間は利用環境に依存します。</p>
 <a href="#rebuild">再構築の手順を確認する →</a></details>
 {server?<Check rows={rows}/>:<p>この画面は端末内で再計算します。接続版は同じ架空の1,000組を Power BI の DAX で検算できます。</p>}
 <div className="prLinks"><a href="#morning">朝の5品を45か月で比較 →</a><a href="#study">自分の点検時間を測る →</a></div>
 </section>
 <div className="prLinks"><a href="#field">移動割合を変えて10万組の見逃しを比較 →</a></div>
 <Flow/>
 <div className="prLinks"><a href="#import">帳票を取り込む →</a><a href="#rebuild">月次処理の再現手順 →</a></div>
 </main>
}
