"""Browser acceptance tests against a staged or deployed financial application."""
import argparse
import csv, io, json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="https://susayold.github.io/mwg-dmx-ipo-valuation/")
URL = parser.parse_args().url.rstrip("/") + "/"
routes = [
 ("executive","Overview"), ("income","Income statement"), ("balance","Balance sheet"),
 ("cash","Cash flow"), ("wc","Working capital"), ("ratios","Financial ratios"),
 ("reconciliation","Reconciliation"), ("forecast","Operating outlook"),
 ("ipo","IPO analysis"), ("valuation","Valuation"), ("reports","Reports & exports")
]
out=Path("studio-screenshots");out.mkdir(exist_ok=True)
audit=[];actions=[]
version=os.environ.get("GITHUB_SHA","app")
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={"width":1440,"height":1000},device_scale_factor=1,accept_downloads=True)
    errors=[];page.on("pageerror",lambda exc:errors.append(str(exc)))
    def address(route,attempt=0):
        return URL+"?app="+version+"-"+str(attempt)+"#"+route
    for attempt in range(18):
        try:
            page.goto(address("executive",attempt),wait_until="domcontentloaded",timeout=30000)
            page.wait_for_function("document.querySelector(\u0027.page-heading h1\u0027)?.textContent === \u0027Overview\u0027",timeout=5000)
            assert abs(float(page.locator('[data-kpi="Net revenue"]').inner_text().replace(",",""))-32541.95009189)<.06
            break
        except Exception:
            if attempt==17:raise
            time.sleep(6)
    def open_page(route,title):
        page.goto(address(route,99),wait_until="domcontentloaded",timeout=30000)
        page.wait_for_function("(title)=>document.querySelector(\u0027.page-heading h1\u0027)?.textContent===title",arg=title,timeout=10000)
        page.evaluate("document.fonts.ready")
    def value():
        return float(page.locator("#valuation-result").inner_text().replace(",",""))
    for i,(route,title) in enumerate(routes,1):
        open_page(route,title)
        text=page.locator("body").inner_text()
        assert "\ufffd" not in text,route
        for word in ["Data pipeline","Source registry","Inspect actual DAX","Evidence Boundary","Recruiter inspection pack","Detailed conclusions","MANAGEMENT / ANALYST ASSESSMENT"]:
            assert word.lower() not in text.lower(),(route,word)
        assert page.locator("#tabs a").count()==11
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),route
        assert len(page.locator("#content").inner_text())>250,route
        name=f"{i:02d}-{route}.png"
        page.screenshot(path=str(out/name),full_page=True,animations="disabled")
        audit.append({"page":route,"result":"PASS","screenshot":name,"url":page.url})
        print("PASS: desktop",route,flush=True)
    open_page("executive","Overview")
    page.locator("#period-type").select_option("FY")
    assert page.locator("#report-period").input_value()=="FY2025A"
    assert abs(float(page.locator('[data-kpi="Net revenue"]').inner_text().replace(",",""))-109479.188452846)<.06
    page.locator("#report-period").select_option("FY2024A")
    assert abs(float(page.locator('[data-kpi="Net revenue"]').inner_text().replace(",",""))-93356.607723985)<.06
    actions.append("Annual and quarterly filters update financial results")
    open_page("income","Income statement")
    page.locator("#table-search").fill("revenue")
    assert page.locator("#table-search").input_value()=="revenue"
    visible=page.locator("#table-search").locator("xpath=ancestor::section").locator("tbody tr:not([hidden])")
    assert visible.count()>0 and visible.count()<page.locator("#table-search").locator("xpath=ancestor::section").locator("tbody tr").count()
    assert all("revenue" in x.lower() for x in visible.all_inner_texts())
    with page.expect_download() as event:page.locator("#export-report").click()
    dl=event.value
    assert dl.suggested_filename.startswith("DMX_income_") and dl.suggested_filename.endswith(".csv")
    data=Path(dl.path()).read_text(encoding="utf-8-sig")
    assert "Income statement" in data and "Revenue" in data
    actions.append("Searchable financial schedules and working CSV export")
    open_page("reconciliation","Reconciliation")
    page.locator("#check-status").select_option("fail")
    assert "0 checks shown" in page.locator("#content").inner_text()
    page.locator("#check-status").select_option("pass")
    assert page.get_by_text("PASS",exact=True).count()>0
    actions.append("Accounting exception filter")
    open_page("valuation","Valuation")
    assert abs(value()-117748.3)<.1,value()
    page.locator('[data-scenario="Bear"]').click()
    assert abs(value()-77620)<.1,value()
    page.locator('[data-scenario="Bull"]').click()
    assert abs(value()-158320)<.1,value()
    page.locator("#reset-model").click()
    old=value()
    page.locator("#s-npat").evaluate("(el)=>{el.value='9000';el.dispatchEvent(new Event('input',{bubbles:true}));}")
    assert value()!=old and abs(value()-(9000*12.3*.86+45000-5000))<.1
    page.screenshot(path=str(out/"valuation-custom-sotp.png"),full_page=True)
    page.locator('[data-mode="DCF"]').click()
    assert abs(value()-154438.9)<2,value()
    page.screenshot(path=str(out/"valuation-dcf.png"),full_page=True)
    base_value=value()
    page.locator("#d-wacc").fill("13")
    assert value()<base_value
    page.locator("#d-terminal").fill("10")
    page.locator("#d-wacc").fill("9")
    assert page.get_by_text("Review your inputs",exact=True).count()==1
    page.locator("#reset-model").click()
    assert abs(value()-base_value)<.1
    actions.append("SOTP/DCF scenario calculations, sensitivity, custom inputs, invalid-input guard and reset")
    open_page("reports","Reports & exports")
    for f in ["DMX_Financial_Analytics.xlsx","MWG_DMX_IPO_SOTP_Model.xlsx","Investment_Memo_EN.pdf"]:
        resp=page.request.get(URL+"public/downloads/"+f,timeout=30000)
        assert resp.ok and len(resp.body())>1000,(f,resp.status)
    actions.append("All three financial report downloads available")
    page.goto(URL+"bi/#excel",wait_until="domcontentloaded")
    page.wait_for_function("document.querySelector(\u0027.page-heading h1\u0027)?.textContent === \u0027Reports & exports\u0027",timeout=10000)
    actions.append("Old portfolio link resolves to the same application")
    page.set_viewport_size({"width":390,"height":844})
    for route,title in [("executive","Overview"),("valuation","Valuation"),("income","Income statement")]:
        open_page(route,title)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),("mobile",route)
        page.screenshot(path=str(out/("mobile-"+route+".png")),full_page=True)
    for width in (320, 768):
        page.set_viewport_size({"width": width, "height": 844})
        open_page("valuation", "Valuation")
        page.locator('[data-mode="SOTP"]').click()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"), ("SOTP", width)
        page.locator('[data-mode="DCF"]').click()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"), ("DCF", width)
    actions.append("Mobile layout: overview, valuation (SOTP and DCF) and income statement")
    assert not errors,errors
    browser.close()
(out/"audit.json").write_text(json.dumps({"pages":audit,"functional_checks":actions,"errors":errors},indent=2),encoding="utf-8")
print(json.dumps({"pages":len(audit),"functional_checks":actions},indent=2),flush=True)
