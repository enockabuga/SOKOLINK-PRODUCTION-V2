const STORAGE_KEY = 'sokolink-recent-searches-v1'
const MAX_HISTORY = 8

export function useSearchHistory() {
  function read(): string[] {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      const values = saved ? JSON.parse(saved) : []
      return Array.isArray(values) ? values.filter((item): item is string => typeof item === 'string').slice(0, MAX_HISTORY) : []
    } catch {
      return []
    }
  }

  function save(query: string) {
    const normalized = query.trim()
    if (!normalized) return
    const next = [normalized, ...read().filter((item) => item.toLowerCase() !== normalized.toLowerCase())].slice(0, MAX_HISTORY)
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* Storage is optional. */ }
  }

  function remove(query: string) {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(read().filter((item) => item !== query))) } catch { /* Storage is optional. */ }
  }

  function clear() {
    try { window.localStorage.removeItem(STORAGE_KEY) } catch { /* Storage is optional. */ }
  }

  return { read, save, remove, clear }
}
