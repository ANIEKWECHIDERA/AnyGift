"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isWorkspacePath } from "@/features/account/validation";
import { Gift } from "lucide-react";

export function SiteHeader() {
  if (isWorkspacePath(usePathname())) return null;
  return (
    <header className="site-header">
      <div className="page-width header-inner">
        <Link href="/" className="wordmark" aria-label="AnyGift home"><Gift size={28} strokeWidth={1.7} aria-hidden="true" />AnyGift</Link>
        <nav className="header-nav" aria-label="Main navigation">
          <Link className="nav-link" href="/#how-it-works">How it works</Link>
          <Link className="nav-link signin-link" href="/sign-in">Sign in</Link>
        </nav>
      </div>
    </header>
  );
}
