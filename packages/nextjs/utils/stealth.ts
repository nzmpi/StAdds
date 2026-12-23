import { SigningKey, computeAddress, getAddress, isHexString, keccak256, toBeHex, toUtf8Bytes } from "ethers";

// Order of the secp256k1 curve
const CURVE_ORDER = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141");

// Public keys are "0x04" + x + y. Shared secrets are "0x" + x + y. Both x and y are always 32 bytes.

/** keccak256(x, y) of privateKey * point, the same as in StAdds.sol */
const hashSharedPoint = (privateKey: string, point: string) => {
  const shared = SigningKey.computePublicKey(new SigningKey(privateKey).computeSharedSecret(point), false);
  return keccak256("0x" + shared.slice(4));
};

export const publicKeyToAddress = (publicKey: string) =>
  getAddress("0x" + keccak256("0x" + publicKey.slice(4)).slice(-40));

export const getStealthAddress = (publicKey: string, secret: string) => {
  const secretKey = keccak256(toUtf8Bytes(secret));
  const tweak = hashSharedPoint(secretKey, publicKey);
  const stealthPublicKey = SigningKey.addPoints(publicKey, SigningKey.computePublicKey(tweak));
  return {
    stealthAddress: computeAddress(stealthPublicKey),
    sharedSecret: "0x" + SigningKey.computePublicKey(secretKey, false).slice(4),
  };
};

export const getStealthPrivateKey = (privateKey: string, sharedSecret: string) => {
  const tweak = hashSharedPoint(privateKey, "0x04" + sharedSecret.slice(2));
  return toBeHex((BigInt(privateKey) + BigInt(tweak)) % CURVE_ORDER, 32);
};

const withPrefix = (value: string) => "0x" + value.trim().replace(/^0x/, "");

/** The parsers return "" if the text is not valid */
export const parsePrivateKey = (value: string) => {
  const key = withPrefix(value);
  return isHexString(key, 32) && BigInt(key) > 0 && BigInt(key) < CURVE_ORDER ? key : "";
};

export const parsePublicKey = (value: string) => {
  const hex = withPrefix(value);
  const key = isHexString(hex, 64) ? "0x04" + hex.slice(2) : hex;
  return isHexString(key, 65) && key.startsWith("0x04") ? key : "";
};

export const parseSharedSecret = (value: string) => {
  const hex = withPrefix(value).slice(2);
  const missing = 128 - hex.length;
  if (![0, 2, 4].includes(missing) || !isHexString("0x" + hex)) return "";
  // an older version of the site dropped the zero bytes at the start of x and y, only the right place is on the curve
  for (let zeros = 0; zeros <= missing; zeros += 2) {
    const x = hex.slice(0, 64 - zeros).padStart(64, "0");
    const y = hex.slice(64 - zeros).padStart(64, "0");
    try {
      // throws if the point is not on the curve
      SigningKey.computePublicKey("0x04" + x + y);
      return "0x" + x + y;
    } catch {}
  }
  return "";
};
