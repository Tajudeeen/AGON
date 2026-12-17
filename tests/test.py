import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 for w in [1280,375]:
  t=b.new_page(viewport=dict(width=w,height=880))
  t.on('pageerror',lambda e: print(e))
  t.goto((Path(__file__).parent.parent/'index.html').resolve().as_uri())
  assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
  t.click('#go');t.click('#go');print(w,t.inner_text('#status'));t.get_by_role('button',name='Edit & retry').click();t.locator('select').first.select_option('1');t.click('#swap');t.click('#go');t.click('#go');t.click('text=Match log');t.locator('#records button').first.click();print(t.inner_text('#heading'))
  t.close()
