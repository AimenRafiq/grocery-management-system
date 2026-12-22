export default function Loading() {
  return (
    <main className="min-h-dvh bg-app p-6" aria-busy="true" aria-live="polite">
      <div className="surface mx-auto max-w-xl p-6">
        <p className="text-muted">Loading...</p>
      </div>
    </main>
  );
}
