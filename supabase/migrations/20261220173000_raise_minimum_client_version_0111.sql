update public.cc_app_config
set minimum_client_version = '0.1.11',
    updated_at = now()
where singleton = true;