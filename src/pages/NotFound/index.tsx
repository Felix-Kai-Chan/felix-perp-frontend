import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/StateViews';
import { useI18n } from '../../i18n';

export default function NotFoundPage() {
  const { t } = useI18n();

  return (
    <EmptyState
      title={t('notFound.title')}
      description={t('notFound.desc')}
      action={<Button to="/">{t('notFound.back')}</Button>}
    />
  );
}
