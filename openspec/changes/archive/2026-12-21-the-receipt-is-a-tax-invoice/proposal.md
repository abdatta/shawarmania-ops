# Proposal: The Receipt Is a Tax Invoice

> **#87** · **Model**: Opus · **Wave**: F · **Depends on**: #54
> `public-bill-receipt`, #58 `the-receipt-says-its-yours`, #60
> `orders-carry-how-they-were-served`, #62 `a-regular-earns-points-and-gold` ·
> **Child**: `shawarmania` → `openspec/changes/the-receipt-is-a-tax-invoice/` ·
> **Gate**: with `tax-invoice` on, the online receipt of a bill from an outlet
> registered for GST is a tax invoice: it says so, carries the outlet's GSTIN
> under its name, and states the GST included in its total, split into CGST and
> SGST, with the SAC, the place of supply and the registered legal name and
> address; the manager's bill detail states the same split; off, both are
> exactly today's

## Why

De & Datta LLP, which operates Shawarmania, has been registered for GST
(regular, GSTIN `19ABAFD3896L1ZV`) since 25 September 2026. On 30 November
Supratik asked for the GST number on the online receipt. The owner decided a
number alone is not enough: a regular registrant's customer document should be
a tax invoice, which states the tax as well as the number. The same day the
LLP's accountant, Prithwish Chatterjee, confirmed the rate: **5%, as 2.5% CGST
and 2.5% SGST**, the restaurant rate without input tax credit. The owner
confirmed that **menu prices already include GST**.

So nothing a customer pays changes. The receipt says how much of what they paid
was GST.

