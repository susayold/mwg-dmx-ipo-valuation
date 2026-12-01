from pathlib import Path
import json
from playwright.sync_api import sync_playwright

URL = "https://susayold.github.io/mwg-dmx-ipo-valuation/bi/"
out = Path("studio-screenshots")
out.mkdir(exist_ok=True)
audit = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(URL, wait_until="networkidle", timeout=90000)
    page.wait_for_timeout(1200)
    links = page.locator('a[href^="#"]').evaluate_all("(els) => els.map(e => ({href:e.getAttribute('href'), title:e.innerText.trim()}))")
    routes = list(dict.fromkeys(x["href"] for x in links if len(x["href"]) > 1))
    print("Routes:", routes)
    assert len(routes) >= 11, routes
    for i, route in enumerate(routes, 1):
        page.goto(URL + "?verify=studio" + route, wait_until="networkidle", timeout=90000)
        page.wait_for_timeout(400)
        body = page.locator("body").inner_text()
        assert len(body) > 200, route
        assert "\ufffd" not in body, route
        slug = "".join(c if c.isalnum() or c in "-_" else "_" for c in route[1:])
        file = f"{i:02d}-{slug}.png"
        page.screenshot(path=str(out / file), full_page=True)
        audit.append({"route":route,"screenshot":file,"text_length":len(body),"horizontal_overflow":page.evaluate("document.documentElement.scrollWidth > innerWidth + 2")})
    browser.close()
    assert not errors, errors
(out / "audit.json").write_text(json.dumps(audit, indent=2))
print(json.dumps(audit, indent=2))
