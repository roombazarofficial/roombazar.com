import type { Metadata } from "next";
import { TicketThread } from "@/components/support/ticketthread";

export const metadata: Metadata = {
  title: "Support ticket",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketThread ticketId={id} />;
}
