# WhatsApp Campaigns

## Purpose

Let the owner write a message once, choose which customers get it, and send it
over WhatsApp, reached only by an owner and refused by the database for everyone
else. The capability's full requirements arrive when
`a-campaign-goes-out-on-whatsapp` (#85) is archived.

## Requirements

### Requirement: A campaign can begin from customers picked on the Customers page

An active Super Admin SHALL be able to pick customers one by one from the
Customers list of one outlet, or everybody the list's narrowings match at once,
and begin a new campaign whose audience is exactly the customers picked, at that
outlet, ready to be written. The customers picked SHALL be handed to the new
campaign without appearing in an address.

The new campaign's audience SHALL be counted, saved and sent as any audience of
picked customers is: a customer on the stopped list SHALL be left out, and an
audience of more customers than a campaign accepts SHALL be refused rather than
cut short.

A Franchise Admin, a billing context and an employee SHALL have no way to pick
customers for a campaign or to begin one.

#### Scenario: The owner picks three regulars
- **WHEN** an active Super Admin picks three customers on the Customers list and begins a campaign
- **THEN** a new campaign opens with exactly those three chosen at that outlet, and nothing is saved until the owner saves it

#### Scenario: The owner picks everybody a filter matches
- **WHEN** the owner picks everybody the list's narrowings match and begins a campaign
- **THEN** the new campaign's audience is every one of them, not only the customers the list had loaded

#### Scenario: A picked customer had replied STOP
- **WHEN** one of the customers picked is on the stopped list
- **THEN** the new campaign's count leaves them out

#### Scenario: A manager's Customers page
- **WHEN** a Franchise Admin opens the Customers list
- **THEN** no way to pick customers for a campaign is offered
