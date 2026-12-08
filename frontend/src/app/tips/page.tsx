import { tipsCopy } from '@/content/tips';
import { textPage } from '@/lib/textPage';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';

export default function TipsPage() {
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />

          {tipsCopy.map((section) => (
            <div key={section.title} className={textPage.textBlock}>
              <h2 className={textPage.sectionTitle}>{section.title}</h2>
              <ol className={textPage.numberedList}>
                {section.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
