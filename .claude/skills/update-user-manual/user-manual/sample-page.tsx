"use client";

// The user manual's screenshots: the portal's real pages with made-up data and a pretend signed-in user.
// capture.mjs copies this to src/app/ui-check/page.tsx while it runs, then deletes the copy.
// ?screen=<name> picks the page, and admin-* screens are a super admin's.
import { Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ClerkInstanceContext, useClerk } from "@clerk/shared/react";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";
import {
  Bell, FileText, HandHeart, Home, Megaphone, MessageSquareWarning, ScrollText, Settings, ShieldCheck, SportShoe, Store, Users,
} from "lucide-react";
import AdminHome from "@/components/home/admin-home";
import ResidentHome from "@/components/home/resident-home";
import AdminDocumentRequest from "@/components/document-request/admin-document-request";
import ResidentDocumentRequest from "@/components/document-request/resident-document-request";
import AdminComplaint from "@/components/complaint/admin-complaint";
import ResidentComplaint from "@/components/complaint/resident-complaint";
import AdminCourtReservation from "@/components/court-reservation/admin-court-reservation";
import ResidentCourtReservation from "@/components/court-reservation/resident-court-reservation";
import AdminCommunityHub from "@/components/community-hub/admin-community-hub";
import AyudaProgramDetail from "@/components/ayuda-distribution/ayuda-program-detail";
import ResidentAyudaDistribution from "@/components/ayuda-distribution/resident-ayuda-distribution";
import ResidentNotifications from "@/components/notifications/resident-notifications";
import PushNotificationToggle from "@/components/notifications/push-notification-toggle";
import ResidentProfileSection from "@/components/verification/resident-profile-section";
import CreateNewsDialog from "@/components/news/create-news-dialog";
import NewsList from "@/components/news/news-list";
import AnalyticsDashboard from "@/components/analytics/analytics-dashboard";
import UserManagementTable from "@/components/user-management/user-management-table";
import BarangaySettings from "@/components/barangay-settings/barangay-settings";
import AuditLogsTable from "@/components/audit-logs/audit-logs-table";
import PageHeader from "@/components/page-header";
import PortalHeader from "@/components/portal-header";
import PortalSidebar from "@/components/portal-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AiAssistantWidget } from "@/features/assistant/ui/assistant-widget";
import { getCurrentMonth, shiftMonth } from "@/lib/pages/analytics";
import { DEFAULT_CLEARANCE_PURPOSE_FEES } from "@/lib/pages/document-requests";
import type { DocumentRequestWithRequester } from "@/actions/document-requests";
import type { ComplaintWithComplainant } from "@/actions/complaints";
import type { CourtReservationWithRequester } from "@/actions/court-reservations";
import type { RbimResident } from "@/actions/walk-ins";
import type { AyudaBeneficiaryRow, AyudaProgramWithCounts } from "@/actions/ayuda";
import type { ManagedUser } from "@/actions/user-management";
import type { MonthlyAnalytics } from "@/actions/analytics";
import type { AdminReviewCounts, NeedsAttentionItem } from "@/actions/home";
import type { NewsWithAuthor } from "@/actions/news";
import type { AuditLogWithActor } from "@/lib/audit";
import type { MyAyuda } from "@/lib/ayuda";
import type { ReviewQueue } from "@/lib/review-queue";
import type { Notification } from "@/db/schema";

const daysAgo = (days: number, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 3_600_000);
const email = (name: string) => `${name.toLowerCase().replaceAll(" ", ".")}@example.com`;
const ADMIN = "Maria Santos";
const AVATAR = "/images/logo.png";
const place = { coordinates: { lat: 14.3123, lng: 121.0415 }, address: "Maduya, City of Carmona, Cavite" };

