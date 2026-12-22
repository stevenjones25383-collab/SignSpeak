"""Generate signer-disjoint manifests for real licensed local sign videos.

Expected directory: datasets/ISL/<signer_id>/<label>/<video>.mp4
Also supports ASL and BSL. Never generates synthetic training data.
"""
import argparse,csv,random
from pathlib import Path
from collections import defaultdict,Counter

EXTS={".mp4",".mov",".avi",".mkv",".webm"}
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("language",choices=("ISL","ASL","BSL"))
p.add_argument("--root",default="datasets")
p.add_argument("--test-ratio",type=float,default=.25)
p.add_argument("--seed",type=int,default=42)
p.add_argument("--minimum-train",type=int,default=5)
args=p.parse_args()
root=Path(args.root)/args.language
if not root.is_dir():raise SystemExit(f"Missing folder: {root.resolve()}")
if not 0<args.test_ratio<.5:raise SystemExit("test-ratio must be between 0 and 0.5")
videos=[]
for path in sorted(root.rglob("*")):
    if not path.is_file() or path.suffix.lower() not in EXTS:continue
    parts=path.relative_to(root).parts
    if len(parts)!=3:raise SystemExit(f"Expected <signer>/<label>/<video>: {path}")
    signer,label,_=parts
    if not signer or not label:raise SystemExit(f"Missing signer or label: {path}")
    videos.append((path,signer,label))
if not videos:raise SystemExit(f"No videos in {root}")
by_signer=defaultdict(list)
for row in videos:by_signer[row[1]].append(row)
signers=sorted(by_signer)
if len(signers)<3:raise SystemExit("Need 3 or more independent signers for an informative signer-disjoint test.")
rng=random.Random(args.seed);rng.shuffle(signers)
n_test=max(1,round(len(signers)*args.test_ratio))
test=set(signers[:n_test])
counts=defaultdict(Counter)
for path,signer,label in videos:counts[label]["test" if signer in test else "train"]+=1
bad=[f"{label}: {c['train']} train, {c['test']} test" for label,c in counts.items() if c["train"]<args.minimum_train or c["test"]<1]
if bad:
    raise SystemExit("Insufficient signer-disjoint examples for these labels:\n" + "\n".join(bad[:30]) + "\nRecord more clips with different signers or adjust your dataset.")
manifest=Path(args.root)/f"{args.language.lower()}.csv"
manifest.parent.mkdir(exist_ok=True,parents=True)
with manifest.open("w",newline="",encoding="utf-8") as f:
    writer=csv.DictWriter(f,fieldnames=["path","label","signer","split"])
    writer.writeheader()
    for path,signer,label in videos:
        writer.writerow(dict(path=path.relative_to(manifest.parent).as_posix(),label=label,signer=signer,split="test" if signer in test else "train"))
print(f"Wrote {manifest} | {len(videos)} genuine clips | {len(counts)} labels | {len(signers)-len(test)} train signers | {len(test)} test signers.")
