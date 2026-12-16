import numpy as np,contextlib,io,runpy,sys
from scipy.stats import rankdata
with contextlib.redirect_stdout(io.StringIO()):
 a=runpy.run_path("replay.py")
a['play'].__globals__['fills']=1+a['r']
m,c=[[a['play'](k,z,0) for z in [.05,.1,.15]] for k in [0,1]]
z=(np.array(m)[:,None,:]>np.array(c)[None,:,:]).mean((0,1)).reshape(6,959)
print('daily M win fractions',z.mean(1))
for lag in [1,2,5,10,20,40]:
 print('lag',lag,np.corrcoef(z[:,:-lag].flatten(),z[:,lag:].flatten())[0,1])
print('whole date bootstrap descriptive percentiles',np.quantile(np.random.default_rng(42).choice(z.mean(1),(50000,6)).mean(1),[.025,.975]))
rules=np.loadtxt('rules.txt',int);N=len(rules)
hold=N-1 # lexicographically last truth table always holds
def rate(x,y):return ((x>y)+.5*(x==y)).mean()
for mode in ['00','01','10','11']:
 x=np.memmap('score'+mode,dtype=float,mode='r',shape=(5754,N))
 daily=[]
 for d in range(6):
  r=rankdata(x[d*959:(d+1)*959],axis=1,method='average')
  daily.append((r.mean(0)-1)/(N-1))
 daily=np.array(daily);train=daily[:3].mean(0);test=daily[3:].mean(0)
 ids=np.argsort(-train,kind='stable');b=ids[0];top=ids[:50]
 print('delay/cost',mode,'winner',rules[b], 'train',train[b],'test',test[b],'hold test',test[hold], 'vs hold',rate(x[2877:,b],x[2877:,hold]),'max test',test.max())
 print('daily winner scores',daily[:,b],'top50 identical return fraction to hold', (x[2877:,top]==x[2877:,hold,None]).mean(),'top50 inside later top50',len(set(top)&set(np.argsort(-test)[:50])))
 print('held-out points of winner against toughest counter',min(rate(x[2877:,b],x[2877:,j]) for j in range(N) if j!=b))
 np.savetxt('daily'+mode+'.csv',np.c_[rules,daily.T],delimiter=',',fmt=['%d']*3+['%.9f']*6,header='rule1,rule2,rule3,Jan1,Feb1,Mar1,Apr1,May1,Jun1')
