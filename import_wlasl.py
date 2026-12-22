"""Convert genuine local WLASL videos into signer-disjoint SignSpeak manifests.

Get WLASL_v0.3.json and licensed video clips from the original WLASL authors.
python import_wlasl.py --metadata WLASL_v0.3.json --videos datasets/wlasl_videos --output datasets/asl.csv
No synthetic examples are generated.
"""
import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

EXTENSIONS = ('.mp4', '.mov', '.avi', '.mkv', '.webm')


def build_manifest(metadata, videos, output, max_classes=100, minimum_train=5):
    records = json.loads(Path(metadata).read_text(encoding='utf-8'))
    if not isinstance(records, list):
        raise ValueError('WLASL metadata must be a JSON list')
    classes = [x['gloss'] for x in records[:max_classes]]
    class_set = set(classes)
    instances = []
    for sign in records:
        label = sign.get('gloss')
        if label not in class_set:
            continue
        for instance in sign.get('instances', []):
            signer = instance.get('signer_id')
            name = str(instance.get('video_id', '')).strip()
            split = instance.get('split')
            if not name or signer is None or split not in ('train', 'val', 'test'):
                continue
            filepath = next((Path(videos) / (name + ext) for ext in EXTENSIONS
                             if (Path(videos) / (name + ext)).is_file()), None)
            if filepath is not None:
                instances.append({'path': str(filepath.resolve()), 'label': label,
                                  'signer': str(signer), 'split': 'train' if split == 'train' else 'test'})
    train_signers = {r['signer'] for r in instances if r['split'] == 'train'}
    test_signers = {r['signer'] for r in instances if r['split'] == 'test'}
    leaked = train_signers & test_signers
    instances = [r for r in instances if not (r['signer'] in leaked and r['split'] == 'test')]
    counts = defaultdict(Counter)
    for row in instances:
        counts[row['label']][row['split']] += 1
    valid = {label for label, n in counts.items() if n['train'] >= minimum_train and n['test'] >= 1}
    selected = [r for r in instances if r['label'] in valid]
    if len(valid) < 2:
        raise ValueError(f'Only {len(valid)} labels with adequate signer-disjoint local clips; download more genuine videos, do not fabricate samples.')
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=('path', 'label', 'signer', 'split'))
        writer.writeheader()
        for row in selected:
            writer.writerow(row)
    return {'labels': len(valid), 'clips': len(selected), 'output': str(output), 'overlapping_signers_excluded': len(leaked)}


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--metadata', required=True)
    ap.add_argument('--videos', required=True)
    ap.add_argument('--output', default='datasets/asl.csv')
    ap.add_argument('--max-classes', type=int, default=100)
    ap.add_argument('--minimum-train', type=int, default=5)
    a = ap.parse_args()
    print(build_manifest(a.metadata, a.videos, a.output, a.max_classes, a.minimum_train))
