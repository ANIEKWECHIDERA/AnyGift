import Link from "next/link";
import type {Metadata} from "next";
import {requireActive} from "@/features/auth/account";
import {continuationContext,registrationContext} from "@/features/registration/server";
import {ParticipantOnboarding} from "@/features/registration/onboarding";
import {SignOut} from "@/features/auth/sign-out";
export const metadata:Metadata={title:"Respond to invitation",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function ContinuePage(){
  const continuation=await continuationContext();
  if(!continuation)return <section className="invitation-preview page-width"><h1>Invitation context expired</h1><p>Reopen the original invitation link and continue again. No registration has been made.</p><Link href="/dashboard" className="button button-secondary">My Events</Link></section>;
  const {profile}=await requireActive("/join/continue"),context=await registrationContext(continuation.token);
  return <section className="registration-page page-width"><h1>Respond to your invitation</h1><p className="supporting text-muted">Your email sign-in is complete. Registration still requires your explicit response. Invitation context expires after 15 minutes.</p><ParticipantOnboarding context={context} contextId={continuation.id} profileName={profile.full_name}/><div className="workspace-card"><p>Using the wrong account? Sign out to return directly to email sign-in for this invitation. Its encrypted context is retained until expiry.</p><SignOut returnToInvitation/><Link href="/sign-in?next=%2Fjoin%2Fcontinue" className="nav-link">Sign in to this invitation</Link></div></section>;
}
