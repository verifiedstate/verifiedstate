// shared/layout.ts

const LOGO_SVG = `<svg viewBox="0 0 32 32" width="22" height="22" xmlns="http://www.w3.org/2000/svg"><circle cx="16" cy="16" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="3" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="3" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="9.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="29" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="29" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="9.5" r="2" fill="#00d4ff"/></svg>`;

const LOGO_SVG_SM = `<svg viewBox="0 0 32 32" width="20" height="20" xmlns="http://www.w3.org/2000/svg"><circle cx="16" cy="16" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="3" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="3" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="9.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="29" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="29" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="9.5" r="2" fill="#00d4ff"/></svg>`;

export const FAVICON_SVG_URI = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="%23080808"/><circle cx="16" cy="16" r="2" fill="%2300d4ff"/><line x1="16" y1="16" x2="16" y2="4" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="16" cy="4" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="26.4" y2="10" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="26.4" cy="10" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="26.4" y2="22" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="26.4" cy="22" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="16" y2="28" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="16" cy="28" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="5.6" y2="22" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="5.6" cy="22" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="5.6" y2="10" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="5.6" cy="10" r="1.8" fill="%2300d4ff"/></svg>')}`;

export const OG_IMAGE_URL = 'https://verifiedstate.ai/og-image.png';

export const HEAD_COMMON = `
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="icon" type="image/svg+xml" href="${FAVICON_SVG_URI}">
<meta property="og:title" content="VerifiedState — Connect your AI tools once. They share memory automatically.">
<meta property="og:description" content="Your AI forgot. Again. Connect your tools once — decisions in Claude Code show up in Cursor instantly. Free.">
<meta property="og:image" content="${OG_IMAGE_URL}">
<meta property="og:url" content="https://verifiedstate.ai">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="VerifiedState — Connect your AI tools once. They share memory automatically.">
<meta name="twitter:description" content="Your AI forgot. Again. Connect your tools once — decisions in Claude Code show up in Cursor instantly. Free.">
<meta name="twitter:image" content="${OG_IMAGE_URL}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600;9..40,700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
`;

export const CSS_VARS = `
:root {
  --bg: #060608;
  --bg-elevated: #0c0c10;
  --bg-card: #111116;
  --bg-card-hover: #16161d;
  --bg-code: #0a0a0e;
  --text: #e8e8ed;
  --text-secondary: #8a8a9a;
  --text-muted: #55556a;
  --cyan: #00d4ff;
  --cyan-15: rgba(0,212,255,0.15);
  --cyan-08: rgba(0,212,255,0.08);
  --cyan-40: rgba(0,212,255,0.4);
  --green: #22c55e;
  --green-hover: #1aab50;
  --yellow: #ffd700;
  --red: #f04444;
  --border: #1a1a24;
  --border-hover: #2a2a38;
  --font: 'DM Sans', system-ui, sans-serif;
  --mono: 'JetBrains Mono', monospace;
  --max-w: 1140px;
  --section-py: clamp(48px, 6vw, 72px);
}
*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { font-family: var(--font); background: var(--bg); color: var(--text); line-height: 1.6; -webkit-font-smoothing: antialiased; overflow-x: hidden; }
a { color: var(--cyan); text-decoration: none; transition: opacity 0.2s; }
a:hover { opacity: 0.8; }
.container { max-width: var(--max-w); margin: 0 auto; padding: 0 24px; }
/* Nav links: no display:flex inline on the element — it would override mobile display:none */
.nav-links {
  display: flex;
  gap: 28px;
  align-items: center;
}
@media (max-width: 900px) {
  .nav-links {
    display: none;
    position: absolute;
    top: 64px;
    left: 0;
    right: 0;
    background: rgba(6,6,8,0.95);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    flex-direction: column;
    align-items: stretch;
    padding: 16px 24px;
    gap: 12px;
    border-bottom: 1px solid var(--border);
    z-index: 99;
  }
  .nav-links.show {
    display: flex;
  }
  .nav-hamburger {
    display: block;
  }
}
@media (min-width: 901px) {
  .nav-hamburger {
    display: none;
  }
}
@media (max-width: 900px) { .footer-grid { grid-template-columns: 1fr 1fr !important; } }
@media (max-width: 500px) { .footer-grid { grid-template-columns: 1fr !important; } }
@media (max-width: 600px) {
  table { font-size: 0.72rem; }
  th, td { padding: 8px !important; }
}
`;

