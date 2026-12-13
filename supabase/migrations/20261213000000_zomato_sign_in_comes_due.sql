-- zomato-sign-in-is-renewed-before-it-ends: the zomato-sign-in-due gate, off,
-- and the owner's credential-health read with the last accepted sign-in.
-- change-gate: zomato-sign-in-due
--
-- Everything here is new: the gate's row, off, and
-- `aggregator_credential_health_v3`, which only a build with the gate on calls.
-- `aggregator_credential_health_v2` is left exactly as it is for every
-- published build and for the off path (design D3, version skew). No table,
-- column, policy or existing row changes.

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('zomato-sign-in-due', 'SD', 'change', 'Zomato sign-in due',
   'Five days before Zomato''s monthly sign-in runs out, Delivery and Overview count it as one issue and the Zomato page offers Sign in again.',
   'Zomato''s sign-in shows nothing until it has run out, and then asks for Reconnect.',
   'zomato-sign-in-is-renewed-before-it-ends', 88);

-- ---------------------------------------------------------------------------
-- The owner's health read, with the moment the last sign-in's code was accepted.
--
-- Everything v2 returns, plus `last_signed_in_at`: the latest close of a
-- request for this channel that ended `signed_in`. That row is written by the
-- reader door's finish_login the moment the runner reports the code accepted,
-- and nothing else writes it, so a daily renewal (which rewrites
-- session_saved_at) never moves it (design D1). Still dates, booleans and one
-- word: nothing that could be replayed against a platform.

create function public.aggregator_credential_health_v3(p_channel text)
returns table (
  has_session boolean,
  session_expires_at timestamptz,
  has_login_identifier boolean,
  awaiting_code_since timestamptz,
  awaiting_code_expires_at timestamptz,
  awaiting_code_attempts integer,
  login_stage text,
  login_stage_at timestamptz,
  last_signed_in_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.app_is_owner() and public.app_account_active()) then
    raise exception 'only the owner may read the aggregator credential state';
  end if;

  return query
  select
    credential.session_secret_id is not null,
    credential.session_expires_at,
    credential.login_identifier_secret_id is not null,
    open_request.requested_at,
    open_request.expires_at,
    coalesce(open_request.attempts, 0),
    credential.login_stage,
    credential.login_stage_at,
    (
      select max(signed.closed_at)
        from public.aggregator_auth_requests as signed
       where signed.channel = asked.channel
         and signed.outcome = 'signed_in'
    )
  from (select p_channel as channel) as asked
  left join public.aggregator_channel_credentials as credential
    on credential.channel = asked.channel
  left join public.aggregator_auth_requests as open_request
    on open_request.channel = asked.channel
   and open_request.closed_at is null;
end;
$$;

revoke execute on function public.aggregator_credential_health_v3(text) from public;
grant execute on function public.aggregator_credential_health_v3(text) to authenticated;
