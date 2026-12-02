"""Render the selected human noun records and pair them with matching AI videos."""
from concurrent.futures import ThreadPoolExecutor,as_completed
from pathlib import Path
from PIL import Image,ImageDraw
import json,math,hashlib,shutil,subprocess,zipfile
from export_mp4 import FFMPEG,run

BASE=Path(__file__).parent
EXPORTS=BASE/'exports'
OUT=EXPORTS/'noun-human-ai-mp4'
FPS=20
SIZE=512
SCALE=2

def human_video(record,target,frames):
    strokes=record['drawing']
    points=[(x,y) for xs,ys,*_ in strokes for x,y in zip(xs,ys)]
    minx=min(x for x,y in points);maxx=max(x for x,y in points)
    miny=min(y for x,y in points);maxy=max(y for x,y in points)
    k=448/max(maxx-minx,maxy-miny,1)
    ox=(SIZE-(maxx-minx)*k)/2-minx*k
    oy=(SIZE-(maxy-miny)*k)/2-miny*k
    segments=[];total=0
    for xs,ys,*_ in strokes:
        pts=[(ox+x*k,oy+y*k) for x,y in zip(xs,ys)]
        if not pts:continue
        if len(pts)==1 or all(p==pts[0] for p in pts):
            segments.append((total,total+2,pts[0],pts[0]));total+=2
        else:
            for a,b in zip(pts,pts[1:]):
                distance=math.dist(a,b)
                if distance:segments.append((total,total+distance,a,b));total+=distance
    target.parent.mkdir(parents=True,exist_ok=True)
    command=[FFMPEG,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
             '-s',f'{SIZE}x{SIZE}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264',
             '-threads','2','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(target)]
    process=subprocess.Popen(command,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
    blank=3;hold=24;drawframes=max(1,frames-blank-hold)
    try:
        for n in range(frames):
            fraction=max(0,min(1,(n-blank)/drawframes))
            limit=total*fraction
            im=Image.new('RGB',(SIZE*SCALE,SIZE*SCALE),'white');pen=ImageDraw.Draw(im)
            for start,end,a,b in segments:
                if start>=limit:break
                t=min(1,(limit-start)/(end-start))
                bx=a[0]+(b[0]-a[0])*t;by=a[1]+(b[1]-a[1])*t
                ax,ay=a[0]*SCALE,a[1]*SCALE;bx*=SCALE;by*=SCALE
                pen.line((ax,ay,bx,by),fill='black',width=3*SCALE)
                radius=1.5*SCALE
                for x,y in [(ax,ay),(bx,by)]:pen.ellipse((x-radius,y-radius,x+radius,y+radius),fill='black')
            process.stdin.write(im.resize((SIZE,SIZE),Image.Resampling.LANCZOS).tobytes())
        process.stdin.close()
        errors=process.stderr.read().decode();code=process.wait()
        if code:raise RuntimeError(errors)
    finally:
        if process.poll() is None:process.kill();process.wait()
    decoded=run(['-v','error','-i',str(target),'-progress','pipe:1','-f','null','-'])
    stats=dict(line.split('=',1) for line in decoded.stdout.splitlines() if '=' in line)
    assert int(stats['frame'])==frames

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    app=json.loads((BASE/'annotate-app/src/data/drawings.json').read_text())
    selected=[d for d in app['drawings'] if d['category']=='noun' and d['source']=='human']
    assert len(selected)==50
    video_root=EXPORTS/'quickdraw-v2-with-dragon-mp4'
    videos=json.loads((video_root/'manifest.json').read_text())['files']
    entries=[];jobs=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for word in sorted({d['word'] for d in selected}):
            human=[d for d in selected if d['word']==word]
            origins={d['origin'].split('#key_id=')[1]:d for d in human}
            source=human[0]['origin'].split('#')[0]
            found={}
            with (EXPORTS/source).open(encoding='utf-8') as stream:
                for line in stream:
                    record=json.loads(line)
                    key=str(record.get('key_id'))
                    if key in origins:found[key]=record
                    if len(found)==5:break
            assert set(found)==set(origins),word
            for key,drawing in origins.items():
                record=found[key];variant=drawing['variant']
                assert record['recognized'] is True
                ai=next(v for v in videos if v['drawing'].removesuffix(' v2').lower()==word and int(Path(v['file']).name[:2])==variant)
                folder=OUT/word;folder.mkdir(exist_ok=True)
                hp=folder/f'{variant:02}-human.mp4';ap=folder/f'{variant:02}-ai.mp4'
                shutil.copy2(video_root/ai['file'],ap)
                jobs.append(pool.submit(human_video,record,hp,ai['frames']))
                entries.append({'word':word,'variant':variant,'human':hp.relative_to(OUT).as_posix(),
                    'ai':ap.relative_to(OUT).as_posix(),'humanOrigin':drawing['origin'],
                    'aiOrigin':ai['file'],'frames':ai['frames'],'durationMs':ai['durationMs']})
        for n,job in enumerate(as_completed(jobs),1):
            job.result()
            if n%10==0:print(f'Rendered and decoded {n}/50 human noun videos',flush=True)
    assert len(list(OUT.rglob('*.mp4')))==100
    for pair in entries:
        for kind in ['human','ai']:
            pair[kind+'Sha256']=hashlib.sha256((OUT/pair[kind]).read_bytes()).hexdigest()
    (OUT/'manifest.json').write_text(json.dumps({'datasetId':app['datasetId'],'words':10,'pairs':50,'videoCount':100,
        'fps':FPS,'humanTiming':'Synthetic constant ink speed; matched to paired AI video duration; 150 ms initial blank and 1200 ms end hold.',
        'humanGeometry':'Original selected NDJSON record, centered and scaled uniformly to fit 448 px within 512 px; no RDP simplification.',
        'files':sorted(entries,key=lambda p:(p['word'],p['variant']))},indent=2))
    (OUT/'README.txt').write_text('10 nouns, 5 human/AI pairs per word, 100 MP4 files.\n'
        '<word>/01-human.mp4 and 01-ai.mp4 ... 05-human.mp4 and 05-ai.mp4\n'
        'Human records are selected by the exact NDJSON key_id used in annotate-app.\n'
        'Human video uses original NDJSON geometry and stroke order. NDJSON has no actual drawing timing:\n'
        'human timing is synthetic, constant ink speed, with the same total duration as the paired AI clip.\n'
        'AI MP4 files are unchanged copies of the v2 + original Dragon exports.\n'
        'Pairing means the same word and variant number; these are independently drawn pictures.\n'
        'manifest.json includes source IDs, durations, paths and SHA-256 checksums.\n',encoding='utf-8')
    archive=EXPORTS/'noun-human-ai-mp4.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for p in sorted(OUT.rglob('*')):
            if p.is_file():z.write(p,OUT.name+'/'+p.relative_to(OUT).as_posix())
    with zipfile.ZipFile(archive) as z:assert z.testzip() is None
    print(f'Finished: {archive}\nZIP bytes: {archive.stat().st_size}',flush=True)

if __name__=='__main__':main()
