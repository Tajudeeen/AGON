"""Close the creator, then reuse the same rule snapshot in isolated sessions."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    creator = browser.new_page()
    creator.goto(url)
    assert creator.evaluate("""() => {
        let codes=new Set()
        for(let i=0;i<15625;i++){
          let a=[Math.floor(i/625),Math.floor(i/25)%25,i%25]
          if(!validRules(a))continue
          let code=encodeRules(a)
          if(String(decodeRules(code))!==String(a))return false
          codes.add(code)
        }
        return codes.size===7500
    }""")
    creator.locator('select').nth(1).select_option('2')
    expected = creator.evaluate("mine")
    creator.click('#openCode')
    code = creator.input_value('#outCode')
    creator.close()
    for width in (375,1280):
        player = browser.new_page(viewport={"width":width,"height":820})
        player.goto(url)
        player.click('#openCode')
        player.fill('#inCode','AGON1-XXXX')
        player.click('#accept button')
        assert player.inner_text('#err')
        player.fill('#inCode',code.lower())
        player.click('#accept button')
        assert player.evaluate('rivals[enemy][1]') == expected
        player.click('#go')
        if width == 375:
            player.click('#go')
        player.wait_for_selector('#status button',timeout=15000)
        player.reload()
        player.click('text=Match log')
        player.click('#records button')
        assert player.evaluate('rivals[enemy][1]') == expected
        assert player.evaluate('document.documentElement.scrollWidth <= innerWidth')
        player.close()
    browser.close()
    print("7,500 valid rule lists round-tripped. Two isolated players restored the same challenge.")
