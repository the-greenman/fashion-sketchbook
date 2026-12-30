import numpy as np
def load(path):
    names=[];par=[];off=[];ch=[];stack=[];end=False;L=open(path).read().split('\n');i=0
    while not L[i].strip().startswith('MOTION'):
        t=L[i].split();i+=1
        if not t: continue
        if t[0] in('ROOT','JOINT'): names.append(t[1].split(':')[-1]);par.append(stack[-1] if stack else -1);off.append(None);ch.append(None);new=len(names)-1
        elif t[0]=='End': names.append(names[-1]+'_end' if False else names[stack[-1]]+'_end');par.append(stack[-1]);off.append(None);ch.append([]);new=len(names)-1
        elif t[0]=='{': stack.append(new)
        elif t[0]=='}': stack.pop()
        elif t[0]=='OFFSET': off[stack[-1]]=[float(x) for x in t[1:4]]
        elif t[0]=='CHANNELS': ch[stack[-1]]=t[2:]
    dt=float(L[i+2].split()[-1]); X=np.array([[float(v) for v in l.split()] for l in L[i+3:] if l.strip()]); return names,par,np.array(off),ch,dt,X
def rot(ax,a):
    a=np.radians(a);c,s=np.cos(a),np.sin(a);M=np.zeros((len(a),3,3));i='XYZ'.index(ax);j,k=(i+1)%3,(i+2)%3;M[:,i,i]=1;M[:,j,j]=c;M[:,k,k]=c;M[:,j,k]=-s;M[:,k,j]=s;return M
def fk(path,step=1):
    n,par,off,ch,dt,X=load(path);X=X[::step];F=len(X);P=np.zeros((F,len(n),3));G=np.zeros((F,len(n),3,3));c=0
    for j in range(len(n)):
        R=np.tile(np.eye(3),(F,1,1));t=np.tile(off[j],(F,1))
        if ch[j] and len(ch[j])==6: t=np.zeros((F,3))
        for h in ch[j]:
            v=X[:,c];c+=1
            if h.endswith('position'): t[:,'XYZ'.index(h[0])]+=v
            else: R=R@rot(h[0],v)
        if par[j]<0: P[:,j]=t;G[:,j]=R
        else: P[:,j]=P[:,par[j]]+np.einsum('fij,fj->fi',G[:,par[j]],t);G[:,j]=G[:,par[j]]@R
    return n,par,P,G,dt*step
def pick(n,*o): return next(n.index(x) for x in o if x in n)
def joints(n): 
    d={}
    for s,S in(('l','Left'),('r','Right')):
        d['hip'+s]=pick(n,S+'UpLeg',S+'Hip');d['knee'+s]=pick(n,S+'Leg',S+'Knee');d['ank'+s]=pick(n,S+'Foot',S+'Ankle');d['toe'+s]=pick(n,S+'ToeBase',S+'Toe');d['sho'+s]=pick(n,S+'Arm',S+'Shoulder');d['elb'+s]=pick(n,S+'ForeArm',S+'Elbow');d['wri'+s]=pick(n,S+'Hand',S+'Wrist')
    d['root']=0;d['head']=pick(n,'Head');d['neck']=pick(n,'Neck1','Neck');return d
