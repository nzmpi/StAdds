// Optional keys of the visitor. They stay in this browser and are only sent to the service they belong to.
export type ApiKeys = { alchemy?: string; etherscan?: string };

const STORAGE_KEY = "stadds.apiKeys";

export const loadApiKeys = (): ApiKeys => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    // no localStorage on the server or in some private windows
    return {};
  }
};

export const saveApiKeys = (keys: ApiKeys) => localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
