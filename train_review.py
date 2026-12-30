"""Run python train_review.py --demo or python train_review.py reviews.csv.
Requires Python 3.10+, numpy and scikit-learn. See reviews.csv for columns.
Only use trusted local packet files and pseudonymous IDs.
"""
import csv
import sys
import tempfile
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from motion_packet import decode, encode

NAMES = ['min_mean_visibility', 'missing_fraction', 'longest_gap_s',
         'effective_fps', 'wrist_shoulder_separation']
FIELDS = ['athlete_id','attempt_id','packet','side','takeoff_ms',
          'video_a','video_b','replay']
THRESHOLD = 0.8  # initial experimental choice, not a validated safety cutoff


def features(packet, side, event):
    meta, frames = decode(packet)
    if side not in ('left', 'right') or not frames[0][0]+200 <= event <= frames[-1][0]-200:
        raise ValueError("Check anatomical side and take-off time, need 200 ms each side")
    ids = [i + int(side == 'right') for i in (11,15,27,31)]
    window = [(t,p) for t,p in frames if abs(t-event)<=200]
    if not window:
        return [0.,1.,0.4,0.,0.]
    v = np.array([[p[i][2] if p[i] else 0. for i in ids] for t,p in window])
    good = v.min(axis=1) >= .5
    times = [event-200]+[t for ok,(t,p) in zip(good,window) if ok]+[event+200]
    # Gap includes the normal interval between consecutive samples.
    t,p = min(window, key=lambda item: abs(item[0]-event))
    a,b = p[ids[0]],p[ids[1]]
    sep = abs(a[1]-b[1]) if a and b and abs(t-event)<=50 else 0.
    span = window[-1][0]-window[0][0]
    rate = (len(window)-1)*1000/span if span else 0.
    return [v.mean(axis=0).min(),1-good.mean(),max(np.diff(times))/1000,rate,sep]


def label(row):
    a,b,c = [row[k].strip().lower() for k in FIELDS[-3:]]
    if not {a,b,c} <= {'yes','no','unclear'}:
        raise ValueError("Each rating must be yes, no or unclear")
    return int(a == b == c and a != 'unclear')


def model():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))


def report(name, accepted, y):
    n = int(accepted.sum())
    errors = int((accepted & (y==0)).sum())
    print(name, 'accepted', n, '/', len(y), 'unreliable among accepted',
          f'{errors}/{n}' if n else 'undefined')


def train(path, demo=False):
    with path.open(encoding='utf-8-sig',newline='') as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise ValueError("No labelled rows. Use --demo for a synthetic smoke test.")
    owners, seen = {}, set()
    for r in rows:
        aid, clip = r['athlete_id'].strip(), r['attempt_id'].strip()
        key = (path.parent/r['packet']).resolve()
        if not aid or not clip or owners.setdefault(clip,aid)!=aid or key in seen:
            raise ValueError("Check ID, attempt owner or duplicate packet")
        seen.add(key)
    groups = np.array([r['athlete_id'].strip() for r in rows])
    y = np.array([label(r) for r in rows])
    x = np.array([features((path.parent/r['packet']).read_bytes(),
                           r['side'], int(r['takeoff_ms'])) for r in rows])
    if len(set(groups))<5 or any(len(set(groups[y==v]))<2 for v in [0,1]):
        raise ValueError("Need >=5 athletes and both labels across multiple athletes")
    scores = np.zeros(len(y))
    folds = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    for train_idx, test_idx in folds.split(x,y,groups):
        if len(set(y[train_idx])) < 2:
            raise ValueError("Single-class training fold. Collect more varied data.")
        clf = model().fit(x[train_idx], y[train_idx])
        scores[test_idx] = clf.predict_proba(x[test_idx])[:,1]
    if not demo:
        print('Athletes',len(set(groups)), 'positive rows', y.sum(), '/',len(y))
        report('Rule', (x[:,0]>=.7)&(x[:,2]<=.1), y)
        report('Model', scores>=THRESHOLD, y)
        with (path.parent/'held_out.csv').open('w',newline='') as f:
            w=csv.writer(f)
            w.writerow(['athlete_id','attempt_id','packet',*NAMES,'label','held_out_score'])
            for r,vals,target,score in zip(rows,x,y,scores):
                w.writerow([r['athlete_id'],r['attempt_id'],r['packet'],*vals,target,score])
    final = model().fit(x,y)
    scale,lr = final.steps[0][1],final.steps[1][1]
    weights = lr.coef_[0]/scale.scale_
    bias = lr.intercept_[0] - weights @ scale.mean_
    np.testing.assert_allclose(1/(1+np.exp(-(x@weights+bias))),final.predict_proba(x)[:,1],atol=1e-10)
    if demo:
        print('Synthetic smoke test passed. No trained model saved or accuracy estimated.')
        return
    code = """// Input order: %s
object ReplayModel {
    private val weights = doubleArrayOf(%s)
    fun score(x: DoubleArray): Double {
        require(x.size == weights.size && x.all { it.isFinite() })
        var z = %s
        for (i in weights.indices) z += weights[i] * x[i]
        return 1.0 / (1.0 + kotlin.math.exp(-z))
    }
    fun suggestReview(x: DoubleArray) = score(x) >= %s
}
""" % (', '.join(NAMES), ', '.join(map(str,weights)),bias,THRESHOLD)
    (path.parent/'ReplayModel.kt').write_text(code,encoding='utf-8')
    with (path.parent/'parity.csv').open('w',newline='') as f:
        w = csv.writer(f)
        w.writerow([*NAMES,'final_model_score'])
        for vals,score in zip(x, final.predict_proba(x)[:,1]):
            w.writerow([*vals,score])


def smoke():
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)/'demo.csv'
        with path.open('w', newline='') as f:
            w = csv.writer(f)
            w.writerow(FIELDS)
            for i in range(30):
                name = f'{i}.bin'
                frames = []
                for t in range(0,1001,50):
                    points = [(.3,.4,.96)]*33
                    points[15] = None if i%2 and 400<=t<=600 else (.6,.25,.9)
                    frames.append((t,points))
                (path.parent/name).write_bytes(encode(frames,fps=20,width=640,height=360))
                w.writerow([i//2,i,name,'left',500,'yes','yes','unclear' if i%2 else 'yes'])
        train(path,True)


if __name__ == '__main__':
    if len(sys.argv)!=2:
        sys.exit(__doc__)
    if sys.argv[1]=='--demo':
        smoke()
    else:
        train(Path(sys.argv[1]))
