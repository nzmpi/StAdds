/**
 * Writes the address and the ABI of the last deployment to the frontend.
 * Contracts on other chains are kept as they are.
 */
const fs = require("fs");
const path = require("path");
const prettier = require("prettier");

const TARGET = path.join(__dirname, "../../nextjs/generated/deployedContracts.ts");
const BROADCASTS = path.join(__dirname, "../broadcast/Deploy.s.sol");
const NAMES = {
  1: "mainnet",
  10: "optimism",
  137: "polygon",
  31337: "localhost",
  42161: "arbitrum",
  11155111: "sepolia",
};

const deployments = fs
  .readdirSync(BROADCASTS)
  .map(chainId => ({ chainId, file: path.join(BROADCASTS, chainId, "run-latest.json") }))
  .filter(({ file }) => fs.existsSync(file))
  .sort((a, b) => fs.statSync(b.file).mtimeMs - fs.statSync(a.file).mtimeMs);
const { chainId, file } = deployments[0];

const { transactions, receipts } = JSON.parse(fs.readFileSync(file, "utf8"));
const contracts = {};
for (const { transactionType, contractName, contractAddress, hash } of transactions) {
  if (transactionType !== "CREATE") continue;
  const receipt = receipts.find(({ transactionHash }) => transactionHash === hash);
  if (Number(receipt?.status) !== 1) throw new Error(`${contractName} was not deployed on chain ${chainId}`);
  const artifact = path.join(__dirname, `../out/${contractName}.sol/${contractName}.json`);
  contracts[contractName] = { address: contractAddress, abi: JSON.parse(fs.readFileSync(artifact, "utf8")).abi };
}

const [, current] = fs.readFileSync(TARGET, "utf8").match(/^const contracts = (\{[\s\S]*\}) as const;/);
const all = new Function(`return ${current}`)();
all[chainId] = [{ chainId, name: NAMES[chainId] ?? chainId, contracts }];

// chain ids are written as numbers, not as strings
const json = JSON.stringify(all, null, 2).replace(/^  "(\d+)":/gm, "  $1:");
fs.writeFileSync(
  TARGET,
  prettier.format(`const contracts = ${json} as const;\n\nexport default contracts;`, { parser: "typescript" }),
);
console.log(`Updated chain ${chainId} in ${path.relative(process.cwd(), TARGET)}`);
