import { BlogEditor } from "@/components/managing/blogeditor";

type Params = Promise<{ id: string }>;

export default async function Page({ params }: { params: Params }) {
  const { id } = await params;
  return <BlogEditor key={id} id={id} />;
}
