import math,json,random
from pathlib import Path
random.seed(13)
def curve(points,closed=False,step=2.5):
    p=list(points)
    if closed: p=[p[-1]]+p+[p[0],p[1]]
    else: p=[p[0]]+p+[p[-1]]
    out=[]
    for a,b,c,d in zip(p,p[1:],p[2:],p[3:]):
        n=max(2,int(math.dist(b,c)/step))
        for j in range(n):
            t=j/n
            out.append([.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in (0,1)])
    out.append(list(points[0] if closed else points[-1]));return out
def ellipse(x,y,rx,ry,n=32): return [[x+rx*math.cos(i*2*math.pi/n),y+ry*math.sin(i*2*math.pi/n)] for i in range(n+1)]
def box(x,y,w,h,r=2):
    return curve([(x+r,y),(x+w-r,y),(x+w,y+r),(x+w,y+h-r),(x+w-r,y+h),(x+r,y+h),(x,y+h-r),(x,y+r)],True,3)
def c(*pts):return curve(pts)
def l(*pts):return list(pts)
D=[]
def add(word,style,strokes,size='Small',transform=None):
    if transform: strokes=[[transform(x,y) for x,y in s] for s in strokes]
    D.append({'name':f'{word} — {style}','size':size,'strokes':[[[round(490+x*4,1),round(430+y*4,1)] for x,y in s] for s in strokes]})
# Each design has its own silhouette and details, rather than rotated copies.
p=[(-39,-26),(-21,-30),(16,-28),(38,-25),(35,-9),(36,12),(40,29),(18,27),(-16,29),(-39,25),(-35,7),(-36,-10)]
add('Pillow','1 Soft minimal',[curve(p,True),c((-34,-21),(-27,-17),(-24,-14)),c((33,23),(27,18),(24,16)),c((-32,21),(-27,19),(-23,18))])
add('Pillow','2 Cute cushion',[curve([(-31,-32),(-9,-35),(23,-32),(34,-20),(36,8),(26,31),(-6,34),(-31,27),(-35,5)],True),curve([(-26,-27),(-8,-30),(22,-27),(29,-16),(30,8),(23,26),(-5,29),(-26,23),(-29,4)],True),ellipse(-10,0,1.2,2,10),ellipse(11,0,1.2,2,10),c((-6,9),(0,13),(7,9)),c((-18,-22),(-14,-17),(-15,-13))],'Medium')
add('Pillow','3 Angled seam',[curve([(-43,-14),(-24,-30),(20,-34),(40,-19),(39,5),(24,25),(-17,34),(-39,20),(-38,1)],True),c((-38,18),(-16,29),(23,21),(36,3)),c((-36,-11),(-24,-24),(18,-28),(34,-18)),c((-26,-23),(-24,-17),(-21,-14)),c((28,19),(23,12),(21,8)),c((-33,17),(-25,15),(-20,13))])
add('Pillow','4 Loose sketch',[curve([(-40,-24),(-20,-28),(18,-26),(39,-23),(35,-1),(39,26),(14,31),(-18,28),(-40,26),(-36,0)],True),c((-41,-23),(-25,-30),(5,-28),(30,-25)),c((-38,27),(-17,32),(15,33),(38,28)),c((-34,-19),(-28,-12),(-26,-5)),c((32,-18),(25,-12),(24,-7)),c((-33,21),(-27,16),(-20,14)),c((33,23),(24,17),(20,9)),c((-24,-10),(-23,-5),(-24,-1)),c((24,20),(19,15),(17,11))])
add('Pillow','5 Cloud bolster',[curve([(-42,-17),(-34,-26),(-19,-24),(-5,-28),(14,-25),(32,-26),(42,-16),(39,0),(43,17),(32,26),(15,24),(-2,29),(-20,25),(-36,27),(-43,18),(-39,0)],True),c((-34,-19),(-30,-5),(-31,12),(-34,20)),c((34,-20),(30,-6),(31,11),(35,20)),c((-24,17),(-10,20),(7,19),(22,18))],'Medium')
# Keyboards: independent layouts and projections; gently rounded keycaps.
for v in range(5):
    strokes=[]
    if v==0:
        strokes=[box(-43,-22,86,46,5)]
        for row in range(3):
            for col in range(10): strokes.append(box(-38+col*7.7,-17+row*9,6,6,1.3))
        strokes+=[box(-20,12,40,6,1.5),c((0,-22),(0,-33),(9,-37),(12,-45))]
    elif v==1:
        strokes=[curve([(-43,-17),(-24,-25),(0,-14),(23,-25),(43,-17),(44,16),(23,25),(0,14),(-23,25),(-44,16)],True)]
        for side in [-1,1]:
            for row in range(3):
                for col in range(4):
                    x=side*(8+col*8); y=-11+row*9-abs(x)*.15
                    strokes.append(box(x-3,y,6,6,1.4))
            strokes.append(curve([(side*5,14),(side*14,19),(side*27,18),(side*27,12),(side*15,13)],True,3))
        strokes+=[c((0,-14),(1,-29),(-7,-36),(-4,-44))]
    elif v==2:
        strokes=[box(-43,-23,86,46,4),c((-43,21),(-41,27),(35,28),(43,23))]
        for row in range(3):
            for col in range(9): strokes.append(box(-38+col*8.5,-17+row*9,6.7,6,1.2))
        strokes+=[box(-23,12,42,6,1.2),box(-37,12,10,6,1.2),box(24,12,13,6,1.2)]
    elif v==3:
        strokes=[box(-44,-21,88,43,3),c((-44,22),(-20,25),(12,24),(43,23))]
        for row in range(3):
            # Open, quick key contours create an intentionally sketchy treatment.
            for col in range(9):
                x=-38+col*8.5+random.uniform(-.4,.4);y=-16+row*9
                strokes.append(c((x+6,y+.5),(x,y),(x-.3,y+5.8),(x+6,y+6.2),(x+6.3,y+1.5)))
        strokes+=[c((-20,12),(-21,18),(19,18),(20,12),(-18,12)),c((8,-21),(8,-33),(16,-36),(18,-43))]
    else:
        strokes=[curve([(-41,-18),(-30,-27),(31,-27),(43,-16),(44,20),(30,28),(-32,28),(-44,19)],True)]
        for row in range(3):
            for col in range(8): strokes.append(ellipse(-33+col*9.4+(row%2)*2,-15+row*10,3.1,3.2,12))
        strokes+=[box(-23,13,46,6,2.4),c((0,-27),(-2,-36),(7,-40),(12,-36),(18,-39))]
    styles=['1 Mechanical linework','2 Ergonomic doodle','3 Perspective study','4 Quick pen sketch','5 Retro round keys']
    tf=(lambda x,y:(x*.96+y*.36,y*.78-x*.17)) if v==2 else None
    add('Keyboard',styles[v],strokes,transform=tf)
