// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StAdds} from "../contracts/StAdds.sol";
import {IStAdds} from "../contracts/interfaces/IStAdds.sol";

contract StAddsTest is Test {
    uint256 constant PRIVATE_KEY = 0x2222222222222222222222222222222222222222222222222222222222222222;
    address receiver = vm.addr(PRIVATE_KEY);
    StAdds stAdds;

    function setUp() public {
        stAdds = new StAdds();
    }

    function checkStealth(string memory secret, address expectedAddress) internal view {
        (bytes32 x, bytes32 y) = publicKey();
        (address stealthAddress, bytes32 secretX, bytes32 secretY) = stAdds.getStealthAddressFromPublicKey(x, y, secret);
        assertEq(stealthAddress, expectedAddress);

        bytes32 stealthPrivateKey = stAdds.getStealthPrivateKey(bytes32(PRIVATE_KEY), secretX, secretY);
        assertEq(vm.addr(uint256(stealthPrivateKey)), stealthAddress);
    }

    function publicKey() internal pure returns (bytes32, bytes32) {
        return (
            0x466d7fcae563e5cb09a0d1870bb580344804617879a14949cf22285f1bae3f27,
            0x6728176c3c6431f8eeda4538dc37c865e2784f3a9e77d044f33e407797e1278a
        );
    }

    // The same values are checked for the frontend in packages/nextjs/test/stealth.test.ts
    function test_receiverGetsKeyOfStealthAddress() public view {
        checkStealth("hello", 0xAA238C3Ee88D4f9Bfc52c6f852630D72e1252d80);
        checkStealth("s192", 0xC68aFF120cbeA6EA5708F92c3222E6169D913988);
    }

    function test_addPublicKey() public {
        (bytes32 x, bytes32 y) = publicKey();
        vm.expectRevert(IStAdds.NotSender.selector);
        stAdds.addPublicKey(x, y);

        vm.startPrank(receiver);
        stAdds.addPublicKey(x, y);
        assertEq(stAdds.getPublicKey(receiver).x, x);
        stAdds.removePublicKey();
        assertEq(stAdds.getPublicKey(receiver).x, 0);
    }

    function test_sharedSecretCooldown() public {
        stAdds.addSharedSecret(receiver, bytes32(uint256(1)), bytes32(uint256(1)));
        vm.expectRevert(IStAdds.SharedSecretCooldown.selector);
        stAdds.addSharedSecret(receiver, bytes32(uint256(2)), bytes32(uint256(2)));
        skip(stAdds.timeLock());
        stAdds.addSharedSecret(receiver, bytes32(uint256(2)), bytes32(uint256(2)));
    }

    function test_removesWithoutGapsAndReturnsPages() public {
        for (uint256 i = 1; i <= 3; ++i) {
            vm.prank(address(uint160(i)));
            stAdds.addSharedSecret(receiver, bytes32(i), bytes32(i));
        }
        assertPage(0, 2, "12");
        assertPage(2, 2, "3");
        assertPage(3, 2, "");

        vm.startPrank(receiver);
        stAdds.removeSharedSecret(0, bytes32(uint256(1)));
        assertPage(0, 10, "32");
        // the last one has moved, its old index must not remove anything else
        vm.expectRevert(IStAdds.WrongIndex.selector);
        stAdds.removeSharedSecret(1, bytes32(uint256(3)));
        stAdds.removeSharedSecret(1, bytes32(uint256(2)));
        assertPage(0, type(uint256).max, "3");
        assertEq(stAdds.getSharedSecrets(receiver).length, 1);
        vm.expectRevert(IStAdds.WrongIndex.selector);
        stAdds.removeSharedSecret(1, bytes32(uint256(2)));
    }

    function assertPage(uint256 offset, uint256 limit, string memory expected) internal view {
        IStAdds.SharedSecret[] memory page = stAdds.getSharedSecretsPage(receiver, offset, limit);
        bytes memory actual;
        for (uint256 i; i < page.length; ++i) {
            actual = bytes.concat(actual, bytes(vm.toString(uint256(page[i].x))));
        }
        assertEq(string(actual), expected);
    }
}
