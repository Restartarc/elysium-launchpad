import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPublicClient, createWalletClient, custom, http, numberToHex, type Address, type EIP1193Provider, type WalletClient } from "viem";
import { CHAIN, RPC_URL } from "./config";

export const publicClient = createPublicClient({ chain: CHAIN, transport: http(RPC_URL, { batch: true }) });

export interface WalletInfo { uuid: string; name: string; icon: string; rdns: string; provider: EIP1193Provider }

/** Local development only (chain 31337): anvil's unlocked test accounts sign through the RPC itself,
 *  so flows can be exercised in a browser without an extension. Never offered on Elysium. */
const LOCAL_ACCOUNTS = [
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
] as Address[];
function localProvider(account: Address): EIP1193Provider {
  return {
    request: async ({ method, params }: { method: string; params?: unknown[] }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return [account];
      if (method === "eth_chainId") return numberToHex(CHAIN.id);
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
      const r = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await r.json();
      if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data });
      return j.result;
    },
    on: () => {}, removeListener: () => {},
  } as unknown as EIP1193Provider;
}
const LOCAL_ICON = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#16171a"/><path d="M6 9h12M6 15h12" stroke="#97fce3" stroke-width="2.4" stroke-linecap="round"/></svg>');

interface Ctx {
  wallets: WalletInfo[];
  address?: Address;
  chainId?: number;
  wallet?: WalletInfo;
  client?: WalletClient;
  connecting: boolean;
  error?: string;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  connect: (w: WalletInfo) => Promise<void>;
  disconnect: () => void;
  ensureChain: () => Promise<void>;
}
const WalletCtx = createContext<Ctx | null>(null);
export const useWallet = () => useContext(WalletCtx)!;

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [wallet, setWallet] = useState<WalletInfo>();
  const [address, setAddress] = useState<Address>();
  const [chainId, setChainId] = useState<number>();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);

  // EIP-6963: every installed wallet announces itself
  useEffect(() => {
    const found = new Map<string, WalletInfo>();
    if (CHAIN.id === 31337) {
      LOCAL_ACCOUNTS.forEach((a, i) => found.set(`local-${i}`, { uuid: `local-${i}`, name: `Local test account ${i + 1}`, icon: LOCAL_ICON, rdns: `local.anvil.${i + 1}`, provider: localProvider(a) }));
    }
    const onAnnounce = (e: Event) => {
      const { info, provider } = (e as CustomEvent).detail;
      found.set(info.uuid, { ...info, provider });
      setWallets([...found.values()]);
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const t = window.setTimeout(() => {
      const legacy = (window as unknown as { ethereum?: EIP1193Provider }).ethereum;
      if (legacy && ![...found.values()].some((w) => w.provider === legacy)) {
        found.set("injected", { uuid: "injected", name: "Browser wallet", icon: LOCAL_ICON, rdns: "injected", provider: legacy });
      }
      setWallets([...found.values()]);
    }, 400);
    setWallets([...found.values()]);
    return () => { window.removeEventListener("eip6963:announceProvider", onAnnounce); window.clearTimeout(t); };
  }, []);

  const connect = useCallback(async (w: WalletInfo) => {
    setConnecting(true); setError(undefined);
    try {
      const accounts = (await w.provider.request({ method: "eth_requestAccounts" })) as Address[];
      const cid = Number(await w.provider.request({ method: "eth_chainId" }));
      setWallet(w); setAddress(accounts[0]); setChainId(cid); setPickerOpen(false);
      try { localStorage.setItem("par.wallet", w.rdns); } catch {}
    } catch (e) {
      setError((e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message);
    } finally { setConnecting(false); }
  }, []);

  // reconnect silently to the last wallet if it is still authorised
  useEffect(() => {
    let last: string | null = null;
    try { last = localStorage.getItem("par.wallet"); } catch {}
    const w = wallets.find((x) => x.rdns === last);
    if (!w || wallet) return;
    w.provider.request({ method: "eth_accounts" }).then((acc) => {
      const a = acc as Address[];
      if (a.length) { setWallet(w); setAddress(a[0]); w.provider.request({ method: "eth_chainId" }).then((c) => setChainId(Number(c))); }
    }).catch(() => {});
  }, [wallets, wallet]);

  useEffect(() => {
    if (!wallet) return;
    const p = wallet.provider as unknown as { on?: (e: string, f: (x: unknown) => void) => void; removeListener?: (e: string, f: (x: unknown) => void) => void };
    const onAcc = (a: unknown) => { const list = a as Address[]; if (!list.length) { setWallet(undefined); setAddress(undefined); } else setAddress(list[0]); };
    const onChain = (c: unknown) => setChainId(Number(c));
    p.on?.("accountsChanged", onAcc); p.on?.("chainChanged", onChain);
    return () => { p.removeListener?.("accountsChanged", onAcc); p.removeListener?.("chainChanged", onChain); };
  }, [wallet]);

  const ensureChain = useCallback(async () => {
    if (!wallet || chainId === CHAIN.id) return;
    try {
      await wallet.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: numberToHex(CHAIN.id) }] });
    } catch (e) {
      if ((e as { code?: number }).code !== 4902) throw e;
      await wallet.provider.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId: numberToHex(CHAIN.id), chainName: CHAIN.name, nativeCurrency: CHAIN.nativeCurrency, rpcUrls: [RPC_URL], blockExplorerUrls: CHAIN.blockExplorers ? [CHAIN.blockExplorers.default.url] : [] }],
      });
    }
    setChainId(CHAIN.id);
  }, [wallet, chainId]);

  const client = useMemo(() => (wallet && address ? createWalletClient({ account: address, chain: CHAIN, transport: custom(wallet.provider) }) : undefined), [wallet, address]);

  const value: Ctx = {
    wallets, wallet, address, chainId, client, connecting, error, pickerOpen,
    openPicker: () => setPickerOpen(true), closePicker: () => setPickerOpen(false),
    connect, ensureChain,
    disconnect: () => { setWallet(undefined); setAddress(undefined); try { localStorage.removeItem("par.wallet"); } catch {} },
  };
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}
