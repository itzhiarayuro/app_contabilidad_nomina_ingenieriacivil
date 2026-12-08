import { Fragment, useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

export type Column<T> = { key: string; label: string; type?: 'text' | 'number' | 'date'; value?: (row: T) => string | number | null; render?: (row: T) => ReactNode; width?: number; sortable?: boolean }
export type RowGroup<T> = { key: (row: T) => string; label: (key: string, rows: T[]) => string; summary?: (key: string, rows: T[]) => ReactNode }
type Prefs = { hidden: string[]; order: string[]; widths: Record<string, number>; compact: boolean; scrollWidth?: number; scrollHeight?: number }
export default function WorkTable<T extends { id: string }>({ tableId, userId, rows, columns, selected, onSelect, group }: { tableId: string; userId: string; rows: T[]; columns: Column<T>[]; selected?: string[]; onSelect?: (ids: string[]) => void; group?: RowGroup<T> }) {
  const storageKey = `Gh_easy-table:${userId}:${tableId}`
  const defaults: Prefs = { hidden: [], order: [], widths: {}, compact: false }
  const [prefs, setPrefs] = useState<Prefs>(() => { try { return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey) ?? '{}') } } catch { return defaults } })
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [sort, setSort] = useState({ key: '', direction: 1 })
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(25)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(prefs)) }, [prefs, storageKey])
  const value = (row: T, column: Column<T>) => column.value ? column.value(row) : (row as Record<string, unknown>)[column.key] as string | number | null
  const options = (column: Column<T>) => [...new Set(rows.map(row => { const raw = value(row, column); return raw === null || raw === undefined ? '' : String(raw).trim() }).filter(Boolean))].slice(0, 10)
  const showOptions = (input: HTMLInputElement | null) => { input?.focus(); try { input?.showPicker?.() } catch { return } }
  const ordered = [...columns].sort((a, b) => {
    const i = prefs.order.indexOf(a.key), j = prefs.order.indexOf(b.key)
    return (i < 0 ? columns.indexOf(a) + columns.length : i) - (j < 0 ? columns.indexOf(b) + columns.length : j)
  })
  const shown = ordered.filter(col => !prefs.hidden.includes(col.key))
  const matches = (raw: unknown, query: string, type?: string) => {
    if (!query) return true
    if (type === 'number' && /^(>=|<=|>|<|=)/.test(query)) {
      if (raw === null || raw === undefined) return false
      const [, op, number] = query.match(/^(>=|<=|>|<|=)\s*(-?[\d.]+)$/) ?? []
      if (!number) return false
      return op === '>=' ? Number(raw) >= Number(number) : op === '<=' ? Number(raw) <= Number(number) : op === '>' ? Number(raw) > Number(number) : op === '<' ? Number(raw) < Number(number) : Number(raw) === Number(number)
    }
    return String(raw ?? '').toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'))
  }
  const filtered = rows.filter(row => columns.every(col => matches(value(row, col), filters[col.key] ?? '', col.type)) && (!search || columns.some(col => matches(value(row, col), search))))
  const sorted = [...filtered].sort((a, b) => {
    const column = columns.find(col => col.key === sort.key)
    if (!column) return 0
    const x = value(a, column), y = value(b, column)
    if (x === null || x === undefined) return y === null || y === undefined ? 0 : 1
    if (y === null || y === undefined) return -1
    return sort.direction * (column.type === 'number' ? Number(x) - Number(y) : String(x).localeCompare(String(y), 'es', { numeric: true }))
  })
  const groupedMap = new Map<string, T[]>()
  if (group) for (const row of sorted) { const key = group.key(row); groupedMap.set(key, [...(groupedMap.get(key) ?? []), row]) }
  const grouped = [...groupedMap.entries()]
  const units = group ? grouped : sorted
  const pages = Math.max(1, Math.ceil(units.length / size)), current = Math.min(page, pages - 1)
  const visibleGroups = group ? grouped.slice(current * size, (current + 1) * size) : []
  const visible = group ? visibleGroups.flatMap(([, groupRows]) => groupRows) : sorted.slice(current * size, (current + 1) * size)
  const resize = (key: string, start: number, width: number) => {
    const move = (event: PointerEvent) => setPrefs(p => ({ ...p, widths: { ...p.widths, [key]: Math.max(80, Math.min(900, width + event.clientX - start)) } }))
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop, { once: true })
  }
  const resizeTable = (event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault()
    const frame = event.currentTarget.parentElement
    if (!frame) return
    const startX = event.clientX, startY = event.clientY, rect = frame.getBoundingClientRect()
    const width = rect.width, height = rect.height
    const move = (e: PointerEvent) => setPrefs(p => ({ ...p, scrollWidth: Math.round(Math.max(280, Math.min(window.innerWidth - 48, width + e.clientX - startX))), scrollHeight: Math.round(Math.max(160, Math.min(window.innerHeight - 120, height + e.clientY - startY))) }))
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
  }
  const toggle = (id: string) => onSelect?.(selected?.includes(id) ? selected.filter(key => key !== id) : [...(selected ?? []), id])
  const renderRow = (row: T) => <tr key={row.id}>{onSelect && <td><input type="checkbox" aria-label={`Seleccionar fila ${row.id}`} checked={selected?.includes(row.id) ?? false} onChange={() => toggle(row.id)} /></td>}{shown.map(col => <td key={col.key} data-label={col.label}>{col.render ? col.render(row) : String(value(row, col) ?? 'Pendiente')}</td>)}</tr>
  return <div className={`work-table ${prefs.compact ? 'is-compact' : ''}`}>
    <div className="toolbar"><label>Buscar<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(0) }} placeholder="Buscar en la tabla" /></label><button type="button" onClick={() => { setSearch(''); setFilters({}); setSort({ key: '', direction: 1 }); setPage(0) }}>Limpiar filtros</button><details><summary>Columnas y tamaño</summary><div className="table-preferences"><label><input type="checkbox" checked={prefs.compact} onChange={e => setPrefs(p => ({ ...p, compact: e.target.checked }))} /> Vista compacta</label>{ordered.map((col, index) => <div key={col.key}><label><input type="checkbox" checked={!prefs.hidden.includes(col.key)} onChange={e => setPrefs(p => ({ ...p, hidden: e.target.checked ? p.hidden.filter(key => key !== col.key) : [...p.hidden, col.key] }))} /> {col.label}</label><input aria-label={`Ancho de ${col.label}`} type="range" min="80" max="600" value={prefs.widths[col.key] ?? col.width ?? 160} onChange={e => setPrefs(p => ({ ...p, widths: { ...p.widths, [col.key]: Number(e.target.value) } }))} /><button type="button" disabled={index === 0} aria-label={`Mover ${col.label} a la izquierda`} onClick={() => { const order = ordered.map(c => c.key); [order[index - 1], order[index]] = [order[index], order[index - 1]]; setPrefs(p => ({ ...p, order })) }}>←</button></div>)}<button type="button" onClick={() => setPrefs(defaults)}>Restablecer vista</button></div></details></div>
    <div className={`table-frame${prefs.scrollWidth ? ' has-size' : ''}`} style={prefs.scrollWidth && prefs.scrollHeight ? { width: prefs.scrollWidth, height: prefs.scrollHeight } : undefined}><div className="table-scroll"><table><thead><tr>{onSelect && <th><input type="checkbox" aria-label="Seleccionar esta página" checked={visible.length > 0 && visible.every(row => selected?.includes(row.id))} onChange={e => onSelect(e.target.checked ? [...new Set([...(selected ?? []), ...visible.map(row => row.id)])] : (selected ?? []).filter(id => !visible.some(row => row.id === id)))} /></th>}{shown.map(col => <th key={col.key} style={{ width: prefs.widths[col.key] ?? col.width ?? 160, minWidth: prefs.widths[col.key] ?? col.width ?? 160 }}><button type="button" className="column-sort" aria-label={`Ordenar por ${col.label}`} disabled={col.sortable === false} onClick={() => setSort(s => ({ key: col.key, direction: s.key === col.key ? -s.direction : 1 }))}>{col.label}{sort.key === col.key ? sort.direction === 1 ? ' ↑' : ' ↓' : ''}</button>{col.sortable !== false && <div className="filter-field"><input aria-label={`Filtrar ${col.label}`} list={`${tableId}-${col.key}-options`} placeholder={col.type === 'number' ? 'Ej. >=60' : col.type === 'date' ? 'AAAA-MM-DD' : 'Filtrar'} value={filters[col.key] ?? ''} onClick={e => { try { e.currentTarget.showPicker?.() } catch { return } }} onChange={e => { setFilters(f => ({ ...f, [col.key]: e.target.value })); setPage(0) }} /><button type="button" className="filter-options" aria-label={`Ver opciones de ${col.label}`} title="Ver opciones" onClick={e => showOptions(e.currentTarget.parentElement?.querySelector('input') ?? null)}>▾</button><datalist id={`${tableId}-${col.key}-options`}>{options(col).map(option => <option key={option} value={option} />)}</datalist></div>}<span className="column-resizer" role="separator" aria-label={`Ajustar ${col.label}`} onPointerDown={e => resize(col.key, e.clientX, prefs.widths[col.key] ?? col.width ?? 160)} /></th>)}</tr></thead><tbody>{group ? visibleGroups.map(([key, groupRows]) => {
      const label = group.label(key, groupRows), open = openGroups.includes(key)
      return <Fragment key={key}><tr className="table-group-row"><td colSpan={shown.length + (onSelect ? 1 : 0)}><button type="button" aria-expanded={open} aria-label={`${open ? 'Plegar' : 'Desplegar'} ${label}`} onClick={() => setOpenGroups(keys => open ? keys.filter(item => item !== key) : [...keys, key])}><span>{open ? '▾' : '▸'} {label}</span>{group.summary?.(key, groupRows)}</button></td></tr>{open && groupRows.map(renderRow)}</Fragment>
    }) : visible.map(renderRow)}</tbody></table></div><span className="table-resizer" role="separator" aria-label={`Ajustar tamaño de ${tableId}`} title="Arrastra para cambiar el tamaño" onPointerDown={resizeTable} /></div>
    {!rows.length && <p className="empty-state">No hay registros.</p>}<div className="pagination"><span>{sorted.length} filas{group ? ` · ${grouped.length} semanas` : ''} · página {current + 1} de {pages}{selected?.length ? ` · ${selected.length} seleccionadas` : ''}</span><label>{group ? 'Semanas' : 'Filas'}<select value={size} onChange={e => { setSize(Number(e.target.value)); setPage(0) }}>{[12, 25, 50, 100, 200].map(n => <option key={n}>{n}</option>)}</select></label><button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>Anterior</button><button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Siguiente</button></div>
  </div>
}
