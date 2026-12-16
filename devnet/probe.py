"""Read-only availability check. No transaction, wallet or feed freshness proof."""
import subprocess,json,base64,concurrent.futures,datetime
def rpc(url,method,params=[]):
 data=json.dumps(dict(jsonrpc="2.0",id=1,method=method,params=params))
 return json.loads(subprocess.check_output(['curl','-fsS','--max-time','20',url,'-H','Content-Type: application/json','-d',data]))['result']
def probe(url):
 try:
  if 'solana' in url:return url,rpc(url,'getSlot')
  r=rpc(url,'getAccountInfo',['ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu',{'encoding':'base64'}])
  v=r['value']
  if not v or v['owner']!='PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd':return url,'unverified owner or absent',r
  return url,'SOL/USD expected owner',r['context']['slot'],len(base64.b64decode(v['data'][0]))
 except Exception as e:return url,str(e)
print(datetime.datetime.now(datetime.timezone.utc))
with concurrent.futures.ThreadPoolExecutor(3) as pool:
 for row in pool.map(probe,['https://api.devnet.solana.com','https://devnet-eu.magicblock.app','https://devnet-as.magicblock.app']):print(row)
