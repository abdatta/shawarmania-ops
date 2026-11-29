-- the-customer-list-sorts-filters-and-picks: the customer-list-sorts-and-picks
-- gate, off.
-- change-gate: customer-list-sorts-and-picks
--
-- The gate's row and nothing else. The reads the new list makes are added in
-- the migration after this one; the off path, today's Customers page, calls
-- only the functions it always has.

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('customer-list-sorts-and-picks', 'CL', 'change', 'Customer list',
   'Customers is one list you sort and filter, with Points and Spent on each row, rows that open in place onto the customer''s figures, dishes and bills, and customers you can pick to start a campaign.',
   'Customers shows the Regulars and Gold tabs and opens a customer as a card, as today.',
   'the-customer-list-sorts-filters-and-picks', 86);