const request = (
  id: number, name: string, documentType: DocumentRequestWithRequester["documentType"],
  status: DocumentRequestWithRequester["status"], days: number, more: Partial<DocumentRequestWithRequester> = {}
): DocumentRequestWithRequester => ({
  id, documentType, status, requesterId: `user-${id}`, requesterName: name, requesterEmail: email(name),
  purpose: "Clearance for Local Employment", otherPurpose: null, situationDescription: null, paymentReceipt: [],
  paymentReferenceNumber: null, receiptIssues: null, supportingDocuments: [], proofOfEligibility: [],
  eligibleForFreeCertification: false, receiveVia: "Pickup at Barangay Hall", handlerId: status === "Pending" ? null : "admin",
  handlerName: status === "Pending" ? null : ADMIN, encodedBy: null, encoderName: null, officialReceiptNumber: null, cashAmount: null, readyForPickupAt: null, pickupMessage: null, pickupAttachments: [],
  rejectionReason: null, rejectionAttachments: [], claimedAt: null, createdAt: daysAgo(days), updatedAt: daysAgo(days), ...more,
});
const myRequest = request(12, "Juan Dela Cruz", "Barangay Clearance", "Ready for Pickup", 2, {
  pickupMessage: "Your clearance is ready. Please bring a valid ID and your payment.",
});
const requests = [
  request(31, "Juan Dela Cruz", "Barangay Clearance", "Pending", 3, {
    paymentReceipt: [{ key: "sample", name: "gcash-receipt.png", type: "document" }], paymentReferenceNumber: "1234567890123",
    receiptIssues: ["The resident paid ₱100.00, which is more than the amount due (₱60.00)."],
  }),
  request(32, "Ana Reyes", "Certificate of Residency", "Pending", 2, { purpose: "School Requirement", encodedBy: "admin", encoderName: ADMIN }),
  request(33, "Pedro Ramos", "Certificate of Indigency", "Processing", 1),
  request(30, "Liza Garcia", "Solo Parent Certification", "Ready for Pickup", 4),
  request(29, "Carlo Mendoza", "Barangay Clearance", "Claimed", 6),
];

const complaint = (
  id: number, name: string, subject: string, category: ComplaintWithComplainant["category"],
  priority: ComplaintWithComplainant["priority"], status: ComplaintWithComplainant["status"], days: number,
  more: Partial<ComplaintWithComplainant> = {}
): ComplaintWithComplainant => ({
  id, subject, category, priority, status, complainantId: `user-${id}`, complainantName: name, complainantEmail: email(name),
  description: "The streetlight near the corner hasn't worked for a week, and the road is dark at night.", location: place,
  evidence: [], handlerId: status === "Pending" ? null : "admin", handlerName: status === "Pending" ? null : ADMIN,
  encodedBy: null, encoderName: null, resolutionMessage: null, resolutionAttachments: [], dismissalReason: null, dismissalAttachments: [], aiInsight: null,
  createdAt: daysAgo(days), updatedAt: daysAgo(days), followerCount: 0, isFollowing: false, ...more,
});
const complaints = [
  complaint(21, "Liza Garcia", "Open manhole near the school", "Infrastructure", "Urgent", "Pending", 1, { followerCount: 3 }),
  complaint(18, "Juan Dela Cruz", "Broken streetlight", "Infrastructure", "Medium", "Pending", 3, { followerCount: 2 }),
  complaint(17, "Ana Reyes", "Uncollected garbage", "Sanitation", "Medium", "In Progress", 4),
  complaint(15, "Pedro Ramos", "Loud videoke at night", "Noise", "Low", "Resolved", 8),
];

const reservation = (
  id: number, name: string, date: string, startTime: number, purpose: string, status: CourtReservationWithRequester["status"],
  more: Partial<CourtReservationWithRequester> = {}
): CourtReservationWithRequester => ({
  id, date, startTime, purpose, status, durationHours: 2, totalAmount: "200", requesterId: `user-${id}`, requesterName: name,
  requesterEmail: email(name), gcashPayment: [{ key: "sample", name: "gcash-receipt.png", type: "document" }],
  paymentReferenceNumber: "1234567890123", receiptIssues: [], encodedBy: null, encoderName: null, officialReceiptNumber: null, cashAmount: null, handlerId: null, handlerName: null, rejectionReason: null,
  approvalMessage: null, approvalAttachments: [], rejectionAttachments: [], refundNote: null, refundReceipt: [], createdAt: daysAgo(2), updatedAt: daysAgo(2), ...more,
});
const reservations = [
  reservation(14, "Carlo Mendoza", "2027-01-09", 960, "Basketball practice", "Pending"),
  reservation(15, "Ana Reyes", "2027-01-10", 540, "Volleyball training", "Pending"),
  reservation(13, "Pedro Ramos", "2027-01-07", 1080, "Zumba class", "Approved", { handlerId: "admin", handlerName: ADMIN }),
  reservation(11, "Liza Garcia", "2026-12-27", 600, "Birthday game", "Expired"),
];

