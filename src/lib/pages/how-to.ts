import {
  Briefcase,
  Building2,
  FileText,
  FolderSearch,
  RadioTower,
  Scale,
  Store,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { getPortalDialogHref } from "@/features/assistant/portal-dialogs";

// The How-To Guide's content. The services, fees and times are from the 2026 Citizen's Charter; the
// Solo Parent ID, ayuda and VAWC guides also use the barangay's own notes.

export type GuideStep = { title: string; detail?: string };

export type GuideRequirements = { label?: string; items: string[] };

export type Guide = {
  icon: LucideIcon;
  title: string;
  description: string;
  fee: string;
  time: string;
  requirements: GuideRequirements[];
  steps: GuideStep[];
  onlineHref?: string;
};

const RESIDENT_OR_TENANT_ID: GuideRequirements[] = [
  { label: "Residents", items: ["Government-issued ID"] },
  { label: "Apartment tenants", items: ["Government-issued ID", "Endorsement from your landlord or landlady"] },
];

// Every paid clearance follows the same three steps.
function paidClearanceSteps(feeBreakdown: string): GuideStep[] {
  return [
    {
      title: "Sign the logbook and show your requirements",
      detail: "Barangay Clerk · 2 minutes",
    },
    {
      title: `Pay the fee: ${feeBreakdown}`,
      detail: "Barangay Treasurer · 3 minutes. Keep your official receipt.",
    },
    {
      title: "Show your receipt and get your clearance",
      detail: "Barangay Secretary or Clerk · 2 minutes",
    },
  ];
}

export const DOCUMENT_GUIDES: Guide[] = [
  {
    icon: FileText,
    title: "Barangay Clearance or Certificate",
    description: "Certifies your good moral character as a member of the barangay.",
    fee: "₱60, or ₱80 for loans",
    time: "7 minutes",
    requirements: RESIDENT_OR_TENANT_ID,
    steps: paidClearanceSteps("₱30 clearance (₱50 for loans) + ₱30 documentary stamp"),
    onlineHref: getPortalDialogHref("clearance-request"),
  },
  {
    icon: Store,
    title: "Small Business Clearance",
    description: "For businesses worth ₱30,000 and below.",
    fee: "₱430",
    time: "7 minutes",
    requirements: [
      { label: "New business", items: ["Government-issued ID", "DTI registration", "Contract of lease"] },
      { label: "Renewal", items: ["Old barangay business clearance"] },
    ],
    steps: paidClearanceSteps("₱400 clearance + ₱30 documentary stamp"),
    onlineHref: getPortalDialogHref("clearance-request"),
  },
  {
    icon: Building2,
    title: "Clearance for a Building Permit",
    description: "Get this before you apply for a building permit.",
    fee: "₱530",
    time: "7 minutes",
    requirements: RESIDENT_OR_TENANT_ID,
    steps: paidClearanceSteps("₱500 clearance + ₱30 documentary stamp"),
  },
  {
    icon: RadioTower,
    title: "Clearance for an Electronic Permit",
    description: "For telecom companies and their installations.",
    fee: "₱2,030",
    time: "7 minutes",
    requirements: [
      { items: ["Request letter from the telecom company", "Approval from the Building Official"] },
    ],
    steps: paidClearanceSteps("₱2,000 clearance + ₱30 documentary stamp"),
  },
  {
    icon: Briefcase,
    title: "First-Time Jobseeker Certificate",
    description: "For residents of at least 6 months who are looking for their first job.",
    fee: "Free",
    time: "7 minutes",
    requirements: [
      { label: "Residents", items: ["Valid ID", "Birth certificate", "Diploma or school certification"] },
      {
        label: "Apartment tenants",
        items: ["Valid ID", "Diploma or school certification", "Endorsement from your landlord or landlady"],
      },
    ],
    steps: [
      { title: "Sign the logbook and fill out a request slip", detail: "Barangay Desk Officer · 2 minutes" },
      { title: "Show your diploma and valid ID", detail: "Barangay Secretary · 3 minutes" },
      {
        title: "Sign the Oath of Undertaking and get your certificate",
        detail: "Barangay Secretary · 2 minutes",
      },
    ],
  },
];

export const SERVICE_GUIDES: Guide[] = [
  {
    icon: Scale,
    title: "File a Complaint Against Someone",
    description: "For disputes to be heard at the barangay, and to get a certificate to file a complaint.",
    fee: "Free",
    time: "25 minutes",
    requirements: [
      { label: "Residents", items: ["Valid ID", "Proof of your complaint"] },
      {
        label: "Apartment tenants",
        items: ["Valid ID", "Proof of your complaint", "Endorsement from your landlord or landlady"],
      },
    ],
    steps: [
      { title: "Go to the Barangay Investigator with your requirements", detail: "Barangay Investigator · 5 minutes" },
      {
        title: "Submit your proof and get interviewed",
        detail: "Punong Barangay and Secretary · 20 minutes. They set the hearing with the other party.",
      },
    ],
  },
  {
    icon: Wrench,
    title: "Borrow Barangay Equipment",
    description: "Use the barangay's equipment for your event or activity.",
    fee: "Free",
    time: "4 minutes",
    requirements: [{ items: ["Valid ID", "Request letter stating the purpose"] }],
    steps: [
      { title: "Show your requirements and get a request slip", detail: "Barangay Admin Assistant · 2 minutes" },
      { title: "Fill out the slip and sign the documents", detail: "Barangay Admin Assistant · 2 minutes" },
    ],
  },
  {
    icon: FolderSearch,
    title: "Request Barangay Records or Data",
    description: "For students and researchers.",
    fee: "Free",
    time: "4 minutes",
    requirements: [{ items: ["Valid ID", "Request letter stating the purpose"] }],
    steps: [
      { title: "Show your requirements", detail: "Barangay Secretary · 2 minutes" },
      { title: "Fill out a request slip and sign the documents", detail: "Barangay Secretary · 2 minutes" },
    ],
  },
];

export const SOLO_PARENT_STEPS: GuideStep[] = [
  {
    title: "Get a blank application form",
    detail: "Ask at the barangay or the social welfare office (MSWDO).",
  },
  { title: "Submit the form with your requirements" },
  { title: "A social worker checks your documents and situation" },
  { title: "Answer a short interview" },
  {
    title: "Claim your new ID",
    detail: "Leave your contact number, or call or visit to ask if it's ready.",
  },
];

export const SOLO_PARENT_REQUIREMENTS: GuideRequirements[] = [
  {
    items: [
      "Expired or expiring Solo Parent ID",
      "Updated application form",
      "Updated barangay certification",
      "Updated sworn affidavit",
      "Child's PSA birth certificate",
      "Valid government ID",
      "Proof that your child still depends on you, such as a school certificate",
      "Proof of income, if asked",
    ],
  },
];

export const AYUDA_STEPS: GuideStep[] = [
  {
    title: "Wait for the announcement",
    detail:
      "The barangay tells beneficiaries the schedule and venue by text, social media or announcement. If you have a portal account, the Ayuda Distribution page also shows your stub number and schedule.",
  },
  { title: "Get your stub if one is given out", detail: "Keep it safe until the day of the distribution." },
  {
    title: "Go to the venue on your schedule",
    detail: "Show your stub and valid ID. Staff check your name against the list.",
  },
  { title: "Hand over your stub and sign the logbook", detail: "Your signature is proof that you received the ayuda." },
  { title: "Receive your ayuda" },
];

export const AYUDA_REQUIREMENTS: GuideRequirements[] = [
  { items: ["Your stub", "Valid ID or other proof of identity"] },
];

export const AYUDA_NOTES = [
  {
    title: "How beneficiaries are chosen",
    detail:
      "The barangay checks its census and records against each program's rules. It looks at your household, income and whether you're in a target group, such as senior citizens, PWDs or solo parents.",
  },
  {
    title: "No ID?",
    detail: "The barangay can still verify you if staff know you or you have other proof.",
  },
  {
    title: "Lost your stub or missed the date?",
    detail:
      "Tell the barangay before the announced deadline. Your stub can be reissued for a valid reason, such as illness. If the ayuda is for your household or family, any member on the list can claim it with a valid ID. It isn't given to anyone else without proper documents and approval.",
  },
];

export const VAWC_REPORT_STEPS: GuideStep[] = [
  {
    title: "Go to the Barangay VAW Desk or the police",
    detail: "At the police station, look for the Women and Children Protection Desk (WCPD).",
  },
  { title: "Talk to the VAW Desk Officer", detail: "Your safety comes first." },
  { title: "Have the incident recorded", detail: "The officer logs it and helps you fill out the intake form." },
  { title: "Get medical care if you're hurt", detail: "Ask the clinic or hospital for a medical certificate." },
  {
    title: "The barangay alerts the police and MSWDO",
    detail: "Ideally within 4 hours. You can still report even if more time has passed.",
  },
  { title: "Get further help", detail: "You may be referred to the MSWDO, police or court." },
];

export const VAWC_REQUIREMENTS: GuideRequirements[] = [
  { label: "If you have them", items: ["Valid ID", "Medical certificate", "Police report", "Other evidence"] },
];

export const VAWC_WHO_CAN_FILE = [
  "The victim",
  "Parent or guardian",
  "Relative up to the 4th civil degree",
  "Social worker (DSWD or local government)",
  "Police officer",
  "Punong Barangay or Kagawad",
  "Lawyer, counselor, therapist or healthcare provider",
  "At least two concerned citizens who personally know about the incident",
];

export const BPO_STEPS: GuideStep[] = [
  { title: "Fill out the written BPO application", detail: "It's separate from the VAWC report form." },
  {
    title: "The Punong Barangay reviews and signs it",
    detail: "An available Barangay Kagawad signs if the Punong Barangay is away.",
  },
  { title: "The order is sent to the respondent and the police", detail: "The police help enforce it." },
];
