import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useDebounce } from '../../hooks/useDebounce'
import { useSearchHistory } from '../../hooks/useSearchHistory'
import { getAutocomplete, getEmptyAutocomplete } from '../../services/searchService'
import SearchDropdown from './SearchDropdown'

export default function SearchBar() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [historyVersion, setHistoryVersion] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const history = useSearchHistory()
  const debouncedQuery = useDebounce(query, 250)
  const { data, isFetching } = useQuery({
    queryKey: ['search-autocomplete', debouncedQuery],
    queryFn: () => debouncedQuery.trim() ? getAutocomplete(debouncedQuery) : getEmptyAutocomplete(),
    staleTime: 30_000,
  })

  useEffect(() => {
    function outside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [])

  function submit(term = query) {
    const value = term.trim()
    if (!value) {
      setOpen(false)
      navigate('/products')
      return
    }
    history.save(value)
    setHistoryVersion((valueNow) => valueNow + 1)
    setOpen(false)
    navigate(`/products?q=${encodeURIComponent(value)}`)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    submit()
  }

  function select(value: string) {
    if (value.startsWith('/')) {
      if (!value.includes('?q=')) history.save(query.trim())
      setOpen(false)
      navigate(value)
      return
    }
    setQuery(value)
    submit(value)
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      if (event.key === 'ArrowDown') setOpen(true)
      return
    }
    if (event.key === 'Escape') setOpen(false)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const count = itemRefs.current.filter(Boolean).length
      if (!count) return
      const next = event.key === 'ArrowDown'
        ? (activeIndex + 1) % count
        : (activeIndex <= 0 ? count - 1 : activeIndex - 1)
      setActiveIndex(next)
      itemRefs.current[next]?.scrollIntoView({ block: 'nearest' })
    }
    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      itemRefs.current[activeIndex]?.click()
    }
  }

  const results = data ?? { terms: [], products: [], categories: [], vendors: [] }
  void historyVersion
  const recent = history.read()

  return (
    <div className="search-wrap" ref={rootRef}>
      <form role="search" onSubmit={onSubmit} aria-label="Marketplace search">
        <i className="bi bi-search" />
        <input
          aria-label={t('nav.searchPlaceholder')}
          aria-expanded={open}
          aria-controls="marketplace-search-results"
          aria-autocomplete="list"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActiveIndex(-1); itemRefs.current = []; setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={keyDown}
          placeholder={t('nav.searchPlaceholder')}
          autoComplete="off"
        />
        {query && <button type="button" className="search-clear" onClick={() => { setQuery(''); setOpen(true); requestAnimationFrame(() => rootRef.current?.querySelector('input')?.focus()) }} aria-label="Clear search"><i className="bi bi-x-lg" /></button>}
        <button type="submit" className="search-submit" aria-label={t('nav.search')}><i className="bi bi-search search-submit-icon" aria-hidden="true" /><span className="search-submit-label">{t('nav.search')}</span></button>
      </form>
      {open && <div id="marketplace-search-results"><SearchDropdown query={query} results={results} history={recent} activeIndex={activeIndex} loading={isFetching} onSelect={select} onRemoveHistory={(term) => { history.remove(term); setHistoryVersion((value) => value + 1) }} onClearHistory={() => { history.clear(); setHistoryVersion((value) => value + 1) }} onClose={() => setOpen(false)} itemRefs={itemRefs} /></div>}
    </div>
  )
}
