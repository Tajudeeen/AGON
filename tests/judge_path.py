"""Inspect first play, attribution and offline reuse with a disposable test wallet."""
from pathlib import Path
import os
from solders.keypair import Keypair
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    creator = browser.new_page(viewport={"width":360,"height":780})
    creator.goto(url)
    rect = creator.locator("#go").bounding_box()
    assert rect["y"] + rect["height"] <= 780
    print("First play button bottom", rect["y"]+rect["height"])
    assert creator.evaluate("""() => {
        const original = captures.find(c=>c.checkedBytes);
        const pair=practiceReplay(mine,rivals[enemy][1],idx).sides.reverse();
        return idx===recordedId && pair.every((s,i)=>{
            const r=original.sides[i];
            return [...r.steps.map(a=>a.value),r.final].every((v,j)=>
                s.points[j+1]===Number(BigInt(v)-1000000000000n)/1e8);
        });
    }""")
    creator.click("#source")
    assert creator.is_visible("#auditPanel")
    creator.click("#go")
    creator.click("#go")
    assert "First different move" in creator.inner_text("#status")
    creator.click("#inspect")
    code=creator.input_value("#replayCode")
    assert "Recorded MagicBlock" in creator.inner_text("#interval")
    creator.evaluate('el("review").close()')
    creator.click("#openCode")
    creator.click("#signLink")
    assert "Open this page" in creator.inner_text("#signedNotice")
    key=Keypair()
    creator.expose_function("mockSign",lambda msg:list(bytes(key.sign_message(bytes(msg)))))
    creator.evaluate("""bytes=>{
      const publicKey={toBytes:()=>new Uint8Array(bytes)};
      window.phantom={solana:{publicKey,connect:async()=>({publicKey}),
        signMessage:async msg=>({signature:new Uint8Array(await mockSign([...msg]))})}};
    }""",list(bytes(key.pubkey())))
    creator.click("#signLink")
    creator.wait_for_selector("#signedLink",timeout=5000)
    link=creator.input_value("#signedLink")
    original=creator.input_value("#outCode")
    alternate=creator.evaluate("encodeRules([7,12,1])")
    creator.close()
    for width in [360,1280]:
        p=browser.new_page(viewport={"width":width,"height":780})
        p.goto(link)
        p.wait_for_selector("#issuer",timeout=5000)
        assert str(key.pubkey()) in p.inner_text("#issuer")
        assert p.evaluate("encodeRules(rivals[enemy][1])")==original
        assert p.evaluate('parseReplay("'+code+'").windowId===recordedId')
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.click("#go")
        p.click("#go")
        p.click("#status summary")
        assert p.inner_text("#status b")=="Draw"
        p.click("#swap")
        assert p.locator("#issuer").is_hidden()
        p.close()
    other=browser.new_page()
    other.goto(link.replace(original,alternate))
    other.wait_for_selector("#issuer",timeout=5000)
    assert "could not be verified" in other.inner_text("#issuer")
    assert other.evaluate("enemy===0")
    browser.close()
    print("Recorded scores, offline signature reuse and altered-link rejection passed")
