import Link from "next/link";
export default function NotFound() {
  return <section className="placeholder page-width"><p className="eyebrow text-primary">404</p><h1>Page not found</h1><p className="text-muted">This page may have moved, or the address may be incomplete.</p><Link className="button button-primary" href="/">Back to home</Link></section>;
}
