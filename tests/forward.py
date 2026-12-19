"""Browser replay of recorded HTTP responses with a controlled clock and no wallet."""
from pathlib import Path
import os,json,subprocess
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
tape=json.loads((root/'devnet/forward-sample.json').read_text())
expected=json.loads(subprocess.check_output(['node','devnet/forward.cjs','devnet/forward-sample.json'],cwd=root))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
 for width in (320,1280):
  p=b.new_page(viewport={'width':width,'height':800})
  p.set_default_timeout(4000)
  p.goto((root/'index.html').as_uri())
  p.evaluate("""tape=>{
    const real=setTimeout;
    window.setTimeout=(fn,ms,...args)=>real(fn,ms===4200||ms===8500||ms===4400?ms:0,...args);
    let n=0;
    Date.now=()=>1000*tape.samples[n].now;
    window.fetch=async(url,params)=>{
      const {id}=JSON.parse(params.body);
      if(id===99)return Response.json({});
      n=id-1;
      const s=structuredClone(tape.samples[n]);
      if(window.bad)s.accounts[2].owner='invalid';
      return Response.json({id,result:{context:{slot:s.slot},value:s.accounts}});
    };
  }""",tape)
  p.click('#forward')
  p.get_by_text("Download price evidence",exact=True).wait_for()
  balances=p.locator('.readout strong').all_inner_texts()
  assert balances==[f"{int(x['final'])/1e9:.4f}" for x in expected['sides']],balances
  assert p.evaluate("records.length===0 && document.documentElement.scrollWidth<=innerWidth")
  p.click('#go')
  p.evaluate("window.bad=true")
  p.click('#forward')
  p.wait_for_selector('#marketError')
  assert p.evaluate('!busy && records.length===0')
  p.click('#go');p.click('#go')
  assert p.evaluate('records.length===1')
  p.close()
  print(width,'live feed UI replayed and invalid owner voided, practice recovered')
 b.close()
