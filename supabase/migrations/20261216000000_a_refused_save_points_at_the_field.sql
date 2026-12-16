-- a-refused-save-points-at-the-field: the field-attention gate, off.
-- change-gate: field-attention
--
-- Only the gate's row. The change draws a refused Save on the field at fault
-- instead of at the foot of the form; it reads and writes nothing in the
-- database, so no table, column, function or policy changes.

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('field-attention', 'FA', 'change', 'Field attention',
   'When a form refuses to save, the field at fault is outlined, shows the message under it, scrolls into view and shakes.',
   'When a form refuses to save, the message shows at the foot of the form, and fixed costs and campaigns frame the field as they do today.',
   'a-refused-save-points-at-the-field', 90);
