import { expect } from "chai";
import { ethers } from "hardhat";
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

  it("reads shared secrets that the old site cut short", () => {
    // it dropped the zero bytes at the start of each coordinate
    const cut = (coordinate: string) => coordinate.replace(/^(00)+/, "");
    const wasCut = { x: false, y: false };
    for (let i = 0; !wasCut.x || !wasCut.y; ++i) {
      const { sharedSecret } = getStealthAddress(wallet.publicKey, `cut${i}`);
      const [x, y] = [sharedSecret.slice(2, 66), sharedSecret.slice(66)];
      if (x.startsWith("00")) wasCut.x = true;
      if (y.startsWith("00")) wasCut.y = true;
      expect(parseSharedSecret("0x" + cut(x) + cut(y))).to.equal(sharedSecret);
    }
  });

  it("rejects wrong input instead of throwing", () => {
    expect(parsePrivateKey("g".repeat(64))).to.equal("");
    expect(parsePrivateKey("0".repeat(64))).to.equal("");
    expect(parsePrivateKey(wallet.privateKey.slice(2))).to.equal(wallet.privateKey);
    expect(parsePublicKey("0x04" + "z".repeat(128))).to.equal("");
    expect(parsePublicKey(wallet.publicKey.slice(4))).to.equal(wallet.publicKey);
    expect(parseSharedSecret("11".repeat(64))).to.equal(""); // not on the curve
    expect(parseSharedSecret("11".repeat(63))).to.equal("");
    expect(parseSharedSecret("z".repeat(126))).to.equal("");
    expect(parseSharedSecret("0x" + wallet.publicKey.slice(4))).to.equal("0x" + wallet.publicKey.slice(4));
  });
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

    await stAdds.removeSharedSecret(0, secret(1));
    expect(await xs(0, 10)).to.deep.equal([3, 2]);
    // the last one has moved, its old index must not remove anything else
    await expect(stAdds.removeSharedSecret(1, secret(3))).to.be.revertedWithCustomError(stAdds, "WrongIndex");
    await stAdds.removeSharedSecret(1, secret(2));
    expect(await xs(0, 10)).to.deep.equal([3]);
    expect(await stAdds.getSharedSecrets(receiver.address)).to.have.length(1);
    await expect(stAdds.removeSharedSecret(1, secret(2))).to.be.revertedWithCustomError(stAdds, "WrongIndex");
  });
});