The receipt was built (#54) to carry no GSTIN and no tax line, on purpose: every
bill is recorded `no_tax`, and a receipt with a GSTIN but no tax figures would
look like a tax invoice with its tax missing. That rule was written on 2
September, three weeks before the registration. `openspec/todos/bill-gst-breakup.md`
named "the business registers for GST" as the trigger to revisit it; it has
fired.

## What changes

**A receipt from a registered outlet becomes a tax invoice** (see the sketch in
`design.md`). Everything a receipt shows today stays where it is, in the same
words. Four things are added:

- **"Tax invoice"**, a small outlined label above the outlet's name.
- **The GSTIN**, directly under the outlet's name.
- **A GST section** straight under the total: *GST included in total* with the
  GST amount at the right, then *Taxable value*, *CGST @ 2.5%* and
  *SGST @ 2.5%*, each with its amount, then the *SAC* (996331) and the *Place of
  supply* (West Bengal (19)) as label and value rows. It sits below the total,
  never above it: with GST-inclusive prices, CGST and SGST above the total would
  read as added on top of it.
- **The points line moves last**, below the place of supply, so it does not sit
  as a lone strip between the total and the GST.
- **No *Paid by* line.** Neither a GST invoice nor a bill needs the tender, and
  it was an extra line.
- **The registered legal name and address** in the small print, in place of
  "Operated by De & Datta LLP".

The PDF carries exactly the same rows as the page, as it already must.

**The split is of what the customer actually paid.** GST is worked out on the
bill's stored total, after every discount, free packaging, points and the
round-up: taxable value is the total × 100/105, rounded to the paisa, the GST
is the rest, and it halves into CGST and SGST with any odd paisa on SGST. The
three always add back to the total exactly. A ₹570 bill reads ₹542.86 + ₹13.57
+ ₹13.57; a ₹1 giveaway reads ₹0.95 + ₹0.02 + ₹0.03.

**A cancelled bill** keeps its *Cancelled* banner, its "Tax invoice" label and
GSTIN, and shows no GST section: a cancelled invoice charged no tax.

**Which bills.** A bill is a tax invoice only when its outlet has a GST
registration in force on the bill's business date. The registration is a record
of the outlet's GSTIN, legal name, address, state, SAC, rate and the date it
applies from, entered once by the agent at release (there is no screen for it;
see Non-goals). Bills before that date, and every bill of an outlet with no
registration, read exactly as today. A registration is never edited: a new
rate or a new address is a new record from a new date, so a receipt opened a
year later still states the rate it was charged at.

**The manager's bill detail** shows the same split under the bill's total, from
the same database reader, so the owner can see what a customer's invoice says
without opening the link.

**Nothing at the counter changes.** No bill is written differently: the split
is read from the stored total, never stored by the till. The counter's receipt
pop-up frames the real receipt page, so it shows the new rows too.

## Non-goals

- **No GST at the counter.** Bills stay `pricing_mode = 'no_tax'` with
  `tax_paise = 0`. Those columns mean tax added on top of the price, which these
  bills do not have; the included GST is read from the total, not stored.
- **No screen for the registration.** One outlet trades, and the registration
  changes perhaps once a year. A franchise outlet with its own GSTIN is the
  trigger for an owner-facing form.
- **No per-line or per-category rates.** One rate per registration, applied to
  the whole bill. Everything on the menu is restaurant service at 5%.
- **No change to bills before the registration's start date**, and no
  restatement of October and November. Filing those months is the accountant's
  work from the bill totals.
- **No B2B invoice**: no buyer GSTIN, no e-invoicing (IRN). Every customer is a
  consumer.
- **No aggregator orders.** Zomato and Swiggy collect and pay GST on their
  orders themselves (section 9(5)), and those orders have no receipt link.
- **No GST reports or exports.** The accountant works from the statement and
  the bills; a GST summary is its own change if they ask for one.
- **No change to the SMS or WhatsApp message**, which carries only the link.

## Change gate

`tax-invoice` (*TX*).

- **On:** A registered outlet's online receipt is a tax invoice, with its GSTIN
  and the GST included in its total split into CGST and SGST, and a manager's
  bill detail shows the same split.
- **Off:** The online receipt carries no GSTIN and no tax, and the bill detail
  shows no GST, as today.

*Depends on:* nothing.

The gate is read in the database, by the new receipt reader and the bill
detail's read, so the customer's own link obeys it, not only the app; the app
reads it too, so an off bill detail makes no extra request. Off is today's
receipt exactly: the new reader returns what the current one does. Turning it
off strands nothing, because the on path writes nothing.

The registration record is a second, slower switch: no record, no tax invoice,
whatever the gate says. The gate is the owner's; the record is the agent's, at
release.

The landing repository's Worker (the child change) renders the new rows only
when the payload carries them, and falls back to today's reader where the new
one does not exist yet, so either repository can release first.

## Durable documentation

- `docs/BUSINESS_CONTEXT.md` — the legal entity table gains the GST rate and
  that menu prices include GST (a fact now, not "appear to be"); the Menu
  section's sentence about tax-inclusive prices is made definite.
- `docs/DATA_MODEL.md` — `outlet_gst_registrations`, its append-only rule and
  RLS, `gst_included_split`, `bill_tax_invoice` and
  `bill_public_receipt_v2`.
- `docs/SCREENS.md` — the bill detail's GST rows.
- `docs/LIMITATIONS.md` — one rate per registration, no B2B invoice, bill
  numbers unique per outlet rather than per GSTIN (see design, the accountant's answers).
- `openspec/todos/bill-gst-breakup.md` — narrowed to what remains (GST added on
  top of a price, per-line rates, reports), or retired if nothing does.

## Decisions taken with the owner

- **A split, not just the number** (owner, 2026-11-30): "we will have to show
  the split on the bill now, not just the GST in number".
- **Prices include GST** (owner, 2026-11-30).
- **5%: 2.5% CGST + 2.5% SGST** (Prithwish Chatterjee, the LLP's accountant, in
  the Shawarmania Legal group, 2026-11-30).
- **Layout** (owner, 2026-11-30, from two drawn samples): the GSTIN directly
  under the outlet's name; the GST section below the total with its amounts
  aligned at the right; SAC and place of supply as their own label and value
  rows, not run together on one line.
- **Build it end to end and push it to staging** (owner, 2026-11-30, overnight).
  The owner had not approved a demo first; the gate stays off in production
  until they turn it on.
