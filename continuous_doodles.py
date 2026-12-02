"""Plan all strokes first; draw each stroke with one physical mouse down/up."""
import ctypes,json,math,random,time,argparse
from pathlib import Path
random.seed(23)
ROOT=Path(__file__).parent
def curve(points,closed=False):
    p=list(points);q=([p[-1]]+p+[p[0],p[1]]) if closed else [p[0]]+p+[p[-1]]
    out=[]
    for a,b,c,d in zip(q,q[1:],q[2:],q[3:]):
        n=max(4,int(math.dist(b,c)*3))
        for j in range(n):
            t=j/n
            out.append([.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in [0,1]])
    return out+[list(p[0] if closed else p[-1])]
def c(*p):return curve(p)
def loop(*p):return curve(p,True)
def oval(x,y,rx,ry):return [[x+rx*math.cos(i*math.tau/180),y+ry*math.sin(i*math.tau/180)]for i in range(181)]
def box(x,y,w,h):return loop((x+3,y),(x+w-3,y),(x+w,y+3),(x+w,y+h-3),(x+w-3,y+h),(x+3,y+h),(x,y+h-3),(x,y+3))
D=[]
def add(word,label,paths):
    D.append({'name':f'{word} — Flow doodle — {label}','strokes':[[[round(850+x*4.3,2),round(530+y*4.3,2)]for x,y in s]for s in paths]})
add('Pillow','1 Slouchy bed pillow',[loop((-40,-22),(-21,-26),(16,-24),(39,-22),(34,-2),(39,24),(12,22),(-14,26),(-40,23),(-35,0)),c((-33,-16),(-27,-10),(-24,-7)),c((32,19),(26,13),(23,8))])
add('Pillow','2 Round tufted cushion',[loop((-29,-18),(-11,-30),(12,-29),(31,-13),(33,9),(18,29),(-4,32),(-26,20),(-34,1)),oval(0,0,3,2.5),c((-4,-5),(-10,-12),(-14,-18)),c((5,4),(13,11),(18,16)),c((-6,4),(-14,9),(-21,11))])
add('Pillow','3 Bolster',[c((-31,-18),(-10,-23),(24,-20),(37,-12),(40,8),(27,22),(-8,23),(-31,18)),oval(-30,0,10,18),c((-32,-9),(-25,-7),(-25,5),(-32,9)),c((30,-14),(33,-3),(31,12))])
add('Pillow','4 Puffy star',[loop((0,-35),(11,-16),(32,-13),(20,3),(23,28),(3,19),(-18,31),(-19,8),(-35,-6),(-12,-13)),c((-8,-9),(-3,-5),(-2,-1)),c((15,19),(11,13),(10,8))])
add('Pillow','5 Heart cushion',[loop((0,32),(-24,13),(-35,-6),(-27,-24),(-12,-26),(0,-15),(14,-28),(31,-22),(35,-5),(23,15)),c((-24,-17),(-28,-7),(-22,3)),c((5,25),(17,15),(23,6))])
# The five keyboards use different physical constructions and different gestures.
add('Keyboard','1 Quick desktop',[box(-44,-19,88,40),c((-34,-10),(-29,-11),(-29,-5),(-35,-5)),c((-19,-10),(-14,-10),(-14,-4),(-20,-4)),c((-3,-10),(3,-10),(3,-4),(-3,-4)),c((14,-10),(20,-10),(20,-4),(14,-4)),c((30,-10),(35,-10),(35,-4),(30,-4)),c((-33,6),(-20,5),(-8,6),(6,5),(20,6),(34,5)),c((-16,15),(1,16),(18,15)),c((0,-20),(-1,-31),(10,-35),(14,-43))])
add('Keyboard','2 Split ergonomic',[loop((-43,-20),(-17,-27),(-6,-12),(-11,21),(-38,27),(-47,13)),loop((10,-13),(20,-26),(44,-19),(47,13),(38,26),(12,21)),c((-36,-11),(-29,-13),(-23,-10)),c((-37,0),(-28,-2),(-21,1)),c((-36,12),(-26,10),(-18,13)),c((19,-10),(27,-13),(37,-10)),c((19,1),(28,-2),(38,0)),c((18,13),(28,10),(38,12)),c((-8,0),(0,-3),(9,0)),c((-27,21),(-19,18),(-14,19)),c((16,19),(22,18),(29,21))])
add('Keyboard','3 Tiny keypad',[loop((-23,-32),(13,-31),(23,-23),(24,24),(15,32),(-20,30),(-25,19))]+[oval(x,y,4.3,4)for y in [-18,-3,12]for x in [-12,4]]+[c((14,-17),(17,-17),(17,3),(13,5)),c((-11,25),(2,25),(13,24)),c((-3,-31),(-4,-41),(6,-45))])
add('Keyboard','4 Retro round keys',[loop((-42,-22),(-21,-28),(27,-26),(42,-17),(45,17),(30,26),(-31,25),(-44,17))]+[oval(x,y,3.6,3.3)for y,xs in [(-13,[-28,-10,9,28]),(1,[-23,-5,14,32])]for x in xs]+[c((-21,16),(-20,21),(19,20),(20,15),(-18,16)),c((-35,-22),(-35,-33),(-27,-37),(26,-37),(33,-31),(33,-24))])
add('Keyboard','5 Flexible rolled keyboard',[c((-43,-15),(-16,-17),(14,-15),(31,-7),(35,11),(27,22),(-4,24),(-39,20),(-43,-15)),c((30,-7),(43,-14),(47,-3),(42,12),(34,13)),c((-34,-7),(-24,-8),(-13,-7),(0,-8),(12,-5)),c((-35,3),(-23,2),(-12,4),(1,3),(18,6)),c((-34,13),(-23,12),(-12,14)),c((-7,16),(4,16),(20,17)),c((-26,-9),(-26,-4)),c((-12,-8),(-12,-3)),c((1,-8),(1,-2)),c((-25,3),(-25,8)),c((-10,4),(-10,9)),c((6,4),(6,10))])
add('Television','1 Bunny ears CRT',[box(-33,-24,66,50),box(-26,-17,43,35),oval(25,-7,3,3),c((-19,-43),(-2,-26),(17,-43)),c((-22,26),(-27,35)),c((22,26),(27,35))])
add('Television','2 Wall mounted wide screen',[box(-45,-25,90,51),c((-37,-18),(-37,18),(36,18),(37,-18)),c((-15,27),(-15,34),(14,34),(15,27)),c((-30,-12),(-22,-16),(-15,-17)),c((0,35),(0,43),(8,45))])
add('Television','3 Old console on legs',[box(-39,-29,78,53),box(-32,-23,47,38),oval(26,-13,4,4),c((21,0),(32,0)),c((21,6),(32,6)),c((21,12),(32,12)),c((-30,24),(-35,44)),c((29,24),(34,44)),c((-37,25),(-7,28),(36,25))])
add('Television','4 Portable carry TV',[loop((-28,-22),(17,-23),(32,-15),(34,22),(21,29),(-24,27),(-32,18)),box(-25,-16,42,34),c((-15,-23),(-15,-35),(12,-35),(16,-23)),oval(25,-7,2.5,3),c((22,8),(28,8)),c((25,-21),(29,-41)),c((-22,29),(-22,33),(-10,33)),c((16,29),(16,33),(26,33))])
add('Television','5 Round space-age TV',[loop((-34,-9),(-22,-27),(1,-31),(25,-23),(36,-4),(32,17),(12,28),(-12,27),(-31,15)),loop((-27,-8),(-15,-20),(7,-20),(22,-10),(24,7),(10,17),(-13,16),(-26,7)),oval(28,3,2,2),c((0,29),(-2,40),(-18,43),(20,43)),c((-22,-28),(-27,-40)),c((22,-26),(29,-37))])
PLAN=ROOT/'continuous_coordinates.json'
def generate():
    PLAN.write_text(json.dumps(D,separators=(',',':')))
    print(json.dumps({'drawings':len(D),'strokes':[len(d['strokes'])for d in D],'file':str(PLAN)}))
