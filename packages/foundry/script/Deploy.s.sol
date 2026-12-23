// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {StAdds} from "../contracts/StAdds.sol";

contract Deploy is Script {
    // the first anvil account, its key is public
    uint256 constant ANVIL_KEY = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;

    function run() external {
        if (block.chainid == 31337) vm.startBroadcast(ANVIL_KEY);
        // uses the wallet from the command line, e.g. --account deployer
        else vm.startBroadcast();
        new StAdds();
        vm.stopBroadcast();
    }
}
