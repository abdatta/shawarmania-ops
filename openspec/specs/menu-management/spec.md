# Menu Management

## Purpose

What an outlet sells and for how much, and who may change it. Two frequent actions shape the whole capability: availability is flipped mid-service by whoever is standing in the kitchen, and a price change is rare, deliberate, and **never retroactive** — bills snapshot what they charged, so the menu can move without rewriting what has already been sold. A Biller reads it from the counter's own menu column rather than from a surface of their own; the database is what stops them writing it.

## Requirements

### Requirement: The menu surface lists every category and item for one outlet

The menu surface SHALL show an outlet's menu categories in sort order, each
with its items in sort order, and SHALL show for every item its name, price,
availability, and whether it is vegetarian. An outlet with no menu SHALL show
an empty state saying what to create, never a blank region.

#### Scenario: An outlet with a menu

- **WHEN** a Franchise Admin opens the menu surface for an outlet that has categories and items
- **THEN** every category appears in sort order with its items beneath it, each showing name, price and availability

#### Scenario: An outlet with no menu yet

- **WHEN** the menu surface is opened for an outlet with no categories
- **THEN** an empty state states what to create first, and the create action is offered from it

### Requirement: Vegetarian status is conveyed by shape as well as colour

Every place the menu marks an item vegetarian or non-vegetarian SHALL convey
the distinction by shape and by an accessible text label, not by colour alone.

#### Scenario: A colour-blind reader

- **WHEN** any surface renders a menu item's vegetarian marker
- **THEN** the marker carries a distinct shape per value and a text label available to assistive technology, in addition to its colour

### Requirement: Availability is a distinct, thumb-reachable action

Changing an item's availability SHALL be a single action on the item's row,
separate from opening the item for editing, and the item's rendered state
SHALL change immediately to reflect it. The action SHALL be named for what it
does — **Mark unavailable** on an available item and **Mark available** on an
unavailable one — and SHALL NOT be a bare on/off word, because *off* does not say
whether the item is gone from the menu or only sold out. An unavailable item SHALL
remain visible and SHALL be labelled **Unavailable** rather than removed from the
list.

#### Scenario: Marking an item unavailable

- **WHEN** a Franchise Admin chooses Mark unavailable on an item that is available
- **THEN** the item is marked unavailable in place, and no editing form is opened

#### Scenario: An unavailable item stays on the list

- **WHEN** the menu surface renders an item that is not available
- **THEN** the item is present and labelled Unavailable, and its action reads Mark available
### Requirement: A price change applies only to future bills

Editing an item's price SHALL state, before it is saved, that the new price
applies to future bills only. Bills already recorded SHALL be unaffected by
the change, because their line items store the name and unit price as charged.

#### Scenario: Editing a price

- **WHEN** a Franchise Admin changes an item's price
- **THEN** the surface states that the change applies to future bills only before the change is saved

#### Scenario: A recorded bill after a price change

- **WHEN** an item's price is changed after a bill containing that item was settled
- **THEN** that bill's stored line item name, unit price and totals are unchanged

### Requirement: A Biller may read the menu and may not change it

A Biller SHALL be able to read their outlet's menu — every item, its price, its
vegetarian marker and whether it is currently sellable — **from the counter
itself**, without navigating away from the bill they are composing. There SHALL
NOT be a separate read-only menu surface in the Biller's shell: the counter's menu
column carries those facts permanently, and a second page carrying the same facts
is a second place to look.

Every menu write SHALL be refused for a Biller by the data layer rather than by the
absence of a control or of a surface. An unavailable item SHALL remain visible to
the Biller, labelled **Unavailable** and **without its price**, since a price nobody can sell
is one a biller might quote before noticing.

#### Scenario: A Biller checks what is available and what it costs
- **WHEN** a Biller needs to know whether an item is on and what it charges
- **THEN** the counter's own menu column answers both without leaving the till, and no Menu entry exists in that shell

#### Scenario: A Biller attempts a menu write
- **WHEN** a Biller session attempts to create, edit, or change the availability of a menu item
- **THEN** the write is refused by the data layer, unchanged by the read-only surface having been removed

#### Scenario: An item the kitchen has run out of
- **WHEN** an item is marked unavailable
- **THEN** the Biller still sees it, labelled Unavailable, carrying no price, and cannot add it to a bill
### Requirement: Menu prices are integer paise

