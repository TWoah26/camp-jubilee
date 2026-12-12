-- Drop the old type check constraint so 'tuition' and other values are allowed.
-- The original schema only allowed 'deposit' and 'balance', but code routes
-- now use 'tuition', 'promo', etc. The type column is informational only —
-- the check-in page sums all rows regardless of type.
alter table tuition_payments
  drop constraint if exists tuition_payments_type_check;
