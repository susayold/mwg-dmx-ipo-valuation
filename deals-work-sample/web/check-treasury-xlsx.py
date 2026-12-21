#!/usr/bin/env python3
"""Verify the DMX treasury release XLSX. Python standard library only; no recalc."""

from decimal import Decimal
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import argparse


MAIN = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
FILENAME = 'DMX_Treasury_Stress.xlsx'
EXPECTED = 'e983c8e6d24abd4977343ebe105a9f3943149f98a0cd8ffcc06c2f6f8ec009f9'
SIGNED = ('5359013211593', '22380763555101', '21722445840700')
PDF = 'https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf'


def need(ok, problem):
    if not ok:
        raise ValueError(problem)


class Download(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.targets = []
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == 'a' and 'download' in fields:
            self.targets.append(fields.get('href'))


def validate(workbook, web):
    need(sha256(workbook.read_bytes()).hexdigest() == EXPECTED, 'downloaded XLSX checksum differs')
    link = '../' + FILENAME
    need(link in Download((web / 'dmx-treasury-stress.html').read_text()).targets,
         'web page missing downloadable local XLSX link')
    need(f']({FILENAME})' in (web.parent / 'README.md').read_text(), 'case README missing local XLSX link')
    need((web / link).is_file(), 'relative XLSX download target is absent from this checkout')
    with ZipFile(workbook) as package:
        need(package.testzip() is None, 'invalid XLSX container')
        need(not any('externalLink' in n or 'vbaProject' in n for n in package.namelist()),
             'unexpected external workbook dependency or macro')
        xml = lambda part: ET.fromstring(package.read(part))
        outer = xml('xl/workbook.xml')
        calc = outer.find(MAIN + 'calcPr')
        need(calc is not None and calc.get('calcMode') in {'auto', 'autoNoTable'}, 'Excel calculation not automatic')
        tabs = outer.findall(f'{MAIN}sheets/{MAIN}sheet')
        need([tab.get('name') for tab in tabs] == ['Treasury Stress', 'Filed Inputs'], 'incorrect worksheet order')
        main = xml('xl/worksheets/sheet1.xml')
        src = xml('xl/worksheets/sheet2.xml')
        rels = xml('xl/worksheets/_rels/sheet2.xml.rels')
        records = {r.get('Id'): r.get('Target') for r in rels}
        links = {h.get('ref'): records[h.get(REL + 'id')] for h in src.findall(f'.//{MAIN}hyperlink')}
        need(links == {f'E{r}': f'{PDF}#page={p}' for r, p in [(8,5),(9,25),(10,7)]}, 'signed source links differ')
        filed_lock = src.find(MAIN + 'sheetProtection')
        need(filed_lock is not None and filed_lock.get('sheet') == '1', 'filed source inputs are not locked')
        model_lock = main.find(MAIN + 'sheetProtection')
        need(model_lock is not None and model_lock.get('sheet') == '1' and not model_lock.get('password'),
             'formula protection missing or not removable without a password')
        need(model_lock.get('selectLockedCells') == model_lock.get('selectUnlockedCells') == '0',
             'worksheet selections are disabled')
        styles = xml('xl/styles.xml').find(MAIN + 'cellXfs')
        need(styles is not None, 'workbook cell styles missing')
        unlocked = set()
        for cell in main.iter(MAIN + 'c'):
            style = styles[int(cell.get('s','0'))]
            setting = style.find(MAIN + 'protection')
            if style.get('applyProtection') == '1' and setting is not None and setting.get('locked') == '0':
                unlocked.add(cell.get('r'))
        need(unlocked == {'C9','C10','C11','C12'}, 'editable cells differ from C9:C12')
        rules = main.findall(f'.//{MAIN}dataValidation')
        need({x.get('sqref'): x.get('type') for x in rules} == {'C9':'list','C10':'decimal','C11':'decimal','C12':'decimal'}, 'scenario validation rules differ')
        shared = []
        if 'xl/sharedStrings.xml' in package.namelist():
            shared = [''.join(t.text or '' for t in node.findall(f'.//{MAIN}t'))
                      for node in xml('xl/sharedStrings.xml').findall(MAIN + 'si')]

    def read(sheet, addr):
        cell = sheet.find(f'.//{MAIN}c[@r="{addr}"]')
        need(cell is not None and cell.get('t') != 'e', f'{addr} missing or contains an Excel error')
        value = cell.findtext(MAIN + 'v')
        return (shared[int(value)] if cell.get('t') == 's' else value), cell.findtext(MAIN + 'f')

    need(tuple(read(src,f'C{r}')[0] for r in (8,9,10)) == SIGNED, 'filed VND amounts differ')
    for a, expected in {'C9':30,'C10':'0.5','C11':'0.35','C12':2000}.items():
        value, formula = read(main,a)
        need(formula is None and Decimal(value) == Decimal(expected), f'{a} is not the expected editable input')
    need(read(main,'C5')[0] == 'HOLD', 'valuation freeze removed')
    need(read(main,'C7')[0] == 'Ready', 'opening scenario is not valid')
    cash, dep, debt = map(int,SIGNED)
    due = (debt*5000+9999)//10000
    floor = 2000*10**9
    minimum = max(0,due+floor-cash)
    headroom = cash + dep*3500//10000 - due - floor
    threshold = Decimal((minimum*10000 + dep - 1)//dep)/10000
    for a, expected in {'C29':headroom,'C31':minimum,'C34':threshold}.items():
        value, formula = read(main,a)
        need(bool(formula) and Decimal(value) == expected, f'{a} missing live formula or correct opening cache')
    print('PASS: local download links, XLSX checksum, source protection, native validation, filed inputs and opening caches.')


if __name__ == '__main__':
    web = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--xlsx', type=Path, default=web.parent / FILENAME, help='optionally check a downloaded copy')
    args = parser.parse_args()
    validate(args.xlsx, web)
