import type { NextPage } from "next";
import { MetaHeader } from "~~/components/MetaHeader";
import React,{ useState, useEffect, useMemo } from "react";
import { ethers } from "ethers"; // v6
import { AddressInput, Address } from "~~/components/scaffold-eth";
import { 
  useScaffoldContractRead,
  useScaffoldContractWrite
} from "~~/hooks/scaffold-eth";
import { usePublicKey } from "~~/hooks/usePublicKey";
import { LOOKUP_NETWORKS } from "~~/utils/findPublicKey";
import { getStealthAddress } from "~~/utils/stealth";
import { 
  CheckCircleIcon, 
  DocumentDuplicateIcon, 
  InformationCircleIcon 
} from "@heroicons/react/24/outline";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { Spinner } from "~~/components/Spinner";
import { useAccount } from 'wagmi';
import Countdown from "react-countdown";

// words typed by people can be guessed, and a guessed secret reveals the stealth address
const newSecret = () => ethers.hexlify(ethers.randomBytes(32));

const Home: NextPage = () => {
  const [addressTo, setAddressTo] = useState("");
  const [publicKeyCopied, setPublicKeyCopied] = useState(false);
  const [sharedSecretCopied, setSharedSecretCopied] = useState(false);
  const [secret, setSecret] = useState("");
  const [sharedSecretExists, setSharedSecretExists] = useState(true);
  const [isOnCooldown, setIsOnCooldown] = useState(false);
  // avoiding Error: Hydration failed
  const [isConnected_, setIsConnected_] = useState(false);
  const {address: signer, isConnected} = useAccount();

  const {
    publicKey: publicKeyLong,
    network: networkSource,
    isInContract,
    isLoading: gettingPublicKey,
  } = usePublicKey(addressTo);

  const { stealthAddress, sharedSecret } = useMemo(
    () => publicKeyLong && secret ? getStealthAddress(publicKeyLong, secret) : { stealthAddress: "", sharedSecret: "" },
    [publicKeyLong, secret],
  );

  const { data: SharedSecrets } = useScaffoldContractRead({
    contractName: "StAdds",
    functionName: "getSharedSecrets",
    args: [addressTo],
  }); 

  const { data: Timestamp } = useScaffoldContractRead({
    contractName: "StAdds",
    functionName: "getTimestamp",
    args: [signer],
  });

  const { 
    writeAsync: addSharedSecret, 
    isLoading: addSharedSecretLoading 
  } = useScaffoldContractWrite({
    contractName: "StAdds",
    functionName: "addSharedSecret",
    args: [
      addressTo, 
      `0x${sharedSecret.slice(2,66)}`, 
      `0x${sharedSecret.slice(66)}`],
  });

  const getShortPublicKey = () => {
    if (!publicKeyLong) return publicKeyLong;
    return publicKeyLong.slice(0, 16) + "..." + publicKeyLong.slice(-15);
  }

  const getShortSharedSecret = () => {
    if (sharedSecret === "") return "";
    return sharedSecret.slice(0, 15) + "..." + sharedSecret.slice(-14);
  }

  const doesSharedSecretExist = () => {
    if (!SharedSecrets) return true;
    if (SharedSecrets.length === 0) return false;
    
    const ShSX = sharedSecret.slice(2,66);
    const ShSY = sharedSecret.slice(66);
    for (let i = 0; i < SharedSecrets.length; i++) {
      if (
        SharedSecrets[i].x.slice(2) === ShSX &&
        SharedSecrets[i].y.slice(2) === ShSY
      ) return true;
    }
    return false;
  }

  useEffect(() => {
    // a secret used for two receivers would link them
    setSecret(newSecret());
  }, [addressTo]);

  useEffect(() => {
    setSharedSecretExists(doesSharedSecretExist());
  }, [SharedSecrets, addSharedSecretLoading, sharedSecret]);

  useEffect(() => {
    if (!Timestamp || Timestamp < Date.now()/1000) {
      setIsOnCooldown(false);
      return;
    }
    if (Timestamp > Date.now()/1000) setIsOnCooldown(true);
  }, [Timestamp]);

  useEffect(() => {
    setIsConnected_(isConnected);
  }, [isConnected]);

  const Completionist = () => {
    setIsOnCooldown(false);
    return <span></span>;
  };
  const CountdownWrapper = () => 
  <Countdown date={Number(Timestamp || 0)*1000}>
    <Completionist/>
  </Countdown>;
  const MemoCountdown = React.memo(CountdownWrapper);

  return (
    <>
      <MetaHeader/>
      <div className="flex items-center flex-col flex-grow pt-10">
        <div>
        <span className="text-[3rem] text-center h-16 md:h-20 text-pink-700">
          St
        </span>
        <span className="text-[3rem] text-center h-16 md:h-20">
          ealth {" "}
        </span>
        <span className="text-[3rem] text-center h-16 md:h-20 text-pink-700">
          Add
        </span>
        <span className="text-[3rem] text-center h-16 md:h-20">
          resse
        </span>
        <span className="text-[3rem] text-center h-16 md:h-20 text-pink-700">
          s
        </span>
      </div>
      <div className="mx-auto mt-7">        
        <form className="w-[400px] bg-base-100 rounded-3xl shadow-xl border-pink-700 border-2 p-2 px-7 py-5 flex justify-center">
        <div className="flex-column">
        <div className="flex flex-row">
          <span className="text-3xl">
            Create a Stealth Address
          </span>     
        </div>
          <div className="form-control mb-3">
            <label className="label">
              <span className="label-text font-bold">
                Receiver:
              </span>
            </label>
            <AddressInput placeholder="Address" value={addressTo} 
              onChange={value => {
                if (value === "") {
                  setAddressTo("");
                } else if (ethers.isAddress(value)) {
                  setAddressTo(ethers.getAddress(value));
                } else {
                  setAddressTo(value);
                }                  
              }}
            />              
          </div>
          {!ethers.isAddress(addressTo) && addressTo !== "" && (
            <span className="ml-2 text-[0.95rem] text-red-500">
              Not an address!
            </span>
          )}

          {gettingPublicKey && (
          <div className="flex justify-center mt-5">
            <Spinner/>
          </div>
          )}

          {addressTo !== "" &&
           !gettingPublicKey &&
           isInContract &&
          (
          <div>
          <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
              We have {addressTo === signer ? "your" : "their"} Public Key: 
            </span>
          </label>
          <div className="flex flex-row mx-2">
            {getShortPublicKey()}
            
            {publicKeyCopied ? (
            <CheckCircleIcon
              className="ml-1.5 text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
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
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer mx-2"
            />
            </CopyToClipboard>
            )}
          </div>
          </div>
          </div>
          )}

          {addressTo !== "" &&
           !gettingPublicKey &&
           publicKeyLong &&
           !isInContract &&
          (
          <div>
          <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
              We don&apos;t have {addressTo === signer ? "your" : "their"} Public Key, but we retrieved it from {networkSource}:
            </span>
          </label>
          <div className="flex flex-row mx-2">
            {getShortPublicKey()}
            
            {publicKeyCopied ? (
            <CheckCircleIcon
              className="ml-1.5 text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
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
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer mx-2"
            />
            </CopyToClipboard>
            )}
          </div>
          </div>
          </div>
          )}

          {ethers.isAddress(addressTo) &&
           !gettingPublicKey &&
           !publicKeyLong &&
          (
          <div>
          <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
              We don&apos;t have {addressTo === signer ? "your" : "their"} Public Key and could not find it in transactions on these chains:
            </span>
          </label>
          {LOOKUP_NETWORKS.map(({ name, label }) => (
            <div key={name} className="flex justify-center">
              {label}
            </div>
          ))}
          </div>
          </div>
          )}

          {publicKeyLong &&         
          (                   
          <div className="form-control mb-3">
          <div className="flex flex-row">
          <div 
            className="tooltip tooltip-secondary mt-2"
            data-tip="A random secret is safest. Simple words can be guessed, and then anyone can find the stealth address">
            <InformationCircleIcon className="h-5 w-5 mt-0.5" />
          </div>
          <label className="label">
            <span className="label-text font-bold">
              Enter Your Secret:
            </span>
          </label>
            
          </div>
          <textarea
            value={secret}
            onChange={e => setSecret(e.target.value)}
            placeholder="Secret"
            rows={2}
            className="mt-1 input-md border-2 bg-base-200 border-orange-400 rounded-3xl px-4 py-1.5 focus:outline-none focus:text-gray-600 placeholder:text-grey-400 text-gray-400"
          />
          <span className="label-text mx-2 mt-1">
            We made a random secret for you. Only change it to something hard to guess.
          </span>
          </div>
          )}

          {stealthAddress && 
          (
          <div>
          <div className="form-control mb-3">
          <div className="flex flex-row">
          <div 
            className="tooltip tooltip-secondary mt-2"
            data-tip="Send some MATIC to this address!">
            <InformationCircleIcon className="h-5 w-5 mt-0.5" />
          </div>
          <label className="label">
            <span className="label-text font-bold">
              {addressTo === signer ? "Your" : "Their"} Stealth Address:
            </span>          
          </label>
          </div>
          <div>
            <div className="mx-3 mt-1">
              <Address address={stealthAddress}/>
            </div>
          </div>
          </div>

          <div className="form-control mb-3">
          <label className="label">
            <span className="label-text font-bold">
              {addressTo === signer ? "Your" : "Their"} Shared Secret:
            </span>
          </label>
          <div className="flex flex-row mx-3">
            {getShortSharedSecret()}
            
            {sharedSecretCopied ? (
            <CheckCircleIcon
              className="ml-1.5 text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer"
              aria-hidden="true"
            />
            ) : (
            <CopyToClipboard
              text={sharedSecret}
              onCopy={() => {
                setSharedSecretCopied(true);
              setTimeout(() => {
                setSharedSecretCopied(false);
              }, 800);
              }}
            >
            <DocumentDuplicateIcon
              className="text-xl font-normal text-orange-600 h-5 w-5 cursor-pointer mx-2"
            />
            </CopyToClipboard>
            )}
          </div>
          <span className="label-text mx-2 mt-1">
            Give this to the receiver before you leave. Without it they can&apos;t reach the money.
          </span>
          </div>
          
          {!isOnCooldown && 
           isConnected_ &&
          (                  
          <div className="mt-3 flex flex-col items-center py-2">
            <button
              type="button"
              disabled={sharedSecretExists}              
              onClick={async () => {await addSharedSecret();}}
              className={"btn btn-warning font-black w-1/3 flex items-center"}
            >              
            {addSharedSecretLoading && (
            <>
              <Spinner/>
            </>
            )}
            {!addSharedSecretLoading && 
             !sharedSecretExists &&
            (
            <>
              save
            </>
            )}
            {!addSharedSecretLoading && 
             sharedSecretExists &&
            (
            <>
              exists
            </>
            )} 
            </button>
          </div>
          )}

          {isOnCooldown &&
          (                  
          <div className="flex flex-row items-center card-body p-2 pb-2 mx-8">
            <span className="label-text font-bold">             
              You are on cooldown: 
            </span>
            <MemoCountdown/>
          </div>
          )}
          
          </div>            
          )}

        </div>
        </form>
      </div>
      </div>
    </>
  );
};

export default Home;
