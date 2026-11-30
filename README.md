# Udhaar Vani (उधार वाणी)

A voice-first credit ledger for India's kirana shop owners. The owner **speaks** one sentence while serving a customer, the app **reads the entry back**, and nothing is saved until the owner says "haan / sahi / சரி".

Built for the *Build for Bharat* hackathon, Round 2. One core flow, working end to end:

> "Ramesh ne 250 ka saman udhaar liya" → app: "Ramesh, 250 rupaye udhaar. Total baaki 250. Sahi hai?" → "haan" → saved.

## Run it (one command, no keys)

```bash
docker compose up --build
# open http://localhost:3000
```

No `.env` file and no secret keys are needed. The main screen loads and the full voice flow works.

Without Docker: `node server.js` (Node 18+), then open http://localhost:3000.

### Optional environment variables
Copy `.env.example` to `.env` only if you want AI assist.

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | empty | Optional. When set, utterances the offline parser cannot understand are sent to the model. When empty the UI shows **"key not set"** and everything else still works. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model used for AI assist |
| `PORT` | `3000` | Port inside the container |

## Try it in 30 seconds
- Press **Demo mode** (no microphone needed), or type in the box, or tap the mic in **Chrome / Edge**.
- Languages: Hindi, Tamil, English (switch at the top). Mixed speech works: "Ramesh anna ku 250 rupees udhaar".
- Things to say: `Ramesh ne 250 ka saman udhaar liya` → `haan` · `Ramesh ne 100 diye` · `Ramesh ka kitna baaki hai` · `sabse zyada kiska baaki hai` · `undo`.

## How it works
```
mic (Web Speech API) → parser.js (intent, name, amount) → engine.js (dialog + safety rules)
                                                           ↓
                  messages.js (reply text, 3 languages) → speech synthesis + big result card
```
| File | Role |
|---|---|
| `public/parser.js` | Rule-based understanding. Hindi/Tamil/English keywords in Latin, Devanagari and Tamil script; digits and spoken numbers ("do sau pachas", "irunooru ainbadhu", "two fifty"). |
| `public/engine.js` | Dialog state machine. No DOM, fully unit-tested. |
| `public/messages.js` | Every spoken reply, per language, kept to about 12 words. |
| `public/app.js` | Microphone, speech output, silence handling, demo mode, UI. |
| `server.js` | Zero-dependency static server plus optional `/api/parse` (AI assist). |

### When things go wrong (all implemented)
- **Silence or noise:** no speech for 6 s → spoken "please say it again"; after 3 failures a large Try again button and a typing box appear.
- **Low recognition confidence (< 0.6):** the app reads back what it heard and asks yes/no. It never saves on a doubtful hearing.
- **Similar names (Ramesh / Rakesh):** the app asks "Ramesh or Rakesh?" and never guesses.
- **New name:** asks "New customer Ramesh. Add?"
- **Missing amount or name:** asks only for the missing part.
- **Mixed languages and number words:** handled by the parser.
- **Wrong entry:** say "undo" (or "galat") to remove the last entry.
- **No speech recognition in the browser:** banner plus a typing fallback.
- **AI unavailable or key missing:** falls back to the offline parser.

## Tests
```bash
node --test tests/udhaar.test.js
```
22 tests cover the parser, the full dialog flows and the three languages.

## Known limits (honest list)
- Speech recognition uses the browser's Web Speech API (Chrome/Edge). Accuracy depends on the browser's service, the accent and the noise level, and the app is built around confirmation for that reason.
- Chrome's speech recognition sends the audio to Google's servers. Ledger data itself never leaves the device. The full version will offer an on-device option.
- Customer names in Devanagari or Tamil script are stored as heard, so the same customer spoken in two scripts counts as two customers. A transliteration step is planned for the full version.
- Number words cover common Hindi/Tamil/English forms, not every dialect. Digits (which Chrome usually returns) always work.
- Data lives in the browser (localStorage) for this prototype. There is no login or cloud backup yet.
