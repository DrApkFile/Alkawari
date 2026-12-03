// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariFixture } from "./AlkawariFixture.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { ActionKind, REACTIVE_IGNORE_TOPIC, RuleInput, RuleView, TriggerKind } from "../src/AlkawariTypes.sol";
import { DemoNFT } from "../src/demo/DemoNFT.sol";
import {
    AnswersShort,
    AnswersWithTwo,
    BurnsAllGasOnSupportsInterface,
    RevertsOnSupportsInterface,
    SaysOnlyErc165,
    SaysYesToEverything
} from "./mocks/Erc165Mocks.sol";

contract ExecutorNftWatchTest is AlkawariFixture {
    uint256 internal constant CREATE_GAS_CAP = 1_000_000;

    DemoNFT internal nft;

    function setUp() public override {
        super.setUp();
        nft = new DemoNFT();
    }

    function test_W31_createsAnNftWatchOnAContractThatPassesTheErc165Checks() public {
        RuleInput memory input = _nftWatch(address(nft));
        vm.expectEmit(true, true, true, true, address(executor));
        emit IAlkawariExecutorEvents.RuleCreated(
            1, owner, TriggerKind.NFT_SENT, block.chainid, address(nft), uint256(uint160(owner)), REACTIVE_IGNORE_TOPIC,
            0, 0, 0, input.expiresAt
        );
        uint256 ruleId = _create(input);
        RuleView memory rule = executor.getRule(ruleId);
        assertEq(rule.triggerContract, address(nft));
        assertEq(rule.subscriptionKey, keccak256(abi.encode(TriggerKind.NFT_SENT, block.chainid, address(nft), owner)));
        assertEq(executor.activeWatchesByOwner(owner), 1);
    }

    function test_W10_refusesNotAnNftForUsdcAnEoaAndAContractThatIsOnlyErc165() public {
        _expectNotAnNft(address(usdc));
        _expectNotAnNft(makeAddr("eoa"));
        _expectNotAnNft(address(new SaysOnlyErc165()));
    }

    function test_W09_refusesNotAnNftForAContractThatSaysYesToEveryInterface() public {
        _expectNotAnNft(address(new SaysYesToEverything()));
    }

    function test_W32_refusesNotAnNftForRevertingNonBooleanAndShortAnswers() public {
        _expectNotAnNft(address(new RevertsOnSupportsInterface()));
        _expectNotAnNft(address(new AnswersWithTwo()));
        _expectNotAnNft(address(new AnswersShort()));
    }

    function test_W33_aGasBurningSupportsInterfaceIsRefusedWithinABoundedBudget() public {
        address burner = address(new BurnsAllGasOnSupportsInterface());
        vm.prank(owner);
        (bool ok, bytes memory returned) =
            address(executor).call{ gas: CREATE_GAS_CAP }(abi.encodeCall(executor.createRule, (_nftWatch(burner))));
        assertFalse(ok);
        assertEq(returned, abi.encodeWithSelector(ExecutorConfig.NotAnNft.selector, burner));
    }

    function test_W07_revertsAlertOnlyTriggerForAMoneyActionOnAnNftWatchBeforeAnyInterfaceCheck() public {
        RuleInput memory input = _fixedRule(ONE_USDC);
        input.triggerKind = TriggerKind.NFT_SENT;
        input.triggerChainId = block.chainid;
        input.triggerToken = address(new SaysYesToEverything());
        input.minAmount = 0;
        _expectCreateReverts(input, abi.encodeWithSelector(ExecutorConfig.AlertOnlyTrigger.selector));
    }

    function test_W08_revertsWatchCrossChainForAnNftOnAnotherChain() public {
        RuleInput memory input = _nftWatch(address(nft));
        input.triggerChainId = BASE_SEPOLIA;
        _expectCreateReverts(input, abi.encodeWithSelector(ExecutorConfig.WatchCrossChain.selector));
    }

    function test_W34_revertsTriggerInvalidForAnNftWatchWithAThresholdOrAnInterval() public {
        RuleInput memory withThreshold = _nftWatch(address(nft));
        withThreshold.minAmount = 1;
        _expectCreateReverts(withThreshold, abi.encodeWithSelector(ExecutorConfig.TriggerInvalid.selector));
        RuleInput memory withInterval = _nftWatch(address(nft));
        withInterval.everySeconds = TESTNET_MIN_SCHEDULE;
        _expectCreateReverts(withInterval, abi.encodeWithSelector(ExecutorConfig.TriggerInvalid.selector));
    }

    function test_W13_nftAndApprovalWatchesShareTheFourPerOwnerLimit() public {
        _create(_nftWatch(address(nft)));
        _create(_nftWatch(address(new DemoNFT())));
        _create(_approvalWatch(0));
        _create(_approvalWatch(1));
        _expectCreateReverts(_nftWatch(address(new DemoNFT())), abi.encodeWithSelector(ExecutorConfig.CapacityReached.selector));
    }

    function test_W35_getRuleReturnsEveryFieldOfAnNftWatch() public {
        RuleInput memory input = _nftWatch(address(nft));
        input.maxRuns = 3;
        uint256 ruleId = _create(input);
        RuleView memory got = executor.getRule(ruleId);
        assertEq(got.owner, owner);
        assertEq(got.triggerKind, TriggerKind.NFT_SENT);
        assertEq(got.triggerChainId, block.chainid);
        assertEq(got.triggerContract, address(nft));
        assertEq(got.minAmount + got.everySeconds + got.firstRunAt, 0);
        assertEq(got.actionKind, ActionKind.NOTIFY);
        assertEq(got.expiresAt, input.expiresAt);
        assertEq(got.maxRuns, 3);
        assertEq(got.createdAt, block.timestamp);
    }

    function _expectNotAnNft(address target_) private {
        _expectCreateReverts(_nftWatch(target_), abi.encodeWithSelector(ExecutorConfig.NotAnNft.selector, target_));
    }

    function _expectCreateReverts(RuleInput memory input_, bytes memory error_) private {
        vm.prank(owner);
        vm.expectRevert(error_);
        executor.createRule(input_);
    }
}
