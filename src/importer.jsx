import {useTeam,TeamBar} from './team.jsx'
import {ProposalList,useProposals} from './proposalLog.jsx'
import {register} from './proposals.js'
import {shelfReview} from './swaps.js'
import {SwapPanel,SwapCheck} from './swapPanel.jsx'
import {rankDocuments} from './docPriority.js'
import {Signals} from './signals.jsx'
import { Intake, Availability } from './intake.jsx'
import { exampleSheet, settings } from './intake.js'
import {overview} from './workbook'
import {Frame,Overview,Welcome,alias} from './workspace'
import {reconcile as reviewLedger,needsReceipt} from './reconcile'
import { ReviewPanel } from './reviewPanel'
import { reviewRows, queue, states } from './reviews'
import React, { useState, useMemo, useRef } from 'react'
import { FileUp, Download, ArrowRight, ShieldCheck, FileSpreadsheet, Trash2 } from 'lucide-react'
import { textBook, readBook, toCSV } from './importFiles'
import { strToU8, zipSync } from 'fflate'
import { examples, exampleLabels, scenarios } from './importSamples'
import {
  labels,
  reverseMoney,
  kinds,
  methods,
  guessHeader,
  headerAt,
  detect,
  columns,
  convert,
  emptyData,
  merge,
  evaluate,
  tableRows,
  savedConfig,
} from './importModel'
import {Flex} from './flex'
import {walk,sampleData} from './flexLogic'
import { FabricCheck } from './importFabric'
import { signSummary, displayQty } from './reconcile'
import { server } from './data'
import './importer.css'

const storage = 'stocklens-import-layouts-v1'
function load() {
  try {
    const arr = JSON.parse(localStorage.getItem(storage))
    if (Array.isArray(arr))
      return arr.filter((x) => x?.map && Object.hasOwn(kinds, x.role) && Object.hasOwn(methods, x.method))
  } catch {}
  return []
}
function sampleKit() {
  const files = {}
  const steps = ['StockLens  |  6業種の架空帳票', '',
    '「自社データを取り込む」で同じ番号の inventory.csv（棚卸し）、ledger.csv（伝票）の順に1つずつ開きます。',
    '変換結果と不足の符号を確認してから取り込み、「伝票照合」で下記の結果と比較します。',
    '小売だけは「差異数量（不足はプラス）」を選択。次の業種に進む前にデータをクリアします。', '']
  scenarios.forEach((s, i) => {
    const prefix = '0' + (i + 1)
    for (const role of ['inventory', 'ledger'])
      files[prefix + '-' + role + '.csv'] = strToU8('\uFEFF' + s[role].replaceAll('\n','\r\n') + '\r\n')
    steps.push(prefix + ' ' + s.label + '　' + s.note)
  })
  files['README.txt'] = strToU8('\uFEFF' + steps.join('\r\n'))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([zipSync(files)], { type: 'application/zip' }))
  a.download = 'StockLens-samples.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

