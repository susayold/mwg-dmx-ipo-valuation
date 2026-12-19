#!/usr/bin/env python3
"""Offline regression for the DMX draft's exact Excel viewer and liquidity links.

Python 3.10+ stdlib only. From the repository root:
    python3 deals-work-sample/web/check-workbook-viewer.py --self-test

The embedded workbook must be byte-identical to the pinned, separately checked
draft XLSX. The web payload must show every in-scope stored value at its workbook
display precision and carry every native formula verbatim. This does not
recalculate Excel or check the preceding, separately published Pages snapshot.
"""
from __future__ import annotations

import argparse
from base64 import b64decode, b64encode
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from gzip import compress, decompress
from hashlib import sha256
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile


EXPECTED_SHA = "ea406f90cd3ea66e992677d31e41ed041f35e1a1d73875ed3eddb9f4448442a1"
EXPECTED_SHEETS = (
    "Review", "IPO Bridge", "Cash and Debt", "Cash Conversion", "Peer Screen", "Sources", "Checks",
)
NOTE5 = (
    "https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/"
    "82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=25"
)
# Only the known, non-data navigation gutter markers are omitted by the viewer.
GUTTERS = {
    "Review": {7, 14, 19}, "IPO Bridge": {7, 13, 18, 25}, "Cash and Debt": {7, 20, 34, 38},
    "Cash Conversion": {7, 26}, "Peer Screen": {7, 20}, "Sources": {6, 57}, "Checks": {7, 22},
}
WALKTHROUGH = {
    ("IPO Bridge", "C16"), ("IPO Bridge", "C21"), ("IPO Bridge", "C28"),
    ("Cash and Debt", "C9"), ("Cash and Debt", "C10"), ("Cash and Debt", "C11"),
    ("Cash Conversion", "C14"),
}
FORMATS = {
    "General": (None, False, False, None),
    "#,##0;(#,##0);\"-\"": (0, True, False, "–"),
    "#,##0.000;(#,##0.000);\"-\"": (3, True, False, "–"),
    "#,##0.000000;(#,##0.000000);0.000000": (6, True, False, "0.000000"),
    "0.0%;(0.0%);0.0%": (1, False, True, "0.0%"),
}
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
ADDR = re.compile(r"([A-Z]{1,3})([1-9][0-9]*)\Z")


class GateError(Exception):
    """A blocked release, rather than an assertion disabled by Python -O."""


def need(condition, message):
    if not condition:
        raise GateError(message)


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.payloads, self.hrefs, self.resources, self.sha = {}, [], [], []
        self._key = None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "script":
            if d.get("src"):
                self.resources.append(d["src"])
            key = d.get("id")
            if key in ("data", "book"):
                need(key not in self.payloads, f"duplicate embedded script: {key}")
                need(d.get("type") == "application/octet-stream", f"invalid payload type: {key}")
                self.payloads[key] = []
                self._key = key
        if tag == "meta" and d.get("name") == "workbook-sha256":
            self.sha.append(d.get("content"))
        if tag == "a" and d.get("href"):
            self.hrefs.append(d["href"])
        if tag in ("iframe", "object", "embed"):
            self.resources.append(d.get("src") or d.get("data") or tag)
        if tag == "link" and "stylesheet" in (d.get("rel") or "").lower():
            self.resources.append(d.get("href", tag))
        if tag in ("img", "audio", "video", "source") and d.get("src"):
            url = urlsplit(d["src"])
            if url.hostname or url.scheme not in ("", "data"):
                self.resources.append(d["src"])

    def handle_endtag(self, tag):
        if tag == "script":
            self._key = None

    def handle_data(self, text):
        if self._key is not None:
            self.payloads[self._key].append(text)

    def embedded(self, key):
        need(key in self.payloads, f"missing embedded script: {key}")
        return b64decode("".join(self.payloads[key]).strip(), validate=True)


