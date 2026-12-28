# 5 layout proposals: the app analyses a song and asks what the remix should be (1.0.205). python3 gen.py && node shot.cjs
import math, random
CSS = '''*{box-sizing:border-box}body{margin:0;background:#17181b;color:#e6e7ea;font:13px Inter,'Segoe UI',system-ui,sans-serif;padding:20px;width:1080px}
.no{color:#f5a623;font-weight:700;font-size:15px}.sub{color:#9a9ea8;margin:2px 0 12px}
.win{background:linear-gradient(#303236,#2a2c30);border:1px solid #101113;border-radius:10px;padding:16px;box-shadow:inset 0 1px 0 #44474d}
.bar{display:flex;align-items:center;gap:10px;margin-bottom:14px}.bar h2{font-size:18px;margin:0}.seg{margin-left:auto;display:flex;border:1px solid #17181a;border-radius:6px;overflow:hidden}.seg span{padding:4px 12px;background:#26282c;color:#a9adb6;font-size:12px}.seg .on{background:#5a4218;color:#ffb62e;font-weight:700}
.row{display:flex;gap:14px}.col{display:flex;flex-direction:column;gap:10px}.g{flex:1;min-width:0}
.card{background:#24262a;border:1px solid #3b3e44;border-radius:9px;padding:13px}.sel{border-color:#f5a623;box-shadow:0 0 0 1px #f5a623}
.l{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:#9a9ea8;font-weight:600}.s{color:#9a9ea8;font-size:12px;line-height:1.45}
.v{font-size:17px;font-weight:700}.o{color:#ffb62e}.lcd{background:#06080b;color:#7fc4ff;font:600 15px 'DejaVu Sans Mono',monospace;border-radius:5px;padding:4px 10px;border:1px solid #000}
.c{display:inline-block;padding:5px 12px;border-radius:6px;background:#33363b;border:1px solid #17181a;margin:0 6px 6px 0;font-weight:600;font-size:12.5px;color:#d3d5da}.c.on{background:#5a4218;color:#ffb62e;border-color:#f5a623}
.go{background:#f5a623;color:#1a1204;font-weight:700;border-radius:6px;padding:10px 20px;display:inline-block;font-size:14px}.gh{background:#33363b;border:1px solid #17181a;border-radius:6px;padding:9px 14px;display:inline-block;font-weight:600}
.sl{height:5px;border-radius:3px;background:#15161a;position:relative;margin:11px 0 8px}.sl b{position:absolute;inset:0 auto 0 0;background:#f5a623;border-radius:3px}.sl i{position:absolute;top:-5px;width:15px;height:15px;border-radius:50%;background:#ffb62e;margin-left:-7px}
.w{display:flex;align-items:center;gap:2px;height:48px;background:#121316;border-radius:6px;padding:0 8px;overflow:hidden}.w i{flex:1;border-radius:1px;background:#6f7480}.w i.o{background:#f5a623}
.n{width:24px;height:24px;border-radius:50%;background:#f5a623;color:#1a1204;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none}'''
def wave(col=0, h=48, n=150, seed=3):
    r = random.Random(seed)
    return f'<div class=w style="height:{h}px">' + ''.join(f'<i class="{"o" if col else ""}" style="height:{int(h*.86*min(1,(.35+.4*abs(math.sin(k/17))+.3*r.random())))}px"></i>' for k in range(n)) + '</div>'
