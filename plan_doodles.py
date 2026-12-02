import json,math,random
from pathlib import Path
random.seed(7)
def smooth(p,closed=False):
    q=([p[-1]]+p+[p[0],p[1]]) if closed else ([p[0]]+p+[p[-1]])
    out=[]
    for a,b,c,d in zip(q,q[1:],q[2:],q[3:]):
        n=max(2,round(math.dist(b,c)/6))
        for j in range(n):
            t=j/n
            out.append([.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in [0,1]])
    return out+[list(p[0] if closed else p[-1])]
def c(*p):return smooth(list(p))
def loop(p):return smooth(p,True)
def oval(x,y,rx,ry):return [[x+rx*math.cos(i*math.tau/12),y+ry*math.sin(i*math.tau/12)]for i in range(13)]
D=[]
def add(word,v,paths):
    D.append({'name':f'{word} — Quick doodle {v+1}','strokes':[[[round(490+4*x,1),round(430+4*y,1)]for x,y in s]for s in paths]})
pillows=[
 [loop([(-34,-22),(-10,-24),(30,-21),(28,1),(32,23),(4,21),(-33,24),(-29,0)]),c((-28,-17),(-22,-12),(-21,-9)),c((26,18),(21,14),(19,10))],
 [loop([(-29,-28),(0,-30),(29,-26),(32,0),(27,29),(-3,31),(-31,25),(-32,0)]),c((-24,23),(-6,26),(20,24)),c((-23,-22),(-19,-16),(-18,-13))],
 [loop([(-36,-12),(-15,-27),(29,-23),(35,-7),(25,22),(-19,29),(-33,16)]),c((-28,17),(-14,23),(23,16),(30,2)),c((26,-18),(21,-12),(19,-9))],
 [loop([(-36,-20),(-10,-24),(31,-19),(27,0),(34,23),(3,27),(-34,21),(-29,-2)]),c((-29,-15),(-22,-8),(-20,-3)),c((27,19),(20,12),(18,7)),c((-33,22),(-13,28),(11,28))],
 [loop([(-38,-15),(-27,-23),(-3,-20),(24,-22),(38,-14),(33,1),(37,17),(23,23),(-4,20),(-29,24),(-38,15),(-33,0)]),c((-27,-15),(-24,0),(-27,16)),c((27,-15),(24,0),(28,16))]
]
for v,p in enumerate(pillows):add('Pillow',v,p)
for v in range(5):
    paths=[loop([(-42,-16),(-17,-19),(34,-16),(40,1),(42,20),(3,22),(-42,19),(-40,0)])]
    for row in range(2):
        for col in range(5 if v!=4 else 4):
            x=-31+col*(13 if v!=4 else 19)+random.uniform(-1,1);y=-10+row*12+random.uniform(-1,1)
            if v==4: paths.append(oval(x+3,y+3,2.8,3))
            else:paths.append(c((x,y+1),(x+6,y),(x+6,y+6),(x,y+6)))
    paths.append(c((-15,15),(0,16),(19,15)))
    if v in [0,3]:paths.append(c((1,-18),(1,-28),(12,-31),(15,-38)))
    if v==1: paths=[[[x,y+abs(x)*.16]for x,y in s]for s in paths]
    if v==2: paths=[[[x+y*.5,y-x*.16]for x,y in s]for s in paths]
    if v==3: paths.append(c((-42,23),(-15,26),(32,24)))
    add('Keyboard',v,paths)
for v in range(5):
    if v==1:
        paths=[loop([(-40,-23),(0,-25),(40,-22),(39,23),(0,24),(-40,22)]),c((-4,24),(-4,34),(-17,36),(19,36)),c((-31,-13),(-22,-17),(-16,-18))]
    else:
        paths=[loop([(-32,-23),(-4,-25),(30,-22),(34,1),(30,25),(-4,27),(-33,23),(-34,0)]),loop([(-26,-16),(-8,-18),(14,-15),(15,1),(12,17),(-8,19),(-27,15),(-28,0)]),oval(25,-7,2.6,2.7),c((-14,-40),(-2,-25),(13,-40)),c((-22,26),(-27,35)),c((21,26),(26,35))]
        if v==2:paths=[[[x+y*.22,y+x*.13]for x,y in s]for s in paths]
        if v==3: paths.append(c((-34,25),(-16,29),(16,29),(29,26)))
        if v==4:paths.extend([c((-20,-2),(-18,-4),(-15,-2)),c((0,-2),(3,-4),(6,-2)),c((-13,7),(-6,11),(1,7))])
    add('Television',v,paths)
out=Path(__file__).with_name('doodle_coordinates.json');out.write_text(json.dumps(D,separators=(',',':')))
print(json.dumps({'drawings':len(D),'segments':[sum(len(s)-1 for s in d['strokes'])for d in D]}))
