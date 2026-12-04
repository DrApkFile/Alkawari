import { expect, test, type Page } from "@playwright/test";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SECOND = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const ICON = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnLz4=";

const ANNOUNCED_WALLET = `
  (() => {
    const handlers = {};
    let chainId = "0x14a34";
    window.__calls = [];
    window.__emit = (event, value) => { for (const handler of handlers[event] || []) handler(value); };
    const provider = {
      request: async ({ method, params }) => {
        window.__calls.push(method);
        if (method === "eth_requestAccounts" || method === "eth_accounts") return ["${OWNER}"];
        if (method === "eth_chainId") return chainId;
        if (method === "wallet_switchEthereumChain") {
          chainId = params[0].chainId;
          window.__emit("chainChanged", chainId);
          return null;
        }
        throw Object.assign(new Error("Method not supported"), { code: 4200 });
      },
      on: (event, handler) => { (handlers[event] = handlers[event] || []).push(handler); },
      removeListener: (event, handler) => { handlers[event] = (handlers[event] || []).filter((other) => other !== handler); },
    };
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
      detail: Object.freeze({ info: { uuid: "e2e-wallet", name: "Testwallet", icon: "${ICON}", rdns: "dev.alkawari.testwallet" }, provider }),
    }));
    window.addEventListener("eip6963:requestProvider", announce);
  })();
`;

const calls = (page: Page) => page.evaluate(() => Reflect.get(window, "__calls") as string[]);
const emit = (page: Page, event: string, value: unknown) => page.evaluate(([name, payload]) => { (Reflect.get(window, "__emit") as (e: unknown, v: unknown) => void)(name, payload); }, [event, value] as const);

async function connect(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a wallet" });
  await expect(dialog.getByRole("button", { name: "Testwallet" }).locator("img")).toHaveAttribute("src", ICON);
  await dialog.getByRole("button", { name: "Testwallet" }).click();
  await expect(dialog).toHaveCount(0);
}

test("wallet at 390 px: connect from the sidebar drawer, follow an account switch and an unsupported chain live, switch network, then disconnect for real", async ({ page }) => {
  await page.addInitScript(ANNOUNCED_WALLET);
  await page.goto("/app");
  await connect(page);
  const region = page.getByRole("region", { name: "Wallet" });
  await expect(region.getByRole("button", { name: `Wallet ${OWNER}, Base Sepolia` })).toBeVisible();
  const pill = page.getByRole("button", { name: /^Wallet 0x/ });
  await expect(pill).toHaveAttribute("aria-label", `Wallet ${OWNER}, Base Sepolia`);
  await expect(page.getByTestId("wallet-short")).toHaveText("0x2B40…f234");

  await emit(page, "accountsChanged", [SECOND.toLowerCase()]);
  await expect(region.getByRole("button", { name: new RegExp(`^Wallet ${SECOND}`) })).toBeVisible();
  await expect(region.getByRole("button", { name: new RegExp(`^Wallet ${OWNER}`) })).toHaveCount(0);

  await emit(page, "chainChanged", "0x1");
  await expect(page.getByTestId("chain-badge")).toHaveText("Wrong network");
  await expect(page.getByTestId("chain-badge")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await pill.click();
  await page.getByRole("menuitem", { name: "Unichain Sepolia" }).click();
  await expect(pill).toHaveAttribute("aria-label", `Wallet ${SECOND}, Unichain Sepolia`);

  await pill.click();
  await expect(page.getByRole("menuitem", { name: "View on explorer" })).toHaveAttribute("href", `https://sepolia.uniscan.xyz/address/${SECOND}`);
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
  await expect(region.getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await expect(region.getByRole("button", { name: new RegExp(`^Wallet ${SECOND}`) })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: /wallet/i })).toHaveCount(0);
  expect(await calls(page)).toContain("wallet_revokePermissions");
  expect(await page.evaluate(() => localStorage.getItem("alkawari.wallet.v1"))).toBeNull();

  await emit(page, "accountsChanged", [OWNER]);
  await expect(region.getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" })).toBeVisible();
  expect(await calls(page)).toEqual([]);
});

test("a remembered wallet reconnects on the next page without a prompt", async ({ page }) => {
  await page.addInitScript(ANNOUNCED_WALLET);
  await page.goto("/app");
  await connect(page);
  await page.goto("/proof");
  await expect(page.getByRole("button", { name: `Wallet ${OWNER}, Base Sepolia` })).toBeVisible();
  expect(await calls(page)).not.toContain("eth_requestAccounts");
  expect(await calls(page)).toContain("eth_accounts");
});

test("no wallet installed: the modal says so and links to a wallet list", async ({ page }) => {
  await page.goto("/proof");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Connect wallet" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a wallet" });
  await expect(dialog.getByText("No wallet found in this browser.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Find a wallet" })).toHaveAttribute("href", "https://ethereum.org/en/wallets/find-wallet/");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
