// Content regression checks, not a tax computation engine.
// Authorities for these editorial expectations are in the PR body.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.env.SITE_ROOT || path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const business = read('topics/business.html');
const individual = read('topics/form-1040.html');
const obbba = read('topics/obbba.html');
const section = (html, id) => {
  const start = html.indexOf(`<div class="accordion" id="${id}">`);
  assert.ok(start >= 0, `missing section ${id}`);
  const end = html.indexOf('<div class="accordion" id=', start + 1);
  return html.slice(start, end < 0 ? html.indexOf('</main>', start) : end);
};
const text = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');

test('QBI is permanent; correct year-specific information-return thresholds', () => {
  assert.match(section(business, 'qbi'), /made the QBI deduction permanent/);
  assert.doesNotMatch(section(business, 'qbi'), /currently set to expire/);
  const reporting = text(section(business, '1099'));
  for (const expected of ['$600 or more in 2025', '$2,000 or more in 2026',
    'February 1, 2027', 'more than $20,000 AND more than 200 transactions',
    'Payment-card transactions have no federal minimum', 'regardless of the payment amount']) {
    assert.ok(reporting.includes(expected), expected);
  }
  assert.doesNotMatch(section(business, 'gig-economy'), /1099-NEC if over \$600|All gig income flows/);
  assert.match(section(business, 'gig-economy'), /Schedule E/);
});

test('business dates and employee deduction disallowance reflect enacted rules', () => {
  assert.match(section(business, 'estimated-payments'), /June 15, 2026/);
  assert.doesNotMatch(business, /June 16, 2026/);
  assert.match(section(business, 'estimated-payments'), /\$75,000 if MFS/);
  assert.match(section(business, 'home-office'), /made the disallowance .* permanent/);
});

test('additional standard deduction, CTC, EITC and student interest figures', () => {
  for (const amount of ['$2,000', '$1,600', '$2,050', '$1,650']) {
    assert.ok(section(individual, 'standard-deduction').includes(amount), amount);
  }
  const child = text(section(individual, 'child-tax-credit'));
  assert.ok(child.includes('2025 and 2026'));
  assert.ok(child.includes('$2,200 per qualifying child'));
  assert.ok(child.includes('$1,700 is refundable in 2025 and 2026'));
  assert.ok(child.includes('at least one spouse'));
  assert.ok(child.includes('or fraction thereof'));
  for (const amount of ['$649', '$4,328', '$7,152', '$8,046', '$11,950 or less']) {
    assert.ok(section(individual, 'eitc').includes(amount), amount);
  }
  for (const range of ['$85,000–$100,000', '$170,000–$200,000', '$175,000–$205,000']) {
    assert.ok(section(individual, 'student-loan').includes(range), range);
  }
  assert.match(section(individual, 'amt'), /\$239,100/);
  assert.match(section(individual, 'amt'), /\$119,550 MFS/);
});

test('529 expansion, care credit and PTC distinguish 2025 from 2026', () => {
  const education = text(section(individual, '529-plan'));
  assert.ok(education.includes('$10,000 for 2025 and $20,000 for 2026'));
  assert.ok(education.includes('after July 4, 2025'));
  assert.ok(education.includes('preceding 5 years'));
  const care = text(section(individual, 'dependent-care'));
  assert.ok(care.includes('20%–35% for 2025'));
  assert.ok(care.includes('20%–50% beginning in 2026'));
  const ptc = text(section(individual, 'premium-tax-credit'));
  assert.ok(ptc.includes('expansion ended after 2025'));
  assert.ok(ptc.includes('Beginning in 2026, there is no repayment cap'));
});

test('personal disaster loss rules include the new qualified State category', () => {
  assert.match(section(individual, 'itemize'), /beginning in 2026, qualifying State declared disasters/);
  const deductions = text(section(individual, 'schedule-a'));
  assert.ok(deductions.includes('governor’s declaration alone is not sufficient'));
  assert.ok(deductions.includes('and Treasury'));
  assert.ok(deductions.includes('personal casualty gains'));
});

