export function SignOut() {
  return <form action="/auth/sign-out" method="post"><button className="button button-secondary" type="submit">Sign out</button></form>;
}
