"""Load a disposable mobile package without contacting a wallet or RPC."""
import os, sys
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from tempfile import TemporaryDirectory
from threading import Thread
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
root=Path(__file__).resolve().parents[1]
wallet='H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1'
current='--v10' in sys.argv
with TemporaryDirectory() as folder, sync_playwright() as pw:
    subprocess.run(['node','deploy/pack.cjs',wallet,folder,'--mobile','--v10' if current else '--v9'],cwd=root,check=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=folder))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport={'width':360,'height':780})
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(page.evaluate("""async old=>{
          payer=new PublicKey(AGON.wallet);
          const B=payer.toBuffer().constructor;
          const v8=B.from(old,'hex');
          programBytes=new Uint8Array(await (await fetch('agon.so')).arrayBuffer());
          let capacity=v8.length,buffer=null,complete=false;
          rpc.getMinimumBalanceForRentExemption=async size=>size*6000;
          rpc.getMultipleAccountsInfo=async()=>{
            const p=B.alloc(36),d=B.alloc(capacity+45);
            p[0]=2;p.set(config.data.toBuffer(),4);
            d[0]=3;d[12]=1;d.set(payer.toBuffer(),13);
            d.set(complete?programBytes:v8,45);
            return [{owner:loader,executable:true,data:p},{owner:loader,data:d,lamports:6000*d.length},
              buffer,{lamports:1e9}];
          };
          provider={publicKey:payer};
          await prepareUpgrade(AGON.sha);
          const start=await inspectUpgrade();
          if(start.remaining!==(AGON.current?1:3)||start.count!==ui('progress').max)throw Error('estimate');
          let writes=0;
          submit=async txs=>{
            for(const t of txs){
              if(t===config.finish){complete=true;buffer=null}
              else if(t===config.init){
                const data=B.alloc(37+programBytes.length);
                data.set([1,0,0,0,1]);data.set(payer.toBytes(),5);
                buffer={data,owner:loader};
              }else if(t.instructions[0].data[0]===6)capacity+=10240;
              else{
                const w=config.writes.find(x=>x.tx===t);
                buffer.data.set(w.part,37+w.offset);
                if(++writes===4)throw Error('interrupted');
              }
            }
          };
          try{await deployUpgrade()}catch(e){if(e.message!=='interrupted')throw e}
          await prepareUpgrade(AGON.sha);
          await deployUpgrade();
          if(writes!==config.writes.length||complete||!ui('go').textContent.includes('final'))throw Error('resume');
          await deployUpgrade();
          if(!(await inspectUpgrade()).done)throw Error('verification');
          // Devnet finalized at exactly 39,816 bytes, unlike the padded VM.
          capacity=programBytes.length;
          submit=async()=>{throw Error('duplicate approval')};
          await prepareUpgrade(AGON.sha);
          await deployUpgrade();
          if(!(await inspectUpgrade()).done||!ui('go').hidden)throw Error('exact-length return');
          complete=false;
          try{await inspectUpgrade();throw Error('invalid source accepted')}
          catch(e){if(!e.message.includes('Unexpected storage size'))throw e}
          return version+' mobile simulation: interrupted upload resumed and final approval isolated';
        }""",(root/('deploy/releases/agon-v9.so' if current else 'program/agon.so')).read_bytes().hex()))
        browser.close()
    finally:
        server.shutdown()
        server.server_close()
