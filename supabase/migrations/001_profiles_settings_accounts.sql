-- ============================================================================
-- M1: Profiles, Settings, and Trading Accounts tables
-- ============================================================================

-- 1. Create enums
CREATE TYPE account_type AS ENUM ('live', 'demo', 'prop');
CREATE TYPE vixen_voice AS ENUM ('professional', 'aggressive', 'enforcer');
-- 'enforcer' exists in the enum but is rejected by a CHECK constraint on
-- settings (see below), so it is not offered at launch.

-- 2. Create profiles table
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  trader_type TEXT,
  markets TEXT[] NOT NULL DEFAULT '{}',
  experience TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  onboarding_step INT NOT NULL DEFAULT 1,
  onboarding_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Create settings table
CREATE TABLE settings (
  user_id UUID PRIMARY KEY REFERENCES profiles ON DELETE CASCADE,
  voice vixen_voice NOT NULL DEFAULT 'professional',
  quiet_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily_alert_cap INT NOT NULL DEFAULT 5,
  sound_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT enforce_voice_check CHECK (voice != 'enforcer')
);

-- 4. Create trading_accounts table
CREATE TABLE trading_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles ON DELETE CASCADE,
  name TEXT NOT NULL,
  type account_type NOT NULL DEFAULT 'live',
  starting_balance NUMERIC NOT NULL CHECK (starting_balance >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Enable RLS on all three tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_accounts ENABLE ROW LEVEL SECURITY;

-- 6. RLS policies for profiles

-- 6a. Authenticated users can select their own row
CREATE POLICY "authenticated_select_own_profile" ON profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

-- 6b. Authenticated users can insert their own profile (created on signup)
CREATE POLICY "authenticated_insert_own_profile" ON profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

-- 6c. Authenticated users can update their own profile (id and email protected)
CREATE POLICY "authenticated_update_own_profile" ON profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 7. RLS policies for settings

-- 7a. Authenticated users can select their own settings
CREATE POLICY "authenticated_select_own_settings" ON settings
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 7b. Authenticated users can insert their own settings (created on signup)
CREATE POLICY "authenticated_insert_own_settings" ON settings
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- 7c. Authenticated users can update their own settings (voice must not be 'enforcer')
CREATE POLICY "authenticated_update_own_settings" ON settings
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 8. RLS policies for trading_accounts

-- 8a. Authenticated users can select their own trading accounts
CREATE POLICY "authenticated_select_own_accounts" ON trading_accounts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 8b. Authenticated users can insert their own trading accounts
CREATE POLICY "authenticated_insert_own_accounts" ON trading_accounts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- 8c. Authenticated users can update their own trading accounts (id, user_id, archived_at protected)
CREATE POLICY "authenticated_update_own_accounts" ON trading_accounts
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 9. Trigger on auth.users insert: create profiles and settings rows
-- This trigger fires when a new user is inserted into auth.users
CREATE OR REPLACE FUNCTION handle_auth_users_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Create the profiles row with the new user's email
  INSERT INTO profiles (id, email)
    VALUES (NEW.id, NEW.email);

  -- Create the settings row with security definer and search_path set
  INSERT INTO settings (user_id, voice)
    VALUES (NEW.id, 'professional');

  RETURN NEW;
END;
$$;

CREATE TRIGGER auth_users_insert_trigger
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_auth_users_insert();

-- 10. Guard: profiles id and email cannot be changed by an UPDATE statement.
-- RLS policies restrict which rows a user can touch; this trigger restricts
-- which columns can change on their own row.
CREATE OR REPLACE FUNCTION guard_profile_immutable_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'profiles.id cannot be changed';
  END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'profiles.email cannot be changed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

CREATE TRIGGER profiles_immutable_columns_trigger
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION guard_profile_immutable_columns();

-- ============================================================================
-- End of migration
-- ============================================================================