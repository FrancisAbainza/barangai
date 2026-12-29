"""Builds the portal's user manual (knowledge base) PDF from manual.md. Needs reportlab.

    python build_manual.py <manual.md> <logo.png> <out.pdf>

Markup (one block per line, blank lines are ignored except to end a list or table):
    @version 1.5 · December 2026     shown on the cover
    @part Resident Guide             starts a part on a new page
    # Complaints                     chapter, numbered automatically
    ## About the Complaint page      section, numbered automatically
    ### How do I create an account?  question or small heading, not numbered
    - item        1. step            lists
    > IMPORTANT: text                callout, also > NOTE:
    | A | B |                        table, whose second line is |---|---|
    **bold**                         works everywhere except in tables
"""
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, Flowable, Frame, NextPageTemplate, PageBreak, PageTemplate,
    Paragraph, Spacer, Table,
)
from reportlab.platypus.tableofcontents import TableOfContents

# Arial and Liberation Sans have the same character widths, so either gives the same page breaks.
FONT_CANDIDATES = [
    ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
    ("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
     "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
    ("/Library/Fonts/Arial.ttf", "/Library/Fonts/Arial Bold.ttf"),
]
NAVY, BLUE, GOLD, RED = HexColor("#11203f"), HexColor("#2d539f"), HexColor("#eab308"), HexColor("#b91c1c")
TEXT, MUTED, LINE, STRIPE = HexColor("#1f2328"), HexColor("#5b6470"), HexColor("#dde2ea"), HexColor("#f5f7fa")
CALLOUTS = {"IMPORTANT": (RED, HexColor("#fdf0f0")), "NOTE": (BLUE, HexColor("#eef3fb"))}

PAGE_W, PAGE_H = A4
MARGIN_X, MARGIN_TOP, MARGIN_BOTTOM = 22 * mm, 68.4, 68.4
WIDTH = PAGE_W - 2 * MARGIN_X
# Column widths by number of columns.
COLUMN_FRACTIONS = {
    2: (0.30, 0.70), 3: (0.16, 0.42, 0.42), 4: (0.37, 0.21, 0.21, 0.21), 5: (0.23, 0.27, 0.16, 0.11, 0.23),
}
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"]


def style(name, size, leading, color=TEXT, bold=False, **kwargs):
    return ParagraphStyle(
        name, fontName="Manual-Bold" if bold else "Manual", fontSize=size, leading=leading, textColor=color, **kwargs
    )


BODY = style("Body", 10, 15.5, spaceAfter=7.5)
# For a line like "To register as a resident:", which stays on the same page as its list.
INTRO = style("Intro", 10, 15.5, spaceAfter=7.5, keepWithNext=1)
BULLET = style("Bullet", 10, 15.5, leftIndent=21.6, bulletIndent=7.6, spaceAfter=2.6,
               bulletFontName="Manual-Bold", bulletFontSize=10, bulletColor=BLUE)
STEP = style("Step", 10, 15.5, leftIndent=21.6, bulletIndent=3.6, spaceAfter=3.5,
             bulletFontName="Manual-Bold", bulletFontSize=9.6, bulletColor=BLUE)
EYEBROW = style("Eyebrow", 8.3, 11, BLUE, True, spaceBefore=26, spaceAfter=3, keepWithNext=1)
H1 = style("Chapter", 20, 26, NAVY, True, spaceAfter=4, keepWithNext=1)
H2 = style("Section", 13, 17, BLUE, True, spaceBefore=15, spaceAfter=7, keepWithNext=1)
H3 = style("Question", 10.8, 14, NAVY, True, spaceBefore=12, spaceAfter=3, keepWithNext=1)
CELL = style("Cell", 8.5, 12)
CELL_HEAD = style("CellHead", 8.5, 12, white, True)
TOC_TITLE = style("TocTitle", 23, 28, NAVY, True, leftIndent=6, spaceAfter=3.6)
TOC_PART = style("TocPart", 10.5, 15, BLUE, True, spaceBefore=9)
TOC_CHAPTER = style("TocChapter", 10, 14, leftIndent=14, spaceBefore=1.6)


def markup(text):
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escape(text))


