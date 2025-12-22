import { useChainId } from 'wagmi';
import { Header } from './Header';
import { CreateCampaign } from './CreateCampaign';
import { CampaignList } from './CampaignList';
import '../styles/QuantumLiftApp.css';

export function QuantumLiftApp() {
  const chainId = useChainId();
  const isSepolia = chainId === 11155111;
  const hasFactory = true;

  return (
    <div>
      <Header />

      <main className="ql-main">
        {!isSepolia && (
          <div className="ql-banner ql-banner-error">
            Connected chainId is <code>{chainId}</code>. Switch your wallet to <strong>Sepolia</strong>.
          </div>
        )}

        {!hasFactory && (
          <div className="ql-banner ql-banner-warn">
            Factory address is not set. Deploy to Sepolia and let the deploy script sync{' '}
            <code>ui/src/config/contracts.ts</code>.
          </div>
        )}

        <div className="ql-grid">
          <section className="ql-panel">
            <h2 className="ql-panel-title">Create Campaign</h2>
            <CreateCampaign disabled={!isSepolia || !hasFactory} />
          </section>

          <section className="ql-panel">
            <div className="ql-panel-header">
              <h2 className="ql-panel-title">Campaigns</h2>
            </div>
            <CampaignList disabled={!isSepolia || !hasFactory} />
          </section>
        </div>
      </main>
    </div>
  );
}

