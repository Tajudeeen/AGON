"""A challenger sends a local replay back to the creator, who can rematch."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / 'index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width in [360, 1280]:
        page = browser.new_page(viewport=dict(width=width, height=810))
        page.goto(url)
        page.click('#openCode')
        creator = page.input_value('#outCode')
        page.click('#codeBox button')
        if width == 360:
            page.evaluate('idx=7;setup()')
            page.locator('select').nth(3).select_option('0')
            page.locator('select').nth(5).select_option('3')
        else:
            page.evaluate("idx=0;setup()")  # Pin the original Binance draw fixture.
            page.locator('select').nth(1).select_option('2')
        window_id = page.evaluate('idx')
        challenger = page.evaluate('mine')
        page.click('#openCode')
        page.fill('#inCode', creator)
        page.click('#accept button')
        page.click('#go')
        page.click('#go')
        page.click("#status summary")
        page.click('#inspect')
        code = page.input_value('#replayCode')
        result = page.inner_text('#outcome')
        print(result,flush=True)
        assert (result=='Draw') == (width==1280)
        assert result.replace('Challenger','Rune').replace('Rival','Echo') == page.inner_text('#status b')
        page.close()

        receiver = browser.new_page(viewport=dict(width=width, height=810))
        receiver.goto(url)
        receiver.click('#openCode')
        receiver.fill('#inCode', code[:-1] + ('1' if code[-1]=='0' else '0'))
        receiver.click('#accept button')
        assert 'mismatch' in receiver.inner_text('#err')
        receiver.fill('#inCode', code.lower())
        receiver.click('#accept button')
        assert receiver.inner_text('#outcome') == result
        assert receiver.evaluate('parseReplay(el("replayCode").value).windowId') == window_id
        assert receiver.evaluate('records.length') == 0
        for i in range(6):
            receiver.locator('#lead button').nth(i).click()
            assert receiver.inner_text('#beat').startswith(str(15*(i+1))+'s')
        assert receiver.evaluate('el("review").scrollWidth<=el("review").clientWidth')
        if width==360:
            receiver.screenshot(path='/tmp/return.png')
        receiver.click('#rematch')
        assert receiver.evaluate('rivals[enemy][1]') == challenger
        assert receiver.evaluate('encodeRules(mine)') == creator
        receiver.click('#go')
        receiver.click('#go')
        receiver.reload()
        receiver.click('text=Match log')
        receiver.click('#records button:last-child')
        assert receiver.is_visible('#review')
        assert receiver.evaluate('parseReplay(el("replayCode").value).windowId') == window_id
        receiver.close()
        print(width, result, 'Replay and rematch passed')
    browser.close()
