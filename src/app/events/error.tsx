"use client";
export default function EventError({ reset }: { reset: () => void }) {
  return <div className="page-width workspace-card" role="alert"><h1>We couldn’t load this event</h1><p>Please try again shortly.</p><button className="button button-primary" onClick={reset}>Try again</button></div>;
}
