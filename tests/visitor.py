"""Synthetic keyboard, timing and strategy comparison. No human demand inference."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import time,os,json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport={'width':360,'height':780},reduced_motion='reduce')
    start=time.perf_counter()
    p.goto((root/'index.html').as_uri())
    for _ in range(12):
        p.keyboard.press('Tab')
        if p.evaluate('document.activeElement.id')=='go':break
    assert p.evaluate('document.activeElement.id')=='go'
    assert p.evaluate("['go','help','openCode','swap','forward','build','friend'].every(id=>el(id).getBoundingClientRect().height>=44)")
    p.keyboard.press('Enter')
    p.wait_for_selector('#inspect',timeout=16000)
    sec=time.perf_counter()-start
    assert sec<30
    print('Keyboard to full practice result, seconds',round(sec,2))
    p.click('#home');p.click('#dailyPlay');p.click('#go');p.click('#home')
    assert 'Completed today' in p.inner_text('#dailyStats')
    print('Preset comparison',p.evaluate("""()=>{
      const summary=[[0,1],[0,2],[1,2]].map(([a,b])=>{
        let different=0,ahead=0,behind=0;
        for(const [,prices] of tapes){
          const x=simulate(styles[a],prices),y=simulate(styles[b],prices);
          const moves=s=>s.log.map(m=>m.split(' → ')[1]).join();
          if(moves(x)!==moves(y))different++;
          const diff=x.points[6]-y.points[6];
          if(diff>=1e-6)ahead++;
          if(diff<=-1e-6)behind++;
        }
        return {a,b,windows:tapes.length,different,ahead,behind};
      });
      if(summary.some(s=>!s.different||!s.ahead||!s.behind))throw Error('collapsed styles');
      return summary;
    }"""))
    b.close()