sl = lambda p: f'<div class=sl><b style="width:{p}%"></b><i style="left:{p}%"></i></div>'
chips = lambda names, on: ''.join(f'<span class="c{" on" if n in on else ""}">{n}</span>' for n in names)
fact = lambda l, v: f'<div class=g><div class=l style="margin-bottom:5px">{l}</div><div class=v>{v}</div></div>'
GENRES = ['House','Tech House','Deep House','Afro House','Progressive House','Techno','Melodic Techno','Hard Techno','Trance','EDM','Drum and Bass','Dubstep','UK Garage','Disco','Amapiano','Reggaeton','Moombahton','Hip Hop','Synthwave','Lo-Fi']
VOC = ['Original behalten', 'Neue Stimme', 'Ohne Gesang']
def page(n, name, sub, body):
    open(f'v{n}.html', 'w').write(f'<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=no>Entwurf {n}: {name}</div><div class=sub>{sub}</div><div class=win><div class=bar><h2>Erstellen</h2><span class=seg><span>Einfach</span><span>Studio</span><span>Loops</span><span class=on>⇄ Remix</span></span></div>{body}</div>')

song = '<b style="font-size:15px">Night Driver</b> <span class=s>&nbsp;· 3:12</span>'
page(1, 'Gespräch', 'Die App sagt, was sie hört, und stellt eine Frage nach der anderen. Du klickst nur Antworten an.', f'''
<div class=row><div class="card g"><div style="margin-bottom:8px">{song}</div>{wave()}</div></div>
<div class=col style="margin-top:14px;padding:0 60px">
<div class=card style="border-radius:4px 14px 14px 14px"><b class=o>Das höre ich:</b> Deep House, 122 BPM, A-Moll, ruhig und dunkel, eine Männerstimme singt fast durchgehend. <span class=s>Stimmt nicht? Anklicken und ändern.</span></div>
<div style="align-self:flex-end;background:#5a4218;color:#ffd07a;padding:8px 16px;border-radius:14px 4px 14px 14px">Stimmt</div>
<div class=card style="border-radius:4px 14px 14px 14px"><b>Was soll mit der Stimme passieren?</b></div>
<div style="align-self:flex-end;background:#5a4218;color:#ffd07a;padding:8px 16px;border-radius:14px 4px 14px 14px">Original behalten</div>
<div class="card sel" style="border-radius:4px 14px 14px 14px"><div style="display:flex"><b>In welche Richtung soll der Remix gehen?</b><span class=s style="margin-left:auto">Frage 2 von 4</span></div><div style="margin-top:11px">{chips(['★ Tech House','★ Melodic Techno','★ Afro House']+[g for g in GENRES if g not in ('Tech House','Melodic Techno','Afro House')],['★ Tech House'])}</div><div class=s>★ passt laut Analyse am besten zu diesem Song</div></div>
<div style="display:flex;gap:8px;justify-content:flex-end"><span class=gh>Rest selbst entscheiden lassen</span><span class=go>Weiter</span></div></div>''')

page(2, 'Steckbrief und Fragen', 'Links steht, was die App im Song hört. Rechts sind alle Fragen auf einer Seite.', f'''
<div class=row><div class="card col" style="width:350px"><div>{song}</div>{wave(n=70)}
<div class=row>{fact('Genre','Deep House')}{fact('Tempo','<span class=lcd>122.0</span>')}</div><div class=row>{fact('Tonart','A-Moll')}{fact('Stimme','Mann, singt')}</div>
<div><div class=l style="margin-bottom:6px">Stimmung</div>{chips(['dunkel','ruhig','melancholisch'],[])}</div><div><div class=l style="margin-bottom:6px">Instrumente</div>{chips(['Bass','Synths','Klavier'],[])}</div>
<div><div class=l>Energie</div>{sl(42)}</div><div class=s>✎ Falsch erkannt? Jeden Wert kannst du anklicken und ändern.</div></div>
<div class="g col"><div class=card><b>1. Gesang</b><div style="margin-top:9px">{chips(VOC,['Original behalten'])}</div></div>
<div class=card><b>2. Welcher Club-Stil?</b><div style="margin-top:9px">{chips(GENRES,['Tech House'])}</div></div>
<div class=row><div class="card g"><b>3. Wie viel Druck?</b>{sl(75)}<div class=s style="display:flex;justify-content:space-between"><span>entspannt</span><span>Peak Time</span></div></div>
<div class="card g"><b>4. Tempo</b> <span class=lcd style="float:right">126</span><div style="clear:both"></div>{sl(55)}<div class=s>Original: 122</div></div></div>
<div class=card style="display:flex;align-items:center;gap:8px"><b style="margin-right:6px">5. Länge</b><span>{chips(['Wie der Song','1:00','3:00','5:00'],['3:00'])}</span></div>
<div><span class=go>⇄ Remix erstellen</span></div></div></div>''')

