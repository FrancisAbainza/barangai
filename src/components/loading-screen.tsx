import Image from "next/image";
import { Spinner } from "@/components/ui/spinner";
import { barangayLogoSrc, barangayName } from "@/lib/barangay-data";

// Covers the whole page while moving between the public site, verification and the portal.
export function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-background">
      <Image src={barangayLogoSrc} alt={`${barangayName} logo`} width={96} height={96} priority />
      <Spinner className="size-7 text-primary" />
    </div>
  );
}
