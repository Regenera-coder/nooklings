/**
 * Bring a page up to date without rebuilding it. Countdowns change every second; replacing the whole page each time sent
 * every scrolled list inside it back to the top (so a tap landed on the wrong button) and dropped keyboard focus.
 *
 * `next` is the freshly drawn page. Wherever it has the same shape as what is on screen, only the changed words, sizes
 * and pictures are copied over and the elements (with their click handlers) stay. Anything that differs in kind, such as
 * a timer that has turned into a button, is swapped in whole.
 *
 * Only for redraws where nothing but time has passed: handlers on kept elements still belong to the earlier drawing.
 */
export function refreshInPlace(shown: Element, next: Element): void {
  const a = [...shown.childNodes];
  const b = [...next.childNodes];
  if (a.length !== b.length) {
    shown.replaceChildren(...b);
    return;
  }
  a.forEach((was, i) => {
    const now = b[i]!;
    if (was.nodeType === Node.TEXT_NODE && now.nodeType === Node.TEXT_NODE) {
      if (was.nodeValue !== now.nodeValue) was.nodeValue = now.nodeValue;
      return;
    }
    if (!(was instanceof Element) || !(now instanceof Element) || !sameKind(was, now)) {
      (was as ChildNode).replaceWith(now);
      return;
    }
    copyAttributes(was, now);
    // A dropdown keeps the player's place; its choices only change when the game does.
    if (!(was instanceof HTMLSelectElement)) refreshInPlace(was, now);
  });
}

function sameKind(a: Element, b: Element): boolean {
  if (a.tagName !== b.tagName) return false;
  if (a instanceof HTMLButtonElement && b instanceof HTMLButtonElement) {
    // A button whose words or state changed does something else now, so it needs its new handler.
    // (A resting one, "Play in 12s", may count down in place: it has nothing to do yet.)
    return a.disabled === b.disabled && (a.disabled || a.textContent === b.textContent);
  }
  if (a instanceof HTMLSelectElement && b instanceof HTMLSelectElement) return a.innerHTML === b.innerHTML;
  return true;
}

function copyAttributes(to: Element, from: Element): void {
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
  for (const { name, value } of [...from.attributes]) if (to.getAttribute(name) !== value) to.setAttribute(name, value);
}
