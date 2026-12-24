/* ============================================
   ATOBI MEDIA — Supabase configuration
   The publishable/anon key is safe to ship in the
   browser: row-level security only lets visitors READ
   published portfolio items. Writes require an admin login.
   ============================================ */

window.ATOBI_SUPABASE = {
  url: 'https://qmfsfaldihcjlplexkex.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFtZnNmYWxkaWhjamxwbGV4a2V4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4OTIyOTksImV4cCI6MjExMTQ2ODI5OX0.ziBVN63fhI2n2Uxtn43Snir52_I7TyZd-I766PEZDnw'
};

window.ATOBI_CATEGORIES = {
  wedding: 'Weddings',
  event: 'Events',
  portrait: 'Portraits',
  corporate: 'Corporate'
};

/* The admin signs in with a digit code only. Verification happens in the
   admin-login Edge Function, so the account email is never sent to the browser. */
window.ATOBI_ADMIN = {
  codeLength: 6,
  loginFunction: '/functions/v1/admin-login'
};