# Televisions: rounded CRT, modern panel, angled cabinet, loose study, cartoon.
add('Television','1 Retro rounded',[box(-34,-24,68,51,8),box(-28,-18,43,36,7),ellipse(24,-10,3.3,3.3,16),ellipse(24,2,3.3,3.3,16),l((19,13),(29,13)),l((19,17),(29,17)),c((-16,27),(-20,35),(-23,37)),c((17,27),(21,35),(24,37)),c((-18,-44),(-3,-27),(0,-24),(15,-43))])
add('Television','2 Minimal flat screen',[box(-44,-27,88,53,2.5),box(-40,-23,80,44,1.5),c((-5,26),(-5,34),(-15,39),(17,39),(5,34),(5,26)),l((-34,-15),(-22,-20)),l((-35,-7),(-12,-17))])
add('Television','3 Angled vintage',[box(-33,-27,62,54,6),box(-27,-20,39,37,6),ellipse(21,-10,3,3,14),ellipse(21,3,3,3,14),c((29,-27),(42,-20),(44,-12),(43,28),(29,27)),c((-31,27),(-28,39),(-23,36),(-23,28)),c((22,27),(24,39),(30,37),(31,28)),c((-18,-44),(-1,-28),(14,-43)),l((17,15),(25,15)),l((17,19),(25,19))],transform=lambda x,y:(x+y*.15,y+x*.12))
add('Television','4 Observational sketch',[box(-36,-26,72,53,7),c((-36,-22),(-38,-1),(-36,23),(-16,28),(16,28)),box(-29,-19,47,37,6),c((-26,-15),(-28,1),(-26,14)),ellipse(26,-9,3,3,14),ellipse(26,3,3,14),l((21,15),(31,15)),l((21,19),(30,19)),c((-22,28),(-26,35),(-18,35)),c((18,28),(24,35),(28,35)),c((-11,-43),(0,-27),(18,-43)),l((-28,38),(33,38)),l((-31,41),(29,41))])
add('Television','5 Friendly cartoon',[box(-36,-27,72,56,11),box(-29,-19,47,38,8),ellipse(-16,-2,1.5,2.8,12),ellipse(4,-2,1.5,2.8,12),c((-14,8),(-6,13),(3,8)),ellipse(26,-7,4,4,16),ellipse(26,9,3,3,14),c((-20,29),(-24,38),(-14,38),(-11,29)),c((12,29),(16,38),(26,38),(22,29)),c((-21,-43),(-3,-28),(14,-44)),ellipse(-22,-44,2,2,12),ellipse(15,-45,2,2,12)],'Medium')
out=Path(__file__).with_name('organic_coordinates.json');out.write_text(json.dumps(D,separators=(',',':')))
print(json.dumps({'drawings':len(D),'segments':sum(len(s)-1 for d in D for s in d['strokes']),'file':str(out)}))
