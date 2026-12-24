CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text UNIQUE,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
CREATE INDEX IF NOT EXISTS users_phone_idx ON users ((data->>'phone'));

CREATE TABLE IF NOT EXISTS drivers (
  id text PRIMARY KEY,
  email text UNIQUE,
  status text NOT NULL DEFAULT 'inactive'
    CHECK (status IN ('active', 'inactive')),
  vehicle_type text,
  latitude double precision NOT NULL DEFAULT 0,
  longitude double precision NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE drivers ALTER COLUMN email DROP NOT NULL;
CREATE INDEX IF NOT EXISTS drivers_phone_idx ON drivers ((data->>'phone'));
CREATE INDEX IF NOT EXISTS drivers_status_vehicle_idx
  ON drivers (status, vehicle_type);

CREATE TABLE IF NOT EXISTS rides (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  driver_id text REFERENCES drivers(id),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'ongoing', 'completed', 'cancelled')),
  dispatch_expires_at timestamptz,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rides_status_created_idx
  ON rides (status, created_at);
CREATE INDEX IF NOT EXISTS rides_status_dispatch_idx
  ON rides (status, dispatch_expires_at);
CREATE INDEX IF NOT EXISTS rides_user_created_idx
  ON rides (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS rides_driver_created_idx
  ON rides (driver_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deliveries (
  id text PRIMARY KEY,
  sender_id text NOT NULL REFERENCES users(id),
  courier_id text REFERENCES drivers(id),
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'picked_up', 'delivered', 'failed', 'cancelled')),
  support_status text NOT NULL DEFAULT 'none'
    CHECK (support_status IN ('none', 'open', 'resolved')),
  dispatch_expires_at timestamptz,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sender_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS deliveries_status_dispatch_idx
  ON deliveries (status, dispatch_expires_at);
CREATE INDEX IF NOT EXISTS deliveries_sender_created_idx
  ON deliveries (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS deliveries_courier_created_idx
  ON deliveries (courier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS deliveries_support_queue_idx
  ON deliveries (support_status, status, created_at);

CREATE TABLE IF NOT EXISTS office_staff (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text NOT NULL
    CHECK (role IN ('platform_admin', 'operations', 'support', 'finance', 'auditor')),
  active boolean NOT NULL DEFAULT true,
  token_version integer NOT NULL DEFAULT 0,
  created_by text REFERENCES office_staff(id),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_staff_role_active_idx
  ON office_staff (role, active);

CREATE TABLE IF NOT EXISTS office_audit_logs (
  id text PRIMARY KEY,
  actor_id text NOT NULL REFERENCES office_staff(id),
  actor_role text NOT NULL,
  action text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied')),
  request_id text,
  resource_type text,
  resource_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_audit_created_idx
  ON office_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS office_audit_resource_idx
  ON office_audit_logs (resource_type, resource_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blacklist_tokens (
  token text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS blacklist_tokens_expires_idx
  ON blacklist_tokens (expires_at);

CREATE TABLE IF NOT EXISTS backend_logs (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS frontend_logs (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id text PRIMARY KEY,
  requester_type text NOT NULL CHECK (requester_type IN ('user', 'driver')),
  requester_id text NOT NULL,
  category text NOT NULL CHECK (category IN (
    'cancellation', 'no_show', 'lost_item', 'fare_dispute',
    'account', 'safety', 'incident', 'other'
  )),
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved')),
  related_ride_id text,
  related_delivery_id text,
  assignee_id text,
  resolution_note text,
  escalation_level text CHECK (escalation_level IN (
    'support_lead', 'operations', 'safety', 'finance'
  )),
  escalation_reason text,
  escalated_at timestamptz,
  escalated_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalation_level text;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalation_reason text;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalated_at timestamptz;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalated_by text REFERENCES office_staff(id);
CREATE INDEX IF NOT EXISTS support_tickets_status_created_idx
  ON support_tickets (status, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_requester_idx
  ON support_tickets (requester_type, requester_id, created_at DESC);

CREATE TABLE IF NOT EXISTS support_ticket_notes (
  id text PRIMARY KEY,
  ticket_id text NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES office_staff(id),
  kind text NOT NULL CHECK (kind IN ('internal_note', 'escalation')),
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_ticket_notes_ticket_created_idx
  ON support_ticket_notes (ticket_id, created_at);

CREATE TABLE IF NOT EXISTS phone_verification_challenges (
  id text PRIMARY KEY,
  phone text NOT NULL,
  user_type text NOT NULL CHECK (user_type IN ('user', 'driver')),
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS phone_verification_phone_created_idx
  ON phone_verification_challenges (phone, user_type, created_at DESC);

-- ---------------------------------------------------------------------------
-- TagRide Back Office Control Centre Extensions (Modules A-M, Departments, Roles)
-- ---------------------------------------------------------------------------

ALTER TABLE office_staff ADD COLUMN IF NOT EXISTS department text NOT NULL DEFAULT 'operations';
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'office_staff_role_check'
      AND conrelid = 'office_staff'::regclass
  ) THEN
    ALTER TABLE office_staff DROP CONSTRAINT office_staff_role_check;
  END IF;
  ALTER TABLE office_staff ADD CONSTRAINT office_staff_role_check CHECK (
    role IN (
      'super_admin', 'platform_admin',
      'operations_manager', 'operations',
      'finance_officer', 'finance',
      'verification_officer',
      'support_agent', 'support',
      'haulage_officer',
      'marketing_officer',
      'read_only_auditor', 'auditor'
    )
  );
END $$;

CREATE TABLE IF NOT EXISTS haulage_partners (
  id text PRIMARY KEY,
  company_name text NOT NULL,
  rc_number text,
  contact_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL UNIQUE,
  address text,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected', 'suspended')),
  active boolean NOT NULL DEFAULT true,
  wallet_balance numeric(14, 2) NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS haulage_partners_status_idx
  ON haulage_partners (verification_status, created_at DESC);

CREATE TABLE IF NOT EXISTS haulage_trucks (
  id text PRIMARY KEY,
  partner_id text NOT NULL REFERENCES haulage_partners(id) ON DELETE CASCADE,
  truck_type text NOT NULL,
  capacity_tonnes numeric(8, 2) NOT NULL DEFAULT 5,
  plate_number text NOT NULL UNIQUE,
  driver_name text,
  driver_phone text,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected', 'suspended')),
  online_status text NOT NULL DEFAULT 'offline'
    CHECK (online_status IN ('online', 'offline', 'on_trip')),
  latitude double precision NOT NULL DEFAULT 6.5244,
  longitude double precision NOT NULL DEFAULT 3.3792,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS haulage_trucks_partner_idx
  ON haulage_trucks (partner_id, verification_status);

CREATE TABLE IF NOT EXISTS haulage_bookings (
  id text PRIMARY KEY,
  waybill_number text NOT NULL UNIQUE,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  user_id text REFERENCES users(id),
  partner_id text REFERENCES haulage_partners(id),
  truck_id text REFERENCES haulage_trucks(id),
  loading_point text NOT NULL,
  offloading_point text NOT NULL,
  distance_km numeric(10, 2) NOT NULL DEFAULT 0,
  cargo_type text NOT NULL,
  weight_tonnes numeric(8, 2) NOT NULL DEFAULT 1,
  truck_type text NOT NULL DEFAULT 'flatbed',
  insurance_status text NOT NULL DEFAULT 'insured'
    CHECK (insurance_status IN ('insured', 'uninsured', 'pending')),
  fare_ngn numeric(14, 2) NOT NULL DEFAULT 0,
  commission_ngn numeric(14, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'assigned', 'loading', 'in_transit', 'delivered', 'cancelled')),
  settlement_status text NOT NULL DEFAULT 'unsettled'
    CHECK (settlement_status IN ('unsettled', 'approved', 'settled')),
  scheduled_at timestamptz,
  proof_of_delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS haulage_bookings_status_idx
  ON haulage_bookings (status, created_at DESC);

CREATE TABLE IF NOT EXISTS office_transactions (
  id text PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  booking_type text NOT NULL DEFAULT 'ride'
    CHECK (booking_type IN ('ride', 'bike', 'haulage', 'wallet', 'other')),
  booking_id text,
  user_id text,
  driver_id text,
  partner_id text,
  tx_type text NOT NULL
    CHECK (tx_type IN ('payment', 'payout', 'refund', 'chargeback', 'wallet_topup', 'wallet_withdrawal', 'commission')),
  payment_method text NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('card', 'bank_transfer', 'ussd', 'wallet', 'cash')),
  amount_ngn numeric(14, 2) NOT NULL DEFAULT 0,
  commission_ngn numeric(14, 2) NOT NULL DEFAULT 0,
  vat_ngn numeric(14, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed'
    CHECK (status IN ('pending', 'approved', 'completed', 'failed', 'rejected', 'reversed')),
  notes text,
  processed_by text REFERENCES office_staff(id),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_transactions_created_idx
  ON office_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS office_transactions_type_status_idx
  ON office_transactions (tx_type, status, created_at DESC);

CREATE TABLE IF NOT EXISTS office_tariffs (
  id text PRIMARY KEY,
  service_type text NOT NULL CHECK (service_type IN ('ride', 'bike', 'haulage')),
  category text NOT NULL,
  base_fare numeric(12, 2) NOT NULL DEFAULT 0,
  per_km numeric(12, 2) NOT NULL DEFAULT 0,
  per_minute numeric(12, 2) NOT NULL DEFAULT 0,
  per_tonne_km numeric(12, 2) NOT NULL DEFAULT 0,
  min_fare numeric(12, 2) NOT NULL DEFAULT 0,
  cancellation_fee numeric(12, 2) NOT NULL DEFAULT 0,
  waiting_fee_per_min numeric(12, 2) NOT NULL DEFAULT 0,
  toll_fee numeric(12, 2) NOT NULL DEFAULT 0,
  commission_percent numeric(5, 2) NOT NULL DEFAULT 15,
  active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_type, category)
);

CREATE TABLE IF NOT EXISTS office_surge_rules (
  id text PRIMARY KEY,
  city text NOT NULL DEFAULT 'Lagos',
  zone_name text NOT NULL,
  service_type text NOT NULL DEFAULT 'ride' CHECK (service_type IN ('ride', 'bike', 'haulage', 'all')),
  multiplier numeric(4, 2) NOT NULL DEFAULT 1.5,
  start_hour integer NOT NULL DEFAULT 7 CHECK (start_hour BETWEEN 0 AND 23),
  end_hour integer NOT NULL DEFAULT 10 CHECK (end_hour BETWEEN 0 AND 23),
  reason text,
  active boolean NOT NULL DEFAULT true,
  updated_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS office_promo_codes (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed')),
  discount_value numeric(12, 2) NOT NULL DEFAULT 10,
  max_discount_ngn numeric(12, 2) NOT NULL DEFAULT 2000,
  min_fare_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  service_type text NOT NULL DEFAULT 'all' CHECK (service_type IN ('ride', 'bike', 'haulage', 'all')),
  usage_limit integer NOT NULL DEFAULT 1000,
  usage_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS office_safety_alerts (
  id text PRIMARY KEY,
  alert_type text NOT NULL CHECK (alert_type IN (
    'sos', 'accident', 'incident', 'delay', 'failed_payment',
    'fraud_fake_gps', 'fraud_multi_account', 'fraud_fake_trip', 'trip_sharing'
  )),
  severity text NOT NULL DEFAULT 'high' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'dispatched', 'resolved', 'dismissed')),
  service_type text NOT NULL DEFAULT 'ride' CHECK (service_type IN ('ride', 'bike', 'haulage', 'system')),
  booking_id text,
  user_id text,
  driver_id text,
  location_text text,
  latitude double precision,
  longitude double precision,
  description text NOT NULL,
  emergency_contacts jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolution_note text,
  handled_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_safety_alerts_status_idx
  ON office_safety_alerts (status, severity, created_at DESC);

CREATE TABLE IF NOT EXISTS office_campaigns (
  id text PRIMARY KEY,
  channel text NOT NULL CHECK (channel IN ('push', 'sms', 'email', 'promo')),
  title text NOT NULL,
  message text NOT NULL,
  target_audience text NOT NULL DEFAULT 'all_riders',
  city text NOT NULL DEFAULT 'All Cities',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent', 'cancelled')),
  sent_count integer NOT NULL DEFAULT 0,
  scheduled_at timestamptz,
  created_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS office_service_zones (
  id text PRIMARY KEY,
  city text NOT NULL,
  zone_name text NOT NULL,
  state text NOT NULL DEFAULT 'Lagos',
  launch_status text NOT NULL DEFAULT 'live' CHECK (launch_status IN ('planning', 'beta', 'live', 'paused')),
  services_enabled jsonb NOT NULL DEFAULT '{"ride": true, "bike": true, "haulage": true}'::jsonb,
  center_lat double precision NOT NULL DEFAULT 6.5244,
  center_lng double precision NOT NULL DEFAULT 3.3792,
  radius_km numeric(6, 2) NOT NULL DEFAULT 15,
  demand_score integer NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (city, zone_name)
);

CREATE TABLE IF NOT EXISTS office_settings (
  key text PRIMARY KEY,
  category text NOT NULL DEFAULT 'app',
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text REFERENCES office_staff(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS office_chat_messages (
  id text PRIMARY KEY,
  thread_id text NOT NULL,
  participant_type text NOT NULL CHECK (participant_type IN ('user', 'driver', 'partner')),
  participant_id text NOT NULL,
  participant_name text,
  sender_role text NOT NULL CHECK (sender_role IN ('staff', 'user', 'driver')),
  sender_name text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_chat_thread_idx
  ON office_chat_messages (thread_id, created_at);

CREATE TABLE IF NOT EXISTS office_disputes (
  id text PRIMARY KEY,
  dispute_type text NOT NULL CHECK (dispute_type IN ('lost_and_found', 'fare_dispute', 'rating_dispute')),
  service_type text NOT NULL DEFAULT 'ride' CHECK (service_type IN ('ride', 'bike', 'haulage')),
  booking_id text,
  requester_type text NOT NULL DEFAULT 'user' CHECK (requester_type IN ('user', 'driver')),
  requester_name text NOT NULL,
  requester_phone text,
  subject text NOT NULL,
  details text NOT NULL,
  amount_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'rejected')),
  resolution_note text,
  handled_by text REFERENCES office_staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS office_disputes_type_status_idx
  ON office_disputes (dispute_type, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- Fixed Daily Pass Engine (₦6,000/day, 0% per-trip commission — keep 100% fare)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS driver_daily_passes (
  id text PRIMARY KEY,
  driver_id text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  service_type text NOT NULL DEFAULT 'ride'
    CHECK (service_type IN ('ride', 'bike', 'haulage')),
  pass_date date NOT NULL,
  amount_ngn numeric(12, 2) NOT NULL DEFAULT 6000,
  payment_method text NOT NULL DEFAULT 'wallet'
    CHECK (payment_method IN ('wallet', 'card', 'bank_transfer', 'ussd', 'free_trial', 'promo')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'refunded')),
  is_free_trial boolean NOT NULL DEFAULT false,
  reference text,
  notes text,
  issued_by text REFERENCES office_staff(id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS driver_daily_passes_driver_expires_idx
  ON driver_daily_passes (driver_id, status, expires_at DESC);
CREATE INDEX IF NOT EXISTS driver_daily_passes_date_idx
  ON driver_daily_passes (pass_date DESC, status);

-- ---------------------------------------------------------------------------
-- GHIX Car Parts Financing (1m/5%, 3m/10%, 6m/15% + 5 Eligible Driver Guarantors)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ghix_loans (
  id text PRIMARY KEY,
  driver_id text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  part_name text NOT NULL,
  part_category text NOT NULL DEFAULT 'spare_parts',
  part_details text,
  principal_ngn numeric(12, 2) NOT NULL CHECK (principal_ngn >= 5000),
  tenor_months integer NOT NULL CHECK (tenor_months IN (1, 3, 6)),
  interest_rate numeric(5, 2) NOT NULL CHECK (interest_rate IN (5, 10, 15)),
  interest_amount_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  total_repayable_ngn numeric(12, 2) NOT NULL,
  amount_paid_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  remaining_balance_ngn numeric(12, 2) NOT NULL,
  daily_installment_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  weekly_installment_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  monthly_installment_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending_guarantors'
    CHECK (status IN ('pending_guarantors', 'active', 'paid_off', 'defaulted', 'cancelled')),
  due_date timestamptz,
  approved_at timestamptz,
  defaulted_at timestamptz,
  paid_off_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghix_loans_driver_status_idx
  ON ghix_loans (driver_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS ghix_guarantors (
  id text PRIMARY KEY,
  loan_id text NOT NULL REFERENCES ghix_loans(id) ON DELETE CASCADE,
  guarantor_driver_id text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'charged', 'settled')),
  liability_amount_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  paid_amount_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  responded_at timestamptz,
  charged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (loan_id, guarantor_driver_id)
);
CREATE INDEX IF NOT EXISTS ghix_guarantors_driver_status_idx
  ON ghix_guarantors (guarantor_driver_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS ghix_repayments (
  id text PRIMARY KEY,
  loan_id text NOT NULL REFERENCES ghix_loans(id) ON DELETE CASCADE,
  payer_driver_id text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  payer_role text NOT NULL DEFAULT 'borrower'
    CHECK (payer_role IN ('borrower', 'guarantor')),
  amount_ngn numeric(12, 2) NOT NULL CHECK (amount_ngn > 0),
  payment_method text NOT NULL DEFAULT 'wallet'
    CHECK (payment_method IN ('wallet', 'bank_transfer', 'card', 'cash', 'auto_recovery')),
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghix_repayments_loan_idx
  ON ghix_repayments (loan_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Driver Welfare: Weekly HMO Contributions & Car Insurance Policies
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS driver_hmo_enrollments (
  id text PRIMARY KEY,
  driver_id text NOT NULL UNIQUE REFERENCES drivers(id) ON DELETE CASCADE,
  plan_tier text NOT NULL CHECK (plan_tier IN ('bronze', 'silver', 'gold', 'platinum')),
  weekly_amount_ngn numeric(12, 2) NOT NULL,
  dependents_count integer NOT NULL DEFAULT 0,
  dependents_names text,
  preferred_hospital text,
  policy_number text NOT NULL,
  auto_deduct boolean NOT NULL DEFAULT false,
  weeks_paid integer NOT NULL DEFAULT 0,
  total_contributed_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'lapsed')),
  last_paid_at timestamptz,
  next_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS driver_insurance_policies (
  id text PRIMARY KEY,
  driver_id text NOT NULL UNIQUE REFERENCES drivers(id) ON DELETE CASCADE,
  plan_tier text NOT NULL CHECK (plan_tier IN ('third_party', 'third_party_fire_theft', 'comprehensive')),
  payment_frequency text NOT NULL DEFAULT 'weekly' CHECK (payment_frequency IN ('weekly', 'monthly', 'annual')),
  installment_amount_ngn numeric(12, 2) NOT NULL,
  annual_premium_ngn numeric(12, 2) NOT NULL,
  vehicle_plate text NOT NULL,
  vehicle_model text,
  vehicle_value_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  policy_number text NOT NULL,
  total_paid_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_payment', 'expired', 'cancelled')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS driver_welfare_payments (
  id text PRIMARY KEY,
  driver_id text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  welfare_type text NOT NULL CHECK (welfare_type IN ('hmo', 'insurance')),
  plan_tier text NOT NULL,
  amount_ngn numeric(12, 2) NOT NULL CHECK (amount_ngn > 0),
  payment_method text NOT NULL DEFAULT 'wallet',
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS driver_welfare_payments_driver_idx
  ON driver_welfare_payments (driver_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Rider Ride-Now-Pay-Later (Workplace Verification + Immediate Platform Driver Payout)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rider_pay_later_profiles (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employer_name text NOT NULL,
  work_email text NOT NULL,
  work_phone text NOT NULL,
  employer_address text NOT NULL,
  job_title text NOT NULL,
  staff_id_number text NOT NULL,
  monthly_salary_ngn numeric(12, 2) NOT NULL,
  salary_pay_day integer NOT NULL DEFAULT 28 CHECK (salary_pay_day BETWEEN 1 AND 31),
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'approved', 'rejected', 'suspended')),
  credit_limit_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  used_balance_ngn numeric(12, 2) NOT NULL DEFAULT 0,
  review_note text,
  reviewed_by text REFERENCES office_staff(id),
  reviewed_at timestamptz,
  next_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rider_pay_later_ledger (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ride_id text REFERENCES rides(id) ON DELETE SET NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('ride_charge', 'repayment', 'adjustment')),
  amount_ngn numeric(12, 2) NOT NULL CHECK (amount_ngn > 0),
  description text NOT NULL,
  payment_method text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rider_pay_later_ledger_user_idx
  ON rider_pay_later_ledger (user_id, created_at DESC);

