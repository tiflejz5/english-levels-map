"""Rysuje sceny krain, wzory podloza i stemple (oryginalne, z kodu). python3 scripts/build_grafiki.py"""
import os, random, math
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets')
W,H=1200,420
# tokeny: niebo1, niebo2, daleko, srodek, blisko, grunt, detal, swiatlo
P={
'a1':dict(l=['#fdeeb5','#fbd98a','#b9dd8f','#7cc46a','#3fa653','#2c8f47','#176335','#fff8dc'],d=['#1c3a3a','#2b5546','#2f6b4c','#27613f','#1f5236','#1a472f','#0e2f20','#f4e3a1']),
'a2':dict(l=['#d3eefb','#a9dcf4','#8cc6de','#4f9fc4','#22739f','#1a5f88','#0e3f60','#ffffff'],d=['#132c47','#1b4262','#1f4f73','#1a4365','#143754','#102e48','#091d30','#cfe8f7']),
'b1':dict(l=['#ffe3b0','#fbbf8c','#c79ad6','#9a6bc4','#7146a8','#5c3592','#3d2069','#fff3d6'],d=['#38244f','#5a3563','#5c3f86','#4c3275','#3e2763','#332054','#201338','#fbd9a0']),
'b2':dict(l=['#ffd9c2','#f79ea2','#d8688f','#b9487c','#8f2f66','#a83c72','#5c1a45','#fff0dd'],d=['#3a1a3c','#6b2a4f','#7a2f5b','#66254e','#4f1c3f','#571f45','#330f2a','#ffcfa8']),
'c1':dict(l=['#ffe9bf','#ffc163','#f0a04b','#dd7420','#a94a12','#b9540f','#6d2c0a','#fffaf0'],d=['#3a2019','#6d3718','#8a4a1e','#743a17','#572a12','#4c2511','#2c140a','#ffdca8']),
'c2':dict(l=['#0f3a52','#17687a','#1c8f94','#137579','#0c565e','#0b4c55','#06323b','#e9fffb'],d=['#07192b','#0d3a4c','#13626b','#0e4d57','#0a3a44','#082f39','#041c24','#d6fff6']),
}
N=['niebo1','niebo2','daleko','srodek','blisko','grunt','detal','swiatlo']
def v(i,k): return f'var(--sc-{N[i]},{P[k]["l"][i]})'
def hill(y,amp,seed,step=100,close=True):
    r=random.Random(seed); pts=[(x,y+r.uniform(-amp,amp)) for x in range(-step,W+2*step,step)]
    d=f'M{pts[0][0]} {pts[0][1]:.0f}'
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        m=(x0+x1)/2; d+=f'C{m:.0f} {y0:.0f} {m:.0f} {y1:.0f} {x1} {y1:.0f}'
    return d+f'V{H}H{-step}Z', pts
def yat(pts,x):
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        if x0<=x<=x1:
            t=(x-x0)/(x1-x0); a=1-t
            return a**3*y0+3*a*a*t*y0+3*a*t*t*y1+t**3*y1
    return pts[-1][1]
def pa(d,f,x=''): return f'<path d="{d}" fill="{f}"{x}/>'
def tuft(x,y,s,f):
    return pa(f'M{x-5*s:.1f} {y:.1f}q{1*s:.1f} {-9*s:.1f} {-3*s:.1f} {-14*s:.1f}q{5*s:.1f} {4*s:.1f} {6*s:.1f} {10*s:.1f}q0 {-10*s:.1f} {3*s:.1f} {-18*s:.1f}q{3*s:.1f} {9*s:.1f} {1*s:.1f} {18*s:.1f}q{3*s:.1f} {-6*s:.1f} {7*s:.1f} {-9*s:.1f}q{-4*s:.1f} {6*s:.1f} {-3*s:.1f} {13*s:.1f}z',f)
