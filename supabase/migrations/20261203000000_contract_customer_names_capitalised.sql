-- retire-customer-names-capitalised, 3.1: the contract half of
-- `customer-names-capitalised`. Every build since `3d2e4fc1` (first live in
-- Deploy 46381237065, 30 November, 13:53 IST) capitalises a new customer's name
-- without asking the gate. Every registered device runs a build that contains
-- it: on 3 December, Cafe Laptop, Conti Kitchen and Shawarma Kitchen on
-- `eb822665`, after three services on it (30 November to 2 December). The name
-- field is on the counter tablet only.
-- release: contract customer-names-capitalised
--
-- Nothing in the database reads the key: no function, policy, trigger or view,
-- in production or in the migrations, on 3 December. The behaviour lived in the
-- client, and the database stores whatever name it is given, so nothing only
-- the off path used is left to drop. The row is retired.

update public.change_gates
   set retired_at = now(), enabled = false
 where key = 'customer-names-capitalised';
