"""Review the recorded title changes and play the exact rules in local practice."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width in (360,1280):
        page=browser.new_page(viewport=dict(width=width,height=780))
        page.goto((Path(__file__).resolve().parents[1]/'index.html').as_uri())
        page.click('#titleDemo summary')
        owner=page.inner_text('#authorKey')
        holders=[]
        for i,name in enumerate(['Wolf','Wolf','Owl','Owl','Stag']):
            page.locator('#titleSteps button').nth(i).click()
            holders.append(page.inner_text('#holderKey'))
            assert page.inner_text('#authorKey')==owner
            assert page.inner_text('#crestName').startswith(name)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert holders[0]==owner and len(set(holders))==3
        assert holders[1]==holders[2] and holders[3]==holders[4]
        if width==360:
            page.locator('#titleDemo').screenshot(path='/tmp/agon-title-review.png')
        page.click('#playTitle')
        assert page.evaluate('idx===recordedId && enemy===3 && encodeRules(rivals[3][1])===el("fixedRules").textContent')
        page.click('#go')
        assert page.is_disabled('#playTitle')
        page.click('#go')
        assert page.is_enabled('#playTitle')
        assert page.is_visible('#inspect')
        page.close()
        print(width,'title history and return to practice passed')
    browser.close()
