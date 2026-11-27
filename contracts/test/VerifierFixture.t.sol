// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { Deploy } from "../script/Deploy.s.sol";
import { MockCallbackProxy } from "./mocks/MockCallbackProxy.sol";
import { MockSystemContract } from "./mocks/MockSystemContract.sol";
import { MockUSDC } from "./mocks/MockUSDC.sol";

struct AcceptedEntry {
    uint256 actionChainId;
    bytes data;
    string id;
}

struct RejectedEntry {
    uint256 actionChainId;
    bytes data;
    string error;
    string id;
    string onchain;
    string verifierCode;
}

contract VerifierFixtureTest is Test {
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant UNICHAIN_SEPOLIA = 1301;
    address internal constant SYSTEM_ADDRESS = 0x8888888888888888888888888888888888888888;
    address internal constant BASE_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address internal constant UNICHAIN_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;
    address internal constant BASE_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant UNICHAIN_USDC = 0x31d0220469e10c4E71834a79b1f276d740d3768F;
    string internal constant FIXTURE = "/test/fixtures/verified-plans.json";

    address internal baseExecutor;
    address internal unichainExecutor;
    string internal json;
    address internal owner;
    uint256 internal fixtureNow;

    function setUp() public {
        vm.etch(SYSTEM_ADDRESS, address(new MockSystemContract()).code);
        vm.etch(BASE_PROXY, address(new MockCallbackProxy()).code);
        vm.etch(UNICHAIN_PROXY, address(new MockCallbackProxy()).code);
        vm.etch(BASE_USDC, address(new MockUSDC()).code);
        vm.etch(UNICHAIN_USDC, address(new MockUSDC()).code);
        Deploy deploy = new Deploy();
        address engine = makeAddr("engine");
        vm.chainId(BASE_SEPOLIA);
        baseExecutor = deploy.deployExecutor(BASE_PROXY, engine, BASE_USDC, 6, 0);
        vm.chainId(UNICHAIN_SEPOLIA);
        unichainExecutor = deploy.deployExecutor(UNICHAIN_PROXY, engine, UNICHAIN_USDC, 6, 0);
        json = vm.readFile(string.concat(vm.projectRoot(), FIXTURE));
        owner = vm.parseJsonAddress(json, ".owner");
        fixtureNow = vm.parseJsonUint(json, ".now");
    }

    function test_createRuleAcceptsEveryPlanTheVerifierAccepted() public {
        AcceptedEntry[] memory entries = abi.decode(vm.parseJson(json, ".accepted"), (AcceptedEntry[]));
        assertEq(entries.length, vm.parseJsonUint(json, ".acceptedCount"));
        assertGt(entries.length, 100, "fixture has too few accepted plans");
        for (uint256 i; i < entries.length; ++i) {
            uint256 snapshot = vm.snapshotState();
            (bool ok, bytes memory returned) = _createRule(entries[i].actionChainId, entries[i].data);
            assertTrue(ok, string.concat(entries[i].id, " reverted"));
            assertEq(abi.decode(returned, (uint256)), 1);
            vm.revertToState(snapshot);
        }
    }

    function test_createRuleRevertsOrAcceptsEachBypassedPlanAsTheFixtureRecords() public {
        RejectedEntry[] memory entries = abi.decode(vm.parseJson(json, ".rejected"), (RejectedEntry[]));
        assertEq(entries.length, vm.parseJsonUint(json, ".rejectedCount"));
        assertGt(entries.length, 0, "fixture has no bypass cases");
        for (uint256 i; i < entries.length; ++i) {
            RejectedEntry memory entry = entries[i];
            uint256 snapshot = vm.snapshotState();
            (bool ok, bytes memory returned) = _createRule(entry.actionChainId, entry.data);
            if (keccak256(bytes(entry.onchain)) == keccak256("reverts")) {
                assertFalse(ok, string.concat(entry.id, " was accepted on-chain"));
                assertEq(bytes4(returned), bytes4(keccak256(bytes(entry.error))), string.concat(entry.id, " reverted with another error"));
            } else {
                assertTrue(ok, string.concat(entry.id, " reverted, but the fixture records that only the verifier refuses it"));
            }
            vm.revertToState(snapshot);
        }
    }

    function _createRule(uint256 chainId_, bytes memory data_) private returns (bool ok_, bytes memory returned_) {
        assertTrue(chainId_ == BASE_SEPOLIA || chainId_ == UNICHAIN_SEPOLIA, "fixture names an unknown chain");
        address executor = chainId_ == BASE_SEPOLIA ? baseExecutor : unichainExecutor;
        vm.chainId(chainId_);
        vm.warp(fixtureNow);
        vm.prank(owner);
        (ok_, returned_) = executor.call(data_);
    }
}