Menu item prices SHALL be held and passed as integer paise, converted from
rupees only at the input boundary and to rupees only at the display edge.

#### Scenario: A price typed in rupees

- **WHEN** a Franchise Admin enters a price in rupees and saves it
- **THEN** the value passed to the data layer is integer paise

### Requirement: The menu is a real record a manager creates and maintains in the app

An authorised manager SHALL create, rename, reprice, reorder, mark unavailable and
remove menu categories and items for an outlet they are entitled to, entirely
through the application and with no SQL. Prices SHALL be entered and stored in
integer paise. A removed item SHALL disappear from the counter and an unavailable
one SHALL refuse to be sold there, without altering any bill or order line
already captured.

**Removing is not deleting.** The action SHALL be named **Remove**, and SHALL
confirm before it acts. A removed item SHALL leave the working menu for good while
its row is kept, because captured order and bill lines refer to it; there is no
restore action, and adding the item again is how it comes back. Unavailable is
the temporary state and Remove the permanent one, and the two SHALL NOT share a
word.

**A gate must be reachable from an empty database.** Billing cannot go live at an
outlet until that outlet's menu exists, and it must have arrived by a route a new
franchisee could repeat.

**A category SHALL NOT be a thing a manager creates on its own.** The unit of work
is the item; a category is the heading items are grouped under, entered as a
free-form field on the item that suggests the outlet's existing categories and
creates an unrecognised one on the way through — the pattern the expense list
already uses. The surface SHALL therefore offer one add action, and SHALL NOT be
able to leave an empty category behind.

**A near miss SHALL be caught by comparison, and offered as a choice.** Because a
near miss silently fragments the counter's grid, a category the outlet does not
already have SHALL be compared against the ones it does before it is created. The
comparison SHALL ignore case, accents, punctuation and spacing, and SHALL find the
same name spelled differently, a singular beside a plural, a transposition or a
dropped or added letter, and one name sitting inside another. Where it finds
candidates, the surface SHALL present them as selectable choices at the moment of
confirmation, and choosing one SHALL file the item under that existing category
under its existing spelling — the correction belongs where the mistake was caught,
not behind a cancel and a retype. Creating the typed category anyway SHALL be one
of those choices rather than a separate route.

Selecting a choice SHALL NOT commit it. One action SHALL commit whichever choice
is selected, and SHALL be unavailable until one is, because a row that filed the
item the instant it was touched would put it under the wrong heading on a
mistaken tap — the fault this whole requirement exists to prevent. No choice SHALL
be selected by default, so the category is one the manager picked rather than one
the dialog did.

**Where nothing matches, nothing SHALL be asked.** A confirmation that fires on
every new category is read by nobody by the fourth item, and an outlet's whole menu
is entered in one sitting. An unmatched category SHALL therefore be created
without a dialog, which is what leaves the dialog meaning something when it does
appear.

**A newly added item or category SHALL be scrolled into view and briefly
highlighted.** Appending puts new work at the bottom, off screen, and a manager who
cannot see what they just added reads it as a failure and adds it again — so the
cost of not doing this is duplicate menu items, not mild confusion. The highlight
SHALL be suppressed under a reduced-motion preference; the scroll SHALL NOT be,
because it is orientation rather than decoration.

A newly created category SHALL be appended after the outlet's existing ones, and
the manager SHALL be able to reorder categories deliberately. Category order SHALL
NOT be alphabetical or fixed at creation: it is the order the counter groups by,
which is a decision the business makes.

The manager's item row SHALL carry its actions in one menu at the right with the price immediately left of it. It SHALL identify an unavailable item beside its name using an accessible Unavailable symbol and mute only its item details. The action trigger and dropdown SHALL remain fully opaque and operable.

#### Scenario: The first item at a new outlet
- **WHEN** a manager adds an item and types a category that resembles none the outlet has
- **THEN** the category exists with that item inside it and nothing was confirmed — with no separate step that could have created it empty

#### Scenario: A near-miss on an existing category
- **WHEN** the typed category differs from an existing one only by a character, a plural, capitalisation, an accent, punctuation or spacing
- **THEN** the existing category is offered as a choice before a new one is created, because two headings for one group split that group at the counter

#### Scenario: The near-miss is corrected where it was caught
- **WHEN** the manager picks an offered category and commits that choice
- **THEN** the item is filed under that existing category, spelled as that category already is, without the form being reopened or the name retyped

