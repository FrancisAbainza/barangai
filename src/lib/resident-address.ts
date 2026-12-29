import type { ResidentProfile } from "@/db/schema";

// The RBIM form splits the residential address into parts; this joins them back into one line.
export function formatResidentialAddress(
  profile: Pick<
    ResidentProfile,
    "houseNumber" | "streetName" | "subdivisionOrPurok" | "barangay" | "cityMunicipality" | "province"
  >,
): string {
  const street = [profile.houseNumber, profile.streetName].filter(Boolean).join(" ");
  return [street, profile.subdivisionOrPurok, profile.barangay, profile.cityMunicipality, profile.province]
    .filter(Boolean)
    .join(", ");
}
