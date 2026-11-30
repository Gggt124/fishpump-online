/** A getByText matcher for text that Phrases split into spans: the deepest element whose whole text is `text`. */
export const phrase = (text: string) => (_content: string, el: Element | null): boolean =>
  el !== null && el.textContent === text && ![...el.children].some((c) => c.textContent === text)
