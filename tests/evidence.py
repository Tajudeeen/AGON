from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
count=len(list((base/'devnet/evidence').glob('*.json')))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width in [375,1280]:
        page=browser.new_page(viewport={'width':width,'height':820})
        page.goto((base/'index.html').as_uri())
        page.click('#replays summary')
        assert page.locator('#rounds button').count()==count and count>=1
        for i in range(count):
            if i: page.locator('#rounds button').nth(i).click()
            data=json.loads((base/f'devnet/evidence/{i+1:02d}.json').read_text())
            for j in range(7):
                page.locator('#scrub').fill(str(j))
                assert str(data['snapshots'][j]['slot']) in page.inner_text('#timecode')
                assert data['defender']['signer'][:8] in page.inner_text('#scores')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(width,count,page.inner_text('#scores'))
        page.close()
    browser.close()
