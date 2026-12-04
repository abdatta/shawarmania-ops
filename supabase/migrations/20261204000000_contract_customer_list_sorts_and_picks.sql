-- retire-customer-list-sorts-and-picks, 3.1: the contract half of
-- `customer-list-sorts-and-picks`. Every build since `eb822665` (first live in
-- Deploy 46592533662, 1 December, 12:12 IST) shows the one Customers list
-- without asking the gate. Every registered device runs it: on 4 December,
-- Cafe Laptop, Conti Kitchen and Shawarma Kitchen on `eb822665`, after four
-- services on it (1 to 4 December). Customers is on no tablet; it is the
-- owner's and managers' screen, whose phones reload the app before this is
-- promoted.
-- release: contract customer-list-sorts-and-picks
--
-- Nothing in the database reads the key: no function, policy, trigger or view,
-- in production or in the migrations, on 4 December.
--
-- Two reads only the old page used are dropped: `customer_directory_list` (its
-- Regulars and Gold tabs) and `customer_directory_search` (its search box).
-- In production on 4 December no function called either, and no screen in the
-- retirement build does; the list reads `customer_directory_browse` and its
-- rows `customer_directory_opened`. Every helper they used stays, because the
-- card behind rename and gold (`customer_directory_card`) uses each one.
--
-- The row is retired last.

drop function public.customer_directory_list(uuid, text, integer, text);
drop function public.customer_directory_search(uuid, text);

update public.change_gates
   set retired_at = now(), enabled = false
 where key = 'customer-list-sorts-and-picks';
