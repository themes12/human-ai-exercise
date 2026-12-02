import math, json, sys, time, random
from pathlib import Path

WORDS='Pillow Keyboard Television Basket Lantern Angel Binoculars Church Raccoon Swim Laugh Sing Run Drive Sleep Juggle Surf Meditate Dive Sharp Hot Cold Sad Tall Angry Heavy Sweet Famous Empty'.split()
FILE=Path(__file__).with_name('quickdraw_all_points.json')

class Sketch:
    def __init__(self): self.s=[]
    def line(self,*p): self.s.append(list(p)); return self
    def oval(self,x,y,rx,ry):
        self.s.append([(x+rx*math.cos(i*math.tau/48),y+ry*math.sin(i*math.tau/48)) for i in range(49)]); return self
    def arc(self,x,y,rx,ry,a,b):
        self.s.append([(x+rx*math.cos(a+(b-a)*i/28),y+ry*math.sin(a+(b-a)*i/28)) for i in range(29)]); return self
    def rect(self,x,y,w,h): return self.line((x,y),(x+w,y),(x+w,y+h),(x,y+h),(x,y))
    def curve(self,*p):
        q=[p[0]]+list(p)+[p[-1]]; out=[]
        for a,b,c,d in zip(q,q[1:],q[2:],q[3:]):
            for i in range(10):
                t=i/10
                out.append(tuple(.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t**3) for k in (0,1)))
        self.s.append(out+[p[-1]]); return self

def face(s,x,y,r=50,mood='happy'):
    s.oval(x,y,r,r)
    if mood=='sleep':
        s.arc(x-r*.38,y-5,10,6,0,math.pi);s.arc(x+r*.38,y-5,10,6,0,math.pi)
    else:
        s.oval(x-r*.34,y-8,3,4);s.oval(x+r*.34,y-8,3,4)
    if mood=='sad': s.arc(x,y+25,18,12,math.pi,math.tau)
    elif mood=='angry':
        s.line((x-30,y-25),(x-10,y-17));s.line((x+10,y-17),(x+30,y-25));s.line((x-15,y+22),(x+15,y+22))
    elif mood=='sleep': s.arc(x,y+20,10,6,0,math.pi)
    elif mood=='laugh': s.arc(x,y+10,25,27,0,math.pi);s.line((x-25,y+10),(x+25,y+10))
    else: s.arc(x,y+10,18,13,0,math.pi)

def star(s,x,y,r):
    pts=[]
    for i in range(11):
        t=-math.pi/2+i*math.pi/5; rr=r if i%2==0 else r*.43
        pts.append((x+rr*math.cos(t),y+rr*math.sin(t)))
    s.line(*pts)

def wave(s,y,x1=-210,x2=220):
    s.curve(*[(x,y+8*math.sin(x/24)) for x in range(x1,x2,20)])

def person(s,v,pose):
    dx=(v-2)*4
    if pose=='Run':
        face(s,-45+dx,-105,35);s.line((-40,-67),(-5,10),(55,55),(95,34));s.line((-5,10),(-58,64),(-112,65));s.line((-29,-40),(25,-57),(60,-25));s.line((-29,-40),(-81,-9),(-115,-40))
        for y in (-70,-35,5): s.line((-200,y),(-143,y))
    elif pose=='Swim':
        face(s,-100,-15,35);s.line((-65,-8),(10,25),(92,14));s.line((-20,10),(27,-70),(90,-43));s.line((90,14),(150,38),(193,10));wave(s,66);wave(s,94)
    elif pose=='Dive':
        face(s,72,35,32);s.line((43,13),(-34,-33),(-98,-13),(-155,-48));s.line((-34,-33),(-88,-86),(-150,-91));s.line((9,-9),(87,69),(126,90));s.line((20,-3),(105,44),(139,81));wave(s,121);s.line((150,66),(173,35));s.line((168,93),(201,89))
    elif pose=='Surf':
        face(s,-20,-115,31);s.line((-20,-84),(-35,-15),(-85,63),(-123,68));s.line((-35,-15),(38,30),(76,73));s.line((-25,-63),(-93,-36),(-145,-54));s.line((-25,-63),(42,-61),(98,-91));s.oval(-15,90,165,17);wave(s,143);s.curve((-220,114),(-174,12),(-132,18),(-150,73))
    elif pose=='Meditate':
        face(s,0,-100,38,'sleep');s.line((-20,-64),(-55,10),(-34,49),(34,49),(55,10),(20,-64));s.curve((-34,40),(-112,54),(-125,90),(-45,98),(34,49));s.curve((34,40),(112,54),(125,90),(45,98),(-34,49));s.line((-40,-20),(-83,26),(-123,24));s.line((40,-20),(83,26),(123,24));s.oval(-124,24,8,5);s.oval(124,24,8,5)
    elif pose=='Juggle':
        face(s,0,-36,36);s.line((0,0),(0,89),(-62,151));s.line((0,89),(63,151));s.line((0,24),(-69,39),(-99,-4));s.line((0,24),(69,39),(99,-4))
        for x,y in [(-120,-70),(0,-155),(120,-70)]: s.oval(x,y,19+v,19+v)
        s.arc(0,-35,123,122,math.pi,4.1);s.arc(0,-35,123,122,5.3,math.tau)

