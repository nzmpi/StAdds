import { NETWORKS } from "~~/utils/networks";

type PublicKeyNotFoundProps = {
  owner: "your" | "their";
  unchecked: string[];
  retry: () => void;
};

/**
 * Tells apart a public key that doesn't exist from one that could not be checked
 */
export const PublicKeyNotFound = ({ owner, unchecked, retry }: PublicKeyNotFoundProps) =>
  unchecked.length > 0 ? (
    <div className="flex flex-col items-center" role="alert">
      <span className="label-text font-bold p-2">
        We could not find {owner} Public Key, but some places did not answer: {unchecked.join(", ")}. You can also add
        your own API keys at the top of the page.
      </span>
      <button type="button" className="btn btn-warning btn-sm" onClick={retry}>
        try again
      </button>
    </div>
  ) : (
    <div>
      <span className="label-text font-bold p-2 block">
        We don&apos;t have {owner} Public Key and could not find it in transactions on these chains:
      </span>
      {NETWORKS.map(({ chainId, label }) => (
        <div key={chainId} className="flex justify-center">
          {label}
        </div>
      ))}
    </div>
  );
