export const REPO_URL = "https://github.com/DrApkFile/Alkawari";
export const HOME_HREF = "/";
export const APP_HREF = "/app";
export const PROOF_HREF = "/proof";
export const DOCS_HREF = `${REPO_URL}/tree/master/docs`;
export const README_HREF = `${REPO_URL}#readme`;

export interface NavLink {
  readonly label: string;
  readonly href: string;
}

export interface NavItem extends NavLink {
  readonly menu: readonly NavLink[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Goals and bills", href: "/goals", menu: [] },
  { label: "How it works", href: `${REPO_URL}#how-it-works`, menu: [] },
  {
    label: "Proof",
    href: PROOF_HREF,
    menu: [
      { label: "Live runs", href: PROOF_HREF },
      { label: "Benchmark", href: `${REPO_URL}/tree/master/evidence/benchmark` },
      { label: "Rigour", href: `${REPO_URL}/tree/master/evidence/rigour` },
    ],
  },
  { label: "Try to break it", href: "/break", menu: [] },
  {
    label: "Status",
    href: "/status",
    menu: [
      { label: "Live status", href: "/status" },
      { label: "Limits", href: `${REPO_URL}/blob/master/LIMITS.md` },
    ],
  },
];

export const OLD_APP_ANCHORS: readonly string[] = [
  "#write-title",
  "#sentence",
  "#summary-title",
  "#refusal-title",
  "#preflight-title",
  "#rules-title",
  "#telegram-title",
  "#book-title",
  "#demo-contacts-title",
];