const business = (id: number, name: string, owner: string, category: string, status: string, days: number) => ({
  id, name, category, status, description: "Home-cooked meals and merienda, dine in or take out.", customCategory: null,
  contactNumber: "09XXXXXXXXX", socialMediaLink: null, operatingHours: { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], open: "08:00", close: "18:00" },
  photos: [], permit: [{ key: "sample", name: "business-permit.pdf", type: "document" }], location: place, ownerId: `user-${id}`,
  ownerName: owner, ownerEmail: email(owner), encodedBy: null, encoderName: null, handlerId: null, handlerName: null, rejectionReason: null, rejectionAttachments: [],
  createdAt: daysAgo(days), updatedAt: daysAgo(days),
});
const businesses = [
  business(9, "Nena's Karinderya", "Nena Cruz", "Food & Beverage", "Pending", 2),
  business(8, "Ramos Vulcanizing", "Pedro Ramos", "Automotive", "Pending", 1),
  business(6, "Garcia Sari-Sari Store", "Liza Garcia", "Retail", "Verified", 9),
];

const program: AyudaProgramWithCounts = {
  id: 3, name: "Rice Assistance", assistance: "5 kg of rice", description: "For households with a senior citizen.", criteria: null,
  givenTo: "Household", distributionDate: "2027-01-09", startTime: "08:00", endTime: "12:00", venue: "Maduya Covered Court",
  location: null, claimDeadline: "2027-01-16", status: "Scheduled", cancellationReason: null, lastStubNumber: 48, authorId: "admin",
  createdAt: daysAgo(5), updatedAt: daysAgo(1), listed: 48, claimed: 12, removed: 1,
};
const beneficiary = (stubNumber: number, firstName: string, lastName: string, status: AyudaBeneficiaryRow["status"]): AyudaBeneficiaryRow => ({
  id: stubNumber, programId: 3, personKey: String(stubNumber), lastName, firstName, middleName: null, extensionName: null,
  dateOfBirth: "1958-03-02", address: "Purok 3, Maduya", purok: "Purok 3", householdNumber: String(stubNumber), familyNumber: null,
  groupKey: String(stubNumber),
  members: [{ name: `${lastName}, Ana`, personKey: "m", firstName: "Ana", lastName, dateOfBirth: null, relationship: "Spouse", mobileNumber: null, email: "" }],
  sectorCode: "Senior", mobileNumber: null, email: null, status, removalReason: null, stubNumber, previousStubNumbers: [],
  claimedAt: status === "Claimed" ? daysAgo(0, 1) : null, releasedBy: null, releasedByName: status === "Claimed" ? ADMIN : null,
  verificationMethod: null, verificationNote: null, claimedByMember: null, representativeName: null, representativeReason: null,
  approvedBy: null, authorizationDocuments: [], createdAt: daysAgo(5), updatedAt: daysAgo(1),
});
const beneficiaries = [
  beneficiary(11, "Rosa", "Bautista", "Claimed"), beneficiary(12, "Juan", "Dela Cruz", "Unclaimed"),
  beneficiary(13, "Liza", "Garcia", "Unclaimed"), beneficiary(14, "Carlo", "Mendoza", "Claimed"),
];
const myAyuda: MyAyuda[] = [{
  ...program, description: "", claimedAt: null, claimedByMember: null, representativeName: null, stubNumber: 12,
  claimants: ["Dela Cruz, Juan", "Dela Cruz, Ana"], programStatus: "Scheduled", claimStatus: "Unclaimed",
}];

const rbimResident = (name: string, purok: string, dateOfBirth: string, hasAccount: boolean): RbimResident => ({
  key: name, name, address: `${purok}, Maduya, City of Carmona, Cavite`, dateOfBirth, mobileNumber: null, hasAccount,
});
const rbimResidents = [
  rbimResident("Cruz, Nena", "Purok 1", "1971-06-14", false), rbimResident("Dela Cruz, Ana", "Purok 3", "1960-09-21", false),
  rbimResident("Dela Cruz, Juan", "Purok 3", "1958-03-02", true),
];

