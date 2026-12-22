"""Offline fixture tests for WLASL importer; not sign-model accuracy tests."""
import json
import tempfile
from pathlib import Path
from import_wlasl import build_manifest


def test_importer():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        videos = root / 'videos'
        videos.mkdir()
        records = []
        for label in ('hello', 'water'):
            instances = []
            for i in range(7):
                video_id = f'{label}_{i}'
                (videos / (video_id + '.mp4')).touch()
                instances.append({
                    'video_id': video_id,
                    'signer_id': i,
                    'split': 'train' if i < 5 else 'test'
                })
            records.append({'gloss': label, 'instances': instances})
        metadata = root / 'WLASL_v0.3.json'
        metadata.write_text(json.dumps(records), encoding='utf-8')
        result = build_manifest(metadata, videos, root / 'asl.csv')
        assert result['clips'] == 14
        assert result['labels'] == 2
        lines = (root / 'asl.csv').read_text().splitlines()
        assert len(lines) == 15


if __name__ == '__main__':
    test_importer()
    print('WLASL manifest importer fixture passed')
