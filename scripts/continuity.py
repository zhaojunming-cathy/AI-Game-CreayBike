"""Check the uncut game replay for clipping, missing red clothing and visual stalls.

Run after capture-course.mjs. This is an offline video test, not a frame-rate test.
Use Python 3 with OpenCV and NumPy, plus FFmpeg on PATH.
"""
import json
import subprocess
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

from math import ceil, floor
cv.setNumThreads(1)
cv.ocl.setUseOpenCL(False)
PERF = Path('qa/perf')
NAME = sys.argv[1] if len(sys.argv)>1 else 'course'
VIDEO = Path(sys.argv[2]) if len(sys.argv)>2 else Path('deliverables/Cloudbreak-course.mp4')
W,H=960,540
def read(path):
    return json.loads(path.read_text())

def pixel_stream():
    command=['ffmpeg','-nostdin','-loglevel','error','-xerror','-i',str(VIDEO),
        '-an','-vf',f'scale={W}:{H}:flags=bilinear','-fps_mode','passthrough',
        '-pix_fmt','rgb24','-f','rawvideo','pipe:1']
    with subprocess.Popen(command,stdout=subprocess.PIPE) as p:
        while True:
            chunk=p.stdout.read(W*H*3)
            if not chunk:
                break
            assert len(chunk)==W*H*3
            yield np.frombuffer(chunk,dtype=np.uint8).reshape(H,W,3)
        assert p.wait()==0

def pixels(frame,box):
    x,y,x1,y1=box
    a,b=max(0,floor(x*W)),max(0,floor(y*H))
    c,d=min(W,ceil(x1*W)),min(H,ceil(y1*H))
    area=frame[b:d,a:c].astype(np.int16)
    if area.size==0:
        return 0,0
    r,g,z=cv.split(area)
    selected=(r>=40)&(r-g>17)&(r*10>g*14)&(r*10>z*12)&(z*10>g*5)
    total,_,sizes,_=cv.connectedComponentsWithStats(selected.astype('uint8'),8)
    largest=0 if total<2 else int(sizes[1:,cv.CC_STAT_AREA].max())
    return int(selected.sum()),largest

def stats(numbers):
    return {k:round(float(np.percentile(numbers,q)),4)
            for k,q in [('min',0),('p01',1),('median',50),('p99',99),('max',100)]}

def outliers(values,desc=False,spacing=35,limit=6):
    order=np.argsort(values)
    if desc: order=order[::-1]
    indexes=[]
    for idx in order:
        if not any(abs(i-idx)<spacing for i in indexes):
            indexes.append(int(idx))
            if len(indexes)>=limit:break
    return indexes

def inspect():
    raw=read(PERF/(NAME+'-coverage.json'))
    info=read(PERF/(NAME+'.json'))
    geometry=np.asarray(raw['rows'])
    n,hz=raw['frames'],raw['rate']
    assert n==info['frames'] and geometry.shape==(n,11)
    assert np.isfinite(geometry).all()
    assert np.all(geometry[1:,0]>geometry[:-1,0])
    margin=np.min(np.column_stack((geometry[:,1:3],1-geometry[:,3:5])),axis=1)
    clip=np.flatnonzero((margin<0)|(geometry[:,9]<-1)|(geometry[:,10]>1))
    assert np.all(geometry[:,7:9]>geometry[:,5:7])
    assert np.all(geometry[:,1:3]<=geometry[:,5:7])
    assert np.all(geometry[:,3:5]>=geometry[:,7:9])
    assert 0<raw['redVertices']<raw['vertices']
    assert hz==info['rate']
    # Four numerical checks of the decoded RGB frame and its projected red area.
    rows=[]
    last=None
    exact=[]
    for i,frame in enumerate(pixel_stream()):
        small=cv.resize(frame,(160,90),interpolation=cv.INTER_AREA)
        luma=cv.cvtColor(small,cv.COLOR_RGB2GRAY)
        red,largest=pixels(frame,geometry[i,5:9])
        delta=None
        if last is not None:
            difference=cv.absdiff(last,small)
            delta=round(float(difference.mean()),4)
            if not difference.any():exact.append(i)
        rows.append([red,largest,round(float(luma.mean()),3),round(float(luma.std()),3),delta])
        last=small
    assert len(rows)==n
    values=np.asarray(rows,dtype=np.float64)
    jump=np.abs(np.diff(values[:,2]))
    weak=np.flatnonzero(values[:,1]<4)
    flat=np.flatnonzero(values[:,3]<4)
    missing=np.flatnonzero(values[:,0]==0)
    peaks={
       'weakRed':outliers(values[:,1]),
       'edge':outliers(margin),
       'brightness':[i+1 for i in outliers(jump,True)],
       'change':[i+1 for i in outliers(values[1:,4],True)],
       'stillest':[i+1 for i in outliers(values[1:,4])],
    }
    result={
      'frames':n,'hz':hz,'vertices':raw['vertices'],'redVertices':raw['redVertices'],
      'downsample':[W,H],'thumbnail':[160,90],
      'clipped':clip.tolist(),'flat':flat.tolist(),'duplicates':exact,
      'weak':weak.tolist(),'missing':missing.tolist(),
      'margin':stats(margin),'subjectHeight':stats(geometry[:,4]-geometry[:,2]),
      'redCount':stats(values[:,0]),'redComponent':stats(values[:,1]),
      'grayMean':stats(values[:,2]),'grayDeviation':stats(values[:,3]),
      'brightnessStep':stats(jump),'frameMAE':stats(values[1:,4]),
      'review':peaks,'fields':['red','largest','grayMean','grayStdDev','rgbStepMAE'],'rows':rows,
    }
    (PERF/(NAME+'-continuity.json')).write_text(json.dumps(result,separators=(',',':'))+'\n')
    for k,v in result.items():
        if k not in ('rows','review'):print(k,v if not isinstance(v,list) or len(v)<=12 else len(v))
    # Keep exact frame indices for follow-up human review of each outlier.
    print('Review at frame numbers',peaks)
    print('Indexing from zero, frame rate',hz)
if __name__=='__main__':
    inspect()
