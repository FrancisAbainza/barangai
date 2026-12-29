"use client";

import Image from "next/image";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import MediaLightbox from "@/components/media-lightbox";
import { fetchFile } from "@/lib/storage";
import type { ResidentProfile } from "@/db/schema";
import type { MediaItem } from "@/components/file-uploader";
import UpdateResidentIdDialog from "@/components/profile/dialogs/update-resident-id-dialog";

function ValidIdPreview({ label, item }: { label: string; item: MediaItem | undefined }) {
  if (!item?.key) return null;
  const url = fetchFile(item.key);

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <MediaLightbox src={url} alt={label} className="w-full">
        <div className="relative aspect-video w-full overflow-hidden rounded-md border">
          <Image src={url} alt={label} fill sizes="240px" className="object-cover" unoptimized />
        </div>
      </MediaLightbox>
    </Field>
  );
}

// The fields of the RBIM form, grouped as on the form.
function getRbimSections(profile: ResidentProfile): { title: string; fields: [string, string | null][] }[] {
  return [
    {
      title: "Personal Information",
      fields: [
        ["First Name", profile.firstName],
        ["Middle Name", profile.middleName],
        ["Last Name", profile.lastName],
        ["Extension Name", profile.extensionName],
        ["With PhilSys Card / National ID", profile.philsysCard],
        ["Email", profile.email],
        ["Mobile Number", profile.mobileNumber],
        ["Birthdate", profile.dateOfBirth],
        ["Birth Place", profile.birthPlace],
        ["Sex", profile.sex],
        ["Civil Status", profile.civilStatus],
        ["Registered Voter in Carmona", profile.registeredVoter],
        ["Nationality", profile.nationality],
        ["Religion", profile.religion],
        ["Ethnicity", profile.ethnicity],
        ["Sector Code", profile.sectorCode],
        ["Date RBIM Form Accomplished", profile.dateAccomplished],
      ],
    },
    {
      title: "Household and Address",
      fields: [
        ["Household Number", profile.householdNumber],
        ["Family Number", profile.familyNumber],
        ["Number of Household Members", profile.householdMemberCount],
        ["Relationship to Household Head", profile.relationshipToHouseholdHead],
        ["House No.", profile.houseNumber],
        ["Street Name / Kalye", profile.streetName],
        ["Subdivision / Zone / Sitio / Purok", profile.subdivisionOrPurok],
        ["Barangay", profile.barangay],
        ["City / Municipality", profile.cityMunicipality],
        ["Province", profile.province],
        ["Region", profile.region],
      ],
    },
    {
      title: "Education and Skills Development",
      fields: [
        ["Currently Studying", profile.currentlyStudying],
        ["School Type", profile.schoolType],
        ["Place of School", profile.placeOfSchool],
        ["Current School Level", profile.currentSchoolLevel],
        ["Highest Educational Attainment", profile.highestEducationalAttainment],
        ["Skills Training Interested In", profile.skillsTrainingInterest],
        ["Skills", profile.skills],
      ],
    },
    {
      title: "Employment and Income",
      fields: [
        ["Occupation", profile.occupation],
        ["Place of Work", profile.placeOfWork],
        ["Work Schedule", profile.workSchedule],
        ["Monthly Income", profile.monthlyIncome],
        ["Source of Income", profile.incomeSource],
        ["Status of Work", profile.workStatus],
        ["Memberships", profile.memberships],
      ],
    },
    {
      title: "Migration Information",
      fields: [
        ["Length of Stay", profile.lengthOfStay],
        ["Type of Resident", profile.residentType],
        ["Residence 5 Years Ago", profile.residenceFiveYearsAgo],
        ["Residence 6 Months Ago", profile.residenceSixMonthsAgo],
        ["Date of Transfer", profile.dateOfTransfer],
        ["Reason for Leaving Previous Residence", profile.reasonForLeaving],
        ["Reason for Transferring to This Barangay", profile.reasonForTransferring],
        ["Plans to Return to Previous Residence", profile.planToReturn],
        ["Intended Residence 5 Years From Now", profile.residenceInFiveYears],
      ],
    },
    {
      title: "Health and Family Planning",
      fields: [
        ["Health Facility Visited (Past 12 Months)", profile.healthFacilityVisited],
        ["Reason for Visit", profile.healthVisitReason],
        ["Type of Disability", profile.disabilityType],
        ["With PWD ID", profile.withPwdId],
        ["Number of Pregnancies", profile.pregnancyCount],
        ["Children Still Living", profile.livingChildrenCount],
        ["Family Planning Method", profile.familyPlanningMethod],
        ["Source of Family Planning Method", profile.familyPlanningSource],
        ["Intention to Use Family Planning", profile.familyPlanningIntention],
      ],
    },
  ];
}

export default function ResidentCredentialsView({
  profile,
  isOwnProfile,
}: {
  profile: ResidentProfile;
  isOwnProfile: boolean;
}) {
  const validIdFront = (profile.validIdFront as MediaItem[])[0];
  const validIdBack = (profile.validIdBack as MediaItem[])[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Resident Credentials</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <Field>
          <FieldLabel>Status</FieldLabel>
          <p className="text-sm">{profile.status}</p>
        </Field>

        {getRbimSections(profile).map(({ title, fields }) => (
          <section key={title} className="space-y-4 border-t pt-6">
            <h3 className="font-medium">{title}</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {fields.map(([label, value]) => (
                <Field key={label}>
                  <FieldLabel>{label}</FieldLabel>
                  <p className="text-sm break-words">{value || "—"}</p>
                </Field>
              ))}
            </div>
          </section>
        ))}

        <section className="space-y-4 border-t pt-6">
          <h3 className="font-medium">Valid ID</h3>
          <Field>
            <FieldLabel>Valid ID Type</FieldLabel>
            <p className="text-sm">{profile.validIdType}</p>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <ValidIdPreview label="Valid ID Photo (Front)" item={validIdFront} />
            <ValidIdPreview label="Valid ID Photo (Back)" item={validIdBack} />
          </div>

          {isOwnProfile && (
            <div className="flex justify-start">
              <UpdateResidentIdDialog profile={profile} />
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
