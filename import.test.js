import test from 'node:test'
import assert from 'node:assert/strict'
import { textBook, readBook, toCSV } from './src/importFiles.js'
import {
  convert,
  detect,
  emptyData,
  evaluate,
  guessHeader,
  headerAt,
  merge,
  profileKey,
  savedConfig,
} from './src/importModel.js'
import { examples } from './src/importSamples.js'

function batch(text, overrides = {}, data = emptyData()) {
  const b = textBook(text),
    rows = b.sheet(),
    i = guessHeader(rows),
    headers = headerAt(rows, i)
  return convert(rows, i, { ...detect(headers), ...overrides }, b, data)
}
const h = '年月,営業所,商品CD,差異\n'
const row = '202608,福岡,001,-11\n'
test('3帳票で同じ符号・先頭ゼロ、反転にも対応', () => {
  for (const k of ['inventory', 'stock', 'split']) {
    const v = [...batch(examples[k]).table.values()].filter((s) => s.month === '2026-08' && s.sku === '001')
    assert.deepEqual(
      v.map((s) => s.qty),
      [-11, 11],
    )
  }
  assert.equal([...batch(h + row, { method: 'reverse' }).table.values()][0].qty, 11)
})
test('年月・数値の表記揺れ、CSV引用符、見出し前の行、タブ', () => {
  const text = '棚卸表\n対象月,倉庫,品番,差異数,商品名\n2024/02/29,大阪,0001,"−1,234","あ,い"'
  const v = [...batch(text).table.values()][0]
  assert.deepEqual([v.name, v.qty, v.sku], ['あ,い', -1234, '0001'])
  assert.equal(batch((h + row).replaceAll(',', '\t')).table.size, 1)
  assert.throws(() => batch(text.replace('2024', '2025')), /年月/)
})
test('不足が空欄、不正整数、曖昧な列、入数なし、異符号の金額は中断', () => {
  for (const s of [
    h + row.replace('-11', ''),
    h + row.replace('-11', '2.5'),
    h + row + '小計,,,',
    examples.inventory.replace('ケース,1,200,12', 'ケース,1,200,'),
    h.replace('差異', '差異,差異金額') + row.replace('-11', '-11,10'),
    h.replace('営業所', '商品CD') + row,
  ]) {
    assert.throws(() => batch(s))
  }
})
test('営業所と月の共通指定。プロフィールは値を保持せず列順に依存しない', () => {
  const headers = ['商品CD', '差異'],
    cfg = { ...detect(headers), month: '202608', site: '福岡', sum: true }
  const p = savedConfig(cfg, headers, '月次')
  assert.equal(profileKey(['差異', '商品CD']), p.signature)
  assert(!('month' in p || 'site' in p || 'sum' in p))
  const o = [...batch('商品CD,差異\n001,11', { ...cfg, ...p }).table.values()][0]
  assert.deepEqual([o.month, o.site, o.name], ['2026-08', '福岡', ''])
})
test('重複は明示的な訂正のみ合算、再読込時の二重計上を拒否', () => {
  const s = h + row + row.replace('-11', '11')
  assert.throws(() => batch(s), /重複/)
  const b = batch(s, { sum: true }),
    d = merge(emptyData(), b, true)
  assert.equal(evaluate(d, '2026-08', '').top.length, 0)
  assert.throws(() => merge(d, b, true), /重複/)
  assert.equal(d.inventory.size, 1)
})
test('マスターと営業所間照合、規格、反復、ケース、全社順位、帳簿側の片側不足', () => {
  let data = emptyData()
  for (const k of ['catalog', 'inventory', 'ledger']) data = merge(data, batch(examples[k], {}, data), true)
  const v = evaluate(data, '2026-08', '')
  assert.deepEqual([v.net, v.gross, v.hidden], [960, 10440, 9480])
  assert.deepEqual(v.top[0].slice(2), [4, 2, 3])
  assert.equal(new Set(v.similar.map((x) => x[0])).size, 4)
  assert.equal(v.priority[0].at(-1), 8)
  assert.equal(v.ledger[0][0], '数量一致')
  const missing = merge(data, batch(h + row), false)
  assert.equal(evaluate(missing, '2026-08', '').ledger[0][0], '明細不足')
  const reduced = merge(data, batch(examples.stock.replace('111', '109')), false)
  assert.equal(evaluate(reduced, '2026-08', '').ledger[0][0], '要確認')
  assert.equal(evaluate(reduced, '2026-08', '').priority.length, 0)
})
test('マスターの入数と単価から計算、金額欠損時は合計を出さない', () => {
  let data = merge(emptyData(), batch(examples.catalog), false)
  const csv = '締め月,営業所,商品コード,単位,差異\n202608,福岡,001,ケース,-2'
  data = merge(data, batch(csv, {}, data), true)
  assert.equal(evaluate(data, '2026-08', '').net, -6000)
  data = merge(data, batch(h + row.replace('001', '999'), {}, data), true)
  assert.equal(evaluate(data, '2026-08', '').net, null)
})
test('見本とファイルは混ぜない。CSVの式風文字列を無効化', () => {
  const data = { ...emptyData(), source: 'example' }
  assert.throws(() => batch(h + row, {}, data), /見本/)
  assert.match(toCSV([['=SUM(A1)', '  @x', -1]]), /"'=SUM\(A1\)","'  @x","-1"/)
})
test('5万行、100列、容量超過は停止', async () => {
  assert.throws(() => batch(h + row.repeat(50001), { sum: true }), /5万/)
  assert.throws(() => textBook('a,'.repeat(101) + '\n1'), /100列/)
  await assert.rejects(readBook({ size: 5242881 }), /5 MB/)
})
test('任意の営業所数と商品数で5万行を読み、月別にTOP30を計算', () => {
  const rows = Array.from({ length: 50000 }, (_, i) =>
    ['2026-01', '営業所' + (i % 50), String(Math.floor(i / 50)), i % 2 ? -1 : 1].join(','),
  )
  const b = batch(h + rows.join('\n')),
    result = evaluate(merge(emptyData(), b, true), '2026-01', '')
  assert.equal(result.current.length, 50000)
  assert.equal(result.top.length, 30)
  assert.equal(result.top[0][2], 50)
})

