    function run(useFeed=false) {
      if (busy) return;
      const live=useFeed===true;
      const day=today();
      if(soundOn)enableAudio();
      let lastLead=0;
      const startMs=Math.round(performance.now()-session.started);
      const rules=[mine.slice(),rivals[enemy][1].slice()];
      const controller=new AbortController();
      let feedRecord=null;
      el("marketLabel").hidden=!live;
      el("marketError").hidden=true;
      if(live)el("source").hidden=el("tape").hidden=true;
      busy = true;
      mode("playing");
      window.scrollTo(0,0);
      el("go").focus({preventScroll:true});
      const portraits=el("portraits");
      portraits.innerHTML=side(0)+side(1)+'<div id="clock"></div><div id="pace"></div>';
      let started=performance.now();
      if(live)el('pace').style.animationDuration='90s';
      function count(){
        el("clock").textContent=live&&!feedRecord?"…":Math.max(1,Math.ceil((started+(live?90000:9000)-performance.now())/1000))+"s";
      }
      count();
      const countdown=setInterval(count,200);
      el("introTools").hidden=el("ruleTip").hidden=true;
      el("playTitle").disabled = true;
      el("openCode").disabled = true;
      el("swap").disabled = true;
      let pair = live?null:[
          simulate(mine, tapes[idx][1]),
          simulate(rivals[enemy][1], tapes[idx][1]),
        ],
        i = 0,
        names = [strategyName(), rivals[enemy][0]];
      function frame() {
        let cap = Math.max(
          0.1,
          ...pair.flatMap((p) => p.points.slice(0, i + 1).map(Math.abs)),
        );
        el("heading").textContent =
          i === 6 ? "Final result" : live?"Live prices":"Duel in progress";
        const gapNow=pair[0].points[i]-pair[1].points[i];
        const tied=resultLabel(gapNow,names)==="Draw";
        const leader=tied?"Level":gapNow>0?"You lead":names[1]+" leads";
        portraits.dataset.lead=tied?"tie":gapNow>0?"left":"right";
        el("arena").innerHTML =
          '<div class="chart"><div class="lead">'+(i===6?"Final":leader)+'</div><div class="readout">'+pair.map((p,z)=>
            '<div><span>'+(z?names[z]:'You · '+names[0])+' · pts</span><strong>'+pointText(p.points[i])+'</strong></div>').join('')+
          '</div><svg aria-hidden="true" viewBox="0 0 700 235" preserveAspectRatio="none">' +
          [22, 70, 118, 166, 214]
            .map((y) => '<path stroke="#ffffff22" d="M20 ' + y + 'h660"/>')
            .join("") +
          pair
            .map(
              (p, z) =>
                '<polyline fill="none" '+(z?'stroke-dasharray="10 5" ':"")+'stroke="' +
                (z ? "#dffa77" : "#bf96ff") +
                '" stroke-width="4" points="' +
                p.points
                  .slice(0, i + 1)
                  .map((v, j) => 20 + 110 * j + "," + (118 - (v * 94) / cap))
                  .join(" ") +
                '"/>',
            )
            .join("") +
          "</svg></div>";
        const sign=tied?0:Math.sign(gapNow);
        const flip=sign&&lastLead&&sign!==lastLead;
        if(sign)lastLead=sign;
        drawGains(pair[0].gains[i],flip?leader+" · Lead changed":i===6?leader:"");
        if(i===6||flip)tone(sign);
        if(i<6){
          const moves=pair.map((p,z)=>'<div><small>'+names[z]+'</small> '+(i?p.log[i-1].split(" → ")[1]:"Ready")+'</div>');
          el("arena").insertAdjacentHTML("beforeend",'<div class="moves">'+moves.join("")+'</div>');
        }
        el("grid").innerHTML = pair
          .map(
            (p, z) =>
              '<article class="' +
              (z ? "l" : "v") +
              '"><div class="row"><b>' +
              names[z] +
              '</b><span class="score">' +
              pointText(p.points[i]) +
              " pts</span></div>" +
              p.log
                .slice(0, i)
                .map(
                  (s, k) =>
                    '<p><span class="num">' +
                    (k + 1) * 15 +
                    "s</span> &nbsp;" +
                    simpleMove(s) +
                    "</p>",
                )
                .join("") +
              "</article>",
          )
          .join("");
        el("status").innerHTML =
          "<p>" +
          i * 15 +
          " of 90 market seconds · "+(i===0?"Both sides start with 1,000 points.":i<6?"Your rule chose "+pair[0].log[i-1].split(" → ")[1]+". "+names[1]+" chose "+pair[1].log[i-1].split(" → ")[1]+".":"")+"</p>";
        if (i === 6) {
          session.rounds.push({startMs,finishMs:Math.round(performance.now()-session.started),
            mode:live?'live':enemy===3?'shared':'preset'});
          clearInterval(timer);
          clearInterval(countdown);
          mode("result");
          el("clock").textContent=tied?"Draw":gapNow>0?"Victory":"Defeat";
          el("pace").remove();
          busy = false;
          el("playTitle").disabled = false;
          el("openCode").disabled = false;
          let d = pair[0].points[6] - pair[1].points[6],
            msg = resultLabel(d, names);
          const draw=msg==="Draw";
          el("heading").textContent=draw?"It’s a draw":d>0?"You won":names[1]+" won";
          el("status").innerHTML='<details><summary>How was this scored?</summary><p class="margin">Both sides started with 1,000 points. Each basis point (bp) is worth 0.1 point. The game compares unrounded balances and declares a draw only for equal integer scores.</p><b>'+msg+'</b></details>'+
            '<div class="row"><button onclick="retryDuel()">Edit & retry</button><button id="inspect" onclick="reviewRecord(records[0])">Share replay</button></div>';
          const move=(z,k)=>pair[z].log[k].split(" → ")[1];
          const first=pair[0].log.findIndex((_,k)=>move(0,k)!==move(1,k));
          const hint=document.createElement("p");
          hint.className="decision";
          const verbs=["favored the strongest coin","favored the weakest coin","kept 10% in cash","split evenly across all five coins","kept the same holdings"];
          const describeMove=z=>verbs[actions.indexOf(move(z,first))];
          const delta=Math.abs(d)/10;
          const gap=delta<0.0001?"less than 0.0001":delta.toFixed(4);
          const summary=draw?"You ended level.":(d>0?"You finished "+gap+" points ahead.":"You finished "+gap+" points behind.");
          const bothLost=pair.every(p=>p.points[6]<0);
          const context=!draw&&bothLost?(d>0?"Both balances fell, but you lost less. ": "Both balances fell, but "+names[1]+" lost less. "):"";
          hint.textContent=context+summary+" "+(first<0?"Both sides made the same moves. Try changing one action.":
            "First different move at "+(first+1)*15+"s. You "+describeMove(0)+". "+names[1]+" "+describeMove(1)+".");
          if(!draw){
            let start=6;
            while(start>1){
              const earlier=pair[0].points[start-1]-pair[1].points[start-1];
              if(resultLabel(earlier,names)==="Draw"||Math.sign(earlier)!==Math.sign(d))break;
              start--;
            }
            const turning=document.createElement("p");
            turning.id="turning";
            turning.textContent=(d>0?"You":names[1])+" took the final lead at "+start*15+"s.";
            el("status").prepend(turning);
          }
          const previous=records[0];
          if(!live&&previous?.version==="R2"&&previous.source?.strategy===(enemy===3?rivals[3][2]?.strategy:undefined)&&previous.idx===idx&&previous.enemy===enemy&&
            (enemy!==3||encodeRules(previous.shared)===encodeRules(rivals[enemy][1]))&&
            encodeRules(previous.mine)!==encodeRules(mine)){
            session.rematches++;
            const oldScore=simulate(previous.mine,tapes[idx][1]).points[6];
            const change=(pair[0].points[6]-oldScore)/10;
            const comparison=document.createElement("p");
            comparison.id="comparison";
            comparison.textContent=Math.abs(change)<0.5e-9?"Your edit left your score unchanged.":
              "Your edit "+(change>0?"added ":"cost ")+(Math.abs(change)<0.0001?"less than 0.0001":Math.abs(change).toFixed(4))+" points on these same prices.";
            const details=document.createElement('span');
            const edits=mine.flatMap((rule,k)=>{
              const before=previous.mine[k];
              if(before===rule)return [];
              const label=n=>shortConditions[Math.floor(n/5)]+" · "+actions[n%5];
              return ["Rule "+(k+1)+" · "+(Math.floor(before/5)===Math.floor(rule/5)
                ?actions[before%5]+" → "+actions[rule%5]:label(before)+" → "+label(rule))];
            });
            const precision=Math.abs(change)<0.0001?9:4;
            const balance=bp=>(1000+bp/10).toFixed(precision);
            details.textContent=edits.join(" / ")+"  |  "+balance(oldScore)+" → "+balance(pair[0].points[6])+" pts";
            comparison.append(details);
            el("status").prepend(comparison);
          }
          el("status").prepend(hint);
          if(!live){
            const receipt=document.createElement("p");
            receipt.textContent=(idx===recordedId?"MagicBlock recording":"Binance recording")+" · Local practice · No settlement";
            el("status").append(receipt);
            if(enemy===3&&publication(rivals[3][2])){
              const inspect=document.createElement("button");
              inspect.textContent="Check a returned match";
              inspect.onclick=()=>{
                el("chainTitles").open=true;el("matchID").closest("details").open=true;
                el("matchID").focus();
              };
              receipt.append(" ",inspect);
            }
          }
          if(first>=0){
            const explain=document.createElement('p');
            const trigger=pair[0].log[first].split(' → ')[0];
            const rule=conds.indexOf(trigger);
            const deltaAfter=pair[0].points[first+2]-pair[0].points[first+1];
            explain.textContent=(rule<0?'No rule matched, so you held.':"Your first matching rule fired because "+ruleWhen[rule]+".")+
              ' Over the following interval your balance changed by '+(deltaAfter/10).toFixed(4)+' points.';
            el('status').querySelector('details').append(explain);
          }
          if(live){
            el('marketLabel').textContent='Live prices · Local score · No on-chain settlement';
            el('status').querySelector('.row').remove();
            const exportBtn=document.createElement('button');
            exportBtn.textContent='Download price evidence';
            exportBtn.onclick=()=>{
              const url=URL.createObjectURL(new Blob([JSON.stringify(feedRecord)],{type:'application/json'}));
              const link=document.createElement('a');link.href=url;
              link.download='agon-'+feedRecord.samples[0].slot+'.json';link.click();
              setTimeout(()=>URL.revokeObjectURL(url),1000);
            };
            el('status').append(exportBtn);
            el('go').textContent='Back to practice →';
            el('go').onclick=setup;el('swap').disabled=false;
            return;
          }
          records.unshift({day,version:"R2",source:enemy===3?publication(rivals[3][2]):null,
            msg,
            t: tapes[idx][0],
            enemy,
            shared: enemy === 3 ? [...rivals[3][1]] : null,
            mine: [...mine],
            idx,
          });
          records = records.slice(0, 40);
          save("log", records);
          recordCrown(day,pair);
          el("go").textContent = "Rematch · New prices →";
          el("go").onclick = () => {
            idx = (idx + 1) % tapes.length;
            setup();
            run();
          };
          el("swap").disabled = false;
        }
      }
      let timer;
      if(live){
        const reset=()=>{
          controller.abort();clearInterval(countdown);
          busy=false;el('playTitle').disabled=false;
          setup();
        };
        el('status').textContent='Rules locked. Waiting for the first five prices…';
        el('marketLabel').textContent='MagicBlock · Local scoring · No orders or fees';
        el('heading').textContent='Connecting…';
        el('arena').replaceChildren();el('grid').replaceChildren();
        el('go').textContent='Stop and return to practice';
        el('go').onclick=reset;
        forwardMarket(rules,controller.signal,record=>{
          if(controller.signal.aborted)return;
          feedRecord=record;i=record.samples.length-1;
          if(!i){started=performance.now();el('pace').style.animation='none';void el('pace').offsetWidth;el('pace').style.animation='tick 90s linear forwards'}
          const prices=record.samples.map(row=>row.prices);
          // Use the fixed seven-point scorer. Only completed checkpoints are rendered.
          while(prices.length<7)prices.push(prices.at(-1));
          pair=rules.map(r=>simulate(r,prices,true));
          frame();
          if(i<6)el('status').append(' Reading '+(i+1)+' of 7 · '+record.region.toUpperCase()+' slot '+record.samples.at(-1).slot);
        }).catch(()=>{
          if(controller.signal.aborted)return;
          reset();
          el('marketError').hidden=false;
          el('marketError').textContent='Live round void. A valid price reading was missed. No result was recorded. Try again or play a recorded duel.';
        });
        return;
      }
      timer = setInterval(() => {
        i++;
        frame();
      }, 1500);
      el("go").textContent = "Skip to result →";
      el("go").onclick = () => {
        i = 6;
        frame();
      };
      frame();
    }
    function historyBox() {
      let box = el("records");
      box.textContent = records.length
        ? ""
        : "Play a duel to save your first result.";
      records.forEach((r) => {
        let div = document.createElement("div");
        div.className = "match";
        div.textContent = r.msg + " · " + r.t + " UTC ";
        let b = document.createElement("button");
        b.textContent = "Load rules";
        b.disabled = busy;
        b.onclick = () => {
          idx = r.idx;
          mine = [...r.mine];
          enemy = r.enemy;
          if (enemy === 3) rivals[3] = [["Wolf","Viper","Owl","Stag"].includes(r.source?.crest)?r.source.crest:"Echo", [...r.shared],publication(r.source)];
          el("log").close();
          setup();
        };
        const replay = document.createElement("button");
        replay.textContent = "Replay";
        replay.disabled = busy;
        replay.onclick = () => reviewRecord(r);
        const controls = document.createElement("div");
        controls.className = "row";
        controls.append(b,replay);
        if(publication(r.source)){
          const label=document.createElement("p");
          origin(label,r.source);div.append(label);
        }
        div.appendChild(controls);
        box.appendChild(div);
      });
      el("log").showModal();
    }
    setup();
