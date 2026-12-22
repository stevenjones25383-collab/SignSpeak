import cv2, numpy as np, mediapipe as mp
N=24
D= (33+42+8)*3

def features(frames):
    out=[]
    with mp.solutions.holistic.Holistic(static_image_mode=False,model_complexity=0) as tracker:
        for frame in frames:
            r=tracker.process(cv2.cvtColor(frame,cv2.COLOR_BGR2RGB))
            out.append(vector(r))
    if not out:raise ValueError('No video frames')
    a=np.array(out); return a[np.linspace(0,len(a)-1,N).astype(int)].flatten()

def read_video(path):
    cap=cv2.VideoCapture(str(path)); frames=[]; fps=cap.get(cv2.CAP_PROP_FPS) or 25; stride=max(1,round(fps/15)); i=0
    try:
        while True:
            ok,f=cap.read()
            if not ok:break
            if i%stride==0:frames.append(cv2.resize(f,(480,360)))
            i+=1
    finally:cap.release()
    return frames

def vector(r):
    def pts(obj,n,indices=None):
        if obj is None:return np.zeros((n,3),np.float32)
        return np.array([[p.x,p.y,p.z] for p in (obj.landmark if indices is None else [obj.landmark[i] for i in indices])],np.float32)
    pose=pts(r.pose_landmarks,33); left=pts(r.left_hand_landmarks,21); right=pts(r.right_hand_landmarks,21); face=pts(r.face_landmarks,8,[13,14,61,291,70,300,159,386]); origin=(pose[11]+pose[12])/2; scale=max(np.linalg.norm(pose[11,:2]-pose[12,:2]),.1)
    parts=[(p-origin)/scale if np.any(p) else p for p in (pose,left,right,face)]
    return np.concatenate(parts).flatten()
