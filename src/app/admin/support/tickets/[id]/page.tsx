import { StaffTicket } from "@/components/admin/Support";

export default async function Page({ params }: PageProps<"/admin/support/tickets/[id]">) {
  const { id } = await params;
  return <StaffTicket id={id} />;
}
