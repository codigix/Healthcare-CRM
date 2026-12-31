/** Back to the previous page of this site, or to `fallback` when there is none (page opened in a new tab or from another site). */
export function goBack(router: { back(): void; push(href: string): void }, fallback: string) {
  // canGoBack knows only this site's pages; browsers without it get the plain history length
  const nav = (window as unknown as { navigation?: { canGoBack: boolean } }).navigation;
  if (nav ? nav.canGoBack : window.history.length > 1) router.back(); else router.push(fallback);
}
