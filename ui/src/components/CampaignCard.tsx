import { useMemo, useState } from 'react';
import { useAccount, useReadContract } from 'wagmi';
import { Contract, formatEther, parseEther } from 'ethers';
import { CAMPAIGN_ABI } from '../config/contracts';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';
import '../styles/CampaignCard.css';

const MAX_U64 = (1n << 64n) - 1n;

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function CampaignCard({
  campaignAddress,
  disabled,
}: {
  campaignAddress: `0x${string}`;
  disabled: boolean;
}) {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [contributionEth, setContributionEth] = useState('0.001');
  const [isWriting, setIsWriting] = useState(false);

  const [publicTotal, setPublicTotal] = useState<bigint | null>(null);
  const [myContribution, setMyContribution] = useState<bigint | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const readsEnabled = !disabled;

  const { data: creator } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'creator',
    query: { enabled: readsEnabled },
  });

  const { data: name } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'campaignName',
    query: { enabled: readsEnabled },
  });

  const { data: goalWei } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'goalWei',
    query: { enabled: readsEnabled },
  });

  const { data: endTime } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'endTime',
    query: { enabled: readsEnabled },
  });

  const { data: ended } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'ended',
    query: { enabled: readsEnabled },
  });

  const { data: encryptedTotal } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'getTotalRaised',
    query: { enabled: readsEnabled },
  });

  const { data: encryptedMine } = useReadContract({
    address: campaignAddress,
    abi: CAMPAIGN_ABI,
    functionName: 'getContribution',
    args: address ? [address] : undefined,
    query: { enabled: readsEnabled && !!address },
  });

  const isCreator = useMemo(() => {
    if (!address || !creator) return false;
    return address.toLowerCase() === String(creator).toLowerCase();
  }, [address, creator]);

  const endTimeSeconds = typeof endTime === 'bigint' ? endTime : endTime ? BigInt(endTime as unknown as string) : 0n;
  const endDate = endTimeSeconds ? new Date(Number(endTimeSeconds) * 1000) : null;
  const endedBool = Boolean(ended);

  const goalWeiBig = typeof goalWei === 'bigint' ? goalWei : goalWei ? BigInt(goalWei as unknown as string) : 0n;

  const contributionWei = useMemo(() => {
    try {
      return parseEther(contributionEth || '0');
    } catch {
      return 0n;
    }
  }, [contributionEth]);

  const canContribute =
    !disabled && !endedBool && !!address && !!signerPromise && !!instance && contributionWei > 0n && contributionWei <= MAX_U64;

  const decryptTotalPublic = async () => {
    if (!instance || !encryptedTotal) return;
    setIsDecrypting(true);
    try {
      const handle = encryptedTotal as `0x${string}`;
      const result = await instance.publicDecrypt([handle]);
      const clear = result?.clearValues?.[handle] as bigint | undefined;
      if (clear === undefined) throw new Error('No decrypted value returned');
      setPublicTotal(clear);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Failed to decrypt');
    } finally {
      setIsDecrypting(false);
    }
  };

  const decryptMineUser = async () => {
    if (!instance || !encryptedMine || !address || !signerPromise) return;
    setIsDecrypting(true);
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const handle = encryptedMine as `0x${string}`;
      const keypair = instance.generateKeypair();
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [campaignAddress];

      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);
      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        [{ handle, contractAddress: campaignAddress }],
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const clear = result?.[handle] as bigint | undefined;
      if (clear === undefined) throw new Error('No decrypted value returned');
      setMyContribution(clear);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Failed to decrypt');
    } finally {
      setIsDecrypting(false);
    }
  };

  const contribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canContribute) return;
    setIsWriting(true);
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');
      if (!instance) throw new Error('Zama relayer not ready');

      const input = instance.createEncryptedInput(campaignAddress, address);
      input.add64(contributionWei);
      const encrypted = await input.encrypt();

      const campaign = new Contract(campaignAddress, CAMPAIGN_ABI, signer);
      const tx = await campaign.contribute(encrypted.handles[0], encrypted.inputProof, { value: contributionWei });
      await tx.wait();
      setContributionEth('0.001');
      setPublicTotal(null);
      setMyContribution(null);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Contribution failed');
    } finally {
      setIsWriting(false);
    }
  };

  const endAndWithdraw = async () => {
    if (!isCreator || !signerPromise) return;
    setIsWriting(true);
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');
      const campaign = new Contract(campaignAddress, CAMPAIGN_ABI, signer);
      const tx = await campaign.endAndWithdraw();
      await tx.wait();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Failed to end campaign');
    } finally {
      setIsWriting(false);
    }
  };

  return (
    <div className="ql-card">
      <div className="ql-card-top">
        <div>
          <div className="ql-card-title">{(name as string) || 'Campaign'}</div>
          <div className="ql-card-subtitle">
            <span title={campaignAddress}>Campaign: {shortAddr(campaignAddress)}</span>
            {creator && (
              <>
                {' · '}
                <span title={String(creator)}>Creator: {shortAddr(String(creator))}</span>
              </>
            )}
          </div>
        </div>

        <div className={`ql-pill ${endedBool ? 'ql-pill-ended' : 'ql-pill-live'}`}>{endedBool ? 'Ended' : 'Live'}</div>
      </div>

      <div className="ql-metrics">
        <div className="ql-metric">
          <div className="ql-metric-label">Goal</div>
          <div className="ql-metric-value">{goalWeiBig ? `${formatEther(goalWeiBig)} ETH` : '—'}</div>
        </div>
        <div className="ql-metric">
          <div className="ql-metric-label">End Time</div>
          <div className="ql-metric-value">{endDate ? endDate.toLocaleString() : '—'}</div>
        </div>
      </div>

      <div className="ql-section">
        <div className="ql-row">
          <div className="ql-muted">
            Encrypted total handle: <code>{String(encryptedTotal ?? '')}</code>
          </div>
          <button className="ql-button ql-button-secondary" onClick={decryptTotalPublic} disabled={disabled || !instance || !encryptedTotal || isDecrypting}>
            {isDecrypting ? 'Decrypting...' : 'Decrypt Total'}
          </button>
        </div>
        {zamaLoading && <div className="ql-muted">Initializing Zama relayer...</div>}
        {zamaError && <div className="ql-error">{zamaError}</div>}
        {publicTotal !== null && (
          <div className="ql-result">
            Total raised: <strong>{formatEther(publicTotal)} ETH</strong> <span className="ql-muted">({publicTotal.toString()} wei)</span>
          </div>
        )}
      </div>

      <div className="ql-section">
        <div className="ql-row">
          <div className="ql-muted">
            Your encrypted handle: <code>{address ? String(encryptedMine ?? '') : 'Connect wallet'}</code>
          </div>
          <button className="ql-button ql-button-secondary" onClick={decryptMineUser} disabled={disabled || !instance || !encryptedMine || !address || isDecrypting}>
            {isDecrypting ? 'Decrypting...' : 'Decrypt Mine'}
          </button>
        </div>
        {myContribution !== null && (
          <div className="ql-result">
            Your contribution: <strong>{formatEther(myContribution)} ETH</strong> <span className="ql-muted">({myContribution.toString()} wei)</span>
          </div>
        )}
      </div>

      <form className="ql-section" onSubmit={contribute}>
        <div className="ql-row">
          <div className="ql-field-inline">
            <label className="ql-label">Contribute (ETH)</label>
            <input
              className="ql-input"
              value={contributionEth}
              onChange={(e) => setContributionEth(e.target.value)}
              inputMode="decimal"
              placeholder="0.01"
              disabled={disabled || endedBool || isWriting}
            />
            <div className="ql-hint">
              {contributionWei === 0n
                ? 'Enter an amount'
                : contributionWei > MAX_U64
                  ? 'Amount is too large (uint64)'
                  : `Wei: ${contributionWei.toString()}`}
            </div>
          </div>

          <button className="ql-button" type="submit" disabled={!canContribute || isWriting || zamaLoading}>
            {isWriting ? 'Sending...' : 'Contribute'}
          </button>
        </div>
      </form>

      {isCreator && !endedBool && (
        <div className="ql-section">
          <button className="ql-button ql-button-danger" onClick={endAndWithdraw} disabled={disabled || isWriting}>
            {isWriting ? 'Ending...' : 'End & Withdraw'}
          </button>
        </div>
      )}
    </div>
  );
}

