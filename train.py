"""Train an isolated-sign baseline on permitted, real, signer-labelled video clips."""
import argparse
import collections
import csv
import json
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

from core import features, read_video


def train(language, manifest, minimum=5):
    manifest = Path(manifest).resolve()
    if not manifest.exists():
        raise FileNotFoundError(f'Missing manifest {manifest}. Get genuine videos first.')
    with manifest.open(encoding='utf-8-sig', newline='') as file:
        rows = list(csv.DictReader(file))
    if not rows:
        raise ValueError('Manifest is empty. Real, labelled videos are required.')
    required = {'path', 'label', 'split'}
    has_signer = 'signer' in rows[0]
    has_group = 'group' in rows[0]
    if not (has_signer or has_group):
        raise ValueError('Manifest must have signer or group for leakage-safe splitting.')
    key_col = 'signer' if has_signer else 'group'
    required.add(key_col)
    if not required.issubset(rows[0]):
        raise ValueError(f'Manifest requires columns {sorted(required)}')
    seen = collections.defaultdict(set)
    for row in rows:
        for col in required:
            if not row[col].strip():
                raise ValueError(f'Missing {col}: {row}')
        if row['split'] not in ('train', 'test'):
            raise ValueError(f'Only train/test splits supported: {row["split"]}')
        seen[row['split']].add(row[key_col])
    if seen['train'] & seen['test']:
        raise ValueError('Data leakage: the same '+key_col+' appears in both splits.')
    data = {'train': ([], []), 'test': ([], [])}
    for idx, row in enumerate(rows, 1):
        path = manifest.parent / row['path']
        if not path.is_file():
            raise FileNotFoundError(f'Cannot find video: {path}')
        frames = read_video(path)
        if len(frames) < 8:
            raise ValueError(f'Video unreadable or too short: {path}')
        feature = features(frames)
        if not np.isfinite(feature).all():
            raise ValueError(f'Invalid video landmarks: {path}')
        xs, ys = data[row['split']]
        xs.append(feature)
        ys.append(row['label'])
        if idx % 25 == 0 or idx == len(rows):
            print(f'Processed {idx}/{len(rows)} genuine clips', flush=True)
    x_train, y_train = data['train']
    x_test, y_test = data['test']
    counts = collections.Counter(y_train)
    if len(counts) < 2 or not y_test:
        raise ValueError('Need at least two real sign classes and held-out test clips.')
    if min(counts.values()) < minimum:
        raise ValueError(f'At least {minimum} train clips per sign required; got {dict(counts)}')
    if set(y_test) != set(y_train):
        raise ValueError('Training and held-out testing need the same sign classes.')
    model = RandomForestClassifier(n_estimators=240, random_state=42, n_jobs=-1,
                                   class_weight='balanced_subsample', min_samples_leaf=2)
    model.fit(np.asarray(x_train, dtype=np.float32), y_train)
    predictions = model.predict(np.asarray(x_test, dtype=np.float32))
    classes = list(map(str, model.classes_))
    report = {
        'language': language,
        'trained_on_real_videos': 'user-supplied; not independently verified',
        'training_clips': len(y_train),
        'test_clips': len(y_test),
        'classes': classes,
        'class_count': len(classes),
        'evaluation_level': 'signer-disjoint' if has_signer else 'recording-group-disjoint (signer identities unknown)',
        'train_groups': len(seen['train']),
        'test_groups': len(seen['test']),
        'accuracy': float(accuracy_score(y_test, predictions)),
        'macro_f1': float(f1_score(y_test, predictions, average='macro', zero_division=0)),
        'per_class': classification_report(y_test, predictions, labels=classes,
                                          output_dict=True, zero_division=0),
        'confusion_matrix': confusion_matrix(y_test, predictions, labels=classes).tolist(),
    }
    root = Path('models')
    root.mkdir(exist_ok=True)
    joblib.dump(model, root / f'{language}.joblib')
    (root / f'{language}.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('language', choices=['ISL', 'ASL', 'BSL'])
    p.add_argument('manifest', help='CSV: path,label,signer,split')
    args = p.parse_args()
    result = train(args.language, args.manifest)
    print(json.dumps({k: result[k] for k in ('language','class_count','training_clips','test_clips','accuracy','macro_f1')}, indent=2))
