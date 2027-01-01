import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Field, Loaded, PageTitle } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { dayText, localDay, seasonOf } from '@/lib/academy/rules';
import { injuryText, reportCsv, reportLines } from '@/lib/academy/weeks';
import { loadReport } from '@/services/academyWeeksService';

function ReportBody({ academy }: AcademyContext) {
  const today = localDay();
  const [from, setFrom] = useState(seasonOf(today).from);
  const [to, setTo] = useState(today);
  const ready = !!from && !!to && from <= to;
  const read = useQuery({ queryKey: ['academy', academy.id, 'report', from, to], queryFn: () => loadReport(academy.id, from, to), enabled: ready, placeholderData: (before) => before });
  const download = () => {
    const url = URL.createObjectURL(new Blob([`\ufeff${reportCsv(read.data!)}`], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `academy-report-${from}-to-${to}.csv` }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="space-y-5 print:hidden">
        <PageTitle title="Report" detail="The academy in numbers, for your board or association. Squads only, never a named player." action={<><Button className="min-h-11" disabled={!read.data || !ready} onClick={() => window.print()}>Print or save as PDF</Button><Button variant="outline" className="min-h-11" disabled={!read.data || !ready} onClick={download}>Download</Button></>} />
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Field id="p-from" label="From"><Input id="p-from" type="date" max={to} className="h-11 text-base" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
          <Field id="p-to" label="To"><Input id="p-to" type="date" min={from} max={today} className="h-11 text-base" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        </div>
      </div>
      {!ready ? <p role="alert" className="text-sm text-warning">Choose a first day on or before the last.</p> : (
        <Loaded read={read}>
          {(report) => (
            <article className="paper rounded-lg bg-background p-5 text-foreground">
              <h2 className="text-2xl font-bold">{academy.name}</h2>
              <p className="text-sm">{dayText(report.from, true)} to {dayText(report.to, true)}</p>
              {report.squads.length === 0 ? <Empty>No squads yet.</Empty> : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-border text-left"><th scope="col" className="py-2 pr-4 font-medium"><span className="sr-only">Measure</span></th>{report.squads.map((squad) => <th key={squad.id} scope="col" className="py-2 pr-4 font-semibold">{squad.name}</th>)}</tr></thead>
                    <tbody>
                      {reportLines(report.squads[0]!, report).map(([label], at) => (
                        <tr key={label} className="border-b border-border"><th scope="row" className="py-2 pr-4 text-left font-normal">{label}</th>{report.squads.map((squad) => <td key={squad.id} className="whitespace-nowrap py-2 pr-4 tabular-nums">{reportLines(squad, report)[at]![1]}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-4 text-sm"><strong className="font-semibold">Injuries.</strong> {injuryText(report)}</p>
              <p className="mt-2 text-xs">Training time and attendance come from registers. A session without one isn't counted in them.</p>
            </article>
          )}
        </Loaded>
      )}
    </>
  );
}

export default function Report() {
  return <AcademyShell area="report">{(context) => <ReportBody {...context} />}</AcademyShell>;
}
