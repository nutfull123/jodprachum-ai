# ShootNote GitHub sign-in and personal sync

The database migration adds one private row per notebook per Supabase Auth user. Two devices signed in to the same GitHub account share the authenticated Supabase user ID. A different account receives a different scope. Existing shared-room links use the current room feature.

## Enable GitHub Sign-In

1. Create or select a dedicated ShootNote Supabase project. Apply the migration there after reviewing the target project. GitHub must be enabled as an Auth provider.
2. Create a GitHub OAuth App under Developer settings. Register its Supabase Auth callback URL and add its client ID and secret in the Supabase GitHub provider settings. Set the production app URL and add the intended app callback to the Supabase redirect allow list. Use the same Supabase project for each device.
3. Keep the GitHub client secret in Supabase Auth provider configuration. GitHub is used for sign-in and notebook ownership; notebooks are stored privately in Supabase. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel, then redeploy. The account control appears when both values are set. Keep OAuth credentials out of the repository.
4. Verify GitHub login and logout and sync on two devices signed in to the same account. Verify a second account cannot list, read, or change the first account's notebooks.

## Use the first sync release

Open **สมุดบนคลาวด์**, sign in with GitHub, and select **บันทึกสมุดนี้ขึ้นคลาวด์** from the notebook editor. On the other device select **ดูสมุดบนคลาวด์** and open a copy. Saving that copy updates its linked cloud notebook if the revision still matches. If another device saved first, the current local copy is retained and the UI asks you to open the latest cloud copy. The account list shows the 100 most recently updated notebooks. Devices store copies explicitly opened by the user in their existing local notebook library.

## Client contract

- Insert `notebook_id` and `payload`; the database derives ownership and assigns revision 1. List and read operations are scoped to the authenticated owner.
- To update, filter on notebook ID **and the last observed revision**. Treat a zero-row result as a conflict, retain both versions until reconciled, and verify the new revision from the returned row. The server owns revisions and update timestamps.
- To delete, send a revision-checked update with SQL NULL payload. Keep tombstones visible to sync clients so an offline copy cannot quietly recreate the notebook.
- The database stores notebook JSON up to 2 MiB per row. The client caps the whole encoded payload at 1.9 MB, including small local notebook attachments and page backgrounds. Attachments are checked and restored atomically; notes above the cloud cap can use a local portable backup. Custom templates, a separate large-file store and audio from the meetings library are outside this release.
- Before enabling background sync, provide account-scoped local storage. The first release uploads only when explicitly requested and opens cloud data as a new local notebook.
