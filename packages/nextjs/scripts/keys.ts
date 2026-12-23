/**
 * Gets your public key and your stealth private key without the website.
 * Fill in the values, run `yarn keys` (it works offline) and remove your private key after that.
 * More info: https://vitalik.ca/general/2023/01/20/stealth.html
 */
import { getStealthPrivateKey, parsePrivateKey, parseSharedSecret } from "../utils/stealth";
import { SigningKey, computeAddress } from "ethers";

const PRIVATE_KEY = "0x...";
// leave it as it is if you only need your public key
const SHARED_SECRET = "0x...";

const privateKey = parsePrivateKey(PRIVATE_KEY);
if (!privateKey) throw new Error("PRIVATE_KEY is not a private key");
const publicKey = SigningKey.computePublicKey(privateKey, false);
console.log("Address =", computeAddress(privateKey));
console.log("Public Key =", publicKey);

if (SHARED_SECRET !== "0x...") {
  const sharedSecret = parseSharedSecret(SHARED_SECRET);
  if (!sharedSecret) throw new Error("SHARED_SECRET is not a shared secret");
  const stealthPrivateKey = getStealthPrivateKey(privateKey, sharedSecret);
  console.log("Stealth Address =", computeAddress(stealthPrivateKey));
  console.log("Stealth Private Key =", stealthPrivateKey);
}
