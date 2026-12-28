// The header turns solid once the opening photo is gone.
new IntersectionObserver(([e]) => document.body.classList.toggle('past', !e.isIntersecting),
  {rootMargin: '-90px 0px 0px 0px'}).observe(document.querySelector('.opening>img'));
// The bar waits until the opening buttons are gone, and steps aside where a section has its own.
(() => {
  const buttons = document.querySelectorAll('.hero-actions, #booking, #ashland'), seen = new Set();
  const watch = new IntersectionObserver(entries => {
    for (const e of entries) seen[e.isIntersecting ? 'add' : 'delete'](e.target);
    document.body.classList.toggle('show-bar', !seen.size && scrollY > 200);
  }, {rootMargin: '-90px 0px 0px 0px'});
  buttons.forEach(b => watch.observe(b));
})();
// Loads Momence's schedule plugin (about 1 MB) only when someone gets near it.
(() => {
  const box = document.getElementById('schedule'), plugin = document.getElementById('momence-plugin-host-schedule');
  const loading = box.querySelector('.schedule-loading'), more = box.querySelector('.schedule-more');
  const failed = () => { if (!box.classList.contains('ready')) loading.textContent = 'The schedule didn’t load. Please use the Momence link below.'; };
  // The list grows as it loads. Keep the visitor where they are instead of following the text below it.
  const hold = on => { document.documentElement.style.overflowAnchor = on ? 'none' : ''; if (!on) grown.disconnect(); };
  // Someone who tapped a link to a section below (Studios, Ashland) should still land on it once the list has grown.
  let target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  for (const type of ['pointerdown', 'wheel', 'keydown']) addEventListener(type, () => { target = null; }, {passive: true});
  document.addEventListener('click', e => { const link = e.target.closest('a[href^="#"]'); if (link) target = document.getElementById(link.hash.slice(1)); });
  const grown = new ResizeObserver(() => {
    if (target && box.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING && !box.contains(target)) target.scrollIntoView({behavior: 'instant'});
  });
  const load = () => {
    hold(true); setTimeout(hold, 15000, false);
    grown.observe(box);
    const s = document.createElement('script');
    for (const [k, v] of Object.entries({host_id: 45417, lite_mode: true, hide_tags: true, show_substituted_teachers: true})) s.setAttribute(k, v);
    s.onerror = failed;
    s.src = 'https://momence.com/plugin/host-schedule/host-schedule.js';
    document.head.append(s);
    setTimeout(failed, 15000);
  };
  new MutationObserver(() => {
    const items = plugin.querySelectorAll('.momence-host_schedule-session_list-item').length;
    if (items || plugin.querySelector('.momence-host_schedule-session_list-no_results')) {
      if (!loading.hidden) setTimeout(hold, 1000, false);
      box.classList.add('ready'); loading.hidden = true;
    }
    more.hidden = items <= 5 || box.classList.contains('all');
  }).observe(plugin, {childList: true, subtree: true});
  more.addEventListener('click', () => { hold(true); setTimeout(hold, 1000, false); box.classList.add('all'); more.hidden = true; });
  new IntersectionObserver((entries, o) => { if (entries.some(e => e.isIntersecting)) { o.disconnect(); load(); } }, {rootMargin: '1200px'}).observe(box);
})();

// Opens Momence's own booking page in a panel. Payment details go straight to Momence, never through this site.
(() => {
  const panel = document.querySelector('.checkout'), out = panel.querySelector('a'), loading = panel.querySelector('.checkout-loading');
  document.getElementById('schedule').addEventListener('click', e => {
    const link = e.target.closest('#momence-plugin-host-schedule a[href^="https://momence.com/"], .found a');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || !panel.showModal) return;
    e.preventDefault();
    panel.querySelector('iframe')?.remove();
    const frame = document.createElement('iframe');
    frame.title = 'Momence booking'; frame.allow = 'payment'; frame.src = out.href = link.href;
    loading.hidden = false;
    frame.addEventListener('load', () => { loading.hidden = true; });
    panel.append(frame);
    document.documentElement.style.overflow = 'hidden';
    panel.showModal();
  });
  panel.querySelector('button').addEventListener('click', () => panel.close());
  out.addEventListener('click', () => setTimeout(() => panel.close()));
  panel.addEventListener('close', () => { if (panel.open) return; panel.querySelector('iframe')?.remove(); document.documentElement.style.overflow = ''; });
})();

