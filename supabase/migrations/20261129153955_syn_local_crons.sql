SET local check_function_bodies = off;

SELECT cron.unschedule('scraper-job');

SELECT cron.schedule_in_database('El regional scraper', '0 */6 * * *', 'select
  net.http_post(
      url:=''http://kong:8000/functions/v1/scrape-elRegional'',
      headers:=''{"x-supabase-webhook-source":"scraper-job"}''::jsonb, 
      timeout_milliseconds:=''5000''
  );', 'postgres', NULL, true);

SELECT cron.schedule_in_database('El tiempo scraper', '0 */6 * * *', 'select
  net.http_post(
      url:=''http://kong:8000/functions/v1/scrape-elTiempo'',
      headers:=''{"x-supabase-webhook-source":"scraper-job"}''::jsonb, 
      timeout_milliseconds:=''5000''
  );', 'postgres', NULL, true);
