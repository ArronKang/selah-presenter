"""자체 제작 모션 배경(mp4)·정지 배경(jpg)·기도 패드(mp3) 생성기. python3 scripts/gen-media.py <name>"""
import sys, subprocess, numpy as np
from PIL import Image
OUT='public/backgrounds/'
W,H,FPS,SEC=640,360,24,8
N=FPS*SEC
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); x=(xx-W/2)/H; y=(yy-H/2)/H
def lerp(stops,t):
    t=np.clip(t,0,1); ks=np.array([s[0] for s in stops],np.float32)
    cs=np.array([[int(s[1][i:i+2],16) for i in (1,3,5)] for s in stops],np.float32)
    return np.stack([np.interp(t,ks,cs[:,c]) for c in range(3)],-1)
def rnd(seed,n):
    r=np.random.RandomState(seed); return r
def field(px,py,ph,seed,oct=5,base=1.6):
    """루프 가능한 흐름장: 정수 배 위상만 사용해 끊김 없이 반복"""
    r=np.random.RandomState(seed); v=np.zeros_like(px); a=1.0; f=base; tot=0
    for o in range(oct):
        th=r.rand()*6.28; k=r.choice([-1,1]); p=r.rand()*6.28
        v+=a*np.sin(f*(px*np.cos(th)+py*np.sin(th))*2+p+k*ph)*np.cos(f*(-px*np.sin(th)+py*np.cos(th))*1.7+p*2-k*ph)
        tot+=a; a*=.62; f*=1.75
    return v/tot
def marble(ph,seed,warp=.9):
    a=field(x,y,ph,seed,3,.55); b=field(x+3,y-2,ph,seed+1,3,.55)
    c=field(x+warp*a,y+warp*b,ph,seed+2,3,.7); d=field(x+warp*b,y-warp*a,ph,seed+3,3,.7)
    e=field(x+warp*c,y+warp*d,ph,seed+4,3,.8)
    return e,c,d
def shade(e,c,k=6):
    gy,gx=np.gradient(e); return np.clip(1+k*(gx*1.2-gy)*5,.5,1.45)
def vign(s=.55): return (1-s*np.clip((x*x*.55+y*y),0,1))[...,None]
def grain(im,i):
    r=np.random.RandomState(i%7); return im+r.randn(H,W,1)*.5
def marble_style(seed,pal,k=6,contrast=1.0,vg=.35,warp=.9):
    def fn(i):
        ph=2*np.pi*i/N; e,c,d=marble(ph,seed,warp)
        t=.5+.5*np.sin(2.6*e*contrast*2.2+c*1.6); im=lerp(pal,t)*shade(e,c,k)[...,None]
        hi=np.clip((d-.25)*2.2,0,1)[...,None]; im=im*(1-hi*.2)+255*hi*.05
        return im*vign(vg)*.88
    return fn
def glass(i):   # 세로 유리결 (틸·러스트)
    ph=2*np.pi*i/N; r=np.random.RandomState(4)
    off=np.zeros(W,np.float32)
    for o in range(9): off+=np.sin(x[0]*(6+o*9)+r.rand()*6.28+(1 if o%2 else -1)*ph*(o<4))/(1+o*.6)
    sy=y+off[None,:]*.10
    a=field(x*.9+off[None,:]*.05,sy*.7,ph,31,4,1.1); b=field(x*.8+2,sy*.6,ph,44,4,1.0)
    warm=np.clip(1.5*b+.55-x*.35*(-1),0,1); 
    teal=lerp([(0,'#020b10'),(.45,'#0b3f49'),(.75,'#1c7f86'),(1,'#7fd3cf')],.45+.55*a)
    rust=lerp([(0,'#0a0504'),(.5,'#7c2316'),(.8,'#cf4a2c'),(1,'#f1a07a')],.45+.6*field(x+4,sy,ph,71,4,1.2))
    m=np.clip((-x*.75+.1+.6*b),0,1)[...,None]; m=m*m*(3-2*m)
    return (teal*(1-m)+rust*m)*vign(.6)
