import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

import { QuantumLiftFactory, QuantumLiftCampaign } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

describe("QuantumLift", function () {
  let signers: Signers;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }
  });

  it("creates a campaign, records encrypted contributions, and allows creator to decrypt total", async function () {
    const factory = (await (await ethers.getContractFactory("QuantumLiftFactory"))
      .connect(signers.deployer)
      .deploy()) as QuantumLiftFactory;

    const latestBlock = await ethers.provider.getBlock("latest");
    const endTime = BigInt((latestBlock?.timestamp ?? 0) + 3600);

    const txCreate = await factory.connect(signers.alice).createCampaign("My Campaign", 10_000n, endTime);
    await txCreate.wait();

    const campaignAddress = await factory.getCampaignAt(0);
    const campaign = (await ethers.getContractAt("QuantumLiftCampaign", campaignAddress)) as QuantumLiftCampaign;

    const contribution1 = 1_000_000_000_000_000n; // 0.001 ETH
    const contribution2 = 2_000_000_000_000_000n; // 0.002 ETH

    const encrypted1 = await fhevm
      .createEncryptedInput(campaignAddress, signers.bob.address)
      .add64(contribution1)
      .encrypt();
    await (await campaign.connect(signers.bob).contribute(encrypted1.handles[0], encrypted1.inputProof, { value: contribution1 })).wait();

    const encrypted2 = await fhevm
      .createEncryptedInput(campaignAddress, signers.bob.address)
      .add64(contribution2)
      .encrypt();
    await (await campaign.connect(signers.bob).contribute(encrypted2.handles[0], encrypted2.inputProof, { value: contribution2 })).wait();

    const encryptedBobContribution = await campaign.getContribution(signers.bob.address);
    const clearBobContribution = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedBobContribution,
      campaignAddress,
      signers.bob,
    );
    expect(clearBobContribution).to.eq(contribution1 + contribution2);

    const encryptedTotal = await campaign.getTotalRaised();
    const clearTotal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedTotal, campaignAddress, signers.alice);
    expect(clearTotal).to.eq(contribution1 + contribution2);
  });

  it("creator can end and withdraw; non-creator cannot", async function () {
    const factory = (await (await ethers.getContractFactory("QuantumLiftFactory"))
      .connect(signers.deployer)
      .deploy()) as QuantumLiftFactory;

    const latestBlock = await ethers.provider.getBlock("latest");
    const endTime = BigInt((latestBlock?.timestamp ?? 0) + 3600);

    await (await factory.connect(signers.alice).createCampaign("End Test", 1n, endTime)).wait();
    const campaignAddress = await factory.getCampaignAt(0);
    const campaign = (await ethers.getContractAt("QuantumLiftCampaign", campaignAddress)) as QuantumLiftCampaign;

    const encrypted = await fhevm.createEncryptedInput(campaignAddress, signers.bob.address).add64(123n).encrypt();
    await (await campaign.connect(signers.bob).contribute(encrypted.handles[0], encrypted.inputProof, { value: 123n })).wait();

    await expect(campaign.connect(signers.bob).endAndWithdraw()).to.be.reverted;

    await (await campaign.connect(signers.alice).endAndWithdraw()).wait();

    expect(await campaign.ended()).to.eq(true);
    expect(await ethers.provider.getBalance(campaignAddress)).to.eq(0n);
  });
});
