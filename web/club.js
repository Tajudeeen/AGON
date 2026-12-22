    function clubList(key){
      const data=load(key,[]);
      return Array.isArray(data)?data:[];
    }
    const validAlias=name=>typeof name==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,13}$/.test(name);
    function versions(){
      return clubList("versions").filter(v=>v&&validAlias(v.name)&&decodeRules(v.code)&&Number.isSafeInteger(v.n)).slice(0,30);
    }
    function strategyName(){
      return versions().find(v=>v.code===encodeRules(mine))?.name||"Rune";
    }
    function clubButton(label,click){
      const b=document.createElement("button");b.textContent=label;b.onclick=click;return b;
    }
    async function copyClubLink(key,value,id,button){
      const field=el(id);
      const url=location.protocol==="file:"?"https://play-agon.onrender.com/":location.href.split("#")[0];
      field.value=url+"#"+key+"="+encodeURIComponent(value);
      field.hidden=false;field.select();
      try{await navigator.clipboard.writeText(field.value);button.textContent="Copied"}
      catch{button.textContent="Select link";field.focus();field.select()}
    }
    function card(v){
      const canvas=document.createElement("canvas");
      canvas.width=1080;canvas.height=640;
      const c=canvas.getContext("2d");
      c.fillStyle="#160e29";c.fillRect(0,0,1080,640);
      c.fillStyle="#bf96ff";c.font="bold 34px sans-serif";
      c.fillText("AGON    /    PRACTICE                         VERSION "+v.n,60,85);
      c.fillStyle="#dffa77";c.font="bold 90px sans-serif";c.fillText(v.name,60,210,940);
      c.font="36px sans-serif";c.fillStyle="#fff";
      decodeRules(v.code).forEach((r,i)=>c.fillText((i+1)+"    "+shortConditions[Math.floor(r/5)]+"  →  "+actions[r%5],60,305+i*72,950));
      c.fillStyle="#dffa77";c.fillText(v.code+"    /    play-agon.onrender.com",60,565);
      const a=document.createElement("a");a.href=canvas.toDataURL();a.download=v.code+".png";a.click();
    }
    function showVersions(){
      const box=el("versions");box.replaceChildren();
      for(const v of versions()){
        const row=document.createElement("p");
        row.append(v.name+" · v"+v.n+" · "+v.code,document.createElement("br"),
          clubButton("Restore",()=>{mine=decodeRules(v.code);save("rules",mine);el("studio").close();setup()}),
          clubButton("Challenge",e=>copyClubLink("face",[v.code,idx,v.name].join("."),"challengeURL",e.currentTarget)),
          clubButton("Save card",()=>card(v)));
        box.append(row);
      }
    }
    el("saveStyle").onclick=()=>{
      el("alias").value=strategyName();el("challengeURL").hidden=true;
      el("currentRules").textContent=encodeRules(mine)+" · "+mine.map(r=>actions[r%5]).join(" / ");
      el("studioNote").textContent="";showVersions();el("studio").showModal();
    };
    el("snapshot").onclick=()=>{
      const name=el("alias").value.trim(),note=el("studioNote"),code=encodeRules(mine),old=versions();
      if(!validAlias(name)){note.textContent="Use 1–14 letters or numbers. Spaces, _ and - are allowed after the first character.";return}
      const n=1+(old.find(v=>v.name===name)?.n||0);
      save("versions",[{name,code,n},...old].slice(0,30));
      if(versions()[0]?.code!==code||versions()[0]?.n!==n||strategyName()!==name){note.textContent="Storage unavailable.";return}
      note.textContent=name+" v"+n+" saved here.";showVersions();setup();
    };
    function openClubLink(){
      if(!/^#(face|return)=/.test(location.hash))return;
      const params=new URLSearchParams(location.hash.slice(1));
      if(params.has("face")){
        const [code,key,name,...rest]=params.get("face").split(".");
        if(rest.length||!validAlias(name)||!decodeRules(code)||!/^\d{1,3}$/.test(key)||!tapes[+key]){
          el("status").textContent="Invalid challenge. Practice is available.";return;
        }
        idx=+key;enemy=3;rivals[3]=[name,decodeRules(code)];setup();
        el("status").append(" Shared practice · Unverified name. Use Share replay to send your result back.");
      }else if(params.has("return")){
        const code=params.get("return"),r=code.length<200&&parseReplay(code);
        if(!r){el("status").textContent="Invalid replay link. No reply saved.";return}
        const target=encodeRules(r.right);
        if(target===encodeRules(mine)||versions().some(v=>v.code===target)){
          save("returns",[code,...clubList("returns").filter(c=>c!==code)].slice(0,30));
        }
        openReplay(r);
      }
    }
    el("openInbox").onclick=()=>{
      const box=el("returns");box.textContent="No replies yet.";
      const replies=clubList("returns").filter(c=>typeof c==="string").map(parseReplay).filter(Boolean);
      if(replies.length)box.replaceChildren();
      replies.forEach(r=>{
        const row=document.createElement("p");
        row.append(encodeRules(r.right)+" · "+resultLabel(r.sides[1].points[6]-r.sides[0].points[6],["Defender","Challenger"],r.code.startsWith("R1"))+" ",
          clubButton("Review",()=>{el("inbox").close();openReplay(r)}));
        box.append(row);
      });
      el("inbox").showModal();
    };
    function recordCrown(day,pair){
      if(idx!==(day*7)%recordedId||enemy!==day%3)return;
      const best=load("crown",null),points=pair[0].points[6];
      if(points<=pair[1].points[6]||(best?.day===day&&best.points>=points))return;
      save("crown",{day,points,code:encodeRules(mine)});
      const p=document.createElement("p");p.textContent="King of the Arena · New daily best on this device";
      el("status").append(p);
    }
    function showCrown(){
      const best=load("crown",null);
      el("crown").textContent=best?.day===today()&&Number.isFinite(best.points)?
        "King of the Arena · "+best.code+" · "+pointText(best.points)+" pts on this device":
        "Beat today’s rival to claim the crown on this device.";
    }
    let soundOn=false,audioCtx;
    function enableAudio(){
      try{audioCtx??=new AudioContext();audioCtx.resume().catch(()=>{})}catch{}
    }
    el("sound").onclick=()=>{
      soundOn=!soundOn;if(soundOn)enableAudio();
      el("sound").textContent=soundOn?"Sound on":"Sound off";
      el("sound").setAttribute("aria-pressed",String(soundOn));
    };
    function tone(sign){
      if(!soundOn||!audioCtx)return;
      const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime;
      osc.frequency.value=440;osc.frequency.linearRampToValueAtTime(440+sign*160,t+.16);
      gain.gain.value=.045;gain.gain.exponentialRampToValueAtTime(.001,t+.2);
      osc.connect(gain).connect(audioCtx.destination);osc.start();osc.stop(t+.21);
    }
    function drawGains(values,label){
      const box=el("contribution"),grid=box.querySelector(".gains");box.hidden=false;
      el("swing").textContent=(label?label+" · ":"")+"Your point change by coin";
      const scale=Math.max(.000001,...values.map(Math.abs));
      ["BTC","ETH","SOL","XRP","DOGE"].forEach((name,j)=>{
        let col=grid.children[j];
        if(!col){
          col=document.createElement("span");
          col.append(name,document.createElement("i"),document.createTextNode(""));grid.append(col);
        }
        const v=values[j],bar=col.children[0];
        bar.style.width=Math.abs(v)/scale*90+"%";bar.style.background=v<0?"#ff9caf":"#dffa77";
        col.lastChild.data=(v>0?"+":"")+v.toFixed(4);
      });
    }
