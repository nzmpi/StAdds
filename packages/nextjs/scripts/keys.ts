/**
 * Gets your public key and your stealth private key without the website.
 * Run it with `yarn keys`, it works offline and saves nothing.
 * More info: https://vitalik.ca/general/2023/01/20/stealth.html
 */
import { getStealthPrivateKey, parsePrivateKey, parseSharedSecret } from "../utils/stealth";
import { SigningKey, computeAddress } from "ethers";
import { createInterface } from "node:readline/promises";

const main = async () => {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const privateKey = parsePrivateKey(await terminal.question("Your private key: "));
    if (!privateKey) throw new Error("This is not a private key");
    console.log("Address =", computeAddress(privateKey));
    console.log("Public Key =", SigningKey.computePublicKey(privateKey, false));

    const answer = await terminal.question("Shared secret (press Enter if you only need the public key): ");
    if (!answer.trim()) return;
    const sharedSecret = parseSharedSecret(answer);
    if (!sharedSecret) throw new Error("This is not a shared secret");
    const stealthPrivateKey = getStealthPrivateKey(privateKey, sharedSecret);
    console.log("Stealth Address =", computeAddress(stealthPrivateKey));
    console.log("Stealth Private Key =", stealthPrivateKey);
  } finally {
    terminal.close();
  }
};

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
