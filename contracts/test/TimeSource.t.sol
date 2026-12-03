// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";

contract TimeSourceTest is Test {
    function test_A06_contractSourcesNeverReadBlockNumber() public view {
        string[11] memory files = [
            "src/AlkawariEngine.sol",
            "src/AlkawariExecutor.sol",
            "src/AlkawariLimits.sol",
            "src/AlkawariTypes.sol",
            "src/EngineRefs.sol",
            "src/EngineRegistry.sol",
            "src/EngineRuleSet.sol",
            "src/EngineWatch.sol",
            "src/ExecutorChecks.sol",
            "src/ExecutorConfig.sol",
            "src/ExecutorRuleBook.sol"
        ];
        for (uint256 i; i < files.length; ++i) {
            assertFalse(vm.contains(vm.readFile(files[i]), "block.number"), files[i]);
        }
    }
}
