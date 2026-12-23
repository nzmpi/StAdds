# StAdds

A dApp that helps users create and retrieve stealth addresses.

Site: https://stadds.vercel.app

Contract on Polygon: https://polygonscan.com/address/0x9F3A3E1db87524D75f2A4b6d26c42b39043d4aB5

## How to use

In the `Home` tab:

 - Enter the receiver's address.
 - The dApp checks the contract for the public key, if no public key is provided, it checks various chains for a transaction to get their public key.
 - The dApp makes a random secret, which acts as a salt. You can write your own, but a simple one can be guessed with a bruteforce attack.
 - Send the shared secret to the receiver, so they can obtain the stealth private key for the stealth address.
 - You can save the shared secret to the contract, but it will create a "link" between the creator and the receiver (the stealth address remains unknown to everyone except the creator and the receiver).

In the `Your StAdds` tab:

 - You can add your public key.
 - You can check all of your shared secrets (if you have any saved to the contract).
 - You can retrieve the stealth private key using a shared secret and your private key (you can either turn off your Internet or use [this](https://github.com/nzmpi/StAdds/blob/main/packages/nextjs/scripts/keys.ts) function to get the stealth private key).

## Development

You need [Node.js](https://nodejs.org) 22 and [Foundry](https://getfoundry.sh).

```bash
git submodule update --init
yarn install
yarn foundry:test && yarn next:test
```

The dApp needs no API keys. It finds public keys and reads the contract with the free nodes listed in `packages/nextjs/utils/networks.ts`. Visitors can add their own Alchemy and Etherscan keys with the key button at the top of the page. These keys are saved only in their browser.

To run the dApp locally, set `targetNetwork` to `chains.hardhat` in `packages/nextjs/scaffold.config.ts` (anvil uses the same chain id) and run each of these in its own terminal:

```bash
yarn chain
yarn deploy localhost
yarn start
```

Removing shared secrets on a local chain also needs step 1 of [Replacing the first contract](#replacing-the-first-contract).

To deploy to a live network, put `ALCHEMY_API_KEY` in `packages/foundry/.env` and save your deployer wallet in an encrypted keystore. Use `yarn generate` for a new wallet or `cast wallet import deployer --interactive` for an existing one. Then run:

```bash
yarn deploy polygon --account deployer
```

`yarn deploy` also updates the contract address and ABI in the frontend. To verify the contract, put `ETHERSCAN_API_KEY` in the same file and run `yarn verify <address> StAdds --chain polygon`.

To deploy the dApp to Vercel, set the project's Root Directory to `packages/nextjs` and its Node.js version to 22.x once. Then run `yarn vercel --prod` in the repo root, so that Vercel installs the versions from `yarn.lock`.

### Replacing the first contract

The contract on Polygon is older than the code here. The first time you replace it:

1. In `packages/nextjs/pages/your_stadds.tsx` change `args: [undefined]` of `removeSharedSecret` to `args: [undefined, undefined]`, and add `arr.x` after the index in the call of the trash button. Both places have a comment, and `yarn next:check-types` fails until they are changed.
2. The new contract starts empty. Users have to add their public keys again. Shared secrets saved before stay in the [old contract](https://polygonscan.com/address/0x9F3A3E1db87524D75f2A4b6d26c42b39043d4aB5#readContract), and the site links to it after the change.

## Acknowledgment 

Frontend built with [Scaffold-Eth 2](https://github.com/scaffold-eth/scaffold-eth-2).
