KADAMBA TECHNOLOGY WORKFLOW MANAGEMENT TOOL
===========================================

React/Vite app for Kadamba Technology's leave management and team workflows.
The existing workflow script and responsive styles are retained and mounted from
a React page shell.

FEATURES
--------
Team and leave management, leave approvals, calendar, attendance, manager and
supervisor views, daily alerts, HR reports, shift change requests, work info,
team chat, browser notifications, Microsoft Teams message copy, and Excel export.
Some features use Supabase tables, Realtime, or Edge Functions configured in your
Supabase project. Teams messages are prepared for copying; they are not sent
automatically. Food ordering stores employee breakfast and dinner choices.

RUN LOCALLY
-----------
1. Install Node.js 18 or newer.
2. Set the Supabase project URL and public anon/publishable key in
   supabase-config.js. Never place a service_role or secret key in browser code.
3. Run supabase-schema.sql in the Supabase Dashboard SQL Editor. Apply any
   additional schema and Edge Function setup required by your enabled chat,
   shift, work info, and account-management features. For breakfast and dinner ordering, also run supabase-food-orders.sql before deploying the updated app.
4. Run npm install.
5. Run npm run dev and open the local URL printed by Vite.
6. Run npm run build to create the production app in dist/.

DEPLOY
------
Deploy the generated dist/ folder to your static host. For Netlify, this folder
contains the production bundle; the included netlify.toml builds and publishes it.

AUTH SETUP
----------
Create manager and employee accounts in Supabase Authentication. Add each user's
profile row using the Auth UUID. Employee profiles need the employee record ID
created in the Team tab so individual leave requests are linked to the right
employee. Disable public sign-ups if enabled, and verify access with manager and
team accounts before entering real employee information.

FILES
-----
index.html                 Vite page entry
src/main.jsx               React-rendered application shell
src/styles.css             Responsive application styles`r`nsrc/coder-dashboard.css    Responsive coder analytics charts
public/legacy-v3.js        Existing workflow plus coder analytics
supabase-config.js         Supabase URL and browser-safe public key
supabase-schema.sql        Core database schema and row-level security
original-Index-backup.html Copy of the supplied original app for recovery


