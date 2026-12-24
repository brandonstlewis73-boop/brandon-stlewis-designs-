const rateLimit = new Map();
const MAX_BODY = 20_000;
const MAX_RATE_KEYS = 5000;

function inputError(status, message) {
  return Object.assign(new Error(message), { inputStatus: status });
}

function ensureObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw inputError(400, "Invalid JSON object");
  }
  if (Buffer.byteLength(JSON.stringify(value)) > MAX_BODY) {
    throw inputError(413, "Request too large");
  }
  return value;
}

async function readJson(req) {
  if (Number(req.headers["content-length"]) > MAX_BODY) {
    throw inputError(413, "Request too large");
  }
  if (req.body !== undefined) {
    if (typeof req.body === "string" || Buffer.isBuffer(req.body)) {
      if (Buffer.byteLength(req.body) > MAX_BODY) throw inputError(413, "Request too large");
      try { return ensureObject(JSON.parse(req.body.toString())); }
      catch (error) { throw error.inputStatus ? error : inputError(400, "Invalid JSON"); }
    }
    return ensureObject(req.body);
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY) throw inputError(413, "Request too large");
    chunks.push(buffer);
  }
  try { return ensureObject(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
  catch (error) { throw error.inputStatus ? error : inputError(400, "Invalid JSON"); }
}

function permittedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients still require all server validations.
  if (["https://www.brandonstlewisdesign.shop", "https://brandonstlewisdesign.shop", "https://brandon-stlewis-designs.vercel.app"].includes(origin)) return true;
  return !process.env.VERCEL && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return String(Array.isArray(forwarded) ? forwarded[0] : forwarded || req.socket?.remoteAddress || "unknown")
    .split(",")[0]
    .trim();
}

function limited(req) {
  const ip = clientIp(req);
  const now = Date.now();
  // This is a best-effort per-instance guard, not distributed bot protection.
  for (const [key, entry] of rateLimit) if (entry.reset <= now) rateLimit.delete(key);
  if (!rateLimit.has(ip) && rateLimit.size >= MAX_RATE_KEYS) return true;
  const hit = rateLimit.get(ip) || { count: 0, reset: now + 10 * 60 * 1000 };
  if (now > hit.reset) {
    hit.count = 0;
    hit.reset = now + 10 * 60 * 1000;
  }
  hit.count += 1;
  rateLimit.set(ip, hit);
  return hit.count > 5;
}

function text(value, max = 1200) {
  return String(value || "").trim().slice(0, max);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function sendEmail({ subject, html, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.BSD_EMAIL_TO || "brandonstlewis73@gmail.com";
  const from = process.env.BSD_EMAIL_FROM || "BSD Website <onboarding@resend.dev>";
  if (!apiKey) return { configured: false };

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html, reply_to: replyTo }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || "Email send failed");
  }

  return { configured: true };
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  if (!permittedOrigin(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: "Request not allowed" }));
    return;
  }

  if (limited(req)) {
    res.statusCode = 429;
    res.end(JSON.stringify({ error: "Too many requests" }));
    return;
  }

  try {
    const body = await readJson(req);
    if (text(body.website_url)) {
      res.statusCode = 202;
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const name = text(body.name, 120);
    const email = text(body.email, 160);
    const business = text(body.business, 180);
    const service = text(body.service, 180);
    const budget = text(body.budget, 120);
    const timeline = text(body.timeline, 120);
    const message = text(body.message, 2200);
    const phone = text(body.phone, 80);

    if (!name || !validEmail(email) || !business || !service || !budget || !timeline || !message) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "Missing required fields" }));
      return;
    }

    const html = `
      <h1>New BSD project request</h1>
      <p><strong>Name:</strong> ${escapeHtml(name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(email)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(phone || "Not provided")}</p>
      <p><strong>Business:</strong> ${escapeHtml(business)}</p>
      <p><strong>Service:</strong> ${escapeHtml(service)}</p>
      <p><strong>Budget:</strong> ${escapeHtml(budget)}</p>
      <p><strong>Timeline:</strong> ${escapeHtml(timeline)}</p>
      <p><strong>Message:</strong></p>
      <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
    `;

    const result = await sendEmail({ subject: `New BSD lead: ${service}`, html, replyTo: email });
    if (!result.configured) {
      res.statusCode = 503;
      res.end(
        JSON.stringify({
          error: "Project request email is not configured. Please email BSD directly at brandonstlewis73@gmail.com.",
        }),
      );
      return;
    }

    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, emailConfigured: true }));
  } catch (error) {
    if (error.inputStatus) {
      res.statusCode = error.inputStatus;
      res.end(JSON.stringify({ error: error.message }));
      return;
    }
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Submission failed" }));
  }
};
