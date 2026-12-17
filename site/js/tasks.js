// Görev türleri. Her bileşen: render(task, ctx, onChange) → { node, value(), missing() }
// missing(): mühür için eksik olan adımı söyler, eksik yoksa boş metin
// ve evaluate(task, value) → { correct: true|false|null, ratio?, detail? }
import { el, mdEl, RATING_LABELS } from './ui.js';
import { goalNeedsRationale } from './rating.js';
import { art, fly, play } from './office.js';
import { ratingSvg } from './pixel.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const asSet = (a) => [...(Array.isArray(a) ? a : [a])].sort();
const matches = (task, answer) => {
  const pool = [task.expert.answer, ...(task.expert.acceptable || [])];
  return pool.some((x) => same(asSet(x), asSet(answer)));
};

const MIN_RATIONALE = 15;
const rationaleMissing = (state, min = MIN_RATIONALE) => {
  const left = min - (state.rationale || '').trim().length;
  return left > 0 ? `Gerekçeni yaz (en az ${min} karakter)` : '';
};

function rationaleBox(task, state, onChange, required) {
  const id = `rat-${task.id}`;
  const box = el('textarea', { id, placeholder: 'Kararını hangi kanıta ve TMMi ifadesine dayandırıyorsun?',
    oninput: (e) => { state.rationale = e.target.value; onChange(); } });
  return el('div', { class: 'rationale' }, el('label', { class: 'field', for: id }, required ? 'Gerekçe (zorunlu)' : 'Gerekçe (isteğe bağlı)'), box);
}

function ratingButtons(scale, state, onChange) {
  const wrap = el('div', { class: 'ratings', role: 'group', 'aria-label': 'Derece seç' });
  for (const r of scale) {
    const b = el('button', { type: 'button', class: `rating r-${r}`, 'aria-pressed': 'false',
      onclick: () => { state.rating = r; wrap.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onChange(); } },
      el('span', { class: 'rating-face' }, el('span', { class: 'rating-ring', 'aria-hidden': 'true', html: ratingSvg(r) }), el('b', {}, r)), el('small', {}, RATING_LABELS[r]));
    wrap.append(b);
  }
  return wrap;
}

