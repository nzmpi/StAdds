import { useEffect, useState } from "react";
import { ZeroHash, isAddress } from "ethers";
import { useScaffoldContractRead } from "~~/hooks/scaffold-eth";
import { LookupResult, findPublicKey, resultFor } from "~~/utils/findPublicKey";

// a slow node must not block the search in transactions
const CONTRACT_WAIT_MS = 5_000;

/**
 * Gets the public key of an address from the contract or, if it's not there, from its transactions
 */
export const usePublicKey = (address: string) => {
  const isValid = isAddress(address);
  const { data, isError, refetch } = useScaffoldContractRead({
    contractName: "StAdds",
    functionName: "getPublicKey",
    args: [isValid ? address : undefined],
  });
  const [lastResult, setLastResult] = useState<LookupResult>();
  const [slowAddress, setSlowAddress] = useState<string>();

  const hasContractAnswered = data !== undefined || isError;
  const isInContract = isValid && data !== undefined && data.x !== ZeroHash;
  const result = resultFor(address, lastResult);
  const isLoading = isValid && !isInContract && !result;

  // stays true when a slow contract answers later, so a running search does not start again
  const canSearch = hasContractAnswered || slowAddress === address;

  useEffect(() => {
    if (!isLoading || canSearch) return;
    const timer = setTimeout(() => setSlowAddress(address), CONTRACT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [address, isLoading, canSearch]);

  useEffect(() => {
    if (!isLoading || !canSearch) return;
    const controller = new AbortController();
    findPublicKey(address, controller.signal).then(newResult => {
      if (!controller.signal.aborted) setLastResult(newResult);
    });
    return () => controller.abort();
  }, [address, isLoading, canSearch]);

  return {
    publicKey: isInContract ? "0x04" + data.x.slice(2) + data.y.slice(2) : result?.publicKey ?? "",
    network: result?.network,
    isInContract,
    isLoading,
    // places that did not answer
    unchecked: [...(data === undefined ? ["the contract"] : []), ...(result?.unchecked ?? [])],
    retry: () => {
      setLastResult(undefined);
      refetch();
    },
  };
};
