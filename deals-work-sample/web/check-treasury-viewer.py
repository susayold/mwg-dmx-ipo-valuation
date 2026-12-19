#!/usr/bin/env python3
"""Check the saved treasury viewer dataset against the protected companion XLSX."""
from base64 import b64decode, b64encode
from copy import deepcopy
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from gzip import compress, decompress
from hashlib import sha256
from io import BytesIO
import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile


NAME = 'DMX_Treasury_Stress.xlsx'
SHA = 'e983c8e6d24abd4977343ebe105a9f3943149f98a0cd8ffcc06c2f6f8ec009f9'
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
RID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
PAYLOAD = re.compile(r'(<script id="treasury-data" type="application/octet-stream">)([^<]*)(</script>)')


def need(ok, reason):
    if not ok: raise ValueError(reason)


def cached(c, shared):
    value = c.findtext(NS+'v')
    kind = c.get('t','n')
    if kind == 'inlineStr': return ''.join(t.text or '' for t in c.iter(NS+'t'))
    if value is None: return None
    if kind == 's': return shared[int(value)]
    if kind == 'str': return value
    if kind == 'b': return value == '1'
    need(kind == 'n', f'unsupported cached cell type {kind} at {c.get("r")}')
    value = Decimal(value)
    need(value.is_finite(), 'nonfinite cached value')
    return value


def display(value, fmt):
    if value is None: return ''
    if isinstance(value, bool): return str(value).upper()
    if isinstance(value, str): return value
    if fmt == 'd mmm yyyy':
        d = date(1899,12,30) + timedelta(days=int(value))
        return f'{d.day} {MONTHS[d.month-1]} {d.year}'
    if fmt == 'General': return format(value, 'f')
    spec = {'0': (0,False,False), '#,##0;(#,##0);0': (0,True,False),
            '#,##0.000;(#,##0.000);0.000': (3,True,False),
            '0.00%;(0.00%);0.00%': (2,False,True)}
    need(fmt in spec, f'unsupported treasury number format: {fmt}')
    places, group, percent = spec[fmt]
    n = (abs(value)*(100 if percent else 1)).quantize(Decimal(10)**-places,rounding=ROUND_HALF_UP)
    s = format(n, f'{"," if group else ""}.{places}f') + ('%' if percent else '')
    return ('-'+s if fmt == '0' else f'({s})') if value < 0 else s


def color(node):
    if node is None: return ''
    raw = node.get('rgb','')
    return '#'+raw[-6:] if re.fullmatch(r'[\dA-Fa-f]{8}',raw) else ''


def fill_style(fill):
    t=fill.find(NS+'patternFill')
    if t is None or t.get('patternType')!='solid':return ''
    return color(t.find(NS+'fgColor')) or color(t.find(NS+'bgColor'))


def offset(addr):
    m=re.fullmatch(r'([A-F])(\d+)',addr)
    need(m, f'cell outside fixed two-sheet viewer rectangle: {addr}')
    return int(m[2]),ord(m[1])-ord('A')