class PartBanner(Flowable):
    def __init__(self, number, title):
        super().__init__()
        self.number, self.title, self.width, self.height = number, title, WIDTH, 75

    def wrap(self, *_):
        return self.width, self.height

    def getSpaceAfter(self):
        return 32

    def draw(self):
        c = self.canv
        c.setFillColor(NAVY)
        c.rect(0, 0, self.width, self.height, stroke=0, fill=1)
        c.setStrokeColor(GOLD)
        c.setLineWidth(3)
        c.line(0, 0, self.width, 0)
        c.setFillColor(GOLD)
        c.setFont("Manual-Bold", 9)
        c.drawString(16, self.height - 22.5, f"PART {ROMAN[self.number - 1]}")
        c.setFillColor(white)
        c.setFont("Manual-Bold", 22)
        c.drawString(16, self.height - 47.5, self.title)


class Rule(Flowable):
    """The gold line under a chapter title."""

    def __init__(self):
        super().__init__()
        self.keepWithNext = 1

    def wrap(self, *_):
        return WIDTH, 1.2

    def getSpaceAfter(self):
        return 3

    def draw(self):
        self.canv.setStrokeColor(GOLD)
        self.canv.setLineWidth(1.2)
        self.canv.line(0, 0.6, WIDTH, 0.6)


class ManualTemplate(BaseDocTemplate):
    """Collects the headings for the contents page and the PDF's bookmarks."""

    def afterFlowable(self, flowable):
        entry = getattr(flowable, "toc_entry", None)
        if not entry:
            return
        level, text = entry
        key = f"h{self.seq.nextf('heading')}"
        self.canv.bookmarkPage(key)
        self.canv.addOutlineEntry(text, key, level, closed=level > 0)
        if level < 2:
            self.notify("TOCEntry", (level, escape(text), self.page, key))


def make_table(rows):
    fractions = COLUMN_FRACTIONS.get(len(rows[0])) or [1 / len(rows[0])] * len(rows[0])
    data = [[Paragraph(markup(cell), CELL_HEAD if i == 0 else CELL) for cell in row] for i, row in enumerate(rows)]
    return Table(data, colWidths=[f * WIDTH for f in fractions], repeatRows=1, spaceAfter=9, style=[
        ("BACKGROUND", (0, 0), (-1, 0), BLUE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, STRIPE]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5.1), ("BOTTOMPADDING", (0, 0), (-1, -1), 5.1),
    ])


def make_callout(label, text):
    color, fill = CALLOUTS[label]
    head = Paragraph(label, style("CalloutLabel", 8.3, 12, color, True, spaceAfter=3))
    return Table([[[head, Paragraph(markup(text), style("CalloutBody", 10, 15.5))]]], colWidths=[WIDTH],
                 spaceBefore=6, spaceAfter=10, style=[
        ("BACKGROUND", (0, 0), (-1, -1), fill), ("LINEBEFORE", (0, 0), (0, -1), 3, color),
        ("LEFTPADDING", (0, 0), (-1, -1), 12), ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 9), ("BOTTOMPADDING", (0, 0), (-1, -1), 11),
    ])


def parse(lines):
    """Returns the manual's version and its flowables."""
    story, version, part, part_title, chapter, section = [], "", 0, "", 0, 0
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        i += 1
        if not line:
            continue
        if line.startswith("@version "):
            version = line[9:]
        elif line.startswith("@part "):
            part, part_title = part + 1, line[6:]
            banner = PartBanner(part, part_title)
            banner.toc_entry = (0, f"Part {ROMAN[part - 1]}: {part_title}")
            story += [PageBreak(), banner]
        elif line.startswith("# "):
            chapter, section = chapter + 1, 0
            title = Paragraph(f"{chapter}. {markup(line[2:])}", H1)
            title.toc_entry = (1, f"{chapter}. {line[2:]}")
            story += [Paragraph(f"{escape(part_title.upper())} · CHAPTER {chapter}", EYEBROW), title, Rule()]
        elif line.startswith("## "):
            section += 1
            heading = Paragraph(f"{chapter}.{section} {markup(line[3:])}", H2)
            heading.toc_entry = (2, f"{chapter}.{section} {line[3:]}")
            story.append(heading)
        elif line.startswith("### "):
            story.append(Paragraph(markup(line[4:]), H3))
        elif line.startswith("> "):
            label, text = line[2:].split(": ", 1)
            story.append(make_callout(label, text))
        elif line.startswith("|"):
            rows = [line]
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i].strip())
                i += 1
            story.append(make_table([[c.strip() for c in row.strip("|").split("|")] for row in rows[:1] + rows[2:]]))
        elif re.match(r"(-|\d+\.) ", line):
            i -= 1
            while i < len(lines) and (item := re.match(r"(-|\d+\.) (.+)", lines[i].strip())):
                bullet = item[1] == "-"
                story.append(Paragraph(markup(item[2]), BULLET if bullet else STEP, bulletText="•" if bullet else item[1]))
                i += 1
            story.append(Spacer(1, 4.5))
        else:
            story.append(Paragraph(markup(line), INTRO if line.endswith(":") else BODY))
    return version, story


