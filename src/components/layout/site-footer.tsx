import Link from "next/link";
import { AppearanceSelect } from "@/features/appearance/appearance-select";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-width footer-inner">
        <div><p className="footer-brand">AnyGift</p><p className="supporting text-muted">Thoughtful giving, all year round.</p></div>
        <nav className="footer-links" aria-label="Legal navigation">
          <Link className="footer-link" href="/privacy">Privacy</Link>
          <Link className="footer-link" href="/terms">Terms</Link>
        </nav>
        <AppearanceSelect />
      </div>
    </footer>
  );
}