const managedUser = (fullName: string, role: string, status: ManagedUser["residentProfileStatus"], days: number): ManagedUser => ({
  id: fullName, fullName, email: email(fullName), imageUrl: AVATAR, role, residentProfileStatus: status, banned: false,
  createdAt: +daysAgo(days), lastSignInAt: +daysAgo(1),
});
const users = [
  managedUser("Juan Dela Cruz", "resident", "Verified", 20), managedUser("Ana Reyes", "resident", "Verified", 25),
  managedUser("Pedro Ramos", "resident", "Unverified", 3), managedUser("Jose Rivera", "admin", null, 60),
];

const log = (
  id: number, actorName: string, action: AuditLogWithActor["action"], entityType: AuditLogWithActor["entityType"], summary: string, hours: number
): AuditLogWithActor => ({
  id, actorName, action, entityType, summary, actorId: actorName, actorEmail: email(actorName), entityId: "1", changes: [],
  actorRole: actorName === ADMIN ? "superadmin" : "admin", createdAt: daysAgo(0, hours),
});
const logs = [
  log(5, ADMIN, "status-changed", "document-request", "Changed DR-30 (Solo Parent Certification) from Processing to Ready for Pickup", 1),
  log(4, "Jose Rivera", "released", "ayuda-program", "Released the ayuda of Bautista, Rosa (AYD-3-11) from \"Rice Assistance\"", 3),
  log(3, "Jose Rivera", "created", "news", "Posted event \"Barangay Clean-up Drive\"", 20),
  log(2, ADMIN, "updated", "barangay-settings", "Updated Court Night Rate", 26),
];

const news: NewsWithAuthor[] = [{
  id: 1, title: "Barangay Clean-up Drive", category: "Event",
  content: "Join us on January 10, 2027, 6:00 AM at the covered court. Bring gloves and a broom.", media: [], attachments: [],
  pinned: true, authorId: "admin", authorName: ADMIN, authorImageUrl: AVATAR, authorRole: "admin", likeCount: 12, dislikeCount: 0,
  userReaction: null, commentCount: 3, createdAt: daysAgo(1), updatedAt: daysAgo(1),
}];

const notification = (id: number, type: Notification["type"], status: string, message: string, hours: number): Notification => ({
  id, type, status, message, userId: "user", referenceId: 12, readAt: id === 3 ? daysAgo(0) : null, createdAt: daysAgo(0, hours),
});
const notifications = [
  notification(1, "document-request", "Ready for Pickup", "Your Barangay Clearance request is now Ready for Pickup.", 0.1),
  notification(2, "ayuda", "Unclaimed", "You're a beneficiary of Rice Assistance. Your stub number is AYD-3-12.", 3),
  notification(3, "court-reservation", "Approved", "Your court reservation for Jan 9, 2027 is now Approved.", 25),
];

const counts = (entries: Record<string, number>) => Object.entries(entries).map(([label, count]) => ({ label, count }));
const analytics: MonthlyAnalytics = {
  trend: Array.from({ length: 12 }, (_, i) => ({
    month: shiftMonth(getCurrentMonth(), i - 11), documentRequests: 14 + i * 2 + (i % 3) * 3, complaints: 6 + ((i * 5) % 7),
    courtReservations: 9 + ((i * 3) % 8), businesses: 1 + (i % 4), newsPosts: 3 + (i % 3), newUsers: 12 + i,
  })),
  documentRequests: {
    byStatus: counts({ Pending: 6, Processing: 4, "Ready for Pickup": 7, Claimed: 21, Rejected: 3, Expired: 1 }),
    byType: counts({ "Barangay Clearance": 19, "Certificate of Residency": 12, "Certificate of Indigency": 11 }),
  },
  complaints: {
    byStatus: counts({ Pending: 2, "In Progress": 3, Resolved: 5, Dismissed: 1 }), byPriority: counts({ Low: 3, Medium: 5, High: 2, Urgent: 1 }),
    byCategory: counts({ Infrastructure: 5, Sanitation: 4, Noise: 2 }),
  },
  courtReservations: { byStatus: counts({ Pending: 2, Approved: 10, Rejected: 1, Expired: 0, Refunded: 1 }), approvedHours: 22, approvedFees: 2600 },
  businesses: { byStatus: counts({ Pending: 2, Processing: 0, Verified: 2, Rejected: 0 }), byCategory: counts({ "Food & Beverage": 3, Automotive: 1 }) },
};

