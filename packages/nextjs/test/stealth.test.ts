import { recoverPublicKey } from "../utils/findPublicKey";
import {
  getStealthAddress,
  getStealthPrivateKey,
  parsePrivateKey,
  parsePublicKey,
  parseSharedSecret,
} from "../utils/stealth";
import { Transaction, Wallet } from "ethers";
import assert from "node:assert/strict";
import { test } from "node:test";

const wallet = new Wallet("0x" + "22".repeat(32));
const publicKey = wallet.signingKey.publicKey;

// The same values are checked for the contract in packages/foundry/test/StAdds.t.sol
// The shared secret of "s192" has a coordinate that starts with a zero byte
const STEALTH_ADDRESSES = {
  hello: "0xAA238C3Ee88D4f9Bfc52c6f852630D72e1252d80",
  s192: "0xC68aFF120cbeA6EA5708F92c3222E6169D913988",
};

for (const [secret, expected] of Object.entries(STEALTH_ADDRESSES)) {
  test(`the receiver gets the key of the stealth address: ${secret}`, () => {
    const { stealthAddress, sharedSecret } = getStealthAddress(publicKey, secret);
    assert.equal(stealthAddress, expected);
    assert.equal(sharedSecret.length, 130);
    assert.equal(new Wallet(getStealthPrivateKey(wallet.privateKey, sharedSecret)).address, stealthAddress);
  });
}

test("keeps the leading zeros of a stealth private key", () => {
  // 1 in 256 keys starts with a zero byte
  for (let i = 0; ; ++i) {
    const { stealthAddress, sharedSecret } = getStealthAddress(publicKey, `key${i}`);
    const key = getStealthPrivateKey(wallet.privateKey, sharedSecret);
    assert.equal(key.length, 66);
    if (!key.startsWith("0x00")) continue;
    assert.equal(new Wallet(key).address, stealthAddress);
    return;
  }
});

test("rejects wrong input instead of throwing", () => {
  assert.equal(parsePrivateKey("g".repeat(64)), "");
  assert.equal(parsePrivateKey("0".repeat(64)), "");
  assert.equal(parsePrivateKey(wallet.privateKey.slice(2)), wallet.privateKey);
  assert.equal(parsePublicKey("0x04" + "z".repeat(128)), "");
  assert.equal(parsePublicKey(publicKey.slice(4)), publicKey);
  assert.equal(parseSharedSecret("11".repeat(64)), ""); // not on the curve
  assert.equal(parseSharedSecret("0x" + publicKey.slice(4)), "0x" + publicKey.slice(4));
});

const accessList = [{ address: wallet.address, storageKeys: [] }];
const TRANSACTIONS = {
  legacy: { type: 0, gasPrice: 5 },
  "access list": { type: 1, gasPrice: 5, accessList },
  "EIP-1559": { type: 2, maxFeePerGas: 5, maxPriorityFeePerGas: 1, accessList },
};
for (const [name, fields] of Object.entries(TRANSACTIONS)) {
  test(`recovers the public key from ${name} transactions`, async () => {
    const base = { to: wallet.address, value: 1, nonce: 1, gasLimit: 21000, chainId: 137 };
    const signed = Transaction.from(await wallet.signTransaction({ ...base, ...fields }));
    const {
      type,
      chainId,
      nonce,
      to,
      value,
      data,
      gasLimit,
      accessList,
      maxFeePerGas,
      maxPriorityFeePerGas,
      signature,
    } = signed;
    // a node also returns gasPrice for EIP-1559 transactions
    const tx = {
      type,
      chainId,
      nonce,
      to,
      value,
      data,
      gasLimit,
      accessList,
      maxFeePerGas,
      maxPriorityFeePerGas,
      signature,
      gasPrice: 5n,
    };
    assert.equal(recoverPublicKey(tx as any), publicKey);
  });
}
