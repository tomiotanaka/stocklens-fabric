import {zipSync,strToU8} from 'fflate'
import {exampleFor,kindsGuide} from './intake.js'

// Only fixed, bundled examples are written. No imported values or formulas.
export function exampleWorkbook(role,method){
  const {rows}=exampleFor(role,method)
  const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg='http://schemas.openxmlformats.org/package/2006'
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const link=(id,type,target)=>'<Relationship Id="rId'+id+'" Type="'+office+'/'+type+'" Target="'+target+'"/>'
  const rels=body=>'<Relationships xmlns="'+pkg+'/relationships">'+body+'</Relationships>'
  const files={
    '[Content_Types].xml':'<Types xmlns="'+pkg+'/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/></Types>',
    '_rels/.rels':rels(link(1,'officeDocument','xl/workbook.xml')),
    'xl/_rels/workbook.xml.rels':rels(link(1,'worksheet','worksheets/sheet1.xml')+link(2,'styles','styles.xml')),
    'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+office+'"><sheets><sheet name="見本・'+kindsGuide[role][0]+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/styles.xml':'<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF163A67"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  }
  const cells=rows.map((row,i)=>'<row r="'+(i+1)+'" ht="23" customHeight="1">'+row.map((v,j)=>{
    const code=['商品コード','得意先コード'].includes(rows[0][j])
    const numeric=i&&!code&&/^-?[0-9]+$/.test(v)
    const ref=String.fromCharCode(65+j)+(i+1)
    return '<c r="'+ref+'" s="'+(!i?1:code?2:0)+'" '+(numeric?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t>'+v+'</t></is>')+'</c>'
  }).join('')+'</row>').join('')
  files['xl/worksheets/sheet1.xml']='<worksheet xmlns="'+main+'"><cols><col min="1" max="'+rows[0].length+'" width="19" customWidth="1"/></cols><sheetData>'+cells+'</sheetData></worksheet>'
  return zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])))
}
