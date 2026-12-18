import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-night px-5 py-12 text-white">
      <section className="panel w-full max-w-md text-center sm:p-10" aria-labelledby="not-found-title">
        <p className="text-5xl font-semibold text-cyan">404</p>
        <h1 id="not-found-title" className="mt-4 text-2xl font-semibold sm:text-3xl">
          Page not found
        </h1>
        <p className="mt-3 leading-7 text-slate-300">
          The page you requested doesn't exist or may have moved.
        </p>
        <Link to="/" className="btn-primary mt-6 w-full sm:w-auto">
          Go to homepage
        </Link>
      </section>
    </main>
  );
}
