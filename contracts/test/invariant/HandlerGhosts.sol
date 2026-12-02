// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

struct FireSnapshot {
    bool inactive;
    bool keyUsedBefore;
    uint256 recipientBefore;
    uint256 ownerBefore;
    uint256 supplyHeldBefore;
}

struct Violations {
    uint256 pulledWhileInactive;
    uint256 paidTwice;
    uint256 overPerRun;
    uint256 refusalMoved;
    uint256 unaccountedMove;
    uint256 callbackReverted;
}

struct CallCounts {
    uint256 created;
    uint256 createReverted;
    uint256 fired;
    uint256 executed;
    uint256 notified;
    uint256 paused;
    uint256 resumed;
    uint256 cancelled;
    uint256 daysCrossed;
    uint256 allowanceChanged;
    uint256 fundsMoved;
    uint256 replays;
    mapping(uint8 reason => uint256 count) refusedByReason;
}

abstract contract HandlerGhosts {
    uint256[] public ruleIds;
    mapping(uint256 ruleId => mapping(uint256 day => uint256 pulled)) public pulledOnDay;
    mapping(uint256 ruleId => uint256[] daysWithPulls) internal daysPaid;
    mapping(uint256 ruleId => mapping(bytes32 key => bool paid)) internal paidKey;
    uint256 public totalPulled;
    uint256 internal lastDay;
    bool internal failNextTransfer;
    Violations public violations;
    CallCounts internal calls;

    function ruleCountSeen() external view returns (uint256) {
        return ruleIds.length;
    }

    function daysPaidFor(uint256 ruleId_) external view returns (uint256[] memory) {
        return daysPaid[ruleId_];
    }

    function refusedFor(uint8 reason_) external view returns (uint256) {
        return calls.refusedByReason[reason_];
    }

    function callCounts()
        external
        view
        returns (uint256[12] memory counts_)
    {
        counts_ = [
            calls.created,
            calls.createReverted,
            calls.fired,
            calls.executed,
            calls.notified,
            calls.paused,
            calls.resumed,
            calls.cancelled,
            calls.daysCrossed,
            calls.allowanceChanged,
            calls.fundsMoved,
            calls.replays
        ];
    }
}
