import Link from "next/link";
import { Gift, TreePine, Link2Off } from "lucide-react";
import { previewInvitation } from "@/features/invitations/server";
import { budgetText, exchangeText, deadlineText } from "@/features/events/model";
import type { Metadata } from "next";
import { ContinueInvitation } from "@/features/registration/continue-button";
import { tokenHash } from "@/features/invitations/preview-guard";
export const metadata: Metadata = {title:"Gift exchange invitation",robots:{index:false,follow:false,noarchive:true},referrer:"no-referrer"};
export default async function InvitationPreview({params}: {params:Promise<{token:string}>}) {
  const token=(await params).token;
  const preview = await previewInvitation(token);
  const event = preview.event;
  if (preview.state!=="valid" || !event) {
    const title = preview.state==="expired" ? "This invitation has expired" : preview.state==="revoked" ? "This invitation has been revoked" : "Invitation unavailable";
    return <section className="invitation-preview page-width"><Link2Off className="preview-motif" size={32} aria-hidden="true"/><h1>{title}</h1><p>{preview.state==="throttled" ? "Too many preview requests. Please wait a minute before trying again." : "This link cannot be used right now. Ask the organiser for a current invitation or updated event information."}</p><p className="supporting text-muted">Opening this page has not created an account or membership. If you already responded, continue with email sign-in to recover your own saved outcome.</p>{preview.state!=="throttled"&&tokenHash(token)&&<ContinueInvitation/>}<Link href="/join" className="button button-secondary">About joining</Link></section>;
  }
  const Icon = event.theme==="christmas" ? TreePine : Gift;
  return <section className="invitation-preview page-width"><p className="eyebrow">You’re invited</p><Icon className="preview-motif" size={32} aria-hidden="true"/><h1>{event.name}</h1><p className="text-muted">{event.theme==="christmas" ? "Christmas" : "Classic"} gift exchange</p>{event.description && <p className="preview-description">{event.description}</p>}
    <dl className="preview-details"><div><dt>Exchange date and time</dt><dd>{exchangeText(event)}</dd></div><div><dt>Gift budget</dt><dd>{budgetText(event)}</dd></div><div><dt>Registration</dt><dd>{event.registration_mode==="approval_required" ? "Organiser approval required" : "Open registration"}</dd></div><div><dt>Registration deadline</dt><dd>{deadlineText(event.registration_deadline,event.timezone)}</dd></div></dl>
    <aside className="workspace-card"><h2>Ready to take part?</h2><p>This invitation lets you preview the event. It does not sign you in or reserve a place.</p><ContinueInvitation/><Link href="/join" className="nav-link">Leave invitation</Link></aside>
  </section>;
}
