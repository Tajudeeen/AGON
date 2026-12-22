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
      const receiver=w.Keypair.generate();
      window.receive=()=>{window.phantom.solana={publicKey:receiver.publicKey,
        connect:async()=>({publicKey:receiver.publicKey}),signTransaction:async tx=>{tx.partialSign(receiver);return tx}}};
      window.recipient=String(receiver.publicKey);
      window.flip=()=>{data[60]^=1};
      const mock={
        getGenesisHash:async()=>'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
        getMultipleAccountsInfo:async keys=>keys[0].equals(pid)?[{owner:loader,executable:true,data:program},{owner:loader,data}]:pair,
        getMinimumBalanceForRentExemption:async()=>1200000,
        isBlockhashValid:async()=>({value:true}),getLatestBlockhash:async()=>({blockhash:address.toString(),lastValidBlockHeight:300}),
        sendRawTransaction:async packet=>{
          const tx=w.Transaction.from(packet);
          if(tx.instructions.length===1){
            const ix=tx.instructions[0];
            if(ix.data[0]===4){
              if(!ix.programId.equals(pid)||!tx.verifySignatures()||!ix.keys[2].pubkey.equals(receiver.publicKey)||
                ix.data[1]!==2||ix.data[2]!==1)throw Error('wrong holder, crest or revision');
              pair[1].data[1]=2;pair[1].data[72]=2;
              return document.querySelector('#galleryReview a').href.split('/tx/')[1].split('?')[0];
            }
            if(!tx.verifySignatures()||!ix.programId.equals(pid)||ix.data[0]!==5||
              !ix.keys[3].pubkey.equals(receiver.publicKey)||!ix.keys[2].pubkey.equals(k.publicKey))throw Error('bad transfer');
            pair[1].data.set(receiver.publicKey.toBytes(),40);pair[1].data[72]=1;
            return document.querySelector('#galleryReview a').href.split('/tx/')[1].split('?')[0];
          }
          const ix=tx.instructions[2];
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
        getAccountInfo:async()=>pair[0],
        getProgramAccounts:async(program,options)=>{
          if(options.filters[0].dataSize!==656)return [{account:pair[0],pubkey:strategy}];
          const m=B.alloc(656);m.set([2,7,0]);m.set(strategy.toBytes(),8);m.set(receiver.publicKey.toBytes(),40);
          m.writeBigUInt64LE(1700000000n,72);
          for(let i=0;i<35;i++)m.writeBigUInt64LE(100n,224+i*8);
          for(const offset of [80,152]){
            const rules=offset===80?[...pair[0].data.slice(1,4)]:[0,15,12];
            const side=portfolio(rules,Array.from({length:7},()=>Array(5).fill(100n)));
            [BigInt(side.final),side.peak,...side.positions].forEach((v,j)=>m.writeBigUInt64LE(v,offset+j*8));
            m.set(rules,offset+64);m.set(side.steps.map(s=>s.rule??255),offset+67);
          }
          const invalid=B.from(m);invalid[2]=1;
          return [m,invalid].map(data=>({account:{owner:pid,data},pubkey:w.Keypair.generate().publicKey}));
        },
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
    p.click('#openInbox')
    p.click('#refreshWatch')
    p.wait_for_selector('#watchResults button',timeout=4000)
    assert '1 complete' in p.inner_text('#watchResults') and '1 excluded' in p.inner_text('#watchResults')
    p.click('#watchResults button')
    assert p.evaluate('String(rivals[3][1])==="0,15,12"')
    p.get_by_text('Unfollow',exact=True).click()
    p.get_by_role('button',name='Follow',exact=True).click()
    p.get_by_text('Share holder course',exact=True).click()
    p.wait_for_selector('#galleryList input[readonly]',timeout=4000)
    assert '#course=' in p.locator('#galleryList input[readonly]').first.input_value()
    p.click('#galleryList button')
    assert p.evaluate('enemy===3&&encodeRules(rivals[3][1])===encodeRules(mine)')
    p.click('#galleryList summary')
    p.fill('#galleryList textarea',p.evaluate('recipient'))
    p.get_by_text('Prepare transfer',exact=True).click()
    p.get_by_text('Sign offer with Phantom',exact=True).click(timeout=3000)
    p.wait_for_function("document.querySelector('#galleryList textarea').value.length>100",timeout=3000)
    offer=p.input_value('#galleryList textarea')
    p.evaluate('receive()')
    p.fill('#galleryList textarea',offer[:12]+('B' if offer[12]=='A' else 'A')+offer[13:])
    p.get_by_text('Review offer',exact=True).click()
    p.wait_for_function("document.querySelector('#galleryStatus').textContent.includes('altered')",timeout=3000)
    p.fill('#galleryList textarea',offer)
    p.get_by_text('Review offer',exact=True).click()
    p.get_by_text('Accept and send with Phantom',exact=True).click(timeout=3000)
    p.wait_for_function("document.querySelector('#galleryStatus').textContent.includes('Transfer finalized')",timeout=6000)
    print('Two signatures verified, altered packet refused, holder changed and creator retained')
    p.get_by_text('Choose the daily course · Holder only',exact=True).click()
    p.select_option('#galleryList select','2')
    p.get_by_text('Review course change',exact=True).click()
    p.get_by_text('Change course with Phantom',exact=True).click(timeout=3000)
    p.wait_for_function("document.querySelector('#galleryStatus').textContent.includes('Course change finalized')",timeout=6500)
    p.get_by_text('Play Wolf daily course',exact=True).click()
    p.wait_for_function("document.querySelector('#galleryStatus').textContent.includes('Refresh the course')",timeout=3500)
    print('New holder changed course and stale snapshot was rejected')
    browser.close()
