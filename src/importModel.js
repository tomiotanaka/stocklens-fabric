import { reconcile, displayQty } from './reconcile.js'
import { invalidCell } from './importFiles.js'
export const kinds = { inventory: '棚卸し差異', catalog: '商品マスター', ledger: '伝票' }
export const methods = {
  signed: '差異数量（不足はマイナス）',
  stock: '実棚数 − 帳簿数',
  split: '過剰数 − 不足数',
  reverse: '差異数量（不足はプラス）',
}
const fields = {
  month: '締め月|対象月|棚卸月|棚卸年月|年月|月度|月|棚卸日|日付|期間|計上月|month|period|date',
  site: '営業所|営業所名|営業所コード|拠点|拠点名|倉庫|倉庫名|店|店舗|事業所|センター|店舗コード|拠点コード|倉庫コード|元拠点|移動元営業所|移動元|branch|office|site|srcID',
  sku: '商品コード|商品CD|品番|品目|商品番号|品目コード|製品コード|JAN|JANコード|SKU|code|prodID|productcode|商品ID',
  name: '商品名|品名|商品名称|製品名|名称|品目名|productname|name',
  unit: '単位|数え方|数量単位|unit',
  maker: 'メーカー|メーカー名|メーカ|製造元|製造者|manufacturer|maker',
  brand: 'ブランド|ブランド名|brand',
  category: 'カテゴリー|カテゴリ|商品分類|商品分類名|分類|小分類|category',
  spec: '規格|容量|内容量|規格名|spec|size',
  shelf: 'ロケーション|棚番|棚番号|保管場所|棚位置|location|shelf',
  confirmedSku: '取違確認商品コード|取違確定商品コード|取り違え確認商品コード|確認済み実出荷商品コード|confirmedSku',
  price: '単価|原価|原単価|在庫単価|評価単価|price',
  pack: 'ケース入数|ケース入数pk|ケース入数パック|CS入数|入数|入数個|入目|pack|入数個cs|入数個ケース',
  ball: 'ボール入数|ボール入数pk|ボール入数パック|内箱入数|ボール入目|BL入数|innerPack',
  shipped: '出荷日|出庫日|出荷年月日|発送日|shipDate',
  customerName: '得意先名|お客様名|顧客名|納品先名|取引先名|customerName',
  doneUnit: '実績単位|出荷単位|実績数量単位|doneUnit',
  postedUnit: '計上単位|売上単位|計上数量単位|postedUnit',
  amount: '差異金額|差額|過不足金額|差異額|棚卸差額|amount',
  delta:
    '差異数量|過不足数|差異|過不足|差異数|棚卸差異|増減|差引数量|棚卸差異数|差異数量個|差異数個|差数|差引|差|qty|delta|variance',
  actual: '実棚数|実棚|実在庫|実棚卸数|実棚数量|実在庫数|棚卸数量|実数|現物数|actual|physical',
  book: '帳簿数|帳簿|帳簿在庫|帳簿在庫数|理論在庫|理論数|帳簿数量|理論在庫数|システム在庫|book',
  plus: '過剰数|過剰|過剰数量|過多|余剰数|surplus',
  minus: '不足数|不足|不足数量|欠損数|shortage',
  id: '伝票番号|伝票ID|伝票No|docID|伝票コード',
  kind: '種別|伝票区分|区分|伝票種別|kind|type',
  dest: '移動先|相手拠点|入庫拠点|移動先営業所|転送先|dstID',
  done: '実績数量|実績|実績数|移動数|出荷実績|出荷数量|doneQty',
  posted: '計上数量|計上|計上数|売上数量|売上計上|売上計上数量|postedQty',
  customer: '得意先コード|得意先CD|顧客コード|顧客CD|お客様コード|取引先コード|得意先ID|顧客ID|customerId|customerCode|clientId',
}
export const labels = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.split('|')[0]]))
const norm = (v) =>
  String(v)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_.()（）【】\/・-]/g, '')
