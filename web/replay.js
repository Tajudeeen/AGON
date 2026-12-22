    const session={started:performance.now(),rounds:[],edits:0,rematches:0};
    el('exportTest').onclick=()=>{
      const {rounds,edits,rematches}=session;
      const data={format:'AGON-playtest-1',rounds,edits,rematches,unaided:el('unaided').checked,
        explanation:el('reason').value,confusion:el('friction').value};
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      a.download='agon-playtest.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    function publication(x){
      return x && [x.strategy,x.creator,x.title].every(k=>typeof k==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(k)) ? x : null;
    }
    function origin(target,p,shared=false){
      target.replaceChildren();target.hidden=!p;
      if(!p)return;
      target.append(shared?'Shared attribution · unverified · ':'Devnet rules · practice only · ');
      for(const key of ['strategy','creator','title']){
        const link=document.createElement('a');
        link.textContent=key+' '+p[key].slice(0,5)+'…'+p[key].slice(-4);
        link.href='https://explorer.solana.com/address/'+p[key]+'?cluster=devnet';
        link.target='_blank';link.rel='noopener';link.title=p[key];
        target.append(link,' ');
      }
    }
    function practiceReplay(left, right, windowId,source=null,version='R2') {
      const tape = tapes[windowId];
      const sides = [left, right].map(rules => (version==="R1"?legacyScore:simulate)(rules, tape[1]));
      const prefix = [version, windowId.toString(36).padStart(2, "0"),
        encodeRules(left).slice(6), encodeRules(right).slice(6)].join("-").toUpperCase();
      const suffix=source?'.'+[source.strategy,source.creator,source.title].join('.'):'';
      let hash = 2166136261;
      const path = sides.map(s => s.points.map(p => Math.round(p * (version==="R1"?1e6:1e8))));
      for (const c of JSON.stringify([prefix+suffix, tape, path]))
        hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
      const code = prefix + "-" + (hash >>> 0).toString(36).padStart(7,"0").toUpperCase();
      return {code:code+suffix, sides, left, right, windowId,source};
    }
    function parseReplay(code) {
      const [base,strategy,creator,title,...extra]=code.split('.');
      const source=publication({strategy,creator,title});
      if(extra.length||(code!==base&&(!source||!base.startsWith('R2-'))))return null;
      if (!/^R[12]-[A-Z0-9]{2}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{7}$/.test(base)) return null;
      const [, key, a, b] = code.split("-");
      const left = decodeRules("AGON1-" + a), right = decodeRules("AGON1-" + b);
      const id = parseInt(key, 36);
      if (!left || !right || !tapes[id]) return null;
      const receipt = practiceReplay(left, right, id,source,base.slice(0,2));
      return receipt.code === code ? receipt : null;
    }
    function reviewRecord(r) {
      openReplay(practiceReplay(r.mine, r.enemy === 3 ? r.shared : rivals[r.enemy][1], r.idx,publication(r.source),r.version==="R2"?"R2":"R1"));
    }
    function resultLabel(difference, names, legacy=false) {
      if (Math.abs(difference) < (legacy?1e-6:0.5e-8)) return "Draw";
      return names[difference > 0 ? 0 : 1] + " finished ahead by " +
        Math.abs(difference).toFixed(Math.abs(difference)<1e-6?8:6) + " bp";
    }
    function openReplay({code, sides, left, right, windowId,source}) {
      origin(el('replayOrigin'),source,true);
      el('review').querySelector('small').textContent=code.startsWith('R1')?'Legacy practice · v1 · rematches use v2':'Practice · integer scoring v2';
      if (busy) return;
      const gap = sides[0].points.map((v,i) => v - sides[1].points[i]);
      const format = n => (n > 0 ? "+" : "") + n.toFixed(6) + " bp";
      const start = tapes[windowId][0];
      const [hours, minutes, seconds] = start.slice(-8).split(":").map(Number);
      const end = new Date(Date.UTC(2000,0,1,hours,minutes,seconds+90));
      el("interval").textContent = start + " – " + end.toISOString().slice(11,19) +
        (end.getUTCDate() === 2 ? " (+1 day)" : "") + " UTC";
      el("outcome").textContent = resultLabel(gap[6], ["Challenger", "Rival"],code.startsWith("R1"));
      el("interval").textContent += windowId===recordedId ? " · Recorded MagicBlock devnet" : " · Binance replay";
      el("replayCode").value = code;
      el("copyReplay").textContent = "Copy";
      const track = el("lead");
      track.replaceChildren();
      const scale = Math.max(1e-6,...gap.map(Math.abs));
      function select(i) {
        Array.from(track.children).forEach((b,j)=>b.setAttribute("aria-pressed",i===j+1));
        el("beat").textContent = i*15+"s · "+(i===6?"Closing returns":"Returns before the next move");
        el("decisions").replaceChildren();
        sides.forEach((s,j)=>{
          const block = document.createElement("div");
          block.className = j ? "l" : "v";
          const title = document.createElement("small");
          title.textContent = (j ? "Rival" : "Challenger")+" · "+encodeRules(j ? right : left);
          const value = document.createElement("b");
          value.textContent = format(s.points[i]);
          block.append(title,value, i===6 ? "Last move · "+s.log[4] : s.log[i-1]);
          el("decisions").append(block);
        });
      }
      gap.slice(1).forEach((d,k)=>{
        const b = document.createElement("button");
        b.className = d<0?"l":"v";
        b.setAttribute("aria-label", (k+1)*15+" seconds, challenger gap "+format(d));
        const bar = document.createElement("i");
        bar.style.height = (Math.abs(d) < 1e-6 ? 0 : Math.max(2,Math.abs(d)/scale*30))+"px";
        bar.style[d<0?"top":"bottom"] = d<0?"34px":"calc(100% - 34px)";
        b.append(bar, (k+1)*15+"s");
        b.onclick=()=>select(k+1);
        track.append(b);
      });
      select(6);
      el("replyURL").hidden=true;
      el("sendBack").textContent="Copy return link";
      el("sendBack").onclick=()=>copyClubLink("return",code,"replyURL",el("sendBack"));
      let playing;
      function stop(){
        clearInterval(playing);playing=null;
        el("slow").textContent="Slow replay";
      }
      track.onclick=stop;
      el("review").onclose=stop;
      el("slow").onclick=()=>{
        if(playing)return stop();
        let step=1;select(step);
        el("slow").textContent="Stop replay";
        playing=setInterval(()=>{select(++step);if(step===6)stop()},2500);
      };
      el("rematch").onclick = () => {
        if(versions().some(v=>v.code===encodeRules(right)))mine=[...right];
        idx = windowId;
        rivals[3] = ["Echo", [...left]];
        enemy = 3;
        el("review").close();
        setup();
        el("heading").scrollIntoView({block:"start"});
      };
      el("log").close();
      el("codeBox").close();
      el("review").showModal();
      el("review").scrollTop = 0;
    }
    el("inCode").oninput = () => {
      el("err").textContent = "";
      el("accept").querySelector("button").textContent =
        /^R[12]-/i.test(el("inCode").value.trim()) ? "Inspect replay →" : "Load rival →";
    };
    el("accept").onsubmit = (e) => {
      e.preventDefault();
      let code = el("inCode").value.trim().toUpperCase(),
        a = decodeRules(code);
      if (/^R[12]-/.test(code)) {
        const replay = parseReplay(el("inCode").value.trim().includes(".")?el("inCode").value.trim():code);
        if (replay) openReplay(replay);
        else el("err").textContent = "Replay mismatch. Check the code and practice version.";
        return;
      }
      if (!a) {
        el("err").textContent =
          "Invalid code. Check the version and all four characters.";
        return;
      }
      rivals[3] = ["Echo", a];
      enemy = 3;
      el("codeBox").close();
      setup();
    };
