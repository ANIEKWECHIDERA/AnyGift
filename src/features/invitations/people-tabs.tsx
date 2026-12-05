import Link from "next/link";
export function PeopleTabs({eventId,active}: {eventId:string;active:"participants"|"invitations"|"requests"}) {
  return <nav className="people-tabs" aria-label="People sections">{[
    ["participants","","Participants"],["invitations","/invitations","Invitations"],["requests","/requests","Registration requests"],
  ].map(([key,path,label])=><Link prefetch={false} key={key} href={`/events/${eventId}/people${path}`} aria-current={key===active ? "page" : undefined}>{label}</Link>)}</nav>;
}