const aliases = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.split('|').map(norm)]))
const must = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const str = (x) => String(x ?? '').trim()
const present = (row) => row.some((x) => str(x) !== '')
export const key = (...values) => JSON.stringify(values)
export function matchHeader(names) {
  const mapped = {}
  for (const [field, list] of Object.entries(aliases)) {
    const matches = names.filter((n) => list.includes(norm(n)))
    if (matches.length === 1) mapped[field] = matches[0]
  }
  return mapped
}
export function guessHeader(rows) {
  let score = 0,
    index = 0
  rows.slice(0, 30).forEach((r, i) => {
    const m = matchHeader(r.filter((x) => typeof x === 'string'))
    const n = Object.keys(m).length + (m.sku ? 3 : 0)
    if (n > score) {
      score = n
      index = i
    }
  })
  return index
}
export function headerAt(rows, i) {
  const raw = rows[i] || []
  let length = raw.length
  while (length && !str(raw[length - 1])) length--
  const headers = Array.from({ length }, (_, j) => str(raw[j]))
  must(
    length && headers.every((h, j) => h.length <= 100 && h && raw[j] !== invalidCell),
    '見出し行を選んでください。空の列名、長すぎる列名や数式は使えません。',
  )
  must(new Set(headers.map(norm)).size === length, '同じ見出しが複数あります。列名を区別してください。')
  return headers
}
export const attributes=['maker','brand','category','spec','shelf']
export function detect(headers) {
  const map = matchHeader(headers)
  if (!map.month && map.shipped) { map.month=map.shipped; delete map.shipped }
  const method = map.actual && map.book ? 'stock' : map.plus && map.minus ? 'split' : 'signed'
  const role =
    map.id && map.done
      ? 'ledger'
      : !map.month && !map.site && !map.delta && method === 'signed' && (map.name || map.pack || map.ball || map.price || attributes.some(k=>map[k]))
        ? 'catalog'
        : 'inventory'
  return { map, method, role, moneySign: 'linked', base: '個', month: '', site: '', sum: false }
}
export function columns({ role, method }) {
  const q = { stock: ['actual', 'book'], split: ['plus', 'minus'], signed: ['delta'], reverse: ['delta'] }
  if (role === 'catalog') return [['sku'], ['name', 'pack', 'ball', 'price', ...attributes]]
  if (role === 'ledger')
    return [
      ['month', 'site', 'sku', 'id', 'kind', 'done', 'posted'],
      ['dest', 'unit', 'pack', 'ball', 'customer', 'customerName', 'shipped', 'doneUnit', 'postedUnit', 'confirmedSku'],
    ]
  return [
    ['month', 'site', 'sku', ...q[method]],
    ['name', 'unit', 'pack', 'ball', 'price', 'amount', ...attributes],
  ]
}
function monthOf(raw, ctx, detail=false) {
  const v = raw.normalize('NFKC')
  if (ctx.excel && /^\d{5}(\.\d+)?$/.test(v)) {
    return new Date((Math.floor(Number(v)) - (ctx.epoch1904 ? 24107 : 25569)) * 86400000)
      .toISOString()
      .slice(0, detail ? 10 : 7)
  }
  const p = v.match(/^(\d{4})(?:[-/.年](\d{1,2})(?:月|[-/.月](\d{1,2})日?)?|(\d{2})(\d{2})?)$/)
  const m = p && +(p[2] || p[4]),
    d = p && +(p[3] || p[5] || 1)
  must(
    m >= 1 && m <= 12 && +p[1] >= 1900 && d >= 1 && d <= new Date(Date.UTC(+p[1], m, 0)).getUTCDate(),
    '年月を確認してください（例 2026-08）',
  )
  const month=p[1] + '-' + String(m).padStart(2, '0')
  if(detail) {
    must(p[3]||p[5],'出荷日には日まで指定してください')
    return month+'-'+String(d).padStart(2,'0')
  }
  return month
}
function integer(raw, field, signed = true) {
  const value = raw.normalize('NFKC').replace(/^[−▲△]/, '-')
  must(
    /^[+-]?(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.0+)?$/.test(value),
    labels[field] + 'に整数が必要です（空欄不可）',
  )
  const num = Number(value.replaceAll(',', ''))
  must(signed || num >= 0, labels[field] + 'は0以上にしてください')
  return num
}
// Parse the decimal digits directly so 1.2 - 1.1 and 0.1 have identical integer keys.
const measuredUnits = new Map([
  ['kg', 'kg'],
  ['キログラム', 'kg'],
  ['g', 'g'],
  ['グラム', 'g'],
  ['l', 'L'],
  ['リットル', 'L'],
  ['ml', 'mL'],
  ['ミリリットル', 'mL'],
  ['m', 'm'],
  ['メートル', 'm'],
])
function milli(raw, field, signed = true) {
  const value = raw.normalize('NFKC').replace(/^[−▲△]/, '-')
  must(
    /^[+-]?(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,3}0*)?$/.test(value),
    labels[field] + 'は小数第3位までです（空欄不可）',
  )
  const [units, fraction = ''] = value.replace(/^[+-]|,/g, '').split('.')
  const n = Number(units) * 1000 + Number(fraction.slice(0, 3).padEnd(3, '0'))
  must(signed || !n || !value.startsWith('-'), labels[field] + 'は0以上にしてください')
  return value.startsWith('-') ? -n : n
}
function yen(qty, unit, priceMilli) {
  const divisor = unit === '個' ? 1000n : 1000000n
  const amount = (BigInt(Math.abs(qty)) * BigInt(priceMilli) + divisor / 2n) / divisor
  return safe(Math.sign(qty) * Number(amount))
}
export function reverseMoney(cfg) {
  return cfg.moneySign === 'positive' || (cfg.moneySign !== 'negative' && cfg.method === 'reverse')
}
function safe(n) {
  must(Number.isSafeInteger(n), '数値が大きすぎます')
  return n
}
export function emptyData() {
  return { catalog: new Map(), inventory: new Map(), ledger: new Map() }
}
function product(data, sku) {
  return data.catalog.get(sku) || {}
}
export function convert(rows, index, cfg, ctx, data) {
  const headers = headerAt(rows, index)
  const { role, method, map } = cfg
  const [required, optional] = columns(cfg)
  const used = [...required, ...optional].filter((k) => map[k])
  for (const k of required)
    must(
      (map[k] && headers.includes(map[k])) || (['site', 'month'].includes(k) && str(cfg[k])),
      labels[k] + 'の列または共通値を指定してください',
    )
  must(
    used.every((k) => headers.includes(map[k])) && new Set(used.map((k) => map[k])).size === used.length,
    '読み取る列は項目ごとに分けてください',
  )
  if (role === 'catalog') must(used.length > 1, '商品名・ケース入数・ボール入数・単価のどれかを指定してください')
  must(
    ctx.encoding !== '合成データ' || !data.source || data.source === 'example',
    '見本とファイルは混在できません。先にデータをクリアしてください。',
  )
  must(
    ctx.encoding === '合成データ' || data.source !== 'example',
    '見本をクリアしてからファイルを取り込んでください。',
  )
  const positions = Object.fromEntries(used.map((k) => [k, headers.indexOf(map[k])]))
  const packs = new Map()
  if (role==='ledger') for (const t of data.inventory.values()) {
    if(t.pack||t.ball){
      const sizes=packs.get(t.sku)||{}
      if(t.pack)sizes.pack=t.pack
      if(t.ball)sizes.ball=t.ball
      packs.set(t.sku,sizes)
    }
  }
  const table = new Map(),
    issues = []
  let count = 0,
    duplicates = 0,
    errorCount = 0
  for (let i = index + 1; i < rows.length; i++) {
    const row = rows[i]
    if (!present(row)) continue
    must(++count <= 50000, '明細は1回5万行までです')
    try {
      must(row.length <= headers.length || !present(row.slice(headers.length)), '見出しより列数が多い行です')
      function get(k) {
        const v = positions[k] != null ? row[positions[k]] : k === 'month' || k === 'site' ? cfg[k] : ''
        must(v !== invalidCell, labels[k] + 'の数式・エラーを値に変換してください')
        return str(v)
      }
      const code = (k) => {
        const s = get(k)
        must(s && s.length <= 120 && !/[\r\n]/.test(s), labels[k] + 'を確認してください')
        return s
      }
      const number = (k, signed) => integer(get(k), k, signed)
      const sku = code('sku'),
        ref = product(data, sku)
      const summaryPattern = /^(合計|小計|総計|全店計|総合計|total|subtotal|grandtotal)$/i
      must(
        ![sku, get('site'), get('name')].some((v) => summaryPattern.test(v.replace(/\s/g, ''))),
        '小計・合計行を外してください',
      )
      const pack = get('pack') ? number('pack', false) : ref.pack ?? packs.get(sku)?.pack
      const ball = get('ball') ? number('ball', false) : ref.ball ?? packs.get(sku)?.ball
      if (ref.ball && ball) must(ref.ball === ball, '商品マスターとボール入数が異なります')
      must(ball !== 0 && !(ball && pack && ball>pack), 'ボール入数は1以上、ケース入数以下のバラ数で指定してください')
      if (ref.pack && pack) must(ref.pack === pack, '商品マスターとケース入数が異なります')
      if (ref.name && get('name')) must(ref.name === get('name'), '商品マスターと名称が異なります')
      must(pack !== 0, 'ケース入数は1以上にしてください')
      const extra={}
      for (const field of attributes) {
        const value=get(field)?code(field):ref[field]
        if(value)extra[field]=value
      }
      const name = get('name') || ref.name || '',
        priceMilli = map.price
          ? get('price')
            ? milli(get('price'), 'price', false)
            : undefined
          : ref.priceMilli,
        price = priceMilli == null ? undefined : priceMilli / 1000
      if (role === 'catalog') {
        must(!table.has(sku), '商品コードが重複しています')
        must(name || pack || ball || price != null || Object.keys(extra).length, '商品情報が空です')
        table.set(sku, { sku, name, ...extra, price, priceMilli, pack, ...(ball?{ball}:{}) })
        continue
      }
      const site = code('site'),
        month = monthOf(get('month'), ctx)
      const shared = map.unit ? get('unit') : cfg.base
      function spec(v) {
        const raw=v.normalize('NFKC').trim().toLowerCase()
        const measured=measuredUnits.get(raw)
        if(measured)return {unit:measured,factor:1,label:measured}
        if(['ケース','cs','case','箱'].includes(raw)){
          must(pack,'ケースには入数が必要です。列を選ぶか商品マスターを先に取り込んでください')
          return {unit:'個',factor:pack,label:'ケース'}
        }
        if(['ボール','ボウル','bl','ball','内箱'].includes(raw)){
          must(ball,'ボールにはボール入数が必要です。1ボールのバラ数を指定してください')
          return {unit:'個',factor:ball,label:'ボール'}
        }
        must(['個','バラ','本','袋','枚','点','pc','pcs','pk','パック'].includes(raw),'単位を確認してください。個・pk・ボール・ケース・kg・g・L・mL・m に対応します')
        return {unit:'個',factor:1,label:['pk','パック'].includes(raw)?'pk':'個'}
      }
      const outgoing=spec(get('doneUnit')||shared)
      const {unit,factor}=outgoing
      const quantity = (k, signed) => (unit!=='個' ? milli(get(k), k, signed) : number(k, signed))
      if (role === 'ledger') {
        const accounted=spec(get('postedUnit')||shared)
        must(unit===accounted.unit,'実績と計上の単位を同じ種類にしてください')
        must(!((get('doneUnit')&&!get('postedUnit'))||(!get('doneUnit')&&get('postedUnit')))||map.unit,'実績単位と計上単位を両方指定するか、共通の単位列を追加してください')
        const ship=get('shipped')||(['出荷日','出庫日','出荷年月日','発送日','shipdate'].includes(norm(map.month))?get('month'):'')
        const id = code('id'),
          kind = get('kind').replace('在庫移動', '移動').replace('仕入れ', '仕入').replace('売上げ', '売上')
        must(
          ['仕入', '返品', '売上', '移動'].includes(kind),
          '種別は売上・仕入・返品・移動から選んでください',
        )
        const dest = kind === '移動' ? code('dest') : ''
        must(site !== dest, '移動元と移動先が同じです')
        const k = key(month, id, sku, site, dest, kind)
        must(!table.has(k), '同じ伝票明細が重複しています')
        table.set(k, {
          month,
          site,
          sku,
          id,
          kind,
          dest,
          unit,
          ...(kind === '売上' && get('customer') ? {customer: code('customer')} : {}),
          ...(kind==='売上' && get('confirmedSku') && get('confirmedSku')!==sku?{confirmedSku:code('confirmedSku')}:{}),
          ...(kind==='売上' && get('customerName')?{customerName:code('customerName')}:{}),
          ...(kind==='売上' && ship?{shipped:monthOf(ship,ctx,true)}:{}),
          ...(ball?{ball}:{}),
          ...(outgoing.label!=='個' || accounted.label!=='個' ? {doneUnit:outgoing.label,postedUnit:accounted.label}:{}),
          done: safe(quantity('done', false) * factor),
          pack,
          posted: safe(quantity('posted', false) * accounted.factor),
        })
        continue
      }
      if (method === 'split' && quantity('plus', false) && quantity('minus', false))
        throw Error('過剰・不足の両方がある集約行は明細に分けてください')
      const delta =
        method === 'stock'
          ? quantity('actual') - quantity('book')
          : method === 'split'
            ? quantity('plus', false) - quantity('minus', false)
            : quantity('delta') * (method === 'reverse' ? -1 : 1)
      const qty = safe(delta * factor)
      let amount = map.amount
        ? get('amount')
          ? number('amount') * (reverseMoney(cfg) ? -1 : 1)
          : null
        : price == null
          ? null
          : yen(qty, unit, priceMilli)
      must(
        amount == null || amount === 0 || Math.sign(amount) === Math.sign(qty),
        '差異金額と数量の符号が一致しません。「金額の符号」を確認してください',
      )
      const k = key(month, site, sku),
        prev = table.get(k)
      const beforeGross =
        amount == null || prev?.beforeGross === null
          ? null
          : safe((prev?.beforeGross ?? 0) + Math.abs(amount))
      let mixed = prev?.mixed || false
      if (prev) {
        must(!(prev.ball && ball && prev.ball!==ball) && !(prev.pack && pack && prev.pack!==pack),'訂正行の入数が異なります')
        must(prev.unit === unit, '同じ商品で単位が異なります')
        for (const field of attributes) if(prev[field]){
          must(!extra[field]||prev[field]===extra[field],labels[field]+'が訂正行で異なります')
          extra[field]=prev[field]
        }
        duplicates++
        must(cfg.sum, '月・営業所・商品が重複。加算できる訂正明細だけ「重複行を合算」を選択してください')
        must(prev.name === name && prev.pack === pack, '同じ商品の名称または入数が不一致です')
        // A missing price on both sides used to look like an exact price match.
        // Rounded yen amounts cannot be used to infer the original price.
        mixed = mixed || prev.priceMilli !== priceMilli ||
          (priceMilli == null && (amount != null || prev.amount != null))
        amount = amount == null || prev.amount == null ? null : safe(prev.amount + amount)
      }
      const totalQty = safe((prev?.qty ?? 0) + qty)
      if (prev && totalQty === 0 && amount) mixed = true
      table.set(k, {
        month,
        site,
        sku,
        name,
        ...extra,
        ...(outgoing.label==="pk"||prev?.isPk?{isPk:true}:{}),
        pack: pack??prev?.pack,
        ...((ball||prev?.ball)?{ball:ball||prev.ball}:{}),
        unit,
        priceMilli,
        mixed,
        beforeGross,
        corrected: !!prev,
        qty: totalQty,
        amount,
      })
    } catch (e) {
      errorCount++
      if (issues.length < 4) issues.push(i + 1 + '行目　' + e.message)
    }
  }
  must(count, '見出しの下に明細がありません')
  if (errorCount) throw Error(errorCount + '行を要確認。まだ取り込んでいません。\n' + issues.join('\n'))
  return { role, table, count, duplicates, source: ctx.encoding === '合成データ' ? 'example' : 'local' }
}
export function merge(data, batch, append) {
  const { role, table } = batch
  const next = append ? new Map(data[role]) : new Map()
  if (role === 'catalog')
    must(
      !data.inventory.size && !data.ledger.size,
      'マスター変更時は明細をクリアしてから先に取り込んでください',
    )
  for (const [k, v] of table) {
    must(!next.has(k), '読み込み済みの行と重複しています。追加を中止しました。')
    next.set(k, v)
  }
  must(next.size <= 100000, '種類ごとに累計10万件までです')
  const merged = { ...data, [role]: next, source: batch.source }
  const aliases = new Map(),
    units = new Map(), balls=new Map(),
    measures = new Map(),
    totals = new Map()
  for (const table of [merged.catalog, merged.inventory, merged.ledger])
    for (const item of table.values()) {
      const { sku, site, month, dest, pack } = item
      for (const [kind, v] of [
        ['商品', sku],
        ['営業所', site],
        ['営業所', dest],
      ]) {
        if (!v || !/^\d+$/.test(v)) continue
        const k = kind + v.replace(/^0+(?=\d)/, '')
        must(
          !aliases.has(k) || aliases.get(k) === v,
          kind + 'コードの先頭ゼロに表記揺れがあります。対応を確認して統一してください。',
        )
        aliases.set(k, v)
      }
      if (item.unit) {
        must(
          !measures.has(sku) || measures.get(sku) === item.unit,
          '同じ商品の単位が異なります。伝票も含め、単位を統一してください。',
        )
        measures.set(sku, item.unit)
      }
      if (pack) {
        must(!units.has(sku) || units.get(sku) === pack, '同じ商品で入数が異なります。確認してください。')
        units.set(sku, pack)
      }
      if(item.ball){
        must(!balls.has(sku)||balls.get(sku)===item.ball,'同じ商品でボール入数が異なります')
        balls.set(sku,item.ball)
      }
      must(!(balls.has(sku)&&units.has(sku)&&balls.get(sku)>units.get(sku)),'ボール入数がケース入数を超えています')
      if (item.kind)
        for (const office of [site, dest].filter(Boolean)) {
          const k = key(month, office, sku)
          totals.set(k, safe((totals.get(k) || 0) + Math.abs(item.done - item.posted)))
        }
    }
  return merged
}

