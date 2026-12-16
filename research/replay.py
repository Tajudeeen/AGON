"""Python 3 + numpy. Run python replay.py from extracted folder.
Use python replay.py /path/to/zip-folder to rebuild from Binance archives.
Fixed USDT basket. All times UTC. Research simulation only. No live execution."""
import numpy as np,sys,zipfile,hashlib,datetime as dt
from pathlib import Path
coins='BTC ETH SOL XRP DOGE'.split()
if len(sys.argv)>1:
 days=[]
 with open('sources.txt','w') as log:
  for m in range(1,7):
   day=dt.date(2025,m,1)
   cols=[]
   for s in coins:
    f=f'{s}USDT-1s-{day}.zip'
    path=Path(sys.argv[1])/f
    print(hashlib.sha256(path.read_bytes()).hexdigest(),f'https://data.binance.vision/data/spot/daily/klines/{s}USDT/1s/{f}',file=log)
    with zipfile.ZipFile(path) as z:
     t,p=np.loadtxt(z.open(f[:-3]+'csv'),delimiter=',',usecols=(0,1),unpack=True)
     assert np.array_equal(t,((day-dt.date(1970,1,1)).days*86400+np.arange(86400))*10**6)
     assert np.all(p>0)
     cols.append(np.stack([p[::15],p[1::15]],axis=1))
   days.append(np.array(cols).transpose(1,0,2))
 np.save('prices.npy',days)
raw=np.load("prices.npy")
p=raw[:,:, :,0]
# Drop final window each day to avoid crossing daily boundaries.
x=np.stack([p[:,i:i+959*6:6] for i in range(7)],axis=2).reshape(-1,7,5)
r=x[:,1:]/x[:,:-1]-1
n=len(r)
# Regime proxy: average absolute net log movement / path length, per asset
l=np.log1p(r)
eff=(abs(l.sum(1))/np.maximum(abs(l).sum(1),1e-14)).mean(1)
lo,hi=np.quantile(eff,[1/3,2/3])
print('windows, efficiency cuts',n,lo,hi)
ahead=raw[:,:,:,1]
x1=np.stack([ahead[:,i:i+959*6:6] for i in range(7)],axis=2).reshape(-1,7,5)
def play(kind,a,fee):
 v=np.ones(n)
 w=np.full((n,6),.2);w[:,5]=0
 for i in range(6):
  w[:,:5]*=fills[:,i]
  growth=w.sum(1);v*=growth;w/=growth[:,None]
  if i==5:break
  q=r[:,i];j=np.arange(n)
  target=np.full_like(w,.2);target[:,5]=0
  if kind<2:
   delta=np.where(np.ptp(q,axis=1)>0,a,0)*(1-2*kind)
   target[j,q.argmax(1)]+=delta
   target[j,q.argmin(1)]-=delta
  else:
   cash=(q.mean(1)<0)*a
   target[:,:5]-=cash[:,None]/5
   target[:,5]=cash
  assert np.allclose(target.sum(1),1) and target.min()>=0
  v*=1-fee*1e-4*abs(target-w).sum(1)/2
  w=target
 return (v-1)*1e4
for delay,fee in [(0,0),(0,1),(1,0),(1,1)]:
 print("delay seconds",delay)
 ticks=x.copy()
 if delay: ticks[:,1:6]=x1[:,1:6]
 fills=ticks[:,1:]/ticks[:,:-1]
 y=np.array([[play(k,a,fee) for a in [.05,.10,.15]] for k in range(3)]).transpose(2,0,1)
 g=y.mean(2)
 ss=((y-y.mean((1,2),keepdims=True))**2).sum()
 print('cost bp per one-way turnover',fee,'between-family SS fraction',3*((g-g.mean(1,keepdims=True))**2).sum()/ss)
 for label,idx in [('all',eff>=0),('chop',eff<=lo),('trend',eff>=hi)]:
  z=y[idx]; b=z[:,:,1];win=b.argmax(1)
  print(label,len(z),'10pp top shares M/C/D',np.bincount(win,minlength=3)/len(z),'ties',sum((b==b.max(1,keepdims=True)).sum(1)>1),'median top gap bp',np.median(np.diff(np.sort(b)[:,1:])[:,0]))
  print('M vs C all 9 pairings win fraction',(z[:,0,:,None]>z[:,1,None,:]).mean(),'parameter-sensitive windows',((z[:,0].max(1)>z[:,1].min(1))&(z[:,0].min(1)<z[:,1].max(1))).mean())
 train,test=np.split(y,2)
 best=train.mean(0).argmax(1)
 print('Jan-Mar highest mean settings (pp)',5*(best+1),'Apr-Jun mean bp by family & setting',test.mean(0))
 print('held-out best vs mean of other two bp',1.5*(test.mean(0)[np.arange(3),best]-test.mean((0,2))))
