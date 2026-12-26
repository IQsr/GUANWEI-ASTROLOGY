import { useTranslations } from 'next-intl';
import { Juanshou } from '@/components/Juanshou';
import { Link } from '@/i18n/navigation';

/** 認領／登入收起嗰陣，直接入網址見到嘅版：講清楚本書喺邊，唔出表單。 */
export function EmailClosed({ title }: { title: string }) {
  const t = useTranslations('emailClosed');
  return (
    <main className="juan tai">
      <Juanshou back="shelf" title={title} />
      <div className="banxin flex flex-col gap-4 text-body leading-[1.95]">
        <p>{t('notOpen')}</p>
        <p className="text-ink-2">{t('onlyHere')}</p>
        <p className="mt-4">
          <Link href="/shelf" className="lian">
            {t('toShelf')}
          </Link>
        </p>
      </div>
    </main>
  );
}
