import json, math
from pathlib import Path

def curve(start, segments):
    pts=[start]
    for a,b,end in segments:
        p=pts[-1]
        steps=max(8,round((math.dist(p,a)+math.dist(a,b)+math.dist(b,end))/6))
        for i in range(1,steps+1):
            t=i/steps; q=1-t
            pts.append([round(q**3*p[k]+3*q*q*t*a[k]+3*q*t*t*b[k]+t**3*end[k]) for k in (0,1)])
    return pts
strokes=[]
strokes.append(curve([850,640],[([1080,575],[1450,545],[1720,580]),([1690,710],[1830,920],[1780,1080]),([1520,1050],[1160,1190],[900,1130]),([935,990],[790,800],[850,640])]))
strokes.append(curve([1711,608],[([1689,762],[1801,923],[1756,1054]),([1500,1037],[1180,1166],[927,1112])]))
for s,a,b,e in [([855,646],[880,658],[906,675],[929,695]),([1717,586],[1694,604],[1677,622],[1657,638]),([1774,1073],[1750,1053],[1730,1034],[1707,1020]),([906,1125],[928,1107],[946,1087],[960,1067])]:
    strokes.append(curve(s,[(a,b,e)]))
Path('pillow_points.json').write_text(json.dumps(strokes,indent=2))
print('Computed all points:',sum(map(len,strokes)),'in',len(strokes),'strokes')
print('Bounds:',[min(p[k] for s in strokes for p in s) for k in (0,1)],[max(p[k] for s in strokes for p in s) for k in (0,1)])