const types = {
  // N/P/L/F(/NA/NR) seçimi
  rate: {
    render(task, ctx, onChange) {
      const s = {};
      const scale = task.interaction.scale || ['N', 'P', 'L', 'F'];
      const node = el('div', {}, ratingButtons(scale, s, onChange),
        rationaleBox(task, s, onChange, task.interaction.requireRationale));
      return { node, value: () => ({ answer: s.rating, rationale: s.rationale }),
        missing: () => (!s.rating ? 'Bir derece seç' : task.interaction.requireRationale ? rationaleMissing(s) : '') };
    },
    evaluate: (task, v) => ({ correct: matches(task, v.answer) }),
  },

  // Pratik dereceleri verilmiş; hedef derecesi + gerekçe
  'goal-rate': {
    render(task, ctx, onChange) {
      const s = {};
      const pr = task.interaction.practiceRatings || {};
      const table = el('table', { class: 'practice-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Pratik'), Object.keys(pr).map((p) => el('th', {}, p)))),
        el('tbody', {}, el('tr', {}, el('th', {}, 'Ekibin derecesi'), Object.values(pr).map((r) => el('td', {}, el('span', { class: 'badge' }, r))))));
      const hint = el('p', { class: 'muted', hidden: true }, 'Hedefe en düşük pratikten yüksek bir derece veriyorsun: TAMAR bu durumda açık bir gerekçe ister.');
      const ratingsNode = ratingButtons(['N', 'P', 'L', 'F'], s, () => { hint.hidden = !goalNeedsRationale(s.rating, pr); onChange(); });
      const node = el('div', {}, table, ratingsNode, hint, rationaleBox(task, s, onChange, true));
      return { node, value: () => ({ answer: s.rating, rationale: s.rationale }),
        missing: () => (!s.rating ? 'Bir derece seç' : rationaleMissing(s)) };
    },
    evaluate: (task, v) => ({ correct: matches(task, v.answer) }),
  },

  // Tek / çok seçim
  choice: {
    render(task, ctx, onChange) {
      const multi = !!task.interaction.multiple;
      const picked = new Set();
      const s = {};
      const opts = el('div', { class: 'options', role: multi ? 'group' : 'radiogroup' },
        (task.interaction.options || []).map((o, i) => el('label', { class: 'option' },
          el('input', { type: multi ? 'checkbox' : 'radio', name: `opt-${task.id}`, value: o.id,
            onchange: (e) => { if (!multi) picked.clear(); e.target.checked ? picked.add(o.id) : picked.delete(o.id); onChange(); } }),
          el('span', { class: 'key', 'aria-hidden': 'true' }, 'ABCDEFGH'[i]), mdEl(o.label, 'span'))));
      const node = el('div', {}, opts, task.interaction.requireRationale ? rationaleBox(task, s, onChange, true) : null);
      return { node, value: () => ({ answer: multi ? [...picked] : [...picked][0], rationale: s.rationale }),
        missing: () => (!picked.size ? 'Bir seçenek işaretle' : task.interaction.requireRationale ? rationaleMissing(s) : '') };
    },
    evaluate: (task, v) => ({ correct: matches(task, v.answer) }),
  },

  // Sayısal hesap (örn. TAMAR Ek 1 örneklem formülü)
  calc: {
    render(task, ctx, onChange) {
      const s = {};
      const input = el('input', { type: 'number', id: `calc-${task.id}`, step: 'any', inputmode: 'decimal',
        oninput: (e) => { s.n = e.target.value === '' ? undefined : Number(e.target.value); onChange(); } });
      const node = el('div', {}, el('label', { class: 'field', for: `calc-${task.id}` }, task.interaction.label || 'Cevabın'), input,
        rationaleBox(task, s, onChange, false));
      return { node, value: () => ({ answer: s.n, rationale: s.rationale }), missing: () => (Number.isFinite(s.n) ? '' : 'Cevabını sayı olarak yaz') };
    },
    evaluate: (task, v) => ({ correct: Math.abs(v.answer - Number(task.expert.answer)) <= (task.interaction.tolerance ?? 0) }),
  },

  // Kanıt nesnelerini pratik klasörlerine atma: sürükle-bırak veya önce nesne, sonra klasör
  sort: {
    render(task, ctx, onChange) {
      const placed = {}; // evidenceId → targetId
      let selected = null;
      const cards = {}, tokens = {}, bins = {}, putButtons = [];
      const pool = el('div', { class: 'pool', role: 'group', 'aria-label': 'Yerleştirilecek kanıtlar' });
      const back = el('button', { type: 'button', class: 'put', hidden: true, onclick: () => place(selected, null) }, 'Seçili kanıtı klasörden çıkar');
      const select = (evId) => {
        selected = evId;
        for (const [id, t] of Object.entries(tokens)) { cards[id].classList.toggle('selected', id === evId); t.setAttribute('aria-pressed', String(id === evId)); }
        putButtons.forEach((b) => { b.disabled = !evId; });
        back.hidden = !(evId && placed[evId]);
      };
      const place = (evId, targetId, dragged = false) => {
        const card = cards[evId];
        if (!card) return;
        const from = card.querySelector('.art').getBoundingClientRect();
        if (targetId) placed[evId] = targetId; else delete placed[evId];
        (targetId ? bins[targetId].querySelector('.folder-front') : pool).append(card);
        select(null); tokens[evId].focus({ preventScroll: true }); onChange();
        if (targetId) {
          // Klasör aralanıp kanıtı yutar
          if (!dragged) fly(art(ctx.evidenceById[evId].kind), from, card.querySelector('.art').getBoundingClientRect(), { duration: 300 });
          play(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: dragged ? 80 : 240 });
          play(bins[targetId].querySelector('.folder-front'), [{ transform: 'translateY(12px)' }, { transform: 'translateY(12px)', offset: .55 }, { transform: 'none' }], { duration: 440, easing: 'steps(4)' });
        }
      };
      const dropZone = (node, targetId) => {
        node.addEventListener('dragover', (e) => { e.preventDefault(); node.classList.add('over'); });
        node.addEventListener('dragleave', (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove('over'); });
        node.addEventListener('drop', (e) => { e.preventDefault(); node.classList.remove('over'); place(e.dataTransfer.getData('text/plain'), targetId, true); });
        node.addEventListener('click', () => selected && place(selected, targetId));
      };
      for (const evId of task.evidence) {
        const ev = ctx.evidenceById[evId];
        const t = el('button', { type: 'button', class: 'token', draggable: 'true', 'aria-pressed': 'false', 'aria-label': `${evId}, ${ev?.title ?? ''}: yerleştirmek için seç`,
          onclick: (e) => { e.stopPropagation(); select(selected === evId ? null : evId); } },
        art(ev?.kind), el('span', { class: 'obj-text' }, el('strong', {}, evId), el('span', {}, ev?.title ?? '')));
        const read = el('button', { type: 'button', class: 'put read', 'data-ev': evId, 'aria-expanded': 'false', 'aria-label': `${evId} kanıtını oku`,
          onclick: (e) => { e.stopPropagation(); ctx.read(evId, t.querySelector('.art')); } }, 'Oku');
        cards[evId] = el('div', { class: 'token-card', draggable: 'true',
          ondragstart: (e) => { e.dataTransfer.setData('text/plain', evId); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(cards[evId], 40, 30); } }, t, read);
        tokens[evId] = t; pool.append(cards[evId]);
      }
      const grid = el('div', { class: 'sort-grid' }, task.interaction.targets.map((tg) => {
        const put = el('button', { type: 'button', class: 'put', disabled: true, 'aria-label': `Seçili kanıtı ${tg.label} klasörüne koy`,
          onclick: (e) => { e.stopPropagation(); place(selected, tg.id); } }, 'Buraya koy');
        putButtons.push(put);
        const bin = el('div', { class: 'folder', role: 'group', 'aria-label': `${tg.label} klasörü` }, el('div', { class: 'folder-front' }, el('div', { class: 'bin-head' }, el('h3', {}, tg.label), put)));
        bins[tg.id] = bin; dropZone(bin, tg.id); return bin;
      }));
      dropZone(pool, null);
      const node = el('div', {}, el('p', { class: 'muted' }, 'Kanıtı seç, sonra klasörüne koy. Sürükleyip bırakabilirsin de.'), pool, back, grid);
      return { node, value: () => ({ answer: { ...placed } }),
        missing: () => { const n = task.evidence.length - Object.keys(placed).length; return n ? `${n} kanıt daha yerleştir` : ''; } };
    },
    evaluate(task, v) {
      const exp = task.expert.answer;
      const right = Object.keys(exp).filter((k) => v.answer[k] === exp[k]).length;
      const n = Object.keys(exp).length;
      return { correct: right === n, ratio: right / n, detail: `${n} kanıttan ${right} tanesi doğru dosyada` };
    },
  },

  // Bütçe içinde iyileştirme seç (sıra önemliyse interaction.ordered = true)
  rank: {
    render(task, ctx, onChange) {
      const picked = [];
      const budget = task.interaction.budget;
      const cost = (ids) => ids.reduce((a, id) => a + (task.interaction.options.find((o) => o.id === id)?.cost || 0), 0);
      const status = el('p', { class: 'budget-text', role: 'status' });
      const blocks = el('div', { class: 'budget', 'aria-hidden': 'true' }, Array.from({ length: budget }, () => el('i')));
      const update = (notify = true, message = '') => {
        const used = cost(picked);
        [...blocks.children].forEach((b, i) => b.classList.toggle('used', i < used));
        status.textContent = message || `Bütçe: ${budget} birimden ${used} kullanıldı, ${budget - used} kaldı.`;
        status.classList.toggle('over', !!message);
        if (notify) onChange();
      };
      const s = {};
      const list = el('div', { class: 'options' }, task.interaction.options.map((o, i) => el('label', { class: 'option' },
        el('input', { type: 'checkbox', value: o.id, onchange: (e) => {
          if (e.target.checked) {
            if (cost([...picked, o.id]) > budget) { e.target.checked = false; update(false, 'Bu seçim bütçeyi aşıyor. Önce başka bir seçimi kaldır.'); return; }
            picked.push(o.id);
          } else picked.splice(picked.indexOf(o.id), 1);
          update();
        } }),
        el('span', { class: 'key', 'aria-hidden': 'true' }, 'ABCDEFGH'[i]), mdEl(o.label, 'span'), el('span', { class: 'cost' }, `Maliyet ${o.cost}`))));
      update(false);
      const node = el('div', {}, blocks, status, list, rationaleBox(task, s, onChange, true));
      return { node, value: () => ({ answer: [...picked], rationale: s.rationale }),
        missing: () => (!picked.length ? 'En az bir iyileştirme seç' : rationaleMissing(s)) };
    },
    evaluate(task, v) {
      const ok = task.interaction.ordered ? same(v.answer, task.expert.answer) : matches(task, v.answer);
      const hit = v.answer.filter((x) => task.expert.answer.includes(x)).length;
      return { correct: ok, ratio: hit / Math.max(task.expert.answer.length, v.answer.length), detail: `Uzmanın ${task.expert.answer.length} seçiminden ${hit} tanesiyle örtüşüyor` };
    },
  },

  // Serbest gerekçe; puanlanmaz, uzman gerekçesiyle karşılaştırılır
  rationale: {
    render(task, ctx, onChange) {
      const s = {};
      const node = rationaleBox(task, s, onChange, true);
      return { node, value: () => ({ answer: null, rationale: s.rationale }), missing: () => rationaleMissing(s, 30) };
    },
    evaluate: () => ({ correct: null, detail: 'Bu görev puanlanmaz: gerekçeni uzmanınkiyle karşılaştır.' }),
  },
};

