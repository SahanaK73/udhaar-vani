'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Parser = require('../public/parser.js');
const Engine = require('../public/engine.js');

function mk(lang = 'en') {
  let data = [];
  const store = { get: () => data, set: (d) => { data = d; } };
  const e = Engine.create({ store, lang });
  return { e, store, data: () => data };
}
const say = (e, text, conf = 1) => e.handle(text, conf);
// add a customer the way a real owner would: answer the safety questions, then confirm
function add(e, name, amt) {
  let r = say(e, `${name} ne ${amt} udhaar liya`);
  if (/Did you mean/.test(r.say)) r = say(e, 'nahi');          // genuinely a different person
  else if (/New customer/.test(r.say)) r = say(e, 'yes');
  return say(e, 'yes');
}

test('parser: credit with Hindi digits and name', () => {
  const p = Parser.parse('Ramesh ne 250 ka saman udhaar liya');
  assert.equal(p.intent, 'credit'); assert.equal(p.name, 'Ramesh'); assert.equal(p.amount, 250);
});
test('parser: payment', () => {
  const p = Parser.parse('Ramesh ne 500 diye');
  assert.equal(p.intent, 'payment'); assert.equal(p.name, 'Ramesh'); assert.equal(p.amount, 500);
});
test('parser: "udhaar chuka diya" is a payment, not a credit', () => {
  assert.equal(Parser.parse('Ramesh ne 300 udhaar chuka diya').intent, 'payment');
});
test('parser: spoken Hindi number words', () => {
  assert.equal(Parser.parse('Suresh ko do sau pachas udhaar').amount, 250);
  assert.equal(Parser.parse('Suresh ko teen sau udhaar').amount, 300);
  assert.equal(Parser.parse('Suresh ko dhai sau udhaar').amount, 250);
  assert.equal(Parser.parse('Suresh ko ek hazaar udhaar').amount, 1000);
});
test('parser: spoken Tamil number words', () => {
  assert.equal(Parser.parse('Kumar irunooru ainbadhu kadan').amount, 250);
});
test('parser: English number words and mixed language', () => {
  assert.equal(Parser.parse('Add two hundred fifty credit to Meena').amount, 250);
  const p = Parser.parse('Ramesh anna ku 250 rupees udhaar, pal aur arisi');
  assert.equal(p.name, 'Ramesh'); assert.equal(p.amount, 250); assert.equal(p.intent, 'credit');
});
test('parser: Devanagari digits and script keywords', () => {
  const p = Parser.parse('रमेश ने ₹२५० का उधार लिया');
  assert.equal(p.amount, 250); assert.equal(p.intent, 'credit');
});
test('parser: Tamil script', () => {
  const p = Parser.parse('ரமேஷ் 250 ரூபாய் கடன்');
  assert.equal(p.amount, 250); assert.equal(p.intent, 'credit');
});
test('parser: comma amounts', () => assert.equal(Parser.parse('Ramesh ne 1,100 udhaar liya').amount, 1100));
test('parser: queries, undo, yes/no', () => {
  assert.equal(Parser.parse('Ramesh ka kitna baaki hai').intent, 'balance');
  assert.equal(Parser.parse('sabse zyada kiska baaki hai').intent, 'top');
  assert.equal(Parser.parse('undo').intent, 'undo');
  assert.equal(Parser.parse('haan').intent, 'yes');
  assert.equal(Parser.parse('नहीं').intent, 'no');
  assert.equal(Parser.parse('சரி').intent, 'yes');
});
test('parser: matchName exact / close / ambiguous / new', () => {
  assert.equal(Parser.matchName('Ramesh', ['Ramesh', 'Rakesh']).type, 'exact');
  assert.equal(Parser.matchName('Ramesh', ['Rakesh']).type, 'close');
  assert.equal(Parser.matchName('Rabesh', ['Ramesh', 'Rakesh']).type, 'ambiguous');
  assert.equal(Parser.matchName('Suresh', ['Ramesh']).type, 'new');
});

