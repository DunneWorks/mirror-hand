// A student's result, small enough to travel inside a link. The game packs it, the class page unpacks it. It sits behind the # of the address, and a browser
// never sends that part to a server, so a result is only ever in the message the student sends and in the teacher's own browser.
// What is in it: a random number for the device (so a newer result replaces the older one), the name or initials the student typed, and counts. No dates of visits, no patients.
window.Report = (() => {
  const clean = t => String(t || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
  const to = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const from = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  // visits: the game's own book. skills: level 0 to 3 for the practice rounds, or -1 for one that was never tried. card: the five lines of the report card in percent, or -1
  function pack({ id, name, visits, skills, healthy, card }) {
    const last = visits.slice(-12), sum = f => last.reduce((a, v) => a + (f(v) || 0), 0);
    return to(JSON.stringify([1, id, clean(name), Math.round(Date.now() / 60000), visits.length, last.length, visits.slice(-8).map(v => v.c),
      [0, 1, 2, 3].map(i => sum(v => (v.z || [])[i])), sum(v => v.g), sum(v => v.s != null && v.up ? 1 : 0), sum(v => v.s != null ? 1 : 0), skills, healthy, [sum(v => v.o), sum(v => v.o ? v.pk : 0), sum(v => v.o ? v.ft : 0)], card || []]));
  }
  // whatever arrives here was typed, copied or changed by somebody, so every value is checked and cut to size before it is used
  function read(code) {
    try { const q = JSON.parse(from(code)), n = (v, hi, lo) => { if (typeof v !== 'number' || !isFinite(v)) throw 0; return Math.max(lo || 0, Math.min(hi, Math.round(v))); };
      if (!Array.isArray(q) || q[0] !== 1 || !/^[a-z0-9]{6,16}$/.test(q[1]) || !Array.isArray(q[6]) || !Array.isArray(q[7]) || !Array.isArray(q[11]) || !Array.isArray(q[13]) || q[13].length !== 3 || !q[6].length || q[6].length > 8 || q[7].length !== 4 || q[11].length < 3 || q[11].length > 5) return null;
      return { id: q[1], name: clean(q[2]), at: n(q[3], 1e8), n: n(q[4], 9999, 1), m: n(q[5], 12, 1), c: q[6].map(v => n(v, 100)), z: q[7].map(v => n(v, 999)), g: n(q[8], 999), up: n(q[9], 12), timed: n(q[10], 12), skills: q[11].map(v => n(v, 3, -1)), healthy: n(q[12], 8), own: q[13].map(v => n(v, 999)), card: Array.isArray(q[14]) && q[14].length === 5 ? q[14].map(v => n(v, 100, -1)) : null }; }
    catch (e) { return null; }
  }
  // every result in a text, so a whole chat or a stack of emails can be pasted at once
  const find = text => (String(text).match(/(?:#|%23)r=[A-Za-z0-9_-]+/gi) || []).map(s => read(s.replace(/^.*?r=/i, '')));
  return { pack, read, find, clean };
})();
