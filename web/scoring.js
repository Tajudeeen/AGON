    function simulate(rules,p,forward=false){
      if(!forward&&p!==tapes[recordedId][1]){
        p=p.map(row=>row.map(price=>BigInt(Math.round(price*1e8))));
      }
      return integerScore(rules,p);
    }
    function integerScore(rules,p){
        const gains=[Array(5).fill(0n)];
        const {steps,final} = portfolio(rules,p.map(row=>row.map(BigInt)),delta=>{
          gains.push(gains.at(-1).map((v,j)=>v+delta[j]));
        });
        return {
          gains:gains.map(row=>row.map(v=>Number(v)/1e9)),
          points:[0,...[...steps.map(s=>s.value),final].map(v=>Number(BigInt(v)-1000000000000n)/1e8)],
          log:steps.map(s=>(s.rule===null?"No trigger":conds[Math.floor(s.rule/5)])+" → "+actions[s.action])
        };
    }
    // Only issued R1 receipts retain floating point semantics.
    function legacyScore(rules,p){
      if(p===tapes[recordedId][1])return integerScore(rules,p);
      let w = Array(5).fill(0.2).concat(0),
        v = 1,
        peak = 1,
        prev = null,
        points = [0],
        log = [];
      for (let i = 1; i <= 6; i++) {
        let q = p[i].map((x, k) => x / p[i - 1][k] - 1);
        for (let k = 0; k < 5; k++) w[k] *= 1 + q[k];
        let g = w.reduce((x, y) => x + y);
        v *= g;
        w = w.map((x) => x / g);
        peak = Math.max(peak, v);
        points.push((v - 1) * 10000);
        if (i === 6) break;
        let hi = q.indexOf(Math.max(...q)),
          lo = q.indexOf(Math.min(...q)),
          old = prev && prev.indexOf(Math.max(...prev));
        let flags = [
          prev && q[hi] > 0 && q[hi] > prev[hi],
          prev && prev[old] > 0 && q[old] < 0,
          q.reduce((a, b) => a + b) < 0,
          q[hi] - q[lo] > 0.0005,
          v < peak * 0.9997,
        ];
        let rule = rules.find((r) => flags[Math.floor(r / 5)]),
          act = rule === undefined ? 4 : rule % 5;
        prev = q;
        if (act !== 4) w = Array(5).fill(0.2).concat(0);
        if (act < 2 && hi !== lo) {
          w[hi] = act ? 0.1 : 0.3;
          w[lo] = act ? 0.3 : 0.1;
        }
        if (act === 2) w = Array(5).fill(0.18).concat(0.1);
        log.push(
          (rule === undefined ? "No trigger" : conds[Math.floor(rule / 5)]) +
            " → " +
            actions[act],
        );
      }
      return { points, log };
    }
