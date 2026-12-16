import { CampaignDetail } from "@/components/admin/Notifications";

export default async function Page({ params }: PageProps<"/admin/notifications/campaigns/[id]">) {
  const { id } = await params;
  return <CampaignDetail id={id} />;
}
