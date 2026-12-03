// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { REACTIVE_IGNORE_TOPIC, RuleInput, TriggerKind } from "../src/AlkawariTypes.sol";

contract EngineWatchTest is AlkawariFixture {
    uint256 internal constant THRESHOLD = 2_000_000;
    uint256 internal constant TX = 0xabc;

    address internal spender = makeAddr("spender");
    bytes32 internal watchKey;
    bytes32 internal approvalSubscriptionId;

    function setUp() public override {
        super.setUp();
        uint256 ownerTopic = uint256(uint160(owner));
        watchKey = engine.watchKeyFor(TriggerKind.APPROVAL_GIVEN, block.chainid, address(usdc), ownerTopic);
        approvalSubscriptionId = system.subscriptionId(
            address(engine), block.chainid, address(usdc), APPROVAL_TOPIC0, ownerTopic, REACTIVE_IGNORE_TOPIC,
            REACTIVE_IGNORE_TOPIC
        );
    }

    function test_W00_subscribesToTheOwnersApprovalsOnTheTokenAndForwardsOnWatch() public {
        uint256 ruleId = _createAndRegister(_approvalWatch(THRESHOLD));
        assertTrue(system.isSubscribed(approvalSubscriptionId));
        assertEq(engine.subscriptionSize(watchKey), 1);
        CallbackRequest[] memory sent =
            _reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD, TX));
        assertEq(sent.length, 1);
        assertEq(sent[0].recipient, address(executor));
        bytes32 triggerKey = keccak256(abi.encode(block.chainid, TX, uint256(2)));
        bytes memory expected =
            abi.encodeCall(executor.onWatch, (address(0), ruleId, triggerKey, spender, THRESHOLD, bytes32(TX)));
        assertEq(sent[0].payload, expected);
    }

    function test_W06_forwardsAnApprovalOfExactlyTheThresholdButNotOneBelow() public {
        _createAndRegister(_approvalWatch(THRESHOLD));
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD - 1, TX)).length, 0);
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD, TX)).length, 1);
    }

    function test_W05_neverForwardsARevokeEvenWithAZeroThreshold() public {
        _createAndRegister(_approvalWatch(0));
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, 0, TX)).length, 0);
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, 1, TX)).length, 1);
    }

    function test_W03_ignoresAnErc721ShapedApprovalFromTheOwnerOnTheSameContract() public {
        _createAndRegister(_approvalWatch(0));
        IReactive.LogRecord memory nftApproval = _erc721Log(APPROVAL_TOPIC0, address(usdc), owner, spender, TX);
        assertEq(_reactCountingCallbacks(nftApproval).length, 0);
        IReactive.LogRecord memory wideData = _approvalLog(address(usdc), owner, spender, THRESHOLD, TX);
        wideData.data = abi.encode(THRESHOLD, THRESHOLD);
        assertEq(_reactCountingCallbacks(wideData).length, 0);
        IReactive.LogRecord memory threeTopicsNoData = _approvalLog(address(usdc), owner, spender, THRESHOLD, TX);
        threeTopicsNoData.data = "";
        assertEq(_reactCountingCallbacks(threeTopicsNoData).length, 0);
    }

    function test_W04_ignoresApprovalsByAnotherOwnerAndTransfersFromTheOwner() public {
        _createAndRegister(_approvalWatch(0));
        address stranger = makeAddr("stranger");
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), stranger, owner, THRESHOLD, TX)).length, 0);
        IReactive.LogRecord memory transferFromOwner = _approvalLog(address(usdc), owner, spender, THRESHOLD, TX);
        transferFromOwner.topic0 = TRANSFER_TOPIC0;
        assertEq(_reactCountingCallbacks(transferFromOwner).length, 0);
    }

    function test_W23_aPaymentToTheOwnerReachesOnlyTheMoneyRuleAndAnApprovalOnlyTheWatch() public {
        uint256 moneyRule = _createAndRegister(_localFixedRule());
        uint256 watchRule = _createAndRegister(_approvalWatch(0));
        CallbackRequest[] memory paid =
            _reactCountingCallbacks(_transferLog(block.chainid, address(usdc), owner, THRESHOLD, TX));
        assertEq(paid.length, 1);
        (, uint256 paidRule,,) = _decodePayload(paid[0].payload);
        assertEq(paidRule, moneyRule);
        assertEq(bytes4(paid[0].payload), executor.onTrigger.selector);
        CallbackRequest[] memory approved =
            _reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD, TX));
        assertEq(approved.length, 1);
        assertEq(bytes4(approved[0].payload), executor.onWatch.selector);
        (, uint256 approvedRule) = _ruleOfWatchPayload(approved[0].payload);
        assertEq(approvedRule, watchRule);
    }

    function test_W24_sharesOneSubscriptionPerOwnerAndTokenAndClosesItAfterTheLastCancel() public {
        uint256 first = _createAndRegister(_approvalWatch(0));
        uint256 second = _createAndRegister(_approvalWatch(THRESHOLD));
        assertEq(engine.subscriptionSize(watchKey), 2);
        assertEq(engine.scheduleCount(), 0);
        _cancelAndRelay(first);
        assertTrue(system.isSubscribed(approvalSubscriptionId));
        CallbackRequest[] memory sent =
            _reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD, TX));
        assertEq(sent.length, 1);
        (, uint256 forwarded) = _ruleOfWatchPayload(sent[0].payload);
        assertEq(forwarded, second);
        _cancelAndRelay(second);
        assertFalse(system.isSubscribed(approvalSubscriptionId));
        assertEq(engine.subscriptionSize(watchKey), 0);
    }

    function test_W25_dropsAnExpiredWatchOnTheNextApprovalAndClosesTheSubscription() public {
        uint256 ruleId = _createAndRegister(_approvalWatch(0));
        vm.warp(executor.getRule(ruleId).expiresAt);
        assertEq(_reactCountingCallbacks(_approvalLog(address(usdc), owner, spender, THRESHOLD, TX)).length, 0);
        assertFalse(system.isSubscribed(approvalSubscriptionId));
    }

    function _localFixedRule() private view returns (RuleInput memory input_) {
        input_ = _fixedRule(ONE_USDC);
        input_.triggerChainId = block.chainid;
        input_.triggerToken = address(usdc);
    }

    function _ruleOfWatchPayload(bytes memory payload_) private pure returns (address reactive_, uint256 ruleId_) {
        bytes memory args = new bytes(payload_.length - 4);
        for (uint256 i; i < args.length; ++i) {
            args[i] = payload_[i + 4];
        }
        (reactive_, ruleId_,,,,) = abi.decode(args, (address, uint256, bytes32, address, uint256, bytes32));
    }
}
