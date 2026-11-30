"""Builds the Round 2 pitch deck as a text-based PDF (judges read the words, not pictures).

Usage:  python3 tools/make_deck.py [--repo https://github.com/you/udhaar-vani] [--team "Name1, Name2"] [--out deck.pdf]
Edit the SLIDES below to change any wording, then re-run.
"""
import argparse
from reportlab.lib.pagesizes import landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, Frame, Table, TableStyle, Spacer, KeepInFrame

import os
_CANDIDATES = [  # (regular, bold) - first pair that exists wins; all contain the rupee sign
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    ("/Library/Fonts/Arial.ttf", "/Library/Fonts/Arial Bold.ttf"),
]
for _r, _b in _CANDIDATES:
    if os.path.exists(_r) and os.path.exists(_b):
        pdfmetrics.registerFont(TTFont("DV", _r)); pdfmetrics.registerFont(TTFont("DVB", _b)); break
else:
    raise SystemExit("No suitable TTF font found. Edit _CANDIDATES in tools/make_deck.py to point at any Arial/DejaVu .ttf on this machine.")
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DVB", italic="DV", boldItalic="DVB")

W, H = 960, 540
GREEN, GREEN2, INK, MUTED, CREAM = colors.HexColor("#0f5132"), colors.HexColor("#198754"), colors.HexColor("#1d2a24"), colors.HexColor("#5b6b63"), colors.HexColor("#f6f3ea")

H1 = ParagraphStyle("h1", fontName="DVB", fontSize=30, leading=36, textColor=GREEN)
H2 = ParagraphStyle("h2", fontName="DVB", fontSize=17, leading=22, textColor=GREEN2, spaceBefore=8, spaceAfter=3)
B = ParagraphStyle("b", fontName="DV", fontSize=14.5, leading=20, textColor=INK, spaceAfter=5)
BL = ParagraphStyle("bl", parent=B, leftIndent=16, bulletIndent=2)
SM = ParagraphStyle("sm", parent=B, fontSize=11.5, leading=15, textColor=MUTED)
CELL = ParagraphStyle("cell", fontName="DV", fontSize=11.5, leading=15, textColor=INK)
CELLB = ParagraphStyle("cellb", parent=CELL, fontName="DVB")
CELLH = ParagraphStyle("cellh", parent=CELL, fontName="DVB", textColor=colors.white)


def bullets(items, style=BL):
    return [Paragraph(t, style, bulletText="•") for t in items]


def cols(c, left, right, split=0.5):
    x0, x1, y0, y1 = 48, W - 48, 44, H - 110
    gap = 28
    lw = (x1 - x0 - gap) * split
    for (x, w, items) in ((x0, lw, left), (x0 + lw + gap, (x1 - x0 - gap) - lw, right)):
        f = Frame(x, y0, w, y1 - y0, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0, showBoundary=0)
        story = KeepInFrame(w, y1 - y0, items, mode="error")
        f.addFromList([story], c)


