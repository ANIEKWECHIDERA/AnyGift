import { redirect } from "next/navigation";
import { account } from "@/features/auth/account";
import { SignInForm } from "@/features/auth/sign-in-form";
import { returnPath } from "@/features/auth/validation";
export const metadata = { title: "Sign in" };
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const state = await account();
  const next = returnPath((await searchParams).next);
  if (state.kind === "active") redirect(next);
  if (state.kind === "restricted" || (state.kind === "unavailable" && state.user)) redirect("/account/restricted");
  return <section className="auth-section page-width"><SignInForm next={next} /></section>;
}
