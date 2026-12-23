import { expect } from "chai";
import { ethers } from "hardhat";
import { recoverPublicKey } from "../../nextjs/utils/findPublicKey";
import {
  getStealthAddress,
  getStealthPrivateKey,
  parsePrivateKey,
  parsePublicKey,
  parseSharedSecret,
} from "../../nextjs/utils/stealth";

const wallet = new ethers.Wallet("0x" + "22".repeat(32));
const split = (hex: string) => ["0x" + hex.slice(-128, -64), "0x" + hex.slice(-64)] as const;
const deploy = async () => (await ethers.getContractFactory("StAdds")).deploy();

describe("Stealth keys", () => {
  // the shared secret of "s192" has a coordinate that starts with a zero byte
  for (const secret of ["hello", "s192"]) {
    it(`the receiver gets the key of the stealth address: ${secret}`, async () => {
      const stAdds = await deploy();
      const { stealthAddress, sharedSecret } = getStealthAddress(wallet.publicKey, secret);
      const stealthPrivateKey = getStealthPrivateKey(wallet.privateKey, sharedSecret);

      expect(sharedSecret).to.have.length(130);
      expect(new ethers.Wallet(stealthPrivateKey).address).to.equal(stealthAddress);

      const onChain = await stAdds.getStealthAddressFromPublicKey(...split(wallet.publicKey), secret);
      expect(onChain.stealthAddress).to.equal(stealthAddress);
      expect(onChain.sharedSecretX + onChain.sharedSecretY.slice(2)).to.equal(sharedSecret);
      expect(await stAdds.getStealthPrivateKey(wallet.privateKey, ...split(sharedSecret))).to.equal(stealthPrivateKey);
    });
  }

  it("keeps the leading zeros of a stealth private key", () => {
    // 1 in 256 keys starts with a zero byte
    for (let i = 0; ; ++i) {
      const { stealthAddress, sharedSecret } = getStealthAddress(wallet.publicKey, `key${i}`);
      const key = getStealthPrivateKey(wallet.privateKey, sharedSecret);
      expect(key).to.have.length(66);
      if (!key.startsWith("0x00")) continue;
      expect(new ethers.Wallet(key).address).to.equal(stealthAddress);
      return;
    }
  });

  it("rejects wrong input instead of throwing", () => {
    expect(parsePrivateKey("g".repeat(64))).to.equal("");
    expect(parsePrivateKey("0".repeat(64))).to.equal("");
    expect(parsePrivateKey(wallet.privateKey.slice(2))).to.equal(wallet.privateKey);
    expect(parsePublicKey("0x04" + "z".repeat(128))).to.equal("");
    expect(parsePublicKey(wallet.publicKey.slice(4))).to.equal(wallet.publicKey);
    expect(parseSharedSecret("11".repeat(64))).to.equal(""); // not on the curve
    expect(parseSharedSecret("0x" + wallet.publicKey.slice(4))).to.equal("0x" + wallet.publicKey.slice(4));
  });
});

describe("recoverPublicKey", () => {
  const accessList = [{ address: wallet.address, storageKeys: [] }];
  const cases = {
    legacy: { type: 0, gasPrice: 5 },
    "access list": { type: 1, gasPrice: 5, accessList },
    "EIP-1559": { type: 2, maxFeePerGas: 5, maxPriorityFeePerGas: 1, accessList },
  };
  for (const [name, fields] of Object.entries(cases)) {
    it(`works for ${name} transactions`, async () => {
      const base = { to: wallet.address, value: 1, nonce: 1, gasLimit: 21000, chainId: 137, data: "0x" };
      const { r, s, v, ...signed } = ethers.utils.parseTransaction(
        await wallet.signTransaction({ ...base, ...fields }),
      );
      const signature = ethers.utils.joinSignature({ r: r as string, s, v });
      // a node also returns gasPrice for EIP-1559 transactions
      const tx = { ...signed, ...base, ...fields, gasPrice: 5, signature };
      expect(recoverPublicKey(tx as any)).to.equal(wallet.publicKey);
    });
  }
});

describe("StAdds shared secrets", () => {
  it("removes without gaps and returns pages", async () => {
    const stAdds = await deploy();
    const [receiver, ...senders] = await ethers.getSigners();
    const secret = (i: number) => ethers.utils.hexZeroPad(ethers.utils.hexlify(i), 32);
    for (let i = 1; i <= 3; ++i)
      await stAdds.connect(senders[i]).addSharedSecret(receiver.address, secret(i), secret(i));

    const xs = async (offset: number, limit: number) =>
      (await stAdds.getSharedSecretsPage(receiver.address, offset, limit)).map((item: { x: string }) => Number(item.x));
    expect(await xs(0, 2)).to.deep.equal([1, 2]);
    expect(await xs(2, 2)).to.deep.equal([3]);
    expect(await xs(3, 2)).to.deep.equal([]);

    await stAdds.removeSharedSecret(0);
    expect(await xs(0, 10)).to.deep.equal([3, 2]);
    await stAdds.removeSharedSecret(1);
    expect(await xs(0, 10)).to.deep.equal([3]);
    expect(await stAdds.getSharedSecrets(receiver.address)).to.have.length(1);
    await expect(stAdds.removeSharedSecret(1)).to.be.revertedWithCustomError(stAdds, "WrongIndex");
  });
});
