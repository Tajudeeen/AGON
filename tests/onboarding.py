"""First duel and controlled replay without a wallet."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    for width in (320, 360, 1280):
        page = browser.new_page(viewport={"width": width, "height": 740})
        page.set_default_timeout(3000)
        page.goto(url)
        button = page.locator("#go")
        box = button.bounding_box()
        assert box["y"] + box["height"] <= 740
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.click("#help")
        assert page.locator("#guide").is_visible()
        page.keyboard.press("Escape")
        assert page.evaluate("document.activeElement.id") == "help"
        button.click()
        assert page.locator(".readout strong").count() == 2
        button.click()
        page.click("#status summary")
        assert page.locator("#status b").first.is_visible()
        old = float(page.locator(".readout strong").first.inner_text())
        page.get_by_text("Edit & retry", exact=True).click()
        note = page.locator(".ruleNote").first
        before = note.inner_text()
        action = page.locator("#grid select").nth(1)
        action.select_option(index=(int(action.evaluate("s => s.selectedIndex")) + 1) % 5)
        assert note.inner_text() != before
        assert page.inner_text("#testRules").startswith("Rematch")
        assert "Same rival" in page.inner_text("#ruleTip")
        button.click()
        button.click()
        msg = page.locator("#comparison").inner_text()
        assert "Rule 1" in msg and "pts" in msg
        new = float(page.locator(".readout strong").first.inner_text())
        assert ("added" if new > old else "cost" if new < old else "unchanged") in msg
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.close()
        print("First duel and edited replay passed at", width)
    browser.close()
