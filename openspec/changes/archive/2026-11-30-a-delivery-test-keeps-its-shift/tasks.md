## 1. Fix

- [x] 1.1 Reproduce in a rolled-back transaction with Kalyani's day five minutes old and the seeded shift where the seed puts it then: 66 to 69 and 115 fail as on Staging, and pass with the day ten hours old
- [x] 1.2 Section 0 in `99_delivery_orders_are_made_not_billed.sql`: inside the first hour of the day, the cutover moves back to an hour ago and the seeded shift opens at least half an hour back; two assertions state both

## 2. Gate

- [x] 2.1 With the fix, the file passes with the day five minutes old and ten hours old; without it, the five-minute case fails
  _(Locally, against a stack seeded on 29 November: in the five-minute case *a bill carries its order's label* also fails, with or without the fix, because that stack holds no seed bills on the simulated 30 November. A fresh seed has them, and section 0 asserts the business date never moves.)_
- [x] 2.2 Pushed to `stage`, the database tests job passes this file

  _(Staging green on `098f8d23` and every push since, promoted with `2842dd1b` on 30 November.)_