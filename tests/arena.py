"""Home choices, strategy selection, duel and rematch."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    for width in (320, 390, 768, 1280):
        page = browser.new_page(viewport={"width":width, "height":740})
        page.set_default_timeout(3500)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        def fits():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        fits()
        if width < 740:
            assert page.locator("#go").bounding_box()["width"] >= width-32
        page.click("#friend")
        assert page.is_visible("#codeBox")
        page.keyboard.press("Escape")
        page.click("#build")
        for n in (2, 0, 1):
            preset = page.locator("#presets button").nth(n)
            preset.click()
            assert preset.get_attribute("aria-pressed") == "true"
            assert page.evaluate("validRules(mine)")
            fits()
        page.reload()
        assert page.evaluate("mine.join() === '0,15,12'")
        page.click("#buildNav")
        page.click("#testRules")
        assert page.is_visible("#clock") and page.is_visible(".moves")
        assert page.is_disabled("#buildNav")
        fits()
        page.click("#go")
        assert page.inner_text("#clock").lower() in ("victory","defeat","draw")
        assert page.is_visible("#portraits") and page.is_hidden("#pace")
        fits()
        previous = page.evaluate("idx")
        page.click("#go")
        assert page.evaluate("busy && idx !== "+str(previous))
        page.click("#go")
        page.click("#home")
        assert page.is_visible("#builder") and page.is_hidden("#portraits")
        assert not errors, errors
        page.close()
        print("Arena passed at",width)
    browser.close()