def prop(t, bpm, txt, tags, seed, sel=0):
    return f'<div class="card g col{" sel" if sel else ""}"><div style="display:flex;align-items:center"><span class=v>{t}</span><span class=lcd style="margin-left:auto">{bpm}</span></div>{wave(1,40,60,seed)}<div class=s style="min-height:56px">{txt}</div><div>{chips(tags,[])}</div><div><span class="{"go" if sel else "gh"}">Diesen erstellen</span></div></div>'
page(3, 'Drei Vorschläge', 'Die App hört den Song und schlägt drei fertige Remixe vor. Ein Klick genügt, ändern kannst du trotzdem alles.', f'''
<div class=card><div style="display:flex;align-items:center;margin-bottom:8px">{song}<span style="margin-left:auto">{chips(['Deep House','122 BPM','A-Moll','dunkel','Männerstimme'],[])}</span></div>{wave()}</div>
<div class=row style="margin:14px 0">{prop('Tech House',126,'Bleibt nah am Original: rollender Bass, trockene Drums, die Stimme steht vorne.',['3:00','viel Druck'],5,1)}{prop('Melodic Techno',128,'Dunkler und größer: lange Aufbauten, breite Synths, ein großer Break.',['5:00','Peak Time'],8)}{prop('Afro House',121,'Wärmer: Percussion, weicher Bass, lockerer Groove.',['4:00','entspannt'],11)}</div>
<div class=card style="display:flex;align-items:center;gap:22px"><div><div class=l style="margin-bottom:6px">Gesang</div>{chips(VOC,['Original behalten'])}</div><div class=g><div class=l>Druck</div>{sl(75)}</div><span class=gh>↻ Andere Vorschläge</span><span class=gh>✎ Selbst einstellen</span></div>
<div class=card style="margin-top:14px"><div class=l style="margin-bottom:8px">Oder ein anderes Genre</div>{chips(GENRES,[])}</div>''')

def line(l, a, b, last=0):
    return f'<div class=row style="align-items:center;padding:9px 0;{"" if last else "border-bottom:1px solid #3b3e44"}"><div class=l style="width:110px">{l}</div><div style="width:200px" class=s><span style="font-size:14px;color:#d3d5da">{a}</span></div><div class=o style="width:34px;font-size:18px">→</div><div class=g>{b}</div></div>'
page(4, 'Vorher und Nachher', 'Links der Song, wie er ist, rechts der Remix, wie er wird. Du änderst nur, was anders werden soll.', f'''
<div class=row><div class="card g"><div class=l style="margin-bottom:7px">Original · Night Driver · 3:12</div>{wave(n=100)}</div><div class="card g sel"><div class=l style="margin-bottom:7px"><span class=o>Remix · 4:00</span></div>{wave(1,48,100,9)}<div style="display:flex;gap:3px;margin-top:5px;font-size:10.5px;text-align:center">{''.join(f'<span style="flex:{w};background:{c};border-radius:3px;padding:2px 0">{t}</span>' for t,w,c in [('Intro',2,'#3b3e44'),('Strophe',4,'#5a4218'),('Drop',4,'#8a5c12'),('Break',2,'#3b3e44'),('Drop',4,'#8a5c12'),('Schluss',2,'#3b3e44')])}</div></div></div>
<div class=card style="margin:14px 0">{line('Genre','Deep House',chips(GENRES,['Tech House']))}{line('Tempo','122 BPM','<div style="display:flex;gap:14px;align-items:center"><div class=g>'+sl(55)+'</div><span class=lcd>126</span></div>')}{line('Tonart','A-Moll',chips(['bleibt','höher','tiefer'],['bleibt']))}{line('Stimmung','dunkel, ruhig',chips(['dunkel','treibend','fröhlich','episch'],['dunkel','treibend']))}{line('Stimme','Mann, singt',chips(VOC,['Original behalten']))}{line('Länge','3:12',chips(['wie der Song','1:00','3:00','4:00','5:00'],['4:00']),1)}</div>
<div style="display:flex;align-items:center;gap:12px"><span class=go>⇄ Remix erstellen</span><span class=gh>✨ Alles passend vorschlagen</span></div>''')