#### Scenario: A mistaken tap files nothing
- **WHEN** an offered category is touched but the choice is not committed
- **THEN** no item and no category has been written, and nothing can be committed until a choice is selected

#### Scenario: The deliberate near-miss is still allowed
- **WHEN** the manager means the new name despite the offered candidates
- **THEN** creating the typed category is available in the same dialog, and the category is created as typed

#### Scenario: The added item lands below the fold
- **WHEN** an item or a category is added and its place on the list is off screen
- **THEN** the list scrolls to it and it is briefly highlighted, so it is never mistaken for an add that failed

#### Scenario: A category's place at the counter is wrong
- **WHEN** a category was created later but should be read before another
- **THEN** the manager reorders it on the menu screen and the counter's grouping follows, without any item being retyped

#### Scenario: The last item leaves a category
- **WHEN** an item is removed and its category holds nothing else
- **THEN** no empty heading is left for a manager to tidy up

#### Scenario: The owner enters an outlet's menu
- **WHEN** a Super Admin creates that outlet's categories, items and prices through the menu surface
- **THEN** those items are immediately sellable at that outlet's counter and at no other outlet

#### Scenario: A price is corrected
- **WHEN** a manager changes an item's price
- **THEN** lines added afterwards use the new price and every captured order line and settled bill is unchanged

#### Scenario: An item is taken off
- **WHEN** an item is marked unavailable
- **THEN** it cannot be added at the counter and every historical line naming it still reads correctly

#### Scenario: Another outlet's menu
- **WHEN** a Franchise Admin hand-crafts a menu write for an outlet they do not manage
- **THEN** the database refuses it

#### Scenario: Removing an item
- **WHEN** a manager chooses Remove on an item and confirms
- **THEN** the item leaves the menu and the counter, its row is kept, and every captured order and bill line naming it reads exactly as before
### Requirement: The live counter prefers the latest reachable menu

While the backend is reachable, the tablet SHALL fetch the latest menu for its
outlet and SHALL NOT silently prefer a cached version. During a live shift, an
actual backend failure MAY fall back to that shift's last successful snapshot and
SHALL display an offline banner.

**The outlet's active menu discounts and its counter presets are part of the menu
the counter reads**, and SHALL reach the counter by the same path, on the same
triggers, and into the same persisted snapshot as prices and availability. They
SHALL NOT be fetched separately.

**Fetching once is not fetching the latest.** A counter tablet stays on the
billing screen for a whole trading session, and a menu resolved only when that
screen opened is a morning menu being sold from at night. Because a line captures
its item's name, price and discount terms at the moment it is added, a stale grid
is quoted and charged as current, so this is a money fault rather than a display
one.

The live counter SHALL therefore refresh its menu on **two independent triggers**,
and SHALL depend on neither alone:

- **Returning to the foreground.** The counter SHALL re-read its menu when the
  screen becomes visible again, as well as on mount.
- **A change reported by the backend.** The counter SHALL subscribe to changes to
  its own outlet's menu categories, items and discounts while reachable, and SHALL
  treat what arrives as a signal to re-read rather than as the data itself.

The subscription SHALL NOT be the only path by which a change reaches the counter,
because a channel that stops delivering does so silently and leaves every price on
screen looking correct. The foreground re-read is the guaranteed floor: the worst
case SHALL be a menu that is current as of the last time somebody returned to the
screen.

A refresh SHALL NOT disturb work in progress. It SHALL replace only the menu
being chosen from; lines already captured on the panel keep their snapshots, an
order under edit remains under edit, and a suspended draft is preserved.

**A persisted menu MAY start the counter, and only inside a shift already
approved online.** The tablet SHALL retain the menu it is selling from as part of
its resume record, MAY open the counter from it after a cold start with no
backend reachable, SHALL label the grid with the read it came from, and SHALL
replace it with the latest menu on the first successful response.

#### Scenario: A price changes while the counter is online
- **WHEN** the counter refreshes after an authorised price change and the backend responds
- **THEN** newly added lines use the latest price while captured order and bill lines keep their snapshots

#### Scenario: A discount is turned on during service
- **WHEN** a manager sets a menu discount and the counter refreshes on either trigger
- **THEN** lines added afterwards carry it, and lines already captured are unchanged

