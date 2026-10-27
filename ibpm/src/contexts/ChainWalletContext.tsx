import React, { createContext, useCallback, useContext, useMemo } from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { toSolanaWalletConnectors, useSignMessage, useWallets } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import { PublicKey } from "@solana/web3.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { linkCampusWallet } from "@workspace/solana-client";
import { PRIVY_APP_ID, PRIVY_CHAIN, RPC_URL, readIdentity, type ChainIdentity } from "@/lib/solana";

type Runtime = { backend: "database" | "solana"; solanaProgramId: string };

interface ChainWalletContextType {
  /** False when VITE_PRIVY_APP_ID is not configured. */
  enabled: boolean;
  ready: boolean;
  runtime: Runtime | undefined;
  publicKey: PublicKey | null;
  identity: ChainIdentity | undefined;
  identityLoading: boolean;
  connect: (email?: string) => void;
  disconnect: () => Promise<void>;
  linkToCampus: (token: string) => Promise<string>;
  refresh: () => void;
}

const disabled: ChainWalletContextType = {
  enabled: false, ready: true, runtime: undefined, publicKey: null, identity: undefined, identityLoading: false,
  connect: () => {}, disconnect: async () => {},
  linkToCampus: async () => { throw new Error("Wallet connection is not configured"); },
  refresh: () => {},
};

const ChainWalletContext = createContext<ChainWalletContextType>(disabled);

function useRuntime() {
  return useQuery({
    queryKey: ["/api/runtime"],
    queryFn: async () => (await fetch("/api/runtime")).json() as Promise<Runtime>,
    staleTime: Infinity,
  }).data;
}

export function ChainWalletProvider({ children }: { children: React.ReactNode }) {
  const runtime = useRuntime();
  if (!PRIVY_APP_ID) {
    return <ChainWalletContext.Provider value={{ ...disabled, runtime }}>{children}</ChainWalletContext.Provider>;
  }
  const wsUrl = RPC_URL.replace(/^http/, "ws");
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        loginMethods: ["email", "wallet"],
        appearance: { walletChainType: "solana-only", theme: "dark" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" }, ethereum: { createOnLogin: "off" } },
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
        solana: { rpcs: { [PRIVY_CHAIN]: { rpc: createSolanaRpc(RPC_URL) as any, rpcSubscriptions: createSolanaRpcSubscriptions(wsUrl) } } },
      }}
    >
      <PrivyWallet runtime={runtime}>{children}</PrivyWallet>
    </PrivyProvider>
  );
}

function PrivyWallet({ runtime, children }: { runtime: Runtime | undefined; children: React.ReactNode }) {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const { signMessage } = useSignMessage();
  const queryClient = useQueryClient();

  const wallet = authenticated ? wallets[0] : undefined;
  const publicKey = useMemo(() => (wallet ? new PublicKey(wallet.address) : null), [wallet?.address]);

  const identityQuery = useQuery({
    queryKey: ["chain", "identity", publicKey?.toBase58()],
    queryFn: () => readIdentity(publicKey!),
    enabled: !!publicKey,
  });

  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ["chain"] }), [queryClient]);

  const value: ChainWalletContextType = {
    enabled: true,
    ready: ready && walletsReady,
    runtime,
    publicKey,
    identity: identityQuery.data,
    identityLoading: identityQuery.isLoading,
    connect: email => login(email ? { prefill: { type: "email", value: email } } : undefined),
    disconnect: logout,
    linkToCampus: async token => {
      if (!wallet || !publicKey) throw new Error("Connect a wallet first");
      const result = await linkCampusWallet(token, publicKey, async message => (await signMessage({ message, wallet })).signature);
      return result.walletAddress;
    },
    refresh,
  };
  return <ChainWalletContext.Provider value={value}>{children}</ChainWalletContext.Provider>;
}

export const useChainWallet = () => useContext(ChainWalletContext);
