import Link from "next/link";
import type { NextPage } from "next";
import React,{ useState, useEffect, useMemo } from "react";
import { MetaHeader } from "~~/components/MetaHeader";
import { 
  useDeployedContractInfo,
  useScaffoldContractRead,
  useScaffoldContractWrite,
  saveBurnerSK,
  loadBurnerSK
} from "~~/hooks/scaffold-eth";
import { usePublicKey } from "~~/hooks/usePublicKey";
import { PublicKeyNotFound } from "~~/components/PublicKeyNotFound";
import {
  getStealthPrivateKey,
  parsePrivateKey,
  parsePublicKey,
  parseSharedSecret,
  publicKeyToAddress
} from "~~/utils/stealth";
import { getTargetNetwork } from "~~/utils/scaffold-eth";
import { ethers } from "ethers"; // v6
import { useAccount } from 'wagmi';
import { polygon } from "wagmi/chains";
import { Address, InputBase } from "~~/components/scaffold-eth";
import { 
  CheckCircleIcon, 
  DocumentDuplicateIcon, 
  TrashIcon,
  FireIcon 
} from "@heroicons/react/24/outline";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { Spinner } from "~~/components/Spinner";

// Shared Secrets saved here stay here after a new deployment
const FIRST_CONTRACT = "0x9F3A3E1db87524D75f2A4b6d26c42b39043d4aB5";

