    // BEGIN FORWARD
    const marketKeys=['SysvarC1ock11111111111111111111111111111111','71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr','5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG','ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu','6ghNHfjf5YP1aKtpAfdHK1KrtKEm5Ww6SaDffDTxf5xX','Gi5NTTpv9bzBQTgjKyqczJPtSbH1ojebLFgRrP3JKZYZ'];
    function decodeMarket(result,previous,first,index){
      const slot=result?.context?.slot,rows=result?.value;
      const check=(ok)=>{if(!ok)throw Error('Invalid or stale market sample.')};
      check(Number.isSafeInteger(slot)&&slot>(previous?.slot||0)&&rows?.length===6);
      const bytes=a=>{
        check(a&&!a.executable&&a.data?.[1]==='base64'&&a.data[0].length<=208);
        return Uint8Array.from(atob(a.data[0]),c=>c.charCodeAt(0));
      };
      const clock=bytes(rows[0]);
      check(clock.length===40&&rows[0].owner==='Sysvar1111111111111111111111111111111111111');
      const view=new DataView(clock.buffer);
      const now=Number(view.getBigInt64(32,true));
      check([BigInt(slot),BigInt(slot)+1n].includes(view.getBigUint64(0,true))&&Math.abs(Date.now()/1000-now)<=8);
      if(index)check(Math.abs(now-first.now-15*index)<=3);
      const stamps=[];
      const prices=rows.slice(1).map((a,i)=>{
        const b=bytes(a),d=new DataView(b.buffer);
        check(a.owner==='PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd'&&[134,144].includes(b.length)&&
          d.getBigUint64(0,true)===0xe80fefac240ea1ean&&b[40]===1&&d.getUint32(89,true)===8);
        let address=0n;
        for(const char of marketKeys[i+1])address=address*58n+BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(char));
        for(let j=72;j>=41;j--){check(b[j]===Number(address%256n));address/=256n}
        const p=d.getBigInt64(73,true),ts=Number(d.getBigInt64(93,true));
        check(p>0n&&p<=10000000000000000n&&d.getBigUint64(81,true)*100n<=p&&ts<=now&&ts>=now-2);
        if(previous){
          const old=BigInt(previous.prices[i]);
          check(ts>previous.stamps[i]&&p<=2n*old&&old<=2n*p);
        }
        stamps.push(ts);return String(p);
      });
      return {slot,now,stamps,prices,accounts:rows};
    }
    async function forwardMarket(rules,signal,onSample){
      const samples=[];
      let region='as';
      const pause=ms=>new Promise(ok=>setTimeout(ok,Math.max(0,ms)));
      for(let i=0;i<7;i++){
        if(i){
          const due=(samples[0].now+15*i)*1000;
          await pause(due-Date.now()-4800);
          if(signal.aborted)throw Error("Stopped");
          const warm=new AbortController(),deadline=setTimeout(()=>warm.abort(),4400);
          try{await fetch("https://devnet-"+region+".magicblock.app",{method:"POST",credentials:"omit",redirect:"error",signal:warm.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",method:"getSlot",id:99,params:[]})}).then(r=>r.text())}catch{}finally{clearTimeout(deadline)}
          await pause(due+250-Date.now());
        }
        if(signal.aborted)throw Error('Stopped');
        let sample;
        for(let attempt=0;attempt<2;attempt++){
          const stop=new AbortController(),abort=()=>stop.abort(),timer=setTimeout(abort,i?4200:8500);
          signal.addEventListener('abort',abort);
          try{
            const r=await fetch('https://devnet-'+region+'.magicblock.app',{method:'POST',credentials:'omit',redirect:'error',
              signal:stop.signal,headers:{'Content-Type':'application/json'},
              body:JSON.stringify({jsonrpc:'2.0',id:i+1,method:'getMultipleAccounts',params:[marketKeys,{encoding:'base64'}]})});
            if(!r.ok)throw Error('Market connection unavailable.');
            const json=await r.json();
            if(json.id!==i+1||json.error)throw Error('Market feed unavailable.');
            sample=decodeMarket(json.result,samples.at(-1),samples[0],i);break;
          }catch(e){
            if(signal.aborted||attempt||i&&Date.now()/1000>samples[0].now+15*i+2)throw e;
            if(!i)region='eu';
          }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
        }
        if(signal.aborted)throw Error('Stopped');
        samples.push(sample);
        onSample({format:'AGON-forward-1',region,rules,samples});
      }
    }
    // END FORWARD