#### Scenario: Both tills pick a discount up
- **WHEN** a manager changes a menu discount at an outlet running two tills
- **THEN** each till picks it up on its own next trigger, with no reload and no
  coordination between them

#### Scenario: The tablet has been open all evening
- **WHEN** a manager reprices an item and nobody touches the counter tablet, which has been on the billing screen for hours
- **THEN** the counter re-reads on the reported change and the next line added is charged at the new price, without anybody reloading the app

#### Scenario: The subscription is silently not delivering
- **WHEN** the change channel stops reporting without erroring and an item is marked unavailable
- **THEN** the counter still picks the change up the next time the screen returns to the foreground, and the item cannot be added from that point

#### Scenario: A refresh arrives mid-order
- **WHEN** the menu is re-read while a bill is part composed or a saved order is being edited
- **THEN** the grid updates and every captured line, the order under edit and any suspended draft are exactly as they were

#### Scenario: The backend drops during a live shift
- **WHEN** the menu loaded successfully and a later refresh receives no backend response
- **THEN** the counter may continue from that shift's snapshot, marks the screen offline, and snapshots the displayed name, price and discount terms into each new line

#### Scenario: The app starts with no reachable backend
- **WHEN** the tablet reloads or starts with no backend response, and holds a complete resume record whose approved shift has not expired
- **THEN** the counter opens from the persisted menu, labels it with the read it came from, sells under the discounts that snapshot carried, and each new line snapshots the displayed name, price and discount terms

#### Scenario: The app starts with no reachable backend and no live shift
- **WHEN** the tablet reloads or starts with no backend response and no unexpired approved shift to resume
- **THEN** it opens no new billing work from a persisted menu, and shows unsent-work status instead

#### Scenario: A price changed elsewhere during the outage
- **WHEN** lines were created from the persisted menu and the tablet later reconnects to a server-side price change
- **THEN** those lines retain their captured name, price and discount while the refreshed menu governs every line added afterwards

### Requirement: An outlet's menu discounts are set over categories, several at a time

The menu surface SHALL offer a **Menu Discounts** section with **Add Discount** to roles that may edit the menu. Its subtitle SHALL read “Category or whole-menu discounts.” below the title beside the action, without moving the button to another row on phones. Controls configuring actual discounts SHALL use discount terminology rather than sale, offer or promotion. This naming rule SHALL NOT restrict the user-defined highlights title or make highlighting apply a discount.

Setting one SHALL take a basis — a percentage or an amount in rupees — a value, and a set of categories chosen through a multi-select carrying a select-all. An outlet MAY hold any number of active menu discounts at once, at different values over different category sets, added one at a time. Each SHALL be independently removable. A Biller SHALL NOT be able to set, change or remove a menu discount, and the database SHALL refuse it. Category-row discount presentation is outside this change.

#### Scenario: Two discounts at different values
- **WHEN** a manager sets one discount over two categories and then sets another at a different value over two others
- **THEN** both are active, each over its own categories, and each is separately removable

#### Scenario: Every category at once
- **WHEN** a manager uses select-all
- **THEN** the discount covers every category in that outlet's menu

#### Scenario: A Biller attempts to set one
- **WHEN** a Biller hand-crafts a menu discount write
- **THEN** the database refuses it

#### Scenario: Another outlet's menu
- **WHEN** a Franchise Admin hand-crafts a menu discount write for an outlet they do not manage
- **THEN** the database refuses it

### Requirement: A rupee menu discount cannot exceed the cheapest item it reaches

A menu discount in rupees SHALL NOT be set to a value above the lowest item price
among the categories it covers.

An item SHALL NOT be repriced below the value of an active rupee menu discount
that reaches it, nor moved into a category whose active rupee discount exceeds its
price.

Both SHALL be refused by the database rather than only by the form.

#### Scenario: The discount is set too high

- **WHEN** a manager sets a rupee discount above the cheapest item in a selected
  category
- **THEN** it is refused, and the refusal names the constraint

#### Scenario: The item is repriced too low

- **WHEN** a manager lowers an item's price below a rupee discount already
  reaching it
- **THEN** the database refuses it

#### Scenario: A percentage has no such bound

- **WHEN** a percentage discount is set over any categories
- **THEN** no price floor applies, because a percentage of a price never exceeds
  it

### Requirement: The outlet's counter discount presets are configured in outlet settings

