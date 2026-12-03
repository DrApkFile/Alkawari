// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Vm } from "forge-std/Test.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { IAlkawariExecutorEvents } from "../src/IAlkawari.sol";
import { REACTIVE_IGNORE_TOPIC, TriggerKind } from "../src/AlkawariTypes.sol";
import { DemoNFT } from "../src/demo/DemoNFT.sol";

contract EngineNftWatchTest is AlkawariFixture {
    uint256 internal constant TOKEN_ONE = 1;
    uint256 internal constant TOKEN_ZERO = 0;

    DemoNFT internal nft;
    address internal buyer = makeAddr("buyer");
    bytes32 internal nftSubscriptionId;

    function setUp() public override {
        super.setUp();
        nft = new DemoNFT();
        nft.mint(owner, TOKEN_ONE);
        nft.mint(owner, TOKEN_ZERO);
        nftSubscriptionId = system.subscriptionId(
            address(engine), block.chainid, address(nft), TRANSFER_TOPIC0, uint256(uint160(owner)), REACTIVE_IGNORE_TOPIC,
            REACTIVE_IGNORE_TOPIC
        );
    }

    function test_W31_anNftLeavingTheOwnersWalletReachesOnWatchWithTheReceiverAndTokenIdThenWatched() public {
        uint256 ruleId = _createAndRegister(_nftWatch(address(nft)));
        assertTrue(system.isSubscribed(nftSubscriptionId));
        IReactive.LogRecord memory sent = _ownerSends(buyer, TOKEN_ONE);
        assertEq(sent.opCode, 4);
        assertEq(sent.data.length, 0);
        CallbackRequest[] memory requests = _reactCountingCallbacks(sent);
        assertEq(requests.length, 1);
        bytes32 key = keccak256(abi.encode(block.chainid, sent.txHash, sent.logIndex));
        assertEq(
            requests[0].payload,
            abi.encodeCall(executor.onWatch, (address(0), ruleId, key, buyer, TOKEN_ONE, bytes32(sent.txHash)))
        );
        vm.expectEmit(address(executor));
        emit IAlkawariExecutorEvents.Watched(ruleId, key, buyer, TOKEN_ONE, bytes32(sent.txHash));
        assertTrue(proxy.deliver(address(executor), address(engine), 1_000_000, requests[0].payload));
    }

    function test_W36_forwardsTokenIdZeroAndABurnWithAZeroReceiver() public {
        _createAndRegister(_nftWatch(address(nft)));
        assertEq(_reactCountingCallbacks(_ownerSends(buyer, TOKEN_ZERO)).length, 1);
        vm.recordLogs();
        vm.prank(owner);
        nft.burn(TOKEN_ONE);
        CallbackRequest[] memory burned = _reactCountingCallbacks(_toRecord(vm.getRecordedLogs()[0]));
        assertEq(burned.length, 1);
        (, , , address to,,) = _watchArgs(burned[0].payload);
        assertEq(to, address(0));
    }

    function test_W37_ignoresAnNftArrivingInTheOwnersWalletAndAnNftApprovalByTheOwner() public {
        _createAndRegister(_nftWatch(address(nft)));
        vm.prank(owner);
        nft.transferFrom(owner, buyer, TOKEN_ONE);
        vm.recordLogs();
        vm.prank(buyer);
        nft.transferFrom(buyer, owner, TOKEN_ONE);
        assertEq(_reactCountingCallbacks(_toRecord(vm.getRecordedLogs()[0])).length, 0);
        vm.recordLogs();
        vm.prank(owner);
        nft.approve(buyer, TOKEN_ONE);
        assertEq(_reactCountingCallbacks(_toRecord(vm.getRecordedLogs()[0])).length, 0);
    }

    function test_W02_ignoresTransferLogsFromTheOwnerWithAnErc20OrMalformedShape() public {
        _createAndRegister(_nftWatch(address(nft)));
        IReactive.LogRecord memory erc20Shaped = _erc721Log(TRANSFER_TOPIC0, address(nft), owner, buyer, 7);
        erc20Shaped.opCode = 3;
        erc20Shaped.topic3 = 0;
        erc20Shaped.data = abi.encode(TOKEN_ONE);
        assertEq(_reactCountingCallbacks(erc20Shaped).length, 0);
        IReactive.LogRecord memory threeTopicsNoData = _erc721Log(TRANSFER_TOPIC0, address(nft), owner, buyer, 8);
        threeTopicsNoData.opCode = 3;
        threeTopicsNoData.topic3 = 0;
        assertEq(_reactCountingCallbacks(threeTopicsNoData).length, 0);
        IReactive.LogRecord memory fourTopicsWithData = _erc721Log(TRANSFER_TOPIC0, address(nft), owner, buyer, 9);
        fourTopicsWithData.data = abi.encode(TOKEN_ONE);
        assertEq(_reactCountingCallbacks(fourTopicsWithData).length, 0);
    }

    function test_W38_anErc20TransferToTheOwnerOfAWatchedTokenNeverReachesTheNftPath() public {
        _createAndRegister(_nftWatch(address(nft)));
        uint256 approvalRule = _createAndRegister(_approvalWatch(0));
        IReactive.LogRecord memory toOwner = _transferLog(block.chainid, address(nft), owner, ONE_USDC, 10);
        toOwner.topic1 = uint256(uint160(owner));
        assertEq(_reactCountingCallbacks(toOwner).length, 0);
        CallbackRequest[] memory approved =
            _reactCountingCallbacks(_approvalLog(address(usdc), owner, buyer, ONE_USDC, 11));
        assertEq(approved.length, 1);
        (, uint256 ruleId,,,,) = _watchArgs(approved[0].payload);
        assertEq(ruleId, approvalRule);
    }

    function test_W39_cancellingTheLastNftWatchClosesTheSubscriptionAndLeavesSchedulesAlone() public {
        _createAndRegister(_scheduleRule(TESTNET_MIN_SCHEDULE, ONE_USDC));
        uint256 ruleId = _createAndRegister(_nftWatch(address(nft)));
        assertEq(engine.scheduleCount(), 1);
        _cancelAndRelay(ruleId);
        assertFalse(system.isSubscribed(nftSubscriptionId));
        assertEq(engine.scheduleCount(), 1);
    }

    function test_W40_demoNftAnswersErc165AndRefusesAMintFromAnyoneButItsMinter() public {
        assertTrue(nft.supportsInterface(0x01ffc9a7));
        assertTrue(nft.supportsInterface(0x80ac58cd));
        assertFalse(nft.supportsInterface(0xffffffff));
        assertEq(nft.symbol(), "DEMO");
        vm.prank(owner);
        vm.expectRevert(DemoNFT.NotMinter.selector);
        nft.mint(owner, 5);
    }

    function _ownerSends(address to_, uint256 tokenId_) private returns (IReactive.LogRecord memory) {
        vm.recordLogs();
        vm.prank(owner);
        nft.transferFrom(owner, to_, tokenId_);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1);
        return _toRecord(logs[0]);
    }

    function _watchArgs(bytes memory payload_)
        private
        pure
        returns (address, uint256, bytes32, address, uint256, bytes32)
    {
        bytes memory args = new bytes(payload_.length - 4);
        for (uint256 i; i < args.length; ++i) {
            args[i] = payload_[i + 4];
        }
        return abi.decode(args, (address, uint256, bytes32, address, uint256, bytes32));
    }
}
