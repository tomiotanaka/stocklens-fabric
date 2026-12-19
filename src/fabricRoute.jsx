import React,{useState} from 'react'
import {ArrowRight} from 'lucide-react'
import './flex.css'
import {Flow} from './proof.jsx'

const paths=[
 ['月次の帳票','棚卸しと伝票','Flex で両端照合','翌月の点検順','データ取込で拠点と商品の表記をそろえます。接続版は入力ごとの Delta 表を読み、端末で全行を検算します。'],
 ['300万明細','同じ架空の2表','Power BI と Spark','差異と伝票の検算','Power BI は取り込んだ2表を DAX で集計。Spark は月をずらした対照を含む4表を OneLake に保存します。'],
 ['月次の自動処理','5か月・25万行','月次追加 → 順位計算','135品を照合','固定の実験では月次追加の成功後に順位を計算。容量制限で止まったときは90秒ごとに最大2回再試行します。'],
 ['同時編集の試験','2拠点の判定','Azure Blob で版を比較','競合を通知','同じ版を2人で更新した場合の別試験です。古い版での上書きを拒否します。月次の判定は OneLake に分けて保存します。']
]
export function FabricRoute(){
 const [active,choose]=useState(0)
 const [,start,work,out,note]=paths[active]
 return <details className="flMap"><summary>Fabric で何を処理する？　4つの流れを見る</summary>
  <div className="flActions">{paths.map(([name],i)=><button type="button" key={name} aria-pressed={i===active} onClick={()=>choose(i)}>{name}</button>)}</div>
  <div className="flPath"><b>{start}</b><ArrowRight size={17}/><b>{work}</b><ArrowRight size={17}/><b>{out}</b></div>
  {active===0&&<Flow/>}
  <p aria-live="polite">{note}</p>
  <p>公開版は端末計算と保存記録を使います。接続版では専用CSVの配置と結果の取得をまとめられます。原票の判定は人が行います。</p>
 </details>
}
