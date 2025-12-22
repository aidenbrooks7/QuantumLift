# QuantumLift

QuantumLift is a privacy-preserving ETH fundraising platform built on Zama FHEVM. Campaign creators define a name,
funding goal, and end time. Contributors send ETH while their contribution amounts are stored as encrypted values,
allowing transparent fundraising without exposing individual amounts on-chain.

## Why QuantumLift

Fundraising usually forces a trade-off between transparency and privacy. On-chain totals are public, but individual
contributions can reveal financial behavior and relationships. QuantumLift uses fully homomorphic encryption (FHE) so
the contract can compute totals and per-user records without revealing amounts. The total raised can still be
publicly decrypted so the community can verify progress, while individual amounts remain private.

## Key Advantages

- **Private contributions, public accountability**: Per-user amounts are encrypted; total raised is decryptable.
- **Trust-minimized accounting**: All computations happen in the contract using FHE operations.
- **Open participation**: Anyone can contribute with ETH; no centralized custody.
- **Composable campaigns**: A factory contract deploys and indexes multiple campaigns.
- **Simple exit for creators**: The creator can end the campaign and withdraw funds at any time.

## Problems Solved

- **Privacy leakage in fundraising**: Contribution sizes are encrypted, reducing on-chain financial exposure.
- **Transparent fundraising progress**: Total raised can be decrypted publicly to prove progress and success.
- **On-chain auditability**: Campaign metadata, contributors list, and lifecycle events are verifiable on-chain.

## How It Works

1. **Create a campaign**: The factory deploys a campaign with name, goal (in wei), and end time.
2. **Contribute with privacy**: Contributors send ETH and an encrypted amount payload validated by FHEVM.
3. **Encrypted accounting**: The contract updates each contributor's encrypted balance and the encrypted total.
4. **Public decryption**: The total raised is marked publicly decryptable and can be revealed in the UI.
5. **End and withdraw**: The creator can end early and withdraw all ETH from the campaign.

Note: ETH transfers remain visible on-chain (as `msg.value`). The encrypted amount represents the private accounting
value used for totals and per-user records. Client logic should keep these values consistent.

## Architecture

- **QuantumLiftFactory**: Deploys campaigns and indexes them by creator and globally.
- **QuantumLiftCampaign**: Stores encrypted per-user contributions and encrypted total raised.
- **Frontend**: React + Vite UI that reads on-chain data with viem and sends write transactions with ethers.
- **Zama Relayer**: Used client-side to prepare encrypted inputs and decrypt public ciphertexts.

## Tech Stack

- **Smart contracts**: Solidity 0.8.x, Hardhat
- **FHE**: Zama FHEVM Solidity library
- **Frontend**: React, Vite
- **Wallets**: RainbowKit
- **Reads**: viem
- **Writes**: ethers

## Repository Structure

```
contracts/          Smart contracts (factory + campaign)
deploy/             Deployment scripts
tasks/              Hardhat tasks
test/               Hardhat tests
docs/               Zama integration notes
ui/                 Frontend application
```

## Prerequisites

- **Node.js**: v20+
- **npm**: package manager used by this repo
- **Sepolia ETH**: for testnet deployments and UI interaction

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` in the repository root for deployment:

   ```bash
   INFURA_API_KEY=your_infura_key
   PRIVATE_KEY=0x_your_private_key
   ETHERSCAN_API_KEY=optional_for_verification
   ```

   Do not use a mnemonic; deployments are configured for a single private key.

## Contract Development

Compile and test:

```bash
npm run compile
npm run test
```

Run a local node (for contract development only):

```bash
npx hardhat node
```

Deploy locally:

```bash
npx hardhat deploy --network localhost
```

## Sepolia Deployment

Deploy to Sepolia:

```bash
npx hardhat deploy --network sepolia
```

Verify the deployment (optional):

```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

## Frontend Usage

The frontend lives in `ui/` and connects to Sepolia (no localhost network usage).

Key notes:

- The ABI must be copied from `deployments/sepolia` into the frontend.
- Reads are performed with viem; writes use ethers.
- Configuration is in source code (no frontend environment variables).

Typical flow in the UI:

1. Connect wallet via RainbowKit.
2. Create a campaign (name, goal, end time).
3. Contribute ETH with an encrypted amount payload.
4. Decrypt and view the public total.
5. End the campaign and withdraw if you are the creator.

## Security and Constraints

- Campaign totals and per-user contributions are encrypted in-contract.
- Totals are set as publicly decryptable; individual amounts are not.
- Campaigns can be ended by the creator at any time.
- End time checks use block timestamps.

## Roadmap

- Enforce encrypted amount consistency with on-chain value where feasible.
- Add goal-reached UX and optional auto-close when the goal is met.
- Support multiple ERC-20 tokens with encrypted contribution amounts.
- Add contributor dashboards with encrypted history summaries.
- Expand analytics with privacy-preserving stats (median, quartiles).

## License

BSD-3-Clause-Clear. See `LICENSE`.
