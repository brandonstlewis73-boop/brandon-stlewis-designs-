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
- Keep PayPal disabled unless production credentials, authorization, payment order ownership, origin checks, and sandbox acceptance are separately verified. Simulated checkout is not a real payment test.
- Use an independently authorized preview, not the live domain, and verify real mail, review manager access, browser phone layout, rollback, and security controls. Keep only supported public assets in the upload. Verify that the production request origin and trusted ingress address match the handlers' controls.
- No DNS/hosting migration or billing change is authorized by this rehearsal.