test('同月に移動4個が2件なら実棚±4は不一致、±8は合計のみ一致。T72012は単独一致', () => {
  const transfers =
    '伝票番号,締め月,種別,移動元,移動先,商品コード,実績数量,計上数量\nA1,202608,移動,A,B,001,4,0\nA2,202608,移動,A,B,001,4,0'
  const check = (n, site = '') => {
    const inv = merge(emptyData(), batch(h + '202608,A,001,-' + n + '\n202608,B,001,' + n), true)
    return evaluate(merge(inv, batch(transfers), true), '2026-08', site).ledger
  }
  assert.deepEqual(
    check(4).map((r) => r[0]),
    ['要確認（複数伝票）', '要確認（複数伝票）'],
  )
  assert.equal(check(8, 'B')[0][0], '合計一致（複数伝票）')
  assert.equal(check(4)[0][5], '-8')
  const inv = merge(emptyData(), batch(examples.stock), true)
  assert.equal(evaluate(merge(inv, batch(examples.ledger), true), '2026-08', '').ledger[0][0], '数量一致')
})

import { plan, compare, signSummary } from './src/reconcile.js'
test('動的キー、30000を超えるコードや異なる拠点数、識別情報を送信しない固定数値列', () => {
  const data = merge(emptyData(), batch(h + '202608,9999,40001,-4\n202608,AB,40001,4'), true)
  const t =
    '伝票番号,月,種別,営業所,移動先,品番,実績,計上\nA1,202608,移動,9999,AB,40001,4,0\nA2,202608,移動,9999,AB,40001,4,0'
  const next = merge(data, batch(t), true)
  const pages = plan(next, '2026-08', 3)
  assert.equal(pages.length, 2)
  assert.deepEqual(pages[0].expected[0], [1, 1, -4, -8, 2, 0, 0, 0, 0, 4])
  assert.deepEqual(pages[1].expected[0], [2, 1, 4, 8, 2, 0, 0, 0, 0, -4])
  for (const p of pages) {
    assert(p.input.every((row) => row.length === 6 && row.every(Number.isSafeInteger)))
    assert(!JSON.stringify(p.input).includes('40001'))
    compare(p, p.expected)
    assert.throws(() => compare(p, []), /一致/)
    assert.throws(() => compare(p, [[1, 1, -4, -4, 1, 0, 0, 0, 1]]), /一致/)
  }
  assert.throws(() => plan(next, '2026-08', 2), /上限/)
})
test('同一拠点の移動と売上を合算し、片側に別の伝票があっても見落とさない', () => {
  const t =
    '伝票番号,月,種別,営業所,移動先,品番,実績,計上\nA1,202608,移動,A,B,001,4,0\nA2,202608,売上,B,,001,2,0'
  const inv = merge(emptyData(), batch(h + '202608,A,001,-4\n202608,B,001,2'), true)
  const next = merge(inv, batch(t), true)
  assert.equal(evaluate(next, '2026-08', 'A').ledger[0][0], '合計一致（複数伝票）')
  assert.deepEqual(
    plan(next, '2026-08')[0].expected.map((r) => r[8]),
    [1, 1],
  )
})
test('合計行・先頭ゼロの不一致・入数の食い違いで停止', () => {
  assert.throws(() => batch(h + '202608,福岡,合計,12'), /合計行/)
  assert.throws(() => merge(emptyData(), batch(h + row + '202608,福岡,1,9'), true), /ゼロ/)
  const catalog = merge(emptyData(), batch(examples.catalog), false)
  assert.throws(() => batch(examples.inventory.replace('300,10', '300,12'), {}, catalog), /入数/)
})
test('反転後と訂正相殺後の不足、過剰、ゼロを区別', () => {
  const table = batch(h + row + '202608,福岡,002,0\n202608,福岡,003,8', { method: 'reverse' }).table
  assert.deepEqual(signSummary(table), { positive: 1, negative: 1, zero: 1, missing: 3 })
})

