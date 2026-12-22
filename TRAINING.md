# Training SignSpeak using genuine videos

SignSpeak's website is **already deployable to GitHub Pages**, but GitHub Pages is static hosting: it cannot execute the Python inference server or load Python `.joblib` models. **Training files do not automatically turn the Pages website into an ISL/ASL/BSL translator.** Local Python inference works only when a locally trained model exists, using `python server.py`.

## Supported language datasets

| Language | Genuine resource | How to obtain |
| --- | --- | --- |
| ISL | FDMSE-ISL (2,002 signs) | Request academic/noncommercial dataset access from https://cs.rkmvu.ac.in/~isl/isl-dataset/ |
| ASL | WLASL (2,000 glosses) | Download metadata/videos subject to dataset terms: https://github.com/dxli94/WLASL |
| BSL | BSL-1K | Review dataset and access conditions: https://www.robots.ox.ac.uk/~vgg/research/bsl1k/ |

**Never mix signs across language models**, invent sign meanings, or treat generic thumbs-up/open-palm gestures as authentic translations. Dataset clips can be subject to use, distribution and privacy restrictions; do not upload them to this public repository without permission.

## Fast first experiment: 10 signs per language

Start with **10 verified labels and 3 or more signers** per language; include 5+ training clips **per sign**, with at least one separate held-out signer. Expand after validating real sign recognition. A full vocabulary will need much more data, better sequence models, independent signers and careful evaluation. All sign languages cannot be covered by one small universal model.

### Organize videos locally

```text
SignSpeak/
  datasets/
    ISL/
      signer01/
        HELLO/
          clip1.mp4
        WATER/
          clip2.mp4
      signer02/
        HELLO/
          clip3.mp4
      signer03/
        HELLO/
          clip4.mp4
    ASL/
      signer01/
        HELLO/
          clip1.mp4
    BSL/
      signer01/
        HELLO/
          clip1.mp4
```

For meaningful generalization, record each label across multiple signers and ensure the test signer never appears in training.

### Windows commands

Open CMD in the repository folder:

```cmd
python -m pip install -r requirements.txt
python prepare_dataset.py ISL
python train.py ISL datasets/isl.csv
python prepare_dataset.py ASL
python train.py ASL datasets/asl.csv
python prepare_dataset.py BSL
python train.py BSL datasets/bsl.csv
python server.py
```

Only run the preparation/training commands for languages whose genuine videos have actually been placed in the required folder structure. The scripts will **stop with an error** rather than inventing samples when there is not enough data.

## Evaluate and deploy carefully

The current baseline is a **Random Forest using sampled pose, hand and face landmarks** over 24 sampled frames. It reports held-out accuracy and macro-F1 in `models/<LANG>.json`. These scores apply only to your test split, not all real-world signs; confidence thresholds must be calibrated with unknown/unseen sign tests and live camera footage.

- Local trained inference: `python server.py` and `http://127.0.0.1:8765`. The browser language selector only shows successfully trained models loaded at server startup.
- GitHub Pages: browser-based general pose recognition and custom locally taught static signs only. It does **not** run the Python ISL/ASL/BSL classifiers. To host real multilingual inference, deploy a secure HTTPS inference API separately or build and validate a matching browser-side model. A localhost API cannot be used by other people's browsers on GitHub Pages.
- A 24-frame window is not full continuous-sentence translation. Real motion, facial grammar, two-handed interactions, speed/lighting, continuous sign segmentation and unseen signers require more research and testing.

## Current status

Training pipeline and validation helper are available. **No genuine ISL/ASL/BSL videos or trained weights are provided.** Neither sign vocabulary count nor model accuracy is claimed until genuine clips have been trained and evaluated.

## WLASL metadata importer (ASL)

Once you have lawfully obtained WLASL metadata and video files from the [official WLASL repository](https://github.com/dxli94/WLASL), place the actual clips named by their video IDs (e.g. `00001.mp4`) in `datasets/wlasl_videos`, then run:

```cmd
python import_wlasl.py --metadata WLASL_v0.3.json --videos datasets/wlasl_videos --output datasets/asl.csv --max-classes 100
python train.py ASL datasets/asl.csv
python server.py
```

The importer reads genuine WLASL glosses, signer IDs and official split metadata, excludes potential signer leakage, and **refuses to train** if too few independent clips are available. For ISL and BSL, use the locally accessible, permitted videos in the signer/label directory layout with `prepare_dataset.py`, then train the generated manifests.

**Deployment note:** Trained `.joblib` files run with your **local Python server**, not on static GitHub Pages. The online webcam website will continue to show only the built-in gesture engine until a separately hosted inference service or a compatible browser model is deployed and validated.
