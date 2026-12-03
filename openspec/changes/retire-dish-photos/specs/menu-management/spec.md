## MODIFIED Requirements

### Requirement: A manager gives a dish a photo from the dish's own editor

An authorised manager SHALL add, change and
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
