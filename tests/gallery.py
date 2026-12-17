"""Browser title publication with an isolated wallet and simulated RPC responses."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=browser.new_page(viewport={'width':360,'height':780})
    p.route('https://cdn.jsdelivr.net/**',lambda r:r.fulfill(path=str(root/'node_modules/@solana/web3.js/lib/index.iife.min.js'),headers={'Access-Control-Allow-Origin':'*'},content_type='application/javascript'))
    p.goto((root/'index.html').as_uri())
    p.evaluate("""async payload=>{
      const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@solana/web3.js@1.98.4/lib/index.iife.min.js';
      await new Promise(ok=>{s.onload=ok;document.head.append(s)});
      const w=window.solanaWeb3;
      const pid=new w.PublicKey('Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV');
      const B=pid.toBuffer().constructor,k=w.Keypair.generate(),loader=new w.PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
      const [address]=w.PublicKey.findProgramAddressSync([pid.toBytes()],loader);
      const program=B.alloc(36),data=B.alloc(45+40928);
      program[0]=2;program.set(address.toBytes(),4);data[0]=3;data.set(B.from(payload,'hex'),45);
      window.approvals=0;window.sends=0;window.checks=0;
      window.phantom={solana:{publicKey:k.publicKey,connect:async()=>({publicKey:k.publicKey}),
        signTransaction:async tx=>{approvals++;tx.partialSign(k);return tx}}};
      let strategy,pair;
      window.flip=()=>{data[60]^=1};
      const mock={
        getGenesisHash:async()=>'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
        getMultipleAccountsInfo:async keys=>keys[0].equals(pid)?[{owner:loader,executable:true,data:program},{owner:loader,data}]:pair,
        getMinimumBalanceForRentExemption:async()=>1200000,
        getLatestBlockhash:async()=>({blockhash:address.toString(),lastValidBlockHeight:300}),
        sendRawTransaction:async packet=>{
          const tx=w.Transaction.from(packet),ix=tx.instructions[2];
          if(!tx.verifySignatures()||!ix.programId.equals(pid)||ix.data[0]!==0)throw Error('wire mismatch');
          const [a,b,c]=ix.keys.map(x=>x.pubkey),s=B.alloc(72),t=B.alloc(80);
          s.set([2,...ix.data.slice(1)]);s.set(c.toBytes(),8);s.set(b.toBytes(),40);
          t[0]=1;t.set(a.toBytes(),8);t.set(c.toBytes(),40);
          strategy=a;pair=[s,t].map(data=>({data,owner:pid,executable:false}));sends++;throw Error('dropped acknowledgement');
        },
        getSignatureStatuses:async()=>{
          if(!checks++)throw Error('offline');
          return {value:[{confirmationStatus:'finalized',err:null}]};
        },
        getProgramAccounts:async()=>[{account:pair[0],pubkey:strategy}],
        getMultipleAccountsInfoAndContext:async()=>({context:{slot:10},value:pair})
      };
      window.solanaWeb3=new Proxy(w,{get:(obj,key)=>key==='Connection'?class{constructor(){return mock}}:obj[key]});
      window.gallerySDK=window.solanaWeb3;
    }""",(root/'deploy/releases/agon-v9.so').read_bytes().hex())
    p.evaluate("""()=>{document.addEventListener('load',e=>{if(e.target.tagName==='SCRIPT')window.solanaWeb3=window.gallerySDK},true)}""")
    p.evaluate("()=>{chainTitles.open=true;flip()}")
    p.evaluate("()=>document.querySelector('#issueTitle').onclick()")
    print(p.inner_text('#galleryStatus'))
    assert 'not verified' in p.inner_text('#galleryStatus') and p.evaluate('approvals')==0
    p.evaluate('flip()')
    p.evaluate("()=>document.querySelector('#issueTitle').onclick()")
    p.evaluate("()=>document.querySelector('#galleryReview button').onclick()")
    print(p.inner_text('#galleryStatus'))
    assert p.inner_text('#issueTitle')=='Check publication'
    assert p.evaluate("!!localStorage.getItem('agon:v9:pending-title')")
    p.evaluate("()=>document.querySelector('#issueTitle').onclick()")
    assert p.evaluate("sends===1&&approvals===1&&!localStorage.getItem('agon:v9:pending-title')")
    assert 'title verified' in p.inner_text('#galleryStatus')
    p.evaluate("()=>document.querySelector('#findTitles').click()")
    p.wait_for_selector('#galleryList button',timeout=3500)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('#galleryList button')
    assert p.evaluate('enemy===3&&encodeRules(rivals[3][1])===encodeRules(mine)')
    browser.close()
