// Run with Node only: node tests/deadlines.test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { deadlines, badgeFor, renderDeadlines } = require('../js/deadlines.js');
let checks = 0;
function equal(actual, expected) { assert.deepEqual(actual, expected); checks++; }
function today(y, m, d, h = 12) { return new Date(y, m - 1, d, h); }
function badge(id, date) { return badgeFor(deadlines[id].date, date); }

equal(badge('individual-extension', today(2026, 10, 14)), { text: '1 day', style: 'urgent' });
equal(badge('individual-extension', today(2026, 10, 15, 0)), { text: 'Today', style: 'urgent' });
equal(badge('individual-extension', today(2026, 10, 15, 23)), { text: 'Today', style: 'urgent' });
equal(badge('individual-extension', today(2026, 10, 16)), { text: 'Passed', style: '' });
equal(badge('individual-extension', today(2027, 10, 14)).text, 'Passed'); // never silently roll a tax year
equal(badge('q4-estimated', today(2026, 12, 31)).text, '15 days');
equal(badge('q4-estimated', today(2027, 1, 1)).text, '14 days');
equal(badge('q4-estimated', today(2027, 1, 15)).text, 'Today');
equal(badge('q4-estimated', today(2027, 1, 16)).text, 'Passed');
equal(badge('wage-statements', today(2027, 1, 30)).text, '2 days');
equal(badge('wage-statements', today(2027, 1, 31)).text, '1 day'); // Sunday rolls to Monday
equal(badge('wage-statements', today(2027, 2, 1)).text, 'Today');
equal(badge('wage-statements', today(2027, 2, 2)).text, 'Passed');
equal(badge('nonprofit-extension', today(2026, 11, 15)).text, '1 day');
equal(badge('nonprofit-extension', today(2026, 11, 16)).text, 'Today');
equal(badge('individual-return', today(2027, 4, 15)).text, 'Today'); // Emancipation Day is April 16
equal(badge('individual-return', today(2027, 4, 16)).text, 'Passed');
equal(badge('partnership-return', today(2027, 3, 13)).text, '2 days'); // DST spring transition
equal(badge('nonprofit-extension', today(2026, 10, 31)).text, '16 days'); // DST fall transition
equal(badgeFor('2027-06-15', today(2027, 6, 8)).style, 'urgent');
equal(badgeFor('2027-06-15', today(2027, 6, 7)).style, 'soon');
equal(badgeFor('2027-06-15', today(2027, 5, 16)).style, 'soon');
equal(badgeFor('2027-06-15', today(2027, 5, 15)).style, 'warning');

const expectedDates = {
  'individual-extension': '2026-10-15', 'corporation-extension': '2026-10-15',
  'fbar-extension': '2026-10-15', 'nonprofit-extension': '2026-11-16',
  'q4-estimated': '2027-01-15', 'wage-statements': '2027-02-01',
  'partnership-return': '2027-03-15', 'individual-return': '2027-04-15',
  'q1-estimated': '2027-04-15', 'corporation-trust-return': '2027-04-15',
  'q2-estimated': '2027-06-15'
};
equal(Object.fromEntries(Object.entries(deadlines).map(([id, item]) => [id, item.date])), expectedDates);

// Every badge and visible date in both pages is wired to the same catalog.
for (const [file, count] of [['index.html', 6], ['deadlines.html', 11]]) {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const ids = [...html.matchAll(/data-deadline="([^"]+)"/g)].map(match => match[1]);
  equal(ids.length, count);
  equal(new Set(ids).size, count);
  equal((html.match(/class="deadline-badge"/g) || []).length, count);
  equal(html.includes('<script src="js/deadlines.js"></script>'), true);
  equal(/deadline-badge[^>]*>\d+ (days|weeks|months)</.test(html), false);
  ids.forEach(id => equal(Boolean(deadlines[id]), true));
}

// Exercise actual rendering, including replacing old urgency classes and date attributes.
function node() {
  return { textContent: '', className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
}
function card(id) {
  const nodes = Object.fromEntries(['.deadline-badge', '.deadline-date', '.fdl-day', '.fdl-month', '.fdl-date'].map(s => [s, node()]));
  return { dataset: { deadline: id }, nodes, querySelector(s) { return nodes[s]; } };
}
const cards = Object.keys(deadlines).map(card);
const doc = { querySelectorAll() { return cards; } };
renderDeadlines(doc, today(2027, 2, 1));
equal(cards.find(c => c.dataset.deadline === 'wage-statements').nodes['.deadline-date'].textContent, 'February 1, 2027');
equal(cards.find(c => c.dataset.deadline === 'wage-statements').nodes['.fdl-day'].textContent, '1');
equal(cards.find(c => c.dataset.deadline === 'wage-statements').nodes['.fdl-month'].textContent, 'Feb');
equal(cards[0].nodes['.deadline-badge'].className, 'deadline-badge');
equal(cards[0].nodes['.deadline-badge'].textContent, 'Passed');
equal(cards[0].nodes['.fdl-date'].attrs['aria-label'], 'October 15, 2026');
renderDeadlines(doc, today(2026, 10, 15));
equal(cards[0].nodes['.deadline-badge'].textContent, 'Today');
equal(cards[0].nodes['.deadline-badge'].className, 'deadline-badge urgent');

// Browser entry point refreshes at local midnight and on returning to a suspended tab.
const events = {}, timers = [];
const browserDoc = { ...doc, addEventListener(name, fn) { events[name] = fn; } };
const context = vm.createContext({
  document: browserDoc, Date, setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; },
  clearTimeout() {}
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/deadlines.js'), 'utf8'), context);
events.DOMContentLoaded();
equal(timers.length, 1);
equal(timers[0].delay > 0 && timers[0].delay <= 86401000, true);
timers[0].fn();
equal(timers.length, 2);
events.visibilitychange();
equal(timers.length, 3);
console.log(`PASS: ${checks} deadline assertions (${process.env.TZ || 'system timezone'})`);
