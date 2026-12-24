# BSD Workers compatibility rehearsal (local only)

This is **not a deployment configuration**. It uses a local Workers runtime and a synthetic outbound service. It does not use any Cloudflare account, DNS, production credentials, actual tax reviews, mail deliveries, or PayPal transactions.

The existing static build serves eight route-specific HTML pages. Static assets are preferred; the Node HTTP bridge is used only on /api/* and the existing /home alias. The adapter calls the five existing real API handlers rather than the development server's simulated contact/PayPal routes. Static security headers come from the Vercel configuration, and API responses receive explicit no-store and security headers.

## Run from the repository root
Use Node >=22.19 and a disposable tooling directory outside the repository:
```sh
tmpdir="$(mktemp -d)"
npm install --prefix "$tmpdir" --ignore-scripts --no-audit --no-fund miniflare@5.20261217.1 esbuild@0.28.2
export NODE_PATH="$tmpdir/node_modules"
npm run build
node workers-proof/build.cjs
node workers-proof/rehearse.cjs
```

Checks: static HTML and canonical URLs, /home, sitemap, branded 404, asset and API headers, contact origin/validation plus mocked mail, review fetch and owner-cookie flows, disabled PayPal and simulated sandbox create/capture. The outbound mock rejects unknown network requests. No actual payment, mail, or account change is performed.

## Release gates
- Confirm a **BSD-owned** Cloudflare account and its permitted commercial use/plan, Workers limits, current usage and zero added costs. Do not use a client's account.
- Measure CPU and request usage for the actual Free tier, including edge load and rate-limit behavior; local pass doesn't prove Free quotas.
- For any Free-tier preview, omit both PayPal credentials entirely and verify that the existing Request Quote fallback appears. Supplying both credentials enables checkout automatically. [Cloudflare Free Services terms](https://www.cloudflare.com/terms/) restrict card-data handling; the mock test is not a compliance determination. PayPal remains a separate release decision, requiring approved plan eligibility, payment order ownership, origin checks, and sandbox acceptance.
- Use an independently authorized, sign-in-protected workers.dev preview, not the live domain. Verify signed-out denial, authenticated mobile view, Request Quote, repeat API CPU/outcome, then separately authorized real mail and review manager checks. Do not copy the current domain CNAME or change nameservers; Workers Custom Domains require an account-owned zone and the existing DNS zone must be exported and compared, including mail and DNSSEC, before any separately approved cutover. Keep only supported public assets in the upload.
- No DNS/hosting migration or billing change is authorized by this rehearsal.
