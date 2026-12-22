"use client";

export default function ErrorPage({
  reset,
}: {
  reset: () => void;
}) {
  return (
    <main className="min-h-dvh bg-app p-6">
      <div className="surface mx-auto max-w-xl p-6" role="alert">
        <p className="text-sm font-medium text-error">Error</p>
        <h1 className="mt-2 text-2xl font-bold">The page could not be loaded</h1>
        <button className="button-primary mt-6" type="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
