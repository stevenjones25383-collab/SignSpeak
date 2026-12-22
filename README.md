# SignSpeak — Live Sign Language Recognition

Live webcam-based gesture recognition and speech conversion with a browser frontend and optional research pipeline for ISL, ASL and BSL.

## Run

```bash
python -m pip install -r requirements.txt
python server.py
```

Visit http://127.0.0.1:8765 in a browser and allow camera access.

## Status and limitations

- The live interface currently recognizes a limited set of generic static hand poses; it is **not** a fully trained sign-language translator.
- Optional training code for ISL, ASL and BSL is provided, but **no genuine video datasets or trained multilingual model weights are included**.
- See `AI_SETUP.md` for training instructions. Accuracy and live inference speed have not been validated.
- The original HTML and CSS are preserved from the working SignSpeak project.

## Privacy

The optional local inference server binds to `127.0.0.1`. Do not commit personal video datasets, trained models from untrusted sources, or sensitive information to this repository.
