import { useRef, useState } from "react";
import { KeyIcon } from "@heroicons/react/24/outline";
import { InputBase } from "~~/components/scaffold-eth";
import { ApiKeys, loadApiKeys, saveApiKeys } from "~~/utils/apiKeys";
import { notification } from "~~/utils/scaffold-eth";

/**
 * Opens a dialog where visitors can add their own API keys. The site works without them.
 */
export const ApiKeysButton = () => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [keys, setKeys] = useState<ApiKeys>({});

  const open = () => {
    setKeys(loadApiKeys());
    dialog.current?.showModal();
  };

  // method="dialog" closes the dialog after this
  const save = () => {
    try {
      saveApiKeys({ alchemy: keys.alchemy?.trim(), etherscan: keys.etherscan?.trim() });
      notification.success("Saved. The search uses the keys now, the contract after you reload the page.");
    } catch {
      notification.error("This browser does not allow the site to save the keys.");
    }
  };

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm px-2 ml-1" aria-label="API keys" onClick={open}>
        <KeyIcon className="h-5 w-5" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="api-keys-title"
        className="w-[400px] max-w-[95vw] bg-base-100 text-base-content rounded-3xl shadow-xl border-pink-700 border-2 px-7 py-5"
      >
        <form method="dialog" onSubmit={save} className="flex flex-col gap-3">
          <h2 id="api-keys-title" className="text-2xl m-0">
            Your API keys
          </h2>
          <p className="text-sm m-0">
            You don&apos;t need them, the site uses free services. Your own keys can make it faster and more reliable.
            They are saved only in this browser and sent only to Alchemy or Etherscan. Clear a field to remove its key.
          </p>
          <label>
            <span className="label-text font-bold">Alchemy</span>
            <InputBase value={keys.alchemy ?? ""} onChange={alchemy => setKeys({ ...keys, alchemy })} />
          </label>
          <label>
            <span className="label-text font-bold">Etherscan</span>
            <InputBase value={keys.etherscan ?? ""} onChange={etherscan => setKeys({ ...keys, etherscan })} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}>
              cancel
            </button>
            <button type="submit" className="btn btn-warning btn-sm">
              save
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
};
