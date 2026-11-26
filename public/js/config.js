(function (global) {
  'use strict';

  var SD = global.SD || {};

  // Alleen publieke Supabase-gegevens (RLS + databasefuncties bepalen de rechten).
  // Geheimen staan nooit in de browser of in deze repo.
  SD.CONFIG = {
    SUPABASE_URL: 'https://tzqeokyogankvajfehul.supabase.co',
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR6cWVva3lvZ2Fua3ZhamZlaHVsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAwNzY5NzgsImV4cCI6MjEwNTY1Mjk3OH0.Xo5TAXBL08zgXl1hRodsodLS6nBZ7EM8jFMxsanJZSA',
    HOUSE_NAME: 'Huize Simba',
    TIMEZONE: 'Europe/Amsterdam',
    PRODUCT_RESET_MS: 12000,
    UNDO_WINDOW_SECONDS: 600,
    TAP_DEBOUNCE_MS: 250,
    SYNC_INTERVAL_MS: 15000,
    REFRESH_INTERVAL_MS: 60000
  };

  global.SD = SD;
})(window);
