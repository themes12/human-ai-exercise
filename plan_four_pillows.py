import json,math
from pathlib import Path
base=json.loads(Path('pillow_points.json').read_text())
variants=[]
for sx,sy,angle in [(1,.88,.04),(.88,1.08,-.09),(1.07,.93,.11),(.93,1.02,-.03)]:
    c,s=math.cos(angle),math.sin(angle)
    strokes=[]
    for stroke in base:
        points=[]
        for x,y in stroke:
            x,y=(x-1310)*sx,(y-850)*sy
            points.append([round(1310+x*c-y*s),round(850+x*s+y*c)])
        strokes.append(points)
    variants.append(strokes)
Path('pillow_four_points.json').write_text(json.dumps(variants))
print('Computed all 4 pillows:',sum(len(s) for v in variants for s in v),'points,',sum(len(v) for v in variants),'strokes')
