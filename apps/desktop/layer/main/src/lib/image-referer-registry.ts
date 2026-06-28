// ponytail: per-URL referer registry, upgrade to LRU if memory matters
const registry = new Map<string, string>()

export function setImageReferers(pairs: [string, string][]) {
  for (const [imageUrl, referer] of pairs) {
    registry.set(imageUrl, referer)
  }
}

export function clearImageReferers(urls: string[]) {
  for (const url of urls) {
    registry.delete(url)
  }
}

export function getImageReferer(url: string): string | undefined {
  return registry.get(url)
}
