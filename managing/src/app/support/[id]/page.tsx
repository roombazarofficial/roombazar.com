import { SupportTicketView } from "@/components/managing/supportticket";

type Params = Promise<{ id: string }>;

export default async function Page({ params }: { params: Params }) {
  const { id } = await params;
  return <SupportTicketView id={id} />;
}
