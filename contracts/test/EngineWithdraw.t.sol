// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {AbstractPayer} from "@reactive/src/base/AbstractPayer.sol";
import {AlkawariFixture} from "./AlkawariFixture.sol";
import {AlkawariEngine} from "../src/AlkawariEngine.sol";
import {EngineRegistry} from "../src/EngineRegistry.sol";

contract EngineWithdrawTest is AlkawariFixture {
    event Withdrawn(address indexed recipient, uint256 amount);

    uint256 internal constant ENGINE_FUNDS = 1 ether;
    uint256 internal constant PART = 0.25 ether;

    address payable internal treasury = payable(makeAddr("treasury"));

    function setUp() public override {
        super.setUp();
        vm.deal(address(engine), ENGINE_FUNDS);
    }

    function test_D14_theOwnerWithdrawsPartOfTheEngineBalanceToARecipient() public {
        vm.expectEmit(address(engine));
        emit Withdrawn(treasury, PART);
        engine.withdraw(treasury, PART);
        assertEq(treasury.balance, PART);
        assertEq(address(engine).balance, ENGINE_FUNDS - PART);
    }

    function test_D14_theOwnerCanWithdrawTheWholeBalance() public {
        engine.withdraw(treasury, ENGINE_FUNDS);
        assertEq(address(engine).balance, 0);
        assertEq(treasury.balance, ENGINE_FUNDS);
    }

    function test_D14_refusesAWithdrawFromANonOwnerAndMovesNothing() public {
        address stranger = makeAddr("stranger");
        vm.prank(stranger);
        vm.expectRevert(EngineRegistry.NotOwner.selector);
        engine.withdraw(payable(stranger), PART);
        assertEq(address(engine).balance, ENGINE_FUNDS);
        assertEq(stranger.balance, 0);
    }

    function test_D14_refusesToWithdrawMoreThanTheBalance() public {
        vm.expectRevert(
            abi.encodeWithSelector(AbstractPayer.InsufficientFunds.selector, ENGINE_FUNDS + 1, ENGINE_FUNDS)
        );
        engine.withdraw(treasury, ENGINE_FUNDS + 1);
        assertEq(address(engine).balance, ENGINE_FUNDS);
    }

    function test_D14_refusesToWithdrawToTheZeroAddress() public {
        vm.expectRevert(AlkawariEngine.WithdrawToZeroAddress.selector);
        engine.withdraw(payable(address(0)), PART);
    }

    function test_D14_stillRegistersAndForwardsARuleAfterAWithdraw() public {
        engine.withdraw(treasury, PART);
        uint256 ruleId = _createAndRegister(_fixedRule(ONE_USDC));
        CallbackRequest[] memory requests =
            _reactCountingCallbacks(_transferLog(BASE_SEPOLIA, triggerTokenOnBase, owner, ONE_USDC, 1));
        assertEq(requests.length, 1);
        (, uint256 id, uint256 observed, bytes32 key) = _decodePayload(requests[0].payload);
        assertEq(id, ruleId);
        uint256 balanceBefore = usdc.balanceOf(savings);
        _deliver(id, observed, key);
        assertEq(usdc.balanceOf(savings), balanceBefore + ONE_USDC);
    }
}
