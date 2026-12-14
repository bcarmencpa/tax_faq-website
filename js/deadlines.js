// Fixed calendar-year occurrences, not annually recurring reminders.
// Keep dates here so the home page and full calendar cannot drift apart.
// Sources: IRS Pub. 509 (2026/2027), Form W-2/1099-NEC instructions,
// exempt-organization due-date guidance, and IRS FBAR guidance.
(function () {
  'use strict';
  const deadlines = {
    'individual-extension': { date: '2026-10-15' },
    'corporation-extension': { date: '2026-10-15' },
    'fbar-extension': { date: '2026-10-15' },
    'nonprofit-extension': { date: '2026-11-16' }, // November 15 is Sunday.
    'q4-estimated': { date: '2027-01-15' },
    'wage-statements': { date: '2027-02-01' }, // January 31 is Sunday.
    'partnership-return': { date: '2027-03-15' },
    'individual-return': { date: '2027-04-15' }, // DC Emancipation Day is April 16 in 2027.
    'q1-estimated': { date: '2027-04-15' },
    'corporation-trust-return': { date: '2027-04-15' },
    'q2-estimated': { date: '2027-06-15' }
  };

  function parts(isoDate) { return isoDate.split('-').map(Number); }

  function badgeFor(isoDate, today = new Date()) {
    const [year, month, day] = parts(isoDate);
    // Compare civil days in the visitor's local calendar. UTC is only the
    // arithmetic scale: a daylight-saving transition must not add/remove a day.
    const days = Math.round((Date.UTC(year, month - 1, day) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    if (days < 0) return { text: 'Passed', style: '' };
    if (days === 0) return { text: 'Today', style: 'urgent' };
    return {
      text: days + (days === 1 ? ' day' : ' days'),
      style: days <= 7 ? 'urgent' : days <= 30 ? 'soon' : 'warning'
    };
  }

  function renderDeadlines(doc, today = new Date()) {
    doc.querySelectorAll('[data-deadline]').forEach(function (card) {
      const item = deadlines[card.dataset.deadline];
      if (!item) return;
      const [year, month, day] = parts(item.date);
      // Construct locally, not new Date('YYYY-MM-DD'), which parses as UTC.
      const date = new Date(year, month - 1, day);
      const label = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      const badge = card.querySelector('.deadline-badge');
      const state = badgeFor(item.date, today);
      badge.textContent = state.text;
      badge.className = 'deadline-badge' + (state.style ? ' ' + state.style : '');
      const summaryDate = card.querySelector('.deadline-date');
      if (summaryDate) summaryDate.textContent = label;
      const dayNode = card.querySelector('.fdl-day');
      const monthNode = card.querySelector('.fdl-month');
      const calendarDate = card.querySelector('.fdl-date');
      if (dayNode) dayNode.textContent = String(day);
      if (monthNode) monthNode.textContent = date.toLocaleDateString('en-US', { month: 'short' });
      if (calendarDate) calendarDate.setAttribute('aria-label', label);
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { deadlines, badgeFor, renderDeadlines };
  }
  if (typeof document !== 'undefined') {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      renderDeadlines(document, now);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 100);
    }
    document.addEventListener('DOMContentLoaded', refresh);
    document.addEventListener('visibilitychange', refresh);
  }
}());
