"""Two browser contexts, no shared cookies, wallet or backend."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
url=(Path(__file__).resolve().parents[1]/'index.html').as_uri()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    errors=[]
    def visit(ctx,hash=''):
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(4000)
        page.goto(url+hash)
        return page
    ctx=browser.new_context(viewport={'width':320,'height':760})
    creator=visit(ctx)
    creator.click('#saveStyle')
    creator.fill('#alias','<bad>')
    creator.click('#snapshot')
    assert not creator.locator('#versions button').count()
    creator.fill('#alias','Night Owl')
    creator.click('#snapshot')
    assert 'v1' in creator.inner_text('#versions')
    with creator.expect_download() as dl:
        creator.get_by_text('Save card',exact=True).click()
    assert dl.value.suggested_filename.endswith('.png')
    creator.locator('#versions button').nth(1).click()
    link=creator.input_value('#challengeURL').split('#')[1]
    creator.keyboard.press('Escape')
    creator.evaluate('mine=styles[1].slice();setup()')
    creator.click('#saveStyle')
    creator.fill('#alias','Night Owl')
    creator.click('#snapshot')
    assert 'v2' in creator.inner_text('#versions')
    creator.locator('#versions p').last.locator('button').first.click()
    assert creator.evaluate('String(mine)===String(styles[0])')
    creator.close()
    other=visit(browser.new_context(),'#'+link)
    assert other.evaluate("rivals[enemy][0]==='Night Owl'&&idx===recordedId")
    other.evaluate('mine=styles[2].slice();setup()')
    other.click('#sound')
    other.click('#go')
    other.click('#go')
    assert other.locator('.gains span').count()==5
    assert other.evaluate("""()=>tapes.every(([,p])=>styles.every(r=>{
      const s=simulate(r,p);
      return s.gains.every((g,i)=>Math.abs(g.reduce((a,b)=>a+b)*10-s.points[i])<1e-8)
    }))""")
    other.click('#inspect')
    other.click('#slow')
    assert '15s' in other.inner_text('#beat')
    other.locator('#lead button').last.click()
    assert other.inner_text('#slow')=='Slow replay'
    other.click('#sendBack')
    reply='#'+other.input_value('#replyURL').split('#')[1]
    for _ in range(2):
        page=visit(ctx,reply)
        assert page.is_visible('#review')
        page.keyboard.press('Escape')
        page.click('#openInbox')
        assert page.locator('#returns button').count()==1
        page.click('#returns button')
        page.click('#rematch')
        assert page.evaluate('String(rivals[3][1])===String(styles[2])')
        page.close()
    page=visit(ctx,reply+'X')
    assert 'Invalid replay' in page.inner_text('#status')
    page.evaluate('''()=>{idx=dailyIndex(0);enemy=today()%3;
      recordCrown(today(),[{points:[0,0,0,0,0,0,10]},{points:[0,0,0,0,0,0,1]}]);
      showCrown()}''')
    assert '1001.0000' in page.inner_text('#crown')
    assert not errors, errors
    print('Version restore, card, offline challenge, 121 tapes, slow replay, reply deduplication, invalid receipt and local crown passed')
    browser.close()
