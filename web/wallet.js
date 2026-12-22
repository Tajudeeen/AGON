    // V9 devnet gallery. Wallet actions are opt-in and independent of practice.
    (() => {
      const status=el('galleryStatus'), list=el('galleryList'), review=el('galleryReview');
      const pid='Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV';
      const digest='d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3',currentDigest='1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09';
      const crests=['Wolf','Viper','Owl','Stag'];
      // BEGIN AGON RPC
      function devnetTransport(notify,request=fetch,wait=ms=>new Promise(ok=>setTimeout(ok,ms)),now=Date.now){
        const genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
        const routes=['https://api.devnet.solana.com','https://solana-devnet.gateway.tatum.io']
          .map(url=>({url,ready:0,verified:0}));
        const cache=new Map();
        let shared=null,skipUntil=0;
        async function publicRead(body){
          if(typeof location==='undefined'||location.protocol!=='https:'||now()<skipUntil)return;
          const pair=body.method==='getMultipleAccounts'&&body.params?.[0]?.length===2&&
            body.params[0][0]===pid&&body.params[0][1]==='3Z2Zw8Vyyx5wTrAxFs5vF7XbTvRbAQJ1ttQbTJXbeaws'&&
            body.params[1]?.commitment==='finalized'&&!body.params[1]?.dataSlice&&!body.params[1]?.minContextSlot;
          const rent=body.method==='getMinimumBalanceForRentExemption'?[72,80].indexOf(body.params[0]):-1;
          if(!pair&&rent<0&&body.method!=='getGenesisHash')return;
          if(!shared||Math.abs(now()-shared.asOf)>=20000){
            const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),13500);
            try{
              const r=await request('https://agon-gallery.onrender.com/preflight',{
                credentials:'omit',redirect:'error',cache:'no-store',signal:abort.signal});
              if(!r.ok)throw Error();
              const data=await r.json();
              if(data.genesis!==genesis||!Number.isSafeInteger(data.slot)||!Number.isSafeInteger(data.asOf)||
                Math.abs(now()-data.asOf)>20000||data.accounts?.length!==2||
                !data.accounts.every(a=>a?.data?.[1]==='base64'&&a.data[0].length<70000)||
                data.rents?.length!==2||!data.rents.every(n=>Number.isSafeInteger(n)&&n>0&&n<=5000000))throw Error();
              shared=data;
            }catch{shared=null;skipUntil=now()+30000;return}finally{clearTimeout(timer)}
          }
          // connect() still verifies loader, address and SHA-256 before any wallet access.
          if(pair)return response(body.id,{context:{slot:shared.slot},value:shared.accounts});
          if(rent>=0)return response(body.id,shared.rents[rent]);
          return response(body.id,genesis);
        }
        let current=0,queue=Promise.resolve();
        function response(id,result){
          return new Response(JSON.stringify({jsonrpc:'2.0',id,result}),{headers:{'Content-Type':'application/json'}});
        }
        async function post(route,body){
          const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8500);
          try{
            const r=await request(route.url,{method:'POST',credentials:'omit',redirect:'error',
              headers:{'Content-Type':'application/json'},signal:abort.signal,body:JSON.stringify(body)});
            const json=await r.json().catch(()=>null);
            const code=Number(json?.error?.code);
            if(r.status===429||code===429||/rate limit|too many requests/i.test(json?.error?.message||'')){
              const value=r.headers.get('Retry-After');
              const delay=value&&(/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-now());
              route.ready=now()+Math.max(5000,delay||0);
              throw Error('rate limit');
            }
            if(!r.ok||!json||json.id!==body.id||json.jsonrpc!=='2.0'||
                (!('result' in json)&&!json.error)||[-32005,-32004,-32601].includes(code)||
                /paid plan|unavailable|not supported/i.test(json.error?.message||''))throw Error('provider unavailable');
            return json;
          }finally{clearTimeout(timer)}
        }
        async function perform(body){
          const fixed=await publicRead(body);
          if(fixed)return fixed;
          const write=body.method==='sendTransaction',started=now();
          let reason='unavailable';
          for(let n=0;n<5;n++){
            if(routes[current].ready>now())current=routes[0].ready<=routes[1].ready?0:1;
            const route=routes[current],delay=Math.max(0,route.ready-now());
            if(now()-started+delay>20000||!Number.isFinite(delay))break;
            if(n||delay)notify(delay?'Retrying devnet in '+Math.ceil(delay/1000)+'s…':'Checking the backup devnet connection…');
            if(delay)await wait(delay);
            let sending=false;
            try{
              if(route.verified<=now()){
                const check=await post(route,{jsonrpc:'2.0',id:body.id,method:'getGenesisHash',params:[]});
                if(check.result!==genesis){route.ready=Infinity;throw Error('network mismatch')}
                route.verified=now()+60000;
              }
              if(body.method==='getGenesisHash')return response(body.id,genesis);
              const key=body.method+JSON.stringify(body.params);
              const saved=cache.get(key);
              if(saved&&saved.until>now())return response(body.id,saved.value);
              sending=write;
              const json=await post(route,body);
              if(!json.error){
                const ttl=body.method==='getMinimumBalanceForRentExemption'?60000:
                  body.method==='getProgramAccounts'?8000:0;
                if(ttl)cache.set(key,{value:json.result,until:now()+ttl});
              }
              return new Response(JSON.stringify(json),{headers:{'Content-Type':'application/json'}});
            }catch(e){
              reason=e.message;
              route.ready=Math.max(route.ready,now()+Math.min(8000,750*2**n));
              current=1-current;
              if(sending)throw Error('Submission uncertain. Check the saved transaction before signing again.');
            }
          }
          const seconds=Math.ceil((Math.min(...routes.map(r=>r.ready))-now())/1000);
          if(!Number.isFinite(seconds))throw Error('Devnet identity check failed. No transaction sent.');
          const step=({getGenesisHash:'Network check',getMultipleAccounts:'Account check',
            getLatestBlockhash:'Transaction preparation',getSignatureStatuses:'Confirmation',
            getMinimumBalanceForRentExemption:'Rent estimate'})[body.method]||'Devnet request';
          throw Error(step+' paused. '+(reason==='rate limit'?'The last request was rate limited.':'No connection available.')+
            ' Retry in '+Math.max(1,seconds)+'s. Practice still works.');
        }
        const transport=(_,options)=>{
          const body=JSON.parse(options.body);
          const work=queue.then(()=>perform(body));
          queue=work.catch(()=>{});
          return work;
        };
        transport.clear=()=>{cache.clear();shared=null};
        return transport;
      }
      // END AGON RPC
      const transport=devnetTransport(message=>status.textContent=message);
      let connection;
      let sdk,active=false;
      async function connect(){
        if(!sdk)sdk=new Promise((resolve,reject)=>{
          const s=document.createElement('script');
          s.src='https://cdn.jsdelivr.net/npm/@solana/web3.js@1.98.4/lib/index.iife.min.js';
          s.crossOrigin='anonymous';
          s.integrity='sha384-I45YF+S0YGWIolUyTksLk9TNtTqaDgZg8e6T1OoBoJvvFmphqYNIPZw3Kl0TkZNN';
          s.onload=()=>resolve(window.solanaWeb3);
          s.onerror=()=>{sdk=null;reject(Error('Unable to verify the wallet library. Retry.'))};
          document.head.append(s);
        });
        const w=await sdk,program=new w.PublicKey(pid);
        const rpc=connection??=new w.Connection('https://api.devnet.solana.com',
          {commitment:'finalized',fetch:transport,disableRetryOnRateLimit:true});
        const loader=new w.PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
        const [address]=w.PublicKey.findProgramAddressSync([program.toBytes()],loader);
        if(await rpc.getGenesisHash()!=='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')throw Error('Unexpected network.');
        const [p,d]=await rpc.getMultipleAccountsInfo([program,address]);
        if(!p?.executable||!p.owner.equals(loader)||!p.data.subarray(4).equals(address.toBuffer())||
           !d?.owner.equals(loader)||d.data.readUInt32LE(0)!==3)throw Error('Program identity mismatch.');
        const b=d.data.subarray(45);
        const length=b.length>=40136&&b.subarray(39816,40136).some(Boolean)?40136:39816;
        const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b.subarray(0,length))),
          v=>v.toString(16).padStart(2,'0')).join('');
        if(h!==(length===40136?currentDigest:digest)||b.subarray(length).some(Boolean))throw Error('The deployed program is not verified. Practice is available.');
        return {w,rpc,program,current:h===currentDigest};
      }
      function node(tag,text){
        const n=document.createElement(tag);n.textContent=text;return n;
      }
      function explorer(kind,key,label){
        const a=node('a',label);
        a.href='https://explorer.solana.com/'+kind+'/'+key+'?cluster=devnet';
        a.target='_blank';a.rel='noopener noreferrer';a.style.color='#ddf87a';return a;
      }
      function describe(rules){
        return rules.map((v,i)=>(i+1)+'. '+conds[Math.floor(v/5)]+' → '+actions[v%5]).join(' · ');
      }
      async function run(task){
        if(active)return;
        active=true;review.replaceChildren();
        status.textContent='Verifying finalized devnet program…';
        try{await task(await connect())}
        catch(e){status.textContent=e.message+(pending?' Use Check publication to resume.':'')}
        finally{active=false}
      }
      async function matchHistory(ctx,strategy){
        const key=new ctx.w.PublicKey(strategy);
        const original=await ctx.rpc.getAccountInfo(key,'finalized');
        const rows=await ctx.rpc.getProgramAccounts(ctx.program,{commitment:'finalized',filters:[{dataSize:656},{memcmp:{offset:8,bytes:strategy}}]});
        const counts=[0,0,0],players=new Set(),history=[];
        let voids=0,pending=0,invalid=0;
        for(const {account,pubkey} of rows){
          if(account.data[0]===3){voids++;continue}
          if([1,4].includes(account.data[0])){pending++;continue}
          try{
            const item=await replayAccount(ctx,account,original);
            if(!item?.strategy.equals(key)||!Number.isFinite(new Date(item.start*1000).valueOf()))throw Error();
            counts[item.result]++;players.add(item.player);history.push({...item,pubkey,attack:[...account.data.subarray(216,219)]});
          }catch{invalid++}
        }
        return {counts,players,history,voids,pending,invalid};
      }
      const followed=()=>clubList("following").filter(k=>typeof k==="string"&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(k)).slice(0,5);
      el("refreshWatch").onclick=async()=>{
        const out=el("watchResults"),keys=followed();
        if(!keys.length){out.textContent="Follow a strategy in Find a rival first.";return}
        el("refreshWatch").disabled=true;
        out.textContent="Checking finalized matches…";
        try{
          const ctx=await connect();
          out.textContent="Recomputed from devnet accounts. Price timing remains unverified.";
          for(const key of keys){
            const heading=node("p","");
            heading.append(explorer("address",key,key.slice(0,8)+" ↗"));out.append(heading);
            try{
              const {history,voids,pending,invalid}=await matchHistory(ctx,key);
              heading.append(" · "+history.length+" complete · "+pending+" pending · "+voids+" void · "+invalid+" excluded");
              for(const h of history.sort((a,b)=>b.start-a.start).slice(0,10)){
                const row=node("p",""),id=String(h.pubkey);
                row.append(explorer("address",id,new Date(h.start*1000).toISOString().slice(0,16).replace("T"," ")+" UTC ↗"),
                  " · "+["Draw","Defender won","Challenger won"][h.result]+" · "+h.player.slice(0,8)+"… ",
                  clubButton("Practice vs challenger",()=>{
                    if(busy)return;
                    rivals[3]=["Echo",h.attack];enemy=3;idx=recordedId;
                    el("inbox").close();setup();window.scrollTo(0,0);
                  }));
                out.append(row);
              }
            }catch{heading.append(" · Match history unavailable. Refresh to retry.")}
          }
        }catch{out.textContent="Devnet unavailable. Your follows are saved. Try refreshing later."}
        finally{el("refreshWatch").disabled=false}
      };
      // Opening a link never connects a wallet or requests a signature.
      if(location.hash.startsWith("#course=")){
        const confirm=node("button","Check holder course");
        el("daily").prepend(confirm);
        confirm.onclick=()=>run(async ctx=>{
          const [key,title,day,crest,revision,...extra]=new URLSearchParams(location.hash.slice(1)).get("course").split(".");
          confirm.textContent="Course unavailable · Retry";
          if(extra.length||day!==String(today()))throw Error("Course expired.");
          const fresh=await titleState(ctx,new ctx.w.PublicKey(key),new ctx.w.PublicKey(title));
          if(busy||day!==String(today())||crest!==String(fresh.crest)||revision!==base58(fresh.revision))throw Error("Course changed or expired.");
          rivals[3]=[crests[fresh.crest],[...fresh.s.data.subarray(1,4)],{
            strategy:key,title,creator:base58(fresh.s.data.subarray(8,40)),crest:crests[fresh.crest]}];
          enemy=3;idx=dailyIndex(fresh.crest);setup();window.scrollTo(0,0);
          el("status").append(" Holder course checked · Local practice.");
          confirm.textContent="Check holder course";status.textContent="Course checked.";
        });
      }
      let directUntil=0;
      async function directory(){
        // A public snapshot is for browsing only. Never use it to authorize a write.
        if(Date.now()>=directUntil){
          const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),4500);
          try{
            const r=await fetch('https://agon-gallery.onrender.com/gallery',{
              credentials:'omit',redirect:'error',signal:abort.signal,cache:'no-store'});
            if(!r.ok)throw Error('relay unavailable');
            const {digest:version,asOf,rows,slot}=await r.json();
            if(![digest,currentDigest].includes(version)||!Number.isSafeInteger(slot)||!Number.isSafeInteger(asOf)||
              Math.abs(Date.now()-asOf)>120000||!Array.isArray(rows)||rows.length>40)throw Error('snapshot');
            const parse=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
            return {slot,cached:true,records:rows.map(([a,b,s,t])=>[a,b,parse(s),parse(t)])};
          }catch{status.textContent='Checking the gallery directly on devnet…'}
          finally{clearTimeout(timer)}
        }
        const {rpc,w,program}=await connect();
        const rows=await rpc.getProgramAccounts(program,{filters:[{dataSize:72},{memcmp:{offset:0,bytes:'3'}}]});
        const keys=rows.slice(0,40).flatMap(x=>[x.pubkey,new w.PublicKey(x.account.data.subarray(40))]);
        if(!keys.length)return {records:[]};
        const {value,context}=await rpc.getMultipleAccountsInfoAndContext(keys,'finalized');
        const records=[];
        for(let i=0;i<keys.length;i+=2){
          const s=value[i],t=value[i+1];
          if(!s||!t||s.executable||t.executable||!s.owner.equals(program)||!t.owner.equals(program))continue;
          records.push([String(keys[i]),String(keys[i+1]),s.data,t.data]);
        }
        return {records,slot:context.slot};
      }
      el('findTitles').onclick=async()=>{
        if(active)return;
        active=true;
        const browse=el('findTitles');
        browse.disabled=true;list.setAttribute('aria-busy','true');
        status.textContent='Reading the latest gallery…';
        const slow=setTimeout(()=>status.textContent='Still connecting to devnet. You can play practice while you wait.',3500);
        try{
          const {records,slot,cached}=await directory();
          const cards=document.createDocumentFragment();
          for(const [strategy,title,s,t] of records){
            if(s.length!==72||t.length!==80||s[0]!==2||t[0]!==1||!crests[t[1]]||
                base58(s.subarray(40))!==title||base58(t.subarray(8,40))!==strategy)continue;
            const rules=[...s.subarray(1,4)];
            if(!validRules(rules))continue;
            const creator=base58(s.subarray(8,40)),holder=base58(t.subarray(40,72));
            const card=node('section',''),play=node('button','Practice against these rules');
            card.style.cssText='padding:16px 0;border-top:1px solid #ffffff24;overflow-wrap:anywhere';
            play.onclick=()=>{
              if(busy)return;
              rivals[3]=[crests[t[1]],rules.slice(),{strategy,creator,title,crest:crests[t[1]]}];enemy=3;setup();
              el('heading').scrollIntoView({block:'start'});
            };
            card.append(explorer('address',strategy,crests[t[1]]+' · '+encodeRules(rules)+' · '+strategy.slice(0,6)+' ↗'),
              node('p',describe(rules)),node('small','Creator '+creator),node('br',''),
              node('small','Holder '+holder),node('br',''),explorer('address',title,'Inspect title ↗'),node('p',''),play);
            const displayedCrest=t[1],daily=node('button','Play '+crests[displayedCrest]+' daily course');
            daily.onclick=()=>run(async ctx=>{
              const fresh=await titleState(ctx,new ctx.w.PublicKey(strategy),new ctx.w.PublicKey(title));
              if(busy||fresh.crest!==displayedCrest||!rules.every((v,i)=>v===fresh.s.data[1+i]))throw Error('Refresh the course first.');
              rivals[3]=[crests[t[1]],rules.slice(),{strategy,creator,title,crest:crests[t[1]]}];enemy=3;
              idx=dailyIndex(fresh.crest);setup();window.scrollTo(0,0);
              el('status').append(node('p','Holder course · '+crests[fresh.crest]+' · Recorded practice. Results are local.'));
            });
            const profile=node('button','Check match record');
            const report=node('div','');
            profile.onclick=()=>run(async ctx=>{
              report.textContent='Reading finalized matches…';
              try{
                const {counts,players,history,voids,pending,invalid}=await matchHistory(ctx,strategy);
                report.replaceChildren(node('p',counts[1]+' wins · '+counts[0]+' draws · '+counts[2]+' losses · '+players.size+' challenger wallets'),
                  node('p',voids+' void · '+pending+' pending · '+invalid+' excluded. Finalized account calculations only. Timing fairness is unverified.'));
                for(const h of history.sort((a,b)=>b.start-a.start)){
                  const line=node('p','');
                  line.append(explorer('address',h.pubkey,new Date(h.start*1000).toISOString()+' · '+['Draw','Win','Loss'][h.result]+' ↗'));report.append(line);
                }
                status.textContent='Record checked. Local practice is excluded.';
              }catch(e){report.textContent='Record unavailable. Retry when devnet responds.';throw e}
            });
            const follow=node("button",followed().includes(strategy)?"Unfollow":"Follow");
            follow.onclick=()=>{
              const keys=followed(),remove=keys.includes(strategy);
              if(!remove&&keys.length>=5){report.textContent="Follow up to five. Unfollow a rival first.";return}
              save("following",remove?keys.filter(k=>k!==strategy):[...keys,strategy]);
              const watching=followed().includes(strategy);
              follow.textContent=watching?"Unfollow":"Follow";
              report.textContent=watching===remove?"Storage unavailable.":watching?"Following. Open Inbox to check for matches.":"Removed from inbox.";
              el("watchResults").replaceChildren();
            };
            const link=node("input","");link.readOnly=true;link.hidden=true;link.setAttribute("aria-label","Course link");
            link.id="host-"+strategy;link.style.maxWidth="100%";
            const share=node("button","Share holder course");
            share.onclick=()=>run(async ctx=>{
              const fresh=await titleState(ctx,new ctx.w.PublicKey(strategy),new ctx.w.PublicKey(title));
              const value=[strategy,title,today(),fresh.crest,base58(fresh.revision)].join(".");
              await copyClubLink("course",value,link.id,share);
              status.textContent="Course link expires at midnight UTC or when the title changes.";
            });
            card.append(profile,follow,report,share,link);
            card.append(daily,titleTools(strategy,title),hostTools(strategy,title,t[1]));
            cards.append(card);
          }
          list.replaceChildren(cards);
          const source=cached?'Gallery snapshot':'Direct devnet read';
          status.textContent=source+(slot?' · slot '+slot:'')+(list.childElementCount?
            ' · '+list.childElementCount+' titles shown (up to 40). Practice uses recorded prices.':
            ' · No finalized titles yet. Review your rules to publish the first.');
        }catch(e){
          status.textContent=e.message+(list.childElementCount?' Showing the previous snapshot.':'');
        }finally{clearTimeout(slow);active=false;browse.disabled=false;list.removeAttribute('aria-busy');browse.textContent=list.childElementCount?'Refresh strategies':'Retry gallery'}
      };
      // The receiver reconstructs a single title instruction using independently read state.
      function hostTools(strategy,title,current){
        const group=document.createElement('details');
        group.append(node('summary','Choose the daily course · Holder only'),
          node('p','Each crest selects a different daily set of recorded prices. Only the current holder can change this choice. Devnet network fees apply. Anyone can copy the rules.'));
        const label=node('label','New course ');
        const select=document.createElement('select');
        crests.forEach((name,i)=>select.add(new Option(name,String(i))));
        select.value=String(current);
        const check=node('button','Review course change');
        label.append(select);group.append(label,check);
        check.onclick=()=>run(async({w,rpc,program})=>{
          const S=new w.PublicKey(strategy),T=new w.PublicKey(title);
          const chosen=Number(select.value);
          const {holder,revision,crest}=await titleState({w,rpc,program},S,T);
          if(chosen===crest||!crests[chosen])throw Error('Choose another course first.');
          const approve=node('button','Change course with Phantom');
          status.textContent='Change '+title+' from '+crests[crest]+' to '+crests[chosen]+'. Only '+holder+' can sign.';
          review.append(approve);review.scrollIntoView({block:'center'});
          approve.onclick=()=>run(async ctx=>{
            const wallet=window.phantom?.solana;
            if(!wallet?.signTransaction||String((await wallet.connect()).publicKey)!==String(holder))throw Error('Connect the current title holder.');
            const fresh=await titleState(ctx,S,T);
            if(!fresh.holder.equals(holder)||!revision.equals(fresh.revision))throw Error('Title changed. Refresh the gallery.');
            const data=new Uint8Array(10);data.set([4,chosen]);data.set(revision,2);
            const block=await ctx.rpc.getLatestBlockhash('confirmed');
            const tx=new w.Transaction({feePayer:holder,recentBlockhash:block.blockhash});
            tx.add(new w.TransactionInstruction({programId:program,data,keys:[T,S,holder].map((pubkey,j)=>({pubkey,isSigner:j===2,isWritable:j===0}))}));
            const expected=tx.serializeMessage();
            const signed=w.Transaction.from((await wallet.signTransaction(tx)).serialize());
            if(!signed.serializeMessage().equals(expected)||!signed.verifySignatures()||String(wallet.publicKey)!==String(holder))
              throw Error('Wallet or message changed.');
            const sig=base58(signed.signature);
            review.append(explorer('tx',sig,'Inspect course change ↗'));
            if(await ctx.rpc.sendRawTransaction(signed.serialize(),{preflightCommitment:'confirmed',maxRetries:2})!==sig)throw Error('Check the receipt before retrying.');
            for(let i=0;i<12;i++){
              await new Promise(ok=>setTimeout(ok,2200));
              const r=(await ctx.rpc.getSignatureStatuses([sig])).value[0];
              if(r?.err)throw Error('Course change rejected. Refresh the gallery.');
              if(r?.confirmationStatus!=='finalized')continue;
              const after=await titleState(ctx,S,T);
              if(after.crest!==chosen||!after.holder.equals(holder)||
                 new DataView(Uint8Array.from(after.revision).buffer).getBigUint64(0,true)!==new DataView(Uint8Array.from(revision).buffer).getBigUint64(0,true)+1n)throw Error('Recheck this title in the gallery.');
              transport.clear();directUntil=Date.now()+20000;
              status.textContent='Course change finalized. Browse again to see the new course.';return;
            }
            status.textContent='Still pending. Inspect the receipt before retrying.';
          });
        });
        return group;
      }
      async function titleState(ctx,strategy,title){
        const {w,rpc,program}=ctx;
        const [s,t]=await rpc.getMultipleAccountsInfo([strategy,title],'finalized');
        if(!s?.owner.equals(program)||!t?.owner.equals(program)||s.executable||t.executable||
          s.data.length!==72||t.data.length!==80||s.data[0]!==2||t.data[0]!==1||
          !s.data.subarray(40).equals(title.toBuffer())||!t.data.subarray(8,40).equals(strategy.toBuffer()))
          throw Error('Title identity mismatch.');
        const holder=new w.PublicKey(t.data.subarray(40,72));
        const revision=t.data.constructor.from(t.data.subarray(72)),crest=t.data[1];
        if(!crests[crest]||!validRules([...s.data.subarray(1,4)]))throw Error('Invalid strategy.');
        return {revision,crest,holder,s,t};
      }
      async function transferTx(ctx,strategy,title,recipient,blockhash){
        const {w,program}=ctx;
        const {s,t,holder}=await titleState(ctx,strategy,title);
        if(!w.PublicKey.isOnCurve(recipient.toBytes())||new Set([strategy,title,holder,recipient].map(String)).size!==4)
          throw Error('Use a different recipient wallet.');
        const data=new Uint8Array(10);data[0]=5;data.set(t.data.subarray(72),2);
        const tx=new w.Transaction({feePayer:holder,recentBlockhash:blockhash});
        tx.add(new w.TransactionInstruction({programId:program,data,
          keys:[title,strategy,holder,recipient].map((pubkey,i)=>({pubkey,isSigner:i>=2,isWritable:i===0}))}));
        return {tx,holder,creator:s.data.subarray(8,40),rules:s.data.subarray(1,4)};
      }
      function titleTools(strategy,title){
        const group=document.createElement('details');
        group.append(node('summary','Transfer or accept this title'));
        const field=document.createElement('textarea');
        field.rows=3;field.style.width='100%';
        field.placeholder='Recipient address or signed offer';
        field.setAttribute('aria-label',field.placeholder);
        const offer=node('button','Prepare transfer'),accept=node('button','Review offer');
        group.append(node('p','Only the crest changes hands. The original author and rules stay fixed. The holder pays the devnet fee. Both wallets must sign before the blockhash expires.'),field,offer,accept);
        function prepare(receiving){
          return run(async ctx=>{
            const {w,rpc}=ctx, S=new w.PublicKey(strategy),T=new w.PublicKey(title);
            const input=field.value.trim();
            if(!input||input.length>1900)throw Error('Enter a recipient address or a recent signed offer.');
            const packet=receiving?w.Transaction.from(Uint8Array.from(atob(input),c=>c.charCodeAt(0))):null;
            const recipient=receiving?packet.instructions[0].keys[3].pubkey:new w.PublicKey(input);
            const hash=receiving?packet.recentBlockhash:(await rpc.getLatestBlockhash('confirmed')).blockhash;
            const {tx,holder,creator,rules}=await transferTx(ctx,S,T,recipient,hash);
            const expected=tx.serializeMessage();
            if(receiving&&(!packet.serializeMessage().equals(expected)||!packet.signature||!packet.verifySignatures(false)))
              throw Error('Stale, altered or unsigned offer.');
            const approve=node('button',receiving?'Accept and send with Phantom':'Sign offer with Phantom');
            status.textContent='Transfer crest '+title+' from '+holder+' to '+recipient+'. No market assets move.';
            review.append(approve);
            review.scrollIntoView({block:'center'});
            approve.onclick=()=>run(async fresh=>{
              const check=await transferTx(fresh,S,T,recipient,hash);
              if(!check.tx.serializeMessage().equals(expected)||!(await fresh.rpc.isBlockhashValid(hash,'confirmed')).value)
                throw Error('Title changed or offer expired. Start again.');
              const wallet=window.phantom?.solana;
              const signer=receiving?recipient:holder;
              if(!wallet?.signTransaction||String((await wallet.connect()).publicKey)!==String(signer))
                throw Error('Connect the required wallet '+signer);
              const signed=w.Transaction.from((await wallet.signTransaction(packet||tx)).serialize({requireAllSignatures:false}));
              if(!signed.serializeMessage().equals(expected)||!signed.signature||!signed.verifySignatures(receiving)||String(wallet.publicKey)!==String(signer))
                throw Error('Signature or message mismatch.');
              if(!receiving){
                field.value=btoa(String.fromCharCode(...signed.serialize({requireAllSignatures:false})));
                field.focus();field.select();
                status.textContent='Send the selected offer to the recipient. They paste it under this title and choose Review offer. It expires shortly.';
                return;
              }
              const sig=base58(signed.signature);
              review.append(explorer('tx',sig,'Inspect transfer ↗'));
              status.textContent='Waiting for finalization. Keep this receipt.';
              if(await fresh.rpc.sendRawTransaction(signed.serialize(),{maxRetries:2,preflightCommitment:'confirmed'})!==sig)
                throw Error('Check the receipt before retrying.');
              for(let i=0;i<12;i++){
                await new Promise(ok=>setTimeout(ok,2500));
                const receipt=(await fresh.rpc.getSignatureStatuses([sig])).value[0];
                if(receipt?.err)throw Error('Transfer failed. Check the receipt.');
                if(receipt?.confirmationStatus!=='finalized')continue;
                const confirmed=await transferTx(fresh,S,T,holder,hash);
                if(!confirmed.holder.equals(recipient)||!confirmed.creator.equals(creator)||!confirmed.rules.equals(rules))
                  throw Error('Recheck the title and its author.');
                transport.clear();directUntil=Date.now()+20000;
                status.textContent='Transfer finalized. Holder verified. Original creator and rules unchanged. Browse again to refresh.';
                field.value='';return;
              }
              status.textContent='Finalization pending. Check the receipt and refresh the gallery before any retry.';
            });
          });
        }
        offer.onclick=()=>prepare(false);accept.onclick=()=>prepare(true);
        return group;
      }
      el('checkMatch').onclick=()=>run(async({w,program,rpc})=>{
        const address=new w.PublicKey(el('matchID').value.trim());
        const m=await rpc.getAccountInfo(address,'finalized');
        if(!m?.owner.equals(program)||m.executable||m.data.length!==656)throw Error('No finalized AGON match here. Delegated duels must return to Solana first.');
        review.append(explorer('address',address,'Inspect match account ↗'));
        const checked=await replayAccount({w,program,rpc},m);
        if(!checked)return;
        const {result,scores,strategy}=checked;
        status.textContent=['Draw','Strategy ahead','Challenger ahead'][result]+'. Both scores and ten decisions match the 35 stored prices. This checks the calculation only.';
        review.append(node('p',scores.map(v=>String(v/1000000000n)+'.'+String(v%1000000000n).padStart(9,'0')).join(' vs ')+' points'),
          explorer('address',strategy,'View original strategy ↗'));
      });
      async function replayAccount({w,program,rpc},m,original){
        if(!m?.owner.equals(program)||m.executable||m.data.length!==656)throw Error('Invalid match');
        const b=m.data;

        if(b[0]===3){status.textContent='Void match. No winner.';return}
        if(b[0]===4){status.textContent='Waiting for the random draw. Recheck this same address. If the callback expires, ask the operator to void the match.';return}
        if(b[0]===1){status.textContent='Match open. Ask the operator to check the scheduled readings. Keep this address and recheck after settlement.';return}
        if(b[0]!==2||b[1]!==7)throw Error('Unrecognized match state. No result verified.');
        const strategy=new w.PublicKey(b.subarray(8,40));
        const s=original??await rpc.getAccountInfo(strategy,'finalized');
        if(!s?.owner.equals(program)||s.executable||s.data.length!==72||s.data[0]!==2||
          !s.data.subarray(1,4).equals(b.subarray(144,147)))throw Error('Stored rules differ.');
        const u64=i=>new DataView(b.buffer,b.byteOffset+i,8).getBigUint64(0,true);
        const prices=Array.from({length:7},(_,t)=>Array.from({length:5},(_,j)=>u64(224+40*t+j*8)));
        if(prices.flat().some(v=>v<=0n||v>10000000000000000n))throw Error('Invalid price.');
        const scores=[80,152].map(i=>{
          const rules=[...b.subarray(i+64,i+67)];
          if(!validRules(rules))throw Error('Invalid rules.');
          const side=portfolio(rules,prices);
          if([BigInt(side.final),side.peak,...side.positions].some((v,j)=>v!==u64(i+8*j))||
             side.steps.some((step,j)=>(step.rule??255)!==b[i+67+j]))throw Error('Decision replay mismatch.');
          return BigInt(side.final);
        });
        const result=scores[0]===scores[1]?0:scores[0]>scores[1]?1:2;
        if(result!==b[2])throw Error('Outcome mismatch.');
        return {scores,result,strategy,player:String(new w.PublicKey(b.subarray(40,72))),start:Number(u64(72))};
      }
      const pendingKey='agon:v9:pending-title';
      let pending=null;
      function base58(bytes){
        const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
        let n=bytes.reduce((a,v)=>a*256n+BigInt(v),0n),out='';
        for(;n;n/=58n)out=alphabet[Number(n%58n)]+out;
        for(const b of bytes){if(b)break;out='1'+out}
        return out;
      }
      function remember(record){
        pending=record;
        try{
          if(record)localStorage.setItem(pendingKey,JSON.stringify(record));
          else localStorage.removeItem(pendingKey);
        }catch{}
        el('issueTitle').textContent=pending?'Check publication':'Review my rules';
      }
      try{
        const saved=JSON.parse(localStorage.getItem(pendingKey));
        if(saved&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(saved.sig)&&decodeRules(saved.code)&&
          Number.isSafeInteger(saved.expiry)){
          remember(saved);
          status.textContent='A publication needs checking. No new signature required.';
        }
      }catch{}
      async function recover({w,rpc,program},attempts=1){
        const {sig,keys,owner,code,expiry}=pending;
        const [address,title]=keys.map(x=>new w.PublicKey(x)),payer=new w.PublicKey(owner);
        review.replaceChildren(explorer('tx',sig,'Check transaction ↗'));
        status.textContent='Checking your signed publication…';
        for(let i=0;i<attempts;i++){
          if(i)await new Promise(ok=>setTimeout(ok,Math.min(2000*i,5000)));
          const found=(await rpc.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0];
          if(found?.confirmationStatus==='finalized'){
            if(found.err){remember(null);throw Error('Publication failed on devnet. Inspect the receipt.')}
            break;
          }
          if(i+1<attempts)continue;
          if(found||await rpc.getBlockHeight('finalized')<=expiry){
            status.textContent='Still waiting. Use Check publication to resume without signing again.';return;
          }
          const [a,b]=await rpc.getMultipleAccountsInfo([address,title],'finalized');
          if(!a&&!b){
            remember(null);
            throw Error('The transaction expired. Neither account was found. Check the receipt before trying again.');
          }
        }
        const [s,t]=await rpc.getMultipleAccountsInfo([address,title],'finalized');
        if(!s?.owner.equals(program)||!t?.owner.equals(program)||s.executable||t.executable||
          s.data.length!==72||t.data.length!==80||s.data[0]!==2||t.data[0]!==1||
          !s.data.subarray(40).equals(title.toBuffer())||!t.data.subarray(8,40).equals(address.toBuffer())||
          !s.data.subarray(8,40).equals(payer.toBuffer())||!t.data.subarray(40,72).equals(payer.toBuffer())||
          code!==encodeRules([...s.data.subarray(1,4)]))
          throw Error('Finalized accounts have not verified. Check publication again.');
        remember(null);
        transport.clear();
        directUntil=Date.now()+20000;
        const subscriptions=followed();
        if(subscriptions.length<5&&!subscriptions.includes(String(address)))save("following",[String(address),...subscriptions]);
        status.textContent="Strategy and title verified. "+(followed().includes(String(address))?
          "Refresh your inbox for returned matches.":"Browse to see your rules.");
      }
      el('issueTitle').onclick=()=>run(async({w,rpc,program})=>{
        if(pending)return recover({w,rpc,program});
        const rules=mine.slice(),code=encodeRules(rules);
        const rents=await Promise.all([72,80].map(n=>rpc.getMinimumBalanceForRentExemption(n)));
        const total=rents[0]+rents[1];
        if(!Number.isSafeInteger(total)||total<=0||total>10000000)throw Error('Unexpected rent estimate.');
        status.textContent='Public rules · '+code+' · '+total/1e9+' devnet SOL for account rent plus network fees. Rules are permanent.';
        const sign=node('button','Publish with Phantom');
        review.append(node('p',describe(rules)),sign);
        sign.onclick=()=>run(async({w,program,rpc})=>{
          if(code!==encodeRules(mine))throw Error('Rules changed. Review them again.');
          const wallet=window.phantom?.solana;
          if(!wallet?.signTransaction)throw Error('Open in Phantom on devnet to publish.');
          const {publicKey}=await wallet.connect();
          const payer=new w.PublicKey(publicKey.toBytes()),pair=[w.Keypair.generate(),w.Keypair.generate()];
          const latest=await rpc.getLatestBlockhash('confirmed');
          const tx=new w.Transaction({feePayer:payer,recentBlockhash:latest.blockhash});
          pair.forEach((k,i)=>tx.add(w.SystemProgram.createAccount({fromPubkey:payer,newAccountPubkey:k.publicKey,
            space:i?80:72,lamports:rents[i],programId:program})));
          tx.add(new w.TransactionInstruction({programId:program,keys:[...pair.map(k=>({pubkey:k.publicKey,isSigner:true,isWritable:true})),
            {pubkey:payer,isSigner:true,isWritable:false}],data:Uint8Array.from([0,...rules])}));
          tx.partialSign(...pair);
          const expected=tx.serializeMessage();
          status.textContent='Review two account creations and your strategy in Phantom.';
          const signed=w.Transaction.from((await wallet.signTransaction(tx)).serialize());
          if(!signed.serializeMessage().equals(expected)||!signed.verifySignatures()||String(wallet.publicKey)!==String(payer))
            throw Error('Wallet or transaction changed. Nothing was sent.');
          const sig=base58(signed.signature);
          remember({sig,keys:pair.map(k=>String(k.publicKey)),owner:String(payer),code,expiry:latest.lastValidBlockHeight});
          review.append(explorer('tx',sig,'Check transaction ↗'));
          try{
            const returned=await rpc.sendRawTransaction(signed.serialize(),{preflightCommitment:'confirmed',maxRetries:3});
            if(returned!==sig)throw Error('Unexpected signature');
          }catch(e){
            if(e instanceof w.SendTransactionError && /simulation failed/i.test(e.message)){
              remember(null);review.replaceChildren();
              throw Error('Devnet rejected the simulation before broadcast. '+e.message.split('Logs:')[0].slice(0,200));
            }
            status.textContent='Checking whether the signed transaction reached devnet…';
          }
          await recover({w,rpc,program},6);
        });
      });
    })();