def fir(x,y,h,f,sh=None):
    w=h*.42; o=''
    for i in range(3):
        t=y-h+i*h*.24; b=t+h*.42; ww=w*(.5+.25*i)
        o+=pa(f'M{x:.0f} {t:.0f}L{x+ww:.0f} {b:.0f}H{x-ww:.0f}Z',f)
        if sh: o+=pa(f'M{x:.0f} {t:.0f}L{x+ww:.0f} {b:.0f}H{x:.0f}Z',sh)
    return o+f'<rect x="{x-h*.03:.0f}" y="{y-h*.12:.0f}" width="{h*.06:.0f}" height="{h*.16:.0f}" fill="{f}"/>'
def blaze(x,y,s,k):  # slupek ze znakiem szlaku
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M-9 0V-86l9-8 9 8V0Z" fill="{v(6,k)}"/>'
      f'<rect x="-7" y="-76" width="14" height="24" fill="{v(7,k)}"/><rect x="-7" y="-68" width="14" height="8" fill="{v(4,k)}"/></g>')
def scene(k):
    r=random.Random(k); o=[f'<rect width="{W}" height="{H}" fill="{v(0,k)}"/>']
    def band(y,h,op=1): o.append(f'<rect y="{y}" width="{W}" height="{h}" fill="{v(1,k)}" opacity="{op}"/>')
    if k=='a1':
        o.append(f'<circle cx="770" cy="150" r="118" fill="{v(1,k)}"/><circle cx="770" cy="150" r="66" fill="{v(7,k)}"/>')
        for (y,a,c,s) in[(215,26,2,1),(262,24,3,5),(318,20,4,9)]:
            d,p=hill(y,a,s,150); o.append(pa(d,v(c,k)))
            if c==3:
                for x in(330,372,905): 
                    yy=yat(p,x); o.append(f'<circle cx="{x}" cy="{yy-26:.0f}" r="25" fill="{v(4,k)}"/><circle cx="{x+7}" cy="{yy-32:.0f}" r="14" fill="{v(3,k)}"/><rect x="{x-3}" y="{yy-8:.0f}" width="6" height="18" fill="{v(6,k)}"/>')
        for _ in range(34):
            x=r.uniform(0,W); y=r.uniform(345,392); o.append(tuft(x,y,r.uniform(.8,1.5),v(6,k) if r.random()<.55 else v(3,k)))
        for _ in range(26):
            x=r.uniform(0,W); y=r.uniform(336,398); c=r.choice(['var(--sc-kwiat,#fff6d2)','var(--sc-kwiat2,#f6b73c)','var(--sc-kwiat3,#e8604c)'])
            o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.uniform(3.2,5):.1f}" fill="{c}"/>')
        o.append(blaze(520,360,1.05,k))
    if k=='a2':
        o.append(f'<circle cx="430" cy="110" r="52" fill="{v(7,k)}"/>'); band(150,120,.55)
        for base,h,c,n,s in[(250,120,2,30,1),(306,165,3,22,2),(372,230,4,13,3)]:
            q=random.Random(s)
            for i in range(n+1):
                x=i*W/n+q.uniform(-14,14); 
                if c==4 and 470<x<760: continue
                o.append(fir(x,base+q.uniform(-6,8),h*q.uniform(.78,1.12),v(c,k),v(c+1,k) if c>2 else None))
            o.append(f'<rect y="{base-24}" width="{W}" height="{H-base+24}" fill="{v(c,k)}"/>')
        o.append(pa(f'M560 {H}C590 392 640 384 610 366C596 356 606 344 622 340L632 341C622 350 628 356 648 366C690 386 690 400 700 {H}Z',v(1,k)))
        o.append(blaze(742,392,1.15,k))
    if k=='b1':
        o.append(f'<circle cx="640" cy="205" r="150" fill="{v(1,k)}"/><circle cx="640" cy="205" r="84" fill="{v(7,k)}"/>')
        for (y,a,c,s) in[(232,34,2,3),(282,36,3,8),(336,26,4,12)]:
            d,p=hill(y,a,s,240); cid=f'{k}c{c}'
            o.append(f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'+pa(d,v(c,k)))
            g=''.join(f'<path d="M{x} {H}Q{x+130} {y+20} {x+330} {y-70}" fill="none" stroke="{v(c+1,k)}" stroke-width="{7 if c<4 else 9}" opacity="{.45 if c<4 else .55}"/>' for x in range(-300,W+100,46 if c<4 else 60))
            if c!=2: o.append(f'<g clip-path="url(#{cid})">{g}</g>')
            if c==3:
                x=430; yy=yat(p,x); o.append(f'<path d="M{x-3} {yy+6:.0f}v-46h6v46z" fill="{v(6,k)}"/><ellipse cx="{x}" cy="{yy-58:.0f}" rx="34" ry="30" fill="{v(6,k)}"/><ellipse cx="{x-9}" cy="{yy-66:.0f}" rx="17" ry="13" fill="{v(5,k)}"/>')
        # balon
        o.append(f'<g transform="translate(850 118)"><path d="M0-52C34-52 48-28 44-4 40 18 18 34 9 46H-9C-18 34-40 18-44-4-48-28-34-52 0-52Z" fill="{v(3,k)}"/><path d="M0-52C14-52 20-28 18-4 16 18 8 34 4 46H-4C-8 34-16 18-18-4-20-28-14-52 0-52Z" fill="{v(7,k)}"/><path d="M-8 46h16v5l-2 14H-6l-2-14z" fill="{v(6,k)}"/></g>')
        o.append(blaze(735,372,1.05,k))
    if k=='b2':
        o.append(f'<circle cx="600" cy="222" r="136" fill="{v(1,k)}"/><circle cx="600" cy="222" r="78" fill="{v(7,k)}"/>')
        d,p=hill(204,24,4,170); o.append(pa(d,v(2,k),' opacity=".8"')); d,p=hill(228,10,6,130); o.append(pa(d,v(3,k)))
        for x in list(range(0,340,26))+list(range(880,1210,26)): o.append(fir(x+r.uniform(-6,6),248,r.uniform(46,84),v(4,k)))
        o.append(f'<rect y="242" width="{W}" height="180" fill="{v(5,k)}"/>')
        for i,y in enumerate(range(252,350,12)):
            w=150-i*9+r.uniform(-16,16); o.append(f'<rect x="{600-w/2:.0f}" y="{y}" width="{w:.0f}" height="5" rx="2.5" fill="{v(7,k)}" opacity="{.9-i*.07:.2f}"/>')
        for _ in range(40):
            x=r.uniform(0,W); y=r.uniform(256,400); w=r.uniform(24,80); o.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{w:.0f}" height="4" rx="2" fill="{v(r.choice([2,4,4]),k)}" opacity=".7"/>')
        o.append(f'<path d="M690 336q64 26 136 0q-10 28-40 30h-58q-30-2-38-30z" fill="{v(6,k)}"/><path d="M742 338v-22q0-9 9-9t9 9v22z" fill="{v(7,k)}"/><circle cx="751" cy="298" r="9" fill="{v(6,k)}"/><path d="M764 316l34 44" stroke="{v(7,k)}" stroke-width="4"/>')
        for x in(300,316,334,350,372,392): 
            h=r.uniform(56,104); o.append(f'<path d="M{x} 414q{r.uniform(-8,8):.0f} {-h/2:.0f} {r.uniform(-6,10):.0f} {-h:.0f}" stroke="{v(6,k)}" stroke-width="5" fill="none"/><rect x="{x-1}" y="{414-h-14:.0f}" width="9" height="28" rx="4.5" fill="{v(6,k)}"/>')
    if k=='c1':
        o.append(f'<circle cx="800" cy="128" r="58" fill="{v(7,k)}"/>'); band(188,232,.7)
        def mt(x,y,w,h,c,snow=True):
            b=y+h; o.append(pa(f'M{x-w} {b}L{x-w*.35:.0f} {y+h*.42:.0f}L{x-w*.22:.0f} {y+h*.36:.0f}L{x} {y}L{x+w*.3:.0f} {y+h*.4:.0f}L{x+w*.42:.0f} {y+h*.38:.0f}L{x+w} {b}Z',v(c,k)))
            o.append(pa(f'M{x} {y}L{x+w*.3:.0f} {y+h*.4:.0f}L{x+w*.42:.0f} {y+h*.38:.0f}L{x+w} {b}H{x+w*.12:.0f}L{x-w*.06:.0f} {y+h*.62:.0f}L{x+w*.08:.0f} {y+h*.4:.0f}Z',v(c+1,k)))
            if snow: o.append(pa(f'M{x} {y}L{x+w*.17:.0f} {y+h*.23:.0f}L{x+w*.08:.0f} {y+h*.2:.0f}L{x+w*.02:.0f} {y+h*.3:.0f}L{x-w*.05:.0f} {y+h*.2:.0f}L{x-w*.14:.0f} {y+h*.27:.0f}Z',v(7,k)))
        for a in[(150,150,240,230,2),(400,120,250,270,2),(1010,130,260,260,2)]: mt(*a)
        for a in[(620,70,300,330,3),(1190,190,220,220,3),(40,220,200,200,3)]: mt(*a)
        d,p=hill(352,16,11,130); o.append(pa(d,v(4,k)))
        for x in(250,280,318,352,880,915,950,990): o.append(fir(x,yat(p,x)+10,r.uniform(44,74),v(6,k)))
        o.append(blaze(520,384,1.1,k))
    if k=='c2':
        for i,(y,op) in enumerate([(70,.55),(104,.4),(140,.3)]):
            o.append(pa(f'M-20 {y+30}C200 {y-50} 330 {y+70} 560 {y+10}S960 {y-50} 1220 {y+30}V{y+66}C980 {y+0} 800 {y+90} 560 {y+60}S180 {y+10}-20 {y+86}Z',v(2,k),f' opacity="{op}"'))
        for _ in range(70):
            x=r.uniform(0,W); y=r.uniform(8,215); o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.choice([1.4,1.8,2.6])}" fill="{v(7,k)}" opacity="{r.uniform(.5,1):.2f}"/>')
        d,p=hill(300,30,21,120); o.append(pa(d,v(3,k)))
        o.append(pa('M250 420L430 240L462 262L600 86L716 236L748 222L960 420Z',v(4,k)))
        o.append(pa('M600 86L716 236L748 222L960 420H660L590 300L632 214Z',v(6,k)))
        o.append(pa('M600 86L660 164L634 158L616 200L588 166L556 186L536 168Z',v(7,k)))
        o.append(f'<path d="M598 90V34" stroke="{v(7,k)}" stroke-width="5"/><path d="M600 34l46 14-46 15z" fill="var(--sc-flaga,#ffb347)"/>')
        d,p=hill(372,14,31,100); o.append(pa(d,v(5,k)))
    if k!='b2': 
        d,_=hill(404,6,99,150); o.append(pa(d,v(5,k)))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice" class="scena scena-{k}" aria-hidden="true" focusable="false">'+''.join(o)+'</svg>'
