/*
 * messages.js - everything the product says, per language.
 * Each reply is short (about 12 words) because it is spoken aloud.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Messages = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const M = {
    en: {
      label: 'English', speech: 'en-IN',
      prompt: () => 'Say what to write.',
      nothing: () => "Didn't hear anything. Please say it again.",
      heard: (p) => `Did you say "${p.text}"?`,
      again: () => 'Okay, please say it again.',
      askName: () => 'Whose name?',
      askAmount: () => 'How many rupees?',
      newCust: (p) => `New customer ${p.name}. Add?`,
      which: (p) => `${p.names.join(' or ')}?`,
      didYouMean: (p) => `Did you mean ${p.name}?`,
      confirmCredit: (p) => `${p.name}, ${p.amt} rupees credit. Total due ${p.total}. Correct?`,
      confirmPay: (p) => `${p.name} paid ${p.amt}. Remaining ${p.total}. Correct?`,
      saved: (p) => `Saved. ${p.name} owes ${p.total} rupees.`,
      cancelled: () => 'Cancelled.',
      balance: (p) => `${p.name} owes ${p.total} rupees.`,
      unknownCustomer: (p) => `No customer named ${p.name}.`,
      top: (p) => `Highest dues: ${p.list}.`,
      noDues: () => 'No dues yet.',
      undone: (p) => `Removed last entry: ${p.name}, ${p.amt}.`,
      nothingUndo: () => 'Nothing to undo.',
      unknown: () => "Didn't understand. Please say it again.",
    },
    hi: {
      label: 'हिन्दी', speech: 'hi-IN',
      prompt: () => 'बोलिए, क्या लिखना है?',
      nothing: () => 'आवाज़ नहीं आई, दोबारा बोलिए।',
      heard: (p) => `क्या आपने "${p.text}" कहा?`,
      again: () => 'ठीक है, दोबारा बोलिए।',
      askName: () => 'किसका नाम?',
      askAmount: () => 'कितने रुपये?',
      newCust: (p) => `नया ग्राहक ${p.name}। जोड़ दूँ?`,
      which: (p) => `${p.names.join(' या ')}?`,
      didYouMean: (p) => `क्या आपका मतलब ${p.name} है?`,
      confirmCredit: (p) => `${p.name}, ${p.amt} रुपये उधार। कुल बाकी ${p.total}। सही है?`,
      confirmPay: (p) => `${p.name} ने ${p.amt} रुपये दिए। बाकी ${p.total}। सही है?`,
      saved: (p) => `लिख दिया। ${p.name} का बाकी ${p.total} रुपये।`,
      cancelled: () => 'रद्द किया।',
      balance: (p) => `${p.name} का ${p.total} रुपये बाकी है।`,
      unknownCustomer: (p) => `${p.name} नाम का ग्राहक नहीं मिला।`,
      top: (p) => `सबसे ज़्यादा बाकी: ${p.list}।`,
      noDues: () => 'अभी कोई बाकी नहीं है।',
      undone: (p) => `आख़िरी एंट्री हटाई: ${p.name}, ${p.amt}।`,
      nothingUndo: () => 'हटाने के लिए कुछ नहीं है।',
      unknown: () => 'समझ नहीं आया, दोबारा बोलिए।',
    },
    ta: {
      label: 'தமிழ்', speech: 'ta-IN',
      prompt: () => 'சொல்லுங்கள், என்ன எழுத வேண்டும்?',
      nothing: () => 'குரல் கேட்கவில்லை, மீண்டும் சொல்லுங்கள்.',
      heard: (p) => `நீங்கள் "${p.text}" என்றீர்களா?`,
      again: () => 'சரி, மீண்டும் சொல்லுங்கள்.',
      askName: () => 'யாருடைய பெயர்?',
      askAmount: () => 'எத்தனை ரூபாய்?',
      newCust: (p) => `புதிய வாடிக்கையாளர் ${p.name}. சேர்க்கவா?`,
      which: (p) => `${p.names.join(' அல்லது ')}?`,
      didYouMean: (p) => `நீங்கள் ${p.name} என்றீர்களா?`,
      confirmCredit: (p) => `${p.name}, ${p.amt} ரூபாய் கடன். மொத்த பாக்கி ${p.total}. சரியா?`,
      confirmPay: (p) => `${p.name} ${p.amt} ரூபாய் கொடுத்தார். மீதி ${p.total}. சரியா?`,
      saved: (p) => `சேமித்தேன். ${p.name} பாக்கி ${p.total} ரூபாய்.`,
      cancelled: () => 'ரத்து செய்தேன்.',
      balance: (p) => `${p.name} பாக்கி ${p.total} ரூபாய்.`,
      unknownCustomer: (p) => `${p.name} என்ற வாடிக்கையாளர் இல்லை.`,
      top: (p) => `அதிக பாக்கி: ${p.list}.`,
      noDues: () => 'இன்னும் பாக்கி இல்லை.',
      undone: (p) => `கடைசி பதிவை நீக்கினேன்: ${p.name}, ${p.amt}.`,
      nothingUndo: () => 'நீக்க எதுவும் இல்லை.',
      unknown: () => 'புரியவில்லை, மீண்டும் சொல்லுங்கள்.',
    },
  };

  const UI = {
    en: { listening: 'Listening…', tap: 'Tap and speak', heardLabel: 'Heard', noMic: 'Mic not available. Use Chrome, or type below.', retry: 'Try again' },
    hi: { listening: 'सुन रहा हूँ…', tap: 'दबाइए और बोलिए', heardLabel: 'सुना', noMic: 'माइक उपलब्ध नहीं। Chrome इस्तेमाल करें या नीचे लिखें।', retry: 'फिर से कोशिश करें' },
    ta: { listening: 'கேட்கிறேன்…', tap: 'தொட்டு பேசுங்கள்', heardLabel: 'கேட்டது', noMic: 'மைக் இல்லை. Chrome பயன்படுத்தவும் அல்லது கீழே தட்டச்சு செய்யவும்.', retry: 'மீண்டும் முயற்சி' },
  };

  return { M, UI };
});
