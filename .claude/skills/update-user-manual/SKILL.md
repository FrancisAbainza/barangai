---
name: update-user-manual
description: Update and rebuild the portal's two user manual PDFs, the detailed knowledge base one (docs/barangay-maduya-portal-user-manual-knowledge-base.pdf) from its source, manual.md, and the short illustrated one for residents and admins to read (docs/barangay-maduya-portal-user-manual.pdf). Use when asked to update either manual, or when a change to a page, form, status, role, fee, limit or label makes them wrong. The detailed one is the AI Assistant's knowledge base, so outdated text there gives residents wrong answers.
---

# Update the user manuals

There are two: the **user manual (knowledge base)**, which the AI Assistant answers from, and the short, illustrated **user manual** for people to read.

## The user manual (knowledge base)

- `manual.md` in this folder is the source. Edit it, never the PDF.
- `scripts/build_manual.py` turns it into the PDF. The markup is described at the top of that file.
- `docs/barangay-maduya-portal-user-manual-knowledge-base.pdf` is the published copy.

### Steps

1. **Find what changed** since the manual's last update, including uncommitted work:
   ```bash
   git log -1 --format=%h -- .claude/skills/update-user-manual/manual.md docs/barangay-maduya-portal-user-manual-knowledge-base.pdf
   git log --stat <that commit>..HEAD -- src
   git status --short src
   ```
2. **Confirm each change in the code.** Button names, statuses, limits and roles must match what the portal shows, so read the component rather than relying on commit messages.
3. **Edit `manual.md`.** Search for every mention first, since one fact often appears in the resident guide, the admin guide, the reference tables, the FAQ and the glossary.
4. **Raise the version** in the `@version` line at the top.
5. **Build to a temporary folder:**
   ```bash
   python .claude/skills/update-user-manual/scripts/build_manual.py .claude/skills/update-user-manual/manual.md public/images/logo.png <folder>/manual.pdf
   ```
   If reportlab is missing, run `python -m pip install reportlab`.
6. **Compare it with the published copy.** Only your changes, the version and shifted page numbers should differ:
   ```bash
   pdftotext docs/barangay-maduya-portal-user-manual-knowledge-base.pdf <folder>/old.txt
   pdftotext <folder>/manual.pdf <folder>/new.txt
   diff <folder>/old.txt <folder>/new.txt
   ```
7. **Look at the pages you changed**, and the contents page if you added a chapter.
8. **Copy it** over the PDF in `docs/`.
9. **Tell the user to upload it** in Barangay Settings → AI Assistant Knowledge Base and to remove the old copy there. Uploading adds a document and doesn't replace the old one, so the assistant would otherwise use both.

### Writing rules

- Write for residents with no technical background: short sentences, and the exact button and field names in **bold**.
- Don't include values admins can change, such as fees, court rates, hotlines, the GCash number and officials. Say where the portal shows them instead.
- Refer to sections by name, not number, since numbers are automatic and shift.
- Make each section understandable alone and repeat its subject ("a court reservation", not "it"). The assistant retrieves short passages without the text around them.
- Give a common question its own `###` heading in the FAQ chapter, worded the way a resident would ask it. Add the Filipino wording in parentheses when residents are likely to ask in Filipino.

## The user manual

`docs/barangay-maduya-portal-user-manual.pdf` is short and has screenshots, for people to read: phone screenshots for residents, then desktop ones for admins. Don't upload it to the AI Assistant's knowledge base, which has the detailed one. Update it too when a change affects its steps or screenshots, and keep it short.

1. Edit `user-manual/user-manual.html`. Each `<section class="page">` is one A4 page, and text that doesn't fit is cut off. A new page also needs a line in the contents. Page numbers fill in by themselves, and an empty link such as `<a href="#gcash"></a>` becomes "page 7".
2. If a screen changed, retake its pictures with the dev server running. Without names, this takes all of them:
   ```bash
   node .claude/skills/update-user-manual/user-manual/capture.mjs admin-home court-form
   ```
   It shows the real pages with the made-up data in `sample-page.tsx`, on a temporary route it deletes afterwards. Don't put real residents' data or the real GCash number there. If a type or import changed, copy the file to `src/app/ui-check/page.tsx`, run `npx tsc --noEmit`, and delete the copy.
3. Build it with Chrome (on Windows, use full paths), then look at every page:
   ```bash
   chrome --headless=new --no-pdf-header-footer --print-to-pdf=<repo>/docs/barangay-maduya-portal-user-manual.pdf file:///<repo>/.claude/skills/update-user-manual/user-manual/user-manual.html
   ```
