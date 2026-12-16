import MerchantDetail from "@/components/admin/MerchantDetail";

export default async function Page({ params }: PageProps<"/admin/merchants/[merchantId]">) {
  const { merchantId } = await params;
  return <MerchantDetail id={merchantId} />;
}
