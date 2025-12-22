import { useReadContract } from 'wagmi';
import { FACTORY_ABI, FACTORY_ADDRESS } from '../config/contracts';
import { CampaignCard } from './CampaignCard';
import '../styles/CampaignList.css';

export function CampaignList({ disabled }: { disabled: boolean }) {
  const { data, isLoading, error, refetch } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: FACTORY_ABI,
    functionName: 'getCampaigns',
    query: { enabled: !disabled },
  });

  const campaigns = (data as readonly `0x${string}`[] | undefined) ?? [];

  return (
    <div>
      <div className="ql-list-toolbar">
        <button className="ql-button ql-button-secondary" onClick={() => refetch()} disabled={disabled}>
          Refresh
        </button>
      </div>

      {isLoading && <div className="ql-muted">Loading campaigns...</div>}
      {error && <div className="ql-error">Failed to load campaigns.</div>}
      {!isLoading && campaigns.length === 0 && <div className="ql-muted">No campaigns yet.</div>}

      <div className="ql-list">
        {campaigns.map((campaign) => (
          <CampaignCard key={campaign} campaignAddress={campaign} disabled={disabled} />
        ))}
      </div>
    </div>
  );
}