export function getType(name) {
  const t = types[name];
  if (!t) throw new Error(`Bilinmeyen görev türü: ${name}`);
  return t;
}

// Öğrenenin cevabını okunur metne çevirir
export function describeAnswer(task, v, ctx) {
  const a = v.answer;
  switch (task.interaction.type) {
    case 'rate': case 'goal-rate': return a ? `${a} (${RATING_LABELS[a]})` : '—';
    case 'choice': return asSet(a ?? []).map((id) => task.interaction.options.find((o) => o.id === id)?.label ?? id).join(', ');
    case 'calc': return String(a);
    case 'sort': return Object.entries(a).map(([e, t]) => `${e} → ${task.interaction.targets.find((x) => x.id === t)?.label}`).join('\n');
    case 'rank': return a.map((id) => task.interaction.options.find((o) => o.id === id)?.label ?? id).join(' → ');
    default: return '';
  }
}
export function describeExpert(task) {
  return describeAnswer(task, { answer: task.expert.answer });
}

// Mührün ortasına sığan kısa karar
export function stampText(task, answer) {
  const i = task.interaction;
  switch (i.type) {
    case 'rate': case 'goal-rate': return answer ?? '';
    case 'calc': return Number(answer).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    case 'choice': {
      const ids = asSet(answer ?? []);
      if (ids.length !== 1) return String(ids.length);
      if (RATING_LABELS[ids[0]]) return ids[0];
      const n = i.options.findIndex((o) => o.id === ids[0]);
      const level = i.options[n]?.label.match(/^Level (\d)$/);
      return level ? `L${level[1]}` : 'ABCDEFGH'[n] ?? '';
    }
    case 'sort': { const e = Object.entries(task.expert.answer); return `${e.filter(([k, t]) => answer[k] === t).length}/${e.length}`; }
    case 'rank': return `${answer.filter((x) => task.expert.answer.includes(x)).length}/${task.expert.answer.length}`;
    default: return '';
  }
}