The outlet settings page SHALL let the owner and that outlet's assigned manager configure the percentage and rupee amount presets the counter's discount panel offers, in a Bill discount shortcuts tile within the existing Orders section. Menu SHALL contain no counter preset controls. Editing SHALL use inline nested setting tiles and the same Save/Cancel and saved-feedback pattern as Orders and Loyalty: Save commits the full ordered configuration together, and Cancel discards the draft. A refused save SHALL keep the draft and error visible.

An outlet SHALL hold between none and four presets, ordered, defaulting to ten, fifteen and twenty percent. The upper bound SHALL be four, so the counter's preset row never wraps. A different outlet SHALL keep its independent configuration and existing database authority SHALL apply.

#### Scenario: The presets are reduced
- **WHEN** a manager removes a preset and saves in their outlet's settings
- **THEN** the counter panel offers the remaining ones on one row

#### Scenario: A fifth preset
- **WHEN** a manager attempts to configure a fifth preset
- **THEN** it is refused

#### Scenario: Shortcuts use a compact settings tile
- **WHEN** the outlet settings show the default three shortcuts
- **THEN** their controls sit side by side, the value, unit and Add controls share one row, and the whole tile is at most 180 px high on phone and tablet
- **AND** touch controls remain at least 44 px high, with accessible action labels and no horizontal overflow

#### Scenario: One through four shortcuts fill a row
- **WHEN** between one and four shortcuts are configured
- **THEN** they occupy one equal-width row filling the available tile width, including on phones
- **AND** each value and remove symbol belong to one labelled button retaining its full accessible value and title
- **AND** the addition row is absent at four, while an empty configuration reads “No shortcuts set.”

#### Scenario: Order settings and shortcuts both have changes
- **WHEN** both order settings and bill discount shortcuts have unsaved changes
- **THEN** each has its own sibling card and Save/Cancel actions labelled simply Save and Cancel; the order settings actions appear above the shortcut card, and the shortcut actions belong only to shortcuts
- **AND** saving or cancelling either leaves the other draft and saved configuration unchanged

#### Scenario: A shortcut save succeeds
- **WHEN** the shortcut configuration is saved successfully
- **THEN** its own outer card uses the same saved glow and Saved confirmation timing as Orders and Loyalty
- **AND** a draft, cancellation or failed save does not trigger the glow, and reduced-motion preferences suppress its animation

#### Scenario: An edit is cancelled
- **WHEN** a manager changes a draft and chooses Cancel
- **THEN** the outlet and counter retain their saved presets and any unfinished addition is cleared

#### Scenario: Only the current active outlet is editable
- **WHEN** the setting is read-only, its outlet is not visible and active, or the displayed outlet changes
- **THEN** read-only readers have no editing controls, the setting does not mount for an unavailable outlet, and no draft from the previous outlet survives a switch

### Requirement: The Menu screen shares the menu a customer reads

The Menu screen SHALL offer a **Share** button, left of **Add** and in the
secondary colours so Add stays the highlighted action, that shares the outlet's
public menu address — because the address exists to be handed to customers. It
SHALL share the link and nothing else: no title and no message. Sharing SHALL behave exactly as sharing
a bill's receipt link does: the device's share sheet where there is one; else the
clipboard, with the control saying the link was copied; else the address shown
as selectable text, with no claim that anything was copied. A dismissed share
sheet SHALL end the interaction rather than fall through to the clipboard.

The address SHALL arrive on the read the screen already makes, not on a second
request. An outlet without an address, and a menu a tablet persisted before
addresses existed, SHALL show no share control.

#### Scenario: A manager shares the menu to WhatsApp
- **WHEN** a manager on a phone taps Share public menu
- **THEN** the phone's share sheet opens carrying the outlet's public menu address and no other text

#### Scenario: A tablet with no share sheet
- **WHEN** the device has no share sheet but can copy
- **THEN** the address is copied and the control says the link was copied

#### Scenario: Neither is available
- **WHEN** the device can neither share nor copy
- **THEN** the address is shown as selectable text and nothing claims it was copied

### Requirement: Managers deliberately order items within a category

An authorised manager SHALL move an active item up or down within its existing category. Each move SHALL persist the entire order atomically and SHALL work when existing sort positions tie. First and last items SHALL have their impossible directions disabled. It SHALL NOT change category membership, price, availability or captured bill lines.

