import Link from "next/link";
import { CalendarDays, Gift, Settings, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { SignOut } from "@/features/auth/sign-out";
import { initials } from "./validation";

export function WorkspaceShell({ name, active, children }: { name: string | null; active: "events" | "profile" | "settings"; children: ReactNode }) {
  const links = [
    { id: "events", href: "/dashboard", label: "My Events", icon: CalendarDays },
    { id: "profile", href: "/account/profile", label: "My Profile", icon: UserRound },
    { id: "settings", href: "/account/settings", label: "Settings", icon: Settings },
  ];
  return <div className="workspace page-width">
    <header className="workspace-header">
      <Link href="/dashboard" className="wordmark" aria-label="AnyGift workspace"><Gift size={28} strokeWidth={1.7} aria-hidden="true" />AnyGift</Link>
      <span className="workspace-label text-muted">Your account</span>
      <span className="profile-initials" aria-label="Profile initials">{initials(name)}</span>
    </header>
    <div className="workspace-grid">
      <aside className="workspace-sidebar">
        <nav aria-label="Account navigation" className="workspace-nav">
          {links.map(({ id, href, label, icon: Icon }) => <Link key={id} href={href} prefetch={false} className="workspace-nav-link" aria-current={active === id ? "page" : undefined}><Icon size={20} aria-hidden="true" /><span>{label}</span></Link>)}
        </nav>
        {active !== "settings" && <div className="workspace-signout"><SignOut /></div>}
      </aside>
      <section id="workspace-content" tabIndex={-1} className="workspace-content">{children}</section>
    </div>
  </div>;
}