def full(c, items):
    f = Frame(48, 44, W - 96, H - 154, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    f.addFromList([KeepInFrame(W - 96, H - 154, items, mode="error")], c)


def chrome(c, n, total, title):
    c.setFillColor(CREAM); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(GREEN); c.rect(0, H - 14, W, 14, stroke=0, fill=1)
    p = Paragraph(title, H1)
    w, h = p.wrap(W - 96, 80)
    p.drawOn(c, 48, H - 36 - h)
    c.setFont("DV", 10); c.setFillColor(MUTED)
    c.drawString(48, 20, "Udhaar Vani  ·  Build for Bharat, Round 2")
    c.drawRightString(W - 48, 20, f"{n} / {total}")


def dep_table():
    rows = [
        [Paragraph("Dependency", CELLH), Paragraph("What we use today", CELLH), Paragraph("If it gets costly or stops working", CELLH)],
        [Paragraph("Speech to text", CELLB), Paragraph("Browser Web Speech API (Chrome / Edge). Free to us, needs internet.", CELL),
         Paragraph("Swap to India's open Indic speech models (Bhashini APIs, or AI4Bharat models self-hosted). Tap-and-type fallback already works today.", CELL)],
        [Paragraph("Text to speech", CELLB), Paragraph("Browser speech synthesis. Free.", CELL),
         Paragraph("Replies are fixed templates of about 12 words, so we can pre-record them in 3 languages and play audio files. No service needed.", CELL)],
        [Paragraph("Understanding the sentence", CELLB), Paragraph("Our own rule-based parser. Offline, no key, no cost per entry.", CELL),
         Paragraph("Nothing to lose. An optional LLM only helps with unclear sentences; if it is costly or down, the parser keeps working. We will cap calls per shop per day.", CELL)],
        [Paragraph("Hosting and data", CELLB), Paragraph("One small container. Ledger data stays on the owner's phone.", CELL),
         Paragraph("Runs on any container host. Marginal cost per shop is close to zero. Cloud backup is optional and added later.", CELL)],
    ]
    t = Table(rows, colWidths=[150, 300, 410])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), GREEN), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#eef3ee")]),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cfd8d2")),
        ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    return t


