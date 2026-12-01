# Kreuzdame-Jingle: eigene Komposition, per Code erzeugt (keine fremden Samples).
import numpy as np, wave, sys
SR=44100; BPM=104; BEAT=60/BPM; BAR=4*BEAT; BARS=24
N=int(SR*(BARS*BAR+2.5)); L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)
def f(m): return 440*2**((m-69)/12)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR); j=min(N,i+len(sig)); s=sig[:j-i]*g
    L[i:j]+=s*np.sqrt((1-pan)/2); R[i:j]+=s*np.sqrt((1+pan)/2)
def pluck(m,dur=1.2,bright=0.5):
    OS=4; p=int(round(SR*OS/f(m)-0.5)); n=int(dur*SR*OS); y=np.zeros(n+p+1)
    x=rng.uniform(-1,1,p+1); x-=x.mean(); x=bright*x+(1-bright)*np.r_[x[0],(x[1:]+x[:-1])/2]
    y[:p+1]=x; k=p+1
    while k<n+p+1:
        e=min(k+p,n+p+1); y[k:e]=0.99925*0.5*(y[k-p:e-p]+y[k-p-1:e-p-1]); k=e
    y=y[p+1:]; y=y.reshape(-1,OS).mean(1); n=len(y); y-=np.convolve(y,np.ones(2048)/2048,'same')
    y*=np.minimum(1,np.arange(n)/SR/0.003)*np.minimum(1,(n-np.arange(n))/SR/0.05); return y*0.5
def bell(m,dur=1.4):
    t=np.arange(int(dur*SR))/SR; fr=f(m)
    s=np.sin(2*np.pi*fr*t)+0.35*np.sin(2*np.pi*2*fr*t)*np.exp(-t*6)+0.15*np.sin(2*np.pi*3.01*fr*t)*np.exp(-t*9)
    return s*np.exp(-t*3.2)*np.minimum(1,t/0.004)*0.32
def bass(m,dur):
    t=np.arange(int(dur*SR))/SR; fr=f(m)
    s=np.sin(2*np.pi*fr*t)+0.3*np.sin(2*np.pi*2*fr*t)+0.1*np.sin(2*np.pi*3*fr*t)
    env=np.minimum(1,t/0.01)*np.exp(-t*2.2)*np.minimum(1,(dur-t)/0.03)
    return s*env*0.42
def kick():
    t=np.arange(int(0.35*SR))/SR; ph=2*np.pi*np.cumsum(45+90*np.exp(-t*30))/SR
    return np.sin(ph)*np.exp(-t*9)*0.9
def hat(op=False):
    n=int((0.18 if op else 0.05)*SR); x=np.diff(rng.uniform(-1,1,n+1)); t=np.arange(n)/SR
    return x*np.exp(-t*(18 if op else 70))*0.12
def clap():
    n=int(0.22*SR); x=rng.uniform(-1,1,n); x=np.convolve(x,np.ones(6)/6,'same')-np.convolve(x,np.ones(40)/40,'same'); t=np.arange(n)/SR
    env=np.exp(-t*22)+0.6*np.exp(-np.maximum(0,t-0.012)*25)*(t>0.012)
    return x*env*0.55
def pad(ms,dur):
    t=np.arange(int(dur*SR))/SR; s=np.zeros_like(t)
    for m in ms:
        for d in (-0.08,0.08): s+=np.sin(2*np.pi*f(m)*(1+d/100)*t)+0.25*np.sin(2*np.pi*2*f(m)*t)
    env=np.minimum(1,t/0.4)*np.minimum(1,(dur-t)/0.5)
    return s*env*0.045
# G – D – Em – C
CH=[(55,[55,59,62,67,71]),(50,[50,54,57,62,66]),(52,[52,55,59,64,67]),(48,[48,52,55,60,64])]
MEL=[[79,None,78,76, 74,None,None,None],[74,None,76,78, 74,None,69,None],[71,None,74,76, 79,None,78,76],[76,None,74,72, 71,None,None,None]]
MEL2=[[83,None,81,79, 78,None,79,None],[78,None,76,74, 76,None,None,None],[76,None,79,83, 81,None,79,None],[79,None,76,74, 76,None,74,None]]
arp=[0,2,1,3,2,4,3,2]
kk=kick(); 
for bar in range(BARS):
    t0=bar*BAR; root,notes=CH[bar%4]; sec='intro' if bar<4 else 'A' if bar<12 else 'B' if bar<20 else 'out'
    for i,a in enumerate(arp):
        add(pluck(notes[a]+12,1.0,0.55),t0+i*BEAT/2,pan=-0.35 if i%2 else 0.35,g=0.55 if sec=='intro' else 0.45)
    if sec!='intro':
        for st,du in ((0,1.4),(1.5,0.45),(2,1.0),(3,0.45),(3.5,0.45)):
            add(bass(root-12,du*BEAT),t0+st*BEAT)
        for b in range(4):
            add(kk,t0+b*BEAT,g=0.85 if b%2==0 else 0.55)
            add(hat(),t0+b*BEAT+BEAT/2,pan=0.25); add(hat(),t0+b*BEAT,pan=0.25,g=0.5)
        add(clap(),t0+BEAT); add(clap(),t0+3*BEAT)
    if sec in ('A','B'):
        mel=(MEL if sec=='A' else MEL2)[bar%4]
        for i,m in enumerate(mel):
            if m: add(bell(m),t0+i*BEAT/2,pan=0.1,g=0.9)
    if sec in ('B','out'):
        add(pad([n+12 for n in notes[:3]],BAR+0.3),t0,g=1.0)
        add(hat(True),t0+3.5*BEAT,pan=-0.3)
    if sec=='out' and bar==BARS-1:
        add(pluck(67,2.5,0.5),t0+BAR,g=0.6); add(bell(79,2.5),t0+BAR,g=0.8); add(bass(43,2.0),t0+BAR); add(kk,t0+BAR)
# kleiner Raum: Multi-Tap-Echo
for d,g in ((0.031,0.22),(0.047,0.18),(0.071,0.14),(0.113,0.1),(BEAT*0.75,0.12)):
    k=int(d*SR); L[k:]+=g*R[:-k].copy(); R[k:]+=g*L[:-k].copy()
x=np.stack([L,R],1); x/=np.max(np.abs(x))*1.12
t=np.arange(N)/SR; end=BARS*BAR+2.5; x*=np.minimum(1,np.minimum(t/0.05,(end-t)/1.5))[:,None]
x=np.tanh(x*1.3)/np.tanh(1.3)
w=wave.open(sys.argv[1],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32000).astype('<i2').tobytes()); w.close()
print('dauer', round(end,2), 's')
