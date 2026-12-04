#!/usr/bin/env bash

BASE_USDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e
UNI_USDC=0x31d0220469e10c4E71834a79b1f276d740d3768F
RECIPIENT=0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b
D2_BASE_EXECUTOR=0x697ee576c5909c06Cf2326924d31a8b0a2273750
D2_UNI_EXECUTOR=0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a
BASE_LOGS=https://base-sepolia-rpc.publicnode.com
UNI_LOGS=https://unichain-sepolia-rpc.publicnode.com
LASNA_LOGS=https://lasna-rpc.rnk.dev/
LOG_RANGE=5000
ONE_USDC=1000000
PAYMENT=500000
APPROVAL_MIN=2000000
APPROVAL_ABOVE=3000000
APPROVAL_BELOW=1000000
EXECUTOR_ALLOWANCE=5000000
REFUSED_DAILY_CAP=8
NFT_TOKEN=1
SECONDS_BEFORE_MIDNIGHT=1800
REGISTERED="RuleRegistered(uint256 indexed,address indexed,uint256 indexed,uint256)"
EXECUTED="RuleExecuted(uint256 indexed,bytes32 indexed,uint256)"
REFUSED="RuleRefused(uint256 indexed,bytes32 indexed,uint8)"
ENGINE3_BLOCK=$(jq -r '.["5318007"].deployBlock' addresses.json)
BASE_BLOCK=$(jq -r '.["84532"].deployBlock' addresses.json)
UNI_BLOCK=$(jq -r '.["1301"].deployBlock' addresses.json)
WATCHED="Watched(uint256 indexed,bytes32 indexed,address indexed,uint256,bytes32)"
