// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { RefusalReason } from "../src/AlkawariTypes.sol";

contract FullLoopTest is AlkawariFixture, IAlkawariExecutorEvents {
    function test_runsCreateRuleThroughEngineAndProxyToAPercentTransferThenRefusesOverCap() public {
        uint256 ruleId = _createAndRegister(_percentRule(1000));
        _relayTransfer(250 * ONE_USDC, 1);
        assertEq(usdc.balanceOf(savings), 25 * ONE_USDC);
        bytes32 overCapKey = keccak256(abi.encode(BASE_SEPOLIA, uint256(2), uint256(1)));
        CallbackRequest memory request = _engineRequestFor(5_000 * ONE_USDC, 2);
        vm.expectEmit(address(executor));
        emit RuleRefused(ruleId, overCapKey, RefusalReason.PER_RUN_CAP);
        assertTrue(proxy.deliver(request.recipient, request.sender, request.gasLimit, request.payload));
        assertEq(usdc.balanceOf(savings), 25 * ONE_USDC);
    }

    function test_runsAScheduleRuleThroughCronEngineAndProxy() public {
        uint256 ruleId = _createAndRegister(_scheduleRule(600, 3 * ONE_USDC));
        vm.warp(block.timestamp + 600);
        CallbackRequest[] memory requests = _reactCountingCallbacks(_cronLog());
        assertEq(requests.length, 1);
        vm.expectEmit(true, false, false, true, address(executor));
        emit RuleExecuted(ruleId, bytes32(0), 3 * ONE_USDC);
        assertTrue(proxy.deliver(requests[0].recipient, requests[0].sender, requests[0].gasLimit, requests[0].payload));
        assertEq(usdc.balanceOf(savings), 3 * ONE_USDC);
    }

    function _relayTransfer(uint256 value_, uint256 txHash_) private {
        CallbackRequest memory request = _engineRequestFor(value_, txHash_);
        assertTrue(proxy.deliver(request.recipient, request.sender, request.gasLimit, request.payload));
    }

    function _engineRequestFor(uint256 value_, uint256 txHash_) private returns (CallbackRequest memory) {
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, value_, txHash_));
        assertEq(requests.length, 1);
        assertEq(requests[0].sender, address(engine));
        return requests[0];
    }
}
