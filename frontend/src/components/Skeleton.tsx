export function StatSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="stats" aria-busy="true" aria-label="Memuat statistik">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="stat space-y-2.5">
          <div className="skeleton-box h-3.5 w-24" />
          <div className="skeleton-box h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({
  count = 4,
  cols = 2,
}: {
  count?: number;
  cols?: 2 | 3;
}) {
  const gridClass =
    cols === 3 ? 'grid gap-4 md:grid-cols-3' : 'grid gap-4 md:grid-cols-2';
  return (
    <div className={gridClass} aria-busy="true" aria-label="Memuat daftar">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="panel space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="skeleton-box h-5 w-40" />
            <div className="skeleton-box h-5 w-16 rounded-full" />
          </div>
          <div className="skeleton-box h-4 w-full" />
          <div className="skeleton-box h-4 w-3/4" />
          <div className="flex items-center justify-between border-t border-slate-200 pt-3">
            <div className="skeleton-box h-3.5 w-32" />
            <div className="skeleton-box h-7 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="table-wrap" aria-busy="true" aria-label="Memuat tabel">
      <table>
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, idx) => (
              <th key={idx}>
                <div className="skeleton-box h-3.5 w-20" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rIdx) => (
            <tr key={rIdx}>
              {Array.from({ length: cols }).map((_, cIdx) => (
                <td key={cIdx}>
                  <div
                    className={`skeleton-box h-4 ${
                      cIdx === 0 ? 'w-36' : cIdx === cols - 1 ? 'ml-auto w-16' : 'w-24'
                    }`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat detail">
      <div className="skeleton-box h-4 w-40" />
      <div className="panel space-y-4">
        <div className="skeleton-box h-7 w-2/5" />
        <div className="skeleton-box h-4 w-full" />
        <div className="skeleton-box h-4 w-4/5" />
        <div className="flex items-center justify-between border-t border-slate-200 pt-4">
          <div className="skeleton-box h-4 w-48" />
          <div className="skeleton-box h-4 w-36" />
        </div>
      </div>
      <CardGridSkeleton count={3} cols={3} />
    </div>
  );
}
