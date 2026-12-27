# ShootNote Google sign-in and personal sync

The database migration adds one private row per notebook per Supabase Auth user. Two devices signed in to the same Google account share the authenticated Supabase user ID. A different account receives a different scope. Existing shared-room links use the current room feature.

## Configuration for the next integration step

1. Create or select a dedicated ShootNote Supabase project. Apply the migration there after reviewing the target project. Google must be enabled as an Auth provider.
2. Create a Google OAuth Web application. Register the Supabase Auth callback shown in the Google provider settings. Set the production app URL and add the intended app callback to the Supabase redirect allow list. Use the same Supabase project for each device.
3. Store the Google client secret inside Supabase Auth provider configuration. The browser integration will need only the project URL and publishable key. Keep OAuth credentials out of the repository.
4. Verify Google login and logout and sync on two devices signed in to the same account. Verify a second account cannot list, read, or change the first account's notebooks.

## Client contract

- Insert `notebook_id` and `payload`; the database derives ownership and assigns revision 1. List and read operations are scoped to the authenticated owner.
- To update, filter on notebook ID **and the last observed revision**. Treat a zero-row result as a conflict, retain both versions until reconciled, and verify the new revision from the returned row. The server owns revisions and update timestamps.
- To delete, send a revision-checked update with SQL NULL payload. Keep tombstones visible to sync clients so an offline copy cannot quietly recreate the notebook.
- This migration stores notebook JSON up to 2 MiB per row. Local file references are identifiers. Authorized cloud storage and transfer for binary attachments, imported page images and recordings are separate work.
- Before enabling background sync, provide account-scoped local storage and an explicit import of existing local notebooks. The database migration alone does not add a login button or send any existing data to the cloud.
