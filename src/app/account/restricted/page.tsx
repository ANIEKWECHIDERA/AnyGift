import { redirect } from "next/navigation";
import { account } from "@/features/auth/account";
import { SignOut } from "@/features/auth/sign-out";
export const metadata = { title: "Account access" };
export default async function Restricted() {
  const state = await account();
  if (state.kind === "anonymous") redirect("/sign-in");
  if (state.kind === "active") redirect("/dashboard");
  return <section className="auth-section page-width"><div className="auth-card">
    <h1>{state.kind === "restricted" ? "Account access restricted" : "Account access unavailable"}</h1>
    <p className="text-muted">{state.kind === "restricted" ? "Your account cannot access the workspace at this time." : "We couldn’t confirm your account’s access. Please try again shortly."}</p>
    <div className="auth-actions"><a className="button button-primary" href="/dashboard">Try again</a><SignOut /></div>
  </div></section>;
}
