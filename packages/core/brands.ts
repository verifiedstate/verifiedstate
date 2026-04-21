// Proof Meter meter icon SVG (inline, gold + green check)
const PM_LOGO_SVG = `<svg viewBox="0 0 64 64" width="22" height="22" fill="none" stroke="#FACC15" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 44a22 22 0 1 1 36 0"/><line x1="32" y1="32" x2="42" y2="18"/><circle cx="32" cy="32" r="3" fill="#FACC15" stroke="none"/><path d="M42 50l4 4 9-10" stroke="#4ade80" stroke-width="3.5"/></svg>`;

// VerifiedState asterisk icon SVG (inline, cyan)
const VS_LOGO_SVG = `<svg viewBox="0 0 32 32" width="22" height="22" xmlns="http://www.w3.org/2000/svg"><circle cx="16" cy="16" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="3" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="3" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="9.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="27.26" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="27.26" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="16" y2="29" stroke="#00d4ff" stroke-width="1.5"/><circle cx="16" cy="29" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="22.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="22.5" r="2" fill="#00d4ff"/><line x1="16" y1="16" x2="4.74" y2="9.5" stroke="#00d4ff" stroke-width="1.5"/><circle cx="4.74" cy="9.5" r="2" fill="#00d4ff"/></svg>`;

const PM_FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="%23F5C518" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 44a22 22 0 1 1 36 0"/><line x1="32" y1="32" x2="42" y2="18"/><circle cx="32" cy="32" r="3" fill="%23F5C518" stroke="none"/><path d="M42 50l4 4 9-10" stroke="%234ade80" stroke-width="3.5"/></svg>')}`;

const VS_FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="%23080808"/><circle cx="16" cy="16" r="2" fill="%2300d4ff"/><line x1="16" y1="16" x2="16" y2="4" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="16" cy="4" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="26.4" y2="10" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="26.4" cy="10" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="26.4" y2="22" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="26.4" cy="22" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="16" y2="28" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="16" cy="28" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="5.6" y2="22" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="5.6" cy="22" r="1.8" fill="%2300d4ff"/><line x1="16" y1="16" x2="5.6" y2="10" stroke="%2300d4ff" stroke-width="1.5"/><circle cx="5.6" cy="10" r="1.8" fill="%2300d4ff"/></svg>')}`;

export const brands = {
  proofmeter: {
    name: "Proof Meter",
    wordmark: "Proof Meter",
    logoSvg: PM_LOGO_SVG,
    faviconUri: PM_FAVICON,
    supportEmail: "support@proofmeter.com",
    marketingUrl: "https://proofmeter.com",
    tagline: "Cryptographic receipts for AI systems.",
    patent: "Protected under US Provisional Patent 63/815,284",
    footerAttribution: { text: "Built on the open-source VerifiedState substrate \u2192", href: "https://verifiedstate.ai" },
    colors: {
      primary: "#FACC15",
      primaryHover: "#EAB308",
      primaryText: "#000000",
      accent: "#22C55E",
      background: "#0A0A0A",
      surface: "#141414",
      border: "rgba(250, 204, 21, 0.2)",
    },
    features: {
      receipts: true, apiKeys: true, usage: true, billing: true,
      auditExport: true, scittExport: true, docs: true,
      memory: false, stewards: false, queryPlayground: false,
      handoffCards: false, mindVisualization: false,
    },
    hideFooterNav: true,
  },
  verifiedstate: {
    name: "VerifiedState",
    wordmark: "VerifiedState",
    logoSvg: VS_LOGO_SVG,
    faviconUri: VS_FAVICON,
    supportEmail: "support@verifiedstate.ai",
    marketingUrl: "https://verifiedstate.ai",
    tagline: "Connect your AI tools once. They share memory automatically.",
    patent: "",
    footerAttribution: null,
    colors: {
      primary: "#1EA9A4",
      primaryHover: "#17928D",
      primaryText: "#FFFFFF",
      accent: "#22C55E",
      background: "#0A0A0A",
      surface: "#141414",
      border: "rgba(30, 169, 164, 0.2)",
    },
    features: {
      receipts: true, apiKeys: true, usage: true, billing: true,
      auditExport: true, scittExport: true, docs: true,
      memory: true, stewards: true, queryPlayground: true,
      handoffCards: true, mindVisualization: true,
    },
    hideFooterNav: false,
  },
} as const;

export type BrandKey = keyof typeof brands;
export type Brand = typeof brands[BrandKey];
