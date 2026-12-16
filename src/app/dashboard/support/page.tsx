import { Suspense } from "react";
import MerchantSupport from "@/components/support/MerchantSupport";

export default function SupportPage() {
  return (
    <Suspense>
      <MerchantSupport />
    </Suspense>
  );
}
