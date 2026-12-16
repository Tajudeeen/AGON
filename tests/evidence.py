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
        assert page.locator('#rounds button').count()==count+3 and count>=1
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
        observed=set()
        for n in range(3):
            page.locator('#rounds button').nth(count+n).click()
            assert page.is_visible('#basketPanel') and not page.is_visible('#auditPanel')
            symbols=page.inner_text('#drawAssets')
            assert len(set(symbols.split(' / ')))==5
            observed.add(symbols)
            page.locator('#scrub').fill('2')
            assert 'checkpoint 2' in page.inner_text('#drawOutcome')
            page.locator('#scrub').fill('6')
            assert 'finished ahead' in page.inner_text('#drawOutcome') or page.inner_text('#drawOutcome')=='Draw'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert len(observed)==3
        page.locator('#rounds button').first.click()
        assert not page.is_visible('#basketPanel')
        print(width,count,'duels and three basket replays passed')
        page.close()
    browser.close()
