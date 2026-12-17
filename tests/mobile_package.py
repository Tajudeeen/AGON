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
        assert page.evaluate("""async()=>{
            const w=solanaWeb3, k=w.Keypair.generate(), hash=w.Keypair.generate().publicKey.toBase58();
            const bytes=new Uint8Array(await (await fetch('agon.so')).arrayBuffer());
            const cfg=await plan(k.publicKey,bytes,AGON.sha,{buffer:100,program:100});
            const txs=[cfg.init,...cfg.writes.map(w=>w.tx),cfg.finish];
            for(const tx of txs){
              const r=approval(tx,k.publicKey,hash), message=Uint8Array.from(r.serializeMessage());
              const signed=w.Transaction.from(r.serialize({requireAllSignatures:false}));
              signed.sign(k);
              verifiedPacket(message,signed);
              signed.signature[0]^=1;
              try{verifiedPacket(message,signed);throw Error('accepted invalid signature')}
              catch(e){if(!e.message.includes('verification'))throw e}
              r.recentBlockhash=k.publicKey.toBase58();
              r.sign(k);
              try{verifiedPacket(message,r);throw Error('accepted change')}
              catch(e){if(!e.message.includes('changed'))throw e}
              if(!equal(approval(tx,k.publicKey,hash).serializeMessage(),message))throw Error('plan mutated');
            }
            // Exercise submit itself. No packet from an incomplete or mutated batch may escape.
            payer=k.publicKey; config=cfg; current=routes.length-1; routes[current].verified=true;
            rpc.getLatestBlockhash=async()=>({blockhash:hash});
            let sends=0;
            rpc.sendRawTransaction=async packet=>{
              if(!w.Transaction.from(packet).verifySignatures())throw Error('invalid broadcast');
              sends++;
              return 'mock-signature';
            };
            rpc.getSignatureStatuses=async()=>({value:[{confirmationStatus:'confirmed'}]});
            provider={publicKey:k.publicKey,signTransaction:async r=>{r.sign(k);return r},
              signAllTransactions:async requests=>{
                requests[1].recentBlockhash=k.publicKey.toBase58();
                return Promise.all(requests.map(provider.signTransaction));
              }};
            try{await submit(txs.slice(1,3),'Mock batch'); throw Error('accepted mutated batch')}
            catch(e){if(!e.message.includes('changed'))throw e}
            if(sends!==0)throw Error('partial broadcast');
            await submit([txs[1]],'Mock retry');
            if(sends!==1)throw Error('retry failed');
            return txs.length;
        }""")==14
        browser.close()
    finally:
        server.shutdown()
        server.server_close()
