"""Load a disposable mobile package without contacting a wallet or RPC."""
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from tempfile import TemporaryDirectory
from threading import Thread
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as folder, sync_playwright() as pw:
    address = subprocess.check_output(
        ['node','-p','require("@solana/web3.js").Keypair.generate().publicKey.toBase58()'],
        cwd=root,text=True).strip()
    subprocess.run(['node','deploy/pack.cjs',address,folder,'--mobile'],cwd=root,check=True)
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=folder))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport={'width':360,'height':780})
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        assert page.inner_text('#wallet')==address
        assert page.is_visible('#open') and not page.is_visible('#go')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate('routes.length===2')
        page.evaluate("""async()=>{await prepare({connect:async()=>{},
            publicKey:solanaWeb3.Keypair.generate().publicKey,signTransaction(){throw Error("unexpected")}})
            .then(()=>{throw Error("wrong wallet accepted")},e=>{if(!e.message.includes("required wallet"))throw e})}""")
        browser.close()
    finally:
        server.shutdown()
        server.server_close()
