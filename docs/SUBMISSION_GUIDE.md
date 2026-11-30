# Round 2 submission guide: Udhaar Vani

**Deadline: 30 Nov, 11:59 pm. You can submit only once.** Aim to submit by the afternoon of 30 Nov, not at 11:50 pm.

## Plan
| When | Do |
|---|---|
| Tonight (28 Nov) | Push the code to GitHub (Step 1) and do the fresh-clone test (Step 2) |
| 29 Nov | Record and upload the demo video (Step 3). Check the deck (Step 4). Optional live link (Step 5) |
| 30 Nov, by 3 pm | Final checks (Step 6), then submit once |

## Step 1 · Put the code on GitHub (public)
```bash
cd udhaar-vani
git init -b main
git add .
git commit -m "Udhaar Vani: voice-first udhaar ledger prototype"
# with the GitHub CLI:
gh repo create udhaar-vani --public --source=. --push
# or create an empty PUBLIC repo on github.com, then:
# git remote add origin https://github.com/<you>/udhaar-vani.git && git push -u origin main
```
Check: open the repo link in a private/incognito window. If you can see the code without logging in, it is public.

## Step 2 · Fresh-clone test (the tip from the brief)
On a different folder, ideally a friend's laptop with Docker:
```bash
git clone https://github.com/<you>/udhaar-vani.git test-run
cd test-run
docker compose up --build
```
Open http://localhost:3000. You must see the Udhaar Vani screen (not a blank or default page). Do NOT create a `.env` file for this test. Then press **Demo mode** and confirm the ledger shows Ramesh ₹150.
If port 3000 is busy on the machine, change the left number in `docker-compose.yml` (`"3001:3000"`).

## Step 3 · Demo video (YouTube, unlisted is fine, 3:00 max)
Record in **Chrome**, quiet room, screen recorder (OBS, or QuickTime on Mac, or Win+G on Windows). Show a real microphone interaction, then the Demo-mode button as a backup. Upload as **Unlisted**, and open the link in incognito to confirm it plays.

| Time | Show | Say (suggested) |
|---|---|---|
| 0:00 to 0:15 | Notebook photo or a short line to camera | "Kirana owners write udhaar in paper notebooks while a queue waits. Entries get lost, and typing apps don't work with busy hands." |
| 0:15 to 0:30 | Terminal: `docker compose up`, then the app in the browser | "One command starts the app, with no keys. This is Udhaar Vani." |
| 0:30 to 1:30 | **Live voice, Hindi.** Tap mic. Say: "Ramesh ne 250 ka saman udhaar liya". App asks "New customer Ramesh. Add?" Say "haan". It reads the entry back. Say "haan". Then "Ramesh ne 100 diye" → "haan". Then "Ramesh ka kitna baaki hai". Then "sabse zyada kiska baaki hai". | "Nothing is saved until the owner confirms by voice." |
| 1:30 to 2:10 | **When things go wrong.** Stay silent once so the app asks you to repeat. Add "Rakesh" then say "Rabesh ne 50 diye" so it asks "Ramesh ya Rakesh?". Say "undo". | "It never guesses a name, and it reads back anything it is unsure about." |
| 2:10 to 2:30 | Switch to Tamil, say "Ramesh anna ku 250 rupees udhaar" | "Tamil, Hindi, English, and mixed sentences." |
| 2:30 to 3:00 | Slide 4 of the deck or the README | "Speech runs on free browser tools today, with open Indic models as fallback. Next: on-device speech, backup, WhatsApp reminders." |

Tips: speak clearly and a little slowly, leave 1 second before each phrase, rehearse twice, and record the best take.

## Step 4 · Pitch deck (PDF)
File: `docs/Udhaar-Vani-Pitch-Deck.pdf` (6 slides, all text, covers the 4 required points).
- To add your team names or repo link, regenerate:
  `python3 tools/make_deck.py --team "Name1, Name2" --repo https://github.com/<you>/udhaar-vani --out docs/Udhaar-Vani-Pitch-Deck.pdf`
- Edit any wording in `tools/make_deck.py` and re-run.
- Slide 3 numbers (1.2 crore stores, 1 lakh target) and the Rs 99 price are labelled as an estimate, a goal and an idea to validate. Keep those labels.

## Step 5 · Live link (optional, small bonus)
Host the same Dockerfile on Render, Railway or Fly.io (all give HTTPS, which the microphone needs on non-localhost sites). Open the link on your phone in Chrome and test the mic before submitting. If it does not work, skip it: not having one never counts against you.

## Step 6 · Final checklist before you press Submit
- [ ] GitHub repo is public (checked in incognito)
- [ ] `docker-compose.yml` has `ports: - "3000:3000"` and the page shows Udhaar Vani
- [ ] App starts with no `.env` and no keys (fresh-clone test passed)
- [ ] `.env.example` is in the repo, and no real key is committed anywhere
- [ ] About 1,100 lines of your own code (it is), written during the hackathon
- [ ] YouTube link plays in incognito, 3:00 or less
- [ ] Deck PDF has your team name and the text is selectable
- [ ] Live link (if any) tested on a phone