def bokeh(seed,pal,count=70):
    r=np.random.RandomState(seed); P=[(r.rand()*2-1,r.rand()*1.2-.6,r.choice([1,1,2]),r.rand()*6.28,.012+r.rand()**2*.075,r.rand(),.15+r.rand()*.6) for _ in range(count)]
    base=None
    def fn(i):
        ph=2*np.pi*i/N; g=field(x,y,ph,seed+9,3,.8)
        im=lerp(pal[0],.5+.5*g+.25*y)
        add=np.zeros((H,W),np.float32); tint=np.zeros((H,W,3),np.float32)
        for (cx,cy,sp,p,rad,cc,al) in P:
            px=cx+.05*np.sin(ph*sp+p); py=((cy+.6-sp*1.2*i/N)%1.2)-.6 if False else cy+.05*np.cos(ph*sp+p*1.7)
            x0=int((px-rad*1.3)*H+W/2);x1=int((px+rad*1.3)*H+W/2)+1;y0=int((py-rad*1.3)*H+H/2);y1=int((py+rad*1.3)*H+H/2)+1
            x0,x1=max(0,x0),min(W,x1);y0,y1=max(0,y0),min(H,y1)
            if x1<=x0 or y1<=y0: continue
            dd=np.hypot(x[y0:y1,x0:x1]-px,y[y0:y1,x0:x1]-py)/rad
            s=np.clip((1-dd)*6*max(rad/.03,.4),0,1)*(.55+.45*np.clip(dd,0,1)**3)*al*(.6+.4*np.sin(ph*sp+p*3))
            tint[y0:y1,x0:x1]+=s[...,None]*lerp(pal[1],np.array([[cc]]))[0,0]
        return (im+tint*.62)*vign(.7)
    return fn
def rays(i):
    ph=2*np.pi*i/N; ang=np.arctan2(x+.0,y+.95); d=np.hypot(x,y+.95)
    s=sum(np.sin(ang*k+(1 if j%2 else -1)*ph+j*1.7)/(1+j*.35) for j,k in enumerate([7,13,21,34,55]))
    b=np.clip(.45+.28*s,0,1)**1.6*np.clip(1.55-d,0,1)**1.4
    g=np.clip(1.25-d*1.15,0,1)**2.2
    im=lerp([(0,'#050914'),(.35,'#0e2147'),(.65,'#3a6bb0'),(.88,'#cfe2ff'),(1,'#ffffff')],.10+b*.62+g*.55)
    return im*vign(.35)
def snow(i):
    r=np.random.RandomState(8); ph=2*np.pi*i/N
    im=lerp([(0,'#0a1a33'),(.5,'#16375f'),(1,'#3d6f9e')],.55+.35*field(x,y,ph,5,3,.7)-.35*y*-1*.5)
    t=np.zeros((H,W),np.float32)
    for _ in range(150):
        cx=r.rand()*1.9-.95; cy=r.rand(); sp=r.choice([1,1,2]); p=r.rand()*6.28; rad=.0025+r.rand()**3*.013; al=.35+r.rand()*.6
        px=cx+.03*np.sin(ph+p); py=((cy+sp*i/N)%1.0)*1.1-.55
        x0=max(0,int((px-rad*2)*H+W/2));x1=min(W,int((px+rad*2)*H+W/2)+2);y0=max(0,int((py-rad*2)*H+H/2));y1=min(H,int((py+rad*2)*H+H/2)+2)
        if x1<=x0 or y1<=y0: continue
        dd=np.hypot(x[y0:y1,x0:x1]-px,y[y0:y1,x0:x1]-py)/rad; t[y0:y1,x0:x1]+=np.exp(-dd*dd*1.3)*al
    return (im+np.clip(t,0,1)[...,None]*np.array([225,236,255]))*vign(.55)
S={
 'marble-violet':marble_style(3,[(0,'#2a12a8'),(.35,'#5b2be0'),(.7,'#b56bf0'),(1,'#f2b8f5')],4),
 'marble-graphite':marble_style(12,[(0,'#050506'),(.5,'#1d1e21'),(.82,'#5a5d63'),(1,'#a9adb3')],7),
 'marble-aqua':marble_style(21,[(0,'#04566b'),(.4,'#0c95a8'),(.75,'#3fd0cf'),(1,'#c9f7ee')],5),
 'marble-ocean':marble_style(35,[(0,'#020c3a'),(.45,'#0a3fae'),(.8,'#2f86f2'),(1,'#a5d4ff')],6),
 'marble-magenta':marble_style(47,[(0,'#4a0a8f'),(.4,'#c01a9a'),(.7,'#f23a6c'),(1,'#ffb08a')],5),
 'marble-ember':marble_style(58,[(0,'#120203'),(.5,'#6b0d12'),(.8,'#d9481c'),(1,'#ffc36b')],6),
 'frosted-glass':glass,
 'bokeh-gold':bokeh(5,([(0,'#0b0502'),(.6,'#3a1a08'),(1,'#7a3d12')],[(0,'#ff9d3c'),(.5,'#ffc978'),(1,'#fff0cf')])),
 'light-rays':rays,
 'snowfall':snow,
}
def still_hills(seed,sky,layers,sun=None):
    w,h=1920,1080; Y,X=np.mgrid[0:h,0:w].astype(np.float32); u=X/h; v=Y/h
    im=lerp(sky,v*1.15)
    if sun:
        d=np.hypot(u-sun[0],v-sun[1]); im+=np.exp(-d*d*9)[...,None]*np.array(sun[2],np.float32)*.75+np.exp(-d*d*220)[...,None]*160
    r=np.random.RandomState(seed)
    for j,(col,base,amp) in enumerate(layers):
        l=np.zeros(w,np.float32); a=amp; f=1.3+j*.5
        for o in range(9): l+=a*np.abs(np.sin(u[0]*f+r.rand()*6.28))*(1 if o<3 else .8); a*=.52; f*=2.03
        edge=base-l; m=np.clip((v-edge[None,:])*h,0,1)[...,None]
        c=np.array([int(col[i:i+2],16) for i in (1,3,5)],np.float32)
        fog=np.clip((v-edge[None,:])*2.6,0,1)[...,None]*.35; nxt=c*(1-fog)+im.mean((0,1))*fog*1.1
        im=im*(1-m)+nxt*m
    return im
