## MODIFIED Requirements

### Requirement: The receipt states what was charged, exactly as it was stored

The receipt SHALL show the outlet, the bill number, the business date and the time
of sale, every line with its quantity and the unit price that line snapshotted,
every discount recorded on the bill as its own line naming its basis, the rounding
line, the total, and the payment allocation across every method used.

The receipt SHALL show the list price a line snapshotted, and SHALL NOT show a
reduced unit price.

Every monetary figure the receipt shows SHALL be a stored value formatted for
display, or a figure the ops database returns for display. The receipt SHALL NOT
recompute a subtotal, a discount, a rounding amount, a total or a tax amount.

A receipt whose payload carries no tax invoice SHALL be a receipt and SHALL NOT
resemble a tax invoice: no GSTIN, no tax breakup, and no tax line.

#### Scenario: A discounted bill

- **WHEN** a bill carrying a menu discount and a bill discount is served
- **THEN** each discount reads as its own line naming what it was, the lines show
  their list prices, and the rounding line and total are those the bill stored

#### Scenario: A bill discounted in full

- **WHEN** a bill whose discount reached its whole subtotal is served
- **THEN** the receipt shows the giveaway, the rounding that carried it to one
  rupee, and a one rupee total, rendered as the honest figures they are

#### Scenario: A split payment

- **WHEN** a bill settled across two tender methods is served
- **THEN** both allocations are shown with their amounts

#### Scenario: A bill with no tax invoice

- **WHEN** a bill whose outlet has no GST registration in force on its business
  date, or any bill while `tax-invoice` is off, is served
- **THEN** the receipt carries no GSTIN, no tax breakup and no tax line, exactly
  as before

## ADDED Requirements

### Requirement: An outlet's GST registration is a dated record that is never edited

An outlet's GST registration SHALL be recorded as its GSTIN, registered legal
name, address, state, SAC, GST rate in basis points, and the business date it
applies from. A bill SHALL be governed by the outlet's registration with the
latest start date on or before the bill's business date, and by none when there
is no such registration.

A registration SHALL NOT be updated or deleted. A change of rate, address or
GSTIN SHALL be a new registration from a new date.

Only the service role SHALL write registrations. The owner, and a franchise admin
of the registration's outlet, SHALL be able to read them; no other caller SHALL.

#### Scenario: A rate changes

- **WHEN** a registration at 5% from 1 December is followed by one at 12% from
  1 April
- **THEN** a bill of 31 March states 5%, a bill of 1 April states 12%, and the
  March bill's receipt opened in May still states 5%

#### Scenario: An edit is refused

- **WHEN** anyone, the service role included, updates or deletes a registration
- **THEN** the database refuses it

#### Scenario: Another outlet's registration

- **WHEN** a franchise admin of one outlet requests another outlet's registration
  by hand-crafted request
- **THEN** no row is returned

### Requirement: The GST included in a bill is split from its stored total

The GST included in a bill SHALL be worked out from the bill's stored total and
its registration's rate, in integer paise: the taxable value is the total
× 10000 / (10000 + rate in basis points), rounded once to the nearest paisa; the
GST is the total less the taxable value; CGST is half the GST rounded down; SGST
is the rest. The taxable value, CGST and SGST SHALL add up to the total exactly.

The split SHALL be computed by the ops database, and every reader SHALL show the
figures it returns.

#### Scenario: An ordinary bill

- **WHEN** a ₹570 bill is split at 5%
- **THEN** the taxable value is ₹542.86, CGST ₹13.57 and SGST ₹13.57

#### Scenario: An odd paisa

- **WHEN** a ₹1 bill is split at 5%
- **THEN** the taxable value is ₹0.95, CGST ₹0.02 and SGST ₹0.03

### Requirement: A registered outlet's receipt is a tax invoice

While `tax-invoice` is on, the receipt of a bill governed by a GST registration
SHALL say it is a tax invoice, SHALL show the registration's GSTIN directly under
the outlet's name, and SHALL show, below the total, the GST included in the total
with the taxable value, CGST and SGST each at its rate, then the SAC and the place
of supply as the registration's state with the GSTIN's state code. Its small print
SHALL name the registered legal name and address. The PDF SHALL carry the same.

No figure above the total SHALL change, and the total SHALL be the bill's stored
total.

A cancelled bill's receipt SHALL keep the tax-invoice label and the GSTIN and SHALL
show no GST.

#### Scenario: A gold takeaway bill with discounts and points

- **WHEN** a ₹570 bill carrying free packaging, a menu discount, points and a
  round-up is served from a registered outlet with `tax-invoice` on
- **THEN** every row above the total reads as before, the total is ₹570, no
  *Paid by* line follows it, and below it the receipt reads GST included ₹27.14: taxable value ₹542.86, CGST @
  2.5% ₹13.57, SGST @ 2.5% ₹13.57, SAC 996331, place of supply West Bengal (19),
  and only then the points earned and the balance

#### Scenario: A cancelled bill

- **WHEN** a cancelled bill from a registered outlet is served with
  `tax-invoice` on
- **THEN** it reads Cancelled, carries the tax-invoice label and the GSTIN, and
  shows no GST section

#### Scenario: The gate is turned off

- **WHEN** the owner turns `tax-invoice` off
- **THEN** the next request for any receipt reads exactly as it did before this
  change

### Requirement: The manager's bill detail states the GST its receipt states

While `tax-invoice` is on, a bill's detail for the owner or its outlet's franchise
admin SHALL show the GST included in the bill's total, with the taxable value,
CGST and SGST, read from the same database reader as the receipt. A bill with no
tax invoice, and a cancelled bill, SHALL show none. While the gate is off the bill
detail SHALL make no request for it.

#### Scenario: A manager reads a registered bill

- **WHEN** a franchise admin opens a ₹570 bill from their registered outlet with
  `tax-invoice` on
- **THEN** the detail shows GST included ₹27.14, taxable value ₹542.86, CGST
  ₹13.57 and SGST ₹13.57

#### Scenario: Another outlet's bill, by hand-crafted request

- **WHEN** a franchise admin asks the database for the tax invoice of another
  outlet's bill
- **THEN** it returns nothing