test('重量の小数・単価小数、伝票両端の残差を固定小数点で検算', () => {
  const data = merge(
    emptyData(),
    batch('月,営業所,品番,実棚,帳簿,単位,単価\n202609,A,W1,0.1,0.7,kg,120.9\n202609,B,W1,0.8,0.3,kg,121'),
    true,
  )
  const next = merge(
    data,
    batch('伝票番号,月,種別,営業所,移動先,品番,実績,計上,単位\nW,202609,移動,A,B,W1,0.6,0.1,kg'),
    true,
  )
  const r = evaluate(next, '2026-09', '')
  assert.equal(r.gross, 134)
  assert.equal(r.ledger[0][0], '要確認')
  assert.deepEqual(r.ledger[0].slice(-3), ['-0.1', '0', 'kg'])
  assert.deepEqual(
    plan(next, '2026-09')[0].expected.map((r) => r.slice(-2)),
    [
      [0, -100],
      [1, 0],
    ],
  )
})
test('金額符号の連動反転と独立設定', () => {
  const s = '月,営業所,品番,差異,差異金額\n202609,A,W1,3,450'
  assert.equal([...batch(s, { method: 'reverse' }).table.values()][0].amount, -450)
  assert.equal(
    [...batch(s.replace('450', '-450'), { method: 'reverse', moneySign: 'negative' }).table.values()][0]
      .amount,
    -450,
  )
  assert.throws(() => batch(s, { method: 'reverse', moneySign: 'negative' }), /符号/)
})
test('訂正時の単価違いと合算前絶対額は保持し合算後と分ける', () => {
  const a = batch('月,営業所,品番,差異,単価\n202609,A,W1,-2,120\n202609,A,W1,2,180', { sum: true })
  const r = evaluate(merge(emptyData(), a, true), '2026-09', '')
  assert.deepEqual([r.gross, r.beforeGross, r.mixedPrices], [120, 600, 1])
  assert.equal(r.current[0].qty, 0)
})
test('同じ商品の単位違いと桁超過は拒否。Lの端数は整数円に四捨五入', () => {
  const q = '月,営業所,品番,差異,単位,単価\n202609,A,W1,-0.005,L,100'
  const a = merge(emptyData(), batch(q), true)
  assert.equal(evaluate(a, '2026-09', '').net, -1)
  assert.throws(() => batch(q.replace('0.005', '0.0005')), /小数/)
  assert.throws(() => merge(a, batch(q.replace('A,', 'B,').replace(',L,', ',kg,')), true), /単位/)
})
test('単価列なしの金額訂正と同一単価でも数量ゼロ・金額残りは要確認', () => {
  for (const col of ['', ',単価']) {
    const p = col ? ',120' : ''
    const a = batch('月,営業所,品番,差異,差異金額'+col+'\n202609,北店,001,-2,-240'+p+'\n202609,北店,001,2,360'+p, { sum:true })
    const row = [...a.table.values()][0]
    const data = merge(emptyData(), a, false)
    assert.deepEqual([row.qty,row.amount,row.beforeGross,row.mixed],[0,120,600,true])
    assert.equal(evaluate(data,'2026-09','').mixedPrices,1)
    assert.deepEqual(plan(data,'2026-09')[0].expected[0],[1,1,0,0,0,120,120,1,0,0])
  }
  const b = batch('月,営業所,品番,差異,差異金額\n202609,北店,001,-2,-240\n202609,北店,001,1,180', {sum:true})
  assert.equal([...b.table.values()][0].mixed,true)
  const c = batch('月,営業所,品番,差異,単価\n202609,北店,001,-2,120\n202609,北店,001,2,120', {sum:true})
  assert.equal([...c.table.values()][0].mixed,false)
})
import { scenarios } from './src/importSamples.js'
test('6業種の元帳票から金額、未計上数量、一致、残差を独立した期待値と照合', () => {
  const expected = [
    [[-720,-500,0,-100],[600,500,1,0]],
    [[-450,-3,1,0],[450,3,1,0]],
    [[600,1250,1,0]],
    [[-3200,-3750,0,-250]],
    [[900,12,1,0]],
    [[-251,-125500,1,0],[250,125500,0,-500]],
  ]
  assert.equal(scenarios.length,expected.length)
  scenarios.forEach((s,i) => {
    const a = merge(emptyData(),batch(s.inventory,s.method ? {method:s.method} : {}),false)
    const data = merge(a,batch(s.ledger,{},a),false)
    const [page] = plan(data,'2026-09')
    assert.deepEqual(page.expected.map(r=>[r[5],r[3],r[8],r[9]]),expected[i],s.label)
  })
})
import { resultColumns, verifyPaste } from './src/reconcile.js'
test('Power BI貼り付けは10列の明細を全行比較し、不正値・部分一致・順序違いを拒否', () => {
  const page = {expected:[[1,1,0,0,0,120,120,1,0,0],[2,1,-600,-500,1,-720,720,1,0,-100]]}
  const csv = page.expected.map(r=>r.join(',')).join('\n')
  assert.equal(verifyPaste(page,csv),2)
  assert.equal(verifyPaste(page,resultColumns.map(x=>'['+x+']').join('\t')+'\r\n'+csv.replaceAll(',','\t')+'\r\n'),2)
  for(const input of [csv.slice(0,csv.indexOf('\n')),csv.replace('120',''),csv.replace('120','121'),
    csv.replace('120','1e2'),csv.split('\n').reverse().join('\n'),csv.replace('-100','-10'),csv+'\t'])
    assert.throws(()=>verifyPaste(page,input))
})
