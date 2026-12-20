const pages = {
  home: { path: "/", title: "BSD | Brandon St Lewis Designs", description: "Brandon St Lewis Designs builds websites, branding, online stores, booking systems and business tools." },
  services: { path: "/services", title: "Web, Branding & Business Services | BSD", description: "Explore BSD services for website development, online stores, branding, graphics, booking, POS systems and business automation." },
  projects: { path: "/projects", title: "Portfolio & Client Projects | BSD", description: "Explore selected Brandon St Lewis Designs projects, from live client websites and brand work to prototypes and design concepts." },
  process: { path: "/process", title: "Design & Launch Process | BSD", description: "See how BSD takes a project from discovery and design through review, mobile testing and launch." },
  pricing: { path: "/pricing", title: "Design & Website Pricing | BSD", description: "Compare starting prices and scope for BSD websites, branding and design packages, or request a custom quote." },
  policies: { path: "/policies", title: "Privacy & Project Policies | BSD", description: "Read Brandon St Lewis Designs' privacy, terms of service, refund and cookie policies." },
  contact: { path: "/contact", title: "Request a Project Quote | BSD", description: "Tell BSD about your business, project, budget and timeline to request a website, branding or business systems quote." },
  reviews: { path: "/reviews", title: "Client Reviews | BSD", description: "Read client feedback about Brandon St Lewis Designs or share a review of your own project." },
};
const origin = "https://www.brandonstlewisdesign.shop";
const share = origin + "/assets/bsd-share-card-v1.jpg";
export { pages, origin, share };
export function updateMetadata(page) {
  const { path, title, description } = pages[page] || pages.home;
  document.title = title;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.href = origin + path;
  for (const [selector, value] of [
    ['meta[name="description"]', description], ['meta[property="og:title"]', title],
    ['meta[property="og:description"]', description], ['meta[property="og:url"]', origin + path],
    ['meta[name="twitter:title"]', title], ['meta[name="twitter:description"]', description],
  ]) document.querySelector(selector)?.setAttribute("content", value);
}
