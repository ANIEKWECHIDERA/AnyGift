"use client";
import {useRef,useState} from "react";
export function InvitationSignOut(){
  const pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function signOut(){
    if(pending.current)return;pending.current=true;setBusy(true);setError("");
    try{
      // Fetch preserves a real same-origin Origin on a no-referrer page;
      // native navigation forms can submit Origin:null under this policy.
      const response=await fetch("/auth/sign-out?next=invitation",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
      const result=await response.json();
      if(!response.ok||result.destination!=="/sign-in?next=%2Fjoin%2Fcontinue")throw new Error("Sign-out unconfirmed");
      window.location.assign(result.destination);
    }catch{pending.current=false;setBusy(false);setError("We could not confirm sign-out. Please try again.");}
  }
  return <div><button type="button" className="button button-secondary" disabled={busy} onClick={()=>void signOut()}>{busy ? "Signing out…" : "Sign out"}</button>{error&&<p role="alert" className="form-error">{error}</p>}</div>;
}
