"""Convert the exported drawing replays to MP4, preserving GIF timing."""
from concurrent.futures import ThreadPoolExecutor,as_completed
from pathlib import Path
from PIL import Image
import hashlib,json,subprocess,zipfile
import imageio_ffmpeg

BASE=Path(__file__).parent/'exports'
SOURCE=BASE/'quickdraw-v2-with-dragon'
OUT=BASE/'quickdraw-v2-with-dragon-mp4'
FFMPEG=imageio_ffmpeg.get_ffmpeg_exe()

def run(args):
    result=subprocess.run([FFMPEG,'-hide_banner','-nostdin',*args],capture_output=True,text=True)
    if result.returncode:raise RuntimeError(result.stderr[-4000:])
    return result

def convert(item):
    board,page=item
    relative=Path(page['gif']).with_suffix('.mp4')
    relative=Path('mp4')/Path(*relative.parts[1:])
    target=OUT/relative;target.parent.mkdir(parents=True,exist_ok=True)
    with Image.open(SOURCE/page['gif']) as im:
        duration=0
        for n in range(im.n_frames):
            im.seek(n);duration+=im.info.get('duration',0)
        width,height=im.size
    run(['-v','error','-ignore_loop','1','-i',str(SOURCE/page['gif']),
         '-vf','fps=20,pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0:color=white',
         '-c:v','libx264','-threads','2','-preset','fast','-crf','18',
         '-pix_fmt','yuv420p','-movflags','+faststart','-an','-y',str(target)])
    # Decode every frame and check that a single replay retained its duration.
    decoded=run(['-v','error','-i',str(target),'-progress','pipe:1','-f','null','-'])
    progress=dict(line.split('=',1) for line in decoded.stdout.splitlines() if '=' in line)
    frames=int(progress['frame'])
    assert abs(frames/20-duration/1000)<=.101,(str(relative),frames,duration)
    return {'drawing':board['name'],'page':page['name'],'file':relative.as_posix(),
            'sourceGif':page['gif'],'durationMs':round(frames/20*1000),'frames':frames,
            'width':width+width%2,'height':height+height%2,
            'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()}

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    source=json.loads((SOURCE/'manifest.json').read_text())
    items=[(b,p) for b in source['boards'] for p in b['pages']]
    assert len(items)==150
    files=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for task in as_completed([pool.submit(convert,item) for item in items]):
            files.append(task.result())
            if len(files)%15==0:print(f'Converted and verified {len(files)}/150',flush=True)
    files.sort(key=lambda f:(f['drawing'],f['file']))
    manifest={'datasetId':'quickdraw-v2-with-dragon','drawingCount':30,'videoCount':150,
              'codec':'H.264','pixelFormat':'yuv420p','fps':20,'audio':False,'files':files}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
    (OUT/'README.txt').write_text('V2 + original Dragon: 30 words, 5 videos each, 150 MP4 files.\n'
        'Converted from the verified animated GIF exports. One complete drawing replay per video,\n'
        'including the original final-frame hold. H.264, yuv420p, 20 fps, no audio.\n'
        'The original aspect ratio and size are preserved; at most one white pixel of padding\n'
        'is added to the right/bottom to make dimensions even for H.264 compatibility.\n'
        'All videos were fully decoded and their durations verified against the source GIFs.\n'
        'manifest.json lists each file, duration, dimensions, and SHA-256 checksum.\n',encoding='utf-8')
    archive=BASE/'quickdraw-v2-with-dragon-mp4.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for file in sorted(OUT.rglob('*')):
            if file.is_file():z.write(file,OUT.name+'/'+file.relative_to(OUT).as_posix())
    with zipfile.ZipFile(archive) as z:assert z.testzip() is None
    print(f'Finished: {archive}\nZIP bytes: {archive.stat().st_size}',flush=True)

if __name__=='__main__':main()
