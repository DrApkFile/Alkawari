// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

interface IERC721Receiver {
    /// @notice ERC-721 receiver hook.
    function onERC721Received(address operator_, address from_, uint256 tokenId_, bytes calldata data_)
        external
        returns (bytes4);
}

/// @title DEMO ONLY: a minimal ERC-721 for Alkawari's testnet NFT-watch proofs. Not a product contract; holds no value.
contract DemoNFT {
    /// @notice ERC-721 transfer; tokenId is indexed (LOG4, empty data).
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    /// @notice ERC-721 single-token approval.
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    /// @notice ERC-721 operator approval.
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    error NotMinter();
    error NotAuthorized();
    error InvalidToken();
    error InvalidReceiver();

    string public constant name = "Alkawari DEMO NFT (testnet only)";
    string public constant symbol = "DEMO";
    bytes4 internal constant ERC165_ID = 0x01ffc9a7;
    bytes4 internal constant ERC721_ID = 0x80ac58cd;
    bytes4 internal constant ERC721_RECEIVED = 0x150b7a02;

    address public immutable minter;
    mapping(uint256 tokenId => address holder) public ownerOf;
    mapping(address holder => uint256 count) public balanceOf;
    mapping(uint256 tokenId => address approved) public getApproved;
    mapping(address holder => mapping(address operator => bool approved)) public isApprovedForAll;

    constructor() {
        minter = msg.sender;
    }

    /// @notice ERC-165: true for ERC-165 and ERC-721; false for everything else, including 0xffffffff.
    function supportsInterface(bytes4 interfaceId_) external pure returns (bool) {
        return interfaceId_ == ERC165_ID || interfaceId_ == ERC721_ID;
    }

    /// @notice Minter only: create tokenId_ for to_.
    function mint(address to_, uint256 tokenId_) external {
        if (msg.sender != minter) revert NotMinter();
        if (to_ == address(0)) revert InvalidReceiver();
        if (ownerOf[tokenId_] != address(0)) revert InvalidToken();
        ownerOf[tokenId_] = to_;
        balanceOf[to_] += 1;
        emit Transfer(address(0), to_, tokenId_);
    }

    /// @notice The holder burns tokenId_.
    function burn(uint256 tokenId_) external {
        address holder = ownerOf[tokenId_];
        if (holder != msg.sender) revert NotAuthorized();
        _move(holder, address(0), tokenId_);
    }

    /// @notice ERC-721 approve.
    function approve(address approved_, uint256 tokenId_) external {
        address holder = ownerOf[tokenId_];
        if (msg.sender != holder && !isApprovedForAll[holder][msg.sender]) revert NotAuthorized();
        getApproved[tokenId_] = approved_;
        emit Approval(holder, approved_, tokenId_);
    }

    /// @notice ERC-721 setApprovalForAll.
    function setApprovalForAll(address operator_, bool approved_) external {
        isApprovedForAll[msg.sender][operator_] = approved_;
        emit ApprovalForAll(msg.sender, operator_, approved_);
    }

    /// @notice ERC-721 transferFrom.
    function transferFrom(address from_, address to_, uint256 tokenId_) public {
        if (ownerOf[tokenId_] != from_ || from_ == address(0)) revert InvalidToken();
        if (to_ == address(0)) revert InvalidReceiver();
        bool allowed =
            msg.sender == from_ || getApproved[tokenId_] == msg.sender || isApprovedForAll[from_][msg.sender];
        if (!allowed) revert NotAuthorized();
        _move(from_, to_, tokenId_);
    }

    /// @notice ERC-721 safeTransferFrom without data.
    function safeTransferFrom(address from_, address to_, uint256 tokenId_) external {
        safeTransferFrom(from_, to_, tokenId_, "");
    }

    /// @notice ERC-721 safeTransferFrom; a contract receiver must return onERC721Received's selector.
    function safeTransferFrom(address from_, address to_, uint256 tokenId_, bytes memory data_) public {
        transferFrom(from_, to_, tokenId_);
        if (to_.code.length == 0) return;
        if (IERC721Receiver(to_).onERC721Received(msg.sender, from_, tokenId_, data_) != ERC721_RECEIVED) {
            revert InvalidReceiver();
        }
    }

    function _move(address from_, address to_, uint256 tokenId_) private {
        delete getApproved[tokenId_];
        balanceOf[from_] -= 1;
        if (to_ != address(0)) balanceOf[to_] += 1;
        ownerOf[tokenId_] = to_;
        emit Transfer(from_, to_, tokenId_);
    }
}
