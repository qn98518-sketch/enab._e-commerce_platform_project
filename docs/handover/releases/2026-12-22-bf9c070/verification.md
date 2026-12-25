# Chat avatar + Business Production release

Commit: bf9c0706a16d77f390ed70e343bc67f8296b6559
Branch: codex/test-merge-minh-quan (user's test branch)
Deployment: dpl_8EdJpbX3scb3eiCKsQxm4HdzFXMa — READY, production
Production: https://enab-e-commerce-platform.vercel.app
Business: https://enab-e-commerce-platform.vercel.app/business?view=catalog
Messages: https://enab-e-commerce-platform.vercel.app/messages
Immutable: https://enab-e-commerce-platform-mxlrn9com-hms-343f.vercel.app
Rollback: dpl_P2ynTitMgRaFnN2qdX78dqdbx1TP

## Source and preflight

26 scoped files committed/pushed; local HEAD and GitHub branch SHA matched twice. Unrelated untracked audit reports and Supabase CLI cache preserved. Build sources frozen after commit.

477 source files, 23 changed/new sources uploaded. 317 unchanged sources reused with proven LF/CRLF equivalence to Git blobs; no semantic source differences. Manifest and deployment JSON record exact source digest. Source payload excludes credentials, environment files (except tracked templates), build outputs and unrelated untracked files.

Project/team unchanged: prj_5UysmXkFi1yioW0sOfxGTyTPS7Io / team_aabfzWMLRVXlDc9QMx1KSnYA. Services framework, Node 24, web + private API, arn1 retained. Project has no Git integration; deployment was from the pushed commit manifest. Both public aliases point to this deployment. No schema migration, role grant, Auth, environment, bucket or protection change. Protection remains all_except_custom_domains.

Implementation preflight: 33 unit/proxy cases and 43 reported Supabase workflow checks passed (all workflow fixtures rolled back); API build, web build and 28 browser asset credential scan passed. No application source changes after those checks.

## Post-deploy verification

13 HTTP checks PASS: home/Business/messages/sign-in/Seller shell/health; public catalog returns 6 products with businessNeeds arrays; guest inbox/notices/workspace and invalid bearer rejected with 401; cross-origin write rejected with 403; same-origin invalid bearer write rejected with 401. Private responses preserve no-store and nosniff. No Vercel login or protection bypass used.

Existing authenticated Production browser session loaded inbox with 3 conversations, 3 chat avatar nodes, 44x44 header fallback and no visible cloud errors. Those peers currently have no uploaded avatars, so initials are correct. Actual uploaded peer image URL was checked on two real actor sides through runtime Supabase in implementation; browser image/missing/broken cases were separately tested locally. No claim that a real peer photo was visible in this Production account's conversation list.

Business UI: default 6 products in 4 columns; 15 category select options (All plus 14 Marketplace industry branches/aliases), one active need. Gift + handmade + verified produced the expected empty state; changing need kept other filters; clear restored all 6. Six published SKUs still have no B2B needs; no automatic tagging/backfill performed.

Seller Hub: opened an existing draft without editing/saving; B2B fieldset showed all 5 independent checkboxes. Returned to Business catalog and left the deliverable tab there. No product writes, invitations, outgoing messages, orders or financial actions performed for this release.

Browser console error list empty. Deployment-scoped error/fatal log aggregation returned no groups in the latest 15-minute window; bounded observation only. Existing monitoring/drains were not changed or audited.

See deployment.json, http-result.json and source-manifest.json for IDs, timestamps, digest and individual checks.
