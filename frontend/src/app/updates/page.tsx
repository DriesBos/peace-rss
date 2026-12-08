import { textPage } from '@/lib/textPage';
import { readerCopy } from '@/content/reader';
import { updatesByDate } from '@/lib/updates';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';

export default function UpdatesPage() {
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />

          <div className={textPage.textBlock}>
            <h2 className={textPage.sectionTitle}>{readerCopy.pages.updatesTitle}</h2>
            <div className="flex flex-col gap-8">
              {updatesByDate().map((day) => (
                <section className="flex flex-col gap-4" key={day.date}>
                  <h3 className="font-normal text-fg-muted">{day.date}</h3>
                  {day.entries.map((update) => (
                    <article
                      className="flex flex-col gap-2"
                      key={`${day.date}-${update.title}`}
                    >
                      <h4 className="font-normal text-body">{update.title}</h4>
                      <ol className="ml-8 flex list-outside list-decimal flex-col gap-[2px] [&>li]:list-outside [&>li]:list-decimal">
                        {update.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ol>
                    </article>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