def xml_value(cell, shared):
    kind = cell.get("t", "n")
    value = cell.findtext(NS + "v")
    if kind == "inlineStr":
        return "".join(i.text or "" for i in cell.findall(".//" + NS + "t"))
    if value is None:
        return None
    if kind == "s":
        return shared[int(value)]
    if kind == "n":
        result = Decimal(value)
        need(result.is_finite(), f"nonnumeric workbook cache at {cell.get('r')}")
        return result
    if kind in ("str", "d"):
        return value
    if kind == "b":
        need(value in ("0", "1"), f"invalid Boolean cache at {cell.get('r')}")
        return value == "1"
    raise GateError(f"unsupported workbook cache type {kind} at {cell.get('r')}")


def read_workbook(source):
    with ZipFile(BytesIO(source)) as z:
        xml = lambda path: ET.fromstring(z.read(path))
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            shared = [
                "".join(t.text or "" for t in item.findall(".//" + NS + "t"))
                for item in xml("xl/sharedStrings.xml").findall(NS + "si")
            ]
        style = xml("xl/styles.xml")
        number_formats = {0: "General"}
        for item in style.findall(NS + "numFmts/" + NS + "numFmt"):
            number_formats[int(item.get("numFmtId"))] = item.get("formatCode")
        formats = [number_formats.get(int(f.get("numFmtId", "0"))) for f in style.find(NS + "cellXfs")]
        relation = {r.get("Id"): r.get("Target") for r in xml("xl/_rels/workbook.xml.rels")}
        workbook, source_links = {}, {}
        for s in xml("xl/workbook.xml").findall(NS + "sheets/" + NS + "sheet"):
            sheet = s.get("name")
            target = relation[s.attrib[RID]]
            file = target.lstrip("/") if target.startswith("/") else str(PurePosixPath("xl") / target)
            node = xml(file)
            w = {}
            for c in node.findall(NS + "sheetData/" + NS + "row/" + NS + "c"):
                addr = c.attrib["r"]
                need(addr not in w and ADDR.fullmatch(addr), f"invalid workbook address: {sheet}!{addr}")
                formula = c.find(NS + "f")
                if formula is not None:
                    need(formula.text is not None, f"unsupported blank/shared formula: {sheet}!{addr}")
                    need(c.find(NS + "v") is not None, f"formula has no saved cache: {sheet}!{addr}")
                value = xml_value(c, shared)
                if value is not None or formula is not None:
                    w[addr] = (value, "=" + formula.text if formula is not None else "",
                               formats[int(c.get("s", "0"))])
            workbook[sheet] = w
            if sheet == "Sources":
                part = PurePosixPath(file)
                rels = xml(str(part.parent / "_rels" / (part.name + ".rels")))
                by_id = {r.get("Id"): r.get("Target") for r in rels}
                source_links = {
                    a.get("ref"): by_id.get(a.get(RID))
                    for a in node.findall(NS + "hyperlinks/" + NS + "hyperlink")
                }
    return workbook, source_links


def display(value, code, where):
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    need(code in FORMATS, f"number format not covered at {where}: {code!r}")
    precision, grouping, percent, zero = FORMATS[code]
    if precision is None:
        return str(value)
    if not value:
        return zero
    size = abs(value) * (100 if percent else 1)
    rounded = size.quantize(Decimal(1).scaleb(-precision), rounding=ROUND_HALF_UP)
    text = format(rounded, f"{',' if grouping else ''}.{precision}f") + ("%" if percent else "")
    return f"({text})" if value < 0 else text