function download(rows, file) {
  const url = URL.createObjectURL(new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'StockLens_' + file + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function Grid({ rows }) {
  return (
    <div className="scroller">
      <table>
        <thead>
          <tr>
            {rows[0].map((v, i) => (
              <th key={i}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td className={typeof v === 'number' && v < 0 ? 'imMinus' : ''} key={j}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Select({ label, options, value, onChange }) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
function Mapping({ keep, book, data, cancel, commit, profiles, store }) {
  const [sheet, setSheet] = useState(0)
  const content = useMemo(() => {
    try {
      const rows=book.sheet(sheet)
      if(book.excel){
        try{
          if(exampleSheet(book.names[sheet],rows))return {rows,training:true}
        }catch(e){return {error:e.message}}
      }
      return {rows}
    } catch {
      return { error: 'シートを読めません。表の範囲を絞り、CSVで保存してください。' }
    }
  }, [book, sheet])
  return (
    <section className="panel imStack">
      <div className="imLine">
        <h2>列と計算方法を確認</h2>
        <button className="secondary" onClick={cancel}>
          キャンセル
        </button>
      </div>
      <p className="imFile">
        {book.title}　／　{book.encoding}
      </p>
      {book.excel && (
        <Select
          label="シート"
          value={sheet}
          onChange={(v) => setSheet(+v)}
          options={book.names.map((n, i) => [i, n])}
        />
      )}
      {content.error ? (
        <p role="alert">{content.error}</p>
      ) : (
        <>
          {content.training&&<p className="igInfo">見本のままなので、練習用として開きます。自社履歴には保存しません。</p>}
          <Header key={sheet} rows={content.rows} book={content.training?{...book,encoding:'合成データ'}:book} {...{ keep, data, commit, profiles, store }} />
        </>
      )}
    </section>
  )
}
function Header({ rows, ...props }) {
  const [idx, setIdx] = useState(() => guessHeader(rows))
  let headers, error
  try {
    headers = headerAt(rows, idx)
  } catch (e) {
    error = e.message
  }
  return (
    <>
      <Select
        label="見出し行"
        value={idx}
        options={rows.slice(0, 30).map((r, i) => [
          i,
          i +
            1 +
            '行目　' +
            r
              .slice(0, 6)
              .map((x) => String(x ?? ''))
              .join(' / ')
              .slice(0, 95),
        ])}
        onChange={(v) => setIdx(+v)}
      />
      {error ? <p role="alert">{error}</p> : <Config key={idx} {...{ rows, idx, headers, ...props }} />}
    </>
  )
}
function Quality({ batch, method }) {
  const stats = useMemo(() => signSummary(batch.table), [batch])
  return (
    <div className="imQuality">
      <strong>{methods[method]}　→　不足は負、過剰は正</strong>
      <div className="imActions">
        <b>不足（−） {stats.negative}件</b>
        <b>過剰（＋） {stats.positive}件</b>
        <b>数量ゼロ {stats.zero}件</b>
      </div>
      {stats.missing > 0 && <p>金額なし {stats.missing}件。金額が欠ける集計では合計を表示しません。</p>}
      {batch.source === 'local' && Boolean(stats.negative) !== Boolean(stats.positive) && (
        <p className="imWarn">片方の符号しかありません。過剰・不足の扱いを元帳票と比べてください。</p>
      )}
    </div>
  )
}
function Config({ keep, rows, idx, headers, book, data, commit, profiles, store }) {
  const {matching,initial,cfg:defaults}=settings(headers,book.encoding==='合成データ'?[]:profiles,book.hint,book.hintMethod)
  const [cfg, set] = useState(() => defaults)
  const [profile, choose] = useState(initial?.name || '')
  const [remember, save] = useState(false),
    [name, setName] = useState('')
  const [batch, preview] = useState(null),
    [err, alert] = useState('')
  const [acceptedPrice, allowPrice] = useState(false)
  const mixed = useMemo(
    () => (batch?.role === 'inventory' ? [...batch.table.values()].filter((x) => x.mixed) : []),
    [batch],
  )
  const [verified, verify] = useState(false)
  const [append, add] = useState(true)
  const change = (values) => {
    allowPrice(false)
    verify(false)
    set({ ...cfg, ...values })
    preview(null)
    alert('')
  }
  const [required, optional] = columns(cfg)
  const role = cfg.role
  const needSign =
    batch?.source === 'local' && role === 'inventory' && ['signed', 'reverse'].includes(cfg.method)
  const exists = data[role].size > 0
  const sample = rows
    .slice(idx + 1, idx + 4)
    .map((r) => headers.map((_, i) => (typeof r[i] === 'symbol' ? '数式・エラー' : (r[i] ?? ''))))
  function check() {
    try {
      const b = convert(rows, idx, cfg, book, data)
      merge(data, b, append)
      allowPrice(false)
      verify(false)
      preview(b)
      alert('')
    } catch (e) {
      preview(null)
      alert(e.message)
    }
  }
  function accept() {
    if (mixed.length && !acceptedPrice) return
    if (needSign && !verified) {
      alert('不足の符号を確認してください')
      return
    }
    try {
      const next = merge(data, batch, append)
      if (remember) {
        if (!name.trim() || profiles.some((p) => p.name === name.trim()))
          throw Error('未使用の設定名を入力してください。')
        store([...profiles, savedConfig(cfg, headers, name.trim())])
      }
      if(exists&&!append&&!window.confirm('この種類の過去月を含む全件を置き換え、原票の判定をリセットします。続けますか？'))return
      commit(next, batch,exists&&!append)
    } catch (e) {
      alert(e.message)
    }
  }
  return (
    <>
      <Grid rows={[headers, ...sample]} />
      {!matching.length && profiles.length > 0 && (
        <p className="imWarn">
          保存済みの見出しと一致しないため、今回は自動判別を使います。各列を確認してください。
        </p>
      )}
      {matching.length > 0 && (
        <Select
          label="一致した設定"
          options={[['', '見出しから自動判別'], ...matching.map((p) => [p.name, p.name])]}
          value={profile}
          onChange={(v) => {
            choose(v)
            change({ ...detect(headers), ...matching.find((p) => p.name === v) })
          }}
        />
      )}
      <div className="imForm">
        <Select
          label="帳票の種類"
          options={Object.entries(kinds)}
          value={role}
          onChange={(v) => change({ role: v, sum: false })}
        />
        {role === 'inventory' && (
          <Select
            label="差異の計算方法"
            options={Object.entries(methods)}
            value={cfg.method}
            onChange={(v) => change({ method: v })}
          />
        )}
      </div>
      <p>
        同じ見出しでも数量の向きは会社ごとに異なります。自動判別の結果と下の変換例を確認してください。
        {role === 'inventory'
          ? ' 単価は1個または表示単位あたりの円です。重量・容量・長さと単価は小数第3位まで。計算額は行ごとに円単位で四捨五入します。'
          : ''}
      </p>
      <div className="imForm">
        {[...required, ...optional].map((k) => {
          const fixed = k === 'site' || k === 'month'
          return (
            <div key={k}>
              <Select
                label={labels[k] + (optional.includes(k) ? '（任意）' : '')}
                value={cfg.map[k] || ''}
                options={[
                  [
                    '',
                    fixed
                      ? '共通値を指定'
                      : k === 'unit'
                        ? '単位を指定'
                        : optional.includes(k)
                          ? '使わない'
                          : '列を選択',
                  ],
                  ...headers.map((x) => [x, x]),
                ]}
                onChange={(v) => change({ map: { ...cfg.map, [k]: v } })}
              />
              {fixed && !cfg.map[k] && (
                <input
                  type={k === 'month' ? 'month' : 'text'}
                  aria-label={'共通の' + labels[k]}
                  placeholder="共通の営業所"
                  value={cfg[k]}
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              )}
              {k === 'unit' && !cfg.map[k] && (
                <Select
                  label="全行の単位"
                  value={cfg.base}
                  options={[
                    ['個', 'バラ（個・袋など）'],
                    ['pk','パック（pk）'], ['ボール','ボール'], ['ケース', 'ケース'],
                    ...['kg', 'g', 'L', 'mL', 'm'].map((v) => [v, v]),
                  ]}
                  onChange={(v) => change({ base: v })}
                />
              )}
            </div>
          )
        })}
      </div>
      {role === 'inventory' && cfg.map.amount && (
        <div className="imForm">
          <Select
            label="金額の符号"
            value={cfg.moneySign}
            onChange={(moneySign) => change({ moneySign })}
            options={[
              ['linked', '数量に連動（' + (cfg.method === 'reverse' ? '反転する' : 'そのまま') + '）'],
              ['negative', '不足はマイナス（そのまま）'],
              ['positive', '不足はプラス（反転する）'],
            ]}
          />
          <p>
            元の差異金額を優先します。
            {reverseMoney(cfg) ? '金額の正負を反転します。' : '金額の正負を維持します。'}
            不足が負になることを確認してください。
          </p>
        </div>
      )}
      {role === 'inventory' && (
        <label className="imCheck">
          <input type="checkbox" checked={cfg.sum} onChange={(e) => change({ sum: e.target.checked })} />
          重複行を合算（月・営業所・商品が同じ追加訂正だけ。棚番別・ロット別の内訳や再発行には使わないでください）
        </label>
      )}
      {role === 'ledger' && (
        <p>売上には出荷日・得意先コード・得意先名を追加できます。過去比較にはコードを使います。1ケース24pk、1ボール6pkなら入数は24と6。実績単位と計上単位を分けるか、共通の単位を指定します。自動保存時はこのブラウザに残ります。移動では営業所に移動元を割り当て、移動先の列も選んでください。</p>
      )}
      {exists && (
        <Select
          label={'登録済みの' + kinds[role] + 'の扱い'}
          value={append ? 'add' : 'replace'}
          options={[
            ['add', '追加する（既存行との重複は停止）'],
            ['replace', 'この種類の全件を置き換える'],
          ]}
          onChange={(v) => {
            add(v === 'add')
            preview(null)
            alert('')
          }}
        />
      )}
      {!batch ? (
        <div>
          <button className="primary" onClick={check}>
            変換結果を確認 <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          <div className="imNotice">
            <h3>
              変換結果　{batch.count.toLocaleString()}行 → {batch.table.size.toLocaleString()}件
            </h3>
            <p>
              先頭5件を表示。ケース・ボールはバラ数に換算します。{batch.duplicates > 0 && '訂正行を合算しました。'}
              {exists && !append && '同じ種類の既存データはすべて置き換わります。'}
            </p>
            {role === 'inventory' && <Quality batch={batch} method={cfg.method} />}
            <Grid rows={tableRows({ ...batch, table: new Map(Array.from(batch.table).slice(0, 5)) })} />
          </div>
          <p>Fabricには自動送信されません。{batch.source==='local'&&keep?'確定すると、このブラウザに明細と判定が保存されます。':'この画面でのみ利用します。'}</p>
          {mixed.length > 0 && (
            <label className="imCheck imWarn">
              <input type="checkbox" checked={acceptedPrice} onChange={(e) => allowPrice(e.target.checked)} />
              <span>
                単価が異なる・単価不明・数量ゼロで金額が残る訂正が計{mixed.length}組あります。
                {mixed
                  .slice(0, 3)
                  .map(
                    (x) =>
                      x.month + ' / ' + x.site +
                      ' / ' +
                      x.sku +
                      '（数量 ' + displayQty(x.qty, x.unit) + x.unit + '、合算前の絶対額 ' +
                      fmt(x.beforeGross) +
                      ' → 訂正後の差引 ' +
                      fmt(x.amount) +
                      '）',
                  )
                  .join('、')}
                。原票の単価と金額を確認し、訂正行として合算します。
              </span>
            </label>
          )}
          {needSign && (
            <label className="imCheck imWarn">
              <input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} />
              元帳票の不足が{cfg.method === 'signed' ? 'マイナス' : 'プラス'}であることを確認しました
            </label>
          )}
          <label className="imCheck">
            <input type="checkbox" checked={remember} onChange={(e) => save(e.target.checked)} />
            このブラウザに列設定を保存（見出し・計算方法・既定単位のみ）
          </label>
          {remember && (
            <input
              value={name}
              maxLength={45}
              onChange={(e) => setName(e.target.value)}
              aria-label="設定名"
              placeholder="設定名　例：月次用 A（機密情報を含めない）"
            />
          )}
          <div>
            <button
              className="primary"
              disabled={(needSign && !verified) || (mixed.length > 0 && !acceptedPrice)}
              onClick={accept}
            >
              {exists && !append ? '置き換えて分析' : batch.role==='inventory'?'分析を開始する':'取り込んで分析'} <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  )
}
const fmt = (n) => (n == null ? '—' : n.toLocaleString('ja-JP') + '円')
function Results({ data, proposalHistory, guided, marks, update, company, page, go, keep }) {
  const [months, sites] = useMemo(() => {
    const rows = Array.from(data.inventory.values())
    return [
      [...new Set(rows.map((r) => r.month))].sort().reverse(),
      [...new Set(rows.map((r) => r.site))].sort(),
    ]
  }, [data])
  const [month, setMonth] = useState(months[0]),
    [selectedSite, setSite] = useState(''),
    [localTab, localView] = useState(guided ? 'docs' : 'items'),
    [term, search] = useState(''),
    [limit, more] = useState(30),
    [onlyMissing, filterMissing] = useState(false)
  const tab = page || localTab, view = page ? go : localView
  const globalPage=['top','branches','follow','fabric'].includes(page)
  const site=globalPage?'':selectedSite
  const summary = useMemo(()=>overview(data,month,site),[data,month,site])
  const r = useMemo(() => evaluate(data, month, site), [data, month, site])
  const detailed = useMemo(()=>reviewLedger(data,month,'',true),[data,month])
  const ranking = useMemo(()=>rankDocuments(data,month,detailed,company,marks),[data,month,detailed,company,marks])
  const proposals=useProposals(proposalHistory,ranking.swaps.advice,month)
  const {all} = ranking
  const ordered = useMemo(()=>site?ranking.items.filter(({row})=>row[4]===site||row[7]===site):ranking.items,[ranking,site])
  const missingDocs=useMemo(()=>ordered.filter(x=>needsReceipt(x.row)),[ordered])
  const missingOnly=tab==='docs'&&onlyMissing&&missingDocs.length>0
  const visibleDocs=missingOnly?missingDocs:ordered
  const rows = useMemo(()=>ordered.flatMap(x=>x.doc?[x.doc]:[]),[ordered])
  function follow(d) {
    const [y,m] = month.split('-').map(Number)
    const next = new Date(Date.UTC(y,m,1)).toISOString().slice(0,7)
    return next+' の同一商品差異　'+[d.row[4],d.row[7]].filter(Boolean).map(branch=>{
      const record = data.inventory.get(JSON.stringify([next,branch,d.sku]))
      return branch+' '+(record ? displayQty(record.qty,record.unit)+record.unit : '明細なし')
    }).join(' ／ ')
  }
  const reviewed = useMemo(() => {
    const pool = new Map(r.priorityPool.map(item=>[item[0],item]))
    return queue(r.priority.map(item=>item[0]),rows.filter(d=>pool.has(d.sku)),marks)
      .map(({sku,doc})=>[...pool.get(sku),doc?states[marks.get(doc.key)[0]]:'発生履歴'])
  },[r,rows,marks])
  const report = useMemo(
    () => ({
      branches:['営業所別分析',['営業所','取込行数','差異件数','商品数（差異あり）','差引額','絶対差異額'],
        summary.offices.map(x=>[x.key,x.rows,x.differences,x.skus.size,x.missing?'—':x.net,x.missing?'—':x.gross]),
        '対象月の全営業所を差異件数順に表示します。'],
      products:['商品別分析',['商品コード','商品名','取込行数','差異件数','営業所数（差異あり）','差引額','絶対差異額'],
        summary.products.map(x=>[x.key,x.name,x.rows,x.differences,x.sites.size,x.missing?'—':x.net,x.missing?'—':x.gross]),
        '選択した範囲を商品ごとにまとめました。差異がゼロの品目も含みます。'],
      items: [
        '差異明細',
        ['営業所', '商品コード', '商品名', '差異数量', '差異金額', '単位', '訂正前の絶対額', '確認事項'],
        r.current.map((x) => [
          x.site,
          x.sku,
          x.name,
          displayQty(x.qty, x.unit),
          x.amount ?? '—',
          x.unit,
          x.corrected ? (x.beforeGross ?? '—') : '',
          x.mixed ? '単価要確認' : x.corrected ? '訂正合算' : '',
        ]),
        '選択月の訂正相殺後、数量または金額に差異が残る明細です。金額に欠損がある場合、金額指標は表示しません。',
      ],
      similar: [
        '類似差異',
        ['種類', '商品コード', '商品名', '営業所', '差異数量', '照合先・根拠', '単位'],
        r.similar,
        '先に取り違え候補を表示します。その下の表では、拠点間の過不足・規格違い・ケース単位・反復を確認できます。',
      ],
      top: [
        site ? '拠点TOP30' : '全社TOP30',
        ['商品コード', '商品名', '発生回数', '拠点数', '発生月数'],
        r.top,
        '直近12か月のうち取込済みの' + r.months + 'か月で、差異の残る営業所と月の組数を比較します。',
      ],
      next: [
        '翌月の点検候補',
        ['商品コード', '商品名', '発生回数', '拠点数', '発生月数', '優先点', '確認順の根拠'],
        reviewed,
        '3か月分以上で表示。過去12か月の発生回数に直近3か月の回数を加点。履歴のある未対応・原票待ちの商品を最大3品先頭にします。欠けた月の補完やFabricでの予測は行いません。',
      ],
      docs: [
        '伝票照合',
        [
          '判定',
          '伝票',
          '種別',
          '商品',
          '営業所',
          '未計上合計',
          '棚卸',
          '移動先',
          '先の合計',
          '先の棚卸',
          '未計上件数',
          '先の件数',
          '残差',
          '移動先の残差',
          '単位',
        ],
        visibleDocs.map(({row})=>needsReceipt(row)
          ? ['追加確認（入庫明細なし）',...row.slice(1,15)] : row.slice(0,15)),
        '残差は棚卸し差異から同じ月・拠点・商品の未計上合計を引いた数量です。移動は両側を確認します。複数伝票の合計は各行に再掲しています。重複集計せず、原票で確認してください。',
      ],
    }),
    [r, site, reviewed,summary,missingOnly,missingDocs,visibleDocs],
  )
  const [label, head, values, note] = report[tab] || report.items
  const [docFilter,setDocFilter]=useState('')
  React.useEffect(()=>{reset();if(tab==='docs'&&docFilter){search(docFilter);setDocFilter('')}},[tab,month,site,data])
  const parties = useMemo(()=>new Map(tab==='docs'?values.map((row,i)=>[row,visibleDocs[i]]):[]),[values,visibleDocs,tab])
  const matches = useMemo(
    () =>
      term
        ? values.filter((row) =>
            [...row,parties.get(row)?.customer,parties.get(row)?.when,parties.get(row)?.product,parties.get(row)?.swap?.a.name,parties.get(row)?.swap?.a.sku].join(' ').normalize('NFKC').toLowerCase().includes(term.normalize('NFKC').toLowerCase()),
          )
        : values,
    [term, values, parties],
  )
  const signals = useMemo(()=>{
    if(tab!=='docs')return []
    const selected=new Set(matches)
    return visibleDocs.filter((x,i)=>x.doc && selected.has(values[i]))
  },[tab,visibleDocs,values,matches])
  const reset = () => {
    more(30)
    filterMissing(false)
    search('')
  }
  if(page==='proposals')return <>
    {server?<TeamBar team={proposalHistory.team}/>:<a href="#proposals">チームでの回答と共有を体験する（架空の見本） →</a>}
    <ProposalList book={proposals}/>
  </>
  return (
    <section className="imStack">
      <div className="imLine">
        <h2>{page?'集計範囲':'取り込んだデータの分析'}</h2>
        <div className="imActions">
          {page==='follow'?<b>全期間・全営業所</b>:<Select
            label="表示月"
            value={month}
            options={months.map((x) => [x, x])}
            onChange={(v) => {
              setMonth(v)
              reset()
            }}
          />}
          {!globalPage&&<Select
            label="対象の営業所"
            value={site}
            options={[['', '全営業所'], ...sites.map((x) => [x, x])]}
            onChange={(v) => {
              setSite(v)
              reset()
            }}
          />}
        </div>
      </div>
      {page==='fabric'&&<p>保存した明細から照合データを作ります。基幹システムやFabricへの自動書き込みはありません。</p>}
      {(page==='home'||!page)&&<Availability {...{data,month,site,r,summary,view}} example={!page}/>}
      {(!page||page==='fabric')&&<FabricCheck key={month} data={data} month={month} />}
      {page==='fabric'&&<SwapCheck key={month} analysis={ranking.swaps}/>}
      {page==='fabric'&&<p>上の照合は表示月の全営業所です。下の月次表には保存した全期間の棚卸し・伝票・判定を使います。</p>}
      {page!=='follow'&&r.corrected > 0 && (
        <div className="imNotice">
          <strong>
            訂正合算 {r.corrected}組　{r.mixedPrices > 0 ? '単価要確認 ' + r.mixedPrices + '組' : ''}
          </strong>
          <p>
            選択範囲の絶対差異額　合算前 {fmt(r.beforeGross)} → 訂正後 {fmt(r.gross)}
            。下の指標は訂正後です。数量が相殺されても、金額が残る場合は原票を確認してください。
          </p>
        </div>
      )}
      {page!=='follow'&&<div className="imKPIs">
        {[
          ['差異のある明細', r.current.length.toLocaleString() + '件'],
          ['差引額', !r.current.length&&summary.offices.length?'0円':fmt(r.net)],
          ['絶対差異額', !r.current.length&&summary.offices.length?'0円':fmt(r.gross)],
          ['相殺で見えない額', !r.current.length&&summary.offices.length?'0円':fmt(r.hidden)],
        ].map(([title, value]) => (
          <div className="panel" key={title}>
            {title}
            <strong>{value}</strong>
          </div>
        ))}
      </div>}
      {(page==='home'||page==='history')&&<Overview {...{summary,month,site,go,download}} history={page==='history'} count={data.ledger.size} select={value=>{setMonth(value);go('items')}}/>}
      {page==='next'&&r.months<3&&<p>3か月分の棚卸しがそろうと、差異の発生履歴から候補を計算します。伝票ベースの順番は「月次フォロー」を開いてください。</p>}
      {(page==='follow'||page==='fabric')&&(data.ledger.size?<Flex {...{data,marks,company,update}}/>:<div className="panel imStack"><h2>伝票を追加して点検順を作る</h2><p>棚卸しと同じ月の伝票番号・種別・商品・営業所・実績・計上の列を用意します。</p><button className="primary" onClick={()=>go('upload')}>伝票を取り込む</button></div>)}
      {(!page||report[tab])&&<div className="panel imStack">
        {!page&&<div className="imTabs">
          {Object.keys(report).filter(id=>!page||!['branches','products'].includes(id)).map((id) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                view(id)
                reset()
              }}
            >
              {report[id][0]}
            </button>
          ))}
        </div>}
        <p>{note}</p>
        {tab==='similar'&&<SwapPanel book={proposals} openLog={page?()=>go('proposals'):null} key={month+site} analysis={ranking.swaps} site={site} onOpen={id=>{view('docs');reset();setDocFilter(id)}}/>}
        {tab==='similar'&&<h3>その他の類似差異</h3>}
        {tab==='docs'&&missingDocs.length>0&&<div className="imNotice">
          <strong>追加確認　出庫一致・入庫明細なし {missingDocs.length}枚</strong>
          <p>同じ月・商品で出庫元の不足と未計上合計が一致し、入庫先の棚卸し行がありません。差異ゼロの行を省く帳票もあります。受領記録と取消の有無を確認してください。</p>
          <button type="button" className="secondary" aria-pressed={missingOnly} onClick={()=>{filterMissing(!missingOnly);search('');more(30)}}>{missingOnly?'全伝票に戻す':'追加確認だけ表示'}</button>
        </div>}
        <div className="imLine">
          <input
            aria-label="分析結果を検索"
            type="search"
            placeholder={tab==='docs'?'得意先・日付・商品・伝票で検索':'商品・拠点・伝票で絞り込む'}
            value={term}
            onChange={(e) => {
              search(e.target.value)
              more(30)
            }}
          />
          <button
            className="secondary"
            disabled={!matches.length}
            onClick={() =>
              download(
                [
                  ['基準月', '集計範囲', ...head],
                  ...matches.map((row) => [month, site || '全営業所', ...row]),
                ],
                label + '_' + month,
              )
            }
          >
            <Download size={16} />
            CSV保存（{matches.length}件）
          </button>
        </div>
        {tab==='docs'&&!!matches.length&&<Signals log={proposals.entries} key={JSON.stringify(['rank',month,site,term,missingOnly])} items={signals}/>}
        {matches.length ? (
          <>
            {tab === 'docs' && (
              <div className="imResiduals">
                {matches
                  .filter(
                    (row) => row[12] === '不明' || row[13] === '不明' || Number(row[12]) || Number(row[13]),
                  )
                  .slice(0, 3)
                  .map((row) => (
                    <p key={JSON.stringify(row.slice(0, 8))}>
                      <strong>
                        {row[1]}　{row[3]}
                      </strong>
                      <span>
                        {row[4]}の残差 {row[12]}
                        {row[12] === '不明' ? '' : row[14]}
                      </span>
                      {row[7] && (
                        <span>{row[7] + 'の残差 ' + row[13] + (row[13] === '不明' ? '' : row[14])}</span>
                      )}
                    </p>
                  ))}
              </div>
            )}
            <Grid rows={[head, ...matches.slice(0, limit)]} />
          </>
        ) : (
          <p className="imEmpty">
            {!term && tab === 'docs' && !data.ledger.size
              ? '伝票を追加すると、同じ月・拠点・商品の棚卸し数量と照合できます。'
              : tab==='similar' ? 'ほかの類似差異はこの条件では見つかりませんでした。'
              : !term && tab === 'next' && r.months < 3
                ? '対象の履歴は' + r.months + 'か月です。3か月分以上で点検候補が表示されます。'
                : '該当する明細がありません。対象月と営業所を確認してください。'}
          </p>
        )}
        {tab === 'docs' && <ReviewPanel key={JSON.stringify(['review',month,site,term,missingOnly])} {...{all,marks,update,month,follow,keep}} rows={signals.map(x=>x.doc)}/>}
        {matches.length > limit && (
          <button className="link" onClick={() => more(limit + 50)}>
            続きを表示
          </button>
        )}
      </div>}
    </section>
  )
}
export function Importer({seed,save,names,status,openCompany}) {
  const monthly=seed.monthly
  const [page,setPage]=useState(location.hash==='#import'?'upload':'home')
  const [started,start]=useState(Boolean(monthly||seed.data||seed.instance>1||location.hash==='#import'||names.length))
  const [keep,persist]=useState(!seed.disabled)
  const [data, setData] = useState(()=>seed.data||(monthly?sampleData():emptyData())),
    [book, setBook] = useState(null),
    [allProfiles, setProfiles] = useState(load)
  const [marks, setMarks] = useState(()=>seed.marks||new Map())
  const [company, selectCompany] = useState(seed.company)
  const local=data.source==='local'
  const [proposals,setProposals]=useState(()=>seed.proposals||new Map())
  const team=useTeam()
  const proposalHistory={team:server&&local?team:null,log:proposals,temporary:!local||!keep,async save(next){
    if(local&&keep&&!await save(company,{data,marks,proposals:next}))return false
    setProposals(next)
    return true
  }}
  const workspace=local && data.inventory.size>0
  function go(id){
    confirm(false);warn('');tell('')
    setPage(id);window.scrollTo(0,0)
  }
  async function applyMarks(next){
    if(local&&keep&&!await save(company,{data,marks:next,proposals}))return
    setMarks(next)
  }
  function update(next){void applyMarks(next);return local&&keep?'保存結果は画面上部で確認できます。':undefined}
  function changeCompany(v){
    if(v===':new:'){openCompany(undefined,true,true);return}
    openCompany(v)
  }
  const [adding, createCompany] = useState(Boolean(seed.adding))
  const [draft, rename] = useState('')
  const [guided, guide] = useState(monthly)
  const companies = Array.from(new Set([...names,...allProfiles.map((p) => p.company)].filter(Boolean)))
  if (company && !companies.includes(company)) companies.push(company)
  const profiles = allProfiles.filter((p) => (p.company || '') === company)
  function switchTo(value) {
    if(names.includes(value))return openCompany(value)
    setMarks(new Map())
    setProposals(new Map())
    setData(emptyData())
    selectCompany(value)
    createCompany(false)
    rename('')
    warn('')
    tell('')
    confirm(false)
  }
  function tutorial(scenario) {
    createCompany(false)
    let next = emptyData()
    try {
      for (const k of ['inventory', 'ledger']) {
        const b = textBook(scenario?.[k] ?? examples[k], '合成データ'),
          rows = b.sheet(),
          cfg = detect(headerAt(rows, 0))
        if (k === 'inventory' && scenario?.method) cfg.method = scenario.method
        next = merge(next, convert(rows, 0, cfg, b, next), false)
      }
      update(new Map())
      setProposals(new Map())
      setData(next)
      rev((n) => n + 1)
      guide(true)
      warn('')
      tell(scenario?.note ?? '福岡 −11個、大阪 ＋11個。伝票照合で T72012 の両側を確認してください。')
    } catch (e) {
      warn(e.message)
    }
  }
  const [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [message, tell] = useState(''),
    [clear, confirm] = useState(false)
  const file = useRef()
  const [version, rev] = useState(0)
  const filled = Object.keys(kinds).some((k) => data[k].size)
  function store(next) {
    try {
      const updated = [
        ...allProfiles.filter((p) => (p.company || '') !== company),
        ...next.map((p) => ({ ...p, company })),
      ]
      localStorage.setItem(storage, JSON.stringify(updated))
      setProfiles(updated)
    } catch {
      throw Error('設定を保存できません。保存のチェックを外すと分析できます。')
    }
  }
  async function open(title, parse) {
    if(adding){warn('仮名を入力して「この会社で開始」を押すか、会社の追加を閉じてください。');return}
    setBusy(true)
    warn('')
    tell('')
    confirm(false)
    try {
      setBook({ ...(await parse()), title })
      window.scrollTo(0,0)
    } catch (e) {
      warn(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function commit(next,batch,replaced) {
    if(next.source==='local'&&keep&&!local&&names.includes(company)){
      window.alert('この会社には保存済みの明細があります。履歴を開いてから追加するか、別の会社を選んでください。');setBook(null);return
    }
    const valid=replaced?new Map():marks
    let latest=''
    for(const row of next.inventory.values())if(row.month>latest)latest=row.month
    const prior=local&&next.source==='local'?proposals:new Map()
    const log=latest?register(prior,shelfReview(next,latest).notices.values(),latest):prior
    if(next.source==='local'&&keep&&!await save(company,{data:next,marks:valid,proposals:log}))return
    setProposals(log)
    if(next.source==='local'){
      history.replaceState(null,'',location.pathname+location.search)
      setPage('home')
    }
    setMarks(valid)
    guide(false)
    rev((n) => n + 1)
    setData(next)
    setBook(null)
    tell(kinds[batch.role] + 'を' + batch.table.size.toLocaleString() + '件取り込みました。')
    window.scrollTo(0, 0)
  }
  function choose(f) {
    if (data.source === 'example') {
      warn('見本をクリアしてからファイルを選んでください。')
      return
    }
    if (f && !busy) open(f.name, () => readBook(f))
  }
  if(!started)return <Welcome start={()=>start(true)}/>
  const form=(
    <div className="imRoot imStack">
      {filled&&<div className="imSafe">
        <ShieldCheck size={20} />
        {data.source === 'example'
          ? '見本を分析中。自社の履歴には保存しません。「自社データに戻る」からご自身の帳票を開けます。'
          : <span>{server?'Fabricへの送信は手動です。':'集計は端末内で行います。'}{keep?'同じブラウザに自動保存。共用端末では保存をオフにしてください。':'この画面のみ。再読み込みで明細と判定は消えます。'}</span>}
      </div>}
      {!filled&&!book&&<section className="panel igIntro">
        <h2>自社データの取り込み</h2>
        <label className="imCheck"><input type="checkbox" checked={keep} disabled={seed.disabled} onChange={e=>persist(e.target.checked)}/>このブラウザに毎月の明細・判定・提案履歴を自動保存する</label>
        <p>自動送信はありません。同じブラウザの利用者は履歴を読めるため、共用PCでは保存をオフにしてください。</p>
        {names.length>0&&<div className="imActions">保存した履歴を開く {names.map(n=><button key={n} className="secondary" onClick={()=>openCompany(n)}>{alias(n)}</button>)}</div>}
      </section>}
      {!local && !!data.inventory.size && !!data.ledger.size && !book && <Flex key={version} {...{data,marks,company,update}}/>}
      {!filled && !book && (
        <section className="imStack">
          <details className="wbSamples"><summary>見本で試す・6業種のCSVを入手する</summary>
          <div className="imLine">
            <div>
              <h2>初めての方へ</h2>
              <p>見本で福岡と大阪の差異を確認できます。実際の帳票を使う前にデータをクリアしてください。</p>
            </div>
            <button className="secondary" disabled={busy} onClick={() => tutorial()}>
              2拠点の照合を体験 <ArrowRight size={16} />
            </button>
          </div>
          <button className="secondary" disabled={busy} onClick={()=>tutorial(walk)}>拠点が増える月を試す <ArrowRight size={16}/></button>
          <div className="imScenarios">
            {scenarios.map((item) => (
              <button key={item.label} disabled={busy} onClick={() => tutorial(item)}>
                <span>{item.label}</span>
                {item.detail}
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
          <details className="imGuide">
            <summary>自社の帳票で始める手順・見本CSV</summary>
            <ol>
              <li>月・拠点・商品コードと数量を1行ずつ並べます。単位は同じ商品内で統一します。1ファイル5 MB・5万行までです。</li>
              <li>下の取込欄で棚卸しを開き、列と不足の符号を確認します。次に同じ月の伝票を追加し、「伝票照合」で残差を調べます。</li>
              <li>社内で許可されていれば「Fabric照合」でDAXを保存し、Power BIで実行できます。端末内だけでも分析できます。</li>
            </ol>
            <button className="secondary" onClick={sampleKit}><Download size={16} />6業種のCSVを保存</button>
            <p>架空の棚卸しと伝票を各6組、手順付きで保存します。明細の共有・同期はありません。</p>
          </details></details>
          <div className="imActions">
            <Select
              label="会社別の列設定"
              value={company}
              options={[['', names.includes('')?'自社データ（保存済み）':'共通（指定なし）'], ...companies.map((v) => [v, v])]}
              onChange={switchTo}
            />
            <button className="link" disabled={busy} onClick={() => createCompany(!adding)}>
              {adding ? '閉じる' : '＋ 会社を追加'}
            </button>
            {adding && (
              <>
                <input
                  placeholder="例　会社A（仮名）"
                  aria-label="会社の仮名"
                  maxLength={36}
                  value={draft}
                  onChange={(e) => rename(e.target.value)}
                />
                <button
                  className="secondary"
                  disabled={!draft.trim() || ['自社データ',':new:'].includes(draft.trim()) || companies.includes(draft.trim())}
                  onClick={() => switchTo(draft.trim())}
                >
                  この会社で開始
                </button>
              </>
            )}
          </div>
          {adding&&<p>会社ごとに履歴と列設定を分けます。仮名で登録してください。</p>}
        </section>
      )}
      {(book || filled) && (
        <p>
          <b>会社別の列設定　{company || '共通（指定なし）'}</b>　{local&&keep?status:""}
        </p>
      )}
      {book ? (
        <Mapping {...{ book, data, commit, profiles, store, keep }} cancel={() => setBook(null)} />
      ) : (
        <>
          {filled&&!data.inventory.size&&<p className="imNotice">棚卸し差異を追加すると分析が始まります。月・営業所・商品コードと数量をご用意ください。</p>}
          {local&&filled&&<p className="imNotice">前月までの履歴を残すには「追加する」を選びます。同じ月・同じ営業所・同じ商品の棚卸し行が重複すると取り込みを止めます。</p>}
          {filled && (
            <div className="imLine">
              <div className="imActions">
                {Object.keys(kinds).map((k) => (
                  <b key={k}>
                    {kinds[k]}　{data[k].size.toLocaleString()}件
                  </b>
                ))}
              </div>
              {clear ? (
                <div className="imActions">
                  <b>{local&&keep?alias(company)+'の全期間の保存明細・判定・端末の提案履歴を削除します。OneLake の共有履歴は残ります。':'この画面の内容を消去します。'}</b>
                  <button
                    className="secondary"
                    onClick={async () => {
                      if(team.board)await team.close()
                      if(local&&keep&&!await save(company,null))return
                      history.replaceState(null,'',location.pathname+location.search)
                      guide(false)
                      setMarks(new Map())
                      setProposals(new Map())
                      setData(emptyData())
                      confirm(false)
                      tell('取り込んだデータを消去しました。')
                      warn('')
                    }}
                  >
                    全データを消去
                  </button>
                  <button onClick={() => confirm(false)}>戻る</button>
                </div>
              ) : (
                <button onClick={() => confirm(true)}>
                  <Trash2 size={16} />
                  データをクリア
                </button>
              )}
            </div>
          )}
          <section className="panel imStack">
            {data.source!=='example'&&<Intake key={company+version} {...{data,profiles,open,busy,adding,commit}}>
            <div
              className="imDrop"
              onDrop={(e) => {
                e.preventDefault()
                if (e.dataTransfer.files.length === 1) choose(e.dataTransfer.files[0])
                else warn('ファイルは1つずつ選んでください。')
              }}
              onDragOver={(e) => e.preventDefault()}
            >
              <FileSpreadsheet size={34} />
              <div>
                <h3>ファイルから取り込む</h3>
                <p>.xlsx / CSV / TSV　1回5 MB・5万行まで。ここに1ファイルをドロップできます。</p>
              </div>
              <input
                hidden
                type="file"
                ref={file}
                accept=".xlsx,.csv,.tsv,.txt"
                aria-label="帳票ファイル"
                onChange={(e) => {
                  choose(e.target.files[0])
                  e.target.value = ''
                }}
              />
              <button className="primary" disabled={busy} onClick={() => file.current.click()}>
                <FileUp size={18} />
                {busy ? '読み込み中' : 'ファイルを選択'}
              </button>
            </div>
            </Intake>}
            {data.source!=='local'&&<details>
              <summary>別の練習用データを選ぶ</summary><div className="imActions">
              {Object.entries(exampleLabels).map(([k,l])=><button className="imChip" key={k} disabled={busy}
                onClick={()=>open('見本・'+l,()=>textBook(examples[k],'合成データ'))}>{l}</button>)}
              </div></details>}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
          </section>
          {workspace?null:data.inventory.size > 0 ? (
            <Results proposalHistory={proposalHistory} {...{marks,update,company}} key={version} data={data} guided={guided} />
          ) : (
            <div className="imSteps">
              {[
                [
                  '帳票を選ぶ',
                  '月・営業所・品番と差異数量が基本です。商品マスターを使うときは先に読み込みます。',
                ],
                [
                  '列を確認する',
                  '実棚と帳簿、過剰と不足などを判別します。固定の月や営業所を補い、次回用に設定を保存できます。',
                ],
                [
                  '差異を調べる',
                  '拠点間の過不足や頻出商品を確認できます。伝票を追加すると移動元・移動先を照合できます。',
                ],
              ].map(([title, note], i) => (
                <div className="panel" key={title}>
                  <strong>0{i + 1}</strong>
                  <h3>{title}</h3>
                  <p>{note}</p>
                </div>
              ))}
            </div>
          )}
          <details className="panel">
            <summary>入力ルールと見本ファイル</summary>
            <p>
              明細は1回5万行・100列・50万セル、Excelは対象XML展開後24
              MBまでです。同じ会社の帳票だけを追加してください。毎月「追加する」で確定すると、過去月の明細を残して集計できます。
            </p>
            <p>
              先頭30行以内に見出しがある明細表を使います。小計・結合セルを除き、計算式は値に変換し、コードは文字列で用意します。営業所と商品は同じ表記で統一してください。Excelでは非表示の行も含めます。月次履歴は種類ごとに合計10万件までです。
            </p>
            <p>
              個数・ケース・ボール・差異金額は整数です。kg・g・L・mL・mと単価は小数第3位まで。商品ごとに単位を統一してください。移動の照合には両拠点の棚卸し明細が必要です。差異がない月も履歴に含めるには数量0の行を残してください。
            </p>
            <div className="imActions">
              {Object.entries(exampleLabels).map(([k, l]) => (
                <button className="link" key={k} onClick={() => download(textBook(examples[k]).sheet(), l)}>
                  <Download size={15} />
                  {l} CSV
                </button>
              ))}
            </div>
          </details>
          {profiles.length > 0 && (
            <details className="panel">
              <summary>保存した列設定（{profiles.length}件）</summary>
              <p>
                列名のセットが一致すれば、並び順が変わっても再利用します。複数一致する場合は手動で選択します。共通の月・営業所や合算の指定は毎回確認します。
              </p>
              {profiles.map((p) => (
                <div className="imLine" key={p.name}>
                  <b>
                    {p.name} ／ {kinds[p.role]}
                  </b>
                  <button
                    onClick={() => {
                      try {
                        store(profiles.filter((x) => x !== p))
                      } catch (e) {
                        warn(e.message)
                      }
                    }}
                  >
                    設定を削除
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </div>
  )

  if(!workspace)return <div className="wbStart imStack">
    <div><div className="wbLogo">Stock<span>Lens</span></div><a href="#demo">300万明細デモ</a>
      {data.source==='example'&&<a href="#import">自社データに戻る</a>}</div>
    {form}
  </div>
  return <Frame {...{page,go,company,names,status}} locked={!!book||busy} openCompany={changeCompany} saved={keep}>
    {page==='upload'?form:<div className="imRoot imStack">
      {message&&<p role="status">{message}</p>}
      <Results proposalHistory={proposalHistory} key={version} {...{data,marks,update,company,page,go,keep}}/>
    </div>}
  </Frame>
}
