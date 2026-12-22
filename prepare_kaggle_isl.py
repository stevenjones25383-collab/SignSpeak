r"""Prepare Kaggle ISL video dataset with recording-group split.

Usage:
python prepare_kaggle_isl.py "D:\\New folder\\archive\\Video_Dataset\\Video_Dataset"

Preserves the original recordings and their left/right tilts in the same split.
Because signer identities are absent, evaluation is recording-disjoint,
NOT signer-independent. Does not move, modify, or upload the user's videos.
"""
import argparse
import csv
import random
import re
from collections import defaultdict
from pathlib import Path

def prepare(root, output, seed=42, test_ratio=0.2):
    root=Path(root).resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"Dataset directory not found: {root}")
    files=list(root.glob("*/*.mp4"))
    if not files: raise ValueError("No mp4 videos found in class folders.")
    groups=defaultdict(list)
    for f in files:
        stem=re.sub(r"_(?:left|right)_tilt$", "", f.stem, flags=re.I)
        groups[(f.parent.name, stem)].append(f)
    classes=sorted({label for label, stem in groups})
    rng=random.Random(seed)
    rows=[]
    for label in classes:
        keys=[key for key in groups if key[0]==label]
        rng.shuffle(keys)
        if len(keys)<2:raise ValueError(f"Too few original recordings in {label}")
        n_test=max(1,min(len(keys)-1,round(len(keys)*test_ratio)))
        test=set(keys[:n_test])
        for key in keys:
            for file in sorted(groups[key]):
                rows.append({
                    "path":str(file),
                    "label":label,
                    "group":label+"/"+key[1],
                    "split":"test" if key in test else "train"
                })
    output=Path(output)
    output.parent.mkdir(parents=True,exist_ok=True)
    with output.open("w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=["path","label","group","split"])
        w.writeheader()
        w.writerows(rows)
    print(f"Saved {output} | {len(classes)} signs | {len(groups)} original recordings | {len(rows)} videos.")
    print(f"Train clips: {sum(r['split']=='train' for r in rows)} | Test clips: {sum(r['split']=='test' for r in rows)}")
    print("Evaluation level: RECORDING-DISJOINT, not signer-independent.")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("dataset_dir")
    p.add_argument("--output",default="datasets/isl.csv")
    a=p.parse_args()
    prepare(a.dataset_dir,a.output)