const Your_StAdds: NextPage = () => {
  const [userAddress, setUserAddress] = useState("");
  const [userPublicKeyInput, setUserPublicKeyInput] = useState("");
  const [userPrivateKeyInput, setUserPrivateKeyInput] = useState("");
  const [sharedSecretInput, setSharedSecretInput] = useState("");
  const [sharedSecretCopied, setSharedSecretCopied] = useState<boolean[]>();
  const [stealthPrivateKeyCopied, setStealthPrivateKeyCopied] = useState(false);
  // avoiding Error: Hydration failed
  const [isConnected_, setIsConnected_] = useState(false);
  const [publicKeyCopied, setPublicKeyCopied] = useState(false); 
  // rerenders the page after the burner wallet in localStorage is replaced
  const [, setBurnerPrivateKey] = useState(""); 
  const {address: signer, isConnected} = useAccount(); 
 
  const {
    publicKey: publicKeyLong,
    network: networkSource,
    isInContract,
    isLoading: gettingPublicKey,
    unchecked,
    retry,
  } = usePublicKey(userAddress);

  const userPublicKey = parsePublicKey(userPublicKeyInput);
  const errorPK = !userPublicKey
    ? "Not a Public Key!"
    : publicKeyToAddress(userPublicKey) !== signer
    ? "Not your Public Key!"
    : "";

  const sharedSecret = parseSharedSecret(sharedSecretInput);
  const userPrivateKey = parsePrivateKey(userPrivateKeyInput);
  const errorPrK = !userPrivateKey
    ? "Not a private key!"
    : signer && ethers.computeAddress(userPrivateKey) !== signer
    ? "Not your private key!"
    : "";

  const { stealthPrivateKey, stealthAddress } = useMemo(() => {
    if (!sharedSecret || !userPrivateKey) return { stealthPrivateKey: "", stealthAddress: "" };
    const key = getStealthPrivateKey(userPrivateKey, sharedSecret);
    return { stealthPrivateKey: key, stealthAddress: ethers.computeAddress(key) };
  }, [sharedSecret, userPrivateKey]);

  const { data: contract } = useDeployedContractInfo("StAdds");
  const isContractReplaced =
    getTargetNetwork().id === polygon.id && contract !== undefined && contract.address.toLowerCase() !== FIRST_CONTRACT.toLowerCase();

  const { data: SharedSecrets } = useScaffoldContractRead({
    contractName: "StAdds",
    functionName: "getSharedSecrets",
    args: [signer],
  });

  const { 
    writeAsync: addPublicKey, 
    isLoading: addPublicKeyLoading 
  } = useScaffoldContractWrite({
    contractName: "StAdds",
    functionName: "addPublicKey",
    args: [
      `0x${publicKeyLong.slice(4, 68)}`, 
      `0x${publicKeyLong.slice(-64)}`
    ],});

  const { 
    writeAsync: addUserPublicKey, 
    isLoading: addUserPublicKeyLoading 
  } = useScaffoldContractWrite({
    contractName: "StAdds",
    functionName: "addPublicKey",
    args: [
      `0x${userPublicKey.slice(4, 68)}`, 
      `0x${userPublicKey.slice(-64)}`
    ],});

  const { 
    writeAsync: removePublicKey
  } = useScaffoldContractWrite({
    contractName: "StAdds",
    functionName: "removePublicKey",
  });

  const { 
    writeAsync: removeSharedSecret
  } = useScaffoldContractWrite({
    contractName: "StAdds",
    functionName: "removeSharedSecret",
    // for the new contract: [undefined, undefined]
    args: [undefined],
  });

  const getShortPublicKey = (PK: any) => {
    if (!PK) return "";
    return PK.slice(0, 16) + "..." + PK.slice(-14);
  }

  const getShort = (line: string) => {
    if (line === "") return "";
    return line.slice(0, 10) + "..." + line.slice(-11);
  }

  const isSharedSecretEmpty = () => {
    if (!SharedSecrets || SharedSecrets.length === 0) return true;
    for (let i = 0; i < SharedSecrets.length; ++i) {
      if (SharedSecrets[i].creator !== ethers.ZeroAddress) return false;
    }

    return true;
  }
  
  const setBurnerWallet = () => {
    const oldAddress = ethers.computeAddress(loadBurnerSK());
    if (!window.confirm(
      `This will replace the burner wallet ${oldAddress} saved in this browser. ` +
      "Its private key will be lost, together with any money it holds. Continue?"
    )) return;
    saveBurnerSK(`0x${stealthPrivateKey.slice(2)}`);
    setBurnerPrivateKey(stealthPrivateKey);
  }

  useEffect(() => {
    setIsConnected_(isConnected);
  }, [isConnected]);

  useEffect(() => {
    setUserPublicKeyInput("");
    setUserAddress("");
  }, [signer]);

  useEffect(() => {
    if (!SharedSecrets) return;
    if (SharedSecrets.length === 0) return;
    const temp = [];
    for (let i = 0; i < SharedSecrets.length; ++i) {
      temp.push(false);
    }
    setSharedSecretCopied(temp);
  }, [SharedSecrets]);

  return (
    <>
      <MetaHeader
        title="Your StAdds"
        description="Get your StAdds here!"
      />

      <div className="flex sm:flex-row flex-col">
      {isConnected_ &&
      (
      <div className="flex items-center flex-col flex-grow pt-8">
      <div className="mx-auto mt-7">
        <form onSubmit={e => e.preventDefault()} className="w-[400px] bg-base-100 rounded-3xl shadow-xl border-pink-700 border-2 p-2 px-7 py-5">
        <div className="flex-column">

        {gettingPublicKey && (
          <div>
          <span className="text-2xl">
            Checking your Public Key...
          </span>
          <div className="flex justify-center mt-5">
            <Spinner/>
          </div>
          </div>
        )}

        {userAddress === "" && 
        (
        <div className="mt-2 px-5">
          <div className="flex justify-center">
          <span className="text-2xl">
            Check your Public Key
          </span>
          </div>
          <div className="mt-4 flex justify-center"> 
          <button
            type="button"             
            onClick={() => setUserAddress(signer ?? "")}
            className={"btn btn-warning font-black w-1/3 flex items-center"}
          > 
          {!gettingPublicKey &&
          (
          <>
            check
          </>
          )}
          {gettingPublicKey &&
          (
          <>
            <Spinner/>
          </>
          )}
          </button>
          </div>
        </div>
        )}

        {publicKeyLong !== "" &&
         !gettingPublicKey &&
         isInContract &&
        (
          <div className="mt-2">          
          <span className="text-2xl">We have your Public Key</span>  
          <div className="form-control mb-2 mt-2">
            <div className="flex flex-row">
              <button
                type="button"
                onClick={async () => {await removePublicKey();}}
              >
                <TrashIcon className="h-4"/>
              </button>
              <div className="mx-2">
              {getShortPublicKey(publicKeyLong)}
              </div>
              {publicKeyCopied ? (
              <CheckCircleIcon
                className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
                aria-hidden="true"
              />
              ) : (
              <CopyToClipboard
                text={publicKeyLong}
                onCopy={() => {
                  setPublicKeyCopied(true);
                setTimeout(() => {
                  setPublicKeyCopied(false);
                }, 800);
                }}
              >
              <DocumentDuplicateIcon
                className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              />
              </CopyToClipboard>
              )}
  
            </div>
          </div>
          </div>
        )}

        {publicKeyLong !== "" &&
         !gettingPublicKey &&
         !isInContract &&
        (
          <div className="mt-2">  
          <div>        
          <span className="text-2xl">
            We don&apos;t have your Public Key
          </span>
          </div>
          <div className="mt-2">  
          <span className="text-1xl mx-3">
            But we retrieved it from {networkSource}:
          </span>
          </div>
          <div className="form-control mb-2 mt-2">
            <div className="flex flex-row">
              <div className="mx-2">
              {getShortPublicKey(publicKeyLong)}
              </div>
              {publicKeyCopied ? (
              <CheckCircleIcon
                className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
                aria-hidden="true"
              />
              ) : (
              <CopyToClipboard
                text={publicKeyLong}
                onCopy={() => {
                  setPublicKeyCopied(true);
                setTimeout(() => {
                  setPublicKeyCopied(false);
                }, 800);
                }}
              >
              <DocumentDuplicateIcon
                className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              />
              </CopyToClipboard>
              )}
  
            </div>
          </div>

          <div className="mt-4">        
          <span className="text-2xl">
            You can add it to the contract
          </span>
          </div>
          
          <div className="mt-4 flex justify-center"> 
            <button
              type="button"             
              onClick={async () => {await addPublicKey();}}
              className={"btn btn-warning font-black w-1/3 flex items-center"}
            >              
            {addPublicKeyLoading && (
            <>
              <Spinner/>
            </>
            )}
            {!addPublicKeyLoading && 
            (
            <>
              add
            </>
            )} 
            </button>
          </div>
          </div>
        )}

        {userAddress !== "" &&
         publicKeyLong === "" &&
         !gettingPublicKey &&
        (
        <div>
        <div className="form-control mb-3">
        <PublicKeyNotFound owner="your" unchecked={unchecked} retry={retry}/>
        <label className="label mt-5">
          <span className="label-text font-bold">
            But you can add it yourself:
          </span>
        </label>

        <div className="mt-3">
        <InputBase placeholder="Public Key: 0x04..." value={userPublicKeyInput} 
          onChange={setUserPublicKeyInput}
        />
        </div>

        {userPublicKeyInput !== "" &&
        errorPK === "" && 
        (                
        <div className="mt-4 flex justify-center"> 
          <button
            type="button"             
            onClick={async () => {await addUserPublicKey();}}
            className={"btn btn-warning font-black w-1/3 flex items-center"}
          >              
          {addUserPublicKeyLoading && (
          <>
            <Spinner/>
          </>
          )}
          {!addUserPublicKeyLoading && 
          (
          <>
            add
          </>
          )} 
          </button>
        </div>
        )}

        {userPublicKeyInput !== "" &&
         errorPK !== "" && 
        (     
        <div className="flex justify-center">           
        <label className="label mt-5">
          <span className="label-text font-bold text-red-500">
            {errorPK}
          </span>
        </label>
        </div>
        )}

        {userPublicKeyInput === "" &&
        (
        <label className="label mt-5">
          <span className="label-text font-bold">
            You can use{" "}
            <Link href="https://github.com/nzmpi/StAdds/blob/main/packages/nextjs/scripts/keys.ts" passHref className="link">
              this
            </Link>{" "}helper function to get your Public Key from your private key
          </span>
        </label>
        )}        

        </div>
        </div>
        )}

        </div>
        </form>
      </div>
      </div>
      )}

      <div className="flex items-center flex-col flex-grow pt-8 lg:mr-40">
      <div className={"mx-auto mt-7"}>
      <form onSubmit={e => e.preventDefault()} className={"w-[400px] bg-base-100 rounded-3xl shadow-xl border-pink-700 border-2 p-2 px-7 py-5"}>
      <div className="flex-column">
       
      <div className="mt-2 px-4">
        <span className="text-2xl">
          Get your Stealth Private Key
        </span>

        <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
             Your Shared Secret
            </span>
          </label>
          <InputBase 
            placeholder="0x..."
            value={sharedSecretInput} 
            onChange={setSharedSecretInput}
          />
        </div>

        {sharedSecretInput !== "" &&
         sharedSecret === "" &&
        (
        <span className="ml-2 text-[0.95rem] text-red-500">
          Something wrong with the Shared Secret!
        </span>
        )}

        {sharedSecret !== "" &&
        (
        <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
             Your Private Key
            </span>
          </label>
          <InputBase placeholder="0x..." value={userPrivateKeyInput} 
            onChange={setUserPrivateKeyInput}
          />

          {userPrivateKeyInput !== "" &&
          errorPrK !== "" &&
          (
          <span className="ml-2 text-[0.95rem] text-red-500 mt-3">
           {errorPrK}
          </span>
          )}

          {stealthPrivateKey !== "" &&
          (
          <div className="form-control mb-3 mt-3">
          <label className="label">
            <span className="label-text font-bold">
              Your Stealth Address:
            </span>
          </label>
          <div className="mx-3">
            <Address address={stealthAddress}/>
          </div>

          <label className="label mt-3">
            <span className="label-text font-bold">
              Your Stealth Private Key:
            </span>
          </label>
          <div className="mx-3">
          <div className="flex flex-row">
            
            {loadBurnerSK() !== `0x${stealthPrivateKey.slice(2)}` &&
            <button
            type="button"
            onClick={() => setBurnerWallet()}
            >
              <FireIcon 
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              aria-hidden="true"
              />
            </button>
            }

            {loadBurnerSK() === `0x${stealthPrivateKey.slice(2)}` &&
            <CheckCircleIcon 
              className="text-xl font-normal text-orange-600 h-5 w-5 mt-0.5"
              aria-hidden="true"
            />
            }

            <div className="mx-2">
              {getShort(stealthPrivateKey)}           
            </div>            

            {stealthPrivateKeyCopied ? (
            <CheckCircleIcon
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              aria-hidden="true"
            />
            ) : (
            <CopyToClipboard
              text={stealthPrivateKey}
              onCopy={() => {
                setStealthPrivateKeyCopied(true);
              setTimeout(() => {
                setStealthPrivateKeyCopied(false);
              }, 800);
              }}
            >
            <DocumentDuplicateIcon
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
            />
            </CopyToClipboard>
            )}
          </div>
          </div>
          </div>
          
          )}

          {userPrivateKeyInput === "" &&
          (
          <div>
          <label className="label mt-2">
          <span className="label-text font-bold">
            To get your Stealth Private Key we need your private key.
            If you don&apos;t trust this dApp you can:
          </span>
          </label>          
          
          <label className="label flex flex-col">
          <span className="label-text font-bold">
            1. Turn off your Internet (everything is off-chain)
          </span>
          </label>
          <label className="label">
          <span className="label-text font-bold">
            2. Use{" "}
            <Link href="https://github.com/nzmpi/StAdds/blob/main/packages/nextjs/scripts/keys.ts" passHref className="link">
              this
            </Link>{" "}helper function
          </span>
          </label>
          </div>
          )}

        </div>
        )}

      </div>

      </div>
      </form>
      
      {isContractReplaced &&
      (
      <p className="w-[400px] text-center mt-5">
        Shared Secrets saved before the contract was replaced are still in the{" "}
        <a
          href={`https://polygonscan.com/address/${FIRST_CONTRACT}#readContract`}
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          old contract
        </a>. Use getSharedSecrets with your address there.
      </p>
      )}

      {SharedSecrets &&
       SharedSecrets.length > 0 &&
       !isSharedSecretEmpty() &&
      (        
      <form onSubmit={e => e.preventDefault()} className={"w-[450px] bg-base-100 rounded-3xl shadow-xl border-pink-700 border-2 p-2 px-7 py-5 mt-10"}>
      <div className="flex-column">       
      <div className="mt-2 px-4">
        <span className="text-2xl">
          All your Shared Secrets
        </span>
      </div>

      {SharedSecrets.slice().reverse().map((arr: any, index: any) => (
      <div key={index}>
        {arr.creator !== ethers.ZeroAddress &&
        (
        <div className="form-control mb-3 mt-3">
          <div className="flex">
            {SharedSecrets.length-index}.{"  "} From 
            <div className="mx-2">
              <Address address={arr.creator}/>
            </div>            
          </div>
          <div className="flex justify-center mt-2">
          
          <button
            type="button"
            aria-label={`Remove Shared Secret ${SharedSecrets.length-index}`}
            // for the new contract: args: [index, arr.x]
            onClick={async () => {await removeSharedSecret({ args: [BigInt(SharedSecrets.length-index-1)] });}}
          >
            <TrashIcon className="h-4"/>
          </button>

          <div className="mx-2">
          Shared Secret:           
          </div>

          {getShort(arr.x + arr.y.slice(2))}

          {sharedSecretCopied?.[index] ? (
            <CheckCircleIcon
              className="ml-1.5 text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              aria-hidden="true"
            />
            ) : (
            <CopyToClipboard
              text={arr.x + arr.y.slice(2)}
              onCopy={() => {
                setSharedSecretCopied(prevState => prevState?.map((item, idx) => idx === index ? true : false));
              setTimeout(() => {
                setSharedSecretCopied(prevState => prevState?.map(() => false));
              }, 800);
              }}
            >
            <DocumentDuplicateIcon
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer mx-2"
            />
            </CopyToClipboard>
          )}

          <button
            type="button"
            className="link"
            onClick={() => setSharedSecretInput(arr.x + arr.y.slice(2))}
          >
            use
          </button>
          </div>
        </div>
        )}
      </div>
      ))}

      </div>
      </form>
      )}

      </div>
      </div>
      </div>

    </>
  );
};

export default Your_StAdds;
