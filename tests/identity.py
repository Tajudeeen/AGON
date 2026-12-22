"""Synthetic gallery snapshot. No credentials or public RPC."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
 for width in [320,1280]:
  p=b.new_page(viewport={'width':width,'height':760})
  p.set_default_timeout(3500)
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto((root/'index.html').as_uri())
  p.evaluate("""()=>{
   const key='1'.repeat(32),s=new Uint8Array(72),t=new Uint8Array(80);
   s.set([2,7,12,1]);s[8]=13;t.set([1,2]);
   const encode=x=>btoa(String.fromCharCode(...x));
   window.fetch=async()=>Response.json({slot:99,asOf:Date.now(),
    digest:'1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09',
    rows:[[key,key,encode(s),encode(t)]]});
   el('chainTitles').open=true;
  }""")
  p.click('#findTitles')
  p.get_by_text("Practice against these rules",exact=True).click()
  assert p.locator('#origin a').count()==3
  p.click('#go');p.click('#go')
  assert 'Owl' in p.inner_text('#portraits')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.click('#inspect')
  code=p.input_value('#replayCode')
  assert code.startswith('R2-') and code.count('.')==3
  assert p.evaluate("""()=>{const x=practiceReplay(mine,rivals[3][1],3,null,'R1');return !!parseReplay(x.code)}""")
  p.reload()
  p.get_by_text('Match log',exact=True).click()
  assert p.locator('#records a').count()==3
  p.click('#playtest summary')
  with p.expect_download() as download:p.click('#exportTest')
  data=json.loads(download.value.path().read_text())
  assert 'strategy' not in data and data['rounds']==[]
  p.keyboard.press('Escape')
  p.click('#openCode')
  p.fill('#inCode',code[:-1]+'2');p.click('#accept button')
  assert 'mismatch' in p.inner_text('#err')
  p.fill('#inCode',code);p.click('#accept button')
  assert p.is_visible('#review') and p.locator('#replayOrigin a').count()==3
  assert 'unverified' in p.inner_text('#replayOrigin')
  assert not errors,errors
  p.close()
  print(width,'gallery identity, storage, legacy replay, tamper rejection and playtest export passed')
 b.close()
