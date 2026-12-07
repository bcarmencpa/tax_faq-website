// Dependency-free regression tests. Run: node tests/calculators.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const elements = {};
const context = {document: {
  addEventListener() {},
  getElementById(id) {
    return elements[id] ||= {value: '', innerHTML: '', classList: {add() {}}};
  }
}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(process.env.CALCULATOR_JS || 'js/main.js', 'utf8'), context);
function run(fn, values, result) {
  for (const [id, value] of Object.entries(values)) context.document.getElementById(id).value = String(value);
  context[fn]();
  return context.document.getElementById(result).innerHTML;
}
function money(html, label) {
  const match = html.match(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</span><span>\\$([\\d,]+)'));
  assert.ok(match, label + ' exists');
  return Number(match[1].replaceAll(',', ''));
}
// Independent IRS table anchors: upper taxable-income limit, tax at limit.
const anchors = {
  single: [[12400,1240],[50400,5800],[105700,17966],[201775,41024],[256225,58448],[640600,192979.25]],
  mfj: [[24800,2480],[100800,11600],[211400,35932],[403550,82048],[512450,116896],[768700,206583.5]],
  hoh: [[17700,1770],[67450,7740],[105700,16155],[201750,39207],[256200,56631],[640600,191171]],
  mfs: [[12400,1240],[50400,5800],[105700,17966],[201775,41024],[256225,58448],[384350,103291.75]]
};
const deductions = {single: 16100, mfj: 32200, hoh: 24150, mfs: 16100};
const rates = [.10,.12,.22,.24,.32,.35,.37];
let cases = 0;
for (const [status, points] of Object.entries(anchors)) {
  for (const income of [0, deductions[status]]) {
    assert.equal(money(run('calcTaxBrackets', {'bc-income': income, 'bc-status': status}, 'bc-result'), 'Total Federal Tax'), 0);
    cases++;
  }
  points.forEach(([limit, tax], i) => {
    for (const offset of [-1, 0, 1]) {
      const html = run('calcTaxBrackets', {'bc-income': limit + deductions[status] + offset, 'bc-status': status}, 'bc-result');
      assert.equal(money(html, 'Total Federal Tax'), Math.round(tax + offset * rates[offset > 0 ? i + 1 : i]));
      assert.match(html, /Estimated 2026/);
      cases++;
    }
  });
}
assert.equal(money(run('calcTaxBrackets', {'bc-income':100000,'bc-status':'single'},'bc-result'),'Total Federal Tax'),13170);
for (const [status, expected] of [['single',13170],['mfj',7640]]) {
  for (const [credit, result] of [[0,expected],[2200,expected-2200],[2700,expected-2700],[99999,0],[-100,expected]]) {
    const html = run('calcWithholding', {'wh-wages':100000,'wh-status':status,'wh-credits':credit}, 'wh-result');
    assert.equal(money(html,'Estimated annual withholding'),result);
    assert.equal(money(html,'Taxable income'),100000-deductions[status]);
    assert.equal(money(html,'Per biweekly paycheck'),Math.round(result/26));
    cases++;
  }
}
for (const profit of [0,75000,184499/.9235,184500/.9235,184501/.9235,250000]) {
  const html = run('calcSelfEmployment', {'se-profit':profit}, 'se-result');
  const net = profit*.9235;
  const ss = Math.min(net,184500)*.124;
  const medicare = net*.029;
  assert.equal(money(html,'Social Security (12.4%)'),Math.round(ss));
  assert.equal(money(html,'Medicare (2.9%)'),Math.round(medicare));
  assert.equal(money(html,'Total SE Tax'),Math.round(ss+medicare));
  assert.equal(money(html,'½ SE deduction (above-line)'),Math.round((ss+medicare)/2));
  cases++;
}
const html = fs.readFileSync('calculators.html','utf8');
assert.match(html,/2026 Federal Tax Bracket/);
assert.match(html,/2026 Social Security wage base: \$184,500/);
assert.match(html,/April 15, June 15, September 15, 2026, and January 15, 2027/);
assert.ok(!/wh-allowances|June 16, 2026|2025/.test(html));
console.log(`PASS: ${cases} calculator cases, all bracket boundaries and static year/date/UI checks`);
