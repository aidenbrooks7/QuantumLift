import { useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { Contract, formatEther, parseEther } from 'ethers';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { FACTORY_ABI, FACTORY_ADDRESS } from '../config/contracts';
import '../styles/CreateCampaign.css';

const MAX_U64 = (1n << 64n) - 1n;

function toUnixSeconds(dateTimeLocal: string): bigint {
  const ms = Date.parse(dateTimeLocal);
  if (Number.isNaN(ms)) return 0n;
  return BigInt(Math.floor(ms / 1000));
}

export function CreateCampaign({ disabled }: { disabled: boolean }) {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();

  const [name, setName] = useState('');
  const [goalEth, setGoalEth] = useState('0.01');
  const [endDateTime, setEndDateTime] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);

  const goalWei = useMemo(() => {
    try {
      return parseEther(goalEth || '0');
    } catch {
      return 0n;
    }
  }, [goalEth]);

  const endTime = useMemo(() => toUnixSeconds(endDateTime), [endDateTime]);

  const goalError = goalWei === 0n ? 'Enter a goal > 0' : goalWei > MAX_U64 ? 'Goal is too large (uint64)' : null;
  const endError = endTime === 0n ? 'Pick an end time' : endTime > MAX_U64 ? 'End time is too large (uint64)' : null;

  const canSubmit =
    !disabled &&
    !!address &&
    !!signerPromise &&
    !!name.trim() &&
    goalError === null &&
    endError === null &&
    endTime > BigInt(Math.floor(Date.now() / 1000));

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setTxHash(null);
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const factory = new Contract(FACTORY_ADDRESS, FACTORY_ABI, signer);
      const tx = await factory.createCampaign(name.trim(), goalWei, endTime);
      setTxHash(tx.hash);
      await tx.wait();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Failed to create campaign');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="ql-form" onSubmit={onCreate}>
      <div className="ql-field">
        <label className="ql-label">Name</label>
        <input
          className="ql-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Open-source runway"
          maxLength={64}
          disabled={disabled}
        />
      </div>

      <div className="ql-field">
        <label className="ql-label">Goal (ETH)</label>
        <input
          className="ql-input"
          value={goalEth}
          onChange={(e) => setGoalEth(e.target.value)}
          inputMode="decimal"
          placeholder="0.1"
          disabled={disabled}
        />
        <div className="ql-hint">
          {goalError ? <span className="ql-error">{goalError}</span> : <>Wei: <code>{goalWei.toString()}</code> (~{formatEther(goalWei)} ETH)</>}
        </div>
      </div>

      <div className="ql-field">
        <label className="ql-label">End Time</label>
        <input
          className="ql-input"
          type="datetime-local"
          value={endDateTime}
          onChange={(e) => setEndDateTime(e.target.value)}
          disabled={disabled}
        />
        <div className="ql-hint">{endError ? <span className="ql-error">{endError}</span> : <>Unix: <code>{endTime.toString()}</code></>}</div>
      </div>

      <button className="ql-button" type="submit" disabled={!canSubmit || isSubmitting}>
        {isSubmitting ? 'Creating...' : 'Create Campaign'}
      </button>

      {!address && <div className="ql-hint">Connect a wallet to create a campaign.</div>}
      {txHash && (
        <div className="ql-hint">
          Submitted: <code>{txHash}</code>
        </div>
      )}
    </form>
  );
}

