// Shown instantly while a dashboard page loads its data on the server.
// Phones: the single column as always. PC (lg+): page header, KPI strip and the 12-column board.
export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="flex-1 flex flex-col">
      <div className="h-[60px] lg:h-[88px] px-4 lg:px-8 xl:px-10 flex items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <div className="skeleton h-6 lg:h-8 w-40 lg:w-64 rounded-lg" />
          <div className="skeleton hidden lg:block h-3.5 w-44 rounded-md" />
        </div>
        <div className="hidden lg:flex gap-2">
          <div className="skeleton h-10 w-32 rounded-full" />
          <div className="skeleton h-10 w-28 rounded-full" />
          <div className="skeleton h-10 w-32 rounded-full" />
        </div>
      </div>

      <div className="p-4 flex flex-col gap-4 max-w-2xl w-full lg:hidden">
        <div className="skeleton h-36 rounded-[20px]" />
        <div className="grid grid-cols-3 gap-3">
          <div className="skeleton h-24 rounded-[20px]" />
          <div className="skeleton h-24 rounded-[20px]" />
          <div className="skeleton h-24 rounded-[20px]" />
        </div>
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-14 rounded-2xl" />
      </div>

      <div className="hidden lg:flex flex-col gap-5 px-8 xl:px-10 pt-3 pb-10 w-full">
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-[92px] rounded-[6px]" />)}
        </div>
        <div className="grid grid-cols-12 gap-3.5">
          <div className="skeleton col-span-12 xl:col-span-8 h-64 rounded-[24px]" />
          <div className="skeleton col-span-6 xl:col-span-4 h-64 rounded-[24px]" />
          <div className="skeleton col-span-6 xl:col-span-4 h-44 rounded-[22px]" />
          <div className="skeleton col-span-6 xl:col-span-4 h-44 rounded-[22px]" />
          <div className="skeleton col-span-6 xl:col-span-4 h-44 rounded-[22px]" />
          <div className="skeleton col-span-12 h-36 rounded-[22px]" />
        </div>
      </div>
    </div>
  )
}
