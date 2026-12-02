"""Precompute independent Quick Draw designs, then draw them with real mouse input."""
from pathlib import Path
import json,math,sys,time,ctypes
from quickdraw_batch import WORDS
from v2_objects import object_sketch
from v2_actions import action_sketch
from v2_adjectives import adjective_sketch

ROOT=Path(__file__).parent
FILE=ROOT/'redraw_v2_points.json'
PROGRESS=ROOT/'redraw_v2_progress.json'

def prepare():
    data={'Pillow':json.loads((ROOT/'pillow_redesign_points.json').read_text())}
    for word in WORDS[1:]:
        fn=object_sketch if word in WORDS[1:9] else action_sketch if word in WORDS[9:19] else adjective_sketch
        pages=[]
        for v in range(5):
            strokes=[]
            for path in fn(word,v):
                assert len(path)>=2,(word,v,path)
                pts=[]
                for a,b in zip(path,path[1:]):
                    n=max(1,math.ceil(math.dist(a,b)/5.5))
                    pts.extend([[round(660+a[0]+(b[0]-a[0])*k/n,2),round(465+a[1]+(b[1]-a[1])*k/n,2)] for k in range(n)])
                pts.append([660+path[-1][0],465+path[-1][1]])
                assert all(320<x<1070 and 175<y<755 for x,y in pts),(word,v,'outside canvas')
                strokes.append(pts)
            pages.append(strokes)
        assert len({json.dumps(p) for p in pages})==5
        data[word]=pages
    FILE.write_text(json.dumps(data))
    print('Precomputed:',len(data),'words,',sum(len(p) for p in data.values()),'pages,',sum(len(s) for p in data.values() for d in p for s in d),'mouse coordinates')
    preview(data)

def preview(data):
    from PIL import Image,ImageDraw,ImageFont
    folder=ROOT/'v2-design-previews';folder.mkdir(exist_ok=True)
    try:font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',18)
    except OSError:font=ImageFont.load_default()
    for word,pages in data.items():
        im=Image.new('RGB',(1500,340),'white');d=ImageDraw.Draw(im)
        for i,strokes in enumerate(pages):
            d.text((i*300+12,9),f'{word} / {i+1}',font=font,fill='black')
            for stroke in strokes:d.line([(i*300+150+(x-660)*.53,181+(y-465)*.53) for x,y in stroke],fill='black',width=2)
        im.save(folder/(word+'.png'))

def mouse():
    import pyautogui as pg
    pg.PAUSE=0;pg.FAILSAFE=True
    if ctypes.windll.user32.GetForegroundWindow()!=1773644:raise RuntimeError('Drawing browser is not foreground; no input sent')
    return pg
def click(pg,x,y):pg.click(round(1.5*x),round(1.5*y));time.sleep(.15)

def draw(word,n):
    pg=mouse();data=json.loads(FILE.read_text())[word][n-1]
    for stroke in data:
        if ctypes.windll.user32.GetForegroundWindow()!=1773644:raise RuntimeError('Foreground changed; drawing paused')
        pg.moveTo(round(1.5*stroke[0][0]),round(1.5*stroke[0][1]));time.sleep(.025);pg.mouseDown();time.sleep(.025)
        try:
            for x,y in stroke[1:]:pg.moveTo(round(1.5*x),round(1.5*y));time.sleep(.0065)
        finally:pg.mouseUp()
        time.sleep(.065)
    mark(word,n)
    print(word,'v2 / Page',n,':',len(data),'strokes completed',flush=True)
def mark(word,n):
    progress=json.loads(PROGRESS.read_text()) if PROGRESS.exists() else {}
    progress.setdefault(word,[])
    if n not in progress[word]:progress[word].append(n)
    PROGRESS.write_text(json.dumps(progress,indent=2))

if __name__=='__main__':
    if len(sys.argv)==1:prepare()
    elif sys.argv[1]=='create':
        pg=mouse();click(pg,533,119);time.sleep(.2);click(pg,721,369);time.sleep(.3)
    elif sys.argv[1]=='start':
        pg=mouse();click(pg,874,676);time.sleep(.2)
    elif sys.argv[1]=='page':
        word,n=sys.argv[2],int(sys.argv[3]);pg=mouse();click(pg,103,190);time.sleep(.2);click(pg,155,271+36*(n-2));time.sleep(.2);click(pg,1200,800);time.sleep(.2);draw(word,n)
    else:draw(sys.argv[1],int(sys.argv[2]))