def extract(data):
    need(sha256(data).hexdigest()==SHA,'protected treasury workbook SHA-256 differs')
    with ZipFile(BytesIO(data)) as z:
        xml=lambda p:ET.fromstring(z.read(p))
        shared=[''.join(t.text or '' for t in s.iter(NS+'t')) for s in xml('xl/sharedStrings.xml').findall(NS+'si')]
        styles=xml('xl/styles.xml')
        normal,diffs,fonts,fills,borders=[styles.find(NS+k) for k in ('cellXfs','dxfs','fonts','fills','borders')]
        fmts={0:'General',1:'0',**{int(x.get('numFmtId')):x.get('formatCode') for x in styles.findall(f'{NS}numFmts/{NS}numFmt')}}
        names=[s.get('name') for s in xml('xl/workbook.xml').findall(f'{NS}sheets/{NS}sheet')]
        need(names==['Treasury Stress','Filed Inputs'],'treasury worksheet identities changed')
        result=[]
        for index,name in enumerate(names,1):
            doc=xml(f'xl/worksheets/sheet{index}.xml')
            need(not doc.findall(f'{NS}mergeCells/{NS}mergeCell'),'treasury snapshot has unsupported merged cells')
            values={}
            for c in doc.iter(NS+'c'):
                key=c.get('r');values[key]=(cached(c,shared),c.findtext(NS+'f'),int(c.get('s','0')))
            links={}
            if index==2:
                native=xml('xl/worksheets/_rels/sheet2.xml.rels')
                targets={r.get('Id'):r.get('Target') for r in native}
                for c in doc.findall(f'{NS}hyperlinks/{NS}hyperlink'):
                    target=targets[c.get(RID)]; parts=urlsplit(target)
                    need(parts.scheme=='https' and parts.hostname=='cdnv2-tmdt.dmx.vn','unexpected source URL')
                    links[c.get('ref')]=target
            rules={}
            for block in doc.findall(NS+'conditionalFormatting'):
                left,right=block.get('sqref').split(':')
                need(left==right,'unsupported multi-cell style rule')
                for rule in block:
                    cond=rule.findtext(NS+'formula') or ''
                    m=re.fullmatch(r'\$([A-F])\$(\d+)(=|<>)"([^"]+)"',cond)
                    need(m,'unsupported conditional formatting '+cond)
                    equal=values[m[1]+m[2]][0]==m[4]
                    if equal==(m[3]=='='):
                        rules[left]=diffs[int(rule.get('dxfId'))];break
            def style(key, xf, value):
                s=normal[xf]; font=fonts[int(s.get('fontId','0'))]; fill=fill_style(fills[int(s.get('fillId','0'))]);
                border=borders[int(s.get('borderId','0'))]
                a=s.find(NS+'alignment')
                align=(a.get('horizontal','') if a is not None else '') or ('right' if isinstance(value,Decimal) else '')
                d=rules.get(key); new_font=d.find(NS+'font') if d is not None else None
                new_fill=d.find(NS+'fill') if d is not None else None
                font_rgb=color(font.find(NS+'color')); bold=font.find(NS+'b') is not None
                if new_font is not None: font_rgb=color(new_font.find(NS+'color')) or font_rgb;bold=bold or new_font.find(NS+'b') is not None
                if new_fill is not None: fill=fill_style(new_fill) or fill
                size=font.find(NS+'sz')
                def edge(k):
                    el=border.find(NS+k)
                    return color(el.find(NS+'color')) if el is not None and el.get('style')=='thin' else ''
                return [fill,font_rgb,bold,font.find(NS+'i') is not None,align,float(size.get('val','10')) if size is not None else 10,edge('top'),edge('bottom')]
            cols=[]
            for col in doc.findall(f'{NS}cols/{NS}col'):
                need(col.get('min')==col.get('max'),'unexpected grouped columns')
                cols.append([chr(64+int(col.get('min'))),round(float(col.get('width'))*7+7)])
            need([x[0] for x in cols]==list('ABCDEF'),'treasury viewer columns differ')
            heights={r.get('r'):float(r.get('ht','15')) for r in doc.findall(f'{NS}sheetData/{NS}row')}
            rows=[]
            for r in range(1,max(int(k) for k in heights)+1):
                cells=[]
                for col,_ in cols:
                    addr=f'{col}{r}';offset(addr)
                    value,f,xf=values.get(addr,(None,None,0))
                    fmt=fmts[int(normal[xf].get('numFmtId','0'))]
                    cells.append([addr,display(value,fmt),'='+f if f else '',style(addr,xf,value),1,1,links.get(addr,'')])
                rows.append([r,cells,round(heights.get(str(r),15)*4/3)])
            result.append({'name':name,'cols':cols,'rows':rows})
    return {'file':NAME,'sha256':SHA,'sheets':result}


