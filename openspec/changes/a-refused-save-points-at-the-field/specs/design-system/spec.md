## ADDED Requirements

### Requirement: A refused save points at the field

A form that lets Save be tapped and then refuses it because one field is
missing or wrong SHALL point at that field, not only state the refusal. The
field's own box SHALL be outlined in the danger colour, with no second outline
or focus ring drawn on it or around it. Where the field is a group of choices,
the group's own box SHALL be outlined instead, or each choice where the group
has no box. The refusal's sentence SHALL be shown directly under the field and
SHALL NOT also be shown at the foot of the form. The field SHALL be scrolled
into view only if it is not already in view, SHALL receive focus (its first
choice, for a group), and SHALL move briefly to draw the eye, or change opacity
instead for a reader who prefers reduced motion. Changing the field SHALL clear
its outline and its sentence. A refusal that belongs to no single field,
including every server or network failure, SHALL remain at the foot of the form.
A form whose Save is disabled until it is complete is outside this requirement.

#### Scenario: A required box is left blank

- **WHEN** Save is tapped on Add outlet with Name blank
- **THEN** the Name box's border is drawn in the danger colour and carries no
  other ring
- **AND** "An outlet needs a name — it is how every screen in the app refers to
  it." is shown directly under it and not at the foot of the sheet
- **AND** the cursor is in the Name box

#### Scenario: The field is out of view

- **WHEN** Save is tapped on Add person with every box filled but no outlet
  ticked, and the outlet list is scrolled out of view
- **THEN** the sheet scrolls just far enough to show the outlet list, whose own
  border is drawn in the danger colour, with the sentence under it

#### Scenario: The field is already in view

- **WHEN** the refused field is already fully visible
- **THEN** nothing scrolls

#### Scenario: Reduced motion

- **WHEN** a field is pointed at for a reader who prefers reduced motion
- **THEN** it does not move, and its opacity dips once instead

#### Scenario: Fixing the field clears it

- **WHEN** the reader types in, or changes, the field that was pointed at
- **THEN** its outline and its sentence are removed

#### Scenario: A server refusal stays at the foot

- **WHEN** a save is refused by the server, or cannot reach it
- **THEN** its sentence is shown at the foot of the form and no field is
  outlined