pts = [('Deep House',22,30),('Afro House',29,57),('Lo-Fi',8,48),('Tech House',56,46),('Techno',74,22),('Hard Techno',90,12),('Melodic Techno',52,20),('Trance',72,69),('EDM',89,84),('Reggaeton',46,88),('Moombahton',66,86),('Synthwave',34,12),('Drum and Bass',89,55),('Dubstep',90,34),('House',46,65),('Progressive House',58,74),('Disco',28,84),('UK Garage',72,49),('Amapiano',14,68),('Hip Hop',12,16)]
dots = ''.join(f'<div style="position:absolute;left:{x}%;top:{100-y}%;transform:translate(-50%,-5px);white-space:nowrap;text-align:center;font-size:12px;color:{"#ffb62e" if t=="Tech House" else "#a9adb6"};font-weight:600"><div style="width:9px;height:9px;border-radius:50%;background:{"#ffb62e" if t=="Tech House" else "#6f7480"};margin:0 auto {"17px" if t in ("Tech House","Deep House") else "3px"}"></div>{t}</div>' for t,x,y in pts)
def knob(l, v, a):
    return f'<div style="text-align:center" class=g><svg width=76 height=76 viewBox="0 0 76 76"><circle cx=38 cy=38 r=34 fill="#1b1c20" stroke="#4a4d54"/><circle cx=38 cy=38 r=25 fill="#3a3d43" stroke="#121316"/><line x1=38 y1=38 x2="{38+22*math.sin(math.radians(a)):.0f}" y2="{38-22*math.cos(math.radians(a)):.0f}" stroke="#ffb62e" stroke-width=4 stroke-linecap=round /></svg><div class=l>{l}</div><div class=lcd style="display:inline-block;margin-top:4px">{v}</div></div>'
page(5, 'Stil-Karte', 'Der erkannte Song liegt als Punkt auf einer Karte. Zieh den Punkt dorthin, wo der Remix klingen soll.', f'''
<div class=row><div class="card" style="width:610px"><div style="display:flex;margin-bottom:9px">{song}<span class=s style="margin-left:auto">erkannt: Deep House, 122 BPM, A-Moll, Männerstimme</span></div>
<div style="position:relative;height:370px;background:radial-gradient(circle at 58% 52%,#4a3512,#121316 62%);border-radius:8px;border:1px solid #000">{dots}
<svg style="position:absolute;inset:0" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio=none><line x1=22 y1=70 x2=56 y2=54 stroke="#ffb62e" stroke-width=2 stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/></svg>
<div style="position:absolute;left:22%;top:70%;width:24px;height:24px;margin:-12px;border:3px solid #7fc4ff;border-radius:50%"></div><div style="position:absolute;left:56%;top:54%;width:32px;height:32px;margin:-16px;border:4px solid #ffb62e;border-radius:50%"></div>
<span class=l style="position:absolute;left:10px;bottom:7px">ruhig</span><span class=l style="position:absolute;right:10px;bottom:7px">hart</span><span class=l style="position:absolute;left:10px;top:7px">hell</span></div>
<div class=s style="margin-top:8px"><span style="color:#7fc4ff">◯</span> dein Song &nbsp; <span class=o>◯</span> der Remix</div></div>
<div class="g col"><div class=card style="display:flex">{knob('Tempo','126',10)}{knob('Druck','75 %',68)}{knob('Länge','3:00',-30)}</div>
<div class=card><b>Gesang</b><div style="margin-top:9px">{chips(VOC,['Original behalten'])}</div><div class=s>Tonhöhe: Original</div></div>
<div class=card><b>Das wird gemacht</b><div class=s style="margin:7px 0 0">Tech House, 126 BPM, A-Moll, dunkel und treibend, rollender Bass, Original-Gesang, Break in der Mitte.</div></div>
<div><span class=go>⇄ Remix erstellen</span></div></div></div>''')