#### Scenario: A dish belongs higher in its category
- **WHEN** a manager moves a dish up
- **THEN** it exchanges visible position with its preceding neighbour, and the counter and public reader use the saved order

#### Scenario: Stale membership
- **WHEN** another writer changes the category's active membership before a reorder saves
- **THEN** no partial order is saved and the manager is told to refresh

### Requirement: Each outlet has an editable named highlights selection

An authorised manager SHALL configure one title and ordered selection of distinct active dishes at their own outlet. The default title SHALL be Highlights; the title SHALL be nonblank after trimming and at most sixty characters. Selection SHALL leave dishes in their original categories. Save highlights SHALL commit title and selection together; closing without saving SHALL discard draft changes. A title, including Discounted Offers, SHALL NOT itself apply a discount. A different outlet's configuration SHALL be refused at the database boundary. Unavailable dishes SHALL retain their selection; removed dishes and inactive categories SHALL be filtered from it.

#### Scenario: Seasonal recommendations
- **WHEN** a manager names the section Recommended and selects dishes from several categories
- **THEN** those dishes appear in that order in the top section and remain in their categories with the same price and availability

#### Scenario: A promotion ends
- **WHEN** the last highlighted dish is unselected
- **THEN** the manager can configure it again and the customer sees no empty section

#### Scenario: The card always explains its purpose
- **WHEN** the manager views an empty or populated highlights card
- **THEN** its title and permanent subtitle “Highlight dishes at the top of your menu.” sit beside Edit, with selected dishes below only when present
- **AND** there is no separate customer preview action; the existing Share action remains available

#### Scenario: The editor leaves room for dish choices
- **WHEN** the manager opens Edit highlights
- **THEN** Section name and its input share a row, followed by full selected names with move/remove controls on their rows and “Search dishes or categories” above grouped choices
- **AND** there is no visible Selected dishes heading/count, introductory explanation, title examples, ordering guidance or repeated prices in selected rows
- **AND** the choices retain price, dietary and availability information and search has an accessible Choose dishes label
- **AND** an empty draft shows one normal-weight line, “No dishes highlighted yet.”, above search
- **AND** with two selected dishes on the reviewed phone viewport, search begins within 300 px of the dialog top

#### Scenario: A highlighted dish is recognised in its original category
- **WHEN** a dish belongs to the outlet's saved highlight selection
- **THEN** its regular category row shows the same sparkle symbol as the highlights heading, with an accessible Highlighted label
- **AND** its entry inside the highlights section does not repeat this symbol
- **AND** removing the dish from highlights removes its category-row symbol

#### Scenario: Availability has a compact marker
- **WHEN** a dish is unavailable
- **THEN** its regular category row shows a compact crossed-circle symbol with an accessible Unavailable label instead of a text badge
- **AND** the symbol can appear alongside the highlight symbol, and disappears when the dish becomes available
- **AND** only item details are muted; the action trigger and dropdown remain fully opaque

#### Scenario: Unused merchandising controls leave room for the menu
- **WHEN** the manager views a menu with no running discounts and no highlighted dishes on a 390×844 phone
- **THEN** discounts appear above a single compact highlights row at most 72 px high, and the first ordinary category starts in the upper half of the viewport
- **AND** Edit and the existing Share action remain available
- **AND** Menu Discounts shows concise category/whole-menu guidance below its title beside Add Discount, without moving the button to another row

#### Scenario: Outlet isolation
- **WHEN** an outlet manager crafts a read or write for another outlet's highlights
- **THEN** the data layer returns no other outlet's data and accepts no write there

### Requirement: A manager gives a dish a photo from the dish's own editor

While the `dish-photos` gate is on, an authorised manager SHALL add, change and
remove a dish's photo in that dish's editor, entirely through the application.

The manager SHALL choose the framing, once by default. A cropper SHALL ask
for one framing of the large photo, in a shape the manager may change among
**Wide** (4:3), **Square** (1:1) and **Tall** (4:5), each named by that word and
a drawn outline of the shape before it is chosen, with Tall picked for a
portrait photo and Wide otherwise. The square menu thumbnail SHALL be the
largest square inside that framing, centred, shown in the frame while framing,
unless the manager chooses to frame the thumbnail separately; a thumbnail framed
separately SHALL stay as framed when the large framing changes, until the
manager matches it to the photo again. In every frame, the frame SHALL keep its
shape while the manager moves and zooms the photo under it, by touch, mouse or
keyboard, and the photo SHALL always cover the frame. The editor SHALL then
show the thumbnail and the large photo as the customer will see them.
**Adjust** SHALL reopen the cropper on the same photo at the framing last
saved, without the photo being picked again.