def check_ties(workbook, source_links, guide, coords):
    get = lambda sheet, cell: workbook[sheet][cell][0]
    need(get("Sources", "C22") == Decimal(8163706446700), "DMX Note 5 bond amount is stale")
    need(get("Checks", "C14") == Decimal(0), "DMX Note 5 subtotal does not tie")
    need(get("Checks", "D14") == "PASS", "DMX Note 5 status is stale")
    need("Original Note 5" in get("Checks", "E14"), "DMX Note 5 explanation is stale")
    need(all(get("Checks", f"D{n}") == "PASS" for n in range(9, 21)), "expected all 12 baseline arithmetic checks to pass")
    need(all(get("Checks", f"D{n}") == "OPEN" for n in range(23, 26)), "independent open diligence gates changed")
    need(source_links.get("E68") == NOTE5, "native Note 5 source hyperlink does not target the signed PDF page")
    need(NOTE5 in guide.hrefs, "liquidity guide lost the primary Note 5 PDF page link")
    plain, found = False, set()
    for href in guide.hrefs:
        u = urlsplit(href)
        if u.path not in ("dmx-workbook.html", "./dmx-workbook.html") or u.netloc or u.scheme:
            continue
        if not u.query:
            need(not u.fragment, "unexpected workbook landing link fragment")
            plain = True
            continue
        query = parse_qs(u.query, strict_parsing=True)
        need(set(query) == {"sheet", "cell"} and all(len(v) == 1 for v in query.values()),
             f"invalid workbook walkthrough query: {href}")
        target = query["sheet"][0], query["cell"][0]
        need(target in coords, f"walkthrough points to a missing viewer cell: {target}")
        need(not u.fragment, f"unexpected workbook walkthrough fragment: {href}")
        found.add(target)
    need(plain, "liquidity guide lost the plain draft workbook link")
    need(WALKTHROUGH <= found, f"liquidity guide lost expected sheet/cell hyperlinks: {sorted(WALKTHROUGH-found)}")
    return len(found)


def gate(xlsx, html, guide_html):
    viewer = Page(html)
    guide = Page(guide_html)
    actual_sha = sha256(xlsx).hexdigest()
    need(actual_sha == EXPECTED_SHA, f"source XLSX SHA-256 differs from audited draft: {actual_sha}")
    need(viewer.sha == [actual_sha], "viewer SHA metadata does not match exact draft XLSX")
    need(viewer.embedded("book") == xlsx, "embedded XLSX bytes do not match exact draft source")
    need(not viewer.resources and not guide.resources, f"unexpected viewer/guide runtime dependencies: {viewer.resources + guide.resources}")
    need("read-only" in html.lower(), "draft workbook viewer must be explicitly read-only")
    need("URLSearchParams(location.search)" in html, "viewer shell lost sheet/cell deep-link support")
    packet = json.loads(decompress(viewer.embedded("data")))
    need(packet.get("file") == "DMX_Post_IPO_Workpaper.xlsx", "unexpected Excel download filename")
    workbook, source_links = read_workbook(xlsx)
    need(tuple(workbook) == EXPECTED_SHEETS == tuple(s["name"] for s in packet["sheets"]),
         "viewer and workbook tab order/coverage differ")
    formulas = values = blanks = marker_count = 0
    coords = set()
    for wsheet in packet["sheets"]:
        sheet = wsheet["name"]
        raw = workbook[sheet]
        seen = set()
        for row, cells in wsheet["rows"]:
            for addr, shown, f, _style, _wide, _tall in cells:
                match = ADDR.fullmatch(addr)
                need(match and int(match[2]) == int(row) and addr not in seen, f"invalid or repeated viewer cell: {sheet}!{addr}")
                seen.add(addr)
                coords.add((sheet, addr))
                cache, expected_f, fmt = raw.get(addr, (None, "", None))
                where = f"{sheet}!{addr}"
                need(f == expected_f, f"formula parity: {where}")
                need(shown == display(cache, fmt, where), f"cached display parity: {where}: viewer={shown!r}")
                formulas += bool(f)
                values += cache is not None
                blanks += cache is None
        missing = set(raw) - seen
        sentinels = {f"A{i}" for i in GUTTERS[sheet]}
        need(missing == sentinels, f"viewer coverage: {sheet}: missing {sorted(missing)}, expected markers {sorted(sentinels)}")
        need(all(raw[a][:2] == ("x", "") for a in missing), f"changed non-data gutter marker in {sheet}")
        marker_count += len(missing)
    links = check_ties(workbook, source_links, guide, coords)
    return {"sheets": len(workbook), "native_formulas": formulas, "display_values": values,
            "display_blank_cells": blanks, "nondata_gutter_markers": marker_count,
            "walkthrough_links": links, "baseline_arithmetic_passes": 12, "diligence_gates_open": 3,
            "xlsx_sha256": actual_sha}


