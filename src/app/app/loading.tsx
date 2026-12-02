export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-3">
      <p className="sr-only">Loading…</p>
      <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
      <div className="h-20 animate-pulse rounded-xl bg-gray-200" />
      <div className="h-20 animate-pulse rounded-xl bg-gray-200" />
    </div>
  );
}
