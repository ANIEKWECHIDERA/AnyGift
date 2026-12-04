import { budgetText, deadlineText, exchangeText, type EventConfig } from "./model";
export const matchingRules = ["No self-assignments", "Exactly one recipient per giver", "Exactly one giver per recipient", "No reciprocal assignments", "No duplicate recipients"];
export function EventReview({ event, edit }: { event: EventConfig; edit?: (step: number) => void }) {
  const sections: { title: string; rows: [string,string][] }[] = [
    { title: "Event details", rows: [["Event name",event.name],["Theme",event.theme === "christmas" ? "Christmas" : "Classic"],["Description",event.description || "Not supplied"],["Exchange",exchangeText(event)],["Timezone",event.timezone],["Exchange type",event.exchange_type === "virtual" ? "Virtual" : "Physical"],["Location or arrangements",event.location || "Not supplied"]] },
    { title: "Gift budget", rows: [["Budget",budgetText(event)]] },
    { title: "Participation", rows: [["Capacity",`${event.participant_limit} participants`],["Organiser participates",event.organiser_participates ? "Yes — included in capacity" : "No — no participant place used"],["Registration",event.registration_mode === "open" ? "Open registration" : "Approval required"],["Registration deadline",deadlineText(event.registration_deadline,event.timezone)]] },
    { title: "Event preferences", rows: [["Anonymous conversations",event.anonymous_chat_enabled ? "Enabled for future functionality" : "Disabled"],["Final identity reveal",event.identity_reveal_enabled ? "Enabled for future functionality" : "Disabled"],["Additional instructions",event.instructions || "Not supplied"]] },
  ];
  return <div className="event-review">{sections.map((section,index) => <section className="review-section" key={section.title}>
    <div className="review-heading"><h3>{section.title}</h3>{edit && <button className="text-button" type="button" onClick={() => edit(index)} aria-label={`Edit ${section.title.toLowerCase()}`}>Edit</button>}</div>
    <dl>{section.rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>)}<section className="review-section"><h3>Mandatory matching rules</h3><ul className="matching-rules">{matchingRules.map(rule => <li key={rule}>{rule}</li>)}</ul><p className="supporting text-muted">Matching will be available in a later milestone. These rules cannot be changed.</p></section></div>;
}
