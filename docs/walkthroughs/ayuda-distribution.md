# Ayuda distribution

This traces an ayuda program through the code in the order it runs, from the draft to the last claim. The names of the functions are used instead of line numbers.

The files:

- [actions/ayuda.ts](../../src/actions/ayuda.ts): every read and write. All but `getMyAyuda` start with `requireAdmin`.
- [lib/pages/ayuda.ts](../../src/lib/pages/ayuda.ts): the rules without a database (who matches, who shares a stub, stub numbers), shared by the server and the pages.
- [lib/ayuda.ts](../../src/lib/ayuda.ts): finds the programs a resident is listed in.
- [components/ayuda-distribution/](../../src/components/ayuda-distribution/): the pages, dialogs and printouts.

## 1. The draft

**New Program** opens `CreateAyudaProgramDialog` (`?dialog=create-ayuda-program`). `createAyudaProgram` saves a **Draft**, which residents can't see, and the browser goes to `/portal/ayuda-distribution/<id>`. The schedule can stay blank for now. **Location** pins the venue on a map (`MapPicker`) and is always optional, since ayuda can be given house to house. **Given To** decides who shares a stub: each person, household or family. It can't change while anyone is listed, since the masterlist is grouped by it.

## 2. The masterlist

**Add from the RBIM** shows a preview from `previewAyudaFromRbim` that loads again with each filter. Both the preview and `addAyudaFromRbim` call `findRbimMatches`:

1. `getRbimPeople` reads `rbim_records` and gives each person a key from their name and birth date (`getPersonKey`). RBIM records have no id, since each upload replaces them all.
2. `groupPeople` puts those who share a stub together, using `getGroupKey`. A household is its number and purok together. A family is its family number alone, which has to be unique in the barangay, so a member who lives in another house still shares the family's stub. The head goes first (the oldest one, if the family has a head in each house), or else the oldest member. People without the number are listed alone. The preview says how many those are, and shows the household numbers of a family that lives in more than one house (`getSeparateHouseholds`).
3. `matchesCriteria` checks the sector, purok and age. A household or family matches if anyone in it does. The age filters are only shown for programs given to each person. "Senior" also matches anyone aged 60 and up, since the RBIM may be older than their birthday. `matchesIncomes` then checks the monthly income, which for a household or family is its members' combined. The RBIM has only ranges, so `getCombinedIncome` adds up the middle of each one. The dialog shows the total, since it's an estimate. "No income recorded" matches a person, or a group where no one has one.
4. `getListedGroupChecker` skips those already on the masterlist or removed from it. It compares the people as well as the group, since an RBIM upload can change the numbers.

Each row of `ayuda_beneficiaries` is one stub. For a household or family, it has the details of the head, and the others are copied into its `members`. `formatRecipientName` shows it as "Dela Cruz Family", after the last name of the head.

The dialog can search the list by name and tick only some of them. `addAyudaFromRbim` then gets their keys, or adds everyone if none are ticked. It matches again on the server rather than taking the list from the browser. The details are copied into `ayuda_beneficiaries`, so a later RBIM upload doesn't change the masterlist. A unique index on the program and person key keeps two admins from listing someone twice, and another on the program and `groupKey` does the same for a household or family.

This is the only way to add anyone. No one outside the RBIM can be added, since it's the barangay's census. The RBIM may be outdated, so staff check the list and remove those who don't qualify with `removeAyudaBeneficiary`. The row stays as **Removed** with its reason, and can be put back. **Clear** (`clearAyudaMasterlist`) deletes every entry of a draft, including removed ones, to start over.

## 3. Publishing

`publishAyudaProgram` needs a complete schedule (`getScheduleError`) and at least one beneficiary. In one `db.batch` it numbers the beneficiaries by surname and sets the program to **Scheduled**. If two admins publish at once, the second finds no draft and changes nothing.

`notifyAyudaBeneficiaries` ([lib/notify.ts](../../src/lib/notify.ts)) then finds the beneficiaries' accounts by email and name (`getAyudaIdentityKey`) and notifies them in batches of 100. Every member of a listed household or family with an account is notified. The rest are told outside the portal, with **Post announcement** (the news form, filled in) and **Copy unclaimed mobile numbers**.

From here on, `takeStubNumbers` gives out numbers from the program's `lastStubNumber`, so a cancelled number is never used again. People added later get a stub and a notification right away.

**Print** opens `/ayuda-print/<id>` with the stubs (one for each household or family, naming everyone who can claim with it), the logbook for signatures, or the unclaimed list. It's outside `/portal` because the portal layout has a fixed height, which would cut off the printed pages.

## 4. Distribution day

Staff search by stub number or name, including the names of members (`getAyudaBeneficiaries`). A cancelled stub finds its owner too, and says it was cancelled.

**Release** saves who claimed and how their identity was verified. Any listed member of the household or family can claim (`claimedByMember`). If someone outside the list is claiming, it also needs their name, the reason, who approved it and a document. `releaseAyuda` puts its conditions in the `UPDATE` itself: still unclaimed, with the stub staff saw, in a scheduled program. If two staff release the same stub, only the first goes through, and the other is told it was already claimed.

The beneficiary is notified, also when someone else claimed, so they can report a wrong claim. `undoAyudaRelease` corrects a mistake, with a reason.

**Reissue stub** (`reissueAyudaStub`) replaces a lost stub's number and keeps the old one in `previousStubNumbers`.

## 5. Unclaimed ayuda and closing

**Remind unclaimed** notifies those left of the deadline. Releasing after the deadline shows a warning but isn't blocked. **Complete** closes the program, and **Cancel program** needs a reason, which beneficiaries see. After either, nothing in the masterlist can change. Only drafts can be deleted.

## What residents see

`getMyAyuda` calls `getAyudaOfUser`, which matches the resident's verified profile with the masterlists. It also looks in `members`, so a whole family sees its stub. It returns the stub, schedule, map location, claim status and who in their household or family can claim, and nothing about how they were chosen or other beneficiaries. The assistant's `getMyAyuda` tool uses the same function.

If the program has a location, its details show it on a map with **Directions** (`MapView`), unless the program was cancelled.
