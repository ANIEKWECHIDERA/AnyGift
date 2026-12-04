"use client";
export default function EventsError({ reset }: { reset: () => void }) {
  return <div className="page-width workspace-card" role="alert"><h1>We couldn’t load your events</h1><p>Please try again shortly.</p><button className="button button-primary" onClick={reset}>Try again</button></div>;
}