export function nav(activePage?: string, opts?: { loggedIn?: boolean; email?: string }): string {
  const link = (href: string, label: string, cls?: string) => {
    const isActive = activePage === href ? ' style="color:var(--text)"' : '';
    const extra = cls ? ` class="${cls}"` : '';
    return `<a href="${href}"${isActive}${extra}>${label}</a>`;
  };
  const isLoggedIn = opts?.loggedIn ?? false;
  const initial = opts?.email ? opts.email[0].toUpperCase() : '?';

  // Right side: logged-out shows Login + Get API Key; logged-in shows Dashboard + avatar
  const loggedOutLinks = `
    <span id="nav-logged-out" style="display:${isLoggedIn ? 'none' : 'contents'};">
      <a href="/dashboard/login" style="color:var(--text-secondary);font-size:0.85rem;">Login</a>
      <a href="/keys" style="background:var(--green);color:#fff;padding:8px 18px;border-radius:8px;font-size:0.85rem;font-weight:600;">Get Started &rarr;</a>
    </span>`;
  const loggedInLinks = `
    <span id="nav-logged-in" style="display:${isLoggedIn ? 'contents' : 'none'};position:relative;">
      ${link('/dashboard', 'Dashboard')}
      <button type="button" id="nav-avatar" style="width:30px;height:30px;border-radius:50%;background:var(--bg-card);border:1px solid var(--border);color:var(--text-secondary);font-size:12px;font-weight:600;cursor:pointer;">${initial}</button>
      <div id="nav-dropdown" style="display:none;position:absolute;right:0;top:38px;background:var(--bg-card);border:1px solid var(--border-hover);border-radius:8px;min-width:120px;z-index:200;padding:4px 0;">
        <form action="/dashboard/logout" method="POST" style="margin:0;"><button type="submit" style="display:block;width:100%;padding:8px 16px;font-size:13px;color:var(--text-secondary);background:none;border:none;text-align:left;cursor:pointer;font-family:var(--font);" onmouseover="this.style.color='var(--red)';this.style.background='var(--bg-elevated)'" onmouseout="this.style.color='var(--text-secondary)';this.style.background='transparent'">Sign Out</button></form>
      </div>
    </span>`;

  return `
  <nav style="position:fixed;top:0;left:0;right:0;z-index:100;background:rgba(6,6,8,0.85);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-bottom:1px solid var(--border);height:64px;">
    <div style="max-width:var(--max-w);margin:0 auto;padding:0 24px;display:flex;align-items:center;justify-content:space-between;height:100%;position:relative;">
      <a href="/" style="display:flex;align-items:center;gap:10px;font-weight:700;font-size:1.05rem;">
        ${LOGO_SVG}
        <span style="letter-spacing:-0.02em;"><span style="color:#e8e8ed;">Verified</span><span style="color:#00d4ff;">State</span></span>
      </a>
      <button type="button" id="site-nav-toggle" class="nav-hamburger" aria-expanded="false" aria-controls="site-nav-menu" style="background:none;border:1px solid var(--border);color:var(--text-secondary);padding:6px 10px;border-radius:6px;cursor:pointer;font-size:1.1rem;">&#9776;</button>
      <div id="site-nav-menu" class="nav-links">
        ${loggedOutLinks}
        ${loggedInLinks}
      </div>
    </div>
  </nav>
  <script>
  (function(){
    var menu = document.getElementById('site-nav-menu');
    var btn = document.getElementById('site-nav-toggle');
    if (menu && btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = !menu.classList.contains('show');
        menu.classList.toggle('show', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      menu.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () { menu.classList.remove('show'); btn.setAttribute('aria-expanded','false'); });
      });
    }
    // Cookie-based login detection for pages rendered without server-side auth
    var lo = document.getElementById('nav-logged-out');
    var li = document.getElementById('nav-logged-in');
    var loginMatch = document.cookie.match(/vs_logged_in=([^;]+)/);
    if (lo && li && loginMatch) {
      lo.style.display = 'none';
      li.style.display = 'contents';
      var navAvBtn = document.getElementById('nav-avatar');
      if (navAvBtn && loginMatch[1] !== '1') navAvBtn.textContent = decodeURIComponent(loginMatch[1]);
    }
    // Avatar dropdown toggle
    var avatar = document.getElementById('nav-avatar');
    var dropdown = document.getElementById('nav-dropdown');
    if (avatar && dropdown) {
      avatar.addEventListener('click', function(e) {
        e.stopPropagation();
        dropdown.style.display = dropdown.style.display === 'block' ? 'none' : 'block';
      });
      document.addEventListener('click', function(e) {
        if (!avatar.contains(e.target) && !dropdown.contains(e.target)) dropdown.style.display = 'none';
      });
    }
  })();
  </script>`;
}

