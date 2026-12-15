export type Fit = 'has' | 'adopt' | 'conflict' | 'none'
export type Status = 'built' | 'progress' | 'designed' | 'roadmap'
export type PaperId = 'movements' | 'account' | 'coverage'
type Pattern = { name: string; what: string; why: string; knowledge: boolean }
export type Borrowing = {
  pattern: string
  fit: Fit
  meaning: string
  rule?: string
  scans: readonly string[]
  analogy: boolean
  question?: string
}
type Place = {
  id: string
  name: string
  status: Status
  today: string
  refs: readonly string[]
  borrowings: readonly Borrowing[]
}
type PaperPage = {
  id: PaperId
  summary: string
  places: readonly Place[]
  homeless: readonly { pattern: string; note: string }[]
  unprecedented: readonly { place: string; note: string }[]
  top: readonly { pattern: string; place: string; line: string }[]
}

export type Look = {
  id: string
  name: string
  beauty: string
  scans: readonly string[]
  details: readonly string[]
}
type Home = { id: string; name: string; status: Status }
type PaperObject = Look & {
  first: boolean
  homes: readonly Home[]
  garner: string
  traits: readonly string[]
}

export const patterns: Readonly<Record<string, Pattern>> = {
  'cards/corner-and-flank-numerals': {
    name: 'Corner and flank numerals',
    what: 'Large numerals sit at corners or run along one edge, away from the text.',
    why: 'A fanned or stacked note shows its corners and edges first, so the value reads without unfolding.',
    knowledge: true,
  },
  'cards/counterfoil-cut-through-ornament': {
    name: 'Counterfoil cut through ornament',
    what: "The note's edge is a wavy cut through a printed ornamental panel, leaving part of the pattern on the note.",
    why: 'The rest likely stayed in the issuing book so a note could be matched to its stub (unverified).',
    knowledge: true,
  },
  'cards/fixed-card-zones': {
    name: 'Fixed card zones',
    what: 'Issuer top left, chip at left just above the middle, number across the middle, expiry and name lower left, network mark lower right, stripe across the top of the back.',
    why: 'Readers, terminals and imprinters touch the ID-1 card at fixed spots, such as a stripe 5.7 mm from the edge.',
    knowledge: true,
  },
  'cards/overprint-and-validity-stamp': {
    name: 'Overprint and validity stamp',
    what: 'A later value or condition is printed in red over the original, diagonally on the face or as an angled boxed stamp, or a call-in clause is set in the body.',
    why: 'Under the 1923 hyperinflation existing stock was revalued in red over the old value, and validity dates bounded emergency money that stayed in use into 1924.',
    knowledge: true,
  },
  'cards/serial-in-its-own-ink': {
    name: 'Serial in its own ink',
    what: 'Serial numbers in a plain roman face and a second colour, often twice or along a flank, reading up or down.',
    why: "Each note is unique for accounting and call-in, and at De Nederlandsche Bank numbering presses replaced a clerk's handwriting with the 1860 series.",
    knowledge: true,
  },
  'cards/terminal-slip-stack': {
    name: 'Terminal slip stack',
    what: 'A single column of merchant and place, outcome and time, amount in bold, card scheme, cut number, reference numbers and a closing instruction; the French slip splits into two columns with no outcome line.',
    why: 'Terminals replaced imprinters; that the slip took over the customer copy and that its reference numbers serve disputes is unverified.',
    knowledge: true,
  },
  'cards/truncated-card-number': {
    name: 'Truncated card number',
    what: 'Receipts print the card number as a run of hash signs or asterisks ending in the last four digits; the model statements use an all-X placeholder.',
    why: 'Receipts are carried off and discarded, and card rules and US law limit how many digits may be printed.',
    knowledge: true,
  },
  'cards/value-in-words-and-numerals': {
    name: 'Value in words and numerals',
    what: 'The value appears as a word line in the largest display type and again in figures.',
    why: 'Two independent statements make a misread or altered value easier to catch.',
    knowledge: true,
  },
  'checks/amount-in-words-and-figures': {
    name: 'Amount in words and figures',
    what: 'The sum appears once in figures at a fixed spot and once spelled out on its own full-width line.',
    why: 'Two independent statements expose a mismatch or a raised digit, and words are much harder to alter.',
    knowledge: true,
  },
  'checks/closed-words-line': {
    name: 'Closed words line',
    what: 'The words line ends in a printed currency word and the writer closes it with a stroke, a fraction over 100 or a terminator such as # or 正.',
    why: 'Nothing can be added before or after the written sum.',
    knowledge: false,
  },
  'checks/code-line-in-a-clear-band': {
    name: 'Code line in a clear band',
    what: 'A single line of machine-readable digits with delimiter glyphs runs along the foot in a band kept free of other print.',
    why: 'Machines sort and post items without keying, and magnetic ink reads through stamps and marks.',
    knowledge: false,
  },
  'checks/counterfoil-twin': {
    name: 'Counterfoil twin',
    what: 'A plain stub or receipt part cut from the same sheet repeats number, date, payee and amount and stays behind when the instrument leaves.',
    why: 'It gives the drawer or sender a record and proof for claims, and by one account let banks match each cheque against its stub.',
    knowledge: false,
  },
  'checks/hatched-band-under-the-amount': {
    name: 'Hatched band under the amount',
    what: 'The amount field is a tinted, cross-hatched or finely ruled band rather than blank paper.',
    why: 'Any scraping or overwriting breaks the hatch and shows, and the band marks the key field.',
    knowledge: false,
  },
  'checks/ornamental-left-margin': {
    name: 'Ornamental left margin',
    what: 'The richest engraving, a vignette, portrait or scroll column, runs down the left edge where the form meets its stub.',
    why: 'Swirled work on the left side was added against counterfeiting from the 18th century.',
    knowledge: true,
  },
  'checks/security-ground': {
    name: 'Security ground',
    what: 'The face carries guilloche, repeated names or microtext under the writing.',
    why: 'Scraping or washing disturbs the pattern and fine line work resists copying.',
    knowledge: false,
  },
  'checks/serial-number-on-every-part': {
    name: 'Serial number on every part',
    what: 'A printed serial, often with a series prefix, sits in a top corner and repeats on each detachable part.',
    why: 'Gaps show missing forms, stop orders name a number and matching numbers tie stub to instrument.',
    knowledge: false,
  },
  'household/closing-cash-proof': {
    name: 'Closing cash proof',
    what: "A box under the grid sets money received against money spent and asks for the difference, the cash left over or today's cash balance, or cash on hand rows open and close the table.",
    why: 'Makes the page agree with the cash in the purse each week or day.',
    knowledge: false,
  },
  'household/coded-coupon-cell': {
    name: 'Coded coupon cell',
    what: 'A grid of small coupons each printed with a letter code, commodity, number and month, clustered by commodity, or coded by colour per food.',
    why: 'A shop sees at a glance which coupon to take for which goods in which month (knowledge, unverified).',
    knowledge: true,
  },
  'household/fixed-grid-of-stamp-spaces': {
    name: 'Fixed grid of stamp spaces',
    what: 'A folding card ruled into equal stamp spaces with the target count printed large, 31 for a war savings certificate or 20 on a travel card.',
    why: 'A small regular deposit in one unit fills a visible grid that is exchanged whole for a certificate or ticket; 15s 6d War Savings Certificates were first issued in February 1916. That the grid works by showing progress is knowledge, unverified.',
    knowledge: true,
  },
  'household/patterned-ground': {
    name: 'Patterned ground',
    what: 'Coupon paper printed all over in one tint with a fine foliage, rosette or looped pattern under the type.',
    why: 'The 1918 counterfoils are catalogued as printed in a colour per product on a decorative ground; that the tint names the product at a glance and that a fine all-over pattern makes a plain copy look wrong is knowledge, unverified.',
    knowledge: true,
  },
  'household/registration-counterfoil': {
    name: 'Registration counterfoil',
    what: 'Counterfoils, customer stubs and customer list number boxes set off by printed cut lines, for the registered retailer to fill, detach or stamp.',
    why: 'Ties each holder to one shop and leaves a record of what was drawn; that this let supply be planned is knowledge, unverified.',
    knowledge: true,
  },
  'household/stock-statements-apart-from-flows': {
    name: 'Stock statements apart from flows',
    what: 'Savings by where held, debts by whom owed and a net worth statement with beginning and end of year columns sit on their own pages.',
    why: "A cash book shows only flows, and the family's position needs a balance at two dates.",
    knowledge: false,
  },
  'ledgers/carried-forward-line': {
    name: 'Carried forward line',
    what: 'Fixed words such as Brought Forward, Transport or Übertrag carry page totals out at the foot and in at the head of the next page.',
    why: 'Each page foots on its own while the account stays continuous, and the closing balance opens the next period (knowledge, unverified).',
    knowledge: true,
  },
  'ledgers/colored-ruling': {
    name: 'Colored ruling',
    what: 'Red verticals and double rules mark structure, blue or pale lines carry the rows, and late computer forms print the grid in one light color under black print.',
    why: 'Pen ruling machines ruled in several colors, always blue and red, and cut the cost of hand ruling; that the colors separate structure from writing lines is knowledge, unverified.',
    knowledge: true,
  },
  'ledgers/contra-account-wording': {
    name: 'Contra account wording',
    what: 'Each line opens with a fixed word naming the other account: Per and A, To and By, or A on French and Portuguese debit pages.',
    why: 'Every posting names its counterpart so the trail can be followed from either account; Pacioli prescribed Per and A.',
    knowledge: false,
  },
  'ledgers/folio-cross-reference-column': {
    name: 'Folio cross-reference column',
    what: 'A narrow lane or margin holds the page of the other book, or later a contra account and voucher number, beside each amount.',
    why: 'It is the audit trail: any figure leads to its journal entry and counterpart, and a blank shows an unposted line.',
    knowledge: false,
  },
  'ledgers/quantity-beside-money': {
    name: 'Quantity beside money',
    what: 'Commodity, meter and gate accounts give quantity columns or unit prices before the money.',
    why: 'Stock and usage must agree with the money, and quantity times price checks the amount (knowledge, unverified).',
    knowledge: true,
  },
  'ledgers/trial-balance-sheet': {
    name: 'Trial balance sheet',
    what: 'All accounts are listed with their folio and Debit and Credit columns that must foot to equal totals, sometimes in totals and balances forms.',
    why: 'It proves every debit has its credit before closing; Pacioli asked for both totals on a separate sheet (chapters 14, 34 and 36).',
    knowledge: false,
  },
  'lens-grids/text-left-money-right': {
    name: 'Text left, money right',
    what: 'Date, particulars and reference run left to right and money sits flush right at the edge, units under units.',
    why: 'The story reads first and the amounts stack where they can be added down the page.',
    knowledge: false,
  },
  'lens-grids/the-head-says-it-once': {
    name: 'The head says it once',
    what: 'Units sit once in the head, spanners group sub columns, a brace gives one value to several rows, narrow columns get rotated heads and dittos repeat words down the rows.',
    why: 'The body stays free for figures and the unit of a column is read in one place.',
    knowledge: false,
  },
  'lens-hierarchy/second-ink-for-the-overriding-figure': {
    name: 'Second ink for the overriding figure',
    what: 'A second colour lifts the figure that overrides or stands apart: a red revaluing overprint, red machine-written words, red serials, red dates.',
    why: 'A later or exceptional figure must win over the black print without a new column, and colour tells which hand added it.',
    knowledge: true,
  },
  'lens-hierarchy/summary-lifted-to-the-head': {
    name: 'Summary lifted to the head',
    what: 'Previous balance, movements and new balance move from the foot to the top, then split into a summary box and a payment box with three figures repeated on the stub; credit disclosures and reports open with a row or table of key figures.',
    why: 'The reader acts on the result instead of checking the list, and the rules group the cost figures on page one.',
    knowledge: true,
  },
  'lens-numerals/currency-sign-stated-once': {
    name: 'Currency sign stated once',
    what: 'The sign or unit stands in the head, on the first figure and on the total only, with ditto marks or colons in running lines.',
    why: 'The head already says the unit, so repeating it adds clutter (knowledge, unverified).',
    knowledge: true,
  },
  'lens-numerals/debit-and-credit-by-side-or-column': {
    name: 'Debit and credit by side or column',
    what: 'Direction is shown by place, on facing sides or in separate columns, rows or blocks, so the figures carry no sign.',
    why: 'Double entry adds each side on its own and checks that the two agree.',
    knowledge: false,
  },
  'lens-numerals/fixed-width-and-machine-read-figures': {
    name: 'Fixed-width and machine-read figures',
    what: 'Machine figures take equal widths, code lines use reader glyphs, and tables keep lining figures in columns against old-style figures in text.',
    why: 'A type bar or print head steps one width per digit, and magnetic or optical readers need fixed shapes.',
    knowledge: false,
  },
  'lens-numerals/nil-written-never-blank': {
    name: 'Nil written, never blank',
    what: 'An empty amount is filled with dots, a dash, a rule, a written zero, -0- or the word NIL or NONE.',
    why: 'A blank can be filled later or read as an omission, and forms-03 says a blank is not enough.',
    knowledge: false,
  },
  'lens-numerals/separators-by-place-and-period': {
    name: 'Separators by place and period',
    what: 'Thousands are grouped by comma, point, thin space, a rule or nothing, and the decimal is a point, comma, rule, lane or cifrão.',
    why: 'National printing and clerical habit, settled differently by region and decade.',
    knowledge: true,
  },
  'lens-numerals/sign-attached-to-the-figure': {
    name: 'Sign attached to the figure',
    what: 'When one column holds both directions, a trailing or leading sign, parentheses, a letter such as CR, a keyed asterisk, a minus lane or a Dr or Cr column travels with the figure.',
    why: 'Once a machine or table printed one column, position could no longer carry direction (knowledge, unverified).',
    knowledge: true,
  },
  'lens-state/cancelled-by-holes-or-a-stroke': {
    name: 'Cancelled by holes or a stroke',
    what: 'A spent item is punched through its signatures or value or struck through by a diagonal, and on some forms holes fix a value instead.',
    why: 'A hole cannot be closed, so a punched item cannot be presented twice and a punched value cannot be raised.',
    knowledge: false,
  },
  'lens-state/counterfoil-left-behind': {
    name: 'Counterfoil left behind',
    what: 'A stub on the same sheet repeats the serial and key facts and stays with the issuer or sender when the instrument is torn away.',
    why: 'The twin that stays is the record and the proof for a claim, and one serial on both halves ties them together.',
    knowledge: false,
  },
  'lens-state/reserved-place-for-the-office-s-mark': {
    name: "Reserved place for the office's mark",
    what: 'The form marks out a dotted circle, dashed square or do-not-write zone for a stamp or seal the filler cannot make.',
    why: 'Each mark lands on a known spot and the filler is kept out of the official zone.',
    knowledge: false,
  },
  'lens-state/serial-in-its-own-ink': {
    name: 'Serial in its own ink',
    what: 'A machine-set number, usually red, sits in a corner or along a flank with a series prefix and repeats on every part.',
    why: 'Consecutive numbers expose a missing blank, let a stop order name one item and tie stub to instrument.',
    knowledge: false,
  },
  'lens-state/standing-printed-on-the-face': {
    name: 'Standing printed on the face',
    what: 'A word, clause, box or overprint such as SPECIMEN, Vorläufig, not negotiable, full-paid, a new value, a validity date, VOID or CORRECTED, a restated flag or a classification word states what the paper is worth now.',
    why: 'Specimen, provisional and live items look alike, and changing the words is cheaper than reprinting.',
    knowledge: false,
  },
  'lens-state/ticks-and-proof-marks': {
    name: 'Ticks and proof marks',
    what: 'A check mark beside each figure, in a printed column or coloured pencil, shows it was compared, often with initials or a posting note.',
    why: 'Checking one record against another needs a trace of which lines were done and by whom.',
    knowledge: false,
  },
  'lens-time/calendar-grid-with-closed-days-kept': {
    name: 'Calendar grid with closed days kept',
    what: 'Weekdays, days or months become a table axis, and a day without dealing keeps its slot and is marked by a note, a rule or a status word.',
    why: 'One matrix replaces many daily lists, and an explicit mark says nothing traded rather than that a line was lost.',
    knowledge: false,
  },
  'lens-time/carried-across-the-page-break': {
    name: 'Carried across the page break',
    what: 'A page that cannot hold the period ends on a carry line in fixed words and the next opens on the same figure, with page or sheet ordinals and a repeated header.',
    why: 'Each leaf foots on its own while the account stays one series, and the matching figure shows no leaf is missing or altered.',
    knowledge: false,
  },
  'lens-time/current-beside-prior': {
    name: 'Current beside prior',
    what: "The current figure sits next to the previous session's, period's or same period last year's, often with a change column or sign lane.",
    why: 'Readers act on change, and printing both saves keeping the old sheet and makes misprints stand out.',
    knowledge: false,
  },
  'lens-time/dated-stamp-of-each-act': {
    name: 'Dated stamp of each act',
    what: 'Each handling act leaves its own date in a fixed place and vocabulary, stamped or written, and where act and booking differ, or two acts bound a holding period, both dates stand side by side.',
    why: 'The date of each act settles disputes, interest and which price a figure is.',
    knowledge: false,
  },
  'lens-time/deadlines-and-validity-on-the-face': {
    name: 'Deadlines and validity on the face',
    what: 'The paper prints the date by which something must happen or after which it lapses: examination limits, payment terms, due dates, validity stamps.',
    why: 'Time turns into law: silence past the limit settles the account, terms fix the discount, validity bounds emergency money and rations.',
    knowledge: false,
  },
  'lens-time/flagged-breaks-and-revisions': {
    name: 'Flagged breaks and revisions',
    what: 'When figures change meaning or terms change, the paper adds a footnote, overprint, separate line, correction box, starred column head, or pencil or pen figure where the reader crosses the line.',
    why: 'Paper cannot be edited after issue, so change is shown as an added layer, and without the flag a break reads as a real movement.',
    knowledge: false,
  },
  'lens-time/opening-to-closing-bridge': {
    name: 'Opening to closing bridge',
    what: 'A period opens on the last closing figure and ends with a short equation to the new one: previous balance, signed movements, new balance.',
    why: 'The reader checks one equation instead of the whole list, and periods chain without a gap.',
    knowledge: false,
  },
  'lens-time/plan-beside-actual': {
    name: 'Plan beside actual',
    what: 'The planned, estimated or authorized figure stands on the same line as the outcome and the difference, with a sign, a letter or a status word.',
    why: 'The keeper or the legislature sees an overspend where it happens.',
    knowledge: true,
  },
  'lens-time/roll-up-from-day-to-year': {
    name: 'Roll-up from day to year',
    what: 'The same series appears at several grains on one page: days, then week total and year to date, or years then months.',
    why: 'Readers act on the recent figure but judge it against the longer run, so the past is summarised coarsely and the present kept in detail.',
    knowledge: true,
  },
  'lens-time/ruled-off-and-struck-through': {
    name: 'Ruled off and struck through',
    what: 'A period ends in a rule over the total and a double rule under it, blank lines are closed with a diagonal, and spent instruments are punched and stamped.',
    why: 'The rules say which figures are summed and that nothing may follow, and the diagonal closes space where an entry could be added later.',
    knowledge: true,
  },
  'lens-time/running-balance-on-every-line': {
    name: 'Running balance on every line',
    what: 'A balance column is extended after each entry so the last figure written is always the current state.',
    why: 'The state can be read at any line without footing, at the cost of an extension per entry that machines later made cheap.',
    knowledge: false,
  },
  'lens-time/slots-printed-for-time-to-come': {
    name: 'Slots printed for time to come',
    what: 'The paper prints the future as places used in order: dated coupons, fixed instalment days, stamp spaces, monthly ration cells, chart axes drawn past the last point, a schedule written as a rule, a notice of coming dates.',
    why: 'The schedule travels with the instrument, so anyone holding it sees what is due, used or missing without the register.',
    knowledge: true,
  },
  'lens-time/stated-period-and-its-place-in-the-series': {
    name: 'Stated period and its place in the series',
    what: 'The paper names the stretch or moment it covers (from and to, week ended, as of or per a date, a month beside its fiscal year, billing cycle) and often the issue date, an issue number or the next statement date.',
    why: 'Once a mailed sheet replaced the balanced book, each sheet had to stand for a defined stretch so that periods chain.',
    knowledge: false,
  },
  'lens-time/stream-broken-by-marks-and-counters': {
    name: 'Stream broken by marks and counters',
    what: 'Paper with no pages keeps order with hour marks, subtotal and total symbols, carried subtotals and consecutive counters.',
    why: 'In a stream position is the record, so the marks separate items from totals and a counter shows a gap.',
    knowledge: false,
  },
  'markets/price-restated-for-the-buyer': {
    name: 'Price restated for the buyer',
    what: 'Beside the local price each row carries a second figure for the far side of the trade: net proceeds or cost on board in Spanish dollars, or the price as laid down in London and Lyons, with the basis stated in the title.',
    why: 'The sheet serves a merchant abroad deciding whether to ship, who needs the figure in his own money and measure after charges (a reading of the pages).',
    knowledge: false,
  },
  'marks/closed-vocabulary-of-office-states': {
    name: 'Closed vocabulary of office states',
    what: 'Status words come from a short fixed list such as Paid, Received, Entered, Filed, Original, Duplicate.',
    why: 'A fixed word for each state lets anyone see where the paper stands without reading handwriting.',
    knowledge: false,
  },
  'marks/colour-separates-the-layers': {
    name: 'Colour separates the layers',
    what: 'Black print with each later hand in its own colour: violet stamps, red machine words, blue duty marks, red ticks, colour-keyed machine columns.',
    why: 'Colour tells which office or machine added a mark and keeps it legible over print.',
    knowledge: false,
  },
  'marks/condensed-plain-stamp-lettering': {
    name: 'Condensed plain stamp lettering',
    what: 'Stamps use plain sans capitals, often condensed and letterspaced, with date bands in a different face.',
    why: 'Unverified: hairlines may fill or break on rubber and narrow plain letters fit small dies; the catalog commends the condensed Gothic but also a serif face for rubber.',
    knowledge: true,
  },
  'marks/ring-datestamp-with-date-bridge': {
    name: 'Ring datestamp with date bridge',
    what: 'A circle with the office name round the rim, an emblem at the top and the date set straight across a central box.',
    why: 'The rim proves which office and the straight date stays legible however the stamp is turned.',
    knowledge: false,
  },
  'marks/round-official-seal': {
    name: 'Round official seal',
    what: 'A round mark with rim text and a central emblem, struck in violet or blue, often over the printed heading or at the edge.',
    why: 'The issuer authenticates with its seal and a duty mark shows tax paid (both knowledge, the receipt duty unverified).',
    knowledge: false,
  },
  'marks/status-word-over-a-date-band': {
    name: 'Status word over a date band',
    what: 'A die plate with one status word in large spaced capitals, the office below, a changeable date band in the centre and a By rule at the foot.',
    why: 'One strike records the new state, the date and the office, and ties it to a clerk for audit.',
    knowledge: false,
  },
  'receipts/closing-rule-before-the-total': {
    name: 'Closing rule before the total',
    what: 'A short, dashed or double rule, or a blank line on adding machines, separates the last item from the total, which is often larger or bold.',
    why: 'It keeps a total from being read as an item (knowledge, unverified); on machines the blank stroke replaced the hand-drawn rule and cleared pending carries.',
    knowledge: true,
  },
  'receipts/fiscal-security-block': {
    name: 'Fiscal security block',
    what: 'Small type at the foot lists TSE transaction number, serials, check value, signature counter and times, later with a QR code about a quarter of the strip tall.',
    why: 'German law since 2020 requires these fields so auditors can verify that each sale was logged.',
    knowledge: true,
  },
  'receipts/narrow-strip': {
    name: 'Narrow strip',
    what: 'The till receipt is one narrow column on a roll, two to four times as long as wide, its length set by the sale.',
    why: "The printer's roll fixes the width, so every field must fit one narrow measure.",
    knowledge: false,
  },
  'receipts/operation-symbols-on-the-tape': {
    name: 'Operation symbols on the tape',
    what: 'Adding machines print a mark after each number: star for clear and total, s or a diamond for subtotal, a sum sign, // for numbers not added.',
    why: 'The tape audits itself, so a later reader can tell items, subtotals and totals apart.',
    knowledge: false,
  },
  'receipts/register-trail': {
    name: 'Register trail',
    what: 'A row of identifiers gives date, time, branch, register, operator and receipt number, often with a barcode.',
    why: 'It lets the seller find the journal entry for returns and disputes and holds each cashier to their drawer.',
    knowledge: false,
  },
  'receipts/right-aligned-money-column': {
    name: 'Right-aligned money column',
    what: 'Amounts stand flush right in a column aligned on the decimal mark, with descriptions at the left.',
    why: 'The eye can add and check the column and totals line up under their addends.',
    knowledge: false,
  },
  'receipts/rubber-stamp-overlay': {
    name: 'Rubber stamp overlay',
    what: 'Violet, red or black rubber stamps fill preset data, record fees, or mark the slip as audited.',
    why: 'They fill repeating data fast, carry authority and leave a dated trace for auditors.',
    knowledge: false,
  },
  'receipts/vat-summary-keyed-by-letters': {
    name: 'VAT summary keyed by letters',
    what: 'Each item line carries a tax class letter or index and a small table gives rate, net, tax and gross per class.',
    why: 'With several VAT rates each line must point to its rate, and the law requires rate and tax amount.',
    knowledge: true,
  },
  'reports/attestation-block': {
    name: 'Attestation block',
    what: "The foot carries place and date, the entity, the typeset names and titles of officers or board, and often an audit sentence; a typed audit report may instead open with the auditor's letter on letterhead, its limits numbered ahead of the opinion.",
    why: "Law and trust: the 1864 National Bank Act had reports sworn by the president or cashier and published locally, and the Bank of England's weekly account was statutory from 1844.",
    knowledge: false,
  },
  'reports/inner-and-outer-money-columns': {
    name: 'Inner and outer money columns',
    what: "Parts of a group sit in an inner column and their sum steps out to an outer column on the group's last line, and only the outer column is added to the grand total.",
    why: 'It shows parts and total on the same lines without extra rows and keeps the final addition short.',
    knowledge: true,
  },
  'reports/key-series-chart': {
    name: 'Key series chart',
    what: 'A key series drawn as bars from a zero baseline, or as lines over the years with the area under one line or between two lines tinted and the band between two lines lettered, on a dense grid with the scale on the right and an inset title panel; events may be lettered upright at their years; composition as divided bars or a divided circle.',
    why: 'Playfair argued in 1787 that showing past accounts to the eye makes them easier to grasp; Brinton argued in 1914 that small stockholders need multi-year charts; a 1989 UK study found 65 percent of reports graphed key figures and 30 percent of graphs materially distorted.',
    knowledge: false,
  },
  'reports/leaders-from-label-to-figure': {
    name: 'Leaders from label to figure',
    what: 'Dots, paired dots, spaced dots, dashes or hyphens run from the end of the stub label to the first figure column; modern tables drop them.',
    why: 'They guide the eye across the gap between a short label and a distant figure.',
    knowledge: true,
  },
  'reports/level-totals-under-closing-rules': {
    name: 'Level totals under closing rules',
    what: 'Both sides end on the same total at the same height, with a single rule over each subtotal, a double or heavy rule under the grand total, and a diagonal through blank space on the shorter side.',
    why: 'Equal totals are the visible proof of balance, and closing rules and the diagonal show nothing more is to be added.',
    knowledge: true,
  },
  'reports/notes-under-the-table': {
    name: 'Notes under the table',
    what: 'Symbols or numbers in the stub or heads point to small-type notes directly under the table, and modern tables add a rounding note.',
    why: 'Qualifications stay attached to the table without crowding the grid, and the rounding note heads off false error reports.',
    knowledge: true,
  },
  'reports/two-sided-account-form': {
    name: 'Two-sided account form',
    what: 'The statement is split by a central rule or the gutter into two headed halves (assets and liabilities, debit and credit, receipts and expenditure), each with its own stub and money column.',
    why: "It carries over the ledger's two sides so each can be added and compared; German law still prescribes the account form for corporate balance sheets.",
    knowledge: true,
  },
  'securities/amount-in-figures-words-and-ground': {
    name: 'Amount in figures, words and ground',
    what: 'The quantity appears in a corner cartouche or counters, in words in the body and on one certificate as a huge pale underprint behind the text.',
    why: 'Readable at a glance and hard to raise, since altering one statement leaves the others; the 1922 NYSE rules required the border and tint plate of 100 share certificates to carry the denomination in words and figures.',
    knowledge: false,
  },
  'securities/bank-note-frame-and-imprint': {
    name: 'Bank note frame and imprint',
    what: "A continuous engraved guilloche border in one colour frames the field, with black face printing over it and the security printer's name in tiny caps under the bottom border or a signature line.",
    why: 'Forgery and overissue: by 1922 the NYSE required two steel plates (colour border and tint under a black face) from an approved engraver named on the face and coupons.',
    knowledge: false,
  },
  'securities/cancellation-marks': {
    name: 'Cancellation marks',
    what: 'Punch holes through the signatures, a large CANCELLED stamp, an issued in lieu note with the new number, crayon strokes; specimens are punched, perforated and overprinted.',
    why: 'A surrendered certificate must never be reissued or misused, and the in lieu note closes the audit trail to its replacement.',
    knowledge: true,
  },
  'securities/coupon-strip': {
    name: 'Coupon strip',
    what: 'Below the bond, small engraved coupons each repeat issuer, amount, a medallion vignette and bearer promise, with the due date large and a coupon number after the serial; on the one year bond two coupons are the full set.',
    why: 'Bearer interest is collected by detaching one coupon per date; a 1,000 dollar bond at 5 percent pays two 25 dollar coupons a year.',
    knowledge: false,
  },
  'securities/engraved-vignette': {
    name: 'Engraved vignette',
    what: 'A pictorial panel in fine line engraving: a machine beside the title, an allegorical bust in an oval with a different head in each coupon medallion, or a portrait at left in an arched panel or an oval; absent on the temporary certificate.',
    why: 'The 1922 NYSE rules required a vignette on listed securities and coupons; fine engraving is hard to copy and gives the issue a face.',
    knowledge: false,
  },
  'securities/red-serial-number': {
    name: 'Red serial number',
    what: 'A No. label with the number printed in red at top left, with a letter prefix on one, or at both upper corners and again on every coupon with a small coupon number.',
    why: 'Each certificate is one register row; the number ties it to its stub, ledger line and cancellation.',
    knowledge: true,
  },
  'securities/signatures-flanking-the-seal': {
    name: 'Signatures flanking the seal',
    what: "Two officer signature lines at the foot, left and right with printed titles, and a corporate seal embossed at lower left or printed as a double ring between them; the bond prints only its chairman's countersignature, as an engraved facsimile.",
    why: 'Corporate authority under charter or by-laws; the seal was not always legally needed but was invariably affixed.',
    knowledge: false,
  },
  'statements/account-stated-clause': {
    name: 'Account stated clause',
    what: 'A line of small capitals or small type asking the holder to examine the account at once and report errors within 10 days or one month.',
    why: 'An unchallenged statement becomes an account stated, and laws set time limits for forgery claims after late claims reached the courts.',
    knowledge: false,
  },
  'statements/brought-and-carried-forward': {
    name: 'Brought and carried forward',
    what: "An opening balance line such as Bro't For'd or Previous Balance and a closing carried forward line, marked by pointing hands on machine sheets.",
    why: 'Each page and period must start from the figure the last one ended on, so a missing or altered page shows.',
    knowledge: false,
  },
  'statements/clerk-s-initial-and-time-stamp': {
    name: "Clerk's initial and time stamp",
    what: 'An initial or flourish beside each entry, dated RECD or PAID stamps, an A.M. stamp, a signed stamp, or a Checked by box.',
    why: 'Identifies who took each entry and when, for later disputes and proofs.',
    knowledge: false,
  },
  'statements/custody-warning-on-the-book': {
    name: 'Custody warning on the book',
    what: 'Printed lines on the cover or above the rulings: Take care of this Book, report loss at once, present the book with every deposit or withdrawal, preserve the statement.',
    why: 'In a savings bank possession of the book authorises withdrawal, so the book itself is the contract and the risk.',
    knowledge: false,
  },
  'statements/defined-key-figures-box': {
    name: 'Defined key figures box',
    what: 'A row of ruled cells across the top of the disclosure, each with the term, a one sentence plain definition and the figure at the foot beside a printed % or $; annual percentage rate and finance charge in capitals inside heavier frames.',
    why: 'The 1981 Regulation Z requires the disclosures segregated, for example in a box, finance charge and annual percentage rate more conspicuous than the rest, and each key term explained by a descriptive phrase kept beside it.',
    knowledge: false,
  },
  'statements/in-account-with-heading': {
    name: 'In account with heading',
    what: 'A two weight title line: a small In Account With and the bank name large, with the holder written, typed or printed on a rule.',
    why: "The account is a running relation between two named parties, copied from the merchant's account current.",
    knowledge: false,
  },
  'statements/interest-days-and-numbers': {
    name: 'Interest days and numbers',
    what: 'Beside each amount, a value date, the days to closing and the interest or nombre, with the rate stated at the top.',
    why: 'Interest on current and margin accounts accrues item by item, so the computation is laid out for checking.',
    knowledge: false,
  },
  'statements/model-text-with-blanks-and-checkboxes': {
    name: 'Model text with blanks and checkboxes',
    what: 'One approved second person wording for every case, with figures in underlined blanks, double underlined once filled, checkboxes crossed for the alternative that applies, run-in or underlined heads, and fees on dot leaders to right aligned amounts.',
    why: "The Board's model forms let creditors and banks comply by filling in and ticking rather than drafting: checkboxes replaced brackets in 1981, and filled blanks show current rates and fees on the 1992 sample forms.",
    knowledge: false,
  },
  'statements/number-on-every-leaf': {
    name: 'Number on every leaf',
    what: 'The account, book, sheet or loan number in bold figures at a top corner, large page numerals, and later sort code, BIC and IBAN in groups of four.',
    why: 'The number keys the paper to the ledger, and page numbers came into use after swindles that swapped leaves between books.',
    knowledge: false,
  },
  'statements/red-as-a-second-channel': {
    name: 'Red as a second channel',
    what: 'Red ink for rules and dates on machine statements, and by instruction for interest credits, overdrafts and French red numbers not to be added.',
    why: 'The exceptional figure, such as an overdraft that must show conspicuously, stands out from the black entries without needing another column.',
    knowledge: true,
  },
  'statements/running-balance-column': {
    name: 'Running balance column',
    what: 'A balance column at the right of each line, extended after every entry so its last figure is the current balance.',
    why: "The holder reads the balance without footing, and a clerk reads an account's history and average balance at a glance; by 1918 the balance form was coming into universal use.",
    knowledge: false,
  },
  'statements/tear-off-return-part': {
    name: 'Tear-off return part',
    what: 'A part behind a dashed line meant to go back with the payment: a coupon with account number, an outlined amount box and a postal barcode.',
    why: 'The returned part carries the account identity back with the payment so it is credited correctly; the dashed side strips on the 1921 machine sheet are likely the reverse, margins the bank keeps.',
    knowledge: false,
  },
}