def make(word,v):
    s=Sketch(); pi=math.pi
    if word=='Pillow':
        w=180+v*8;h=93-v*3
        s.curve((-w,-h),(-w+35,-h+12),(0,-h-4),(w-35,-h+12),(w,-h),(w-12,-40),(w-8,40),(w,h),(w-40,h-12),(0,h+4),(-w+40,h-12),(-w,h),(-w+12,35),(-w+8,-35),(-w,-h))
        s.curve((-w+21,-h+22),(-w+32,0),(-w+21,h-22));s.curve((w-21,-h+22),(w-32,0),(w-21,h-22))
        for x in [-w,w]:
            for y in [-h,h]: s.line((x,y),(x+(-22 if x>0 else 22),y+(-22 if y>0 else 22)))
        if v in (1,3):
            for x in range(-110,140,60):s.curve((x,-52),(x-7,0),(x,52))
        if v==4: star(s,0,0,42)
    elif word=='Keyboard':
        s.line((-230,-85),(205,-85),(240,90),(-250,90),(-230,-85))
        for row in range(4):
            for col in range(10):s.rect(-211+col*42-row*3,-64+row*32,31,23)
        s.rect(-130,67,210,13)
        if v%2==0:s.curve((60,-85),(60,-126),(10,-139),(-20,-167))
    elif word=='Television':
        s.rect(-190,-115,380,240);s.rect(-166,-90,275,184);s.oval(148,-47,13,13);s.oval(148,4,13,13)
        s.line((-93,125),(-115,158));s.line((93,125),(115,158))
        if v!=3:s.line((-35,-115),(-88,-175));s.line((-35,-115),(37,-176))
        for y in (53,67,81):s.line((130,y),(168,y))
        if v in (1,4):s.line((-140,60),(-90,5),(-35,40),(30,-45),(80,-5))
    elif word=='Basket':
        s.oval(0,-45,190,37);s.curve((-190,-45),(-150,95),(-112,128),(111,128),(151,95),(190,-45));s.arc(0,-38,118,132,pi,math.tau);s.arc(0,-38,104,116,pi,math.tau)
        for x in (-125,-75,-25,25,75,125):s.line((x,-10),(x*.72,121))
        for y in (24,59,92):s.line((-167+(y-24)*.25,y),(167-(y-24)*.25,y))
    elif word=='Lantern':
        s.arc(0,-119,42,44,pi,math.tau);s.line((-41,-119),(-80,-96),(80,-96),(41,-119));s.line((-80,-96),(-103,115),(103,115),(80,-96));s.rect(-118,115,236,26);s.line((-60,-94),(-65,113));s.line((60,-94),(65,113));s.rect(-27,51,54,61);s.curve((0,48),(-21,24),(-7,-7),(0,-30),(18,4),(22,29),(0,48))
    elif word=='Angel':
        face(s,0,-74,43);s.oval(0,-144,57,13);s.line((-22,-32),(-90,128),(90,128),(22,-32));s.curve((-35,-17),(-121,-91),(-192,-64),(-174,-4),(-113,49),(-54,50));s.curve((35,-17),(121,-91),(192,-64),(174,-4),(113,49),(54,50))
        for k in range(3):s.line((-176+k*14,-18+k*15),(-104,23+k*8));s.line((176-k*14,-18+k*15),(104,23+k*8))
        s.line((-23,0),(0,37),(23,0));s.line((-29,128),(-32,155));s.line((29,128),(32,155))
    elif word=='Binoculars':
        s.oval(-109,62,73,66);s.oval(109,62,73,66);s.oval(-109,62,53,47);s.oval(109,62,53,47)
        s.line((-182,60),(-142,-114),(-75,-114),(-36,60));s.line((36,60),(75,-114),(142,-114),(182,60));s.line((-40,6),(40,6));s.line((-51,-63),(51,-63));s.rect(-21,-80,42,57)
    elif word=='Church':
        s.line((-99,137),(-99,-49),(0,-139),(99,-49),(99,137),(-99,137));s.line((-111,-42),(0,-154),(111,-42));s.line((0,-154),(0,-215));s.line((-23,-192),(23,-192));s.line((-99,9),(-190,9),(-190,137),(-99,137));s.line((99,9),(190,9),(190,137),(99,137));s.arc(0,70,31,34,pi,math.tau);s.line((-31,70),(-31,137),(31,137),(31,70));s.oval(0,-58,23,23);s.line((-23,-58),(23,-58));s.line((0,-81),(0,-35));s.rect(-165,43,35,51);s.rect(130,43,35,51)
    elif word=='Raccoon':
        s.oval(0,48,108,112);s.line((-76,-72),(-90,-130),(-40,-103));s.line((40,-103),(90,-130),(76,-72));s.oval(0,-51,99,77);s.oval(-42,-56,40,23);s.oval(42,-56,40,23);s.oval(-42,-56,6,8);s.oval(42,-56,6,8);s.line((-12,-25),(0,-12),(12,-25),(-12,-25));s.arc(0,-4,20,11,0,pi);s.curve((88,94),(156,102),(204,56),(196,8),(160,-3),(141,37),(107,51))
        for x,y in [(148,22),(173,0),(188,38),(176,74)]:s.line((x-9,y-13),(x+13,y+12))
        s.oval(-58,153,40,16);s.oval(58,153,40,16);s.line((-80,30),(-53,71));s.line((80,30),(53,71))
    elif word in ['Swim','Run','Juggle','Surf','Meditate','Dive']: person(s,v,word)
    elif word in ['Laugh','Sad','Angry']:
        face(s,0,0,115,word.lower());
        if word=='Laugh':
            s.line((-91,-30),(-59,-40),(-35,-28));s.line((35,-28),(59,-40),(91,-30));s.line((-161,-30),(-184,-44));s.line((161,-30),(184,-44))
        if word=='Sad':s.curve((64,11),(51,39),(64,57),(77,39),(64,11))
        if word=='Angry':s.line((145,-100),(162,-82),(182,-99));s.line((164,-121),(162,-82),(143,-66))
    elif word=='Sing':
        face(s,-37,-48,57);s.oval(-37,-24,13,18);s.line((-37,9),(-37,121),(-88,175));s.line((-37,121),(18,175));s.line((-37,40),(23,61),(78,11));s.oval(100,-7,19,25);s.line((86,12),(67,43),(82,52),(105,17));s.line((110,18),(127,70),(112,114));
        for x,y in [(160,-115),(222,-37)]:s.line((x,y+45),(x,y),(x+31,y-8),(x+31,y+34));s.oval(x-8,y+45,9,6);s.oval(x+23,y+34,9,6)
    elif word=='Drive':
        s.line((-225,53),(-215,-4),(-150,-18),(-92,-95),(87,-95),(153,-18),(222,-2),(233,66),(185,66));s.line((-144,66),(133,66));s.line((-225,53),(-192,66));s.oval(-167,64,29,29);s.oval(159,64,29,29);s.line((-132,-21),(-79,-80),(-9,-80),(-9,-21),(-132,-21));s.line((8,-80),(76,-80),(128,-21),(8,-21),(8,-80));face(s,55,-48,20);s.line((37,-20),(19,-3));s.rect(-213,11,25,15);s.rect(202,14,24,15);s.line((-245,116),(247,116))
    elif word=='Sleep':
        s.rect(-205,20,410,25);s.line((-205,-83),(-205,126));s.line((205,-24),(205,126));s.rect(-199,-13,106,31);face(s,-143,-43,31,'sleep');s.curve((-108,-8),(-45,-51),(81,-43),(187,-4),(187,19),(-108,19));s.line((-85,-7),(-85,18))
        for x,y,z in [(-80,-145,23),(-14,-185,31),(72,-215,38)]:s.line((x,y),(x+z,y),(x,y+z),(x+z,y+z))
    elif word=='Sharp':
        s.line((-160,128),(28,-116),(107,-152),(94,-68),(-86,173),(-160,128));s.line((28,-116),(94,-68));s.line((107,-152),(89,-105),(61,-128));s.line((-147,112),(-73,156));s.line((128,-173),(158,-203));s.line((147,-132),(190,-142));s.line((89,-181),(89,-219))
    elif word=='Hot':
        s.line((-112,-2),(-91,118),(90,118),(112,-2));s.oval(0,-2,112,23);s.arc(110,41,48,42,-pi/2,pi/2);s.arc(111,41,29,24,-pi/2,pi/2);s.oval(0,133,153,17)
        for x in [-62,0,62]:s.curve((x,-48),(x-13,-79),(x+10,-113),(x,-147))
        if v%2:star(s,0,61,24)
    elif word=='Cold':
        for angle in [0,pi/3,2*pi/3]:
            x,y=145*math.cos(angle),145*math.sin(angle);s.line((-x,-y),(x,y))
            for sign in [-1,1]:
                ax,ay=sign*x*.68,sign*y*.68
                for d in [-.65,.65]:
                    a=angle+(0 if sign==1 else pi)+d;s.line((ax,ay),(ax-41*math.cos(a),ay-41*math.sin(a)))
        if v in [1,4]:s.oval(200,105,17,17)
    elif word=='Tall':
        s.rect(-83,-194,166,352);s.line((-100,158),(100,158));
        for y in range(-169,136,54):
            for x in [-54,17]:s.rect(x,y,34,29)
        s.line((0,-194),(0,-238));s.line((170,154),(170,-194),(155,-171));s.line((170,-194),(185,-171));s.line((155,132),(170,154),(185,132));face(s,-175,89,18);s.line((-175,107),(-175,141),(-192,162));s.line((-175,141),(-158,162))
    elif word=='Heavy':
        s.line((-112,-61),(112,-61),(169,128),(-169,128),(-112,-61));s.arc(0,-61,47,54,pi,math.tau);s.arc(0,-61,27,31,pi,math.tau)
        # Hand-drawn '10' and weight unit.
        s.line((-58,3),(-40,-13),(-40,77));s.oval(11,33,29,45);s.line((60,36),(60,79));s.line((83,39),(60,61),(87,80))
        s.line((-215,0),(-215,89),(-229,73));s.line((-215,89),(-201,73));s.line((215,0),(215,89),(201,73));s.line((215,89),(229,73))
    elif word=='Sweet':
        if v%2==0:
            s.oval(0,-39,96,96);s.line((-11,57),(-11,190),(11,190),(11,57));s.curve((0,-39),(20,-33),(22,-57),(-4,-73),(-42,-53),(-40,-4),(3,26),(56,9),(68,-45),(28,-106))
        else:
            s.oval(0,0,102,61);s.line((-99,-20),(-173,-64),(-159,-12),(-179,42),(-100,20));s.line((99,-20),(173,-64),(159,-12),(179,42),(100,20));s.curve((-45,-49),(-17,0),(-45,49));s.curve((20,-59),(48,0),(20,59))
        for x,y in [(-166,-130),(154,-127)]:s.curve((x,y+10),(x-18,y-8),(x-6,y-22),(x,y-13),(x+9,y-22),(x+19,y-8),(x,y+10))
    elif word=='Famous':
        face(s,0,-42,55);s.rect(-43,-62,34,18);s.rect(9,-62,34,18);s.line((-9,-54),(9,-54));s.line((-24,10),(-65,142),(65,142),(24,10));s.line((-46,43),(-108,14),(-139,-30));s.line((46,43),(108,14),(139,-30));
        for x,y,r in [(-171,-113,34),(169,-117,34),(-202,62,23),(196,72,23)]:star(s,x,y,r)
        s.line((-220,178),(220,178));s.line((-90,142),(-137,178));s.line((90,142),(137,178))
    elif word=='Empty':
        # Open box with clearly visible unoccupied interior.
        s.line((-123,-29),(0,20),(127,-29),(127,111),(0,166),(-123,111),(-123,-29));s.line((0,20),(0,166));s.line((-123,-29),(0,-81),(127,-29));s.line((-123,-29),(-193,-83),(-70,-137),(0,-81));s.line((127,-29),(194,-86),(70,-139),(0,-81));s.line((-123,-29),(-174,20),(-49,73),(0,20));s.line((127,-29),(178,20),(49,73),(0,20))
    # Five distinct hand-drawn treatments: regular, tall/narrow, broad/low,
    # tilted loose sketch, and slightly wavy cartoon proportions.
    treatments=[(1,1,0,.35),(.88,1.12,-.035,.6),(1.12,.89,.025,.6),(.97,1.03,-.12,1.1),(1.04,.96,.08,1.3)]
    sx,sy,a,j=treatments[v];rng=random.Random(WORDS.index(word)*123+v)
    strokes=[]
    for raw in s.s:
        # Precompute every mouse event point, including interpolation and wobble.
        pts=[]
        for u,w in zip(raw,raw[1:]):
            n=max(1,math.ceil(math.dist(u,w)/7))
            for z in range(n):pts.append((u[0]+(w[0]-u[0])*z/n,u[1]+(w[1]-u[1])*z/n))
        pts.append(raw[-1]);stroke=[]
        for k,(x,y) in enumerate(pts):
            x*=sx;y*=sy
            xx=x*math.cos(a)-y*math.sin(a);yy=x*math.sin(a)+y*math.cos(a)
            stroke.append([round(660+xx+j*math.sin(k*.7),2),round(470+yy+j*math.cos(k*.8),2)])
        strokes.append(stroke)
    return strokes

