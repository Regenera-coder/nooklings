import { button, el } from './dom';

export interface Choice {
  value: string;
  label: string;
  /** Small words under the label. */
  note?: string;
  art?: string | null;
}

/**
 * A choice button that opens a card of pictures to choose from, in place of the phone's own grey dropdown.
 * The card sits over the game until something is chosen, so nothing redraws underneath the player's finger.
 */
export function choiceButton(o: { title: string; value: string; choices: Choice[]; pick: (value: string) => void; cls?: string }): HTMLButtonElement {
  const now = o.choices.find((c) => c.value === o.value) ?? o.choices[0];
  const b = el('button', `choice ${o.cls ?? ''}`);
  if (now?.art) b.append(face(now.art));
  b.append(el('span', 'choice-name', now?.label ?? ''), el('i', 'chev'));
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-label', `${o.title}: ${now?.label ?? ''}`);
  b.addEventListener('click', () => openChoices(o));
  return b;
}

function face(src: string): HTMLImageElement {
  const img = el('img');
  img.src = src;
  img.alt = '';
  return img;
}

function openChoices(o: { title: string; value: string; choices: Choice[]; pick: (value: string) => void }): void {
  const box = el('div', 'confirm');
  const card = el('div', 'confirm-card choices');
  const head = el('div', 'choices-h');
  head.append(el('h3', '', o.title), button('Close', 'btn small', () => box.remove()));
  const list = el('div', 'choices-list');
  for (const c of o.choices) {
    const b = el('button', `choice-card${c.value === o.value ? ' on' : ''}`);
    if (c.art) b.append(face(c.art));
    else b.append(el('span', 'choice-none'));
    b.append(el('b', '', c.label));
    if (c.note) b.append(el('span', '', c.note));
    b.setAttribute('aria-pressed', String(c.value === o.value));
    b.addEventListener('click', () => {
      box.remove();
      if (c.value !== o.value) o.pick(c.value);
    });
    list.append(b);
  }
  card.append(head, list);
  box.append(card);
  box.addEventListener('click', (e) => { if (e.target === box) box.remove(); });
  document.getElementById('stage-wrap')!.append(box);
}
