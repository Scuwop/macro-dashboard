import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-16 pb-10">
      <p className="text-sm font-medium text-accent">404</p>
      <h1 className="font-display mt-2 text-4xl tracking-tight">This page is not here.</h1>
      <p className="mt-4">
        <Link className="underline decoration-accent underline-offset-4" href="/">
          Back to the desk
        </Link>
      </p>
    </main>
  );
}
