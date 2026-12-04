"use client";
export default function EventError({ reset }: { reset: () => void }) {
  return <div className="page-width workspace-card" role="alert"><h1>We couldn’t load your draft</h1><p>No changes have been confirmed. Please try again.</p><button className="button button-primary" onClick={reset}>Try again</button></div>;
}
