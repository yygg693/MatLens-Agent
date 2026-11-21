# 把 layout-explore/variants.html 的四块画板各截一张 1440×900
from pathlib import Path
from playwright.sync_api import sync_playwright

SRC = Path(r"D:\MatLens\design\layout-explore\variants.html")
OUT = Path(r"D:\MatLens\design\layout-explore\shots")
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1520, "height": 1000}, device_scale_factor=2)
    pg.goto(SRC.as_uri())
    pg.wait_for_timeout(800)
    for key in ["A", "B", "C", "D"]:
        el = pg.query_selector(f"#app{key}")
        el.scroll_into_view_if_needed()
        pg.wait_for_timeout(300)
        el.screenshot(path=str(OUT / f"layout-{key}.png"))
        print("shot", key)
    b.close()
