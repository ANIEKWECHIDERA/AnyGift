import Link from "next/link";
import { Sprout } from "lucide-react";

type PlaceholderPageProps = { title: string; description: string; detail: string };

export function PlaceholderPage({ title, description, detail }: PlaceholderPageProps) {
  return (
    <section className="placeholder page-width">
      <p className="eyebrow text-primary"><Sprout size={20} aria-hidden="true" /> Coming soon</p>
      <h1>{title}</h1>
      <p className="text-muted leading-relaxed">{description}</p>
      <div className="placeholder-panel">
        <h2>Not implemented yet</h2>
        <p className="text-muted leading-relaxed">{detail}</p>
      </div>
      <Link href="/" className="button button-primary">Back to home</Link>
    </section>
  );
}
