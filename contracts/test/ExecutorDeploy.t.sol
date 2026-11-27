// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AlkawariFixture } from "./AlkawariFixture.sol";
import { AlkawariExecutor } from "../src/AlkawariExecutor.sol";
import { Environment } from "../src/AlkawariLimits.sol";
import { TriggerTokenConfig } from "../src/AlkawariTypes.sol";
import { ExecutorConfig } from "../src/ExecutorConfig.sol";

contract ExecutorDeployTest is AlkawariFixture {
    uint8 internal constant EIGHTEEN_DECIMALS = 18;

    function test_D11_revertsDeploymentWhenATriggerTokensDecimalsDifferFromItsActionToken() public {
        vm.expectRevert(abi.encodeWithSelector(ExecutorConfig.DecimalsMismatch.selector, EIGHTEEN_DECIMALS, USDC_DECIMALS));
        _deployWith(TriggerTokenConfig(BASE_SEPOLIA, triggerTokenOnBase, address(usdc), EIGHTEEN_DECIMALS));
    }

    function test_D11_deploysWhenTriggerAndActionDecimalsMatch() public {
        AlkawariExecutor deployed =
            _deployWith(TriggerTokenConfig(BASE_SEPOLIA, triggerTokenOnBase, address(usdc), USDC_DECIMALS));
        assertEq(deployed.triggerEquivalent(BASE_SEPOLIA, triggerTokenOnBase), address(usdc));
    }

    function _deployWith(TriggerTokenConfig memory config_) private returns (AlkawariExecutor) {
        address[] memory actionTokens = new address[](1);
        actionTokens[0] = address(usdc);
        TriggerTokenConfig[] memory triggerTokens = new TriggerTokenConfig[](1);
        triggerTokens[0] = config_;
        return new AlkawariExecutor(
            IPayable(payable(address(proxy))), address(engine), Environment.Testnet, actionTokens, triggerTokens
        );
    }
}
