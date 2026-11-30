-- the-receipt-is-a-tax-invoice: the tax-invoice gate, off.
-- change-gate: tax-invoice
--
-- The gate's row and nothing else. The registration table and the readers that
-- check it are added in the migration after this one; the off path, today's
-- receipt and bill detail, calls only the functions it always has.

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('tax-invoice', 'TX', 'change', 'Tax invoice',
   'A registered outlet''s online receipt is a tax invoice, with its GSTIN and the GST included in its total split into CGST and SGST, and a manager''s bill detail shows the same split.',
   'The online receipt carries no GSTIN and no tax, and the bill detail shows no GST, as today.',
   'the-receipt-is-a-tax-invoice', 87);
