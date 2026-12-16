import { SupportSession } from "@/components/admin/Support";

export default async function Page({ params }: PageProps<"/admin/support/sessions/[id]">) {
  const { id } = await params;
  return <SupportSession id={id} />;
}
