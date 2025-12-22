// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {QuantumLiftCampaign} from "./QuantumLiftCampaign.sol";

/// @title QuantumLiftFactory
/// @notice Deploys and indexes fundraising campaigns.
contract QuantumLiftFactory {
    address[] private _campaigns;
    mapping(address => address[]) private _campaignsByCreator;

    event CampaignCreated(address indexed campaign, address indexed creator, uint64 goalWei, uint64 endTime, string name);

    function createCampaign(string calldata name, uint64 goalWei, uint64 endTime) external returns (address campaign) {
        QuantumLiftCampaign deployed = new QuantumLiftCampaign(msg.sender, name, goalWei, endTime);
        campaign = address(deployed);

        _campaigns.push(campaign);
        _campaignsByCreator[msg.sender].push(campaign);

        emit CampaignCreated(campaign, msg.sender, goalWei, endTime, name);
    }

    function getCampaignCount() external view returns (uint256) {
        return _campaigns.length;
    }

    function getCampaignAt(uint256 index) external view returns (address) {
        return _campaigns[index];
    }

    function getCampaigns() external view returns (address[] memory) {
        return _campaigns;
    }

    function getCampaignsByCreator(address creator) external view returns (address[] memory) {
        return _campaignsByCreator[creator];
    }
}