def alter_payload(html, callback):
    pattern = r'(<script id="data"[^>]*>)(.*?)(</script>)'
    match = re.search(pattern, html, flags=re.S)
    need(match is not None, "cannot find test payload")
    data = json.loads(decompress(Page(html).embedded("data")))
    callback(data)
    payload = b64encode(compress(json.dumps(data, ensure_ascii=False).encode(), mtime=0)).decode()
    return html[:match.start(2)] + payload + html[match.end(2):]


def modify_cell(data, sheet, addr, index, value):
    matches = [c for s in data["sheets"] if s["name"] == sheet for _, cells in s["rows"]
               for c in cells if c[0] == addr]
    need(len(matches) == 1, f"self-test could not find {sheet}!{addr}")
    matches[0][index] = value


def self_test(xlsx, html, guide):
    b = Page(html).embedded("book")
    current = b64encode(b).decode()
    wrong = b64encode(b + b"tampered").decode()
    test_inputs = [
        ("wrong download", html.replace(current, wrong, 1), guide, "embedded XLSX bytes"),
        ("wrong formula", alter_payload(html, lambda d: modify_cell(d, "IPO Bridge", "C21", 2, "=0")), guide, "formula parity"),
        ("wrong non-headline value", alter_payload(html, lambda d: modify_cell(d, "Sources", "C41", 1, "0")), guide, "cached display parity"),
        ("stale Note 5 status", alter_payload(html, lambda d: modify_cell(d, "Checks", "D14", 1, "REVIEW")), guide, "cached display parity"),
        ("wrong walkthrough cell", html, guide.replace("sheet=IPO%20Bridge&amp;cell=C21", "sheet=IPO%20Bridge&amp;cell=ZZ999", 1), "missing viewer cell"),
        ("wrong Note 5 PDF page", html, guide.replace(NOTE5, NOTE5.replace("#page=25", "#page=24"), 1), "Note 5 PDF page link"),
        ("external runtime iframe", html.replace("</main>", '<iframe src="https://example.invalid/"></iframe></main>', 1), guide, "runtime dependencies"),
    ]
    for name, viewer, other, wanted in test_inputs:
        try:
            gate(xlsx, viewer, other)
        except GateError as e:
            need(wanted in str(e), f"{name} hit unintended check: {e}")
        else:
            raise GateError(f"self-test failed to catch {name}")
    return len(test_inputs)


def main():
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--xlsx", type=Path, default=here.parent / "DMX_Post_IPO_Workpaper.xlsx")
    ap.add_argument("--viewer", type=Path, default=here / "dmx-workbook.html")
    ap.add_argument("--guide", type=Path, default=here / "dmx-ipo-liquidity.html")
    ap.add_argument("--self-test", action="store_true", help="run in-memory negative controls too")
    a = ap.parse_args()
    try:
        xlsx, html, guide = a.xlsx.read_bytes(), a.viewer.read_text(encoding="utf-8"), a.guide.read_text(encoding="utf-8")
        report = gate(xlsx, html, guide)
        if a.self_test:
            report["negative_controls_passed"] = self_test(xlsx, html, guide)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0
    except (ValueError, KeyError, OSError, GateError, ArithmeticError) as e:
        print(f"DMX WORKBOOK VIEWER GATE FAILED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