# the owner's choice (28.12.2026): proposal 3 with the map of proposal 5 and an optional prompt
MAP = f'''<div style="position:relative;height:330px;background:radial-gradient(circle at 58% 52%,#4a3512,#121316 62%);border-radius:8px;border:1px solid #000">{dots}
<svg style="position:absolute;inset:0" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio=none><line x1=22 y1=70 x2=56 y2=54 stroke="#ffb62e" stroke-width=2 stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/></svg>
<div style="position:absolute;left:22%;top:70%;width:24px;height:24px;margin:-12px;border:3px solid #7fc4ff;border-radius:50%"></div><div style="position:absolute;left:56%;top:54%;width:32px;height:32px;margin:-16px;border:4px solid #ffb62e;border-radius:50%"></div>
<span class=l style="position:absolute;left:10px;bottom:7px">ruhig</span><span class=l style="position:absolute;right:10px;bottom:7px">hart</span><span class=l style="position:absolute;left:10px;top:7px">hell</span></div>'''
page(6, 'Drei Vorschläge mit Stil-Karte und Prompt', 'Entwurf 3, dazu die Karte aus Entwurf 5 und ein Prompt-Feld, das leer bleiben darf.', f'''
<div class=card><div style="display:flex;align-items:center;margin-bottom:8px">{song}<span style="margin-left:auto">{chips(['Deep House','122 BPM','A-Moll','dunkel','Männerstimme'],[])}</span></div>{wave()}</div>
<div class=row style="margin:14px 0">{prop('Tech House',126,'Bleibt nah am Original: rollender Bass, trockene Drums, die Stimme steht vorne.',['3:00','viel Druck'],5,1)}{prop('Melodic Techno',128,'Dunkler und größer: lange Aufbauten, breite Synths, ein großer Break.',['5:00','Peak Time'],8)}{prop('Afro House',121,'Wärmer: Percussion, weicher Bass, lockerer Groove.',['4:00','entspannt'],11)}</div>
<div class=row><div class=card style="width:610px"><div style="display:flex;margin-bottom:9px"><b>Oder selbst einstellen: zieh den Punkt</b><span class=s style="margin-left:auto"><span style="color:#7fc4ff">◯</span> dein Song &nbsp; <span class=o>◯</span> der Remix</span></div>{MAP}</div>
<div class="g col"><div class=card style="display:flex">{knob('Tempo','126',10)}{knob('Druck','75 %',68)}{knob('Länge','3:00',-30)}</div>
<div class=card><b>Gesang</b><div style="margin-top:9px">{chips(VOC,['Original behalten'])}</div><div class=s>Tonhöhe: Original</div></div>
<div class=card><b>Eigener Prompt</b> <span class=s>(freiwillig)</span><div style="margin-top:9px;background:#121316;border:1px solid #000;border-radius:6px;padding:9px;height:62px" class=s>z. B. mit Saxofon, langer Aufbau vor dem Drop</div></div></div></div>
<div class=row style="margin-top:14px;align-items:center"><span class=go>⇄ Remix erstellen</span><span class=gh>↻ Andere Vorschläge</span><span class=s>Tech House, 126 BPM, 3:00, Original-Gesang</span></div>''')
