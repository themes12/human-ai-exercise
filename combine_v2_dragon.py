"""Combine the v2 exports with the original five Dragon pages."""
from pathlib import Path
import copy,json,shutil
base=Path(__file__).parent/'exports'
old=base/'quickdraw-all';v2=base/'quickdraw-v2';out=base/'quickdraw-v2-with-dragon'
shutil.copytree(v2,out,dirs_exist_ok=True)
manifest=json.loads((v2/'manifest.json').read_text())
dragon=copy.deepcopy(next(b for b in json.loads((old/'manifest.json').read_text())['boards'] if b['name']=='Dragon'))
for kind in ['gifs','strokes']:
    shutil.copytree(old/kind/'Dragon',out/kind/'Dragon',dirs_exist_ok=True)
shutil.copy2(old/'backups'/'Dragon.tldr',out/'backups'/'Dragon.tldr')
manifest['boards'].insert(0,dragon)
manifest.update(boardCount=30,pageCount=150,datasetId='quickdraw-v2-with-dragon')
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
documents=[json.loads((out/p['strokes']).read_text()) for b in manifest['boards'] for p in b['pages']]
(out/'all-strokes.json').write_text(json.dumps({'drawings':documents}))
(out/'all-strokes.ndjson').write_text('\n'.join(json.dumps(d) for d in documents))
print('Combined 145 v2 pages + 5 original Dragon pages:',out)