export const paper: readonly PaperPage[] = [
  {
    id: 'movements',
    summary:
      'The movements table already reads like bank and ledger paper: the counterpart named in fixed words, signed figures in one column, month heads with totals, and the ink saying whose hand decided. What paper had and garner left out is the balance after each line, a trail from a line to its source, and the second date of a card payment. The Summary gives totals without their definitions or the period before.',
    places: [
      {
        id: 'part:movements-table',
        name: 'Movements table with month headers',
        status: 'built',
        today:
          'One DataTable of movements, newest first, grouped by month with Spent, In, Out and a proposals count in each header (-movements.tsx:256-280). A transfer names its other account, to Savings or from Current, dim until the user pairs it and with ? while proposed (-movements.tsx:159-170); amounts above zero are positive (-movements.tsx:246-254).',
        refs: ['src/routes/-movements.tsx:152-299', 'docs/design.md:56', 'docs/design.md:57'],
        borrowings: [
          {
            pattern: 'ledgers/contra-account-wording',
            fit: 'has',
            meaning:
              'A paired transfer names its other account in fixed words, to Savings or from Current, in the Category cell (-movements.tsx:159-170). Rows that are not transfers name a merchant instead, not an account.',
            scans: ['ledgers-01', 'ledgers-16', 'ledgers-12'],
            analogy: false,
          },
          {
            pattern: 'ledgers/folio-cross-reference-column',
            fit: 'adopt',
            meaning:
              'In garner terms: a movement leads to the kept file row it was read from and to the other leg of its pair. An entry holds no file reference, only its content key row:<stamp>:<unit>:<amount>:<n> (schema.ts:79-89, statement.ts:138-146). The to Savings label is plain text (-movements.tsx:164) and no row action opens the other leg or the file (-commands.tsx:141-176).',
            scans: ['ledgers-01', 'ledgers-04', 'ledgers-16'],
            analogy: false,
            question: 'Should a movement lead to its file and its paired leg?',
          },
          {
            pattern: 'lens-time/running-balance-on-every-line',
            fit: 'conflict',
            meaning:
              "A balance column would carry the account's closing after each row. fold already computes a closing per line and day (ledger.ts:35-46), so the figure exists per day, not per row. It only reads in one account sorted by date; the Fiat and results tables mix accounts and sort by any column.",
            rule: 'foundation.md:197, step 20: "Left out, on purpose: a running balance per row".',
            scans: ['statements-10', 'ledgers-01', 'ledgers-04'],
            analogy: false,
            question: 'Does the step 20 decision still hold now that closings exist per day?',
          },
          {
            pattern: 'lens-time/roll-up-from-day-to-year',
            fit: 'has',
            meaning:
              'Rows are days and each month header totals Spent, In and Out over every row of the month, not only those shown (-movements.tsx:256-280, data-table.tsx:208). On an account page the Spending card above the table gives the last 12 months (-movements.tsx:46-47, 78-82; accounts.$accountId.tsx:103).',
            scans: ['markets-03', 'cards-08', 'ledgers-02'],
            analogy: false,
          },
          {
            pattern: 'lens-grids/text-left-money-right',
            fit: 'has',
            meaning:
              'The movement text fills the left and Amount is the last column, right aligned (-movements.tsx:177-254). The date is not at the left: it sits next to the amount.',
            scans: ['ledgers-01', 'ledgers-04', 'cards-08'],
            analogy: false,
          },
          {
            pattern: 'lens-numerals/sign-attached-to-the-figure',
            fit: 'has',
            meaning:
              'One Amount column holds both directions, so money out carries its minus and money in takes the positive tone (-movements.tsx:246-254, design.md:42).',
            scans: ['cards-02', 'markets-01', 'statements-10'],
            analogy: false,
          },
          {
            pattern: 'lens-numerals/debit-and-credit-by-side-or-column',
            fit: 'has',
            meaning:
              'The month header splits direction by place: In and Out are separate figures, Out kept positive (spending.ts:83-85, -movements.tsx:270-272). Rows keep one signed column.',
            scans: ['ledgers-01', 'statements-04', 'reports-07'],
            analogy: false,
          },
          {
            pattern: 'lens-state/ticks-and-proof-marks',
            fit: 'has',
            meaning:
              'A proposed transfer shows its candidate in dim with a ?, a confirmed pair drops the mark (-movements.tsx:165-168), and the month header counts the open proposals (-movements.tsx:262-273).',
            scans: ['bills-18', 'ledgers-04', 'statements-10'],
            analogy: false,
          },
          {
            pattern: 'statements/clerk-s-initial-and-time-stamp',
            fit: 'has',
            meaning:
              "The ink says whose hand placed a value: a category is dim while it is the AI's answer and ink once it is the user's (-categories.tsx:274-279), and a pair is ink only when the user paired it (-movements.tsx:165). Nothing says when it was decided: decisions, rules and choices carry no updatedAt (ledger.md:52).",
            scans: ['statements-18', 'statements-09', 'statements-16'],
            analogy: false,
          },
          {
            pattern: 'lens-grids/the-head-says-it-once',
            fit: 'has',
            meaning:
              'The month header states month and year once (-movements.tsx:268, format.ts:26-28). Rows of a past year still repeat the year in every date, since day prints it outside the current year (format.ts:38-39, design.md:57).',
            scans: ['ledgers-04', 'markets-02', 'reports-07'],
            analogy: false,
            question: 'Should a row under a month header show the day alone?',
          },
        ],
      },
      {
        id: 'page:movements',
        name: 'Movements results',
        status: 'built',
        today:
          '/movements?q= titles the page with the reading of the query, its period in words, and lists the matches with an Account column, nothing folded (movements.tsx:20, 37-45).',
        refs: ['src/routes/movements.tsx:15-46', 'docs/search.md:270-272'],
        borrowings: [
          {
            pattern: 'lens-time/stated-period-and-its-place-in-the-series',
            fit: 'has',
            meaning:
              'The title names the stretch a query covers, Movements from Aug to Oct 2026 (movements.tsx:20, search.md:272). A blank query reads Movements and states none, and the page names no period before or after.',
            scans: ['cards-02', 'markets-02'],
            analogy: false,
          },
        ],
      },
      {
        id: 'part:summary-card',
        name: 'Summary',
        status: 'built',
        today:
          'Four Stats: a total (Spent, Received or Net), Movements, Average and Last seen, rolling when they change (-movements.tsx:118-133).',
        refs: ['src/routes/-movements.tsx:118-133', 'docs/search.md:290-293'],
        borrowings: [
          {
            pattern: 'lens-hierarchy/summary-lifted-to-the-head',
            fit: 'has',
            meaning:
              'The result comes before the list: the Summary sits above the movements on the results page (movements.tsx:37-45) with total, count, average and last seen (-movements.tsx:118-133).',
            scans: ['cards-02', 'statements-17', 'statements-15'],
            analogy: false,
          },
          {
            pattern: 'statements/defined-key-figures-box',
            fit: 'adopt',
            meaning:
              "Spent has an exact rule: expense categories and uncategorized money out, net of refunds, internal transfers counting only fees and a short pair's shortfall (spending.ts:49-55, 78-86; search.md:291). The Stat shows the word alone. In garner terms: each Summary total carries its one sentence definition.",
            scans: ['statements-25'],
            analogy: false,
            question: 'Should Spent, Received and Net say what they count?',
          },
          {
            pattern: 'lens-time/current-beside-prior',
            fit: 'adopt',
            meaning:
              'In garner terms: the same query over the period before, with the change, beside the current total. Only the queried period is computed today (movements.tsx:18-20).',
            scans: ['markets-03', 'reports-10', 'ledgers-29'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:movement',
        name: 'Movement',
        status: 'built',
        today:
          "One ref's legs in one account summed per asset; a transfer also keeps its fee legs as fee and a Transfer state (ledger.ts:131-156, 250-254).",
        refs: ['src/data/ledger.ts:131-158', 'src/data/ledger.ts:245-256'],
        borrowings: [],
      },
      {
        id: 'concept:entry',
        name: 'Entry',
        status: 'built',
        today:
          "A fact keyed (accountId, ref, leg) with one time, the booking time, plus memo and peer (schema.ts:79-89). A bank row's ref is built from the row itself, row:<stamp>:<unit>:<amount>:<n> (statement.ts:138-146).",
        refs: [
          'src/data/schema.ts:79-89',
          'src/data/statement.ts:138-146',
          'docs/ledger.md:96-128',
        ],
        borrowings: [
          {
            pattern: 'lens-time/dated-stamp-of-each-act',
            fit: 'adopt',
            meaning:
              "An entry keeps one time, the booking the balance follows, Revolut's Completed Date (ledger.md:128). Revolut also prints Started Date; the parser reads past it (revolut.ts:15, 38-49, 57), and the kept file still holds it.",
            scans: ['cards-02', 'statements-09', 'receipts-01'],
            analogy: false,
            question: 'Keep the started date as a second time on the entry?',
          },
          {
            pattern: 'lens-state/serial-in-its-own-ink',
            fit: 'none',
            meaning:
              "Bank exports carry no consecutive number, so a ref is built from the row's own content (statement.ts:138-146, ledger.md:106). A missing row shows through the balance check, not as a gap in a count.",
            scans: ['receipts-01', 'checks-03'],
            analogy: false,
          },
        ],
      },
      {
        id: 'ui:data-table',
        name: 'DataTable and Table',
        status: 'built',
        today:
          'A sticky column header, sticky group headers fed every row of their group, folds that open in place, and 50 rows at a time with Show 50 more and 100 of 10,000 (data-table.tsx:119-141, 178-231).',
        refs: ['src/ui/data-table.tsx:178-234', 'docs/design.md:42'],
        borrowings: [
          {
            pattern: 'lens-time/stream-broken-by-marks-and-counters',
            fit: 'has',
            meaning:
              'Rows are one stream with no pages: sticky month headers mark the breaks and Show 50 more carries a count, 100 of 10,000 (data-table.tsx:204-231). No figure is carried across a break.',
            scans: ['markets-05', 'statements-18', 'receipts-02'],
            analogy: false,
          },
          {
            pattern: 'lens-numerals/fixed-width-and-machine-read-figures',
            fit: 'has',
            meaning:
              'Every figure in the app is tabular (tokens.css:136, design.md:12), so digits line up down Amount and across the month headers.',
            scans: ['checks-03', 'statements-04', 'reports-07'],
            analogy: false,
          },
        ],
      },
      {
        id: 'ui:format',
        name: 'Formatters',
        status: 'built',
        today:
          'en-US formats in UTC: day drops the year inside the current one, month always carries it, moment adds UTC, money uses the Intl currency style, and the empty value is - (format.ts:20-75).',
        refs: ['src/core/format.ts:20-95'],
        borrowings: [
          {
            pattern: 'lens-numerals/nil-written-never-blank',
            fit: 'has',
            meaning:
              "An empty value is the hyphen dash (format.ts:20, design.md:47): Money of null, an unpriced Value, an empty Chain, Average and Last seen with no rows. One exception: a swap's Category cell renders nothing (-movements.tsx:230, design.md:56).",
            scans: ['ledgers-01', 'cards-02', 'forms-03'],
            analogy: false,
          },
          {
            pattern: 'lens-numerals/separators-by-place-and-period',
            fit: 'has',
            meaning:
              'Every amount, a EUR one included, prints in en-US: comma thousands and a point decimal (format.ts:67-75). Rolling numbers match places on the same en-US separators (foundation.md:233).',
            scans: ['reports-07', 'cards-02'],
            analogy: false,
            question: "Should a currency print in its own country's style?",
          },
        ],
      },
      {
        id: 'ui:money',
        name: 'Money and Amount (with Mask and Morph)',
        status: 'built',
        today:
          'Money converts USD to the display currency at the latest rate, Amount prints fiat in its own code and anything else as a quantity; privacy renders Mask and live values roll (-money.tsx:12-21, 52-61).',
        refs: ['src/routes/-money.tsx:12-61', 'docs/design.md:45'],
        borrowings: [
          {
            pattern: 'markets/price-restated-for-the-buyer',
            fit: 'has',
            meaning:
              "Money restates every stored USD value in the reader's display currency at the latest rate (-money.tsx:16-19), and history at each day's rate (foundation.md:82). Amount keeps a bank figure in its own code (-money.tsx:55-56).",
            scans: ['markets-23', 'markets-08'],
            analogy: false,
          },
          {
            pattern: 'lens-numerals/currency-sign-stated-once',
            fit: 'none',
            meaning:
              'One Amount column can mix currencies and accounts, on Fiat and on the results page with its Account column (movements.tsx:44), so each figure carries its own code (-money.tsx:55-56) and the head names no unit.',
            scans: ['ledgers-01', 'reports-07', 'cards-02'],
            analogy: false,
          },
        ],
      },
    ],
    homeless: [
      {
        pattern: 'statements/interest-days-and-numbers',
        note: "garner computes no interest; a bank's interest arrives as one row like any other.",
      },
      {
        pattern: 'lens-time/plan-beside-actual',
        note: 'Targets belong to budgets (step 25), designed and not built; no place on this page holds a plan.',
      },
      {
        pattern: 'lens-time/slots-printed-for-time-to-come',
        note: 'Recurring payments are roadmap only (planned:subscriptions-salary); no list shows rows still to come.',
      },
    ],
    unprecedented: [
      {
        place: 'ui:money',
        note: 'Privacy mode masks every amount with no digit in the page (-money.tsx:15, 54). Paper hid account numbers, never sums.',
      },
      {
        place: 'ui:money',
        note: 'Figures roll in place when they change (-money.tsx:20). A printed figure never changes on its sheet.',
      },
      {
        place: 'ui:data-table',
        note: 'A fold takes transfer rows out of a month and opens them in place (data-table.tsx:119-141).',
      },
      {
        place: 'part:movements-table',
        note: 'Every column re-sorts the whole list, newest first by default (-movements.tsx:293, data-table.tsx:186-196). A book stays in posting order.',
      },
    ],
    top: [
      {
        pattern: 'lens-time/running-balance-on-every-line',
        place: 'part:movements-table',
        line: 'Step 20 left the balance per row out on purpose; closings now exist per day, so the decision can be weighed again.',
      },
      {
        pattern: 'lens-time/dated-stamp-of-each-act',
        place: 'concept:entry',
        line: 'Revolut prints when a payment started and when it booked; garner keeps only the booking.',
      },
      {
        pattern: 'ledgers/folio-cross-reference-column',
        place: 'part:movements-table',
        line: 'A row cannot lead to the file line or the paired leg behind it.',
      },
      {
        pattern: 'statements/defined-key-figures-box',
        place: 'part:summary-card',
        line: 'Spent follows an exact rule the page never states.',
      },
      {
        pattern: 'lens-time/current-beside-prior',
        place: 'part:summary-card',
        line: 'A total stands alone, with no figure for the period before.',
      },
      {
        pattern: 'lens-grids/the-head-says-it-once',
        place: 'part:movements-table',
        line: 'Past year rows repeat the year their month header already states.',
      },
    ],
  },
  {
    id: 'account',
    summary:
      'The account page keeps the position apart from the flows, as household net worth sheets did, and its card and name follow card and statement habits. The gaps are about time and state: a holding shows no as-of day, no period is ever closed, and a balance below zero looks like any other.',
    places: [
      {
        id: 'page:account',
        name: 'Account',
        status: 'built',
        today:
          'Title the account name. With movements: its card beside Spending, then Money flow; without: a Total Stat over the address with Copy, or Manual, and the institution link. Then Holdings, Discovery for EVM, Movements and the coverage lines (accounts.$accountId.tsx:64-189).',
        refs: ['src/routes/accounts.$accountId.tsx:64-189'],
        borrowings: [
          {
            pattern: 'statements/in-account-with-heading',
            fit: 'has',
            meaning:
              "The title is the account name, which carries the bank for an imported account, Revolut Savings (imports.ts:100-101). The institution is named in words only in the meta line of an account without movements (accounts.$accountId.tsx:64-82, 106-111); with movements only the card's brand mark shows it (accounts.$accountId.tsx:97, design.md:62, a 2026-10-07 layout).",
            scans: ['statements-04', 'statements-10', 'statements-08'],
            analogy: false,
            question: 'Should an account with movements also name its institution in words?',
          },
          {
            pattern: 'household/stock-statements-apart-from-flows',
            fit: 'has',
            meaning:
              'Holdings, the position, is a section of its own, apart from Spending, Money flow and Movements, the flows (accounts.$accountId.tsx:90-143, 170-189). The position is given at one date, now.',
            scans: ['household-07', 'household-16'],
            analogy: false,
          },
        ],
      },
      {
        id: 'page:institution',
        name: 'Institution',
        status: 'built',
        today:
          'History card with Total and tabs Total, Spending and Money flow; Accounts as cards, three per row; Imports as a one-column table of file names (institutions.$institutionId.tsx:78-143). The History card showing the change over a range is a recorded later step (foundation.md:256).',
        refs: ['src/routes/institutions.$institutionId.tsx:78-143'],
        borrowings: [],
      },
      {
        id: 'part:account-cards',
        name: 'Account cards',
        status: 'built',
        today:
          'A MeshCard per account with glyph, balance and name, colored by the last 12 months of spending or the stored palette (mesh-card.tsx:78-88, institutions.$institutionId.tsx:121-128, accounts.$accountId.tsx:93-100).',
        refs: [
          'src/ui/mesh-card.tsx:78-88',
          'src/routes/institutions.$institutionId.tsx:110-132',
          'docs/design.md:41',
        ],
        borrowings: [
          {
            pattern: 'cards/fixed-card-zones',
            fit: 'has',
            meaning:
              'Each card face has fixed spots: glyph top left, balance top right, name bottom left (mesh-card.tsx:78-88, design.md:41).',
            scans: ['cards-06', 'cards-14'],
            analogy: false,
          },
        ],
      },
      {
        id: 'part:holdings-table',
        name: 'Holdings table',
        status: 'built',
        today:
          "Asset, Chain for EVM, Amount and Value, sorted by value; the amount is the line's last closing, valued at the latest price (portfolio.ts:134-151, -holdings.tsx:6-11).",
        refs: [
          'src/routes/accounts.$accountId.tsx:122-143',
          'src/routes/-holdings.tsx:6-11',
          'src/data/portfolio.ts:87-91',
          'src/data/portfolio.ts:134-151',
        ],
        borrowings: [
          {
            pattern: 'lens-time/stated-period-and-its-place-in-the-series',
            fit: 'adopt',
            meaning:
              "A position is stated as of a moment. Holdings takes each line's last closing and drops its day (portfolio.ts:134-139), then values it at the latest price (portfolio.ts:144), so a bank balance from a file months old reads as today's. This is a file's last day, not sync state, which pages never show (design.md:50).",
            scans: ['markets-03', 'reports-07', 'reports-32'],
            analogy: false,
            question: 'Should a holding say the day its amount is from when that is not today?',
          },
          {
            pattern: 'ledgers/quantity-beside-money',
            fit: 'has',
            meaning:
              'Amount, the quantity, stands before Value, the money (-holdings.tsx:8-11). There is no Price column between them.',
            scans: ['ledgers-04', 'ledgers-16', 'ledgers-07'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:account',
        name: 'Account',
        status: 'built',
        today:
          'One address or one manual account; each bank product is its own account, named after the bank and the product, a numeric label shown as its last four digits (imports.ts:100-101, ledger.md:153, :166).',
        refs: [
          'src/data/schema.ts:24-35',
          'src/data/imports.ts:100-101',
          'docs/ledger.md:153',
          'docs/ledger.md:166',
        ],
        borrowings: [
          {
            pattern: 'cards/truncated-card-number',
            fit: 'has',
            meaning:
              "An account named by an account number shows only its last four digits, ActivoBank ••8901 (imports.ts:100-101); the full number stays in import.accounts. garner's own reason: account names are tool output (ledger.md:166).",
            scans: ['cards-12', 'cards-11'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:closing',
        name: 'Closing',
        status: 'built',
        today:
          'Derived per line and day with a fact: an observation sets the running quantity, a movement adds, and nothing stores the result (ledger.ts:35-46, foundation.md:85). It may fall below zero (ledger.md:395).',
        refs: ['src/data/ledger.ts:20-56', 'docs/ledger.md:386-396'],
        borrowings: [
          {
            pattern: 'statements/red-as-a-second-channel',
            fit: 'adopt',
            meaning:
              'An overdrawn day is a closing below zero (ledger.md:395). Its only recorded look is that it subtracts from net worth and shows no share (foundation.md:27); otherwise it prints in ink with a minus like any balance. In garner terms: a balance below zero marked as exceptional.',
            scans: ['statements-01', 'statements-12'],
            analogy: false,
            question: 'Should a balance below zero stand out?',
          },
          {
            pattern: 'lens-time/ruled-off-and-struck-through',
            fit: 'conflict',
            meaning:
              "No period is ever closed: a past month's closings change when a file fills a hole or replaces a typed balance, since apply rebuilds every imported entry (imports.ts:380-404).",
            rule: 'foundation.md:85: facts and derived values never share a table, closings are computed on read; foundation.md:86: entries and file observations are never edited, only rebuilt from the kept files.',
            scans: ['ledgers-01', 'statements-02', 'reports-07'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:balance-observation',
        name: 'Balance observation',
        status: 'built',
        today:
          "One quantity per account, asset and day, a later time winning; written by sync, by a typed holding (now, plus its Held since day) and by a file's printed balance (accounts.ts:147-169, imports.ts:255-264).",
        refs: ['src/data/accounts.ts:147-169', 'src/data/imports.ts:255-264', 'docs/ledger.md:40'],
        borrowings: [
          {
            pattern: 'household/closing-cash-proof',
            fit: 'has',
            meaning:
              'A typed holding is the count of the purse: outside every file window it stays as a free check, and where it differs from the running sum it shows as a hole (ledger.md:205, :233; ledger.ts:41-42).',
            scans: ['household-09', 'household-04', 'household-17'],
            analogy: false,
          },
        ],
      },
    ],
    homeless: [
      {
        pattern: 'ledgers/trial-balance-sheet',
        note: 'No sheet lists every account to prove that each debit has its credit; transfers pair legs one at a time.',
      },
      {
        pattern: 'statements/custody-warning-on-the-book',
        note: 'Nothing in garner is a bearer document; holding the file grants nothing.',
      },
      {
        pattern: 'lens-time/deadlines-and-validity-on-the-face',
        note: 'garner tracks no due dates, payment terms or validity; card bills are not imported.',
      },
    ],
    unprecedented: [
      {
        place: 'part:account-cards',
        note: 'A card takes its colors from the last 12 months of its own spending (institutions.$institutionId.tsx:122, accounts.$accountId.tsx:94). No paper card changes with use.',
      },
      {
        place: 'part:holdings-table',
        note: 'EVM positions under one cent are hidden as dust (portfolio.ts:87-88). A paper list prints every line.',
      },
    ],
    top: [
      {
        pattern: 'lens-time/stated-period-and-its-place-in-the-series',
        place: 'part:holdings-table',
        line: "A file balance months old reads as today's, valued at today's price.",
      },
      {
        pattern: 'statements/in-account-with-heading',
        place: 'page:account',
        line: 'The institution is named in words only on accounts without movements.',
      },
      {
        pattern: 'lens-time/ruled-off-and-struck-through',
        place: 'concept:closing',
        line: 'No month is ever closed; past closings move with each import.',
      },
      {
        pattern: 'statements/red-as-a-second-channel',
        place: 'concept:closing',
        line: 'A balance below zero prints like any other.',
      },
      {
        pattern: 'household/closing-cash-proof',
        place: 'concept:balance-observation',
        line: 'A typed holding already works as the purse count against the ledger.',
      },
    ],
  },
  {
    id: 'coverage',
    summary:
      "Coverage and holes are garner's carried-forward check: a printed or typed balance must equal the running sum carried to it. Paper also kept a slot for every day, closed or not, and flagged revisions after issue. garner states one span per line and flags a file's changes before apply, not after.",
    places: [
      {
        id: 'concept:coverage',
        name: 'Coverage',
        status: 'built',
        today:
          'Per line: outside, or ledger from the first to the last fact with an opening and holes (ledger.ts:10-12, 47-53). The account page prints one dim sentence per line: code, from, to and a non-zero opening (accounts.$accountId.tsx:173-179).',
        refs: [
          'src/data/ledger.ts:10-12',
          'src/data/ledger.ts:47-53',
          'docs/ledger.md:215-229',
          'docs/design.md:71',
        ],
        borrowings: [
          {
            pattern: 'lens-time/opening-to-closing-bridge',
            fit: 'adopt',
            meaning:
              "In garner terms: each line states opening, net of its rows and closing as one equation. The account's coverage sentence stops at the range and the opening (accounts.$accountId.tsx:173-179); the preview already has all three, the opening note, Change and Balance (-import-dialog.tsx:128-129, 195-201).",
            scans: ['ledgers-21', 'cards-02', 'household-17'],
            analogy: false,
          },
          {
            pattern: 'lens-time/calendar-grid-with-closed-days-kept',
            fit: 'adopt',
            meaning:
              "Coverage is one span, first fact to last (ledger.ts:51-53), so a day without rows says nothing. After a file's last row no activity and not exported look the same (ledger.md:205), and without a balance column a missing middle window shows not at all (ledger.md:619). In garner terms: each day of a line known as quiet or as not covered.",
            scans: ['securities-04', 'markets-02', 'markets-09'],
            analogy: false,
            question: 'Should coverage tell a quiet day from a missing file?',
          },
        ],
      },
      {
        id: 'concept:hole',
        name: 'Hole',
        status: 'built',
        today:
          'A later observation that differs from the running sum, from the previous observation to it, with the difference (ledger.ts:39-43), shown in negative under the movements (accounts.$accountId.tsx:180-187). Discovery has its own: held against read per wallet and asset (check.ts:6-11).',
        refs: ['src/data/ledger.ts:9', 'src/data/check.ts:6-11', 'docs/ledger.md:227'],
        borrowings: [
          {
            pattern: 'lens-time/carried-across-the-page-break',
            fit: 'has',
            meaning:
              'A later balance must equal the running sum carried to it; a difference is a hole from the previous observation to that one (ledger.ts:39-43). Discovery makes the same check per wallet and asset, what the chain holds against the sum of the transactions read through the same block (check.ts:49-55).',
            scans: ['statements-10', 'ledgers-21', 'statements-09'],
            analogy: true,
          },
          {
            pattern: 'lens-hierarchy/second-ink-for-the-overriding-figure',
            fit: 'has',
            meaning:
              'Hole lines take the negative tone under the dim coverage lines (accounts.$accountId.tsx:180-187, design.md:71). In the preview the same fact is a dim note (-import-dialog.tsx:202-209).',
            scans: ['reports-27', 'cards-09'],
            analogy: false,
          },
          {
            pattern: 'reports/notes-under-the-table',
            fit: 'adopt',
            meaning:
              "Coverage and holes already sit as notes under the movements (accounts.$accountId.tsx:173-187). In garner terms: the rows between a hole's from and to point to it; today they carry nothing.",
            scans: ['reports-30', 'reports-10', 'reports-22'],
            analogy: false,
          },
        ],
      },
      {
        id: 'part:import-preview',
        name: 'Import preview',
        status: 'built',
        today:
          'A table per account and asset with New rows, Known, Change and Balance (-import-dialog.tsx:88-130), then dim notes: the row range, the opening, days the printed balance does not follow, rows left out, unknown types, typed balances replaced, and the blocked reason in negative (-import-dialog.tsx:183-220).',
        refs: [
          'src/routes/-import-dialog.tsx:88-130',
          'src/routes/-import-dialog.tsx:183-220',
          'docs/ledger.md:235-260',
        ],
        borrowings: [
          {
            pattern: 'lens-time/flagged-breaks-and-revisions',
            fit: 'has',
            meaning:
              'Before apply the preview flags what a file changes besides adding rows: the typed balances it replaces and the unknown types kept as transfers (-import-dialog.tsx:211-216). After apply or remove nothing marks the months whose figures moved (imports.ts:380-404).',
            scans: ['cards-02', 'reports-30', 'forms-05'],
            analogy: false,
            question: 'Should a past month say that an import changed its figures?',
          },
          {
            pattern: 'statements/model-text-with-blanks-and-checkboxes',
            fit: 'has',
            meaning:
              'Each note is one fixed sentence per case with the figures set in: Rows from {date} to {date}., {account} holds {amount} before its first row. (-import-dialog.tsx:189-217). The coverage and hole lines on the account page are built the same way (accounts.$accountId.tsx:176-184).',
            scans: ['statements-25', 'statements-26'],
            analogy: false,
          },
        ],
      },
      {
        id: 'flow:import',
        name: 'Import (preview, apply, remove)',
        status: 'built',
        today:
          'reading, invalid, preview, applying, failed (-import.ts:3-39). A file whose text is already kept is dropped, a plan that changes nothing is blocked as Nothing new (imports.ts:166-175, 370-374), and apply deletes and reinserts (imports.ts:380-404).',
        refs: [
          'src/routes/-import.ts:3-39',
          'src/data/imports.ts:289-376',
          'src/data/imports.ts:380-404',
        ],
        borrowings: [
          {
            pattern: 'lens-state/cancelled-by-holes-or-a-stroke',
            fit: 'has',
            meaning:
              'A file cannot be presented twice: a text already kept is dropped from the batch (imports.ts:166, 175), and a plan that adds or changes nothing is blocked as Nothing new (imports.ts:370-374, -import-dialog.tsx:24-25).',
            scans: ['securities-01', 'statements-03'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:import',
        name: 'Import (kept file)',
        status: 'built',
        today:
          'A kept raw file with its frozen route; the institution lists only id and name (imports.ts:92-93), shown as File (institutions.$institutionId.tsx:137). Overlapping files join by key, the one with the later last row winning (imports.ts:228-231).',
        refs: [
          'src/data/imports.ts:92-93',
          'src/data/imports.ts:228-231',
          'docs/ledger.md:274-278',
        ],
        borrowings: [
          {
            pattern: 'lens-time/stated-period-and-its-place-in-the-series',
            fit: 'adopt',
            meaning:
              "In garner terms: each kept file states its window, first row to last, and its place among the institution's files. The preview prints the span once (-import-dialog.tsx:190-194, imports.ts:327-328); after apply only the file name remains (institutions.$institutionId.tsx:137). Revolut's file name carries from and to (ledger.md:582), but rows do not state their window (ledger.md:205).",
            scans: ['cards-02', 'statements-16', 'statements-18'],
            analogy: false,
          },
          {
            pattern: 'lens-state/counterfoil-left-behind',
            fit: 'has',
            meaning:
              'garner keeps the export whole as the record behind every imported entry and file observation (ledger.md:38, :276) and rebuilds them from it on every apply and remove (imports.ts:380-404).',
            scans: ['checks-09', 'checks-02'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:statement',
        name: 'Statement (parser output)',
        status: 'built',
        today:
          'Parser output, never stored: rows with label, unit, time, ref, legs, the printed balance, peer and memo, pending and reverted rows counted as skipped (statement.ts:9-24). chain orients each series by its balance and refuses a file whose balance does not follow (statement.ts:112-126).',
        refs: [
          'src/data/statement.ts:9-24',
          'src/data/statement.ts:112-126',
          'src/data/parsers/revolut.ts:14-62',
        ],
        borrowings: [
          {
            pattern: 'lens-time/running-balance-on-every-line',
            fit: 'has',
            meaning:
              "garner reads the bank's balance column as the check, never as a key: chain orients each series by it and refuses a file it does not follow (statement.ts:112-126, ledger.md:106), and the day's last printed balance becomes a file observation (imports.ts:255-259).",
            scans: ['statements-10', 'checks-06'],
            analogy: false,
          },
          {
            pattern: 'lens-state/standing-printed-on-the-face',
            fit: 'has',
            meaning:
              "A row's printed state decides whether it counts: COMPLETED rows are read, PENDING and REVERTED are skipped and counted (revolut.ts:26, 51-56), and the preview lists them as rows left out (-import-dialog.tsx:210).",
            scans: ['securities-08', 'receipts-23'],
            analogy: false,
          },
        ],
      },
      {
        id: 'concept:import-route',
        name: 'Import route (label to account)',
        status: 'built',
        today:
          'Each file label maps to one account, frozen on the import; a label already routed is fixed, a new one is a Picker (imports.ts:27-30, 98-110; -import-dialog.tsx:91-124).',
        refs: ['src/data/imports.ts:27-30', 'src/data/imports.ts:98-110', 'docs/ledger.md:149-170'],
        borrowings: [
          {
            pattern: 'statements/number-on-every-leaf',
            fit: 'has',
            meaning:
              'The label a file prints keys it to one account through a route frozen on the import (imports.ts:27-30, 98, 103-110; ledger.md:151): Revolut prints the product, ActivoBank the account number (ledger.md:28-29). Santander prints none, one account per export (ledger.md:30), so a second account of one source needs an institution of its own (ledger.md:119).',
            scans: ['statements-09', 'statements-16', 'statements-21'],
            analogy: false,
          },
        ],
      },
      {
        id: 'surface:drop',
        name: 'Drop overlay',
        status: 'built',
        today:
          'A hand of three statement cards over Drop to import or Import into {name}, and Bank statements in CSV or Excel (drop.tsx:12-57).',
        refs: ['src/ui/drop.tsx:12-57'],
        borrowings: [],
      },
    ],
    homeless: [
      {
        pattern: 'statements/account-stated-clause',
        note: 'garner never settles an account with the bank: no examination window, and a file can be removed or imported again at any time.',
      },
      {
        pattern: 'statements/tear-off-return-part',
        note: 'Nothing goes back to the bank; an import only reads.',
      },
    ],
    unprecedented: [
      {
        place: 'flow:import',
        note: 'Apply deletes and rebuilds every imported entry of the institution from the kept files (imports.ts:380-404). Paper was only ever added to.',
      },
      {
        place: 'surface:drop',
        note: 'A drop anywhere on the window starts an import into the institution or account in view (drop.tsx:53, ledger.md:147).',
      },
    ],
    top: [
      {
        pattern: 'lens-time/calendar-grid-with-closed-days-kept',
        place: 'concept:coverage',
        line: 'A quiet day and a missing file look the same.',
      },
      {
        pattern: 'lens-time/opening-to-closing-bridge',
        place: 'concept:coverage',
        line: 'The preview shows opening, change and balance; the account line stops at the opening.',
      },
      {
        pattern: 'lens-time/flagged-breaks-and-revisions',
        place: 'part:import-preview',
        line: "A file's changes are flagged before apply, never after.",
      },
      {
        pattern: 'reports/notes-under-the-table',
        place: 'concept:hole',
        line: 'A hole is a note under the table that no row points to.',
      },
      {
        pattern: 'lens-time/stated-period-and-its-place-in-the-series',
        place: 'concept:import',
        line: 'A kept file shows its name, not the window it covers.',
      },
      {
        pattern: 'lens-time/carried-across-the-page-break',
        place: 'concept:hole',
        line: 'The hole is the carried-forward check, the same in the ledger and in Discovery.',
      },
    ],
  },
]

export const looks: {
  summary: string
  objects: readonly PaperObject[]
  materials: readonly Look[]
} = {
  summary:
    "Candidates for the paper lane: a few curated, highly polished objects that carry the beauty of real finance paper, while the rest of garner stays flat. Each object names where it would live in garner, what makes the real ones beautiful, the patterns behind it, and full scans with detail crops. First set marks the recommendation; which objects enter the lane is Dmytro's pick.",
  objects: [
    {
      id: 'stamp',
      name: 'Stamp',
      first: true,
      garner:
        "A small vocabulary of status marks struck onto whatever just changed state: Imported on an applied file, Paired on a transfer, Proven where a file's printed balance meets the closing, Categorized on a movement the AI answered. One word each, a date band under it, one ink per kind of act.",
      beauty:
        "A status word in spaced condensed capitals over a changeable date band, struck in red, violet or blue over the black print so each office's act stays legible as a layer of its own. The ring datestamp with its bridge and the round seal add a second shape.",
      traits: [
        'marks/status-word-over-a-date-band',
        'marks/closed-vocabulary-of-office-states',
        'marks/ring-datestamp-with-date-bridge',
        'marks/round-official-seal',
        'marks/condensed-plain-stamp-lettering',
        'marks/colour-separates-the-layers',
        'receipts/rubber-stamp-overlay',
      ],
      scans: ['marks-01', 'marks-12', 'marks-09', 'marks-02', 'bills-17', 'statements-09'],
      details: [
        'marks/marks-02-voldaan',
        'marks/marks-02-voldaan-date',
        'lens-hierarchy/marks-01-paid-die',
        'marks/marks-09-postmark',
        'marks/marks-15-dial',
        'bills/bills-17-stamps',
        'lens-state/checks-12-paid',
        'receipts/receipts-21-stamp',
        'statements/statements-09-stamps',
        'marks/marks-08-seal',
      ],
      homes: [
        { id: 'flow:import', name: 'Import (preview, apply, remove)', status: 'built' },
        { id: 'part:pair-sheet', name: 'Pair sheet (the receipt)', status: 'built' },
        { id: 'concept:balance-observation', name: 'Balance observation', status: 'built' },
        { id: 'flow:categorize', name: 'Categorize (by hand and by the AI)', status: 'built' },
      ],
    },
    {
      id: 'receipt',
      name: 'Receipt',
      first: true,
      garner:
        "The pair sheet, which design.md already calls the receipt, as a narrow slip: the two accounts in the head, sent, fee and received as item lines, a closing rule and the total. Later a movement opened on its own, which has no view today, and the import preview's totals as a till tape.",
      beauty:
        'A narrow strip, mostly in one fixed-width face: right-aligned money in widely spaced digits, a rule or a row of dashes before the total, the total set larger or bold, and small print in the head and the foot.',
      traits: [
        'receipts/narrow-strip',
        'receipts/right-aligned-money-column',
        'receipts/closing-rule-before-the-total',
        'receipts/register-trail',
        'receipts/vat-summary-keyed-by-letters',
        'receipts/fiscal-security-block',
        'receipts/operation-symbols-on-the-tape',
        'cards/terminal-slip-stack',
      ],
      scans: ['receipts-01', 'receipts-16', 'receipts-17', 'receipts-02', 'cards-12', 'bills-03'],
      details: [
        'lens-grids/receipts-01-08-strips',
        'receipts/receipts-16-header',
        'lens-hierarchy/receipts-16-summe',
        'lens-numerals/receipts-02-wide',
        'receipts/receipts-17-tse',
        'receipts/receipts-08-items',
        'lens-numerals/receipts-08-totals',
        'cards/cards-12-carte',
        'bills/bills-03-columns',
      ],
      homes: [
        { id: 'part:pair-sheet', name: 'Pair sheet (the receipt)', status: 'built' },
        { id: 'concept:movement', name: 'Movement', status: 'built' },
        { id: 'part:import-preview', name: 'Import preview', status: 'built' },
      ],
    },
    {
      id: 'cheque',
      name: 'Cheque and counterfoil',
      first: true,
      garner:
        "A paired transfer as a cheque that leaves the sending account while its counterfoil stays behind: from and to, the amount in figures and again in words on a hatched band, the day, a serial. The counterfoil is the sending account's record of it; a transfer still to confirm is the cheque before it is signed.",
      beauty:
        'A guilloche or microtext ground under the writing, an engraved value ribbon, the amount written out on a hatched band and closed by a stroke, a serial on every part and often in red, an ornamental panel down the left edge, and the cut line between cheque and stub.',
      traits: [
        'checks/counterfoil-twin',
        'checks/amount-in-words-and-figures',
        'checks/hatched-band-under-the-amount',
        'checks/security-ground',
        'checks/serial-number-on-every-part',
        'checks/ornamental-left-margin',
        'checks/closed-words-line',
        'checks/code-line-in-a-clear-band',
        'lens-state/counterfoil-left-behind',
      ],
      scans: [
        'checks-09',
        'checks-02',
        'checks-25',
        'checks-12',
        'checks-20',
        'bills-01',
        'checks-03',
      ],
      details: [
        'checks/checks-02-ground',
        'checks/checks-14-ground',
        'checks/checks-25-microprint',
        'lens-hierarchy/bills-01-hatched-amount',
        'checks/checks-02-scales',
        'checks/checks-14-serial',
        'checks/checks-03-codeline',
        'checks/checks-26-receipt',
        'household/household-05-perforation',
        'receipts/receipts-26-stubedge',
      ],
      homes: [
        { id: 'concept:transfer', name: 'Transfer (and decision)', status: 'built' },
        { id: 'part:transfers-to-confirm', name: 'Transfers to confirm', status: 'built' },
        {
          id: 'part:transfer-routes',
          name: 'Transfers (routes between own accounts)',
          status: 'built',
        },
      ],
    },
    {
      id: 'certificate',
      name: 'Certificate',
      first: true,
      garner:
        "An asset's page headed by a certificate: the asset's name in the title cartouche, the amount held in figures and in words, its value beneath, a frame in one ink. Each account that holds it could follow as a numbered certificate of its own.",
      beauty:
        'An engraved frame in one colour around a black face, a cartouche holding the amount, an oval vignette under an arched ribbon, red serials in twin corners, a round seal between two signatures, and the coupon strip with its numbered dates.',
      traits: [
        'securities/bank-note-frame-and-imprint',
        'securities/amount-in-figures-words-and-ground',
        'securities/red-serial-number',
        'securities/engraved-vignette',
        'securities/signatures-flanking-the-seal',
        'securities/coupon-strip',
        'securities/cancellation-marks',
      ],
      scans: ['securities-01', 'securities-19', 'securities-08', 'securities-20'],
      details: [
        'lens-hierarchy/securities-01-title-cartouche',
        'securities/securities-01-denomination',
        'securities/securities-19-medallion',
        'lens-hierarchy/securities-19-twin-counters',
        'securities/securities-19-coupons',
        'lens-state/securities-01-serial',
        'securities/securities-08-seal',
        'securities/securities-01-cancel',
      ],
      homes: [
        { id: 'page:asset', name: 'Asset', status: 'built' },
        { id: 'part:holdings-table', name: 'Holdings table', status: 'built' },
      ],
    },
    {
      id: 'note',
      name: 'Note',
      first: false,
      garner:
        "An account card as a note rather than a mesh: the balance as corner numerals, the institution's mark as the vignette, the account's last digits as a serial in a second ink up the flank. It would replace or sit beside today's MeshCard, which is Dmytro's call.",
      beauty:
        'Large numerals in rosettes at the corners, a value line in display type, serials in a second ink reading up the flank, paired seals, and a red overprint for a later state.',
      traits: [
        'cards/corner-and-flank-numerals',
        'cards/serial-in-its-own-ink',
        'cards/value-in-words-and-numerals',
        'cards/overprint-and-validity-stamp',
        'cards/counterfoil-cut-through-ornament',
      ],
      scans: ['cards-05', 'cards-10', 'cards-09', 'cards-21', 'cards-18', 'cards-20'],
      details: [
        'lens-hierarchy/cards-10-corner-numerals',
        'cards/cards-05-serial-seals',
        'cards/cards-18-numeral-frame',
        'cards/cards-20-serial',
        'lens-hierarchy/cards-09-red-overprint',
        'cards/cards-21-cut-edge',
        'cards/cards-11-guilloche',
      ],
      homes: [
        { id: 'part:account-cards', name: 'Account cards', status: 'built' },
        { id: 'ui:mesh-card', name: 'MeshCard', status: 'built' },
      ],
    },
    {
      id: 'passbook',
      name: 'Pass book',
      first: false,
      garner:
        "An account's movements as the pages of a pass book: month heads as page heads with the balance brought forward, machine posted lines with their day stamped beside them, coloured rules and a large page numeral. Too much for the everyday table, so more likely a print view of one month.",
      beauty:
        'Red and blue rules, machine posted figures in a fixed face, dated RECD and PAID stamps beside the lines, huge outline page numerals, and the balance brought down at the top of the next page.',
      traits: [
        'statements/running-balance-column',
        'statements/brought-and-carried-forward',
        'statements/red-as-a-second-channel',
        'statements/clerk-s-initial-and-time-stamp',
        'statements/number-on-every-leaf',
        'ledgers/colored-ruling',
        'ledgers/carried-forward-line',
      ],
      scans: [
        'statements-09',
        'statements-01',
        'statements-02',
        'statements-04',
        'statements-10',
        'ledgers-21',
      ],
      details: [
        'statements/statements-01-redink',
        'statements/statements-09-stamps',
        'lens-time/statements-09-page-2',
        'statements/statements-04-head',
        'lens-time/statements-10-brought',
        'ledgers/ledgers-21-transport',
        'lens-time/ledgers-21-january-transport',
      ],
      homes: [
        { id: 'part:movements-table', name: 'Movements table with month headers', status: 'built' },
        { id: 'page:account', name: 'Account', status: 'built' },
      ],
    },
    {
      id: 'stampcard',
      name: 'Stamp card',
      first: false,
      garner:
        "Coverage as a card of month cells: each month a file covers gets its stamp and a missing month stays an empty cell, so a hole shows at a glance. A budget's months could later fill the same grid.",
      beauty:
        "A card ruled into equal cells waiting for stamps with the target count printed large, coded coupon cells on a rosette ground, and the Post Office's stamp circle.",
      traits: [
        'household/fixed-grid-of-stamp-spaces',
        'household/coded-coupon-cell',
        'household/patterned-ground',
        'household/registration-counterfoil',
        'lens-state/reserved-place-for-the-office-s-mark',
      ],
      scans: ['household-06', 'household-10', 'household-19', 'household-24'],
      details: [
        'household/household-06-inside',
        'household/household-06-head',
        'lens-hierarchy/household-06-target-31',
        'household/household-10-centre',
        'household/household-10-ground',
        'lens-time/household-10-month-cells',
        'household/household-06-coins',
      ],
      homes: [
        { id: 'concept:coverage', name: 'Coverage', status: 'built' },
        { id: 'ui:months', name: 'Months (Discovery run picture)', status: 'progress' },
        { id: 'planned:budgets-ui', name: 'Budgets', status: 'designed' },
      ],
    },
    {
      id: 'balancesheet',
      name: 'Balance sheet',
      first: false,
      garner:
        "Net worth on a chosen day as a typeset balance sheet: what is held, grouped by institution, with level totals under double rules. A year end could print as one, beside a chart in Playfair's manner of money in against money out.",
      beauty:
        "A letterspaced title block, small caps group heads, dot leaders from label to figure, inner and outer money columns and matching double ruled totals; Playfair's hand coloured lines with the balance between them tinted.",
      traits: [
        'reports/two-sided-account-form',
        'reports/level-totals-under-closing-rules',
        'reports/inner-and-outer-money-columns',
        'reports/leaders-from-label-to-figure',
        'reports/key-series-chart',
        'reports/attestation-block',
      ],
      scans: ['reports-01', 'reports-03', 'reports-07', 'reports-32', 'reports-27'],
      details: [
        'lens-hierarchy/reports-01-totals',
        'reports/reports-32-assets',
        'lens-time/reports-07-printed-diagonal',
        'reports/reports-27-scale',
        'lens-hierarchy/reports-27-turn-against',
        'lens-grids/reports-01-view',
      ],
      homes: [
        { id: 'part:history-card', name: 'History card (Home net worth card)', status: 'built' },
        { id: 'planned:history-range', name: 'History by range', status: 'roadmap' },
      ],
    },
  ],
  materials: [
    {
      id: 'inks',
      name: 'Inks',
      beauty:
        'Black print with each later hand in its own colour: red for serials, machine words and overprints, violet and blue for stamps and seals, green for frames and grounds. In garner they could come from the existing hues rather than new tokens.',
      scans: ['marks-02', 'marks-08'],
      details: [
        'marks/marks-02-voldaan',
        'receipts/receipts-21-stamp',
        'marks/marks-02-revenue',
        'lens-hierarchy/cards-09-red-overprint',
        'statements/statements-01-redink',
        'ledgers/ledgers-11-rules',
        'lens-hierarchy/marks-02-red-words',
        'marks/marks-08-seal',
      ],
    },
    {
      id: 'type',
      name: 'Type',
      beauty:
        "Condensed stamp capitals, the receipt's fixed-width face, typewriter slab serifs, OCR and MICR digits, engraved script and outlined numerals. garner bundles no font today. SF Mono and New York ship with macOS and the desktop web view reaches them as ui-monospace and ui-serif; Chrome, which runs the browser build, reaches neither, so the lane's faces are still to choose.",
      scans: ['marks-07', 'marks-04'],
      details: [
        'lens-hierarchy/marks-01-paid-die',
        'marks/marks-04-letters',
        'checks/checks-03-codeline',
        'lens-numerals/receipts-02-wide',
        'lens-hierarchy/forms-05-outlined-century',
        'lens-hierarchy/marks-03-outlined-century',
      ],
    },
    {
      id: 'grounds',
      name: 'Grounds',
      beauty:
        "Guilloche, microtext, hatching and star or rosette lattices under the writing: fine line work that is beautiful at arm's length and shows any scraping up close. SVG can draw them without a gradient.",
      scans: ['checks-02', 'household-10'],
      details: [
        'cards/cards-11-guilloche',
        'cards/cards-11-microtext',
        'checks/checks-02-ground',
        'marks/marks-08-ground',
        'forms/forms-08-ground',
        'household/household-10-ground',
        'lens-hierarchy/bills-01-hatched-amount',
        'checks/checks-25-microprint',
      ],
    },
    {
      id: 'edges',
      name: 'Edges',
      beauty:
        'Perforations, dashed tear lines with an order to cut, punched cancellation holes, a wavy cut through ornament, pin feed holes and notched feet: the paper shows how it was meant to come apart.',
      scans: ['securities-20', 'ledgers-27'],
      details: [
        'household/household-05-perforation',
        'securities/securities-20-perforations',
        'cards/cards-21-cut-edge',
        'receipts/receipts-26-stubedge',
        'lens-state/marks-02-holes',
        'ledgers/ledgers-27-chk-leftmargin',
        'securities/securities-08-punchcolumn',
        'receipts/receipts-22-holes',
      ],
    },
    {
      id: 'figures',
      name: 'Rules and figures',
      beauty:
        'Double rules under totals, dot leaders, outlined and corner numerals, asterisk guards and widely spaced machine digits: on finance paper the figures carry the ornament.',
      scans: ['ledgers-16', 'household-01'],
      details: [
        'ledgers/ledgers-16-foot',
        'lens-grids/markets-26-leaders',
        'lens-hierarchy/forms-05-outlined-century',
        'lens-numerals/ledgers-27-stars',
        'reports/reports-22-rules',
        'lens-hierarchy/household-02-total-rule',
      ],
    },
  ],
}
