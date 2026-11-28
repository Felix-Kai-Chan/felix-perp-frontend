import { useI18n } from '../../../i18n';
import styles from '../home.module.css';

/**
 * Decorative terminal mockup.
 *
 * It is intentionally aria-hidden and contains no numbers: all values are
 * em-dash placeholders so the preview can never be mistaken for live data.
 */
export function TerminalPreview({ showFooter = true }: { showFooter?: boolean }) {
  const { t } = useI18n();
  const placeholder = t('common.placeholder');

  return (
    <div className={styles.preview} aria-hidden="true">
      <div className={styles.previewHeader}>
        <span className={styles.previewSymbol}>BTC-PERP</span>
        <span className={styles.previewTag}>{t('home.heroPreviewNote')}</span>
      </div>

      <div className={styles.previewBody}>
        <div className={styles.previewPane}>
          <p className={styles.previewPaneLabel}>{t('home.perpPreviewDepth')}</p>
          <div className={`${styles.depthRow} ${styles.depthRowSell}`}>
            <span style={{ width: '38%' }} className={styles.depthBar} />
            <span>{placeholder}</span>
          </div>
          <div className={`${styles.depthRow} ${styles.depthRowSell}`}>
            <span style={{ width: '26%' }} className={styles.depthBar} />
            <span>{placeholder}</span>
          </div>
          <div className={`${styles.depthRow} ${styles.depthRowBuy}`}>
            <span style={{ width: '30%' }} className={styles.depthBar} />
            <span>{placeholder}</span>
          </div>
          <div className={`${styles.depthRow} ${styles.depthRowBuy}`}>
            <span style={{ width: '46%' }} className={styles.depthBar} />
            <span>{placeholder}</span>
          </div>
        </div>

        <div className={styles.previewPane}>
          <p className={styles.previewPaneLabel}>{t('home.perpPreviewSide')}</p>
          <div className={styles.sideToggle}>
            <span className={`${styles.sidePill} ${styles.sidePillActive}`}>
              {t('home.perpPreviewBuy')}
            </span>
            <span className={styles.sidePill}>{t('home.perpPreviewSell')}</span>
          </div>
          <div className={styles.fieldRow}>
            <span>{t('home.perpPreviewPrice')}</span>
            <span className={styles.fieldValue}>{placeholder}</span>
          </div>
          <div className={styles.fieldRow}>
            <span>{t('home.perpPreviewSize')}</span>
            <span className={styles.fieldValue}>{placeholder}</span>
          </div>
          <div className={styles.mockCta}>{t('status.wait')}</div>
        </div>
      </div>

      {showFooter && <div className={styles.previewFooter}>{t('home.perpPreviewNote')}</div>}
    </div>
  );
}
