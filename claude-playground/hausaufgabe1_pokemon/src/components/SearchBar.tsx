import { useEffect, useState } from 'react'

interface SearchBarProps {
  onSearch: (query: string) => void
  delayMs?: number
}

export function SearchBar({ onSearch, delayMs = 300 }: SearchBarProps) {
  const [value, setValue] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => onSearch(value.trim().toLowerCase()), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs, onSearch])

  return (
    <label className="block">
      <span className="sr-only">Пошук за ім'ям</span>
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Пошук за ім'ям, наприклад pikachu"
        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base shadow-sm outline-none placeholder:text-slate-400 focus:border-red-400 focus:ring-2 focus:ring-red-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-red-900"
      />
    </label>
  )
}
