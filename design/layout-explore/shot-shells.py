from playwright.sync_api import sync_playwright
import pathlib
SRC = pathlib.Path(r"D:\MatLens\design\layout-explore\shell-v2.html").as_uri()
OUT = r"D:\MatLens\design\layout-explore\shots"
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1640, "height": 1060}, device_scale_factor=2)
    pg.goto(SRC, wait_until="load")
    pg.wait_for_timeout(400)
    for sid, name in (("A", "shell-A-workbench"), ("B", "shell-B-single"), ("C", "shell-C-master-detail")):
        el = pg.locator("#" + sid)
        el.screenshot(path=f"{OUT}\\{name}.png")
        box = el.bounding_box()
        print(name, box)
    b.close()
