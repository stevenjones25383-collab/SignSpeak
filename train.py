import argparse,csv, pathlib, collections,json
import numpy as np, joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score,f1_score
from core import features,read_video
p=argparse.ArgumentParser();p.add_argument('language',choices=['ISL','ASL','BSL']);p.add_argument('manifest');a=p.parse_args(); manifest=pathlib.Path(a.manifest); rows=list(csv.DictReader(manifest.open(encoding='utf-8-sig'))); groups={s:set() for s in ['train','test']}; data={s:([],[]) for s in groups}
for r in rows:
    if r['split'] not in groups:continue
    if not r['signer'].strip():raise ValueError('Signer ID required')
    groups[r['split']].add(r['signer'])
if groups['train'] & groups['test']:raise ValueError('Signer leakage between train and test')
for r in rows:
    if r['split'] not in data:continue
    path=manifest.parent/r['path']; x,y=data[r['split']]; x.append(features(read_video(path)));y.append(r['label']); print(r['split'],r['label'],path,flush=True)
x,y=data['train']; tx,ty=data['test']; counts=collections.Counter(y)
if len(counts)<2 or min(counts.values())<5 or not tx or set(ty)!=set(y):raise ValueError('Need at least 5 training clips per class and held-out examples of every class')
m=RandomForestClassifier(n_estimators=200,n_jobs=-1,class_weight='balanced',random_state=42);m.fit(x,y); pred=m.predict(tx); report={'accuracy':accuracy_score(ty,pred),'macro_f1':f1_score(ty,pred,average='macro'),'classes':len(counts),'test_clips':len(ty)}; print(report); pathlib.Path('models').mkdir(exist_ok=True);joblib.dump(m,f'models/{a.language}.joblib');pathlib.Path(f'models/{a.language}.json').write_text(json.dumps(report,indent=2))
