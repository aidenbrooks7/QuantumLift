// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title QuantumLiftCampaign
/// @notice A single ETH fundraising campaign that stores per-user contributions and total raised as FHE-encrypted values.
contract QuantumLiftCampaign is ZamaEthereumConfig {
    address public immutable creator;
    string public campaignName;
    uint64 public immutable goalWei;
    uint64 public immutable endTime;

    bool public ended;

    euint64 private _totalRaised;
    mapping(address => euint64) private _contributions;
    address[] private _contributors;
    mapping(address => bool) private _hasContributed;

    event ContributionReceived(address indexed contributor, uint256 amountWei);
    event CampaignEnded(address indexed creator, uint256 withdrawnWei);

    error CampaignAlreadyEnded();
    error CampaignExpired(uint256 nowTs, uint256 endTs);
    error InvalidGoal();
    error InvalidEndTime();
    error InvalidContribution();
    error NotCreator(address caller);

    constructor(address creator_, string memory name_, uint64 goalWei_, uint64 endTime_) {
        if (creator_ == address(0)) revert NotCreator(address(0));
        if (goalWei_ == 0) revert InvalidGoal();
        if (endTime_ <= block.timestamp) revert InvalidEndTime();

        creator = creator_;
        campaignName = name_;
        goalWei = goalWei_;
        endTime = endTime_;

        _totalRaised = FHE.asEuint64(0);
        FHE.allowThis(_totalRaised);
        FHE.allow(_totalRaised, creator);
        FHE.makePubliclyDecryptable(_totalRaised);
    }

    receive() external payable {
        revert InvalidContribution();
    }

    /// @notice Contribute ETH to the campaign and update encrypted accounting.
    /// @dev The contributed amount is provided as an external encrypted input validated by the FHEVM.
    function contribute(externalEuint64 encryptedAmount, bytes calldata inputProof) external payable {
        if (ended) revert CampaignAlreadyEnded();
        if (block.timestamp >= endTime) revert CampaignExpired(block.timestamp, endTime);
        if (msg.value == 0) revert InvalidContribution();
        if (msg.value > type(uint64).max) revert InvalidContribution();

        if (!_hasContributed[msg.sender]) {
            _hasContributed[msg.sender] = true;
            _contributors.push(msg.sender);
        }

        euint64 validatedAmount = FHE.fromExternal(encryptedAmount, inputProof);

        euint64 previous = _contributions[msg.sender];
        if (euint64.unwrap(previous) == bytes32(0)) {
            previous = FHE.asEuint64(0);
        }

        _contributions[msg.sender] = FHE.add(previous, validatedAmount);
        _totalRaised = FHE.add(_totalRaised, validatedAmount);

        FHE.allowThis(_contributions[msg.sender]);
        FHE.allow(_contributions[msg.sender], msg.sender);

        FHE.allowThis(_totalRaised);
        FHE.allow(_totalRaised, creator);
        FHE.makePubliclyDecryptable(_totalRaised);

        emit ContributionReceived(msg.sender, msg.value);
    }

    /// @notice End the campaign early (or any time) and withdraw all ETH to the creator.
    function endAndWithdraw() external {
        if (msg.sender != creator) revert NotCreator(msg.sender);
        if (ended) revert CampaignAlreadyEnded();

        ended = true;
        uint256 amount = address(this).balance;
        (bool ok,) = creator.call{value: amount}("");
        require(ok, "ETH_TRANSFER_FAILED");

        emit CampaignEnded(creator, amount);
    }

    /// @notice Return campaign encrypted total raised (publicly decryptable).
    function getTotalRaised() external view returns (euint64) {
        return _totalRaised;
    }

    /// @notice Return encrypted contribution for a specific user.
    function getContribution(address user) external view returns (euint64) {
        return _contributions[user];
    }

    /// @notice Return the contributor addresses recorded so far.
    function getContributors() external view returns (address[] memory) {
        return _contributors;
    }

    /// @notice Return whether the campaign is currently accepting contributions.
    function isActive() external view returns (bool) {
        return !ended && block.timestamp < endTime;
    }
}