def encoded(content):
    blob=json.dumps(content,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    return b64encode(compress(blob,mtime=0)).decode('ascii')


def verify(html, expected):
    packets=list(PAYLOAD.finditer(html))
    need(len(packets)==1,'expected one treasury display payload and no duplicated XLSX')
    payload_ids=re.findall(r'<script id="([\w-]+)" type="application/octet-stream">',html)
    need(sorted(payload_ids)==['book','data','treasury-data'],'treasury XLSX must not be embedded twice')
    found=json.loads(decompress(b64decode(packets[0][2].strip(),validate=True)))
    need(found==expected,'treasury snapshot values, formulas, styles or provenance differ')
    need(f'name="treasury-workbook-sha256" content="{SHA}"' in html,'treasury digest metadata missing')
    need(f'href="../{NAME}" download' in html,'treasury download must use local canonical XLSX')
    need('id="treasury-mode"' in html and 'id="evidence-mode"' in html,'workbook presentation modes not identified')
    expected_defaults={0:{'C5':'HOLD','C9':'30','C10':'50.00%','C11':'35.00%','F5':'30 Oct 2026','F6':'331.058','F7':'7,502.210','F8':'33.53%','C29':'331,057,535,528'},1:{'C6':'30 Sep 2026','C9':'22,380,763,555,101'}}
    for i,checks in expected_defaults.items():
        cells={c[0]:c for _,row,_ in found['sheets'][i]['rows'] for c in row}
        for addr,v in checks.items(): need(cells[addr][1]==v,f'opening display mismatch at {addr}')
        if i==0:
            need(cells['C29'][2].startswith('=IF('),'C29 native formula not visible')
            need(cells['C11'][3][:2]==['#FFF0C9','#0000C0'],'editable-in-Excel style not carried')
            need(cells['F6'][3][0]=='#E1F2E9','saved positive scenario highlight not carried')
    return found


def self_test(html, expected):
    tests=((0,'F5',1,'29 Nov 2026'),(0,'F6',1,'0.000'),(0,'C29',2,'=0'),
           (0,'C11',3,['', '',False,False,'',10,'','']),
           (1,'E9',6,'https://cdnv2-tmdt.dmx.vn/example.pdf#page=24'))
    for target,addr,field,replacement in tests:
        altered=deepcopy(expected)
        cell=next(c for _,row,_ in altered['sheets'][target]['rows'] for c in row if c[0]==addr)
        cell[field]=replacement
        edited=PAYLOAD.sub(lambda m:m[1]+encoded(altered)+m[3],html,count=1)
        try: verify(edited,expected)
        except ValueError as e: need(str(e)=='treasury snapshot values, formulas, styles or provenance differ',str(e))
        else: raise ValueError('negative self-test passed for '+addr)
    second_book=html.replace('</main>','</main><script id="extra-book" type="application/octet-stream">AA==</script>',1)
    try: verify(second_book,expected)
    except ValueError as e: need(str(e)=='treasury XLSX must not be embedded twice',str(e))
    else: raise ValueError('negative self-test allowed a second workbook binary')
    return len(tests)+1


def main():
    web=Path(__file__).resolve().parent
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--xlsx',type=Path,default=web.parent/NAME)
    p.add_argument('--viewer',type=Path,default=web/'dmx-workbook.html')
    p.add_argument('--emit',action='store_true',help='write snapshot base64 to stdout only')
    p.add_argument('--self-test',action='store_true')
    a=p.parse_args()
    expected=extract(a.xlsx.read_bytes())
    if a.emit:
        print(encoded(expected));return
    html=a.viewer.read_text(encoding='utf-8')
    good=verify(html,expected)
    total=sum(1 for s in good['sheets'] for _,row,_ in s['rows'] for c in row if c[1] or c[2])
    n=self_test(html,expected) if a.self_test else 0
    print(f'PASS: 2 protected treasury sheets, {total} nonblank or formula cells, exact display/style/formula parity, {n} negative controls.')


if __name__=='__main__':main()
