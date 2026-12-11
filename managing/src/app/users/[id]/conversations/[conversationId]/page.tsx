import { ConversationViewer } from "@/components/managing/conversationviewer";

type Params = Promise<{ id: string; conversationId: string }>;

export default async function Page({ params }: { params: Params }) {
  const { id, conversationId } = await params;
  return <ConversationViewer userId={id} conversationId={conversationId} />;
}
