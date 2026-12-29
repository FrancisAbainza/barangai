"use client";

import { useUser } from "@clerk/nextjs";
import { HandHeart } from "lucide-react";
import AdminAyudaDistribution from "@/components/ayuda-distribution/admin-ayuda-distribution";
import CreateAyudaProgramDialog from "@/components/ayuda-distribution/dialogs/create-ayuda-program-dialog";
import ResidentAyudaDistribution from "@/components/ayuda-distribution/resident-ayuda-distribution";
import PageHeader from "@/components/page-header";
import { isAdminRole } from "@/lib/roles";

export default function AyudaDistributionPage() {
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        icon={HandHeart}
        title="Ayuda Distribution"
        description={
          isAdmin
            ? "Prepare masterlists, schedule distributions and record who claimed."
            : "See the assistance you're a beneficiary of and when to claim it."
        }
      >
        {isAdmin && <CreateAyudaProgramDialog />}
      </PageHeader>
      {isAdmin ? <AdminAyudaDistribution /> : <ResidentAyudaDistribution />}
    </div>
  );
}
