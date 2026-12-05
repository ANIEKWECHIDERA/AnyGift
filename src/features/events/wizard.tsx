"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Gift, Save, TreePine } from "lucide-react";
import { budgetText, currencies, formFrom, newForm, steps, stepFields, validateForm, type DraftForm, type Errors, type EventSummary } from "./model";
import { EventReview, matchingRules } from "./review";

function Field({ field, label, help, error, children }: { field: keyof DraftForm; label: string; help?: string; error?: string; children: ReactNode }) {
  return <div className="auth-field"><label htmlFor={`event-${field}`}>{label}</label>{children}{help && <p className="supporting text-muted" id={`${field}-help`}>{help}</p>}<p className="field-error" id={`${field}-error`}>{error}</p></div>;
}
class SaveError extends Error { constructor(message: string, public conflict = false, public fields?: Errors) { super(message); } }
const creationStorage = "anygift:event-creation-request:v1";
export function EventWizard({ initial, timezone, settings = false }: { initial?: EventSummary; timezone: string; settings?: boolean }) {
  const router = useRouter();
  const [form,setForm] = useState<DraftForm>(() => initial ? formFrom(initial,timezone) : newForm(timezone));
  const [saved,setSaved] = useState(() => JSON.stringify(initial ? formFrom(initial,timezone) : newForm(timezone)));
  const [event,setEvent] = useState<EventSummary | undefined>(initial);
  const [step,setStep] = useState(0), [furthest,setFurthest] = useState(initial ? 4 : 0);
  const [busy,setBusy] = useState(false), [errors,setErrors] = useState<Errors>({});
  const [message,setMessage] = useState(initial ? settings ? "Saved event settings loaded." : "Saved draft loaded." : "No draft saved yet. Add an event name to get started.");
  const [failed,setFailed] = useState(false), [conflict,setConflict] = useState(false);
  const [recovery,setRecovery] = useState<string | null>(null);
  const mounted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null), pending = useRef(false), allowNavigation = useRef(false);
  const publishVersion = useRef<number | null>(null), creationKey = useRef<string | null>(null);
  const dirty = JSON.stringify(form) !== saved;
  useEffect(() => { if (!mounted.current) { mounted.current=true; return; } heading.current?.focus(); },[step]);
  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) { if ((dirty || pending.current) && !allowNavigation.current) { e.preventDefault(); } }
    function click(e: MouseEvent) {
      const target = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (target && (dirty || pending.current) && !allowNavigation.current && !window.confirm("You have unsaved event changes. Leave without saving?")) { e.preventDefault(); e.stopPropagation(); }
    }
    window.addEventListener("beforeunload",beforeUnload); document.addEventListener("click",click,true);
    return () => { window.removeEventListener("beforeunload",beforeUnload); document.removeEventListener("click",click,true); };
  },[dirty]);
  function change<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    setForm(previous => ({ ...previous, [key]:value })); setErrors(previous => ({ ...previous, [key]:undefined })); setFailed(false); setMessage(""); publishVersion.current=null;
  }
  function go(index: number) {
    if (index > step) {
      const validation = validateForm(form,settings);
      const invalid = stepFields.slice(0,index).findIndex(fields => fields.some(key => validation.errors[key]));
      if (invalid >= 0) {
        setErrors(validation.errors); setStep(invalid); setFailed(true);
        setMessage("Check the highlighted fields before moving to a later step.");
        return;
      }
    }
    setStep(index); setErrors({}); setFurthest(value => Math.max(value,index));
  }
  async function request(url: string, method: string, body: unknown) {
    let response: Response;
    try { response = await fetch(url,{ method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store" }); }
    catch { throw new SaveError("We could not confirm this request. Your changes are still here. Retry safely, or reload the saved draft."); }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) throw new SaveError(result?.error?.message || "We could not confirm your changes. Please retry.",response.status === 409,result?.error?.fields);
    return result.data;
  }
  async function save(): Promise<EventSummary | null> {
    const validation = validateForm(form,settings);
    if (!validation.config) {
      setErrors(validation.errors); const index = stepFields.findIndex(fields => fields.some(key => validation.errors[key])); if (index >= 0) setStep(index);
      throw new SaveError("Check the highlighted fields. An event name, valid timezone, exchange type and valid settings are needed before saving.");
    }
    setErrors({});
    let current = event;
    if (!current) {
      if (settings) throw new SaveError("Load an existing published event before editing settings.");
      if (!creationKey.current) {
        try {
          const stored = sessionStorage.getItem(creationStorage);
          creationKey.current = stored && /^[0-9a-f-]{36}$/i.test(stored) ? stored : crypto.randomUUID();
          sessionStorage.setItem(creationStorage,creationKey.current);
        } catch { throw new SaveError("Allow browser session storage for the creation request identifier before starting a draft. No account information is stored there."); }
      }
      const created = await request("/api/v1/events","POST",{ creation_key:creationKey.current });
      setRecovery(created.event_id);
      if (created.version !== 1 || created.status !== "draft") throw new SaveError("This creation request already has a saved event. Open its saved version before making changes.",true);
      const loaded = await fetch(`/api/v1/events/${created.event_id}`,{cache:"no-store"});
      const result = await loaded.json();
      if (!loaded.ok || !result.success) throw new SaveError("Your draft was created, but could not be loaded. Retry with the same request identifier.");
      current = result.data as EventSummary; setEvent(current);
      window.history.replaceState(null,"",`/create/${current.id}`);
    }
    const updated = await request(`/api/v1/events/${current.id}${settings ? "/settings" : ""}`,"PATCH",{ expected_version:current.version,config:validation.config }) as EventSummary;
    setEvent(updated); setSaved(JSON.stringify(form)); setMessage("All changes saved."); setRecovery(null);
    if (settings) router.refresh();
    if (!settings) {
      try { sessionStorage.removeItem(creationStorage); } catch { /* Confirmed draft save remains resumable by its URL. */ }
    }
    return updated;
  }
  async function act(intent: "continue" | "save" | "exit" | "publish") {
    if (pending.current || conflict) return;
    pending.current=true; setBusy(true); setFailed(false); setMessage(intent === "publish" ? "Saving and publishing…" : settings ? "Saving event settings…" : "Saving draft…");
    try {
      if (intent === "publish") {
        const validation = validateForm(form,true);
        if (!validation.config) { setErrors(validation.errors); const index=stepFields.findIndex(fields=>fields.some(key=>validation.errors[key])); if(index>=0)setStep(index); throw new SaveError("Correct the highlighted settings before publishing."); }
      }
      const current = publishVersion.current !== null && event ? event : await save();
      if (!current) return;
      if (intent === "continue") go(Math.min(step+1,4));
      if (intent === "exit") { allowNavigation.current=true; router.push(settings && current ? `/events/${current.id}` : "/dashboard"); }
      if (intent === "publish") {
        publishVersion.current ??= current.version;
        const published = await request(`/api/v1/events/${current.id}/publish`,"POST",{ expected_version:publishVersion.current }) as EventSummary;
        allowNavigation.current=true; router.push(`/events/${published.id}?published=1`);
      }
    } catch (e) {
      setFailed(true); setMessage(e instanceof Error ? e.message : "Your changes have not been confirmed. Please retry.");
      if (e instanceof SaveError) { if(e.conflict)setConflict(true); if(e.fields)setErrors(e.fields); }
    } finally { pending.current=false; setBusy(false); }
  }
  function props(key: keyof DraftForm) { return { id:`event-${key}`,"aria-invalid":!!errors[key],"aria-describedby":`${key}-help ${key}-error` }; }
  function text(key: "name"|"description"|"location"|"instructions", label: string, max: number, multiline = false, help?: string) {
    const shared = { ...props(key),value:form[key],onChange:(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>)=>change(key,e.target.value),maxLength:max*2 };
    return <Field field={key} label={label} error={errors[key]} help={help}>{multiline ? <textarea {...shared} rows={3} /> : <input {...shared} autoComplete="off" />}</Field>;
  }
  const labels = settings ? [...steps.slice(0,4),"Review settings"] : steps;
  const preview = { budget_type:form.budget_type,budget_min:form.budget_min || null,budget_max:form.budget_max || null,currency:form.currency };
  return <div className="event-wizard">
    {settings ? <><h1>Event settings</h1><p className="workspace-intro">Edit this pre-draw event. Save changes when you’re ready.</p></> : <><Link href="/dashboard" className="nav-link"><ArrowLeft size={16} aria-hidden="true" /> My Events</Link>
    <p className="eyebrow text-primary">A little planning. A lot of joy.</p><h1>Create a gift exchange</h1>
    <p className="workspace-intro">Bring your people together. Save your draft at any step and return when you’re ready.</p></>}
    <nav aria-label={settings ? "Event settings progress" : "Event creation progress"}><ol className="wizard-progress">{labels.map((label,index) => <li key={label}><button type="button" disabled={busy || index>furthest} onClick={()=>go(index)} aria-label={`Step ${index+1}: ${label}`} aria-current={step===index ? "step" : undefined}><span className="step-number">{index<step ? <Check size={16} aria-label="Completed" /> : index+1}</span><span>{["Details","Budget","People","Options","Review"][index]}</span></button></li>)}</ol></nav>
    <div className="wizard-save-state" role="status" aria-live="polite">{busy ? "Saving…" : dirty ? "Unsaved changes" : event ? settings ? "Saved settings" : "Saved draft" : "Not saved"}{event && <> · Version {event.version}</>}</div>
    <form method="post" action="/api/v1/events" noValidate onSubmit={e=>{e.preventDefault();void act(step===4 ? settings ? "save" : "publish" : "continue");}} aria-busy={busy}>
      <fieldset disabled={busy || conflict} className="wizard-panel workspace-card">
        <legend className="sr-only">{labels[step]}</legend><p className="supporting text-primary">Step {step+1} of 5</p><h2 ref={heading} tabIndex={-1}>{labels[step]}</h2>
        {step===0 && <>
          {text("name","Event name",100,false,"Required. Use 3–100 characters.")}
          {text("description","Description (optional)",1000,true,"Tell people what this exchange is about. Up to 1,000 characters.")}
          <fieldset className="theme-choices"><legend>Event theme</legend>{(["classic","christmas"] as const).map(value=><label key={value} className="theme-choice"><input type="radio" name="theme" value={value} checked={form.theme===value} onChange={()=>change("theme",value)} />{value==="classic" ? <Gift size={24} aria-hidden="true"/> : <TreePine size={24} aria-hidden="true"/>}<span>{value==="classic" ? "Classic" : "Christmas"}</span></label>)}</fieldset>
          <div className="wizard-two-col"><Field field="exchange_date" label="Exchange date (optional)" error={errors.exchange_date} help="Leave blank if the date is undecided."><input {...props("exchange_date")} type="date" value={form.exchange_date} onChange={e=>{change("exchange_date",e.target.value);change("exchange_choice","");if(!e.target.value)change("exchange_time","");}} /></Field>
          <Field field="exchange_time" label="Exchange time (optional)" error={errors.exchange_time} help="A blank time stays unspecified. 00:00 means midnight."><input {...props("exchange_time")} type="time" step="1" value={form.exchange_time} onChange={e=>{change("exchange_time",e.target.value);change("exchange_choice","");}} /></Field></div>
          <Field field="timezone" label="Event timezone" error={errors.timezone} help="Starts with your account timezone. Use an IANA identifier such as Africa/Lagos or Europe/London."><input {...props("timezone")} list="event-timezones" value={form.timezone} onChange={e=>{change("timezone",e.target.value);change("exchange_choice","");change("deadline_choice","");}} maxLength={100} autoComplete="off"/><datalist id="event-timezones">{["UTC",...Intl.supportedValuesOf("timeZone")].map(zone=><option key={zone} value={zone}/>)}</datalist></Field>
          {errors.exchange_time?.includes("twice") && <Field field="exchange_choice" label="Repeated exchange time" help="Select the intended occurrence during the daylight-saving clock change."><select {...props("exchange_choice")} value={form.exchange_choice} onChange={e=>change("exchange_choice",e.target.value as DraftForm["exchange_choice"])}><option value="">Choose an occurrence</option><option value="earlier">First occurrence</option><option value="later">Second occurrence</option></select></Field>}
          <Field field="exchange_type" label="Exchange type" error={errors.exchange_type}><select {...props("exchange_type")} value={form.exchange_type} onChange={e=>change("exchange_type",e.target.value as DraftForm["exchange_type"])}><option value="physical">Physical</option><option value="virtual">Virtual</option></select></Field>
          {text("location","Location or exchange arrangements (optional)",500,true,"For example, a meeting place or how gifts will be exchanged. Up to 500 characters.")}
        </>}
        {step===1 && <>
          <p className="text-muted">Set a comfortable guide for your group. No payments are collected.</p>
          <Field field="budget_type" label="Budget type" error={errors.budget_type}><select {...props("budget_type")} value={form.budget_type} onChange={e=>{const mode=e.target.value as DraftForm["budget_type"];change("budget_type",mode);setForm(previous=>({...previous,budget_type:mode,budget_min:"",budget_max:mode==="none" ? "" : previous.budget_max}));setErrors({});}}><option value="none">No set budget</option><option value="fixed">Fixed amount</option><option value="range">Budget range</option><option value="maximum">Maximum amount</option></select></Field>
          {form.budget_type!=="none" && <>
            <Field field="currency" label="Currency" error={errors.currency} help="Changing currency keeps the numeric amounts. Amounts are never automatically converted."><select {...props("currency")} value={form.currency} onChange={e=>change("currency",e.target.value)}>{currencies.map(value=><option key={value} value={value}>{({NGN:"NGN — Nigerian naira",USD:"USD — US dollar",GBP:"GBP — Pound sterling",EUR:"EUR — Euro"})[value]}</option>)}</select></Field>
            {form.budget_type==="range" && <Field field="budget_min" label="Minimum amount" error={errors.budget_min} help="Zero or more, with up to two decimal places."><input {...props("budget_min")} type="text" inputMode="decimal" value={form.budget_min} onChange={e=>change("budget_min",e.target.value)} /></Field>}
            <Field field="budget_max" label={form.budget_type==="fixed" ? "Gift amount" : "Maximum amount"} error={errors.budget_max} help="Greater than zero, with up to two decimal places. Maximum 999999999999.99."><input {...props("budget_max")} type="text" inputMode="decimal" value={form.budget_max} onChange={e=>change("budget_max",e.target.value)} /></Field>
          </>}
          <aside className="wizard-note"><h3>What participants will see</h3><p>{budgetText(preview)}</p></aside>
        </>}
        {step===2 && <>
          <Field field="organiser_participates" label="Will you participate in the exchange?"><select {...props("organiser_participates")} value={String(form.organiser_participates)} onChange={e=>change("organiser_participates",e.target.value==="true")}><option value="false">No, I’m organising only</option><option value="true">Yes, include me as a participant</option></select></Field>
          <Field field="registration_mode" label="Registration method" error={errors.registration_mode}><select {...props("registration_mode")} value={form.registration_mode} onChange={e=>change("registration_mode",e.target.value as DraftForm["registration_mode"])}><option value="open">Open registration</option><option value="approval_required">Approval required</option></select></Field>
          <Field field="participant_limit" label="Maximum participants" error={errors.participant_limit} help={form.organiser_participates ? "Your participant place counts towards this capacity." : "As a non-participating organiser, you do not use a participant place."}><input {...props("participant_limit")} type="number" inputMode="numeric" min="3" max="50" step="1" value={form.participant_limit} onChange={e=>change("participant_limit",e.target.value)} /></Field>
          <Field field="deadline_local" label="Registration deadline (optional)" error={errors.deadline_local} help={`Uses ${form.timezone}. Must be in the future when publishing, and no later than the exchange.`}><input {...props("deadline_local")} type="datetime-local" step="1" value={form.deadline_local} onChange={e=>{change("deadline_local",e.target.value);change("deadline_choice","");}} /></Field>
          {errors.deadline_local?.includes("twice") && <Field field="deadline_choice" label="Repeated deadline time"><select {...props("deadline_choice")} value={form.deadline_choice} onChange={e=>change("deadline_choice",e.target.value as DraftForm["deadline_choice"])}><option value="">Choose an occurrence</option><option value="earlier">First occurrence</option><option value="later">Second occurrence</option></select></Field>}
          <aside className="wizard-note"><p>A draw needs 3–50 eligible participants. You can publish before three people have joined.</p><p>Joining closes permanently after the first draw. Registration and approval workflows will be available in a later milestone.</p></aside>
        </>}
        {step===3 && <>
          <p className="text-muted">These preferences configure future functionality. Anonymous messaging and identity reveal are not operational yet.</p>
          <Field field="anonymous_chat_enabled" label="Anonymous conversations"><select {...props("anonymous_chat_enabled")} value={String(form.anonymous_chat_enabled)} onChange={e=>change("anonymous_chat_enabled",e.target.value==="true")}><option value="true">Enabled for this event</option><option value="false">Disabled</option></select></Field>
          <Field field="identity_reveal_enabled" label="Optional final identity reveal"><select {...props("identity_reveal_enabled")} value={String(form.identity_reveal_enabled)} onChange={e=>change("identity_reveal_enabled",e.target.value==="true")}><option value="false">Disabled</option><option value="true">Enabled for this event</option></select></Field>
          {text("instructions","Additional event instructions (optional)",2000,true,"Up to 2,000 characters.")}
          <aside className="wizard-note"><h3>Every draw follows these rules</h3><ul className="matching-rules">{matchingRules.map(rule=><li key={rule}><Check size={16} aria-hidden="true"/>{rule}</li>)}</ul><p className="supporting text-muted">These matching rules are mandatory and cannot be changed.</p></aside>
        </>}
        {step===4 && <><p className="text-muted">Check the details before inviting a little generosity into everyone’s year.</p>{validateForm(form).config && <EventReview event={validateForm(form).config!} edit={go}/>}<aside className="wizard-note">{settings ? <p>Saving settings preserves the current lifecycle status and membership records. Registration controls are on Overview.</p> : <><p>Publishing opens registration. It does not generate assignments, send invitations or start a draw.</p><p>Published events cannot be edited through this draft wizard.</p></>}</aside></>}
        <div className="wizard-primary-actions">{step>0 && <button type="button" className="button button-secondary" onClick={()=>go(step-1)}><ArrowLeft size={16} aria-hidden="true"/>Back</button>}<button type="submit" className="button button-primary">{busy ? "Please wait…" : step===4 ? settings ? "Save event settings" : "Publish event" : "Continue"}{step<4 && <ArrowRight size={16} aria-hidden="true"/>}</button></div>
        <div className="wizard-draft-actions">{!(settings && step===4) && <button type="button" className="text-button" onClick={()=>void act("save")}><Save size={16} aria-hidden="true"/>{settings ? "Save event settings" : "Save draft"}</button>}<button type="button" className="text-button" onClick={()=>void act("exit")}>{settings ? "Save and return to event" : "Save draft and exit"}</button></div>
      </fieldset>
    </form>
    {message && <p className="save-feedback" role={failed ? "alert" : "status"}>{message}</p>}
    {conflict && <div className="wizard-note" role="alert"><p>Your entered values remain on this page. Copy anything you want to keep, then load the saved event. No newer changes will be overwritten.</p><button type="button" className="button button-secondary" onClick={()=>{allowNavigation.current=true;window.history.replaceState(null,"",settings ? `/events/${event?.id}/settings` : `/create/${recovery || event?.id}`);window.location.reload();}}>Reload saved event</button></div>}
    <noscript><p>JavaScript is required to create and save an event. You can still navigate your account workspace.</p></noscript>
  </div>;
}
