import itertools, random, html, collections
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.goto('file://' + __import__('os').path.abspath('demo/index.html') + '')
    data = pg.evaluate("""()=>{const s=fresh();S=s;return Object.values(s.tasks).map(t=>{const cv=document.createElement('canvas');cv.width=cv.height=32;draw(cv,t.icon);
      const big=document.createElement('canvas');big.width=big.height=256;const x=big.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(cv,0,0,256,256);
      return {title:t.title,rooms:roomName(t),ids:roomsOf(t),icon:t.icon,freq:freqOf(t),desc:KINDS[t.icon][2],img:big.toDataURL()}})}""")
    b.close()

W, DAYS = 12, ['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag']
PERIOD = {'w':1,'f':2,'m':4,'tm':6,'q':12,'h':12}
FREQ = {'tw':'2x per week','w':'Elke week','f':'Om de 2 weken','m':'Om de 4 weken','tm':'Om de 6 weken','q':'Om de 12 weken','h':'Om de 24 weken'}
for t in data: t['name'] = f"{t['title']} {t['rooms'].lower()}" if t['rooms'] else t['title']

def options(t):
    f = t['freq']
    if f == 'tw': return [[(w, d) for w in range(W) for d in (a, a + gap)] for a in range(4) for gap in (3, 4) if a + gap < 7]
    P = PERIOD[f]
    return [[(w, d) for w in range(ph, W, P)] for ph in range(P) for d in range(7)]

vac = {r: i for i, t in enumerate(data) if t['icon'] == 'stofzuiger' for r in t['ids']}
mops = [i for i, t in enumerate(data) if t['icon'] == 'dweil']
def cost(occ):
    load = collections.Counter(x for o in occ for x in o)
    c = sum(n * n + 1000 * max(0, n - 4) for n in load.values())
    for m in mops:  # a mop needs its room vacuumed the same day or the day before
        v = set(occ[vac[data[m]['ids'][0]]])
        c += 300 * sum((w, d) not in v and (w, d - 1) not in v for w, d in occ[m])
    return c

best = None
opts = [options(t) for t in data]
for seed in range(6):
    r = random.Random(seed)
    occ = [r.choice(o) for o in opts]; c = cost(occ); T = 60.0
    for it in range(60000):
        i = r.randrange(len(data)); old = occ[i]; occ[i] = r.choice(opts[i]); n = cost(occ)
        if n <= c or r.random() < 2.718 ** ((c - n) / T): c = n
        else: occ[i] = old
        T = max(1.0, T * .9999)
    if best is None or c < best[0]: best = (c, list(occ))
occ = best[1]

# Split each day over two people: two slots each, alternate per task, mop with its vacuum when possible.
last, total, plan = {}, [0, 0], {}
for w in range(W):
    week = [0, 0]
    for d in range(7):
        items = [i for i in range(len(data)) if (w, d) in occ[i]]
        assert len(items) <= 4, 'day overloaded'
        def score(a):
            s = sum(3 for i, p in zip(items, a) if last.get(i) == p)
            for i, p in zip(items, a):
                if i in mops:
                    v = vac[data[i]['ids'][0]]
                    if v in items and a[items.index(v)] != p: s += 10
            n = [a.count(0), a.count(1)]
            return s + 2 * abs(week[0] + n[0] - week[1] - n[1]) + abs(total[0] + n[0] - total[1] - n[1])
        a = min((a for a in itertools.product((0, 1), repeat=len(items)) if a.count(0) <= 2 and a.count(1) <= 2), key=score)
        plan[w, d] = [[], []]
        for i, p in zip(items, a):
            plan[w, d][p].append(i); last[i] = p; week[p] += 1; total[p] += 1
        for p in (0, 1): plan[w, d][p].sort(key=lambda i: i in mops)

# checks
for m in mops:
    v = set(occ[vac[data[m]['ids'][0]]])
    assert all((w, d) in v or (w, d - 1) in v for w, d in occ[m]), data[m]['name']