const queue = <T extends { status: string }>(items: T[], first: T): ReviewQueue<T> => {
  const pending = items.filter(({ status }) => status === "Pending").length;
  return { total: items.length + 38, pending, open: pending, left: pending, first, next: first };
};
const attention: NeedsAttentionItem[] = [
  { id: "1", recordId: 21, kind: "complaint", title: complaints[0].subject, subtitle: "Liza Garcia", badge: "Urgent", createdAt: daysAgo(1), href: "#" },
  { id: "2", recordId: 31, kind: "document-request", title: "Barangay Clearance", subtitle: "Juan Dela Cruz", badge: "Pending", createdAt: daysAgo(3), href: "#" },
  { id: "3", recordId: 14, kind: "court-reservation", title: "Basketball practice", subtitle: "Carlo Mendoza", badge: "Pending", createdAt: daysAgo(2), href: "#" },
];
const reviewCounts: AdminReviewCounts = { documentRequests: 2, communityHub: 2, courtReservations: 2, complaints: 2 };

// What the server would answer for each query, by the start of its key.
function answer(key: QueryKey, isAdmin: boolean): unknown {
  const [domain, kind, name, id] = key as [string, string, string, number];
  const list = (items: unknown[]) => ({ items, nextOffset: null, nextPage: null });
  const admin = <T extends { id: number; status: string; createdAt: Date }>(items: T[]) =>
    name === "queue" ? queue(items, items[0]) : name === "view" ? (items.find((item) => item.id === id) ?? null) : list([...items].sort((a, b) => +b.createdAt - +a.createdAt));

  switch (domain) {
    case "document-requests": return isAdmin ? admin(requests) : kind === "view" ? myRequest : list([myRequest]);
    case "complaints": return isAdmin ? admin(complaints) : list([complaints[1]]);
    case "court-reservations": return isAdmin ? admin(reservations) : list([reservations[0]]);
    case "businesses": return admin(businesses);
    case "court-reservation-taken-ranges": return [{ start: 540, end: 720 }];
    case "ayuda": return kind === "mine" ? myAyuda : kind === "program" ? program : kind === "beneficiaries" ? list(beneficiaries) : null;
    case "notifications": return kind === "unread-count" ? 2 : list(notifications);
    case "my-activity-summary":
      return { documentRequests: { total: 2, active: 0 }, complaints: { total: 1, active: 1 }, courtReservations: { total: 1, active: 0 } };
    case "admin-review-counts": return reviewCounts;
    case "admin-needs-attention": return attention;
    case "news": return list(news);
    case "users": return kind === "stats" ? { residents: 214, admins: 5 } : list(users);
    case "rbim-residents": return { found: rbimResidents.length, residents: rbimResidents };
    case "analytics": return kind === "first-month" ? shiftMonth(getCurrentMonth(), -11) : analytics;
    case "audit-logs": return list(logs);
    case "officials": case "knowledge-base-documents": return [];
    case "rbim-document": return { fileKey: "sample", fileName: "rbim-2027.xlsx", uploadedByName: ADMIN, uploadedAt: daysAgo(4) };
    case "barangay-settings":
      return {
        gcashNumber: "09XX-XXX-XXXX", gcashAccountName: "Barangay Maduya", clearancePurposeFees: DEFAULT_CLEARANCE_PURPOSE_FEES,
        additionalTransactionsPurposeFees: { "Tel Net Tower": 500, "Fiber Optic Cable": 500 }, courtDayRate: 100, courtNightRate: 150,
        goal: "Goal", mission: "Mission", vision: "Vision", hotline1: "", hotline2: "", email: "", address: "",
      };
    default: return null;
  }
}

