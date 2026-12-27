/** Create an element: node('a', { class: 'x', href: '…' }, 'text', childNode, …). */
export function node(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.filter((child) => child !== null && child !== undefined));
  return el;
}

/** Attributes for a link that opens in a new tab. */
export const external = { target: '_blank', rel: 'noopener noreferrer' };
