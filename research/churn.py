import numpy as np,contextlib,io,runpy
from scipy.stats import rankdata
with contextlib.redirect_stdout(io.StringIO()): a=runpy.run_path('replay.py')
def thirds(v):return np.digitize(v,np.quantile(v,[1/3,2/3]))
t=thirds(a['eff']);cell=t*6+thirds(abs(a['l']).mean((1,2)))*2+(a['l'].mean((1,2))>0)
def top(x):return np.argsort(-x,kind='stable')[:50]
def pts(x,y):return (x>y)+.5*(x==y)
def code(j):return tuple(int(k) for k in rules[j])
rules=np.loadtxt('rules.txt')
h=2877
for mode in ['00','10','01','11']:
 x=np.memmap('score'+mode,dtype=float,mode='r',shape=(5754,len(rules)))
 r=np.concatenate([((rankdata(chunk,axis=1)-1)/5220).astype('f') for chunk in np.split(x,6)]).astype(float)
 u,v=r[:h].mean(0),r[h:].mean(0);A=top(u);B=top(v);lost=np.setdiff1d(A,B);new=np.setdiff1d(B,A)
 print(mode,len(set(A)&set(B)),len(lost),'lost mean points',u[lost].mean(),v[lost].mean())
 for c in [t,cell]:
  p,q=[np.bincount(g)/h for g in np.split(c,2)]
  adjusted=np.stack([r[h:][c[h:]==i].mean(0) for i in range(len(p))]).T@p
  print(len(p),'min count',round(h*min(min(p),min(q))),'mix distance',abs(p-q).sum()/2,'adjusted top retention',len(set(A)&set(top(adjusted))),'adjusted points',adjusted[lost].mean())
 b=A[0];j=pts(x[:h],x[:h,b,None]).mean(0).argmax()
 print('vs first champ',code(b),'early best response',code(j),pts(x[:,j],x[:,b]).reshape(6,-1).mean(1))
 for subset in [np.arange(5754)<h,np.arange(5754)>=h]:
  print('entrants vs displaced',np.mean([pts(x[subset,i,None],x[:,lost][subset]).mean() for i in new]))
