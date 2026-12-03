// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AlkawariEngine } from "../../src/AlkawariEngine.sol";
import { Environment } from "../../src/AlkawariLimits.sol";

contract EngineHarness is AlkawariEngine {
    constructor() AlkawariEngine(Environment.Testnet) {}

    function plantTriggerRef(uint8 kind_, uint256 chainId_, address executor_, uint256 ruleId_, bytes32 key_) external {
        RuleRef[] storage refs = _subscriptions[key_].refs;
        refs.push(RuleRef({ chainId: chainId_, executor: executor_, ruleId: ruleId_, minAmount: 0, expiresAt: type(uint256).max }));
        _locations[_refId(chainId_, executor_, ruleId_)] =
            Location({ kind: kind_, indexPlusOne: uint32(refs.length), subscriptionKey: key_ });
    }

    function unregister(uint256 chainId_, address executor_, uint256 ruleId_) external {
        _unregister(chainId_, executor_, ruleId_);
    }

    function locationOf(uint256 chainId_, address executor_, uint256 ruleId_) external view returns (Location memory) {
        return _locations[_refId(chainId_, executor_, ruleId_)];
    }

    function refAt(bytes32 key_, uint256 index_) external view returns (RuleRef memory) {
        return _subscriptions[key_].refs[index_];
    }
}