for i, t in enumerate(data):
    n = len(occ[i]); assert n == (24 if t['freq'] == 'tw' else W // PERIOD[t['freq']]), t['name']
per_week = [[sum(len(plan[w, d][p]) for d in range(7)) for p in (0, 1)] for w in range(W)]
print('tasks', len(data), 'per week per person', per_week, 'total', total)

def when(i):
    f = data[i]['freq']; days = sorted({d for _, d in occ[i]}); weeks = sorted({w + 1 for w, _ in occ[i]})
    dn = ' + '.join(DAYS[d][:2].lower() for d in days)
    if f in ('tw', 'w'): return f'{dn}, elke week'
    return f"{dn}, week {', '.join(map(str, weeks))}" + (' (oneven ronde)' if f == 'h' else '')

E = html.escape
css = '''@page{size:A4;margin:11mm}*{box-sizing:border-box}body{margin:0;font:9.5pt/1.3 "Liberation Sans",Arial,sans-serif;color:#100F0F}
h1{font-size:18pt;margin:0 0 2mm}h2{font-size:12pt;margin:4mm 0 1.5mm}img{image-rendering:pixelated}
table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:.6pt solid #878580;text-align:left;vertical-align:middle}
.list td,.list th{padding:.8mm 2mm}.list tr{break-inside:avoid}.list img{width:8mm;height:8mm;display:block}.list th{background:#E6E4D9;font-size:8.5pt}
.cat td{background:#100F0F;color:#FFFCF0;font-weight:700}
.page{break-before:page}.head{display:flex;justify-content:space-between;align-items:baseline}
.week th{background:#E6E4D9;padding:2mm}.week th.d{width:22mm}.week td{height:33.5mm;padding:0 2mm}.week td.d{font-weight:700;background:#F2F0E5}
.slot{display:flex;align-items:center;gap:2mm;height:16mm}.slot+.slot{border-top:.6pt dashed #B7B5AC}
.slot img{width:11mm;height:11mm;flex:none}.slot span{flex:1;font-size:9.5pt;line-height:1.2}.box{width:7mm;height:7mm;border:1.2pt solid #100F0F;flex:none}
.free span{color:#878580}.free .ph{width:11mm;flex:none}.free .box{border-style:dashed;border-color:#878580}small{display:block;font-size:7.5pt;color:#6F6E69}
li{margin:1.5mm 0}.line{display:inline-block;width:42mm;border-bottom:.8pt solid #100F0F}'''

out = [f'<!DOCTYPE html><meta charset="utf-8"><title>Doek op - takenlijst en weekschema</title><style>{css}</style>']
out.append('<h1>Doek op: alle taken</h1><p>' + str(len(data)) + ' taken, gesorteerd op hoe vaak ze terugkomen. "Wanneer" verwijst naar het weekschema van 12 weken verderop.</p>')
out.append('<table class="list"><colgroup><col style="width:13mm"><col style="width:66mm"><col style="width:27mm"><col style="width:40mm"><col></colgroup><thead><tr><th></th><th>Taak</th><th>Hoe vaak</th><th>Wanneer</th><th>Zo doe je het</th></tr></thead><tbody>')
for f, label in FREQ.items():
    idx = sorted((i for i, t in enumerate(data) if t['freq'] == f), key=lambda i: data[i]['name'])
    if not idx: continue
    out.append(f'<tr class="cat"><td colspan="5">{label} ({len(idx)})</td></tr>')
    for i in idx:
        t = data[i]
        out.append(f'<tr><td><img src="{t["img"]}"></td><td><b>{E(t["name"])}</b></td><td>{label}</td><td>{when(i)}</td><td>{E(t["desc"])}</td></tr>')
out.append('</tbody></table>')
out.append('''<div class="page"><h1>Zo gebruik je het weekschema</h1>
<p>Huisgenoot A: <span class="line"></span> &nbsp; Huisgenoot B: <span class="line"></span></p>
<ol>
<li>Print de 12 weekpagina's en hang de huidige week op, bijvoorbeeld op de koelkast.</li>
<li>Begin op een maandag bij week 1. Vul bovenaan de datum in.</li>
<li>Kijk bij vandaag in je eigen kolom: daar staan hooguit 2 taken. Zet een kruisje als het klaar is.</li>
<li><b>Dweilen mag alleen na stofzuigen.</b> Het schema zet dweilen op de dag van het stofzuigen of de dag erna. Is er niet gezogen, doe dat dan eerst.</li>
<li><b>Gemist?</b> Schrijf de taak op een lege inhaalregel later in de week. Lukt dat niet, sla hem over tot de volgende keer. Stapel niets op.</li>
<li><b>Meer kamers gedaan, of zin in meer?</b> Kruis de taak af waar hij eerstvolgend staat. Die dag is die regel dan vrij.</li>
<li>Na week 12 begin je weer bij week 1: dat is ronde 2.</li>
<li><b>Taken "om de 24 weken"</b> doe je alleen in oneven rondes (1, 3, 5). In even rondes is die regel vrij.</li>
<li><b>Restafval:</b> breng weg als de zak vol is. Vaatwasser vol buiten het schema om? Gewoon aanzetten.</li>
</ol></div>''')
for w in range(W):
    out.append(f'<div class="page"><div class="head"><h1>Week {w+1} van 12</h1><div>Week van <span class="line" style="width:30mm"></span> &nbsp; Ronde <span class="line" style="width:10mm"></span></div></div>')
    out.append('<table class="week"><thead><tr><th class="d">Dag</th><th>A: </th><th>B: </th></tr></thead><tbody>')
    for d in range(7):
        out.append(f'<tr><td class="d">{DAYS[d]}</td>')
        for p in (0, 1):
            out.append('<td>')
            for i in plan[w, d][p]:
                t = data[i]; note = '<small>alleen in oneven rondes</small>' if t['freq'] == 'h' else ''
                out.append(f'<div class="slot"><img src="{t["img"]}"><span>{E(t["name"])}{note}</span><i class="box"></i></div>')
            for _ in range(2 - len(plan[w, d][p])):
                out.append('<div class="slot free"><i class="ph"></i><span>Vrij / inhalen:</span><i class="box"></i></div>')
            out.append('</td>')
        out.append('</tr>')
    out.append('</tbody></table></div>')
open('plan.html', 'w').write(''.join(out))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('file://' + __import__('os').path.abspath('plan.html') + '')
    pg.pdf(path='Doek op takenlijst en weekschema.pdf', prefer_css_page_size=True, print_background=True)
    b.close()
