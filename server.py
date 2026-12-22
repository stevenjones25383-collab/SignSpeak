from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, threading, base64, collections
import cv2, numpy as np, joblib, mediapipe as mp
from core import N
ROOT=Path(__file__).resolve().parent
import os
os.chdir(ROOT)
lock=threading.Lock(); models={}; buffers={}; tracker=None
for lang in ('ISL','ASL','BSL'):
    p=ROOT/'models'/f'{lang}.joblib'
    if p.exists(): models[lang]=joblib.load(p)
class Handler(SimpleHTTPRequestHandler):
    def reply(self,data,status=200):
        b=json.dumps(data).encode(); self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path=='/api/models': return self.reply(list(models))
        super().do_GET()
    def do_POST(self):
        global tracker
        if self.path!='/api/predict': return self.reply({},404)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<500000: return self.reply({},400)
            d=json.loads(self.rfile.read(size)); lang=d['language']; session=str(d['session'])[:80]
            if lang not in models:return self.reply({'name':None,'status':'Model not trained'})
            frame=cv2.imdecode(np.frombuffer(base64.b64decode(d['image']),np.uint8),cv2.IMREAD_COLOR)
            if frame is None: raise ValueError('Invalid frame')
            with lock:
                if tracker is None:tracker=mp.solutions.holistic.Holistic(model_complexity=0)
                r=tracker.process(cv2.cvtColor(cv2.resize(frame,(480,360)),cv2.COLOR_BGR2RGB))
                from core import vector
                key=(session,lang)
                if len(buffers)>32:buffers.clear()
                buf=buffers.setdefault(key,collections.deque(maxlen=N))
                if not (r.left_hand_landmarks or r.right_hand_landmarks):
                    buf.clear();return self.reply({'name':None,'status':'No hands'})
                buf.append(vector(r))
                if len(buf)<N:return self.reply({'name':None,'status':'Collecting motion'})
                m=models[lang]; p=m.predict_proba(np.array(buf).reshape(1,-1))[0]; i=int(p.argmax()); confidence=float(p[i]); margin=confidence-float(np.sort(p)[-2]); name=str(m.classes_[i]) if confidence>=.8 and margin>=.2 else None
            self.reply({'name':name,'confidence':confidence,'status':'Trained model'})
        except Exception as e:self.reply({'error':str(e)},400)
if __name__=='__main__':
    print('Open http://127.0.0.1:8765 — trained languages:',list(models),flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
