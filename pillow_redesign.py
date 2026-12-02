"""Five independently designed pillow sketches; no shared transformed outline."""
import json,math,sys,time
from pathlib import Path
from quickdraw_batch import Sketch

FILE=Path(__file__).with_name('pillow_redesign_points.json')
def prepare():
    drawings=[]
    # 1. A loose, asymmetrical, puffy bed pillow with gathered corners.
    s=Sketch()
    s.curve((-211,-98),(-164,-87),(-77,-111),(53,-112),(168,-85),(211,-101),(194,-51),(207,6),(191,59),(211,99),(157,91),(67,116),(-55,109),(-162,92),(-209,106),(-194,59),(-201,-8),(-189,-61),(-211,-98))
    s.curve((-208,-95),(-179,-72),(-163,-59));s.curve((207,-97),(181,-72),(170,-57))
    s.curve((-206,102),(-178,78),(-158,67));s.curve((208,97),(178,73),(163,61))
    s.curve((-190,-69),(-174,-20),(-181,32));s.curve((188,-49),(178,-10),(184,43))
    drawings.append(s.s)
    # 2. A cushion drawn as a deliberately angular perspective study.
    s=Sketch()
    s.line((-210,-43),(72,-137),(227,-36),(222,-8),(79,113),(-199,30),(-210,-43))
    s.line((-210,-43),(75,43),(227,-36));s.line((75,43),(79,113))
    s.line((-192,-41),(72,-118),(205,-36),(75,25),(-192,-41))
    s.line((-197,24),(74,98),(213,-10))
    s.line((-188,-30),(-180,-19));s.line((66,-108),(71,-93));s.line((191,-36),(178,-29));s.line((77,24),(80,9))
    s.line((-131,49),(-116,53));s.line((-99,58),(-84,62));s.line((-65,68),(-49,72));s.line((-29,79),(-13,83));s.line((9,89),(24,93))
    drawings.append(s.s)
    # 3. A tied cylindrical bolster, drawn with round, continuous contours.
    s=Sketch()
    s.oval(-135,10,67,87);s.oval(-135,10,48,66)
    s.curve((-131,-77),(-24,-92),(118,-92),(170,-67));s.curve((-132,97),(-21,94),(110,91),(168,66))
    s.arc(163,0,49,68,-math.pi/2,math.pi/2)
    s.curve((-155,-18),(-133,9),(-115,29));s.curve((-154,28),(-135,9),(-117,-12));s.oval(-135,9,7,6)
    s.curve((209,-11),(227,-10),(239,-30),(247,-17),(239,2),(248,23),(236,32),(225,12),(210,11))
    s.curve((-83,-46),(-53,-31),(-31,-31));s.curve((81,66),(118,54),(135,41))
    drawings.append(s.s)
    # 4. A square decorative cushion with a scalloped frill and tufted center.
    s=Sketch()
    s.curve((-135,-128),(-71,-139),(9,-132),(91,-139),(139,-127),(134,-59),(144,17),(137,91),(143,137),(74,130),(0,141),(-72,133),(-137,139),(-129,66),(-141,-5),(-132,-71),(-135,-128))
    s.curve((-135,-128),(-159,-148),(-183,-132),(-172,-103),(-190,-80),(-171,-52),(-190,-25),(-174,4),(-188,35),(-170,62),(-185,91),(-165,114),(-171,145),(-137,139))
    s.curve((-135,-128),(-111,-160),(-79,-149),(-54,-169),(-23,-149),(8,-168),(37,-150),(68,-168),(96,-148),(126,-156),(139,-127))
    s.curve((139,-127),(165,-141),(183,-120),(172,-91),(190,-66),(172,-37),(190,-9),(174,20),(188,50),(171,78),(185,104),(165,126),(143,137))
    s.curve((-137,139),(-115,167),(-83,151),(-56,170),(-24,153),(6,171),(36,151),(66,170),(95,150),(124,161),(143,137))
    s.oval(0,2,11,10)
    s.curve((-113,-106),(-75,-74),(-22,-17));s.curve((111,-108),(71,-61),(22,-14))
    s.curve((-111,112),(-73,74),(-21,22));s.curve((114,110),(70,65),(22,21))
    drawings.append(s.s)
    # 5. A cartoon pillow with oversized lobes and a sleepy face.
    s=Sketch()
    s.curve((-195,-121),(-147,-105),(-88,-126),(-16,-115),(55,-127),(143,-103),(194,-123),(177,-64),(192,-9),(178,52),(195,114),(137,101),(75,121),(2,112),(-70,126),(-144,104),(-195,123),(-178,60),(-194,4),(-177,-65),(-195,-121))
    s.curve((-195,-121),(-169,-92),(-151,-87));s.curve((194,-123),(167,-90),(148,-82))
    s.curve((-195,123),(-168,94),(-150,89));s.curve((195,114),(164,89),(146,84))
    s.curve((-100,-9),(-84,4),(-65,7),(-46,-6));s.curve((42,-6),(62,7),(82,5),(99,-10))
    s.curve((-19,39),(0,47),(20,36))
    s.line((211,-100),(237,-100),(211,-75),(240,-75));s.line((250,-146),(281,-146),(250,-117),(283,-117))
    drawings.append(s.s)
    # Fully calculate all mouse-event positions before any canvas drawing starts.
    result=[]
    for drawing in drawings:
        strokes=[]
        for path in drawing:
            points=[]
            for a,b in zip(path,path[1:]):
                n=max(1,math.ceil(math.dist(a,b)/5))
                points.extend([[round(660+a[0]+(b[0]-a[0])*t/n,2),round(465+a[1]+(b[1]-a[1])*t/n,2)] for t in range(n)])
            points.append([660+path[-1][0],465+path[-1][1]])
            strokes.append(points)
        result.append(strokes)
    FILE.write_text(json.dumps(result));print('Five independent designs precomputed:',[(len(d),sum(map(len,d))) for d in result])

def draw(n):
    import pyautogui as pg
    pg.PAUSE=0;pg.FAILSAFE=True
    for stroke in json.loads(FILE.read_text())[n-1]:
        pg.moveTo(round(311+1.5*stroke[0][0]),round(131+1.5*stroke[0][1]));time.sleep(.03);pg.mouseDown();time.sleep(.03)
        try:
            for x,y in stroke[1:]:pg.moveTo(round(311+1.5*x),round(131+1.5*y));time.sleep(.008)
        finally:pg.mouseUp()
        time.sleep(.10)
    print('Redesigned pillow',n,'drawn')
if __name__=='__main__':
    if len(sys.argv)==1:prepare()
    else:
        n=int(sys.argv[1])
        if len(sys.argv)>2 and sys.argv[2]=='newpage':
            import pyautogui as pg
            def click(x,y):pg.click(round(311+1.5*x),round(131+1.5*y))
            click(103,196);time.sleep(.2);click(155,277+36*(n-2));time.sleep(.2);click(1021,712);time.sleep(.2)
        draw(n)
