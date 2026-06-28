import { FormEvent, useEffect, useRef, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { createClient } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";
import type { TransactionHash } from "genlayer-js/types";
import { AlertCircle, BookOpenCheck, ExternalLink, FileCheck2, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { WalletConnect } from "@/components/wallet-connect";

const CONTRACT_ADDRESS = (import.meta.env.VITE_GENLAYER_CONTRACT_ADDRESS ??
  "0x9606A7640f93E1Df3169D6f90965aB9ED926892A") as `0x${string}`;
const EXPLORER = "https://explorer-bradbury.genlayer.com";
type Category = "PERMISSIVE" | "COPYLEFT" | "OTHER" | "UNCLEAR";
type Scan = { repository: string; license_url: string; category_code: number; category: Category; license_name: string; reasoning: string; requester: string; scan_count: number };
const EMPTY: Scan = { repository: "", license_url: "", category_code: 4, category: "UNCLEAR", license_name: "Unknown", reasoning: "No license has been finalized yet.", requester: "", scan_count: 0 };

function normalize(value: unknown): Scan {
  const raw = typeof value === "string" ? JSON.parse(value) : value;
  const v = raw as Partial<Record<keyof Scan, unknown>>;
  const category = ["PERMISSIVE", "COPYLEFT", "OTHER", "UNCLEAR"].includes(String(v.category)) ? String(v.category) as Category : "UNCLEAR";
  return { repository: String(v.repository ?? ""), license_url: String(v.license_url ?? ""), category_code: Number(v.category_code ?? 4), category, license_name: String(v.license_name ?? "Unknown"), reasoning: String(v.reasoning ?? ""), requester: String(v.requester ?? ""), scan_count: Number(v.scan_count ?? 0) };
}
function provider() { return (window as Window & { ethereum?: unknown }).ethereum; }

export default function Home() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const [repository, setRepository] = useState("facebook/react");
  const [licenseUrl, setLicenseUrl] = useState("https://raw.githubusercontent.com/facebook/react/main/LICENSE");
  const [latest, setLatest] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState("NOT SUBMITTED");
  const [txResult, setTxResult] = useState("-");
  const pollRef = useRef<number | null>(null);
  const configured = /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);

  const readLatest = async () => {
    if (!configured) return;
    try { const client = createClient({ chain: testnetBradbury }); setLatest(normalize(await client.readContract({ address: CONTRACT_ADDRESS, functionName: "get_latest_scan", args: [] }))); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not read finalized state."); }
  };
  useEffect(() => { void readLatest(); }, []);
  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);

  const monitor = (hash: TransactionHash) => {
    const client = createClient({ chain: testnetBradbury });
    const poll = async () => {
      try {
        const tx = await client.getTransaction({ hash });
        setTxStatus(String(tx.statusName ?? tx.status ?? "PENDING")); setTxResult(String(tx.resultName ?? "IDLE"));
        if (tx.statusName === "ACCEPTED" || tx.statusName === "FINALIZED") await readLatest();
        if (["FINALIZED", "CANCELED", "UNDETERMINED", "VALIDATORS_TIMEOUT", "LEADER_TIMEOUT"].includes(String(tx.statusName))) {
          if (pollRef.current) window.clearInterval(pollRef.current); pollRef.current = null; setBusy(false);
        }
      } catch (e) { setError(e instanceof Error ? e.message : "Could not refresh transaction status."); }
    };
    void poll(); pollRef.current = window.setInterval(() => void poll(), 5000);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isConnected || !address) return setError("Connect your wallet first.");
    if (!configured) return setError("Deploy the new contract and configure its address first.");
    if (!provider()) return setError("A browser wallet provider is required.");
    setBusy(true); setError(null); setTxHash(null); setTxStatus("SUBMITTING"); setTxResult("-");
    try {
      if (chainId !== 4221) await switchChainAsync({ chainId: 4221 });
      const client = createClient({ chain: testnetBradbury, account: address, provider: provider() });
      const hash = await client.writeContract({ address: CONTRACT_ADDRESS, functionName: "scan_license", args: [repository.trim(), licenseUrl.trim()], value: 0n }) as TransactionHash;
      setTxHash(hash); setTxStatus("PENDING"); monitor(hash);
    } catch (e) { setError(e instanceof Error ? e.message : "Transaction failed."); setTxStatus("FAILED TO SUBMIT"); setBusy(false); }
  };

  const tone = latest.category === "PERMISSIVE" ? "text-sky-300" : latest.category === "COPYLEFT" ? "text-fuchsia-300" : latest.category === "OTHER" ? "text-violet-300" : "text-amber-200";
  return <main className="min-h-dvh bg-[#080b18] text-white">
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="flex items-center justify-between"><div className="flex items-center gap-2 font-black tracking-tight"><BookOpenCheck className="text-sky-300"/> REPORIGHTS ORACLE</div><WalletConnect /></header>
      <section className="grid gap-8 py-12 lg:grid-cols-[1fr_.9fr]">
        <div><p className="mb-4 font-mono text-xs uppercase tracking-[.24em] text-sky-300">Live license text. AI classification. Consensus.</p>
          <h1 className="max-w-3xl text-5xl font-black leading-none md:text-7xl">Know the license <span className="bg-gradient-to-r from-sky-300 to-fuchsia-300 bg-clip-text text-transparent">before you build.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/65">Paste a public raw LICENSE URL. GenLayer validators fetch the current text and finalize its license family.</p>
          <form onSubmit={submit} className="mt-9 space-y-4 rounded-3xl border border-white/10 bg-white/[.05] p-5">
            <label className="block text-sm font-medium">Repository label <span className="text-sky-300">*</span><input required minLength={2} maxLength={160} value={repository} onChange={e => setRepository(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-base outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-300/20" /></label>
            <label className="block text-sm font-medium">Raw LICENSE URL <span className="text-sky-300">*</span><input type="url" required maxLength={500} value={licenseUrl} onChange={e => setLicenseUrl(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-base outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-300/20" /></label>
            <p className="text-sm leading-relaxed text-white/50">Use a public raw text URL, for example raw.githubusercontent.com.</p>
            <button disabled={busy || !isConnected || !configured} className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-300 px-4 font-bold text-[#080b18] transition hover:bg-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-40">{busy ? <><Loader2 className="h-5 w-5 animate-spin"/>Consensus in progress</> : <><ShieldCheck className="h-5 w-5"/>Classify live license</>}</button>
            {!configured && <p className="text-sm text-amber-200">Bradbury contract deployment is required.</p>}
            {error && <div role="alert" className="flex gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100"><AlertCircle className="h-5 w-5 shrink-0"/>{error}</div>}
          </form>
        </div>
        <aside className="rounded-3xl border border-white/10 bg-white/[.05] p-6" aria-label="Latest finalized license scan">
          <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-widest text-white/50">Latest finalized scan</p><p className="mt-1 text-sm text-white/50">#{latest.scan_count}</p></div><button onClick={readLatest} disabled={!configured} aria-label="Refresh finalized result" className="min-h-11 min-w-11 cursor-pointer rounded-xl border border-white/15 p-3 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"><RefreshCw className="h-4 w-4"/></button></div>
          <div className={`my-7 flex items-center gap-3 ${tone}`}><FileCheck2 className="h-10 w-10"/><span className="break-all text-4xl font-black md:text-5xl">{latest.category}</span></div>
          <p className="text-xl font-semibold">{latest.license_name}</p><p className="mt-1 text-sm text-white/45">{latest.repository || "Waiting for the first scan."}</p><p className="mt-4 leading-relaxed text-white/65">{latest.reasoning}</p>
          {latest.license_url && <a href={latest.license_url} target="_blank" rel="noreferrer" className="mt-4 flex min-h-11 items-center gap-2 text-sm text-sky-300">View live license <ExternalLink className="h-4 w-4"/></a>}
          <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-5"><Stat label="Transaction" value={txStatus}/><Stat label="Consensus" value={txResult}/></div>
          {txHash && <a href={`${EXPLORER}/tx/${txHash}`} target="_blank" rel="noreferrer" className="mt-4 block break-all font-mono text-xs text-sky-300">{txHash}</a>}
        </aside>
      </section>
    </div>
  </main>;
}
function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-white/10 bg-black/20 p-3"><p className="text-xs uppercase tracking-wider text-white/45">{label}</p><p className="mt-1 break-words text-sm font-bold">{value}</p></div>; }