export const FOOTER = `
<footer style="border-top:1px solid var(--border);padding:60px 0 40px;">
  <div class="container">
    <div class="footer-grid" style="display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:40px;">
      <div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          ${LOGO_SVG_SM}
          <span style="font-size:1rem;font-weight:700;letter-spacing:-0.02em;"><span style="color:#e8e8ed;">Verified</span><span style="color:#00d4ff;">State</span></span>
        </div>
        <p style="font-size:0.82rem;color:var(--text-muted);line-height:1.6;">Connect your AI tools once.<br>They share memory automatically.</p>
        <p style="margin-top:16px;font-size:0.82rem;color:var(--text-muted);">&copy; 2026 VerifiedState &middot; <a href="mailto:support@verifiedstate.ai" style="color:var(--text-muted)">support@verifiedstate.ai</a></p>
      </div>
      <div>
        <h4 style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;color:var(--text-muted);margin-bottom:14px;font-weight:600;">Product</h4>
        <a href="/docs" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Docs</a>
        <a href="/pricing" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Pricing</a>
        <a href="/dashboard" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Dashboard</a>
        <a href="/proof-meter" style="display:block;font-size:0.82rem;color:var(--cyan);padding:3px 0;">Proof Meter</a>
        <a href="/how-it-works" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">How It Works</a>
      </div>
      <div>
        <h4 style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;color:var(--text-muted);margin-bottom:14px;font-weight:600;">Integrations</h4>
        <a href="/integrations/mcp" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">MCP</a>
        <a href="/integrations/langchain" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">LangChain</a>
        <a href="/integrations/obsidian" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Obsidian</a>
        <a href="/integrations/claude-code" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Claude Code</a>
        <a href="/integrations/cursor" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Cursor</a>
        <a href="/integrations" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">All Integrations &rarr;</a>
      </div>
      <div>
        <h4 style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;color:var(--text-muted);margin-bottom:14px;font-weight:600;">Use Cases</h4>
        <a href="/use-cases/coding-agents" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Coding Agents</a>
        <a href="/use-cases/customer-support" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Customer Support</a>
        <a href="/use-cases/multi-agent-systems" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Multi-Agent</a>
        <a href="/teams" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">Teams</a>
        <a href="/use-cases" style="display:block;font-size:0.82rem;color:var(--text-secondary);padding:3px 0;">All Use Cases &rarr;</a>
      </div>
    </div>
    <div style="margin-top:40px;padding-top:20px;border-top:1px solid var(--border);font-size:0.75rem;color:var(--text-muted);">
      <a href="https://github.com/verifiedstate" style="color:var(--text-muted)">GitHub</a> &middot;
      <a href="https://npmjs.com/org/verifiedstate" style="color:var(--text-muted)">npm</a> &middot;
      <a href="https://x.com/vanbui" style="color:var(--text-muted)">X</a>
    </div>
  </div>
</footer>`;

// ---------------------------------------------------------------------------
// Visual Demo CSS + JS (shared across all pages with animated demos)
// ---------------------------------------------------------------------------

