"""Offline screen-space comparison of the two local 15-second takes.
No image, soundtrack or camera transform from the reference enters the game.
Dependencies: Python 3, NumPy, OpenCV and the ffmpeg executable.
"""
from pathlib import Path
import json
import subprocess
import sys

import cv2 as cv
import numpy as np

cv.setNumThreads(1)
cv.ocl.setUseOpenCL(False)
SIZE = 480
LOCAL = Path("reference.mp4")
RIDE = Path("deliverables/Cloudbreak-ride.mp4")
OUT = Path("qa/perf/image-motion.json")
BANDS = {"upper": (72,192), "middle": (192,288), "lower": (288,378)}
PHASES = [(0,90),(91,205),(206,254),(255,360),(0,360)]

def decode(path):
    # Use the source color matrix / range signaled in each MP4.
    args = ["ffmpeg","-nostdin","-v","error","-threads","1","-i",str(path),
            "-map","0:v:0","-an","-vf","scale=480:480:flags=lanczos",
            "-threads","1","-pix_fmt","rgb24","-f","rawvideo","-"]
    with subprocess.Popen(args, stdout=subprocess.PIPE) as proc:
        while True:
            chunk = proc.stdout.read(SIZE*SIZE*3)
            if not chunk:
                break
            assert len(chunk)==SIZE*SIZE*3
            yield np.frombuffer(chunk,dtype=np.uint8).reshape(SIZE,SIZE,3)
        assert proc.wait()==0

def median(seq):
    data = [v for v in seq if v is not None]
    return round(float(np.median(data)),3) if data else None

def photometry(frame,top,bottom):
    # Sample both images in the same strips outside the title and HUD areas.
    roi = frame[top:bottom:2,24:456:2,:]
    rgb = roi.reshape(-1,3).astype(np.float32)
    y = rgb[:,0]*.2126+rgb[:,1]*.7152+rgb[:,2]*.0722
    span = np.max(rgb,axis=1)-np.min(rgb,axis=1)
    means = [np.mean(y),np.mean(span),*np.mean(rgb,axis=0)]
    return [round(float(v),3) for v in means]

# Use a regular grid, not the strongest features of one of the images.
# Keep the centre of the frame free of the red rider and omit the handlebar area.
px = list(range(36,174,12))+list(range(312,450,12))
points = np.array([(x,y) for y in range(78,378,12) for x in px],np.float32).reshape(-1,1,2)
y0 = points[:,0,1]
lk = dict(winSize=(21,21),maxLevel=3,criteria=(cv.TERM_CRITERIA_COUNT|cv.TERM_CRITERIA_EPS,18,.02))
def movement(prev,now):
    new,ok,err = cv.calcOpticalFlowPyrLK(prev,now,points,None,**lk)
    back,ok2,_ = cv.calcOpticalFlowPyrLK(now,prev,new,None,**lk)
    usable = (ok[:,0]>0)&(ok2[:,0]>0)&(err[:,0]<28)
    usable &= np.linalg.norm((points-back)[:,0,:],axis=1)<1.5
    usable &= ((new[:,0,:]>=10)&(new[:,0,:]<470)).all(axis=1)
    flow = (new-points)[:,0,:]
    results = {}
    for key,(top,bottom) in BANDS.items():
        sample = (y0>=top)&(y0<bottom)
        chosen = usable & sample
        count = int(np.sum(chosen))
        vectors = flow[chosen]
        distance = median(np.linalg.norm(vectors,axis=1)) if count>=12 else None
        results[key] = [distance,count,int(np.sum(sample))]
    return results

def analyse(path):
    prev = None
    rows = []
    for n,rgb in enumerate(decode(path)):
        gray = cv.cvtColor(rgb,cv.COLOR_RGB2GRAY)
        motion = movement(prev,gray) if n else {}
        rows.append({"n":n,"color":{key:photometry(rgb,*b) for key,b in BANDS.items()},"motion":motion})
        prev = gray
    assert len(rows)==361
    return rows

def report(rows):
    stats = []
    for lo,hi in PHASES:
        section = {}
        for key in BANDS:
            color = np.array([r["color"][key] for r in rows[lo:hi+1]])
            moves = [r["motion"][key] for r in rows[max(1,lo):hi+1]]
            item = {name:round(float(n),2) for name,n in zip(["y","chroma","r","g","b"],np.mean(color,axis=0))}
            item.update(px=median([r[0] for r in moves]),pairs=sum(r[0] is not None for r in moves),
                        valid=round(sum(r[1] for r in moves)/sum(r[2] for r in moves),4))
            section[key] = item
        stats.append({"from":lo,"to":hi,"bands":section})
    return stats

def run():
    src,game,dest = LOCAL,RIDE,OUT
    if len(sys.argv)>1:
        src,game,dest = map(Path,sys.argv[1:4])
    a,b = analyse(src),analyse(game)
    left,right = report(a),report(b)
    print("source / game: Y', RGB range, median optical movement, tracking coverage")
    for x,y in zip(left,right):
        for k in BANDS:
            print(x["from"],x["to"],k,[(x["bands"][k][a],y["bands"][k][a]) for a in ("y","chroma","px","valid")])
    dest.parent.mkdir(exist_ok=True,parents=True)
    result = {"opencv":cv.__version__,"numpy":np.__version__,"bands":BANDS,
              "reference":left,"game":right,"referenceSamples":a,"gameSamples":b}
    dest.write_text(json.dumps(result,separators=(",",":"))+"\n")

if __name__=="__main__":
    run()
