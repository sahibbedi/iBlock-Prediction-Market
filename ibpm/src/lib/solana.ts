import { Connection, PublicKey } from "@solana/web3.js";
import { addresses, createReadProgram, formatGies as formatUnits } from "@workspace/solana-client";

// Cluster settings are build-time env so the frontend, deployed binary and IDL stay aligned.
export const RPC_URL = import.meta.env.VITE_SOLANA_RPC_URL || "https://api.devnet.solana.com";
export const CLUSTER = (import.meta.env.VITE_SOLANA_CLUSTER || "devnet") as "devnet" | "testnet" | "mainnet" | "localnet";
export const PRIVY_APP_ID: string | undefined = import.meta.env.VITE_PRIVY_APP_ID || undefined;
export const PRIVY_CHAIN = `solana:${CLUSTER === "localnet" ? "devnet" : CLUSTER}` as const;

export const connection = new Connection(RPC_URL, "confirmed");
const readProgram = createReadProgram(connection);
const a = addresses();

export function formatChainGies(units: bigint | null | undefined, digits = 2) {
  if (units == null) return "0 GIES";
  const [whole, fraction] = formatUnits(units).split(".");
  return `${BigInt(whole).toLocaleString()}${digits ? "." + fraction.slice(0, digits) : ""} GIES`;
}

export type ChainRole = "observer" | "trader" | "maker";

/** Membership comes from the chain, never from the database role. No enrollment account = observer. */
export async function readIdentity(wallet: PublicKey) {
  // A decode failure means the deployed program is a different revision than this IDL.
  let layoutMismatch = false;
  const decodeOrFlag = <T,>(read: Promise<T>) => read.catch(err => {
    if (err instanceof RangeError || /decode|offset/i.test(err?.message)) { layoutMismatch = true; return null; }
    throw err;
  });
  const [membership, config, sol, personal, desk] = await Promise.all([
    decodeOrFlag(readProgram.account.user.fetchNullable(a.user(wallet))),
    decodeOrFlag(readProgram.account.config.fetchNullable(a.config)),
    connection.getBalance(wallet),
    tokenBalance(a.ata(wallet)),
    tokenBalance(a.desk(wallet)),
  ]);
  const members = config ? config.members.slice(0, config.memberCount) : [];
  const role: ChainRole = !membership ? "observer" : membership.kind === 1 ? "maker" : "trader";
  return {
    role,
    active: membership?.active ?? false,
    isCommittee: members.some(m => m.equals(wallet)),
    paused: config?.paused ?? false,
    configFound: !!config,
    layoutMismatch,
    solLamports: sol,
    personalGies: personal,
    makerDesk: desk,
  };
}
export type ChainIdentity = Awaited<ReturnType<typeof readIdentity>>;

async function tokenBalance(account: PublicKey): Promise<bigint> {
  try {
    return BigInt((await connection.getTokenAccountBalance(account, "confirmed")).value.amount);
  } catch {
    return 0n; // Missing account means nothing granted yet.
  }
}