// Finds upcoming open classes by type and time of day. Reads the same public schedule feed as Momence's plugin.
(() => {
  const TYPES = {intro: /intro/i, reformer: /^reformer pilates$/i, 50: /^reformer 50\+/i, advanced: /^advanced/i, glute: /glute/i,
    upper: /upper body/i, core: /core/i, jump: /jump ?board/i, private: /private/i};
  const zone = {timeZone: 'America/Los_Angeles'};
  const box = document.getElementById('schedule'), form = box.querySelector('.finder'), found = box.querySelector('.found');
  const note = found.querySelector('.found-note'), list = found.querySelector('ul'), more = found.querySelector('.found-more');
  const classes = [];
  let page = 0, done = false, loading, limit, run = 0;
  const loadPage = () => loading ??= (async () => {
    const q = new URLSearchParams([['sessionTypes[]', 'fitness'], ['fromDate', new Date().toISOString()], ['pageSize', 100], ['page', page]]);
    const r = await fetch('https://readonly-api.momence.com/host-plugins/host/45417/host-schedule/sessions?' + q);
    if (!r.ok) throw new Error('Momence answered ' + r.status);
    const {payload, pagination} = await r.json();
    classes.push(...payload); page++;
    done = !payload.length || page * 100 >= pagination.totalCount;
  })().finally(() => { loading = null; });
  const hour = c => +new Date(c.startsAt).toLocaleString('en-US', {...zone, hour: 'numeric', hourCycle: 'h23'});
  const inTime = {'': () => true, am: h => h < 12, pm: h => h >= 12 && h < 17, eve: h => h >= 17};
  const row = c => {
    const li = document.createElement('li'), text = document.createElement('div'), link = document.createElement('a');
    const add = (tag, value) => { const el = document.createElement(tag); el.textContent = value; text.append(el); };
    const start = new Date(c.startsAt), left = c.capacity - c.ticketsSold;
    add('strong', start.toLocaleString('en-US', {...zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}));
    add('span', c.sessionName.trim());
    add('small', [c.teacher?.trim().replace(/\s+/g, ' '), left > 0 && left <= 2 && (left === 1 ? '1 spot left' : left + ' spots left')].filter(Boolean).join(', '));
    link.className = 'button'; link.href = c.link + '?skipPreview=true'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = left > 0 ? 'Book now' : 'Join waitlist';
    link.setAttribute('aria-label', link.textContent + ': ' + [...text.children].map(e => e.textContent).filter(Boolean).join(', '));
    li.append(text, link);
    return li;
  };
  const show = async () => {
    const {type, time} = form.elements, me = ++run, active = !!(type.value || time.value);
    box.classList.toggle('finding', active); found.hidden = !active;
    if (!active) return;
    const wanted = c => !c.isCancelled && new Date(c.startsAt) > new Date() && (!type.value || TYPES[type.value].test(c.sessionName.trim())) && inTime[time.value](hour(c));
    const open = c => c.ticketsSold < c.capacity || (c.allowWaitlist && !c.waitlistFull);
    let any, hits;
    more.hidden = true;
    if (!classes.length) { list.replaceChildren(); note.textContent = 'Looking for classes…'; }
    try {
      for (;;) {
        any = classes.filter(wanted); hits = any.filter(open);
        if (hits.length > limit || done) break;
        await loadPage();
        if (me !== run) return;
      }
    } catch {
      if (me !== run) return;
      box.classList.remove('finding'); list.replaceChildren();
      note.textContent = 'The class search isn’t working right now. Please use the full schedule below.';
      return;
    }
    list.replaceChildren(...hits.slice(0, limit).map(row));
    more.hidden = hits.length <= limit;
    note.textContent = hits.length ? 'Next open classes' : any.length
      ? 'These classes are all full right now. Please call or email your studio.'
      : 'No upcoming classes match. Try another time, or call or email your studio.';
  };
  const start = () => { limit = 5; show(); };
  form.addEventListener('change', start);
  form.addEventListener('submit', e => e.preventDefault());
  more.addEventListener('click', () => { limit += 10; show(); });
  found.querySelector('.found-clear').addEventListener('click', () => { form.reset(); start(); form.elements.type.focus({preventScroll: true}); });
  document.addEventListener('click', e => {
    const link = e.target.closest('[data-find]');
    if (link) { form.elements.type.value = link.dataset.find; form.elements.time.value = ''; start(); }
  });
})();
