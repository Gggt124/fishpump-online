/** A getByText matcher for text that Phrases split into spans: the deepest element whose whole text is `text`. */
export const phrase = (text: string | RegExp) => {
  const is = (s: string | null) => (s === null ? false : typeof text === 'string' ? s === text : text.test(s))
  return (_content: string, el: Element | null): boolean => el !== null && is(el.textContent) && ![...el.children].some((c) => is(c.textContent))
}
