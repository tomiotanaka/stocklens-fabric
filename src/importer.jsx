import React, { useState, useMemo, useRef } from 'react'
import { FileUp, Download, ArrowRight, ShieldCheck, FileSpreadsheet, Trash2 } from 'lucide-react'
import { textBook, readBook, toCSV } from './importFiles'
import { examples, exampleLabels } from './importSamples'
import {
  labels,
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
  profileKey,
} from './importModel'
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
function Mapping({ book, data, cancel, commit, profiles, store }) {
  const [sheet, setSheet] = useState(0)
  const content = useMemo(() => {
    try {
      return { rows: book.sheet(sheet) }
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
        <Header key={sheet} rows={content.rows} {...{ book, data, commit, profiles, store }} />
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
function Config({ rows, idx, headers, book, data, commit, profiles, store }) {
  const matching = profiles.filter((p) => p.signature === profileKey(headers))
  const initial = matching.length === 1 ? matching[0] : null
  const [cfg, set] = useState(() => ({ ...detect(headers), ...initial }))
  const [profile, choose] = useState(initial?.name || '')
  const [remember, save] = useState(false),
    [name, setName] = useState('')
  const [batch, preview] = useState(null),
    [err, alert] = useState('')
  const [append, add] = useState(true)
  const change = (values) => {
    set({ ...cfg, ...values })
    preview(null)
    alert('')
  }
  const [required, optional] = columns(cfg)
  const role = cfg.role
  const exists = data[role].size > 0
  const sample = rows
    .slice(idx + 1, idx + 4)
    .map((r) => headers.map((_, i) => (typeof r[i] === 'symbol' ? '数式・エラー' : (r[i] ?? ''))))
  function check() {
    try {
      const b = convert(rows, idx, cfg, book, data)
      merge(data, b, append)
      preview(b)
      alert('')
    } catch (e) {
      preview(null)
      alert(e.message)
    }
  }
  function accept() {
    try {
      const next = merge(data, batch, append)
      if (remember) {
        if (!name.trim() || profiles.some((p) => p.name === name.trim()))
          throw Error('未使用の設定名を入力してください。')
        store([...profiles, savedConfig(cfg, headers, name.trim())])
      }
      commit(next, batch)
    } catch (e) {
      alert(e.message)
    }
  }
  return (
    <>
      <Grid rows={[headers, ...sample]} />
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
        {role === 'inventory' ? ' 差異金額は不足を負、単価はバラ1個あたりの円で指定します。' : ''}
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
                    ['ケース', 'ケース'],
                  ]}
                  onChange={(v) => change({ base: v })}
                />
              )}
            </div>
          )
        })}
      </div>
      {role === 'inventory' && (
        <label className="imCheck">
          <input type="checkbox" checked={cfg.sum} onChange={(e) => change({ sum: e.target.checked })} />
          重複行を合算（月・営業所・商品が同じ追加訂正だけ）
        </label>
      )}
      {role === 'ledger' && (
        <p>売上・仕入・返品・移動に対応。移動では営業所に移動元を割り当て、移動先の列も選んでください。</p>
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
              先頭5件を表示。数量はバラ単位です。{batch.duplicates > 0 && '訂正行を合算しました。'}
              {exists && !append && '同じ種類の既存データはすべて置き換わります。'}
            </p>
            <Grid rows={tableRows({ ...batch, table: new Map(Array.from(batch.table).slice(0, 5)) })} />
          </div>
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
            <button className="primary" onClick={accept}>
              {exists && !append ? '置き換えて分析' : '取り込んで分析'} <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  )
}
const fmt = (n) => (n == null ? '—' : n.toLocaleString('ja-JP') + '円')
function Results({ data }) {
  const [months, sites] = useMemo(() => {
    const rows = Array.from(data.inventory.values())
    return [
      [...new Set(rows.map((r) => r.month))].sort().reverse(),
      [...new Set(rows.map((r) => r.site))].sort(),
    ]
  }, [data])
  const [month, setMonth] = useState(months[0]),
    [site, setSite] = useState(''),
    [tab, view] = useState('items'),
    [term, search] = useState(''),
    [limit, more] = useState(30)
  const r = useMemo(() => evaluate(data, month, site), [data, month, site])
  const report = useMemo(
    () => ({
      items: [
        '差異明細',
        ['営業所', '商品コード', '商品名', '差異数量', '差異金額'],
        r.current.map((x) => [x.site, x.sku, x.name, x.qty, x.amount ?? '—']),
        '選択月の訂正相殺後、数量または金額に差異が残る明細です。金額に欠損がある場合、金額指標は表示しません。',
      ],
      similar: [
        '類似差異',
        ['種類', '商品コード', '商品名', '営業所', '差異数量', '照合先・根拠'],
        r.similar,
        '同数の過不足、規格違い、ケース入数の倍数、同量の反復を抽出。相手は代表例です。候補同士は合算しないでください。',
      ],
      top: [
        site ? '拠点TOP30' : '全社TOP30',
        ['商品コード', '商品名', '発生回数', '拠点数', '発生月数'],
        r.top,
        '直近12か月のうち取込済みの' + r.months + 'か月で、差異の残る営業所と月の組数を比較します。',
      ],
      next: [
        '翌月の点検候補',
        ['商品コード', '商品名', '発生回数', '拠点数', '発生月数', '優先点'],
        r.priority,
        '3か月分以上で表示。過去12か月の発生回数に直近3か月の回数を加点した参考順位です。欠けた月の補完やFabricでの予測は行いません。',
      ],
      docs: [
        '伝票照合',
        ['判定', '伝票', '種別', '商品', '営業所', '見込', '棚卸', '移動先', '先の見込', '先の棚卸'],
        r.ledger,
        '実績と計上の差を伝票ごとに照合。返品は顧客からの返品です。移動は両拠点で一致した場合のみ数量一致。原票で原因を確かめてください。',
      ],
    }),
    [r, site],
  )
  const [label, head, values, note] = report[tab]
  const matches = useMemo(
    () =>
      term
        ? values.filter((row) =>
            row.join(' ').normalize('NFKC').toLowerCase().includes(term.normalize('NFKC').toLowerCase()),
          )
        : values,
    [term, values],
  )
  const reset = () => {
    more(30)
    search('')
  }
  return (
    <section className="imStack">
      <div className="imLine">
        <h2>取り込んだデータの分析</h2>
        <div className="imActions">
          <Select
            label="表示月"
            value={month}
            options={months.map((x) => [x, x])}
            onChange={(v) => {
              setMonth(v)
              reset()
            }}
          />
          <Select
            label="対象の営業所"
            value={site}
            options={[['', '全営業所'], ...sites.map((x) => [x, x])]}
            onChange={(v) => {
              setSite(v)
              reset()
            }}
          />
        </div>
      </div>
      <div className="imKPIs">
        {[
          ['差異のある明細', r.current.length.toLocaleString() + '件'],
          ['差引額', fmt(r.net)],
          ['絶対差異額', fmt(r.gross)],
          ['相殺で見えない額', fmt(r.hidden)],
        ].map(([title, value]) => (
          <div className="panel" key={title}>
            {title}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="panel imStack">
        <div className="imTabs">
          {Object.keys(report).map((id) => (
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
        </div>
        <p>{note}</p>
        <div className="imLine">
          <input
            aria-label="分析結果を検索"
            type="search"
            placeholder="商品・拠点・伝票で絞り込む"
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
        {matches.length ? (
          <Grid rows={[head, ...matches.slice(0, limit)]} />
        ) : (
          <p className="imEmpty">
            {!term && tab === 'docs' && !data.ledger.size
              ? '伝票を追加すると、同じ月・拠点・商品の棚卸し数量と照合できます。'
              : !term && tab === 'next' && r.months < 3
                ? '対象の履歴は' + r.months + 'か月です。3か月分以上で点検候補が表示されます。'
                : '該当する明細がありません。対象月と営業所を確認してください。'}
          </p>
        )}
        {matches.length > limit && (
          <button className="link" onClick={() => more(limit + 50)}>
            続きを表示
          </button>
        )}
      </div>
    </section>
  )
}
export function Importer() {
  const [data, setData] = useState(emptyData),
    [book, setBook] = useState(null),
    [profiles, setProfiles] = useState(load)
  const [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [message, tell] = useState(''),
    [clear, confirm] = useState(false)
  const [text, paste] = useState(''),
    [expanded, expand] = useState(false)
  const file = useRef()
  const filled = Object.keys(kinds).some((k) => data[k].size)
  function store(next) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      setProfiles(next)
    } catch {
      throw Error('設定を保存できません。保存のチェックを外すと分析できます。')
    }
  }
  async function open(title, parse) {
    setBusy(true)
    warn('')
    tell('')
    confirm(false)
    try {
      setBook({ ...(await parse()), title })
      paste('')
      expand(false)
    } catch (e) {
      warn(e.message)
    } finally {
      setBusy(false)
    }
  }
  function commit(next, batch) {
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
  return (
    <div className="imRoot imStack">
      <div className="imSafe">
        <ShieldCheck size={20} />
        {data.source === 'example'
          ? '見本を分析中。ファイルを使う前にデータをクリアしてください。'
          : '端末内だけで集計します。Fabricや外部AIには送信しません。ページの再読み込み・終了で明細は消えます。'}
      </div>
      {book ? (
        <Mapping {...{ book, data, commit, profiles, store }} cancel={() => setBook(null)} />
      ) : (
        <>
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
                  <button
                    className="secondary"
                    onClick={() => {
                      setData(emptyData())
                      confirm(false)
                      tell('取り込んだデータを消去しました。')
                      warn('')
                      paste('')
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
                <h2>{filled ? '帳票を追加・差し替え' : 'Excel・CSVから棚卸し差異を分析'}</h2>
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
            <div className="imActions">
              <button className="link" onClick={() => expand(!expanded)}>
                {expanded ? '閉じる' : '表を貼り付ける'}
              </button>
              {data.source !== 'local' && (
                <>
                  <span>見本で試す</span>
                  {Object.entries(exampleLabels).map(([k, l]) => (
                    <button
                      className="imChip"
                      disabled={busy}
                      key={k}
                      onClick={() => open('見本・' + l, () => textBook(examples[k], '合成データ'))}
                    >
                      {l}
                    </button>
                  ))}
                </>
              )}
            </div>
            {expanded && (
              <>
                <textarea
                  aria-label="表を貼り付け"
                  rows={5}
                  maxLength={500000}
                  placeholder="Excelで見出しからコピーした範囲、またはCSVを貼り付け"
                  value={text}
                  onChange={(e) => paste(e.target.value)}
                />
                <div>
                  <button
                    className="secondary"
                    disabled={!text || busy}
                    onClick={() => open('貼り付け', () => textBook(text))}
                  >
                    列を確認
                  </button>
                </div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
          </section>
          {data.inventory.size > 0 ? (
            <Results data={data} />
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
              MBまでです。取り込んだデータはこの画面だけで使用します。メニューのほかの分析画面は架空データ用です。同じ会社の帳票だけを追加してください。会社を切り替える前にデータをクリアしてください。
            </p>
            <p>
              先頭30行以内に見出しがある明細表を使います。小計・結合セルを除き、計算式は値に変換し、コードは文字列で用意します。営業所と商品は同じ表記で統一してください。Excelでは非表示の行も含めます。月次履歴は種類ごとに合計10万件までです。
            </p>
            <p>
              数量と金額は整数で、バラ単位は商品ごとに統一してください。移動の照合には両拠点の棚卸し明細が必要です。差異がない月も履歴に含めるには数量0の行を残してください。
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
}
