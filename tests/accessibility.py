import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'])
 p=b.new_page(viewport={'width':360,'height':780},reduced_motion='reduce')
 p.goto(Path('index.html').resolve().as_uri())
 p.add_script_tag(path=os.environ['AXE_PATH'])
 for state in ['home','guide','duel','result']:
  if state=='guide':p.click('#help')
  if state=='duel':p.keyboard.press('Escape');p.click('#go')
  if state=='result':p.click('#go')
  issues=p.evaluate("""async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)])""")
  assert not issues,(state,issues)
  print(state,"passed")
 b.close()