The phone SHALL prepare the files before they are sent, for quality first:
oriented upright; the large photo at up to 1600 px on its long side and the
thumbnail at 400×400, at high quality (0.92 and 0.90), never scaled up; and a
copy of the original at up to 2560 px kept only for re-cropping. Each SHALL be
WebP where the browser can encode it and JPEG otherwise. A crop too small to
look sharp when opened large SHALL be allowed with a plain warning.

The photo SHALL be saved with the dish, on **Save**, after the dish's other
fields, and a failed photo upload SHALL NOT undo those fields: the editor SHALL
say the photo was not saved and offer to retry. **Remove** SHALL take the photo
off on Save; **Cancel** SHALL discard a photo picked but not saved. Menu's item
rows SHALL show a small thumbnail beside a dish that has a photo and nothing
beside one that does not, and tapping that thumbnail SHALL show the saved photo
enlarged, switching between the large photo and the thumbnail, without opening
the editor.

A dish's photo SHALL be stored apart from the dish row itself, so that adding,
changing or removing a photo does not change the menu the counter reads or
cause any counter to re-read it.

With the gate off, the editor and the item rows SHALL be as they were before
this change, and the database SHALL refuse to set or clear a photo.

#### Scenario: A manager adds a photo with one framing
- **WHEN** a manager picks a portrait camera photo for a dish, frames it once in the Tall shape the cropper picked, taps Done and saves
- **THEN** the dish's large photo is exactly that framing, upright, its thumbnail is the largest centred square inside it, its row shows the thumbnail, and the customer menu shows it within the cache minute

#### Scenario: A manager frames the thumbnail separately
- **WHEN** a manager frames the thumbnail separately on the dish's best part, and later moves the large framing with Adjust
- **THEN** the thumbnail stays on that part, and becomes the square inside the large framing again only when the manager matches it to the photo

#### Scenario: A manager re-frames a saved photo
- **WHEN** a manager taps Adjust on a dish's photo
- **THEN** the cropper opens on the same photo at the saved shape and framings, and saving a new framing replaces the customer's photo without the photo being picked again

#### Scenario: The photo cannot be dragged off its frame
- **WHEN** a manager drags or zooms out as far as the cropper allows
- **THEN** the photo still covers the whole frame, with no empty edge

#### Scenario: The upload fails
- **WHEN** a manager edits a dish's price and adds a photo, and the photo upload fails
- **THEN** the new price is saved, and the editor says the photo was not saved and offers Retry

#### Scenario: The counter is not disturbed
- **WHEN** a photo is added, changed or removed
- **THEN** no counter tablet re-reads its menu because of it, and the counter's menu is unchanged

#### Scenario: A biller
- **WHEN** a biller's session calls the function that sets a dish's photo, or writes to the photo bucket
- **THEN** it is refused

#### Scenario: The gate is off
- **WHEN** `dish-photos` is off
- **THEN** the dish editor has no Photo field, the item rows show no thumbnails, and a hand-crafted call to set or clear a photo is refused

### Requirement: A dish's photo belongs to its outlet, in the database and in storage

A dish's photo row SHALL belong to the dish's own outlet, and the database SHALL
refuse a row naming any other. Photo files SHALL be stored under their outlet's
folder in a private bucket, and storage policies SHALL let only the owner, and a
manager at that outlet, read, write or delete them; a path not shaped as an
outlet folder SHALL be reachable by nobody. Setting a photo SHALL be refused
unless all three of its files (large photo, thumbnail, kept original) already
exist under the dish's outlet.

#### Scenario: Another outlet's manager
- **WHEN** a manager of one outlet, by hand-crafted request, sets a photo on another outlet's dish, reads that outlet's photo rows, or uploads, reads or deletes a file under that outlet's folder
- **THEN** each is refused by the database

#### Scenario: A key with no files
- **WHEN** a request sets a dish's photo to a key whose files were never uploaded, or were uploaded under another outlet
- **THEN** it is refused
