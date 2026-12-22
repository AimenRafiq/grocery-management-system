import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-app p-6">
      <div className="surface mx-auto max-w-xl p-6">
        <p className="text-sm font-medium text-warning">404</p>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <Link className="button-secondary mt-6" href="/">Return to dashboard</Link>
      </div>
    </main>
  );
}