class SampleClient extends QueryClient {
  constructor(private isAdmin: boolean) {
    super({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  }
  // Every query gets its sample answer instead of calling its server action.
  defaultQueryOptions(options: never) {
    const defaulted = super.defaultQueryOptions(options) as unknown as { queryKey: QueryKey; queryFn: unknown };
    defaulted.queryFn = () => answer(defaulted.queryKey, this.isAdmin);
    return defaulted as never;
  }
}

function PretendAccount({ isAdmin, children }: { isAdmin: boolean; children: ReactNode }) {
  const clerk = useClerk();
  const [client] = useState(() => new SampleClient(isAdmin));
  const [fullName, role] = isAdmin ? [ADMIN, "superadmin"] : ["Juan Dela Cruz", undefined];
  const [resources] = useState({ user: { id: "me", fullName, firstName: fullName.split(" ")[0], publicMetadata: { role } } });
  const [pretend] = useState(
    () =>
      new Proxy(clerk, {
        get: (target, key) =>
          key === "loaded" ? true
          : key === "__internal_lastEmittedResources" ? resources
          : key === "addListener" ? () => () => {}
          : Reflect.get(target, key),
      })
  );
  return (
    <ClerkInstanceContext.Provider value={{ value: pretend }}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ClerkInstanceContext.Provider>
  );
}

function Page({ children, action, ...header }: Omit<ComponentProps<typeof PageHeader>, "children"> & { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader {...header}>{action}</PageHeader>
      {children}
    </div>
  );
}

// Titles and descriptions are the same as in src/app/portal/*/page.tsx.
const documents = { icon: FileText, title: "Document Request", description: "Seamless online application and processing of barangay certificates." };
const complaintsPage = { icon: MessageSquareWarning, title: "Complaint Reporting", description: "Track and manage your reported community concerns." };
const court = { icon: SportShoe, title: "Court Reservation", description: "Request and track your court reservation." };
const SCREENS: Record<string, ReactNode> = {
  home: <ResidentHome />,
  documents: <Page {...documents}><ResidentDocumentRequest /></Page>,
  complaint: <Page {...complaintsPage}><ResidentComplaint /></Page>,
  court: <Page {...court}><ResidentCourtReservation /></Page>,
  ayuda: (
    <Page icon={HandHeart} title="Ayuda Distribution" description="See the assistance you're a beneficiary of and when to claim it.">
      <ResidentAyudaDistribution />
    </Page>
  ),
  notifications: (
    <Page icon={Bell} title="Notifications" description="Updates on the status of your requests and submissions. Read notifications are deleted after 30 days.">
      <PushNotificationToggle />
      <ResidentNotifications />
    </Page>
  ),
  "admin-home": <Page icon={Home} title="Home" description="Access barangay services and facilities."><AdminHome /></Page>,
  "admin-documents": <Page {...documents}><AdminDocumentRequest /></Page>,
  "admin-complaint": <Page {...complaintsPage}><AdminComplaint /></Page>,
  "admin-court": <Page {...court}><AdminCourtReservation /></Page>,
  "admin-businesses": (
    <Page icon={Store} title="Community Hub" description="Discover and support local businesses in our business directory.">
      <AdminCommunityHub />
    </Page>
  ),
  "admin-ayuda": <div className="mx-auto w-full max-w-7xl"><AyudaProgramDetail programId={3} /></div>,
  "admin-news": (
    <Page icon={Megaphone} title="News & Announcements" description="Stay informed with the latest updates from Barangay Maduya." action={<CreateNewsDialog />}>
      <NewsList />
    </Page>
  ),
  "admin-analytics": <AnalyticsDashboard />,
  "admin-users": <Page icon={Users} title="User Management" description="Manage users, roles, and permissions"><UserManagementTable /></Page>,
  "admin-settings": <Page icon={Settings} title="Barangay Settings"><BarangaySettings /></Page>,
  "admin-audit": <Page icon={ScrollText} title="Audit Logs" description="A record of the changes admins make in the portal"><AuditLogsTable /></Page>,
};

function Screen() {
  const screen = useSearchParams().get("screen") ?? "home";
  if (screen === "verify") {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 bg-muted/30 px-4 py-8">
        <PageHeader
          icon={ShieldCheck}
          title="Verify your resident identity"
          description="We need to confirm your details before enabling access to the resident portal."
          className="border-0 pb-0"
        />
        <ResidentProfileSection
          userId="user"
          defaultValues={{ firstName: "Juan", lastName: "Dela Cruz", validIdType: "National ID", validIdFront: [], validIdBack: [] }}
        />
      </main>
    );
  }
  return (
    <PretendAccount isAdmin={screen.startsWith("admin-")}>
      <SidebarProvider defaultOpen className="h-svh overflow-hidden">
        <PortalSidebar />
        <SidebarInset className="flex flex-1 flex-col overflow-y-auto">
          <PortalHeader />
          <main className="px-6 py-20 md:py-6 md:pb-30">
            <Suspense>{SCREENS[screen]}</Suspense>
          </main>
        </SidebarInset>
        <AiAssistantWidget />
      </SidebarProvider>
    </PretendAccount>
  );
}

export default function SamplePage() {
  return <Suspense><Screen /></Suspense>;
}