def build(out, repo, team):
    c = canvas.Canvas(out, pagesize=(W, H))
    c.setTitle("Udhaar Vani - Pitch Deck"); c.setAuthor(team or "Udhaar Vani team")
    total = 6

    # 1 title
    c.setFillColor(GREEN); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(colors.white); c.setFont("DVB", 54); c.drawString(60, 340, "Udhaar Vani")
    c.setFont("DV", 24); c.drawString(60, 292, "Speak your shop ledger. A voice-first udhaar (credit) book")
    c.drawString(60, 262, "for India's kirana owners, in Hindi, Tamil and English.")
    c.setFont("DV", 15); c.setFillColor(colors.HexColor("#cfe8d8"))
    c.drawString(60, 200, "Build for Bharat · Round 2 · Working prototype")
    y = 172
    if team: c.drawString(60, y, "Team: " + team); y -= 24
    if repo: c.drawString(60, y, "Code: " + repo)
    c.showPage()

    # 2 problem & solution
    chrome(c, 2, total, "1 · Problem and solution")
    cols(c,
         [Paragraph("The problem", H2)] + bullets([
             "<b>Who:</b> kirana shop owners who sell on credit (<i>udhaar</i>) to regular customers.",
             "<b>Today:</b> dues live in a paper notebook, written while a queue is waiting. Entries are missed, pages are lost or smudged, and month-end totals can take an hour or more to add up.",
             "<b>Result:</b> unpaid dues, arguments with customers, damaged relationships.",
             "<b>Why apps fail:</b> existing ledger apps need typing, menus and English-first screens. Owners aged 40+ with busy hands stop using them within weeks."]),
         [Paragraph("Our solution", H2)] + bullets([
             "The owner says <b>one sentence</b> in their own language: <i>\"Ramesh ne 250 ka saman udhaar liya\"</i>.",
             "The app finds the <b>name, amount and type</b>, then <b>reads it back</b>: \"Ramesh, 250 rupees credit. Total due 250. Correct?\"",
             "Nothing is saved until the owner says <b>haan / sahi / sari</b>. A wrong hearing never becomes a wrong entry.",
             "Also by voice: payments received, \"how much does Ramesh owe?\", \"who owes the most?\", and \"undo\".",
             "<b>Working today:</b> Hindi, Tamil and English, mixed speech, silence and noise handling, 22 automated tests, runs with no API keys."]),
         split=0.48)
    c.showPage()

    # 3 who
    chrome(c, 3, total, "2 · Who it is for")
    cols(c,
         [Paragraph("Primary users", H2)] + bullets([
             "Kirana and small general-store owners, mostly aged 35 to 65.",
             "Regional-language first, limited comfort with typing, both hands busy at the counter.",
             "Hurts <b>every day</b>: dozens of credit and payment entries during busy hours, and again at month-end.",
             "<b>Also benefits:</b> regular customers (clear, fair records) and family members who help at the counter."]),
         [Paragraph("How many could there be", H2)] + bullets([
             "India has roughly <b>1.2 crore kirana stores</b> (commonly cited industry estimate), and a large share extend credit.",
             "<b>Starting wedge:</b> Tamil Nadu and Karnataka, plus Hindi-speaking metro neighbourhoods, where we can test with real owners quickly.",
             "<b>Year-1 target:</b> 1 lakh shops, about 1% of the market. This is our goal, not a measured number.",
             "<b>Later:</b> the same voice ledger for wholesalers, tailors, milk and vegetable vendors, and any small business that runs on trust and credit."]),
         split=0.5)
    c.showPage()

    # 4 dependencies
    chrome(c, 4, total, "3 · What it depends on")
    f = Frame(48, 44, W - 96, H - 150, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    f.addFromList([KeepInFrame(W - 96, H - 150, [dep_table(), Spacer(1, 8),
        Paragraph("<b>Principle:</b> the core flow (speak, confirm, save) costs <b>zero per entry</b> to run. Paid services are optional upgrades, never a single point of failure.", B)], mode="error")], c)
    c.showPage()

    # 5 launch plan
    chrome(c, 5, total, "4 · Launch plan")
    cols(c,
         [Paragraph("How we reach the first users", H2)] + bullets([
             "<b>Months 0 to 2, pilot:</b> 30 to 50 shops in Bangalore (Tamil, Kannada and Hindi speakers). We onboard each owner at the counter in 10 minutes and log every mishearing to tune the parser.",
             "<b>Months 2 to 6, channels:</b> wholesale distributors' field salesmen who already visit shops weekly, local kirana associations, and short demo videos in Tamil, Hindi and Kannada shared on WhatsApp.",
             "<b>No app-store barrier:</b> a QR sticker at the counter opens the app in the phone browser."]),
         [Paragraph("How we grow", H2)] + bullets([
             "<b>Months 6 to 12:</b> shop-to-shop referrals (a free month for both), regional YouTube creators, and voice-note payment reminders to customers on WhatsApp.",
             "<b>Revenue idea (to validate):</b> core ledger free; about Rs 99 a month for reminders and cloud backup.",
             "<b>Signals we track:</b> 30-day retention (goal 40% or more), voice entries per shop per day (goal 15 or more), first-try confirmation rate (goal 90% or more).",
             "<b>Honest risk:</b> speech accuracy in noisy shops. Our answer is confirm-before-save plus a real-shop audio test set."]),
         split=0.5)
    c.showPage()

    # 6 status and next
    chrome(c, 6, total, "What is built, and what comes at the finale")
    cols(c,
         [Paragraph("Working in this prototype", H2)] + bullets([
             "Full voice flow: credit, payment, balance query, top dues, undo.",
             "Spoken read-back and yes/no confirmation before any save.",
             "Hindi, Tamil, English, plus mixed-language sentences and spoken numbers.",
             "Noise and silence handling, low-confidence read-back, similar-name disambiguation.",
             "Demo mode, typing fallback, one-command Docker start, no secret keys."]),
         [Paragraph("Planned for the full version", H2)] + bullets([
             "Indic speech model fallback and a measured accuracy test on real shop audio.",
             "Name transliteration so one customer is one record in any script.",
             "Encrypted cloud backup and multi-device sync.",
             "WhatsApp voice-note reminders and UPI payment links.",
             "Installable offline-first phone app (PWA)."]),
         split=0.5)
    c.showPage()
    c.save()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=""); ap.add_argument("--team", default=""); ap.add_argument("--out", default="Udhaar-Vani-Pitch-Deck.pdf")
    a = ap.parse_args()
    build(a.out, a.repo, a.team)
    print("wrote", a.out)