def draw_cover(logo, version):
    def draw(c, _doc):
        middle = PAGE_W / 2
        split = PAGE_H - 539
        c.setFillColor(NAVY)
        c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
        c.setFillColor(BLUE)
        c.rect(0, 0, PAGE_W, split, stroke=0, fill=1)
        c.setFillColor(GOLD)
        c.rect(0, split - 2, PAGE_W, 4, stroke=0, fill=1)
        c.drawImage(logo, middle - 87.9, PAGE_H - 260.8, 175.8, 175.8, mask="auto", preserveAspectRatio=True)
        for text, font, size, color, top in [
            ("REPUBLIC OF THE PHILIPPINES  ·  CITY OF CARMONA, CAVITE", "Manual-Bold", 9.2, HexColor("#c9d3ea"), 300.2),
            ("Barangay Maduya Portal", "Manual-Bold", 31, white, 346.7),
            ("User Manual (Knowledge Base)", "Manual-Bold", 21, GOLD, 380.4),
            ("The complete guide to the barangay's website and online services,", "Manual", 12, white, 595.8),
            ("for residents and barangay administrators", "Manual", 12, white, 615.6),
            ("Barangay Maduya, City of Carmona, Cavite", "Manual", 9.6, HexColor("#dce4f5"), 768.4),
            (f"Version {version}", "Manual", 9.6, HexColor("#dce4f5"), 785.4),
        ]:
            c.setFillColor(color)
            c.setFont(font, size)
            c.drawCentredString(middle, PAGE_H - top, text)
    return draw


def draw_page(c, doc):
    c.setFillColor(BLUE)
    c.rect(0, PAGE_H - 5, PAGE_W, 5, stroke=0, fill=1)
    c.setFillColor(MUTED)
    c.setFont("Manual", 8.3)
    c.drawCentredString(PAGE_W / 2, PAGE_H - 809.2, f"Page {doc.page}")


def register_fonts():
    for regular, bold in FONT_CANDIDATES:
        if Path(regular).exists() and Path(bold).exists():
            pdfmetrics.registerFont(TTFont("Manual", regular))
            pdfmetrics.registerFont(TTFont("Manual-Bold", bold))
            pdfmetrics.registerFontFamily("Manual", normal="Manual", bold="Manual-Bold", italic="Manual", boldItalic="Manual-Bold")
            return
    sys.exit("Neither Arial nor Liberation Sans was found. Add its path to FONT_CANDIDATES.")


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    source, logo, out = sys.argv[1:]
    register_fonts()
    version, body = parse(Path(source).read_text(encoding="utf-8").splitlines())

    toc = TableOfContents(levelStyles=[TOC_PART, TOC_CHAPTER], dotsMinLevel=-1)
    toc.tableStyle = [("VALIGN", (0, 0), (-1, -1), "TOP")] + [
        (f"{side}PADDING", (0, 0), (-1, -1), 0) for side in ("LEFT", "RIGHT", "TOP", "BOTTOM")
    ]
    frame = Frame(MARGIN_X, MARGIN_BOTTOM, WIDTH, PAGE_H - MARGIN_TOP - MARGIN_BOTTOM, 0, 0, 0, 0)
    doc = ManualTemplate(
        out, pagesize=A4, title="Barangay Maduya Portal User Manual (Knowledge Base)", author="Barangay Maduya",
        subject="How to use the Barangay Maduya Portal: resident services, administration and reference",
        keywords="Barangay Maduya, portal, user manual, document request, complaint, court reservation, "
                 "community hub, resident verification, RBIM",
        creator="Barangay Maduya Portal",
    )
    doc.addPageTemplates([
        PageTemplate("cover", [frame], onPage=draw_cover(logo, version)),
        PageTemplate("page", [frame], onPage=draw_page),
    ])
    doc.multiBuild([
        NextPageTemplate("page"), Spacer(1, 1), PageBreak(), Paragraph("Contents", TOC_TITLE), toc, *body,
    ])
    print(f"{out}: {doc.page} pages, version {version}")


if __name__ == "__main__":
    main()
