import { UnavailableEventSection } from "@/features/events/unavailable-section";
export const metadata = {title:"Event updates"};
export default async function UpdatesPage({params}: {params:Promise<{eventId:string}>}) { return <UnavailableEventSection id={(await params).eventId} section="updates"/>; }