# wzory podloza 120x120, bezszwowe (elementy nie dotykaja krawedzi)
def tile(k):
    r=random.Random('w'+k); o=[]; f='currentColor'
    if k=='a1':
        for x,y,s in[(24,40,.9),(82,30,.7),(56,84,1),(100,96,.75),(18,104,.7)]: o.append(tuft(x,y,s,f))
        for x,y in[(48,24),(92,62),(28,70)]: o.append(''.join(f'<circle cx="{x+4*math.cos(a):.1f}" cy="{y+4*math.sin(a):.1f}" r="2.3" fill="{f}"/>' for a in [i*2*math.pi/5 for i in range(5)]))
    if k=='a2':
        for x,y,h in[(28,52,40),(84,44,32),(58,108,46),(102,106,30),(14,108,26)]: o.append(fir(x,y,h,f))
    if k=='b1':
        for y in(0,30,60,90): o.append(f'<path d="M0 {y+15}C30 {y+1} 30 {y+1} 60 {y+15}S90 {y+29} 120 {y+15}" fill="none" stroke="{f}" stroke-width="4"/>')
    if k=='b2':
        for y,x in[(20,12),(20,72),(50,42),(50,96),(80,12),(80,72),(108,42)]: o.append(f'<path d="M{x-8} {y}q6-7 12 0t12 0" fill="none" stroke="{f}" stroke-width="3.6" stroke-linecap="round"/>')
    if k=='c1':
        for x,y,s in[(30,44,1),(88,34,.7),(66,98,1.15),(16,106,.6)]: o.append(pa(f'M{x-20*s:.0f} {y}L{x:.0f} {y-28*s:.0f}L{x+20*s:.0f} {y}H{x+7*s:.0f}L{x:.0f} {y-13*s:.0f}L{x-5*s:.0f} {y}Z',f))
    if k=='c2':
        for x,y,s in[(26,28,7),(86,22,4),(60,64,8),(104,80,5),(22,92,5),(74,106,4)]: o.append(pa(f'M{x} {y-s}Q{x} {y} {x+s} {y}Q{x} {y} {x} {y+s}Q{x} {y} {x-s} {y}Q{x} {y} {x} {y-s}Z',f))
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" color="#000">'+''.join(o)+'</svg>'
# stemple 120x120, jednokolorowe (currentColor), ksztalt inny dla kazdej krainy
SH={'a1':'<circle cx="60" cy="60" r="54"/>','a2':'<path d="M60 5l48 27v56l-48 27-48-27V32z"/>','b1':'<rect x="7" y="19" width="106" height="82" rx="41"/>','b2':'<path d="M60 6c30 0 54 20 54 50S84 114 60 114 6 86 6 56 30 6 60 6z"/>','c1':'<path d="M60 6l50 14v38c0 30-22 46-50 56C32 104 10 88 10 58V20z"/>','c2':'<path d="M38 7h44l31 31v44l-31 31H38L7 82V38z"/>'}
IC={'a1':'<path d="M30 80h60M44 80c0-16-4-26-13-33M44 80V42M44 80c0-14 4-24 12-30M76 80c0-14-4-22-11-28M76 80V46M76 80c0-12 4-20 11-26"/>',
'a2':'<path d="M44 30L26 62h11L24 82h40L51 62h11z M80 44L66 68h8l-9 14h30l-9-14h8z"/>',
'b1':'<path d="M22 78q18-34 40-20t36 20M36 78q14-18 28-10M60 46a11 11 0 1 1 22 0"/>',
'b2':'<path d="M28 72q8-9 16 0t16 0 16 0 16 0M36 86q8-9 16 0t16 0 16 0M36 60a24 24 0 0 1 48 0"/>',
'c1':'<path d="M22 82l26-46 14 22 10-14 26 38zM40 50l8 7 6-9"/>','c2':'<path d="M28 86l32-46 32 46zM60 40V22l16 6-16 6M34 40v.1M88 46v.1M28 58v.1"/>'}
def stamp(k):
    inner=SH[k]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" class="stempel stempel-{k}" aria-hidden="true">'
     f'<g stroke-width="5">{inner}</g><g stroke-width="2.5" stroke-dasharray="1 7" transform="translate(60 60) scale(.86) translate(-60 -60)">{inner}</g><g stroke-width="5">{IC[k]}</g></svg>')
for k in P:
    open(f'{R}/krainy/scena-{k}.svg','w').write(scene(k)); open(f'{R}/wzory/wzor-{k}.svg','w').write(tile(k)); open(f'{R}/stemple/stempel-{k}.svg','w').write(stamp(k))
css='/* Kolory scen krain. Generowane przez scripts/build_grafiki.py */\n'
for m,sel in(('l',':root'),('d',':root[data-theme="dark"]')):
    for k in P:
        css+=f'{sel} .kraina-{k}{{'+''.join(f'--sc-{n}:{c};' for n,c in zip(N,P[k][m]))+'}\n'
css+=':root[data-theme="dark"] .kraina-a1{--sc-kwiat:#d9d3a4;--sc-kwiat2:#c79336;--sc-kwiat3:#b5533f;}\n'
open(f'{R}/krainy-tokens.css','w').write(css)
