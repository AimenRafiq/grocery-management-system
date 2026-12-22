import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="text-sm font-medium text-muted">Grocery POS</p>
            <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
          </div>
          <Link className="button-secondary" href="/health">Status</Link>
        </header>
        <section className="grid flex-1 gap-4 py-6 md:grid-cols-[240px_1fr]">
          <aside className="surface hidden h-fit p-3 md:block" aria-label="Primary navigation">
            <nav className="grid gap-1 text-sm">
              <Link className="nav-item-active" href="/" aria-current="page">Dashboard</Link>
              <Link className="nav-item" href="/health">System health</Link>
            </nav>
          </aside>
          <div className="surface min-h-72 p-5 sm:p-6">
            <p className="text-sm font-medium text-brand">Foundation ready</p>
            <h2 className="mt-2 text-2xl font-bold text-foreground">Pakistan Grocery Management</h2>
            <p className="mt-3 max-w-xl text-muted">
              Phase 0 provides the responsive application shell. Business features begin in Phase 1.
            </p>
            <div className="mt-6">
              <Link className="button-primary" href="/health">Check system health</Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
