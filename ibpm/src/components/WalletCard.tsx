import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useChainWallet } from "@/contexts/ChainWalletContext";
import { Card, CardContent, CardHeader, CardTitle, Button, Badge } from "@/components/ui";
import { formatChainGies, CLUSTER } from "@/lib/solana";

export function WalletCard() {
  const { user } = useAuth();
  const chain = useChainWallet();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [linking, setLinking] = useState(false);

  const address = chain.publicKey?.toBase58();
  const linkedAddress = user?.walletAddress;
  const linkedHere = !!address && linkedAddress === address;

  const link = async () => {
    setError("");
    setLinking(true);
    try {
      await chain.linkToCampus(localStorage.getItem("ibpm_token") || "");
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    } catch (err: any) {
      setError(err.message || "Wallet link failed.");
    } finally {
      setLinking(false);
    }
  };

  if (!chain.enabled) {
    return (
      <Card>
        <CardHeader><CardTitle>Solana Wallet</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Wallet connection is not configured. Set <code className="font-mono">VITE_PRIVY_APP_ID</code> for the frontend build.
          </p>
        </CardContent>
      </Card>
    );
  }

  const id = chain.identity;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Solana Wallet</CardTitle>
        <Badge variant="outline" className="capitalize">{CLUSTER}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {!address ? (
          <>
            <p className="text-sm text-muted-foreground">
              Connect an existing Solana wallet or create one with your email. Connecting does not enroll you or grant GIES.
            </p>
            <Button className="w-full" disabled={!chain.ready} onClick={() => chain.connect(user?.email)}>Connect Wallet</Button>
          </>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Address</dt>
              <dd className="col-span-2 font-mono break-all">{address}</dd>
              <dt className="text-muted-foreground">Campus link</dt>
              <dd className="col-span-2">
                {linkedHere ? <Badge variant="success">Linked</Badge>
                  : linkedAddress ? <span className="text-amber-500">Your account is linked to a different wallet ({linkedAddress.slice(0, 4)}…{linkedAddress.slice(-4)}).</span>
                  : <span className="text-muted-foreground">Not linked</span>}
              </dd>
              <dt className="text-muted-foreground">On-chain role</dt>
              <dd className="col-span-2">
                {chain.identityLoading ? "Reading chain…" : id ? (
                  <span className="flex flex-wrap gap-2 items-center">
                    <Badge variant={id.role === "observer" ? "outline" : "success"} className="capitalize">{id.role}</Badge>
                    {id.role !== "observer" && !id.active && <Badge variant="warning">Inactive · exits only</Badge>}
                    {id.isCommittee && <Badge variant="default">Committee</Badge>}
                    {id.paused && <Badge variant="error">Program paused</Badge>}
                  </span>
                ) : "Unavailable"}
              </dd>
              {id && <>
                <dt className="text-muted-foreground">Personal GIES</dt>
                <dd className="col-span-2 font-mono">{formatChainGies(id.personalGies, 6)}</dd>
                {id.role === "maker" && <>
                  <dt className="text-muted-foreground">Maker capital</dt>
                  <dd className="col-span-2 font-mono">{formatChainGies(id.makerDesk, 6)}</dd>
                </>}
                <dt className="text-muted-foreground">SOL (fees)</dt>
                <dd className="col-span-2 font-mono">{(id.solLamports / 1e9).toFixed(4)} SOL</dd>
              </>}
            </dl>
            {id?.layoutMismatch ? (
              <p className="text-sm text-destructive">The program on this cluster is a different revision than this app's IDL. The committee must deploy the matching build before trading works.</p>
            ) : id && !id.configFound && (
              <p className="text-sm text-amber-500">The program config was not found on this cluster. The program may not be deployed or initialized here.</p>
            )}
            {id?.role === "observer" && linkedHere && (
              <p className="text-sm text-muted-foreground">Linked. A committee member must enroll this wallet and grant your starting balance before you can trade.</p>
            )}
            {id && id.solLamports === 0 && (
              <p className="text-sm text-amber-500">This wallet has no SOL. Transactions need a small amount of SOL for fees.</p>
            )}
            <div className="flex gap-3">
              {!linkedHere && !linkedAddress && (
                <Button className="flex-1" isLoading={linking} onClick={link}>Link to Campus Account</Button>
              )}
              <Button variant="outline" className="flex-1" onClick={chain.refresh}>Refresh</Button>
              <Button variant="ghost" className="flex-1" onClick={() => chain.disconnect()}>Disconnect</Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