test('flow: credit -> confirm -> saved -> balance (the demo script)', () => {
  const { e, data } = mk('en');
  let r = say(e, 'Ramesh ne 250 ka saman udhaar liya');
  assert.match(r.say, /New customer Ramesh/);
  r = say(e, 'yes');                                  // confirm new customer
  assert.match(r.say, /250 rupees credit. Total due 250/);
  assert.equal(data().length, 0, 'nothing saved before confirmation');
  r = say(e, 'haan');
  assert.match(r.say, /Saved. Ramesh owes 250/);
  assert.equal(data().length, 1);
  r = say(e, 'Ramesh ne 100 diye'); assert.match(r.say, /Remaining 150/);
  r = say(e, 'sahi'); assert.match(r.say, /owes 150/);
  r = say(e, 'Ramesh ka kitna baaki hai'); assert.match(r.say, /Ramesh owes 150/);
});
test('flow: "no" cancels and saves nothing', () => {
  const { e, data } = mk('en');
  say(e, 'Ramesh ne 250 udhaar liya'); say(e, 'yes');
  const r = say(e, 'nahi');
  assert.match(r.say, /Cancelled/); assert.equal(data().length, 0);
});
test('flow: missing amount is asked for, missing name is asked for', () => {
  const { e } = mk('en');
  say(e, 'Ramesh ne udhaar liya'); say(e, 'yes');
  let r = e.hasPending(); assert.ok(r);
  r = say(e, '300'); assert.match(r.say, /300 rupees credit/);
  const b = mk('en');
  say(b.e, 'Ramesh ne 300 udhaar liya'); say(b.e, 'yes'); say(b.e, 'yes');
  r = say(b.e, '200 udhaar'); assert.match(r.say, /Whose name/);
  r = say(b.e, 'Ramesh'); assert.match(r.say, /200 rupees credit/);
});
test('flow: low confidence is read back, not acted on', () => {
  const { e, data } = mk('en');
  let r = say(e, 'Ramesh ne 250 udhaar liya', 0.4);
  assert.match(r.say, /Did you say/); assert.equal(data().length, 0);
  r = say(e, 'yes'); assert.match(r.say, /New customer Ramesh/);
});
test('flow: similar names are never guessed', () => {
  const { e, data } = mk('en');
  add(e, 'Ramesh', 100); add(e, 'Rakesh', 100);
  assert.equal(data().length, 2);
  assert.deepEqual(e.names().sort(), ['Rakesh', 'Ramesh']);
  let r = say(e, 'Rabesh ne 50 diye');
  assert.match(r.say, /Ramesh or Rakesh|Rakesh or Ramesh/);
  r = say(e, 'Ramesh'); assert.match(r.say, /Ramesh paid 50. Remaining 50/);
});
test('flow: payment from an unknown customer is refused', () => {
  const { e } = mk('en');
  assert.match(say(e, 'Gopal ne 100 diye').say, /No customer named Gopal/);
});
test('flow: top dues and undo', () => {
  const { e, data } = mk('en');
  [['Ramesh', 600], ['Rakesh', 300], ['Suresh', 900]].forEach(([n, a]) => add(e, n, a));
  const r = say(e, 'sabse zyada kiska baaki hai');
  assert.match(r.say, /Suresh 900, Ramesh 600, Rakesh 300/);
  assert.match(say(e, 'undo').say, /Removed last entry: Suresh, 900/);
  assert.equal(data().length, 2);
});
test('flow: replies exist in Hindi and Tamil too', () => {
  ['hi', 'ta'].forEach((l) => {
    const { e } = mk(l);
    say(e, 'Ramesh ne 250 udhaar liya'); say(e, 'haan');
    const r = say(e, 'haan');
    assert.ok(r.say.includes('250') && /[^\x00-\x7F]/.test(r.say), l + ': ' + r.say);
  });
});
test('flow: gibberish asks to repeat', () => {
  const { e } = mk('en');
  const r = say(e, 'hmm weather nice');
  assert.ok(r.unknown || r.ok === false || /understand|Whose|rupees/.test(r.say));
});

test('parser: English balance question does not turn "does" into a name', () => {
  const p = Parser.parse('how much does Meena owe');
  assert.equal(p.intent, 'balance'); assert.equal(p.name, 'Meena');
  assert.equal(Parser.parse('who owes the most').intent, 'top');
  const t = Parser.parse('Ramesh paakki evvalavu'); assert.equal(t.intent, 'balance'); assert.equal(t.name, 'Ramesh');
});
test('demo scripts end in a consistent ledger (same steps the Demo button runs)', () => {
  const { e } = mk('hi');
  ['Ramesh ne 250 ka saman udhaar liya', 'haan', 'haan', 'Ramesh ne 100 diye', 'haan', 'Ramesh ka kitna baaki hai',
    'Suresh ko do sau pachas udhaar', 'haan', 'haan', 'sabse zyada kiska baaki hai'].forEach((x) => say(e, x));
  assert.deepEqual(e.balances().map((b) => [b.name, b.balance]), [['Suresh', 250], ['Ramesh', 150]]);
});
