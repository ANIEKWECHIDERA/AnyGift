"use client";
import {useRef,useState} from "react";
export function ContinueInvitation() {
  const pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function proceed(){
    if(pending.current)return;pending.current=true;setBusy(true);setError("");
    try{
      const token=decodeURIComponent(window.location.pathname.split("/").filter(Boolean).at(-1)||"");
      const response=await fetch("/api/v1/join/context",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token}),cache:"no-store"});
      const result=await response.json();if(!response.ok||!result.success)throw new Error("Continuation unavailable");
      const destination=result.data?.destination;
      if(destination!=="/join/continue")throw new Error("Invalid continuation destination");
      // Reload server context after setting the HttpOnly cookie, as in OTP verification.
      window.location.assign(destination);
    }catch{setError("We could not preserve this invitation. Retry from the original link. No registration has been made.");setBusy(false);pending.current=false;}
  }
  return <div className="registration-continue"><button className="button button-primary" disabled={busy} onClick={()=>void proceed()}>{busy ? "Continuing…" : "Continue to respond"}</button><p className="supporting text-muted">Sign in with email, then explicitly confirm registration or a personal invitation decline. Opening this page never registers you. Phone verification is not yet supported.</p>{error&&<p role="alert" className="form-error">{error}</p>}</div>;
}
