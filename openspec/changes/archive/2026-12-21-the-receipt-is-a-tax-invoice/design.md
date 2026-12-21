# Design: The Receipt Is a Tax Invoice

## Context

The online receipt (#54) is drawn by the landing repository's Worker
(`shawarmania` → `worker/src/`) from one payload, which the Worker gets from one
ops function, `bill_public_receipt(token, …)`, called with the service role. The
Worker never computes: `content.ts` turns stored integer-paise figures into the
strings both the page and the PDF print. The counter's receipt pop-up
(`ReceiptViewer`) frames that same page in its counter view.

Every bill is stored `pricing_mode = 'no_tax'`, `tax_paise = 0`, and the bill
identity `total = subtotal − discount + tax + rounding` is written into check
constraints, `billTotals()` and `billing_validate_totals`. Menu prices include
GST (owner, 2026-11-30), at 5% (Prithwish Chatterjee, the LLP's accountant,
2026-11-30).

## Sketch (as approved, phone width)

```
┌──────────────────────────────────────┐
│             [Shawarmania]            │
│            ( TAX INVOICE )           │  new: outlined pill
│             Kalyani Cafe             │
│        GSTIN 19ABAFD3896L1ZV         │  new: directly under the name
│ Bill 4127        30 Nov 2026 · 8:42 pm│
│ Takeaway      ★ Gold   +91 ••••• •0042│
├──────────────────────────────────────┤
│ Mayonnaise Chicken Shawarma     ₹310 │
│ 2 × ₹155                             │
│ …                                    │
│ Packaging                        ₹10 │
├──────────────────────────────────────┤
│ Subtotal                        ₹665 │
│ Free packaging                  −₹10 │
│ Menu Discount (10%)          −₹45.50 │
│ Points (40)                     −₹40 │
│ Round up                       ₹0.50 │
│ ──────────────────────────────────── │
│ Total                           ₹570 │  gone: the Paid by line under it
│ ──────────────────────────────────── │  new section, from here
│ GST included in total         ₹27.14 │
│ Taxable value                ₹542.86 │
│ CGST @ 2.5%                   ₹13.57 │
│ SGST @ 2.5%                   ₹13.57 │
│ ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ │
│ SAC                           996331 │
│ Place of supply     West Bengal (19) │
│ ──────────────────────────────────── │
│ +30 pts earned      Balance: 102 pts │  moved: last, below the GST
│           [ Download PDF ]           │
└──────────────────────────────────────┘
          Shawarmania · Kalyani Cafe
 De & Datta LLP · A-10/399, Kalyani, Nadia, WB 741235   new: replaces "Operated by"
```

The owner's notes on the first draft: the GSTIN belongs under the heading, not
at the foot of the header; SAC and place of supply run together on one line read
badly, so each is a label and value row; the new parts should match the
receipt's own rhythm (a hairline rule, labels left, amounts right) rather than
sit in a box of their own. And on the real-bill renders: the points line between
the tender and the GST read as one odd narrow strip in the middle, so a tax
invoice draws it last, below the place of supply. A receipt with no tax invoice
keeps it where it is, straight under the tender. And a tax invoice drops the
*Paid by* line altogether: neither a GST invoice nor a bill needs the tender, and
the line was an extra. (Carrying it on the total's line, centred or bracketed
beside *Total*, was tried on the renders and dropped for the same reason.) The
Total row itself is today's, its large amount included. With nothing under it,
the GST's rule is set as far below the total's text as the rule above it: 22.8px
on the page, about 14pt in the PDF, measured on 2026-11-30.

## Decisions

### D1. The split is read from the stored total, never stored by the till

`gst_included_split(total_paise, rate_bp)` is an immutable SQL function:

```
taxable = round(total × 10000 / (10000 + rate_bp))   -- numeric, half away from zero
tax     = total − taxable
cgst    = floor(tax / 2)
sgst    = tax − cgst                                  -- the odd paisa
```

All integer paise in and out; the division happens once, in `numeric`, and is
rounded once. The three parts add back to the total by construction. Cases
pinned in pgTAP and, for the demo's TypeScript twin, in
`src/domain/gst-split-cases.json`: ₹570 → 54286 / 1357 / 1357; ₹139 → 13238 /
331 / 331; ₹1 → 95 / 2 / 3; ₹0 → 0 / 0 / 0.

**Rejected: writing the tax at sale.** It means a new billing command (`_v2`), a
new outbox payload shape, a counter change behind a gate, and a decision about
what `tax_paise` means. `tax_paise` is tax *added to* the price; storing
included tax there breaks the bill identity in three places at once, which is
the exact failure `lint:totals` exists to prevent. And it would only cover bills
rung after the switch, while the paper-sales script and the counter would each
need it separately.

**Rejected: computing in the Worker.** The Worker's rule is that it prints
stored figures and computes nothing (#54 D-money). Two implementations of the
split (Worker and the manager's bill detail) would be two places to disagree.

**What makes reading at read time safe.** The inputs are the bill's stored
`total_paise` (append-only once settled) and a registration row that is never
edited (D2). The function is immutable and its cases are pinned, so a receipt
reads the same in a year as today. Changing the rounding rule later is a
`gst_included_split_v2` with its own effective date, never an edit.

### D2. `outlet_gst_registrations`: append-only, effective-dated, per outlet

```
id               uuid pk
outlet_id        uuid not null → outlets
gstin            text not null   check ^[0-9]{2}[A-Z0-9]{13}$
legal_name       text not null
address          text not null
state_name       text not null   e.g. West Bengal
sac              text not null   check ^[0-9]{6}$, 996331 today
rate_bp          integer not null check 0 < rate_bp ≤ 2800 and even
effective_from   date not null   a business date
created_at       timestamptz
unique (outlet_id, effective_from)
```

The registration in force for a bill is the outlet's row with the greatest
`effective_from` on or before the bill's `business_date`. The state code shown
as "(19)" is the GSTIN's first two digits, not a column: it cannot disagree with
the GSTIN.

A trigger refuses every update and delete. A changed rate, address or GSTIN is
a new row from a new date, so an old receipt keeps the terms it was issued
under. There is deliberately no "ended" state: a registration cancelled with
the GST department is a row change the owner has not needed, and the gate turns
the whole thing off in seconds meanwhile.

**Per outlet, not one for the business**, because a franchise outlet is likely a
separate registered entity with its own GSTIN, and `bill-gst-breakup` asked
exactly that. Two outlets of the same LLP carry the same GSTIN on two rows.

**Rejected: a column on `outlets`.** It cannot carry history, and editing it
would restate every receipt ever issued.

**Rejected: constants in the Worker.** The legal name already lives there as a
constant (`OPERATOR_LINE`), and that is fine for one sentence, but a GSTIN is
per outlet and a rate is per date. And the manager's bill detail needs the same
facts.

**RLS.** The table is outlet-scoped. `select` for the owner and for a franchise
admin of the outlet, exactly as `bills_select` admits them; no insert, update or
delete policy at all, so only the service role (the agent, by SQL, at release)
writes it. An isolation case proves a franchise admin cannot read another
outlet's row, by hand-crafted request.

### D3. `bill_tax_invoice(bill_id)`: one reader for the receipt and the bill detail

A `security invoker` SQL function returning the tax-invoice object for one bill,
or null:

```
{ gstin, legal_name, address, state_name, state_code, sac, rate_bp,
  cgst_rate_bp, sgst_rate_bp,
  split: { taxable_paise, cgst_paise, sgst_paise, tax_paise } | null }
```

Null when the gate is off, the bill is not visible to the caller, or no
registration is in force on its business date. `split` is null for a cancelled
bill (D5).

**Invoker, on purpose.** Called by a franchise admin from the app, the bill and
registration reads go through their RLS, so a hand-crafted call for another
outlet's bill id returns null and reveals nothing. Called from inside
`bill_public_receipt_v2`, which is `security definer`, it runs as that
function's owner and reads the token's bill. One function, two callers, no
second copy of the rules.

### D4. `bill_public_receipt_v2`: today's payload plus `tax_invoice`

`bill_public_receipt` is published and called by the live Worker, so it is not
replaced (migrations only add). `bill_public_receipt_v2(token, address, agent)`
calls it, which keeps the refusal rules, the view log and every existing field
in one place, then resolves the token's bill once more and adds
`tax_invoice: bill_tax_invoice(bill_id)`. A null from v1 is returned as null.
`service_role` only, like v1.

The view is logged once (by v1). The extra select is one indexed lookup on
`bill_public_links.token`.

**Rejected: a separate `bill_public_tax_invoice(token)` the Worker calls
second.** Two round trips per receipt, and a second token-taking function is a
second surface to keep refusing identically.

### D5. A cancelled bill: label and GSTIN, no split

A voided bill charged nothing and so no tax. It keeps its *Cancelled* banner
and, if it fell inside a registration, the "Tax invoice" label and GSTIN, so
the document still says whose invoice it was; the GST section is not drawn.

### D6. The gate is read in three places, all reads

- `bill_tax_invoice` returns null while `app_change_gate('tax-invoice')` is
  false, so the customer's own link obeys the owner's switch without any
  Worker change.
- The manager's bill detail asks for the split only while
  `useChangeGate('tax-invoice')` is on, so an off page makes no extra request.
- Nothing in the counter's billing path reads it.

### D7. The manager's bill detail

Under the *Paid by* notice, a quiet block in the bill detail's own idiom
(semantic tokens, `Money`): *GST included* and its amount, then *Taxable
value*, *CGST 2.5%* and *SGST 2.5%*. No SAC, place of supply or address: the
manager knows where their shop is; the block is there so the owner can see what
the customer's invoice says. It is not drawn for a bill with no tax invoice, a
cancelled bill, or while the request is in flight (no shimmer: the block simply
appears below everything else, which reflows nothing above it).

Adapter: `billing.billTaxInvoice(billId)`, live by `rpc('bill_tax_invoice')`,
mock from the demo's own registration for its outlets and the TypeScript twin of
D1, `gstIncludedSplit`, tested against the same cases.

### D8. The Worker (child change)

The Worker calls `bill_public_receipt_v2`. Where it answers 404 (PostgREST
`PGRST202`, the function does not exist yet in that project) the Worker calls
`bill_public_receipt` instead, so it can deploy before or after this migration.
`content.ts` adds the label, the GSTIN, the GST section and the registered
address only when `tax_invoice` is present; absent, every string is today's. The
`assertNamesNobody` tripwire still runs over the whole payload; nothing new
carries ten digits in a row.

## Money arithmetic

One division, in `numeric`, rounded once (D1). Everything stored and returned
is integer paise. No float anywhere: the TypeScript twin uses integer
arithmetic (`Math.round((total * 10000) / (10000 + rate))` is exact for these
magnitudes, and its cases are the SQL's).

## Offline

Not involved. Nothing is written at the counter, the outbox is untouched, and
the manager's bill detail is an online screen.

## Version skew

- **`outlet_gst_registrations`** — new; no published build reads it.
- **`gst_included_split`, `bill_tax_invoice`, `bill_public_receipt_v2`** — new
  functions; no published build calls them. `bill_public_receipt` is untouched,
  so the live Worker keeps working whatever ships first.
- **`change_gates` row `tax-invoice`** — inserted off, as every gate is.
- **The Worker** falls back to v1 where v2 is missing (D8), and renders nothing
  new without `tax_invoice`.

**Turning the gate off** returns `tax_invoice: null` from the next request on;
the receipt and the bill detail read exactly as today. Nothing was persisted by
the on path, so there is nothing to strand (`roundTrip: none`). Registration
rows stay, inert.

## The accountant's answers (owner, 2026-11-30)

The questions put to the accountant before the gate goes on, and what came back:

1. **Invoice numbering.** A tax invoice needs a serial number unique for the
   financial year *per GSTIN*; bill numbers are unique and gapless *per outlet*.
   **The bill number is the invoice number.** With one outlet trading under the
   GSTIN that is the same thing; a second outlet under it would need an outlet
   prefix on the printed number.
2. **Points.** **A discount**: points lower the taxable value, as built.
3. **Packaging.** **5% with the food**, as one supply, as built.
4. **Signature.** **Not needed** on the online invoice.
5. **Start date.** **1 December 2026**, the day the gate goes on, as the
   registration row's `effective_from`. The registration runs from 25 September
   and the café from 1 October, but October and November were not issued as tax
   invoices and stay as they were: those receipts keep today's look, and their
   filing is the accountant's from the bill totals.
6. **Address.** The GST certificate (REG-06, in the LLP's Drive) names one place
   of business, A-10/399, Kalyani, the LLP's registered office, with no
   additional place of business. A tax invoice must carry the supplier's
   address (CGST Rules, rule 46), and the accountant's answer is **the LLP's
   registered address, as the certificate states it** (Shawarmania Legal group,
   2026-12-01): *A-10/399, Kalyani, Nadia, West Bengal 741235*. The owner had
   first chosen the café's B-10/265 to keep the head office off receipts; the
   row went in with it at release and was corrected to A-10/399 at 11:15 IST,
   before the day's first bill, the only edit the append-only table has had.

On a sample PDF of the finished invoice (a made-up bill 2901: two discounts,
packaging, CGST ₹9.71 and SGST ₹9.72), the accountant answered "this is fine,
do it this way" (Shawarmania Legal, 1 December). His one condition: the
serial must run on with no gap or mismatch, and a cancelled bill must stay in
the system, to be reported to him so he can say how to adjust it. Bill
numbers are already gapless per outlet, and a cancelled bill keeps its number
and its receipt, marked cancelled, with no GST.
