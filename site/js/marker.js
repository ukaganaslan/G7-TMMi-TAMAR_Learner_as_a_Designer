// Fosforlu kalem: kanıt metninde cümle işaretleme. İsteğe bağlı bir okuma aracıdır, puana girmez.
// Metne dokunmaz: cümleleri yalnızca <span> ile sarar, işaretli cümlelerin sıra numarasını saklar.
import { el } from './ui.js';
import { penSvg } from './pixel.js';

const BREAK = /(?<=[.!?][”"’)]?)\s+(?=[A-ZÇĞİÖŞÜ0-9“"])/g;

function splitSentences(root) {
  let count = 0;
  const blocks = [...root.querySelectorAll('p, li, td, .bubble > span')].filter((b) => !b.querySelector('p, li, td'));
  for (const block of blocks) {
    const cuts = [...block.textContent.matchAll(BREAK)].map((m) => m.index + m[0].length);
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let pos = 0;
    for (const node of nodes) {
      const start = pos, text = node.data, parts = [];
      pos += text.length;
      const edges = [start, ...cuts.filter((c) => c > start && c < pos), pos];
      for (let i = 0; i + 1 < edges.length; i++)
        parts.push(el('span', { class: 'sentence', 'data-s': count + cuts.filter((c) => c <= edges[i]).length }, text.slice(edges[i] - start, edges[i + 1] - start)));
      node.replaceWith(...parts);
    }
    count += cuts.length + 1;
  }
}

// body: kanıt gövdesi, marks: işaretli cümle numaraları, onChange(marks): saklama
export function markerTool(body, marks, onChange) {
  splitSentences(body);
  const spans = [...body.querySelectorAll('.sentence')];
  const on = new Set(marks);
  let pen = false, picked = [];
  const count = el('span', { class: 'mark-count', role: 'status' });
  const label = el('span', {});
  const button = el('button', { type: 'button', class: 'put pen', 'aria-pressed': 'false' }, el('span', { class: 'pen-icon', html: penSvg() }), label);
  const hint = el('span', { class: 'pen-hint' });

  const draw = () => {
    body.classList.toggle('pen-on', pen);
    const first = new Set();
    for (const s of spans) {
      const id = Number(s.dataset.s), marked = on.has(id);
      s.classList.toggle('marked', marked);
      // Kalem eldeyken her cümle klavyeyle de seçilebilir
      if (pen && !first.has(id)) { s.tabIndex = 0; s.setAttribute('role', 'button'); s.setAttribute('aria-pressed', String(marked)); }
      else { s.removeAttribute('tabindex'); s.removeAttribute('role'); s.removeAttribute('aria-pressed'); }
      first.add(id);
    }
    button.setAttribute('aria-pressed', String(pen));
    label.textContent = picked.length ? 'Seçileni işaretle' : pen ? 'Kalemi bırak' : 'Kalemi al';
    hint.textContent = pen ? 'İşaretlemek için cümleye dokun; işareti kaldırmak için yeniden dokun.' : '';
    count.textContent = on.size ? `${on.size} cümle işaretli` : '';
  };
  const toggle = (ids) => {
    const add = ids.some((id) => !on.has(id));
    ids.forEach((id) => (add ? on.add(id) : on.delete(id)));
    onChange([...on].sort((a, b) => a - b));
  };
  const selection = () => {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) return [];
    const range = sel.getRangeAt(0);
    if (!range.intersectsNode(body)) return [];
    const inside = spans.filter((s) => {
      const r = document.createRange(); r.selectNodeContents(s);
      return range.compareBoundaryPoints(Range.START_TO_END, r) > 0 && range.compareBoundaryPoints(Range.END_TO_START, r) < 0;
    });
    return [...new Set(inside.map((s) => Number(s.dataset.s)))];
  };
  const markPicked = () => { toggle(picked); picked = []; document.getSelection().removeAllRanges(); draw(); };

  const watch = () => {
    if (!body.isConnected) { document.removeEventListener('selectionchange', watch); return; }
    picked = selection();
    draw();
  };
  document.addEventListener('selectionchange', watch);
  button.addEventListener('pointerdown', (e) => e.preventDefault()); // seçim düğmeye basınca kaybolmasın
  button.addEventListener('click', () => { if (picked.length) markPicked(); else { pen = !pen; draw(); } });
  body.addEventListener('click', (e) => {
    if (!pen) return;
    const s = e.target.closest('.sentence');
    picked = selection();
    if (picked.length) markPicked(); else if (s) { toggle([Number(s.dataset.s)]); draw(); }
  });
  body.addEventListener('keydown', (e) => {
    if (!pen || !e.target.matches('.sentence') || !['Enter', ' '].includes(e.key)) return;
    e.preventDefault(); toggle([Number(e.target.dataset.s)]); draw();
  });
  draw();
  return el('div', { class: 'marker' }, button, count, hint);
}
