// Supabase project for accounts and package sync. Both values come from
// Supabase → Project Settings → API. The anon (public) key is meant to ship
// in the app; the database's row-level security keeps each user's data private.
// Never put the service_role key here.
// Leave empty and the app runs without accounts, exactly as before.
window.LS_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  google: false, // set true once Google sign-in is switched on in Supabase
};
