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
  const [searchAddress, setSearchAddress] = useState<string>();

  const hasContractAnswered = data !== undefined || isError;
  const isInContract = isValid && data !== undefined && data.x !== ZeroHash;
  const result = resultFor(address, lastResult);
  const isLoading = isValid && !isInContract && !result;

  // stays true while the contract is read again on every block, so a running search does not start again
  const canSearch = searchAddress === address;

  useEffect(() => {
    if (!isLoading || canSearch) return;
    const timer = setTimeout(() => setSearchAddress(address), hasContractAnswered ? 0 : CONTRACT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [address, isLoading, canSearch, hasContractAnswered]);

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
