import Papa from 'papaparse'
import { unzipSync } from 'fflate'

const utf8 = new TextDecoder('utf-8', { fatal: true })
const fail = (message) => {
  throw new Error(message)
}
const many = '表が大きすぎます。月別に分割してください（5 MB・5万行・100列・50万セルまで）。'
export const invalidCell = Symbol('formula')
export function textBook(text, encoding = '貼り付け') {
  if (!text.trim() || text.includes('\0'))
    fail('空の表か、非対応の形式です。CSVまたは.xlsxで保存してください。')
  let count = 0
  const rows = []
  const delimiter = text.split(/\r?\n/, 10).some((line) => line.includes('\t')) ? '\t' : ''
  Papa.parse(text.replace(/^\uFEFF/, ''), {
    delimiter,
    delimitersToGuess: [',', ';', '\t'],
    skipEmptyLines: false,
    step({ data, errors, meta }, parser) {
      if (errors.some((e) => e.type === 'Quotes'))
        fail('引用符の対応を確認してください。明細 ' + (rows.length + 1) + ' 行目付近です。')
      if (!count && meta.cursor === text.length && !text.includes('\n') && !text.includes('\r'))
        fail('見出しと明細を含めてください。')
      count += data.length
      if (data.length > 100 || count > 500000 || rows.length > 50030) {
        parser.abort()
        fail(many)
      }
      rows.push(data)
    },
  })
  return { names: ['表1'], encoding, sheet: () => rows }
}

function workbook(bytes) {
  let total = 0
  const files = unzipSync(bytes, {
    filter(f) {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook.xml.rels|sharedStrings.xml|styles.xml|worksheets\/sheet\d+\.xml)$/.test(
          f.name,
        )
      )
        return false
      total += f.originalSize
      if (total > 24 * 1024 * 1024)
        fail('Excelの展開後の表が24 MBを超えます。対象シートをCSVで保存してください。')
      return true
    },
  })
  function xml(path) {
    if (!Object.hasOwn(files, path)) fail('Excelの表を読めません。通常の.xlsx形式で保存してください。')
    const text = utf8.decode(files[path])
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) fail('外部参照のあるXMLには対応していません。')
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.querySelector('parsererror')) fail('Excel内部の表が破損しています。')
    return doc
  }
  const doc = xml('xl/workbook.xml')
  const epoch1904 = /^(true|1)$/.test(doc.querySelector('workbookPr')?.getAttribute('date1904'))
  const rel = new Map(
    Array.from(xml('xl/_rels/workbook.xml.rels').querySelectorAll('Relationship'), (x) => [
      x.getAttribute('Id'),
      x.getAttribute('Target')?.replace(/^\/?xl\//, ''),
    ]),
  )
  const sheets = Array.from(doc.querySelectorAll('sheet'), (s) => ({
    name: s.getAttribute('name'),
    path: rel.get(s.getAttribute('r:id')),
    state: s.getAttribute('state'),
  })).filter((s) => /^worksheets\/sheet\d+\.xml$/.test(s.path) && (!s.state || s.state === 'visible'))
  if (!sheets.length) fail('読み取れるシートがありません。')
  const strings = files['xl/sharedStrings.xml']
    ? Array.from(xml('xl/sharedStrings.xml').querySelectorAll('si'), (v) => v.textContent)
    : []
  const styles = files['xl/styles.xml'] ? xml('xl/styles.xml') : null
  const formats = new Map(
    Array.from(styles?.querySelectorAll('numFmt') || [], (x) => [
      x.getAttribute('numFmtId'),
      x.getAttribute('formatCode'),
    ]),
  )
  const masks = Array.from(styles?.querySelectorAll('cellXfs > xf') || [], (x) =>
    formats.get(x.getAttribute('numFmtId')),
  )
  function sheet(i) {
    const table = xml('xl/' + sheets[i].path)
    const rows = []
    let n = 0
    for (const row of table.querySelectorAll('sheetData > row')) {
      const r = Number(row.getAttribute('r') || rows.length + 1) - 1
      if (r < 0 || !Number.isInteger(r) || r > 50029) fail(many)
      const cells = []
      for (const cell of row.children) {
        if (cell.localName !== 'c') continue
        const t = cell.getAttribute('t')
        const v = cell.querySelector('v')?.textContent ?? ''
        const isFormula = cell.querySelector('f') || t === 'e'
        if (!isFormula && t !== 'inlineStr' && !v) continue
        const col = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
        const j = col ? [...col].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length
        if (j > 99 || ++n > 500000) fail(many)
        const mask = masks[cell.getAttribute('s')]
        cells[j] = isFormula
          ? invalidCell
          : t === 's'
            ? (strings[Number(v)] ?? invalidCell)
            : t === 'inlineStr'
              ? (cell.querySelector('is')?.textContent ?? '')
              : /^0{2,32}$/.test(mask) && /^\d+$/.test(v)
                ? v.padStart(mask.length, '0')
                : v
      }
      rows[r] = cells
    }
    return Array.from(rows, (r) => r || [])
  }
  return { names: sheets.map((s) => s.name), encoding: 'Excel', sheet, epoch1904, excel: true }
}
export async function readBook(file) {
  if (file.size > 5 * 1024 * 1024) fail(many)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (/\.xlsx$/i.test(file.name)) {
    try {
      return workbook(bytes)
    } catch (e) {
      if (e.message.startsWith('Excel') || e.message.includes('シート')) throw e
      fail('Excelを開けません。暗号化を解除した通常の.xlsx、またはCSVで試してください。')
    }
  }
  if (!/\.(csv|tsv|txt)$/i.test(file.name))
    fail('対応形式は .xlsx、.csv、.tsv、.txt です。旧式の.xlsは.xlsxに保存し直してください。')
  let text,
    encoding = 'UTF-8'
  try {
    text = utf8.decode(bytes)
  } catch {
    try {
      encoding = 'Shift_JIS'
      text = new TextDecoder('shift_jis', { fatal: true }).decode(bytes)
    } catch {
      fail('文字コードを判別できません。UTF-8で保存してください。')
    }
  }
  return textBook(text, encoding)
}
export function toCSV(rows) {
  return (
    '\uFEFF' +
    Papa.unparse(
      rows.map((row) =>
        row.map((v) => (typeof v === 'string' && /^\s*[=+\-@＝＋－＠\t\r]/.test(v) ? "'" + v : v)),
      ),
      { quotes: true },
    )
  )
}
