import {sampleData} from './flexLogic.js'
export const sampleMonth='2026-09'
export function swapSample(mode=0){
  const inventory=['月,営業所,品番,商品名,差異,単位,メーカー,ブランド,カテゴリー,規格,ロケーション,ケース入数,ボール入数',
    '202609,福岡,K101,牛肉コロッケ,-10,pk,北野食品,北の畑,冷凍コロッケ,60g,F-01,24,6',
    '202609,福岡,K102,野菜コロッケ,'+(mode===2?9:10)+',pk,北野食品,北の畑,冷凍コロッケ,60g,'+(mode===3?'F-08':'F-02')+',24,6',
    '202609,福岡,K305,鶏の唐揚げ500g,-24,pk,南食品,青葉,冷凍鶏肉,500g,C-11,24,6',
    '202609,福岡,K306,鶏のからあげ1kg,12,pk,南食品,青葉,冷凍鶏肉,1kg,C-12,12,4',
    '202609,福岡,P815,食塩,10,pk,海の味,浜辺,調味料,1kg,A-21,12,3'].join('\n')
  const ledger=['出荷日,伝票番号,種別,営業所,品番,実績,計上,単位,得意先コード,得意先名,取違確認商品コード']
  if(mode!==1){
    for(let i=0;i<12;i++)ledger.push('2026-08-'+(i+10)+',B'+i+',売上,福岡,K101,10,10,pk,C01,みどり食堂,')
    ledger.push('2026-07-14,B88,売上,福岡,K102,10,10,pk,C03,山の家,K101')
  }
  ledger.push('2026-09-15,S203,売上,福岡,K102,10,10,pk,C01,みどり食堂,',
    '2026-09-09,S101,売上,福岡,K102,10,10,pk,C02,港キッチン,',
    '2026-09-17,S208,売上,福岡,K306,1,1,ケース,C03,山の家,')
  return {inventory,ledger:ledger.join('\n')}
}
export function sampleSwaps(mode=0){return sampleData(swapSample(mode))}
