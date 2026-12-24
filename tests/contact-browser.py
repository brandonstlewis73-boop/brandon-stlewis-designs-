"""Phone-width regression test; run after npm run build with Python Playwright and Chromium.
All non-local requests are blocked. Contact API responses are intercepted; no mail is sent.
"""
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / "dist"

class StaticSite(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def do_GET(self):
        if self.path == "/contact":
            self.path = "/contact.html"
        super().do_GET()
    def log_message(self, *_args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), StaticSite)
Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
fixture = {
    "name": "Fictional Browser Test", "email": "fixture@example.invalid",
    "phone": "202-555-0147", "business": "Synthetic business",
    "service": "Website Development", "budget": "Growth: $150 - $500",
    "timeline": "Within 2 weeks", "message": "Synthetic project request. Do not deliver."
}
cases = [
    ("origin rejected", 403, {"error": "Request not allowed"}, "Delivery could not be confirmed"),
    ("validation rejected", 400, {"error": "Missing required fields"}, "Please check"),
    ("rate limited", 429, {"error": "Too many requests"}, "Too many requests"),
    ("mail unavailable", 503, {"error": "Mail unavailable"}, "Email delivery is unavailable"),
    ("server error", 500, {"error": "Submission failed"}, "Delivery could not be confirmed"),
    ("HTML success", 200, "<html>not a delivery receipt</html>", "Delivery could not be confirmed"),
    ("empty JSON success", 200, {}, "Delivery could not be confirmed"),
    ("local simulated success", 202, {"ok": True, "local": True}, "Email delivery is unavailable"),
    ("not configured", 200, {"ok": True, "emailConfigured": False}, "Email delivery is unavailable"),
    ("not accepted", 200, {"ok": False, "emailConfigured": True}, "Delivery could not be confirmed"),
    ("network error", None, None, "Delivery could not be confirmed"),
    ("accepted API payload", 200, {"ok": True, "emailConfigured": True}, "Project request received"),
]

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), headless=True, args=["--no-sandbox"])
        for name, status, data, message in cases:
            context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block")
            posted, external_posts = [], []
            def route_handler(route):
                u = urlparse(route.request.url)
                if route.request.url.startswith(origin + "/api/contact"):
                    posted.append(route.request.post_data_json)
                    if status is None:
                        route.abort("failed")
                    elif isinstance(data, str):
                        route.fulfill(status=status, content_type="text/html", body=data)
                    else:
                        route.fulfill(status=status, content_type="application/json", body=json.dumps(data))
                elif route.request.url.startswith(origin + "/api/"):
                    route.fulfill(status=200, content_type="application/json", body='{"ok":true,"reviews":[],"enabled":false}')
                elif route.request.url.startswith(origin + "/"):
                    route.continue_()
                else:
                    if route.request.method != "GET":
                        external_posts.append((u.netloc,route.request.method))
                    route.abort()
            context.route("**/*", route_handler)
            context.add_init_script("localStorage.setItem('bsd_cookie_consent', 'accepted');")
            page = context.new_page()
            page.goto(origin + "/contact", wait_until="domcontentloaded")
            form = page.locator("#lead-form")
            submit = form.get_by_role("button", name="Submit Project Request")
            expect(submit).to_be_enabled()
            expect(page.locator("#lead-form-unavailable")).to_be_hidden()
            assert form.get_attribute("action") == "/api/contact"
            expect(form.get_by_role("link",name="Email BSD directly")).to_be_visible()
            for key,value in fixture.items():
                field = form.locator(f'[name="{key}"]')
                if key in ("service","budget","timeline"):
                    field.select_option(label=value)
                else:
                    field.fill(value)
            submit.click()
            expect(page.locator("#form-status")).to_contain_text(message)
            expect(submit).to_be_enabled()
            assert len(posted) == 1 and all(posted[0][k]==v for k,v in fixture.items()), name
            assert external_posts == [], (name, external_posts)
            assert page.url == origin + "/contact", name
            if name == "accepted API payload":
                expect(form.locator('[name="message"]')).to_have_value("")
                expect(page.locator("#form-status")).to_have_class("form-status is-success")
            else:
                for key,value in fixture.items():
                    expect(form.locator(f'[name="{key}"]')).to_have_value(value)
                expect(page.locator("#form-status")).to_have_class("form-status is-error")
            context.close()
            print("PASS:", name, flush=True)

        context=browser.new_context(viewport={"width":390,"height":844},java_script_enabled=False,service_workers="block")
        context.route("**/*",lambda route: route.continue_() if route.request.url.startswith(origin+"/") else route.abort())
        page=context.new_page()
        page.goto(origin+"/contact", wait_until="domcontentloaded")
        expect(page.locator("#lead-form-unavailable")).to_be_visible()
        expect(page.locator("#lead-form button[type=submit]")).to_be_disabled()
        assert page.locator("#lead-form").get_attribute("action")=="/api/contact"
        context.close()
        print("PASS: no JavaScript; deliberate email option, no native external submission",flush=True)
        browser.close()
finally:
    server.shutdown()
