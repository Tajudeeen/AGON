"""Opt-in read-only RPC test. The local server never signs or sends."""
import os,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with subprocess.Popen(['node','devnet/preview.cjs'],cwd=root,stdout=subprocess.PIPE,text=True) as server:
    try:
        url=server.stdout.readline().strip()
        assert url=='http://127.0.0.1:8744'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
            page=browser.new_page(viewport=dict(width=360,height=780))
            page.goto(url)
            page.locator('select').nth(1).select_option('2')
            page.click('#devProbe summary')
            page.click('#probeButton')
            page.wait_for_function('!document.querySelector("#probeButton").disabled',timeout=40000)
            message=page.inner_text('#probeResult')
            print(message)
            assert 'Simulation passed' in message
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.click('#swap')
            assert not page.inner_text('#probeResult')
            browser.close()
    finally:
        server.terminate()
