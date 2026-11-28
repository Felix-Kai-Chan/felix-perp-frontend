import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { useI18n } from '../../i18n';
import styles from '../pages.module.css';

const PLATFORMS = ['macOS', 'Windows', 'Linux'];

const ADVANTAGES = [
  { titleKey: 'download.adv1Title', descKey: 'download.adv1Desc' },
  { titleKey: 'download.adv2Title', descKey: 'download.adv2Desc' },
  { titleKey: 'download.adv3Title', descKey: 'download.adv3Desc' },
  { titleKey: 'download.adv4Title', descKey: 'download.adv4Desc' },
];

export default function DownloadPage() {
  const { t } = useI18n();

  return (
    <div className={styles.stack}>
      <section className={styles.downloadHero} aria-labelledby="download-title">
        <div>
          <p className={styles.downloadKicker}>{t('download.kicker')}</p>
          <h1 id="download-title" className={styles.downloadTitle}>
            {t('download.title')}
          </h1>
          <p className={styles.downloadCopy}>{t('download.copy')}</p>
          <div className={styles.platforms}>
            {PLATFORMS.map((platform) => (
              <span key={platform} className={styles.platform}>
                {platform} · {t('download.comingSoon')}
              </span>
            ))}
          </div>
          <p className={styles.authFootnote} style={{ color: 'rgba(255,255,255,0.5)' }}>
            {t('download.platformNote')}
          </p>
        </div>

        <div className={styles.deviceStage}>
          <div className={styles.phone} aria-hidden="true">
            <div className={styles.phoneScreen}>
              <div className={styles.phoneTopline} />
              <p className={styles.phoneTitle}>{t('download.previewLabel')}</p>
              <p className={styles.phoneValue}>BTC-PERP</p>
              <div className={styles.phoneChart} />
            </div>
          </div>
          <div className={styles.qrPlaceholder}>{t('download.qrPending')}</div>
        </div>
      </section>

      <div className={styles.grid2}>
        <Card>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>{t('download.desktopTitle')}</h2>
            <Badge tone="wait">{t('download.comingSoon')}</Badge>
          </div>
          <p className={styles.cardText}>{t('download.desktopCopy')}</p>
        </Card>
        <Card>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>{t('download.mobileTitle')}</h2>
            <Badge tone="wait">{t('download.comingSoon')}</Badge>
          </div>
          <p className={styles.cardText}>{t('download.mobileCopy')}</p>
        </Card>
      </div>

      <section className={styles.stack}>
        <h2 className={styles.sectionTitle}>{t('download.advantagesTitle')}</h2>
        <div className={styles.grid3}>
          {ADVANTAGES.map((item) => (
            <Card key={item.titleKey}>
              <h3 className={styles.cardTitle}>{t(item.titleKey)}</h3>
              <p className={styles.cardText}>{t(item.descKey)}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
