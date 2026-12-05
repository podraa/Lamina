# Publish the validated catalogue without Git

The generated catalogue contains 1,236 reference files. Publish a single compressed archive at the repository root instead of uploading each asset.

For a current project, after generating the assets, run:

    node tools/unpack-static-catalogue.mjs --pack

For an older local copy with validated assets, use Node's built-in gzip to package the manifest and its exact listed UTF-8 files as the JSON object {manifest, files}. The result must be named catalogue-snapshot.json.gz. Upload it at the root of the cloudflare-staging branch using GitHub's browser upload. Do not upload the original PostgreSQL dump or any private migration files.

Cloudflare's Wrangler build command reconstructs the manifest-listed files into public/catalogue, verifies all hashes, exact learnsets, profiles and reverse index counts, and then deploys the static assets. Invalid archives fail the build; the active prior deployment is not changed. Without an archive, the original migration fallback behavior remains. The archive is outside public and is not served as a website asset.

After the archive commit, verify the actual Cloudflare deployment and Site Admin infrastructure readiness, including roster coverage and live Match Prep and Free Agency move search. Do not drop the D1 catalogue tables yet.
