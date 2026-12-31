# Keep It Pushin booking storage

Andrea-Paige Lewis uses this Supabase project to receive booking requests, private room photos, payments, and receipts.

Project URL: `https://jrmdutydltpjoezalczn.supabase.co`

The website uses only the publishable key in `js/booking-config.js`. Do not paste a secret key or service role key into the website.

## Apply the migrations

1. Open the Supabase dashboard for project `jrmdutydltpjoezalczn`.
2. Open **SQL Editor**.
3. `migrations/000_legacy_note.sql` is a comment-only note about the unused December 16 schema. It does not change the database.
4. Run `migrations/001_booking_requests.sql`.
5. Run `migrations/002_admin.sql`.

## Dashboard settings for admin sign-in

Set these two things in the Supabase dashboard:

1. **Authentication → URL Configuration**
   - Site URL: `https://ace9x.github.io/keep-it-pushin/admin/`
   - Redirect URL: `https://ace9x.github.io/keep-it-pushin/admin/`
2. **Authentication → Email Templates → Magic Link**
   - Add `{{ .Token }}` to the template so the email includes the 6-digit code.

The admin page sends the magic link back to the current admin URL, and the 6-digit code is the main sign-in path if the link opens the wrong page. Keep Email enabled under **Authentication → Sign In / Providers**.

Only `KeepItPushinCleaningServices@gmail.com` can read business records. That rule is enforced in the database by `is_admin()`.

## View booking requests

1. Sign in to the Supabase dashboard.
2. Open **Table Editor**.
3. Open `booking_requests`.
4. New requests appear with status `new`. The `rooms` column lists each selected room.

The public website cannot read this table.

## View room photos

1. Open **Storage**.
2. Open the private bucket `room-photos`.
3. Open the folder named with the booking id.
4. Each room folder holds that room’s photos.

The bucket is private. A public link will not open a photo. The admin page opens photos with short-lived signed links after Andrea-Paige signs in.

## Use the admin page

1. Open `https://ace9x.github.io/keep-it-pushin/admin/`.
2. Enter `KeepItPushinCleaningServices@gmail.com`.
3. Enter the 6-digit code from the email. The magic link is optional.
4. Use Dashboard, Bookings, Records, and Clients.
5. Sign out when finished. The page also signs out after 30 minutes of inactivity.

On a booking, enter the evaluated price for each room and the location fee for that job, then record the deposit, location fee, and balance. Plus a location fee based on your area, confirmed by Keep It Pushin before your visit. It is not added to the online estimate. The remaining balance is the final cleaning total plus the location fee, minus payments. Record the balance before marking the work started or completed.

Receipts and yearly records can be printed, saved as PDF, or exported as CSV for bookkeeping.

## Retention

Room photos are kept only to quote the job and are deleted after 90 days, or sooner if the client asks. Payment records and receipts are kept for bookkeeping, generally 7 years.
