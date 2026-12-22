"""Two isolated browsers using the real room handler and a controlled board."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,subprocess
root=Path(__file__).resolve().parents[1]
service=subprocess.Popen(['node','-e',"""
const {server}=require('./relay/server.cjs');
const {standings}=require('./relay/league.cjs');
const pk='1'.repeat(32);
const rows=standings([{strategy:pk,creator:pk,title:pk,rules:[1,13,21],crest:'Wolf'}]);
const api=server(undefined,undefined,async()=>({rows,windows:121,slot:42,asOf:Date.now()}));
api.listen(0,'127.0.0.1',()=>console.log(api.address().port));
"""],cwd=root,stdout=subprocess.PIPE,text=True)
try:
    port=service.stdout.readline().strip()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        errors=[]
        def open_page(address):
            p=b.new_page(viewport={'width':320,'height':780})
            p.set_default_timeout(5000)
            p.on('pageerror',lambda err:errors.append(str(err)))
            p.route('https://play-agon.onrender.com/**',lambda r:r.fulfill(path=str(root/'index.html'),content_type='text/html'))
            def relay(r):
                path=r.request.url.split('/')[-1]
                response=r.fetch(url='http://127.0.0.1:'+port+'/'+path)
                r.fulfill(response=response)
            p.route('https://agon-gallery.onrender.com/**',relay)
            p.goto(address)
            return p
        host=open_page('https://play-agon.onrender.com/')
        host.click('#leagueOpen')
        host.wait_for_selector('#tableRows button')
        assert '#1' in host.inner_text('#tableRows')
        assert '1 entry · 1 unique rule set · 1 creator ·' in host.inner_text('#leagueNote')
        host.click('#tableRows button')
        assert host.evaluate("enemy===3&&String(rivals[enemy][1])==='1,13,21'")
        host.click('#roomOpen')
        host.click('#roomControls button')
        host.wait_for_selector('#roomURL')
        link=host.input_value('#roomURL')
        assert '#room=' in link and 'AGON1' not in link
        guest=open_page(link)
        guest.click('#roomControls button')
        guest.wait_for_function("roomResult.textContent.includes('Draw')")
        host.get_by_text('Check result',exact=True).click()
        host.wait_for_function("roomResult.textContent.includes('Draw')")
        assert host.inner_text('#roomResult')==guest.inner_text('#roomResult')
        assert not errors,errors
        print('Board recomputed, rival loaded, invitation and both private results verified.')
        b.close()
finally:
    service.terminate()
    service.wait()