export const DEMO_CSS = `
.demo-wrapper {
  display: grid;
  gap: 16px;
  max-width: 900px;
  margin: 0 auto;
}
.demo-wrapper.two-panel { grid-template-columns: 1fr 1fr; }
.demo-wrapper.three-panel { grid-template-columns: 1fr 1fr 1fr; }

.demo-container {
  background: var(--bg-code, #0a0a0e);
  border: 1px solid var(--border, #1a1a24);
  border-radius: 12px;
  overflow: hidden;
}
.demo-titlebar {
  padding: 10px 14px;
  background: var(--bg-card, #111116);
  border-bottom: 1px solid var(--border, #1a1a24);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.75rem;
  font-weight: 600;
}
.demo-dots { font-size: 0.5rem; color: var(--text-muted, #55556a); letter-spacing: 3px; }
.demo-app-name { color: var(--text-secondary, #8a8a9a); }
.demo-content {
  padding: 16px;
  font-family: var(--mono, 'JetBrains Mono', monospace);
  font-size: 0.75rem;
  line-height: 1.8;
}
.demo-line {
  opacity: 0;
  transform: translateY(6px);
  animation: demoFadeIn 0.5s ease forwards;
}
.demo-line.prompt { color: var(--text, #e8e8ed); }
.demo-line.response { color: var(--text-secondary, #8a8a9a); }
.demo-line.verified { color: #22c55e; font-size: 0.7rem; }
.demo-line.loading { color: #00d4ff; font-size: 0.7rem; }
.demo-line.conflict { color: #ffd700; font-size: 0.7rem; }
.demo-line.receipt-ref { color: #00d4ff; font-size: 0.68rem; opacity: 0.7; }
.demo-line.dimmed { color: var(--text-muted, #55556a); }
.demo-line.red-tint { color: #f04444; font-size: 0.7rem; }
.demo-line.cyan-tint { color: #00d4ff; }
.demo-container.red-tint { border-color: rgba(240,68,68,0.25); }
.demo-container.red-tint .demo-titlebar { background: rgba(240,68,68,0.06); }
.demo-container.cyan-tint { border-color: rgba(0,212,255,0.25); }
.demo-container.cyan-tint .demo-titlebar { background: rgba(0,212,255,0.06); }

@keyframes demoFadeIn {
  to { opacity: 1; transform: translateY(0); }
}

/* Pause animation until in view */
.demo-wrapper.paused .demo-line { animation-play-state: paused; }

.demo-caption {
  text-align: center;
  font-size: 0.82rem;
  color: var(--text-secondary, #8a8a9a);
  font-weight: 600;
  margin: 16px 0;
}

@media (max-width: 700px) {
  .demo-wrapper.two-panel,
  .demo-wrapper.three-panel { grid-template-columns: 1fr; }
}
`;

export const DEMO_SCRIPT = `
<script>
document.querySelectorAll('.demo-wrapper').forEach(function(wrapper) {
  wrapper.classList.add('paused');
  var obs = new IntersectionObserver(function(entries) {
    if (entries[0].isIntersecting) {
      wrapper.classList.remove('paused');
      obs.unobserve(wrapper);
    }
  }, { threshold: 0.3 });
  obs.observe(wrapper);
});
</script>`;

export const REVEAL_SCRIPT = `
<script>
const observer = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target); }});
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
</script>`;

export const CTA_BLOCK = `
<section style="text-align:center;padding:var(--section-py) 0;">
  <div class="container">
    <h2 style="font-size:clamp(1.5rem,3vw,2.2rem);font-weight:700;margin-bottom:14px;" class="reveal">Start building with verified memory.</h2>
    <p style="color:var(--text-secondary);margin-bottom:28px;" class="reveal">Free: 50,000 assertions/month. No credit card. No trial expiration.</p>
    <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;" class="reveal">
      <a href="/keys" style="background:var(--green);color:#fff;padding:12px 28px;border-radius:10px;font-size:0.9rem;font-weight:600;">Get Free API Key</a>
      <a href="/docs" style="padding:12px 28px;border-radius:10px;font-size:0.9rem;font-weight:500;border:1px solid var(--border);color:var(--text);">Read the Docs</a>
      <a href="https://github.com/verifiedstate" style="padding:12px 28px;border-radius:10px;font-size:0.9rem;font-weight:500;border:1px solid var(--border);color:var(--text);">GitHub &rarr;</a>
    </div>
  </div>
</section>`;