def draw(index,hwnd):
    from ctypes import wintypes
    u=ctypes.windll.user32
    u.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    u.GetForegroundWindow.restype=wintypes.HWND
    u.GetWindowRect.argtypes=[wintypes.HWND,ctypes.POINTER(wintypes.RECT)]
    r=wintypes.RECT();u.GetWindowRect(hwnd,ctypes.byref(r))
    title=ctypes.create_unicode_buffer(1024);u.GetWindowTextW(hwnd,title,1024)
    if 'CrossDraw' not in title.value:raise RuntimeError('Target title changed; stopped')
    if u.GetForegroundWindow()!=hwnd:raise RuntimeError('Target is not foreground; stopped')
    # Coordinates refer to the observed 1707 x 1019 full window screenshot.
    plan=json.loads(PLAN.read_text())[index]
    for stroke in plan['strokes']:
        if u.GetForegroundWindow()!=hwnd:raise RuntimeError('Focus changed; stopped')
        def move(p):u.SetCursorPos(round(r.left+p[0]*(r.right-r.left)/1707),round(r.top+p[1]*(r.bottom-r.top)/1019))
        move(stroke[0]);time.sleep(.04);u.mouse_event(2,0,0,0,0)
        try:
            for p in stroke[1:]:
                if u.GetForegroundWindow()!=hwnd:raise RuntimeError('Focus changed during stroke; stopped')
                move(p);time.sleep(.0035)
        finally:u.mouse_event(4,0,0,0,0)
        time.sleep(.045)
    print(json.dumps({'drawn':plan['name'],'pen_down_events':len(plan['strokes'])}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--draw',type=int);p.add_argument('--hwnd',type=int,default=458886);a=p.parse_args()
    if a.draw is None:generate()
    else:draw(a.draw,a.hwnd)
