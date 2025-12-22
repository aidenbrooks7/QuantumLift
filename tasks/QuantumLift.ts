import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:ql-factory", "Prints the QuantumLiftFactory address").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments } = hre;
  const deployedFactory = await deployments.get("QuantumLiftFactory");
  console.log(`QuantumLiftFactory address is ${deployedFactory.address}`);
});

task("task:ql-create", "Creates a new campaign via the factory")
  .addParam("name", "Campaign name")
  .addParam("goalwei", "Goal amount in wei (uint64)")
  .addParam("endtime", "End time as unix timestamp (uint64)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, ethers } = hre;

    const deployedFactory = await deployments.get("QuantumLiftFactory");
    const factory = await ethers.getContractAt("QuantumLiftFactory", deployedFactory.address);

    const tx = await factory.createCampaign(
      taskArguments.name,
      BigInt(taskArguments.goalwei),
      BigInt(taskArguments.endtime),
    );
    console.log(`Wait for tx: ${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`status=${receipt?.status}`);
  });

task("task:ql-list", "Lists campaigns from the factory").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments, ethers } = hre;
  const deployedFactory = await deployments.get("QuantumLiftFactory");
  const factory = await ethers.getContractAt("QuantumLiftFactory", deployedFactory.address);

  const campaigns: string[] = await factory.getCampaigns();
  console.log(`Campaigns (${campaigns.length})`);
  for (const addr of campaigns) console.log(`- ${addr}`);
});

task("task:ql-contribute", "Contributes ETH to a campaign")
  .addParam("campaign", "Campaign address")
  .addParam("amountwei", "ETH amount in wei to send")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const signers = await ethers.getSigners();
    const campaign = await ethers.getContractAt("QuantumLiftCampaign", taskArguments.campaign);

    const amountWei = BigInt(taskArguments.amountwei);
    const encrypted = await fhevm
      .createEncryptedInput(taskArguments.campaign, signers[0].address)
      .add64(amountWei)
      .encrypt();

    const tx = await campaign.connect(signers[0]).contribute(encrypted.handles[0], encrypted.inputProof, { value: amountWei });
    console.log(`Wait for tx: ${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`status=${receipt?.status}`);
  });

task("task:ql-end", "Ends a campaign and withdraws all ETH to the creator")
  .addParam("campaign", "Campaign address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers } = hre;
    const campaign = await ethers.getContractAt("QuantumLiftCampaign", taskArguments.campaign);

    const tx = await campaign.endAndWithdraw();
    console.log(`Wait for tx: ${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`status=${receipt?.status}`);
  });

task("task:ql-decrypt-total", "Decrypts a campaign totalRaised (creator only in CLI mode)")
  .addParam("campaign", "Campaign address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    const { FhevmType } = await import("@fhevm/hardhat-plugin");

    await fhevm.initializeCLIApi();

    const signers = await ethers.getSigners();
    const campaign = await ethers.getContractAt("QuantumLiftCampaign", taskArguments.campaign);

    const encryptedTotal = await campaign.getTotalRaised();
    if (encryptedTotal === ethers.ZeroHash) {
      console.log(`encrypted total: ${encryptedTotal}`);
      console.log(`clear total    : 0`);
      return;
    }

    const clearTotal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedTotal,
      taskArguments.campaign,
      signers[0],
    );
    console.log(`Encrypted totalRaised: ${encryptedTotal}`);
    console.log(`Clear totalRaised    : ${clearTotal}`);
  });
