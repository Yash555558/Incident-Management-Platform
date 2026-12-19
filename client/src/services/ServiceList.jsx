import { Search, Waypoints } from 'lucide-react'
import { categories, environments, statuses, tones } from './catalog'
import ServiceCard from './ServiceCard'

function Filters({ params, change, clear }) {
  return <div className="space-y-3">
    <form className="flex items-center gap-2" role="search" onSubmit={event => {
      event.preventDefault()
      change({ search: new FormData(event.currentTarget).get('search').trim() })
    }}>
      <input type="search" className="control min-w-0 flex-1" name="search" maxLength={100}
        key={params.get('search') || ''} defaultValue={params.get('search') || ''}
        aria-label="Search services" placeholder="Search names and descriptions" />
      <button className="secondary" aria-label="Run search"><Search size={17} /><span className="hidden sm:inline">Search</span></button>
    </form>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[['environment', environments], ['category', categories], ['status', statuses]].map(([name, options]) =>
        <select className="control" key={name} aria-label={'Filter by ' + name} value={params.get(name) || ''}
          onChange={event => change({ [name]: event.target.value })}>
          <option value="">All {name === 'category' ? 'categories' : name === 'status' ? 'statuses' : 'environments'}</option>
          {options.map(value => <option key={value}>{value}</option>)}
        </select>)}
      <select className="control" aria-label="Sort services"
        value={(params.get('sort') || 'updatedAt') + ':' + (params.get('order') || 'desc')}
        onChange={event => {
          const [sort, order] = event.target.value.split(':')
          change({ sort, order })
        }}>
        <option value="updatedAt:desc">Recently updated</option>
        <option value="createdAt:desc">Newest first</option>
        <option value="createdAt:asc">Oldest first</option>
        <option value="name:asc">Name A-Z</option>
        <option value="name:desc">Name Z-A</option>
        <option value="status:asc">Status A-Z</option>
      </select>
    </div>
    {params.size > 0 && <button onClick={clear} className="text-sm text-emerald-300 hover:underline">Reset filters and sort</button>}
  </div>
}

export default function ServiceList({ data, params, setParams, open, children }) {
  function change(values) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
  }
  const clear = () => setParams({})
  const { services, pagination, summary } = data || {}
  return <div className="space-y-6">
    <section aria-label="All service counts" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {['Total', ...statuses].map(key => <div key={key} className="panel px-4 py-4">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className={'size-2 rounded-full bg-current! ' + (tones[key] || 'text-white')} />{key}
        </div>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{summary ? key === 'Total' ? summary.total : summary.counts[key] : '-'}</p>
      </div>)}
    </section>
    <Filters params={params} change={change} clear={clear} />
    {children}
    {pagination && <>
      <p className="text-sm text-slate-400">{pagination.total} matching {pagination.total === 1 ? 'service' : 'services'}</p>
      {services.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {services.map(item => <ServiceCard key={item._id} item={item} open={open} />)}
      </div> : <section className="panel space-y-3 px-6 py-12 text-center">
        <Waypoints className="mx-auto text-emerald-300" />
        <h2 className="text-lg font-semibold">{summary.total ? 'No matching services' : 'Register your first service'}</h2>
        <p className="text-sm text-slate-400">{summary.total ? 'Try a different search or clear the filters.' : 'Add an API, database or application to your workspace.'}</p>
        <button className="secondary mx-auto" onClick={summary.total ? clear : () => open({ action: 'create' })}>
          {summary.total ? 'Clear filters' : 'Get started'}
        </button>
      </section>}
      {pagination.pages > 1 && <nav aria-label="Service pages" className="flex items-center justify-between gap-2 text-sm">
        <button className="secondary" disabled={pagination.page <= 1} onClick={() => change({ page: pagination.page - 1 })}>Previous</button>
        Page {pagination.page} of {pagination.pages}
        <button className="secondary" disabled={pagination.page >= pagination.pages} onClick={() => change({ page: pagination.page + 1 })}>Next</button>
      </nav>}
    </>}
  </div>
}
