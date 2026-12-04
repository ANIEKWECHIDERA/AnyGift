import Link from "next/link";
import { Gift, Heart, Shuffle, Users } from "lucide-react";
import { GiftIllustration } from "@/features/landing/gift-illustration";

const steps = [
  { title: "Invite", icon: Users, text: "Bring your people together. Friends, family or colleagues, there’s a place for everyone." },
  { title: "Draw", icon: Shuffle, text: "Let a secret draw pair everyone up. A little mystery makes the giving more fun." },
  { title: "Give", icon: Gift, text: "Find something thoughtful and make their day. It’s the thought that brings you closer." },
];

export default function Home() {
  return (
    <>
      <section className="hero page-width" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="small-rule" /> Good company. Thoughtful gifts.</p>
          <h1 id="hero-title">Make giving<br /><span className="text-primary">effortless.</span></h1>
          <p className="hero-description">A little less organising.<br />A little more joy.</p>
          <p className="text-muted max-w-md leading-relaxed">Bring your favourite people together for a secret gift exchange. Any occasion, any time of year.</p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/create">Create a gift exchange</Link>
            <Link className="button button-secondary" href="/join">Join an event</Link>
          </div>
          <p className="supporting text-muted">A first look at AnyGift. Event features are coming soon.</p>
        </div>
        <GiftIllustration />
      </section>
      <section className="how-section" id="how-it-works" aria-labelledby="how-title">
        <div className="page-width">
          <div className="section-heading">
            <p className="eyebrow text-primary">Less planning, more giving</p>
            <h2 id="how-title">A thoughtful exchange, in three simple steps.</h2>
            <p className="text-muted leading-relaxed">Here’s how AnyGift will bring it all together.</p>
          </div>
          <div className="steps-grid">
            {steps.map(({ title, icon: Icon, text }) => (
              <article className="step" key={title}>
                <div className="step-icon"><Icon size={24} strokeWidth={1.6} aria-hidden="true" /></div>
                <h3>{title}</h3>
                <p className="text-muted leading-relaxed">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="occasion-note page-width" aria-label="Giving all year round">
        <Heart className="text-primary shrink-0" size={24} strokeWidth={1.6} aria-hidden="true" />
        <p>For festive traditions, team celebrations and just-because moments.<br /><span className="text-muted">Good giving doesn’t need a season.</span></p>
      </section>
    </>
  );
}
