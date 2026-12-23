import { useEffect, useState } from "react";
import { ZeroHash, isAddress } from "ethers";
import { useScaffoldContractRead } from "~~/hooks/scaffold-eth";
import { LookupResult, findPublicKey, resultFor } from "~~/utils/findPublicKey";

/**
 * Gets the public key of an address from the contract or, if it's not there, from its transactions
 */
export const usePublicKey = (address: string) => {
  const isValid = isAddress(address);
  const { data } = useScaffoldContractRead({
    contractName: "StAdds",
    functionName: "getPublicKey",
    args: [isValid ? address : undefined],
  });
  const [lastResult, setLastResult] = useState<LookupResult>();
  const [attempt, setAttempt] = useState(0);

  const isInContract = isValid && data !== undefined && data.x !== ZeroHash;
  const needsLookup = isValid && !isInContract;

  useEffect(() => {
    if (!needsLookup) return;
    let cancelled = false;
    setLastResult(undefined);
    findPublicKey(address).then(result => {
      if (!cancelled) setLastResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [address, needsLookup, attempt]);

  const result = resultFor(address, lastResult);
  return {
    publicKey: isInContract ? "0x04" + data.x.slice(2) + data.y.slice(2) : result?.publicKey ?? "",
    network: result?.network,
    isInContract,
    isLoading: needsLookup && !result,
    // places that did not answer
    unchecked: [...(data === undefined ? ["the contract"] : []), ...(result?.unchecked ?? [])],
    retry: () => setAttempt(attempt + 1),
  };
};
