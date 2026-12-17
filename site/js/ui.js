// Ortak arayüz yardımcıları
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Basit Markdown: paragraf, **kalın**, *italik*, - liste.
export function md(text = '') {
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
  return String(text).split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    // Tablo: | a | b | satırları, ikinci satır |---|---|
    if (lines.length >= 2 && lines.every((l) => /^\s*\|.*\|\s*$/.test(l)) && /^\s*\|[\s:-]+(\|[\s:-]+)*\|\s*$/.test(lines[1])) {
      const cells = (l) => l.trim().slice(1, -1).split('|').map((c) => inline(c.trim()));
      const [head, , ...rows] = lines;
      return `<table class="practice-table"><thead><tr>${cells(head).map((c) => `<th>${c}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    if (lines.every((l) => /^\s*[-*] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}

export const mdEl = (text, tag = 'div', cls) => el(tag, { class: cls, html: md(text) });

// Tek satırlık metin: saran <p> olmadan
export const inlineMd = (text = '') => md(text).replace(/^<p>|<\/p>$/g, '');

// Uzun tek paragrafı, metne dokunmadan cümle sınırlarından kısa paragraflara böler
export function prose(text = '', target = 240) {
  if (/\n|\*|\|/.test(text) || text.length < target * 1.5) return mdEl(text);
  const parts = [];
  let cur = '';
  for (const s of text.split(/(?<=[.!?”])\s+(?=[A-ZÇĞİÖŞÜ0-9“])/)) {
    cur = cur ? `${cur} ${s}` : s;
    if (cur.length >= target) { parts.push(cur); cur = ''; }
  }
  if (cur) { if (cur.length < 80 && parts.length) parts[parts.length - 1] += ` ${cur}`; else parts.push(cur); }
  return mdEl(parts.join('\n\n'));
}

// TMMi / TAMAR referans listesi
export function refList(refs = []) {
  return el('ul', { class: 'refs' }, refs.map((r) => el('li', {}, formatRef(r))));
}
export function formatRef(r) {
  if (r.source === 'TAMAR-R1.3') return `TAMAR R1.3, ${r.section ? r.section + ', ' : ''}s.${r.page}`;
  return `TMMi v2.0, ${[r.processArea, r.goal, r.practice].filter(Boolean).join(', ')}, s.${r.page}`;
}

export const RATING_LABELS = { N: 'Not Achieved', P: 'Partially Achieved', L: 'Largely Achieved', F: 'Fully Achieved', NA: 'Not Applicable', NR: 'Not Rated' };