def build():
    data={word:[make(word,v) for v in range(5)] for word in WORDS}
    FILE.write_text(json.dumps(data));print('Prepared',sum(map(len,data.values())),'drawings;',sum(len(s) for d in data.values() for p in d for s in p),'mouse points')

def draw(word,variant,ox=311,oy=131,scale=1.5):
    import pyautogui as pg
    pg.PAUSE=0;pg.FAILSAFE=True
    strokes=json.loads(FILE.read_text())[word][variant-1]
    for stroke in strokes:
        pg.moveTo(round(ox+scale*stroke[0][0]),round(oy+scale*stroke[0][1]));time.sleep(.02);pg.mouseDown();time.sleep(.025)
        try:
            for x,y in stroke[1:]:pg.moveTo(round(ox+scale*x),round(oy+scale*y));time.sleep(.0055)
        finally:pg.mouseUp()
        time.sleep(.055)
    print(word,variant,'done;',len(strokes),'pen strokes')

if __name__=='__main__':
    if len(sys.argv)==1:build()
    else:
        import pyautogui as pg
        pg.PAUSE=.08
        def click(x,y):pg.click(round(311+1.5*x),round(131+1.5*y))
        if sys.argv[1]=='name':
            click(358,127);pg.hotkey('ctrl','a');pg.write(sys.argv[2],.025);pg.press('enter');click(681,595);time.sleep(.2)
        elif sys.argv[1]=='page':
            word=sys.argv[2];n=int(sys.argv[3]);click(103,196);time.sleep(.15);click(155,277+36*(n-2));time.sleep(.18);click(1021,712);time.sleep(.1);draw(word,n)
        elif sys.argv[1]=='library':click(515,126);time.sleep(.25)
        elif sys.argv[1]=='create':click(515,126);time.sleep(.25);click(531,323);time.sleep(.3)
        elif sys.argv[1]=='new':click(531,float(sys.argv[2]));time.sleep(.3)
        else:draw(sys.argv[1],int(sys.argv[2]),*[float(x) for x in sys.argv[3:]])
