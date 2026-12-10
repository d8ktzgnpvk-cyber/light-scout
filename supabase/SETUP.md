# Turning on accounts (Supabase)

The app already contains sign-in and package sync. Until these steps are done it runs exactly as before, with packages saved only on the device. Supabase's screens change from time to time, so menu names below may be slightly different.

## 1. Create the project (about 5 minutes)

1. Go to https://supabase.com and sign up (GitHub sign-in is easiest).
2. **New project**
   - Name: `light-scout`
   - Database password: let it generate one and save it in your password manager (you won't need it day to day).
   - Region: West US (closest to LA).
   - Plan: Free.
3. Wait a minute or two for it to finish setting up.

## 2. Create the database table

1. Left menu, **SQL Editor**, then **New query**.
2. Open `supabase/schema.sql` from this folder, copy all of it, paste it in, and click **Run**.
3. It should say "Success. No rows returned."

This creates the `packages` table, the security rules that keep each user's packages private, and the function behind **Delete account**.

## 3. Send me two values

Go to **Project Settings**, then **API** (or **Data API** / **API Keys**):

- **Project URL**: looks like `https://abcdefghijkl.supabase.co`
- **anon / public key**: a long string starting with `eyJ…` (newer projects may show a "publishable" key starting `sb_publishable_…`)

Both are designed to be public; they go inside the app. **Never send me or paste anywhere the `service_role` / secret key.**

## 4. Allowed sign-in addresses

**Authentication**, then **URL Configuration**:

- Site URL: `https://lightscout.ericjhaase.com`
- Redirect URLs, add:
  - `https://lightscout.ericjhaase.com/**`
  - `http://localhost:8765/**` (for testing on the Mac)

## 5. Make the sign-in email contain a code

The app asks for a 6-digit code instead of a link, because on iPhone a link opens in Safari and signs you in there rather than in the home-screen app.

**Authentication**, then **Emails** (Email Templates), then **Magic Link**. Replace the message body with something like:

```
<h2>Your Light Scout sign-in code</h2>
<p>Enter this code in the app:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>It expires in one hour. If you didn't ask for it, ignore this email.</p>
```

Do the same for the **Confirm signup** template, since a brand-new user's first email uses that one.

**About Supabase's built-in email:** it's for testing only. It sends just a few emails per hour and may only deliver to your own address (members of the project team). Before other people use the app, connect a real email service under **Authentication**, then **SMTP Settings**. Resend, Postmark and Amazon SES all work, and I can walk you through it.

## 6. Google sign-in (optional, can wait)

1. https://console.cloud.google.com, then create a project named "Light Scout".
2. **APIs & Services**, then **OAuth consent screen**: External, app name "Light Scout", your support email. Add yourself as a test user.
3. **Credentials**, then **Create credentials**, then **OAuth client ID**:
   - Type: Web application
   - Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback` (Supabase shows the exact one on its Google provider page)
4. Copy the **Client ID** and **Client secret** into Supabase: **Authentication**, then **Providers** (Sign In / Providers), then **Google**, then Enable.
5. Tell me, and I'll switch on the "Continue with Google" button.

## Later, with the iOS app

Sign in with Apple needs the paid Apple Developer account. Apple requires it in the App Store version if Google sign-in is offered, so we'll add it in step 2 (the iOS app).

## Contact form (Account page → Contact us)

Messages are saved in the `contact_messages` table and emailed to you through Resend.

1. **SQL Editor → New query**: paste all of `supabase/contact.sql`, click **Run**.
2. In Resend, **API Keys → Create API key** (permission: Sending access, domain `mail.ericjhaase.com`). Copy it.
3. Back in **SQL Editor**, run these two lines with your own values (they're stored encrypted in Supabase Vault, never in this repo):

   ```sql
   select vault.create_secret('re_your_key_here', 'resend_api_key');
   select vault.create_secret('you@example.com', 'contact_to');
   ```

To change the address later: `select vault.update_secret((select id from vault.secrets where name = 'contact_to'), 'new@example.com');`

Every message is also kept in **Table Editor → contact_messages**, even if an email fails.
