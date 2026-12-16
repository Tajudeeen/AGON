from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
paths=sorted((base/'devnet/evidence').glob('*.json'))+[base/'program/raw.json']
count=len(paths)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width in [375,1280]:
        page=browser.new_page(viewport={'width':width,'height':820})
        page.goto((base/'index.html').as_uri())
        page.click('#replays summary')
        assert page.locator('#rounds button').count()==count and count>=1
        for i in range(count):
            if i: page.locator('#rounds button').nth(i).click()
            data=json.loads(paths[i].read_text())
            assert page.is_visible('#auditPanel') == (i==count-1)
            if i==count-1:
                assert '584 / 584' in page.inner_text('#auditCount')
                page.click('#rounds button:first-child')
                assert not page.is_visible('#auditPanel')
                page.locator('#rounds button').nth(i).click()
            for j in range(7):
                page.locator('#scrub').fill(str(j))
                assert str(data['snapshots'][j]['slot']) in page.inner_text('#timecode')
                assert data['defender']['signer'][:8] in page.inner_text('#scores')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(width,count,page.inner_text('#scores'))
        page.close()
    browser.close()
