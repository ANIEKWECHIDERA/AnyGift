import { UnavailableEventSection } from "@/features/events/unavailable-section";
export const metadata = {title:"Event draw"};
export default async function DrawPage({params}: {params:Promise<{eventId:string}>}) { return <UnavailableEventSection id={(await params).eventId} section="draw"/>; }
