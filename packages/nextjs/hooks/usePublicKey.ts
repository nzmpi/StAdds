import { useEffect, useState } from "react";
import { ZeroHash, isAddress } from "ethers";
import { useScaffoldContractRead } from "~~/hooks/scaffold-eth";
import { findPublicKey } from "~~/utils/findPublicKey";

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
  const [found, setFound] = useState<{ address: string; publicKey?: string; network?: string }>();

  const isInContract = isValid && data !== undefined && data.x !== ZeroHash;
  const needsLookup = isValid && !isInContract;

  useEffect(() => {
    if (!needsLookup) return;
    let cancelled = false;
    findPublicKey(address).then(result => {
      if (!cancelled) setFound({ address, ...result });
    });
    return () => {
      cancelled = true;
    };
  }, [address, needsLookup]);

  if (isInContract) {
    return { publicKey: "0x04" + data.x.slice(2) + data.y.slice(2), isInContract, isLoading: false };
  }
  // a result of the previous address must never be shown for the current one
  const current = found?.address === address ? found : undefined;
  return {
    publicKey: current?.publicKey ?? "",
    network: current?.network,
    isInContract,
    isLoading: needsLookup && !current,
  };
};
