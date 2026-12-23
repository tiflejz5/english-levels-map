"""Sklada makieta/makieta.html z grafik paczki."""
import os,re
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
rd=lambda p:open(os.path.join(R,p),encoding='utf-8').read()
n=[0]
def sc(k):
    n[0]+=1; return re.sub(r'\b('+k+r'c\d)\b',lambda m:m[1]+f'-{n[0]}',rd(f'assets/krainy/scena-{k}.svg'))
st=lambda k:rd(f'assets/stemple/stempel-{k}.svg')
from urllib.parse import quote
wz=lambda k:'url(&quot;data:image/svg+xml,'+quote(rd(f'assets/wzory/wzor-{k}.svg'))+'&quot;)'
def node(x,y,t,cls='',ic='',tag=''):
    return f'<li class="n {cls}" style="left:{x}%;top:{y}px"><button class="zn">{ic}</button><span class="nt">{t}</span>{tag}</li>'
TENT='<svg viewBox="0 0 40 40" class="ic"><path d="M20 7L37 33H3Z"/><path class="w" d="M20 19l8 14H12z"/></svg>'
OK='<svg viewBox="0 0 24 24" class="ok"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
def road(pts,h,done):
    def d(p):
        s=f'M{p[0][0]} {p[0][1]}'
        for (a,b),(c,e) in zip(p,p[1:]): m=(b+e)/2; s+=f'C{a} {m} {c} {m} {c} {e}'
        return s
    return f'<svg class="road" viewBox="0 0 100 {h}" preserveAspectRatio="none"><path class="r0" d="{d(pts)}"/><path class="r1" d="{d(pts)}"/><path class="r2" d="{d(pts[:done])}"/></svg>'
P1=[(50,30),(30,56),(62,166),(74,276),(44,386),(24,496),(50,610)]
trail=lambda:('<ol class="trail" style="height:600px">'+road(P1,600,4)
 +node(30,56,'Przedstawianie się','done',OK)+node(62,166,'To be i have got','done',OK)
 +node(74,276,'Zaimki','now','','<span class="tu">Idziemy dalej</span>')
 +node(44,386,'Kim jesteś','')+node(24,496,'Liczby i daty','')+'</ol>')
def phone(title,body): return f'<figure><div class="ph">{body}</div><figcaption>{title}</figcaption></figure>'
nav='<nav class="bn"><b>Szlak</b><i>Dziś</i><i>Powtórki</i><i>Paszport</i><i>Więcej</i></nav>'
s1=f'''<div class="kraina-a1 land"><header class="sh">{sc('a1')}<div class="shT"><p>A1 · odcinek 1 z 5</p><h2>Polana</h2></div></header>
<div class="gr" style="--wz:{wz('a1')}"><div class="sec"><b>Pierwsze zdania</b><span>2 z 5</span></div>{trail()}</div></div>{nav}'''
s2=f'''<div class="kraina-a1 les"><div class="top"><span class="x">×</span><div class="bar"><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><i></i></div></div>
<p class="kick">Zaimki · zasada</p><h1>He robi. Him dostaje.</h1>
<div class="ex"><p><mark>He</mark> knows my sister.</p><small>On zna moją siostrę.</small></div><div class="ex"><p>My sister knows <mark>him</mark>.</p><small>Moja siostra go zna.</small></div>
<div class="trap"><b>Pułapka</b><p>Po polsku można pominąć „on”. Po angielsku nie: <s>Knows my sister.</s></p></div>
<div class="dock"><button class="btn">Sprawdzam się</button></div></div>'''
s3=f'''<div class="kraina-a1 res"><div class="rs">{sc('a1')}<div class="big">{st('a1')}</div></div><div class="rb"><h1>Pierwsze zdania za Tobą</h1><p class="ld">Umiesz się przedstawić i powiedzieć, kto kogo zna: <em>She knows him.</em></p>
<ul><li><b>5 z 5</b> przystanków</li><li><b>18 z 20</b> dobrych odpowiedzi</li><li><b>Piątek</b> krótka powtórka odcinka</li></ul></div>
<div class="dock"><button class="btn">Dalej: Przedimki<small>4 minuty</small></button><a>Na dziś wystarczy</a></div></div>'''
def cell(k,t,c): return f'<div class="st {c} kraina-{k}">{st(k)}<span>{t}</span></div>'
s4=f'''<div class="pas"><h1>Paszport wędrowca</h1><p class="ld">5 stempli · 23 dni na szlaku</p>
<div class="pg kraina-a1"><h3>Polana <span>A1</span></h3><div class="gd">{cell('a1','Pierwsze zdania','on ob1')}{cell('a1','Mój świat','on ob2')}{cell('a1','Codzienność','on fade')}{cell('a1','W mieście','on ob3')}{cell('a1','Przeszłość','')}</div><p class="fd">„Codzienność” blaknie. 2 minuty powtórki i wraca kolor.</p><button class="btn sm">Odśwież stempel</button></div>
<div class="pg kraina-a2"><h3>Las <span>A2</span></h3><div class="gd">{cell('a2','Wczoraj','on ob2')}{cell('a2','Ludzie i miejsca','')}{cell('a2','W podróży','')}</div></div></div>{nav.replace('<b>Szlak</b>','<i>Szlak</i>').replace('<i>Paszport</i>','<b>Paszport</b>')}'''
def strip(k,nm,l,t): return f'<section class="kraina-{k} land wide"><header class="sh">{sc(k)}<div class="shT"><p>{l}</p><h2>{nm}</h2></div></header></section>'
html=f'''<!doctype html><html lang="pl"><meta charset="utf-8"><title>Makieta v11</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="../assets/krainy-tokens.css"><link rel="stylesheet" href="makieta.css">
<main><div class="row">{phone('Szlak',s1)}{phone('Lekcja w krokach',s2)}{phone('Koniec odcinka: stempel',s3)}{phone('Paszport',s4)}</div>
<div class="lands">{strip('a1','Polana','A1 · poranek','Pierwsze zdania, mój dzień, zamawianie')}{strip('a2','Las','A2 · południe','Przeszłość, podróże, porównania')}{strip('b1','Wzgórza','B1 · złota godzina','Opinie, plany, pierwsze „gdyby”')}{strip('b2','Jezioro','B2 · zmierzch','Argumenty, spekulacje, rozmowa o pracę')}{strip('c1','Góry','C1 · ostatnie słońce','Inwersja, rejestr, tekst formalny')}{strip('c2','Szczyt','C2 · noc','Niuanse, ironia, mistrzostwo')}</div></main></html>'''
open(os.path.join(R,'makieta/makieta.html'),'w',encoding='utf-8').write(html)
