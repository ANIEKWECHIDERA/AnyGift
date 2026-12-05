import {InvitationSignOut} from "./invitation-sign-out";
export function SignOut({returnToInvitation=false}:{returnToInvitation?:boolean}={}) {
  if(returnToInvitation)return <InvitationSignOut/>;
  return <form action="/auth/sign-out" method="post"><button className="button button-secondary" type="submit">Sign out</button></form>;
}
