// The teacher's page: where the class leaves tartar, what to teach next, and who could use help. It is made from the results students send as links (report.js).
// Everything stays in this browser. The limits that decide who needs help are first guesses and are meant to be corrected by somebody who teaches this.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), KEY = 'mirrorhand.class', N = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], word = n => N[n] || String(n), Cap = t => t[0].toUpperCase() + t.slice(1);
  const WHERE = ['between the teeth', 'behind the lower front teeth', 'on the back teeth', 'on the faces of the teeth'], SKILL = ['on sore gum', 'in the mirror', 'between the teeth'], LEVEL = ['Started', 'Getting the feel', 'Steady', 'Sure hand'];
  // what to practise when most of it stays on in one spot: the practice round that trains it, and how to say it
  const LESSON = [[2, 'cleaning between the teeth'], [1, 'working in the mirror, because that is how you see behind the front teeth'], [1, 'the back teeth, and working in the mirror to reach their inner side'], [-1, 'looking over every tooth once more before the visit is finished']];
  let all = [], example = false, gone = null; try { const q = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(q)) all = q.filter(s => s && Array.isArray(s.c) && s.c.length && Array.isArray(s.z) && Array.isArray(s.skills) && Array.isArray(s.own)); } catch (e) {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; } };
  const avg = a => a.reduce((x, v) => x + v, 0) / Math.max(1, a.length), many = (n, one, more) => n + ' ' + (n === 1 ? one : more), nameOf = s => s.name || 'No name yet';

  function look(s) {   // what one result says
    const c = s.c, last = avg(c.slice(-3)), stuck = c.length >= 4 && avg(c.slice(-2)) < 85 && avg(c.slice(-2)) <= Math.max(...c.slice(-5, -2)), heavy = s.g / s.m >= 3, late = s.timed > 0 && s.up / s.timed >= .5, left = s.z.reduce((a, b) => a + b, 0), top = s.z.indexOf(Math.max(...s.z)), best = s.skills.indexOf(Math.max(...s.skills));
    const group = s.n < 2 ? 2 : last < 70 || stuck ? 0 : 1, skill = s.skills[best] >= 2 ? LEVEL[s.skills[best]] + ' ' + SKILL[best] : '';
    const why = group === 2 ? 'One visit so far' : group === 0 ? heavy ? 'Touches the gum often' : late ? 'Runs out of time' : stuck ? 'No change in the last visits' : left ? 'Misses most ' + WHERE[top] : 'Still finding the way' : late ? 'Runs out of time' : heavy ? 'Touches the gum often' : skill || (c[c.length - 1] - c[0] >= 8 ? 'Getting better' : 'Keeps it clean');
    return { group, why, left, now: c[c.length - 1] };
  }
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  function line(c) { const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'svg'), put = (tag, o) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); g.appendChild(e); }, X = i => c.length > 1 ? 3 + i * 76 / (c.length - 1) : 79, Y = k => 31 - k / 100 * 28; g.setAttribute('viewBox', '0 0 84 34'); g.setAttribute('aria-hidden', 'true');
    put('path', { d: 'M3 31H80', stroke: 'rgba(18,48,47,.28)' }); if (c.length > 1) put('path', { d: 'M' + c.map((k, i) => X(i).toFixed(1) + ' ' + Y(k).toFixed(1)).join('L'), fill: 'none', stroke: '#12302f', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); put('circle', { cx: X(c.length - 1), cy: Y(c[c.length - 1]), r: 4.5, fill: '#12302f', stroke: '#d1e1de', 'stroke-width': 2 }); return g; }
  function row(s, open) {
    const q = look(s), li = el('li'), d = el('details'), sum = el('summary'), b = el('b', nameOf(s)); d.open = open === s.id; d.dataset.id = s.id; sum.append(b, el('span', q.why), line(s.c), el('em', q.now + '%')); d.append(sum);
    const more = el('div', undefined, 'more'), tried = s.skills.map((l, i) => l < 0 ? '' : LEVEL[l].toLowerCase() + ' ' + SKILL[i]).filter(Boolean), span = s.m === 1 ? 'in that visit' : s.n > s.m ? 'in the last ' + word(s.m) + ' visits' : 'in all visits';
    more.append(el('p', many(s.n, 'visit', 'visits') + ', ' + many(s.healthy, 'healthy mouth', 'healthy mouths') + '. Sent ' + new Date(s.at * 6e4).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + '.'));
    more.append(el('p', q.left ? 'Left on ' + span + ': ' + s.z.map((n, i) => n ? n + ' ' + WHERE[i] : '').filter(Boolean).join(', ') + '.' : 'Left nothing on ' + span + '.'));
    more.append(el('p', (s.g ? 'Touched the gum ' + (s.g === 1 ? 'once' : s.g + ' times') + '.' : 'Never touched the gum.') + (s.timed ? s.up ? ' The time ran out ' + (s.up === 1 ? 'once' : s.up + ' times') + '.' : ' The time never ran out.' : ' Plays without a clock.')));
    more.append(el('p', s.own[0] ? 'Picked the tools without hints in ' + many(s.own[0], 'visit', 'visits') + ': ' + s.own[2] + ' of ' + s.own[1] + ' fitted.' : 'Plays with hints for the tools.'));
    more.append(el('p', tried.length ? 'Practice: ' + tried.join(', ') + '.' : 'Has not tried a practice round yet.'));
    if (!example) { const lab = el('label', 'Name'), inp = el('input'); inp.type = 'text'; inp.maxLength = 30; inp.value = s.name; inp.autocomplete = 'off'; inp.addEventListener('input', () => { s.name = Report.clean(inp.value); b.textContent = nameOf(s); keep(); }); lab.append(inp);
      const out = el('button', 'Remove from the class'); out.type = 'button'; out.addEventListener('click', () => { gone = all.slice(); all = all.filter(x => x.id !== s.id); keep(); show(); news(nameOf(s) + ' is removed.', true); }); more.append(lab, out); }
    d.append(more); li.append(d); return li;
  }
  function news(text, undo) { $('news').hidden = !text; $('news').firstElementChild.textContent = text || ''; $('undo').hidden = !undo; if (!undo) gone = null; }
  function show(open) {
    const list = example ? EXAMPLE : all, n = list.length, z = [0, 0, 0, 0]; for (const s of list) s.z.forEach((k, i) => z[i] += k); const left = z.reduce((a, b) => a + b, 0), top = z.indexOf(Math.max(...z)), part = i => Math.round(100 * z[i] / Math.max(1, left));
    $('count').textContent = example ? 'Example, made-up students' : n ? many(n, 'student', 'students') : 'Mirror Hand'; $('start').hidden = n > 0; $('seen').hidden = !left; $('next').hidden = !n; $('clear').hidden = example || !n; $('sure').hidden = true; $('example').textContent = example ? all.length ? 'Back to my class' : 'Leave the example' : 'See an example class';
    for (const id of ['paste', 'add', 'pasteHow']) $(id).hidden = example; document.querySelector('#adding h2').hidden = example;
    $('finding').textContent = !n ? 'See what your class needs next.' : !left ? 'Nothing stays on. Clean work.' : (z[top] / left > .5 ? 'Most tartar stays on ' : 'Tartar stays on most often ') + WHERE[top] + '.';
    document.querySelectorAll('figure b').forEach(b => { const i = +b.dataset.at; b.textContent = part(i) + '%'; b.className = i === top ? 'top' : ''; b.hidden = !z[i]; });
    $('key').replaceChildren(...[0, 1, 2, 3].filter(i => z[i]).sort((a, b) => z[b] - z[a]).flatMap(i => [el('dt', part(i) + '%'), el('dd', WHERE[i])])); $('outOf').textContent = 'Of the ' + (left === 1 ? 'one lump' : left + ' lumps') + (n === 1 ? ' this student' : ' these ' + word(n) + ' students') + ' left on in their last visits.';
    if (n) { const [k, say] = left ? LESSON[top] : [-1, ''], not = k < 0 ? 0 : list.filter(s => s.skills[k] < 0).length;
      $('next').textContent = !left ? 'They are ready for harder patients.' : 'Good next lesson: ' + say + '.' + (k < 0 ? '' : n === 1 ? not ? ' The practice round for it is still new to them.' : '' : not === n ? ' Nobody has done the practice round for it yet.' : not ? ' ' + Cap(word(not)) + ' of the ' + word(n) + (not === 1 ? ' has' : ' have') + ' not done the practice round for it yet.' : ' Everyone has tried the practice round for it.'); }
    const groups = [[], [], []]; for (const s of list) groups[look(s).group].push(s); groups[0].sort((a, b) => look(a).now - look(b).now); groups[1].sort((a, b) => look(b).now - look(a).now);
    const heads = [groups[0].length === 1 ? 'This student could use your help' : 'These ' + word(groups[0].length) + ' could use your help', 'On their way', 'Just started'], out = []; groups.forEach((g, i) => { if (!g.length) return; const ul = el('ul'); ul.append(...g.map(s => row(s, open))); out.push(el('h2', heads[i]), ul); });
    if (n) out.push(el('p', 'How clean each visit was, from 0 to 100%. The number is the latest visit. Tap a student to see more.', 'fine')); $('list').replaceChildren(...out);
  }
  function add(found) {   // newer results replace older ones from the same phone; a name the teacher has typed stays
    let fresh = 0, renewed = 0, old = 0, one = null; for (const s of found) { if (!s) continue; const i = all.findIndex(x => x.id === s.id); if (i < 0) { all.push(s); fresh++; one = s; } else if (s.at > all[i].at) { all[i] = { ...s, name: all[i].name || s.name }; renewed++; one = all[i]; } else { old++; one = all[i]; } }
    const bad = found.filter(s => !s).length, kept = keep(); example = false; show(found.length === 1 && one && !one.name ? one.id : '');
    const said = [fresh === 1 && !renewed ? nameOf(one) + ' is in your class.' : fresh ? fresh + ' results added.' : '', renewed === 1 && !fresh ? nameOf(one) + ' has a newer result now.' : renewed ? renewed + ' results renewed.' : '', old && !fresh && !renewed ? old === 1 ? 'You already have this result from ' + nameOf(one) + '.' : 'You already have these results.' : '', bad ? (bad === 1 ? 'One link was' : bad + ' links were') + ' cut off or damaged. Ask for ' + (bad === 1 ? 'it' : 'them') + ' again.' : '', kept ? '' : 'This browser does not let the page keep anything, so the class is gone when you close it.'];
    news(said.filter(Boolean).join(' ')); return fresh + renewed + old; }
  $('add').addEventListener('click', () => { const found = Report.find($('paste').value); if (!found.length) { news($('paste').value.trim() ? 'There is no result in that text. Paste the whole link a student sent you.' : 'Paste a message from a student first.'); $('paste').focus(); return; } if (add(found)) $('paste').value = ''; scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  $('undo').addEventListener('click', () => { if (gone) { all = gone; keep(); } news(''); show(); });
  $('example').addEventListener('click', () => { example = !example; news(''); show(); scrollTo(0, 0); });
  $('clear').addEventListener('click', () => { $('sure').firstElementChild.textContent = 'Remove ' + (all.length === 1 ? nameOf(all[0]) : 'all ' + word(all.length) + ' students') + ' from this browser?'; $('sure').hidden = false; $('keepAll').focus(); });
  $('keepAll').addEventListener('click', () => { $('sure').hidden = true; }); $('dropAll').addEventListener('click', () => { gone = all.slice(); all = []; keep(); show(); news('Your class is empty now.', true); scrollTo(0, 0); });
  // a made-up class, packed the same way as a real result
  const made = (i, name, n, c, z, g, up, skills, healthy, own) => ({ own: own || [0, 0, 0], id: 'example' + i, name, at: Date.now() / 6e4, n, m: Math.min(12, n), c, z, g, up, timed: Math.min(12, n), skills, healthy });
  const EXAMPLE = [made(1, 'Tom', 5, [58, 52, 60, 57, 55], [9, 2, 4, 1], 19, 1, [0, -1, -1], 0), made(2, 'Aylin', 5, [60, 68, 74, 72, 73], [7, 1, 3, 0], 5, 1, [1, 0, -1], 0), made(3, 'Lina', 9, [62, 70, 74, 81, 86, 88, 91, 94], [3, 1, 1, 0], 4, 0, [1, 2, 1], 2, [4, 46, 41]), made(4, 'Marco', 6, [70, 74, 79, 82, 85, 90], [2, 1, 1, 0], 6, 0, [3, 1, 0], 1), made(5, 'Ben', 6, [66, 74, 78, 80, 84, 87], [4, 1, 2, 0], 3, 4, [1, -1, -1], 1), made(6, 'Nora', 1, [71], [3, 1, 2, 0], 2, 0, [-1, 0, -1], 0)];
  const fromLink = () => { if (!/^#r=/.test(location.hash)) return false; const found = Report.find(location.hash); history.replaceState(null, '', location.pathname); add(found.length ? found : [null]); return true; };   // the result leaves the address at once, so it is not in the history and a reload does not add it again
  addEventListener('hashchange', fromLink); if (/[?&]example\b/.test(location.search)) example = true; if (!fromLink()) show();
  window.mirrorClass = { get all() { return all; }, look, add, show };
})();
