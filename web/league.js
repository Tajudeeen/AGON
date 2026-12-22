    (() => {
      const relay="https://agon-gallery.onrender.com";
      const sum=rules=>tapes.reduce((n,[,p])=>{
        const prices=p===tapes[recordedId][1]?p.map(row=>row.map(BigInt)):p.map(row=>row.map(v=>BigInt(Math.round(v*1e8))));
        return n+BigInt(portfolio(rules,prices).final);
      },0n);
      const average=n=>(Number(n)/1e9/tapes.length).toFixed(6);
      const refresh=el("refreshLeague"),note=el("leagueNote"),rows=el("tableRows");
      async function standings(){
        if(refresh.disabled)return;
        refresh.disabled=true;rows.replaceChildren();
        note.textContent="Reading finalized strategies… A sleeping server may take a minute.";
        const local=mine.slice(),score=sum(local);
        el("myRank").textContent="Your draft · "+average(score)+" average points";
        try{
          const res=await fetch(relay+"/league",{signal:AbortSignal.timeout(65000),redirect:"error",credentials:"omit",cache:"no-store"});
          if(!res.ok)throw Error();
          const data=await res.json(),entries=data.rows;
          if(data.windows!==tapes.length||!Number.isSafeInteger(data.slot)||!Number.isSafeInteger(data.asOf)||
             Math.abs(Date.now()-data.asOf)>180000||!Array.isArray(entries)||entries.length>1000)throw Error();
          const fragment=document.createDocumentFragment(),unique=new Set(),addresses=new Set();
          let previous=null,rank=0,better=0;
          for(const [i,r] of entries.entries()){
            if(!publication(r)||!validRules(r.rules)||!["Wolf","Stag","Viper","Owl"].includes(r.crest)||addresses.has(r.strategy))throw Error();
            const value=sum(r.rules);
            if(String(value)!==r.sum||(previous!==null&&previous<value))throw Error();
            if(previous!==value)rank=i+1;
            if(r.rank!==rank)throw Error();
            previous=value;addresses.add(r.strategy);unique.add(encodeRules(r.rules));
            if(value>score)better++;
            const card=document.createElement("article"),name=document.createElement("strong"),link=document.createElement("a");
            name.textContent="#"+rank+" · "+r.crest+" · "+average(value)+" pts";
            link.href="https://explorer.solana.com/address/"+r.strategy+"?cluster=devnet";
            link.target="_blank";link.rel="noopener noreferrer";
            link.textContent=r.strategy.slice(0,8)+"… ↗";
            card.append(name,document.createElement("br"),encodeRules(r.rules)+" · ",link,document.createElement("br"),
              clubButton("Play against this entry",()=>{
                if(busy)return;
                rivals[3]=[r.crest,r.rules.slice(),{strategy:r.strategy,title:r.title,creator:r.creator,crest:r.crest}];
                enemy=3;idx=dailyIndex(0);el("league").close();setup();window.scrollTo(0,0);
              }));
            fragment.append(card);
            if(i%20===19)await new Promise(resolve=>setTimeout(resolve,0));
          }
          rows.replaceChildren(fragment);
          const count=(n,one,many=one+"s")=>n+" "+(n===1?one:many);
          note.textContent=[count(entries.length,"entry","entries"),count(unique.size,"unique rule set"),
            count(new Set(entries.map(r=>r.creator)).size,"creator"),"Devnet slot "+data.slot].join(" · ");
          if(entries.length)el("myRank").append(" · Projected #"+(better+1)+" (local preview)");
        }catch{note.textContent="Rankings unavailable or failed verification. Refresh to retry."}
        finally{refresh.disabled=false}
      }
      el("leagueOpen").onclick=()=>{el("league").showModal();standings()};
      refresh.onclick=standings;
      el("enterLeague").onclick=()=>{
        el("league").close();el("chainTitles").open=true;el("issueTitle").focus();
      };

      const room=el("room"),controls=el("roomControls"),message=el("roomResult"),url=el("roomURL");
      const invite=/^#room=([a-f0-9]{48})$/.exec(location.hash)?.[1];
      let host,requesting=false,poll,ticket;
      try{host=sessionStorage.getItem("agonRoom")}catch{}
      const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
      function remember(id){
        host=id;
        try{if(id)sessionStorage.setItem("agonRoom",id);else sessionStorage.removeItem("agonRoom")}catch{}
      }
      function hostControls(){
        url.hidden=false;url.value=location.href.split("#")[0]+"#room="+host;
        controls.replaceChildren(clubButton("Copy invite",e=>copyClubLink("room",host,"roomURL",e.currentTarget)),
          clubButton("Check result",()=>request("check")));
      }
      async function request(action){
        if(requesting)return;
        clearTimeout(poll);requesting=true;
        for(const b of controls.children)b.disabled=true;
        message.textContent="Contacting AGON…";
        try{
          const body=action==="host"?{action,rules:mine}:action==="join"?
            {action,rules:mine,id:invite,ticket:ticket??=random()}:{action,id:host};
          const response=await fetch(relay+"/room",{method:"POST",headers:{"Content-Type":"application/json"},
            credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(65000),body:JSON.stringify(body)});
          if(!response.ok)throw Error();
          const data=await response.json();
          if(data.error){
            if(data.error==="expired"&&action==="check"){remember(null);start()}
            message.textContent=({taken:"This invitation has already been used.",expired:"Room expired or server restarted.",busy:"Rooms are full. Try again later."})[data.error]||"Unable to accept these rules.";
            return;
          }
          if(action==="host"){
            if(!/^[a-f0-9]{48}$/.test(data.id))throw Error();
            remember(data.id);hostControls();
          }
          if(action==="host"||data.result==="waiting"){
            message.textContent="Waiting for a rival until "+new Date(data.expires).toLocaleTimeString()+".";
            if(room.open)poll=setTimeout(()=>request("check"),6000);
          }else{
            if(!["draw","host","guest"].includes(data.result)||data.windows?.length!==7||!data.windows.every(i=>Number.isInteger(i)&&tapes[i]))throw Error();
            const won=data.result===(action==="join"?"guest":"host");
            message.textContent=(data.result==="draw"?"Draw":won?"You won":"Your rival won")+" · Recorded windows "+data.windows.join(", ");
            controls.replaceChildren();url.hidden=true;
            if(action==="check"){remember(null);controls.append(clubButton("New duel",start))}
          }
        }catch{message.textContent="Couldn’t reach the referee. Try again."}
        finally{requesting=false;for(const b of controls.children)b.disabled=false}
      }
      function start(){
        url.hidden=true;message.textContent="";
        el("roomRules").textContent="Your current rules · "+mine.map(v=>actions[v%5]).join(" / ");
        if(location.origin!=="https://play-agon.onrender.com"){
          controls.replaceChildren();message.textContent="Private rooms are available at play-agon.onrender.com.";return;
        }
        if(invite&&host!==invite){
          controls.replaceChildren(clubButton("Accept with these rules",()=>request("join")),
            clubButton("Edit first",()=>{room.close();el("build").click()}));
        }else if(host){hostControls();request("check")}
        else controls.replaceChildren(clubButton("Create private invite",()=>request("host")));
      }
      room.onclose=()=>clearTimeout(poll);
      el("roomOpen").onclick=()=>{room.showModal();if(!requesting)start()};
      if(invite)el("roomOpen").click();
    })();