export function profileKey(headers) {
  return key(...headers.slice().sort())
}
export function savedConfig(cfg, headers, name) {
  const fields = columns(cfg).flat()
  return {
    name,
    signature: profileKey(headers),
    role: cfg.role,
    method: cfg.method,
    moneySign: cfg.moneySign || 'linked',
    base: cfg.base,
    map: Object.fromEntries(fields.filter((k) => cfg.map[k]).map((k) => [k, cfg.map[k]])),
  }
}
export function tableRows(batch) {
  const { role, table } = batch
  const cols =
    role === 'inventory'
      ? ['month', 'site', 'sku', 'name', 'qty', 'unit', 'amount', 'pack']
      : role === 'catalog'
        ? ['sku', 'name', 'price', 'pack', 'ball']
        : ['id', 'month', 'kind', 'site', 'dest', 'sku', 'done', 'posted', 'unit']
  for(const field of (role==='ledger'?['confirmedSku']:attributes)){
    if(Array.from(table.values()).some(r=>r[field]))cols.push(field)
  }
  return [
    cols.map((k) => (k === 'qty' ? '差異数量' : labels[k])),
    ...Array.from(table.values(), (r) =>
      cols.map((k) => (['qty', 'done', 'posted'].includes(k) ? displayQty(r[k], r.unit) : (r[k] ?? ''))),
    ),
  ]
}
function monthNo(s) {
  return +s.slice(0, 4) * 12 + Number(s.slice(5))
}
const plus = (n) => (n > 0 ? '+' + n : String(n))
function skuRoot(name) {
  return norm(name).replace(/\d+(?:kg|g|ml|l|本|袋|個|枚)/g, '')
}
export function evaluate(data, month, site) {
  const current = [],
    year = [],
    stats = new Map(),
    months = new Set(),
    latest = monthNo(month)
  let gross = 0,
    beforeGross = 0,
    mixedPrices = 0,
    corrected = 0,
    net = 0,
    priced = 0
  for (const row of data.inventory.values()) {
    const age = latest - monthNo(row.month)
    if (age < 0 || age >= 12 || (site && site !== row.site)) continue
    months.add(row.month)
    if (!age) {
      if (row.corrected) corrected++
      if (row.mixed) mixedPrices++
      if (row.beforeGross == null) beforeGross = NaN
      else beforeGross += row.beforeGross
    }
    if (!row.qty && !row.amount) continue
    if (row.qty) year.push(row)
    if (!age) {
      current.push(row)
      if (row.amount != null) {
        gross += Math.abs(row.amount)
        net += row.amount
        priced++
      }
    }
    if (!row.qty) continue
    const s = stats.get(row.sku) || {
      sku: row.sku,
      name: row.name,
      n: 0,
      sites: new Set(),
      months: new Set(),
      recent: 0,
    }
    s.n++
    s.sites.add(row.site)
    s.months.add(row.month)
    if (age < 3) s.recent++
    stats.set(row.sku, s)
  }
  const ranked = [...stats.values()].sort(
    (a, b) =>
      b.n - a.n ||
      b.sites.size - a.sites.size ||
      b.months.size - a.months.size ||
      a.sku.localeCompare(b.sku, 'ja'),
  )
  const rank = (s) => [s.sku, s.name, s.n, s.sites.size, s.months.size]
  const top = ranked.slice(0, 30).map(rank)
  const priorityPool =
    months.size >= 3
      ? [...ranked]
          .sort((a, b) => b.n + b.recent - a.n - a.recent)
          .map((s) => [...rank(s), s.n + s.recent])
      : []
  const similar = [],
    bucket = new Map(),
    recurring = new Map()
  for (const v of year) {
    const k = key(v.site, v.sku, v.qty)
    recurring.set(k, (recurring.get(k) || 0) + 1)
  }
  // Keep one representative counterpart per row, avoiding a quadratic cross join.
  for (const v of current) {
    const { site: b, sku, name, qty, pack } = v
    if (!qty) continue
    if (v.unit === '個' && pack > 1 && qty % pack === 0)
      similar.push(['ケース単位', sku, name, b, qty, Math.abs(qty / pack) + 'ケース分', v.unit])
    const n = recurring.get(key(b, sku, qty))
    if (n >= 3) similar.push(['反復', sku, name, b, displayQty(qty, v.unit), n + 'か月同じ数量', v.unit])
    const pair = (type, id) => {
      const other = bucket.get(key(type, id, -qty))
      if (other && (type === '営業所間' ? other.site !== b : other.sku !== sku && other.name !== name))
        similar.push([
          type,
          sku,
          name,
          b,
          displayQty(qty, v.unit),
          (type === '営業所間' ? other.site : other.sku + ' ' + other.name) +
            ' ' +
            plus(displayQty(-qty, v.unit)),
          v.unit,
        ])
      bucket.set(key(type, id, qty), v)
    }
    pair('営業所間', sku)
    const root = skuRoot(name)
    if (root && root !== norm(name)) pair('規格違い', key(b, root, v.unit))
  }
  const ledger = reconcile(data, month, site)
  const money =
    (current.length || (corrected && Number.isSafeInteger(beforeGross))) &&
    priced === current.length &&
    Number.isSafeInteger(gross)
  return {
    current,
    corrected,
    mixedPrices,
    beforeGross: Number.isSafeInteger(beforeGross) ? beforeGross : null,
    top,
    priority: priorityPool.slice(0, 30),
    priorityPool,
    similar,
    ledger,
    months: months.size,
    net: money ? net : null,
    gross: money ? gross : null,
    hidden: money ? gross - Math.abs(net) : null,
  }
}