STILL={
 'dawn-hills':lambda:still_hills(3,[(0,'#1b2a52'),(.45,'#8a5a7d'),(.7,'#f0a27a'),(1,'#ffdca8')],[('#6b5478',.72,.16),('#453a5e',.82,.14),('#262340',.93,.12),('#0f1022',1.02,.10)],(1.15,.56,(255,190,120))),
 'misty-mountains':lambda:still_hills(11,[(0,'#5d6c74'),(.5,'#a9b4b6'),(1,'#dfe3df')],[('#8b989c',.62,.22),('#5f6e74',.76,.20),('#37454b',.90,.17),('#151d21',1.04,.13)]),
 'night-hills':lambda:still_hills(29,[(0,'#040714'),(.6,'#10214a'),(1,'#2f5b8c')],[('#142a50',.74,.17),('#0b1836',.86,.15),('#040a1a',.99,.12)],(.55,.22,(150,180,230))),
}
def run(name):
    if name in STILL:
        im=STILL[name](); im+=np.random.RandomState(1).randn(1080,1920,1)*1.8
        I=Image.fromarray(np.clip(im,0,255).astype('uint8')); I.save(OUT+name+'.jpg',quality=88); I.resize((480,270),Image.LANCZOS).save(OUT+name+'.thumb.jpg',quality=82); return
    fn=S[name]
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-vf','scale=1280:720:flags=lanczos','-c:v','libx264','-preset','slow','-tune','fastdecode','-crf','20','-profile:v','main','-g','48','-bf','0','-movflags','+faststart','-pix_fmt','yuv420p',OUT+name+'.mp4'],stdin=subprocess.PIPE)
    for i in range(N):
        im=np.clip(grain(fn(i),i),0,255).astype('uint8'); p.stdin.write(im.tobytes())
        if i==40: Image.fromarray(im).resize((480,270),Image.LANCZOS).save(OUT+name+'.thumb.jpg',quality=84)
    p.stdin.close(); p.wait()
def pad(name,root):
    sr=44100; T=24; n=sr*T; t=np.arange(n)/sr; L=np.zeros(n); R=np.zeros(n); r=np.random.RandomState(2)
    ch=[root/2,root,root*1.5,root*2,root*2*1.25992,root*3,root*4]; am=[.9,.8,.55,.5,.28,.22,.12]
    for f,a in zip(ch,am):
        for h,g in ((1,1),(2,.28),(3,.09)):
            for det in (-1,1):
                ff=round((f*h*(1+det*.0016))*T)/T; lfo=1+.35*np.sin(2*np.pi*r.choice([1,2,3])/T*t+r.rand()*6.28); s=np.sin(2*np.pi*ff*t+r.rand()*6.28)*a*g*lfo
                pan=.5+det*.28; L+=s*(1-pan); R+=s*pan
    m=max(abs(L).max(),abs(R).max()); d=(np.stack([L,R],1)/m*.62*32767).astype('<i2')
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','s16le','-ar',str(sr),'-ac','2','-i','-','-b:a','128k',f'public/audio/{name}.mp3'],stdin=subprocess.PIPE); p.communicate(d.tobytes())
if __name__=='__main__':
    a=sys.argv[1]
    if a=='pads':
        for n,f in (('pad-c',130.81),('pad-d',146.83),('pad-e',164.81),('pad-g',98.0),('pad-a',110.0)): pad(n,f)
    else:
        for n in a.split(','): run(n)