test('retirement attribution, RMD birth cohorts and business effective dates', () => {
  const retirement = text(section(obbba, 'retirement'));
  assert.ok(retirement.includes('SECURE 2.0 (2022), not the OBBBA'));
  assert.ok(retirement.includes('amounts below are for 2025'));
  for (const html of [retirement, text(section(individual, 'retirement-distributions'))]) {
    assert.ok(html.includes('1951–1959'));
    assert.ok(html.includes('1960 or later'));
  }
  const businessChanges = text(section(obbba, 'business'));
  assert.ok(businessChanges.includes('acquired and placed in service after January 19, 2025'));
  assert.equal((businessChanges.match(/tax years beginning after 2024/g) || []).length, 2);
});

test('expired energy credits are not presented as a purchasing opportunity', () => {
  const energy = text(section(obbba, 'energy-credits'));
  assert.ok(energy.includes('acquired after September 30, 2025'));
  assert.ok(energy.includes('written binding contract and payment'));
  assert.ok(energy.includes('expenditures made after December 31, 2025'));
  assert.ok(energy.includes('placed in service after December 31, 2025'));
  assert.ok(energy.includes('not a deposit or prepayment'));
  assert.ok(energy.includes('deadlines have passed'));
  assert.ok(energy.includes('carryforwards'));
  assert.doesNotMatch(section(obbba, 'planning'), /act quickly/);
});

const context = vm.createContext({
  document: { addEventListener() {} },
  console,
});
vm.runInContext(read('js/search-data.js') + '\n' + read('js/main.js'), context);
test('real page initializer opens existing numeric-leading accordion IDs', () => {
  for (const id of ['1099', '529-plan', 'child-tax-credit']) {
    let initialize;
    const opened = [];
    const parts = {
      '.accordion-btn': { classList: { add: value => opened.push('button:' + value) } },
      '.accordion-body': { classList: { add: value => opened.push('body:' + value) } },
    };
    const accordion = {
      classList: { contains: value => value === 'accordion' },
      querySelector: selector => parts[selector],
      scrollIntoView() { opened.push('scrolled'); },
    };
    const browserContext = vm.createContext({
      window: { location: { hash: '#' + id } },
      document: {
        addEventListener(event, fn) { if (event === 'DOMContentLoaded') initialize = fn; },
        querySelectorAll() { return []; },
        querySelector() { throw new Error('Do not interpret an HTML ID as CSS'); },
        getElementById(key) { return key === id ? accordion : null; },
      },
      setTimeout(fn) { fn(); },
    });
    vm.runInContext(read('js/main.js'), browserContext);
    initialize();
    assert.deepEqual(opened, ['button:open', 'body:open', 'scrolled'], id);
  }
});
test('all search destinations resolve, and updated figures use the real search function', () => {
  for (const category of context.SEARCH_DATA) {
    for (const topic of category.topics) {
      const [file, id] = topic.url.split('#');
      assert.ok(read(file).includes(`id="${id}"`), topic.url);
    }
  }
  for (const [query, url] of [
    ['$2,200', 'topics/form-1040.html#child-tax-credit'],
    ['$2200', 'topics/form-1040.html#child-tax-credit'],
    ['$2,000', 'topics/business.html#1099'],
    ['200 transactions', 'topics/business.html#1099'],
    ['$20,000', 'topics/form-1040.html#529-plan'],
    ['permanent', 'topics/business.html#qbi'],
    ['70 cents', 'topics/business.html#mileage-rate'],
    ['September 30 2025', 'topics/obbba.html#energy-credits'],
  ]) {
    assert.ok(context.runSearch(query.toLowerCase()).some(result => result.url === url), query);
  }
  assert.ok(!context.runSearch('$2000').some(result => result.url.endsWith('#child-tax-credit')));
});
