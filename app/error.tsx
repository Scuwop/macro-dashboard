"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-16 pb-10">
      <p className="text-sm font-medium text-accent">Desk</p>
      <h1 className="font-display mt-2 text-4xl tracking-tight">The desk could not render.</h1>
      <p className="mt-4 max-w-xl text-muted">
        This is a personal educational project by Julian Menjivar. It is not investment advice. Try the page again; a
        saved snapshot is there for when FRED is down.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-6 w-fit rounded-full border border-border bg-raised px-4 py-2 text-sm hover:border-accent"
      >
        Try again
      </button>
    </main>
  );
}
